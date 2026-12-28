const request = require("supertest");
const ioc = require("socket.io-client");
const { v2: cloudinary } = require("cloudinary");
const prisma = require("../lib/prisma");
const server = require("../server");
const { store } = require("../middlewares/session");
const {
  cleanupRelationships,
  cleanupGroups,
  cleanupUsers,
  getFriendshipKey,
} = require("./utils");

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, (data) => resolve(data));
  });
}

function waitForEvents(socket, event, count) {
  return new Promise((resolve) => {
    const events = [];
    const handler = (data) => {
      events.push(data);
      if (events.length === count) {
        socket.off(event, handler);
        resolve(events);
      }
    };
    socket.on(event, handler);
  });
}

function expectNoEvent(socket, event, timeoutMs = 50) {
  return new Promise((resolve, reject) => {
    const handler = (data) => {
      clearTimeout(timer);
      reject(new Error(`Unexpected '${event}' event: ${JSON.stringify(data)}`));
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve();
    }, timeoutMs);
    socket.once(event, handler);
  });
}

function expectOthersNoEvent(users, recipientKeys, event, timeoutMs = 50) {
  return Promise.all(
    Object.entries(users)
      .filter(([key]) => !recipientKeys.includes(key))
      .map(([, user]) => expectNoEvent(user.socket, event, timeoutMs)),
  );
}

async function registerUser(users, key, username, password = "password123") {
  const agent = request.agent(server);
  await agent.post("/signup").send({ username, password });
  const loginResponse = await agent.post("/login").send({ username, password });
  const id = loginResponse.body.user.id;
  const socket = ioc(`http://localhost:${server.address().port}`, {
    extraHeaders: { Cookie: loginResponse.headers["set-cookie"] },
  });
  await new Promise((resolve) => socket.once("connect", resolve));
  users[key] = { username, password, id, agent, socket };
}

describe("Testing socket notifications", () => {
  let users = {};

  beforeAll(async () => {
    await server.start(0);
    const userEntries = [
      ["main", "notifmain"],
      ["friend", "notiffriend"],
      ["third", "notifthrd"],
      ["exmember", "notifexmember"],
      ["outsider", "notifoutsider"],
    ];
    const usernames = userEntries.map(([, username]) => username);
    await prisma.group.deleteMany({
      where: {
        memberships: { some: { user: { username: { in: usernames } } } },
      },
    });
    await prisma.user.deleteMany({
      where: { username: { in: usernames } },
    });
    for (const [key, username] of userEntries) {
      await registerUser(users, key, username);
    }
  }, 20000);

  afterAll(async () => {
    for (const user of Object.values(users)) {
      user.socket.disconnect();
    }
    await cleanupUsers(users);
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections?.();
    });
    await store.shutdown();
  }, 15000);

  describe("testing socket authentication", () => {
    it("rejects unauthenticated socket connections with 401", async () => {
      const unauthSocket = ioc(`http://localhost:${server.address().port}`, {
        reconnection: false,
      });

      const err = await new Promise((resolve, reject) => {
        unauthSocket.once("connect", () =>
          reject(new Error("Expected unauthenticated socket to be rejected")),
        );
        unauthSocket.once("connect_error", resolve);
      });

      unauthSocket.disconnect();
      expect(err).toBeInstanceOf(Error);
    });
  });

  describe("testing request notifications", () => {
    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("succeeds receiving add request notifications", async () => {
      const [mainNotification, friendNotification, , res] = await Promise.all([
        waitForEvent(users.main.socket, "add_request"),
        waitForEvent(users.friend.socket, "add_request"),
        expectOthersNoEvent(users, ["main", "friend"], "add_request"),
        users.main.agent
          .post("/requests")
          .send({ username: users.friend.username }),
      ]);

      expect(mainNotification).toEqual(res.body);
      expect(friendNotification).toEqual(res.body);
    });

    it("succeeds receiving remove request notifications upon request deletion", async () => {
      const [mainNotification, friendNotification, , res] = await Promise.all([
        waitForEvent(users.main.socket, "remove_request"),
        waitForEvent(users.friend.socket, "remove_request"),
        expectOthersNoEvent(users, ["main", "friend"], "remove_request"),
        users.main.agent.delete(`/requests/${users.friend.id}`),
      ]);

      expect(mainNotification).toEqual(res.body);
      expect(friendNotification).toEqual(res.body);
    });

    it("succeeds receiving remove request notifications upon request acceptance", async () => {
      await users.main.agent
        .post("/requests")
        .send({ username: users.friend.username });
      const [mainNotification, friendNotification] = await Promise.all([
        waitForEvent(users.main.socket, "remove_request"),
        waitForEvent(users.friend.socket, "remove_request"),
        expectOthersNoEvent(users, ["main", "friend"], "remove_request"),
        users.friend.agent.post(`/friends/${users.main.id}`),
      ]);

      expect(mainNotification).toEqual({
        request: { senderId: users.main.id, receiverId: users.friend.id },
      });
      expect(friendNotification).toEqual(mainNotification);
    });
  });

  describe("testing friend notifications", () => {
    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await cleanupRelationships(userIds);
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("succeeds receiving add friend notifications", async () => {
      await users.main.agent
        .post("/requests")
        .send({ username: users.friend.username })
        .expect(200);

      const [mainNotification, friendNotification, , res] = await Promise.all([
        waitForEvent(users.main.socket, "add_friend"),
        waitForEvent(users.friend.socket, "add_friend"),
        expectOthersNoEvent(users, ["main", "friend"], "add_friend"),
        users.friend.agent.post(`/friends/${users.main.id}`).expect(200),
      ]);

      expect(mainNotification).toEqual({ friendId: users.friend.id });
      expect(friendNotification).toEqual(res.body);
      expect(friendNotification).toEqual({ friendId: users.main.id });
    });

    it("succeeds receiving remove friend notifications", async () => {
      const [mainNotification, friendNotification, , res] = await Promise.all([
        waitForEvent(users.main.socket, "remove_friend"),
        waitForEvent(users.friend.socket, "remove_friend"),
        expectOthersNoEvent(users, ["main", "friend"], "remove_friend"),
        users.main.agent.delete(`/friends/${users.friend.id}`).expect(200),
      ]);

      expect(mainNotification).toEqual({ friendId: users.friend.id });
      expect(mainNotification).toEqual(res.body);
      expect(friendNotification).toEqual({ friendId: users.main.id });
    });
  });

  describe("testing chat notifications", () => {
    let directChatId;
    let groupId;
    let groupChatId;

    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await cleanupGroups(userIds);
      await cleanupRelationships(userIds);
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("succeeds receiving add_chat notifications upon friend request acceptance", async () => {
      await users.main.agent
        .post("/requests")
        .send({ username: users.friend.username })
        .expect(200);

      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_chat"),
        waitForEvent(users.friend.socket, "add_chat"),
        expectOthersNoEvent(users, ["main", "friend"], "add_chat"),
        users.friend.agent.post(`/friends/${users.main.id}`).expect(200),
      ]);

      const { friendAId, friendBId } = getFriendshipKey(
        users.main.id,
        users.friend.id,
      );
      const expectedChat = expect.objectContaining({
        id: expect.any(Number),
        groupId: null,
        friendAId,
        friendBId,
        messages: [
          expect.objectContaining({
            id: expect.any(Number),
            chatId: expect.any(Number),
            userId: users.friend.id,
            type: "OPEN",
            sentAt: expect.any(String),
            content: null,
            attachmentUrl: null,
            metadata: {
              targetUserId: users.main.id,
              isOldestMessage: true,
            },
          }),
        ],
      });

      expect(mainEvent).toEqual({ chat: expectedChat });
      expect(friendEvent).toEqual(mainEvent);
      directChatId = mainEvent.chat.id;
    });

    it("succeeds receiving add_chat notifications upon re-friending", async () => {
      await users.main.agent.delete(`/friends/${users.friend.id}`).expect(200);
      await users.main.agent
        .post("/requests")
        .send({ username: users.friend.username })
        .expect(200);

      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_chat"),
        waitForEvent(users.friend.socket, "add_chat"),
        expectOthersNoEvent(users, ["main", "friend"], "add_chat"),
        users.friend.agent.post(`/friends/${users.main.id}`).expect(200),
      ]);

      const { friendAId, friendBId } = getFriendshipKey(
        users.main.id,
        users.friend.id,
      );
      const expectedChat = expect.objectContaining({
        id: directChatId,
        groupId: null,
        friendAId,
        friendBId,
        messages: [
          expect.objectContaining({
            id: expect.any(Number),
            chatId: directChatId,
            userId: users.friend.id,
            type: "OPEN",
            sentAt: expect.any(String),
            content: null,
            attachmentUrl: null,
            metadata: { targetUserId: users.main.id },
          }),
        ],
      });

      expect(mainEvent).toEqual({ chat: expectedChat });
      expect(friendEvent).toEqual(mainEvent);
    });

    it("succeeds receiving add_chat notifications for all initial members upon group creation", async () => {
      await prisma.friendship.create({
        data: getFriendshipKey(users.main.id, users.third.id),
      });

      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_chat"),
        waitForEvent(users.friend.socket, "add_chat"),
        expectOthersNoEvent(users, ["main", "friend"], "add_chat"),
        users.main.agent
          .post("/groups")
          .send({
            name: "Chat Notif Group",
            memberIds: [users.friend.id],
          })
          .expect(200),
      ]);

      const expectedChat = expect.objectContaining({
        id: expect.any(Number),
        groupId: expect.any(Number),
        friendAId: null,
        friendBId: null,
        messages: [
          expect.objectContaining({
            id: expect.any(Number),
            chatId: expect.any(Number),
            userId: users.main.id,
            type: "OPEN",
            sentAt: expect.any(String),
            content: null,
            attachmentUrl: null,
            metadata: { isOldestMessage: true },
          }),
        ],
      });

      expect(mainEvent).toEqual({ chat: expectedChat });
      expect(friendEvent).toEqual(mainEvent);

      groupChatId = mainEvent.chat.id;
      groupId = mainEvent.chat.groupId;
    });

    it("succeeds receiving add_chat notification only for the added member when joining a group", async () => {
      const [thirdEvent] = await Promise.all([
        waitForEvent(users.third.socket, "add_chat"),
        expectOthersNoEvent(users, ["third"], "add_chat"),
        users.main.agent
          .post(`/groups/${groupId}/members`)
          .send({ memberId: users.third.id })
          .expect(200),
      ]);

      expect(thirdEvent).toEqual({
        chat: {
          id: groupChatId,
          groupId,
          friendAId: null,
          friendBId: null,
          messages: [
            expect.objectContaining({
              id: expect.any(Number),
              chatId: groupChatId,
              userId: users.main.id,
              type: "JOIN",
              sentAt: expect.any(String),
              content: null,
              attachmentUrl: null,
              metadata: { targetUserId: users.third.id },
            }),
          ],
        },
      });
    });

    it("succeeds receiving add_chat notification only for the re-added ex-member", async () => {
      await Promise.all([
        waitForEvent(users.third.socket, "update_group"),
        users.third.agent.delete(`/groups/${groupId}/members/me`).expect(200),
      ]);

      const [thirdEvent] = await Promise.all([
        waitForEvent(users.third.socket, "add_chat"),
        expectOthersNoEvent(users, ["third"], "add_chat"),
        users.main.agent
          .post(`/groups/${groupId}/members`)
          .send({ memberId: users.third.id })
          .expect(200),
      ]);

      expect(thirdEvent).toEqual({
        chat: {
          id: groupChatId,
          groupId,
          friendAId: null,
          friendBId: null,
          messages: [
            expect.objectContaining({
              id: expect.any(Number),
              chatId: groupChatId,
              userId: users.main.id,
              type: "JOIN",
              sentAt: expect.any(String),
              content: null,
              attachmentUrl: null,
              metadata: { targetUserId: users.third.id },
            }),
          ],
        },
      });
    });
  });

  describe("testing message notifications", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    describe("direct chat messages", () => {
      let directChatId;

      beforeAll(async () => {
        const userIds = Object.values(users).map((user) => user.id);
        await cleanupRelationships(userIds);
      });

      it("succeeds receiving OPEN message notifications upon friend request acceptance", async () => {
        await users.main.agent
          .post("/requests")
          .send({ username: users.friend.username })
          .expect(200);

        const [mainEvent, friendEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.friend.agent.post(`/friends/${users.main.id}`).expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: expect.any(Number),
          userId: users.friend.id,
          type: "OPEN",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: {
            targetUserId: users.main.id,
            isOldestMessage: true,
          },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);

        directChatId = mainEvent.message.chatId;
      });

      it("succeeds receiving USER_MESSAGE notifications for direct text messages", async () => {
        const [mainEvent, friendEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent
            .post(`/chats/${directChatId}/messages`)
            .send({ content: "Hello direct chat!" })
            .expect(200),
        ]);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: directChatId,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: "Hello direct chat!",
            attachmentUrl: null,
            metadata: null,
          }),
        );
        expect(mainEvent).toEqual({ message: res.body.message });
        expect(friendEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving USER_MESSAGE notifications for direct attachment messages", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/direct-pic.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const [mainEvent, friendEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.friend.agent
            .post(`/chats/${directChatId}/messages`)
            .field("content", "Check this out")
            .attach("attachment", Buffer.from("fake-image"), {
              filename: "pic.png",
              contentType: "image/png",
            })
            .expect(200),
        ]);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: directChatId,
            userId: users.friend.id,
            type: "USER_MESSAGE",
            content: "Check this out",
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );
        expect(mainEvent).toEqual({ message: res.body.message });
        expect(friendEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving CLOSE message notifications upon unfriending", async () => {
        const [mainEvent, friendEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent.delete(`/friends/${users.friend.id}`).expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: directChatId,
          userId: users.main.id,
          type: "CLOSE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { targetUserId: users.friend.id },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);
      });

      it("succeeds receiving OPEN message notifications upon re-friending", async () => {
        await users.main.agent
          .post("/requests")
          .send({ username: users.friend.username })
          .expect(200);

        const [mainEvent, friendEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.friend.agent.post(`/friends/${users.main.id}`).expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: directChatId,
          userId: users.friend.id,
          type: "OPEN",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { targetUserId: users.main.id },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);
      });
    });

    describe("group chat messages", () => {
      let groupId;
      let groupChatId;

      beforeAll(async () => {
        const userIds = Object.values(users).map((user) => user.id);
        await cleanupGroups(userIds);
        await cleanupRelationships(userIds);

        const friendships = [
          getFriendshipKey(users.main.id, users.friend.id),
          getFriendshipKey(users.main.id, users.third.id),
          getFriendshipKey(users.main.id, users.exmember.id),
        ];
        await prisma.friendship.createMany({ data: friendships });
        await prisma.chat.createMany({ data: friendships });
      });

      it("succeeds receiving OPEN message notifications upon group creation", async () => {
        const [mainEvent, friendEvent, exmemberEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.exmember.socket, "add_message"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember"],
            "add_message",
          ),
          users.main.agent
            .post("/groups")
            .send({
              name: "Test Group",
              memberIds: [users.friend.id, users.exmember.id],
            })
            .expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: expect.any(Number),
          userId: users.main.id,
          type: "OPEN",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { isOldestMessage: true },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);
        expect(exmemberEvent).toEqual(mainEvent);

        groupChatId = mainEvent.message.chatId;
        const chat = await prisma.chat.findUnique({
          where: { id: groupChatId },
          select: { groupId: true },
        });
        groupId = chat.groupId;
      });

      it("stops sending notifications to an ex-member after leaving and upon reconnecting", async () => {
        const [mainLeaveEvent, friendLeaveEvent, exmemberLeaveEvent] =
          await Promise.all([
            waitForEvent(users.main.socket, "add_message"),
            waitForEvent(users.friend.socket, "add_message"),
            waitForEvent(users.exmember.socket, "add_message"),
            expectOthersNoEvent(
              users,
              ["main", "friend", "exmember"],
              "add_message",
            ),
            users.exmember.agent
              .delete(`/groups/${groupId}/members/me`)
              .expect(200),
          ]);

        const expectedLeaveMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.exmember.id,
          type: "LEAVE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: null,
        });

        expect(mainLeaveEvent).toEqual({ message: expectedLeaveMessage });
        expect(friendLeaveEvent).toEqual(mainLeaveEvent);
        expect(exmemberLeaveEvent).toEqual(mainLeaveEvent);

        users.exmember.socket.disconnect();
        users.exmember.socket.connect();
        await new Promise((resolve) =>
          users.exmember.socket.once("connect", resolve),
        );

        const [mainMsgEvent, friendMsgEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "After exmember left" })
            .expect(200),
        ]);

        expect(mainMsgEvent).toEqual({ message: res.body.message });
        expect(friendMsgEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving USER_MESSAGE notifications for group text messages", async () => {
        const [mainEvent, friendEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.friend.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "Hello group!" })
            .expect(200),
        ]);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: groupChatId,
            userId: users.friend.id,
            type: "USER_MESSAGE",
            content: "Hello group!",
            attachmentUrl: null,
            metadata: null,
          }),
        );
        expect(mainEvent).toEqual({ message: res.body.message });
        expect(friendEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving USER_MESSAGE notifications for group attachment messages", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/group-pic.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const [mainEvent, friendEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .attach("attachment", Buffer.from("fake-image"), {
              filename: "group.png",
              contentType: "image/png",
            })
            .expect(200),
        ]);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: groupChatId,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: null,
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );
        expect(mainEvent).toEqual({ message: res.body.message });
        expect(friendEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving PROFILE_UPDATE message notifications upon group update", async () => {
        const [mainEvent, friendEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent
            .patch(`/groups/${groupId}`)
            .send({
              name: "Updated Group",
              description: "New group description",
            })
            .expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.main.id,
          type: "PROFILE_UPDATE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: {
            updatedFields: {
              name: "Updated Group",
              description: "New group description",
            },
          },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);
      });

      it("succeeds receiving JOIN message notifications when adding a member and subsequent messages", async () => {
        const [mainJoinEvent, friendJoinEvent, thirdJoinEvent] =
          await Promise.all([
            waitForEvent(users.main.socket, "add_message"),
            waitForEvent(users.friend.socket, "add_message"),
            waitForEvent(users.third.socket, "add_message"),
            expectOthersNoEvent(
              users,
              ["main", "friend", "third"],
              "add_message",
            ),
            users.main.agent
              .post(`/groups/${groupId}/members`)
              .send({ memberId: users.third.id })
              .expect(200),
          ]);

        const expectedJoinMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.main.id,
          type: "JOIN",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { targetUserId: users.third.id },
        });

        expect(mainJoinEvent).toEqual({ message: expectedJoinMessage });
        expect(friendJoinEvent).toEqual(mainJoinEvent);
        expect(thirdJoinEvent).toEqual(mainJoinEvent);

        const [mainMsgEvent, friendMsgEvent, thirdMsgEvent, , res] =
          await Promise.all([
            waitForEvent(users.main.socket, "add_message"),
            waitForEvent(users.friend.socket, "add_message"),
            waitForEvent(users.third.socket, "add_message"),
            expectOthersNoEvent(
              users,
              ["main", "friend", "third"],
              "add_message",
            ),
            users.third.agent
              .post(`/chats/${groupChatId}/messages`)
              .send({ content: "Happy to be here!" })
              .expect(200),
          ]);

        expect(mainMsgEvent).toEqual({ message: res.body.message });
        expect(friendMsgEvent).toEqual({ message: res.body.message });
        expect(thirdMsgEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving ROLE_UPDATE message notifications upon member role update", async () => {
        const [mainEvent, friendEvent, thirdEvent] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.third.socket, "add_message"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "third"],
            "add_message",
          ),
          users.main.agent
            .patch(`/groups/${groupId}/members/${users.third.id}`)
            .send({ role: "ADMIN" })
            .expect(200),
        ]);

        const expectedMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.main.id,
          type: "ROLE_UPDATE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { targetUserId: users.third.id, role: "ADMIN" },
        });

        expect(mainEvent).toEqual({ message: expectedMessage });
        expect(friendEvent).toEqual(mainEvent);
        expect(thirdEvent).toEqual(mainEvent);
      });

      it("succeeds receiving LEAVE message notifications when a member is removed and stops receiving subsequent messages", async () => {
        const [mainLeaveEvent, friendLeaveEvent, thirdLeaveEvent] =
          await Promise.all([
            waitForEvent(users.main.socket, "add_message"),
            waitForEvent(users.friend.socket, "add_message"),
            waitForEvent(users.third.socket, "add_message"),
            expectOthersNoEvent(
              users,
              ["main", "friend", "third"],
              "add_message",
            ),
            users.main.agent
              .delete(`/groups/${groupId}/members/${users.third.id}`)
              .expect(200),
          ]);

        const expectedLeaveMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.main.id,
          type: "LEAVE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { targetUserId: users.third.id },
        });

        expect(mainLeaveEvent).toEqual({ message: expectedLeaveMessage });
        expect(friendLeaveEvent).toEqual(mainLeaveEvent);
        expect(thirdLeaveEvent).toEqual(mainLeaveEvent);

        const [mainMsgEvent, friendMsgEvent, , res] = await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "After removal" })
            .expect(200),
        ]);

        expect(mainMsgEvent).toEqual({ message: res.body.message });
        expect(friendMsgEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving LEAVE and promotion ROLE_UPDATE notifications when admin leaves", async () => {
        const mainEvents = [];
        const mainListener = (data) => mainEvents.push(data);
        users.main.socket.on("add_message", mainListener);

        const [friendEvents] = await Promise.all([
          waitForEvents(users.friend.socket, "add_message", 2),
          expectOthersNoEvent(users, ["main", "friend"], "add_message"),
          users.main.agent.delete(`/groups/${groupId}/members/me`).expect(200),
        ]);

        await new Promise((resolve) => setTimeout(resolve, 50));
        users.main.socket.off("add_message", mainListener);

        const expectedLeaveMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.main.id,
          type: "LEAVE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: null,
        });

        const expectedPromotionMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.friend.id,
          type: "ROLE_UPDATE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: { role: "ADMIN" },
        });

        expect(mainEvents).toEqual([{ message: expectedLeaveMessage }]);
        expect(friendEvents).toEqual([
          { message: expectedLeaveMessage },
          { message: expectedPromotionMessage },
        ]);

        const [friendMsgEvent, , res] = await Promise.all([
          waitForEvent(users.friend.socket, "add_message"),
          expectOthersNoEvent(users, ["friend"], "add_message"),
          users.friend.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "After main left" })
            .expect(200),
        ]);

        expect(friendMsgEvent).toEqual({ message: res.body.message });
      });

      it("succeeds receiving CLOSE message notifications for all active members when closing a group", async () => {
        await Promise.all([
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.main.socket, "add_message"),
          users.friend.agent
            .post(`/groups/${groupId}/members`)
            .send({ memberId: users.main.id })
            .expect(200),
        ]);

        const [friendCloseEvent, mainCloseEvent] = await Promise.all([
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.main.socket, "add_message"),
          expectOthersNoEvent(users, ["friend", "main"], "add_message"),
          users.friend.agent.delete(`/groups/${groupId}/members`).expect(200),
        ]);

        const expectedCloseMessage = expect.objectContaining({
          id: expect.any(Number),
          chatId: groupChatId,
          userId: users.friend.id,
          type: "CLOSE",
          sentAt: expect.any(String),
          content: null,
          attachmentUrl: null,
          metadata: null,
        });

        expect(friendCloseEvent).toEqual({ message: expectedCloseMessage });
        expect(mainCloseEvent).toEqual(friendCloseEvent);
      });
    });
  });

  describe("testing user notifications", () => {
    let sharedGroupId;

    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await cleanupGroups(userIds);
      await cleanupRelationships(userIds);

      await prisma.friendship.createMany({
        data: [
          getFriendshipKey(users.main.id, users.friend.id),
          getFriendshipKey(users.friend.id, users.third.id),
          {
            ...getFriendshipKey(users.main.id, users.exmember.id),
            endedAt: new Date(),
          },
        ],
      });

      const [openEvent] = await Promise.all([
        waitForEvent(users.friend.socket, "add_message"),
        waitForEvent(users.main.socket, "add_message"),
        waitForEvent(users.third.socket, "add_message"),
        users.friend.agent
          .post("/groups")
          .send({
            name: "Shared Profile Group",
            memberIds: [users.main.id, users.third.id],
          })
          .expect(200),
      ]);

      const chat = await prisma.chat.findUnique({
        where: { id: openEvent.message.chatId },
        select: { groupId: true },
      });
      sharedGroupId = chat.groupId;
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("delivers deduplicated update_user notifications to self, active friends, and shared group members", async () => {
      const friendEvents = [];
      const friendListener = (data) => friendEvents.push(data);
      users.friend.socket.on("update_user", friendListener);

      const [mainEvent, , thirdEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_user"),
        waitForEvent(users.friend.socket, "update_user"),
        waitForEvent(users.third.socket, "update_user"),
        expectOthersNoEvent(users, ["main", "friend", "third"], "update_user"),
        users.main.agent
          .patch("/users/me")
          .send({
            alias: "Main Alias",
            description: "Updated bio",
          })
          .expect(200),
      ]);

      await new Promise((resolve) => setTimeout(resolve, 50));
      users.friend.socket.off("update_user", friendListener);

      const expected = {
        user: {
          id: users.main.id,
          alias: "Main Alias",
          description: "Updated bio",
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(thirdEvent).toEqual(expected);
      expect(friendEvents).toEqual([expected]);
    });

    it("delivers update_user notifications for avatar updates and excludes former group members", async () => {
      await Promise.all([
        waitForEvent(users.third.socket, "update_group"),
        users.third.agent
          .delete(`/groups/${sharedGroupId}/members/me`)
          .expect(200),
      ]);

      const uploadedUrl = "https://res.cloudinary.com/demo/user-avatar.png";
      jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: uploadedUrl });

      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_user"),
        waitForEvent(users.friend.socket, "update_user"),
        expectOthersNoEvent(users, ["main", "friend"], "update_user"),
        users.main.agent
          .patch("/users/me")
          .attach("avatar", Buffer.from("fake-avatar"), {
            filename: "avatar.png",
            contentType: "image/png",
          })
          .expect(200),
      ]);

      const expected = {
        user: {
          id: users.main.id,
          avatarUrl: uploadedUrl,
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
    });
  });

  describe("testing group notifications", () => {
    let groupId;
    let groupChatId;

    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await prisma.group.deleteMany({
        where: { memberships: { some: { userId: { in: userIds } } } },
      });
      await cleanupRelationships(userIds);

      const friendships = [
        getFriendshipKey(users.main.id, users.friend.id),
        getFriendshipKey(users.main.id, users.third.id),
        getFriendshipKey(users.main.id, users.exmember.id),
      ];
      await prisma.friendship.createMany({ data: friendships });
      await prisma.chat.createMany({ data: friendships });

      const [openEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_message"),
        users.main.agent
          .post("/groups")
          .send({
            name: "Group Notif Test",
            memberIds: [users.friend.id, users.exmember.id],
          })
          .expect(200),
      ]);

      groupChatId = openEvent.message.chatId;
      const chat = await prisma.chat.findUnique({
        where: { id: groupChatId },
        select: { groupId: true },
      });
      groupId = chat.groupId;
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("succeeds receiving update_group notifications for profile field updates", async () => {
      const [mainEvent, friendEvent, exmemberEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_group"),
        waitForEvent(users.friend.socket, "update_group"),
        waitForEvent(users.exmember.socket, "update_group"),
        expectOthersNoEvent(
          users,
          ["main", "friend", "exmember"],
          "update_group",
        ),
        users.main.agent
          .patch(`/groups/${groupId}`)
          .send({
            name: "Renamed Group",
            description: "Updated group bio",
          })
          .expect(200),
      ]);

      const expected = {
        group: {
          id: groupId,
          name: "Renamed Group",
          description: "Updated group bio",
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
      expect(exmemberEvent).toEqual(expected);
    });

    it("succeeds receiving update_group notifications for avatar updates", async () => {
      const uploadedUrl = "https://res.cloudinary.com/demo/group-avatar.png";
      jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: uploadedUrl });

      const [mainEvent, friendEvent, exmemberEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_group"),
        waitForEvent(users.friend.socket, "update_group"),
        waitForEvent(users.exmember.socket, "update_group"),
        expectOthersNoEvent(
          users,
          ["main", "friend", "exmember"],
          "update_group",
        ),
        users.main.agent
          .patch(`/groups/${groupId}`)
          .attach("avatar", Buffer.from("fake-avatar"), {
            filename: "group-avatar.png",
            contentType: "image/png",
          })
          .expect(200),
      ]);

      const expected = {
        group: {
          id: groupId,
          avatarUrl: uploadedUrl,
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
      expect(exmemberEvent).toEqual(expected);
    });

    it("succeeds receiving update_group notification only for the removed member", async () => {
      const [exmemberEvent] = await Promise.all([
        waitForEvent(users.exmember.socket, "update_group"),
        expectOthersNoEvent(users, ["exmember"], "update_group"),
        users.main.agent
          .delete(`/groups/${groupId}/members/${users.exmember.id}`)
          .expect(200),
      ]);

      expect(exmemberEvent).toEqual({
        group: {
          id: groupId,
          description: null,
          memberships: null,
        },
      });
    });

    it("re-adds an ex-member to the group room and resumes group notifications", async () => {
      const [mainJoinEvent, friendJoinEvent, exmemberJoinEvent] =
        await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.exmember.socket, "add_message"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember"],
            "add_message",
          ),
          users.main.agent
            .post(`/groups/${groupId}/members`)
            .send({ memberId: users.exmember.id })
            .expect(200),
        ]);

      expect(exmemberJoinEvent.message).toEqual(
        expect.objectContaining({
          chatId: groupChatId,
          userId: users.main.id,
          type: "JOIN",
          metadata: { targetUserId: users.exmember.id },
        }),
      );
      expect(mainJoinEvent).toEqual(exmemberJoinEvent);
      expect(friendJoinEvent).toEqual(exmemberJoinEvent);

      const [mainMsgEvent, friendMsgEvent, exmemberMsgEvent, , res] =
        await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          waitForEvent(users.friend.socket, "add_message"),
          waitForEvent(users.exmember.socket, "add_message"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember"],
            "add_message",
          ),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "Welcome back!" })
            .expect(200),
        ]);

      expect(mainMsgEvent).toEqual({ message: res.body.message });
      expect(friendMsgEvent).toEqual({ message: res.body.message });
      expect(exmemberMsgEvent).toEqual({ message: res.body.message });
    });

    it("automatically rejoins active group rooms when a member reconnects", async () => {
      users.friend.socket.disconnect();
      users.friend.socket.connect();
      await new Promise((resolve) =>
        users.friend.socket.once("connect", resolve),
      );

      const [mainEvent, friendEvent, exmemberEvent, , res] = await Promise.all([
        waitForEvent(users.main.socket, "add_message"),
        waitForEvent(users.friend.socket, "add_message"),
        waitForEvent(users.exmember.socket, "add_message"),
        expectOthersNoEvent(
          users,
          ["main", "friend", "exmember"],
          "add_message",
        ),
        users.main.agent
          .post(`/chats/${groupChatId}/messages`)
          .send({ content: "After reconnect" })
          .expect(200),
      ]);

      expect(mainEvent).toEqual({ message: res.body.message });
      expect(friendEvent).toEqual({ message: res.body.message });
      expect(exmemberEvent).toEqual({ message: res.body.message });
    });

    it("delivers notifications to and removes all active sockets for a multi-session user", async () => {
      const secondLogin = await request(server)
        .post("/login")
        .send({
          username: users.exmember.username,
          password: users.exmember.password,
        })
        .expect(200);

      const secondSocket = ioc(`http://localhost:${server.address().port}`, {
        extraHeaders: { Cookie: secondLogin.headers["set-cookie"] },
      });
      await new Promise((resolve) => secondSocket.once("connect", resolve));

      try {
        const [
          firstUserEvent,
          secondUserEvent,
          mainUserEvent,
          friendUserEvent,
        ] = await Promise.all([
          waitForEvent(users.exmember.socket, "update_user"),
          waitForEvent(secondSocket, "update_user"),
          waitForEvent(users.main.socket, "update_user"),
          waitForEvent(users.friend.socket, "update_user"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember"],
            "update_user",
          ),
          users.exmember.agent
            .patch("/users/me")
            .send({ alias: "Multi Session Member" })
            .expect(200),
        ]);

        const expectedUserUpdate = {
          user: {
            id: users.exmember.id,
            alias: "Multi Session Member",
          },
        };
        expect(firstUserEvent).toEqual(expectedUserUpdate);
        expect(secondUserEvent).toEqual(expectedUserUpdate);
        expect(mainUserEvent).toEqual(expectedUserUpdate);
        expect(friendUserEvent).toEqual(expectedUserUpdate);

        const [firstMsgEvent, secondMsgEvent, , res] = await Promise.all([
          waitForEvent(users.exmember.socket, "add_message"),
          waitForEvent(secondSocket, "add_message"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember"],
            "add_message",
          ),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "Broadcast to both sessions" })
            .expect(200),
        ]);

        expect(firstMsgEvent).toEqual({ message: res.body.message });
        expect(secondMsgEvent).toEqual({ message: res.body.message });

        const [firstGroupEvent, secondGroupEvent] = await Promise.all([
          waitForEvent(users.exmember.socket, "update_group"),
          waitForEvent(secondSocket, "update_group"),
          expectOthersNoEvent(users, ["exmember"], "update_group"),
          users.main.agent
            .delete(`/groups/${groupId}/members/${users.exmember.id}`)
            .expect(200),
        ]);

        const expectedGroupUpdate = {
          group: {
            id: groupId,
            description: null,
            memberships: null,
          },
        };
        expect(firstGroupEvent).toEqual(expectedGroupUpdate);
        expect(secondGroupEvent).toEqual(expectedGroupUpdate);

        await Promise.all([
          waitForEvent(users.main.socket, "add_message"),
          expectNoEvent(users.exmember.socket, "add_message"),
          expectNoEvent(secondSocket, "add_message"),
          users.main.agent
            .post(`/chats/${groupChatId}/messages`)
            .send({ content: "After exmember removed from both sessions" })
            .expect(200),
        ]);
      } finally {
        secondSocket.disconnect();
      }
    });

    it("succeeds receiving update_group notification only for the leaving member", async () => {
      const [friendEvent] = await Promise.all([
        waitForEvent(users.friend.socket, "update_group"),
        expectOthersNoEvent(users, ["friend"], "update_group"),
        users.friend.agent.delete(`/groups/${groupId}/members/me`).expect(200),
      ]);

      expect(friendEvent).toEqual({
        group: {
          id: groupId,
          description: null,
          memberships: null,
        },
      });
    });

    it("succeeds receiving update_group notification when the last member leaves", async () => {
      const [mainEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_group"),
        expectOthersNoEvent(users, ["main"], "update_group"),
        users.main.agent.delete(`/groups/${groupId}/members/me`).expect(200),
      ]);

      expect(mainEvent).toEqual({
        group: {
          id: groupId,
          description: null,
          memberships: null,
        },
      });
    });

    it("succeeds receiving update_group notifications for all active members when closing a group", async () => {
      const [openEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_message"),
        waitForEvent(users.friend.socket, "add_message"),
        waitForEvent(users.third.socket, "add_message"),
        users.main.agent
          .post("/groups")
          .send({
            name: "Group To Close",
            memberIds: [users.friend.id, users.third.id],
          })
          .expect(200),
      ]);

      const { groupId: closingGroupId } = await prisma.chat.findUnique({
        where: { id: openEvent.message.chatId },
        select: { groupId: true },
      });

      await Promise.all([
        waitForEvent(users.third.socket, "update_group"),
        users.main.agent
          .delete(`/groups/${closingGroupId}/members/${users.third.id}`)
          .expect(200),
      ]);

      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "update_group"),
        waitForEvent(users.friend.socket, "update_group"),
        expectOthersNoEvent(users, ["main", "friend"], "update_group"),
        users.main.agent
          .delete(`/groups/${closingGroupId}/members`)
          .expect(200),
      ]);

      const expected = {
        group: {
          id: closingGroupId,
          description: null,
          memberships: null,
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
    });
  });

  describe("testing membership notifications", () => {
    let groupId;

    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await prisma.group.deleteMany({
        where: { memberships: { some: { userId: { in: userIds } } } },
      });
      await cleanupRelationships(userIds);

      const friendships = [
        getFriendshipKey(users.main.id, users.friend.id),
        getFriendshipKey(users.main.id, users.third.id),
        getFriendshipKey(users.main.id, users.exmember.id),
      ];
      await prisma.friendship.createMany({ data: friendships });
      await prisma.chat.createMany({ data: friendships });

      const [openEvent] = await Promise.all([
        waitForEvent(users.main.socket, "add_message"),
        users.main.agent
          .post("/groups")
          .send({
            name: "Membership Notif Test",
            memberIds: [users.friend.id, users.exmember.id],
          })
          .expect(200),
      ]);

      const chat = await prisma.chat.findUnique({
        where: { id: openEvent.message.chatId },
        select: { groupId: true },
      });
      groupId = chat.groupId;
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("succeeds receiving add_membership notifications for all members including the added member", async () => {
      const [mainEvent, friendEvent, exmemberEvent, thirdEvent] =
        await Promise.all([
          waitForEvent(users.main.socket, "add_membership"),
          waitForEvent(users.friend.socket, "add_membership"),
          waitForEvent(users.exmember.socket, "add_membership"),
          waitForEvent(users.third.socket, "add_membership"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember", "third"],
            "add_membership",
          ),
          users.main.agent
            .post(`/groups/${groupId}/members`)
            .send({ memberId: users.third.id })
            .expect(200),
        ]);

      const expected = {
        membership: {
          userId: users.third.id,
          groupId,
          role: "MEMBER",
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
      expect(exmemberEvent).toEqual(expected);
      expect(thirdEvent).toEqual(expected);
    });

    it("succeeds receiving update_membership notifications upon role update", async () => {
      const [mainEvent, friendEvent, exmemberEvent, thirdEvent] =
        await Promise.all([
          waitForEvent(users.main.socket, "update_membership"),
          waitForEvent(users.friend.socket, "update_membership"),
          waitForEvent(users.exmember.socket, "update_membership"),
          waitForEvent(users.third.socket, "update_membership"),
          expectOthersNoEvent(
            users,
            ["main", "friend", "exmember", "third"],
            "update_membership",
          ),
          users.main.agent
            .patch(`/groups/${groupId}/members/${users.third.id}`)
            .send({ role: "ADMIN" })
            .expect(200),
        ]);

      const expected = {
        membership: {
          userId: users.third.id,
          groupId,
          role: "ADMIN",
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
      expect(exmemberEvent).toEqual(expected);
      expect(thirdEvent).toEqual(expected);
    });

    it("succeeds receiving remove_membership notifications for remaining members when removing a member", async () => {
      const [mainEvent, friendEvent, exmemberEvent] = await Promise.all([
        waitForEvent(users.main.socket, "remove_membership"),
        waitForEvent(users.friend.socket, "remove_membership"),
        waitForEvent(users.exmember.socket, "remove_membership"),
        expectOthersNoEvent(
          users,
          ["main", "friend", "exmember"],
          "remove_membership",
        ),
        users.main.agent
          .delete(`/groups/${groupId}/members/${users.third.id}`)
          .expect(200),
      ]);

      const expected = {
        membership: {
          userId: users.third.id,
          groupId,
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
      expect(exmemberEvent).toEqual(expected);
    });

    it("succeeds receiving remove_membership notifications without promotion when a regular member leaves", async () => {
      const [mainEvent, friendEvent] = await Promise.all([
        waitForEvent(users.main.socket, "remove_membership"),
        waitForEvent(users.friend.socket, "remove_membership"),
        expectOthersNoEvent(users, ["main", "friend"], "remove_membership"),
        expectOthersNoEvent(users, [], "update_membership"),
        users.exmember.agent
          .delete(`/groups/${groupId}/members/me`)
          .expect(200),
      ]);

      const expected = {
        membership: {
          userId: users.exmember.id,
          groupId,
          role: "MEMBER",
        },
      };

      expect(mainEvent).toEqual(expected);
      expect(friendEvent).toEqual(expected);
    });

    it("succeeds receiving remove_membership and promotion update_membership notifications when admin leaves", async () => {
      const [friendRemoveEvent, friendUpdateEvent] = await Promise.all([
        waitForEvent(users.friend.socket, "remove_membership"),
        waitForEvent(users.friend.socket, "update_membership"),
        expectOthersNoEvent(users, ["friend"], "remove_membership"),
        expectOthersNoEvent(users, ["friend"], "update_membership"),
        users.main.agent.delete(`/groups/${groupId}/members/me`).expect(200),
      ]);

      expect(friendRemoveEvent).toEqual({
        membership: {
          userId: users.main.id,
          groupId,
          role: "ADMIN",
        },
      });
      expect(friendUpdateEvent).toEqual({
        membership: {
          userId: users.friend.id,
          groupId,
          role: "ADMIN",
        },
      });
    });

    it("emits no remove_membership or update_membership notifications when the last member leaves", async () => {
      await Promise.all([
        expectOthersNoEvent(users, [], "remove_membership"),
        expectOthersNoEvent(users, [], "update_membership"),
        users.friend.agent.delete(`/groups/${groupId}/members/me`).expect(200),
      ]);
    });
  });

  describe("testing presence notifications", () => {
    beforeAll(async () => {
      const userIds = Object.values(users).map((user) => user.id);
      await cleanupGroups(userIds);
      await cleanupRelationships(userIds);

      // Ensure all sockets are connected before setting up presence test topology
      await Promise.all(
        Object.values(users)
          .filter((user) => !user.socket.connected)
          .map((user) => {
            const connected = waitForEvent(user.socket, "connect");
            user.socket.connect();
            return connected;
          }),
      );

      await prisma.friendship.createMany({
        data: [
          getFriendshipKey(users.main.id, users.friend.id),
          getFriendshipKey(users.friend.id, users.third.id),
          {
            ...getFriendshipKey(users.main.id, users.exmember.id),
            endedAt: new Date(),
          },
        ],
      });

      await Promise.all([
        waitForEvent(users.friend.socket, "add_message"),
        waitForEvent(users.main.socket, "add_message"),
        waitForEvent(users.third.socket, "add_message"),
        users.friend.agent
          .post("/groups")
          .send({
            name: "Presence Shared Group",
            memberIds: [users.main.id, users.third.id],
          })
          .expect(200),
      ]);
    });

    afterAll(() => {
      for (const user of Object.values(users)) {
        user.socket.removeAllListeners();
      }
    });

    it("exposes online friend IDs via online_friends on socket connect", async () => {
      await Promise.all([
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.friend.socket, "presence_update"),
        waitForEvent(users.third.socket, "disconnect"),
        users.third.socket.disconnect(),
      ]);

      await Promise.all([
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.friend.socket, "disconnect"),
        users.friend.socket.disconnect(),
      ]);

      const [partialOnlinePayload] = await Promise.all([
        waitForEvent(users.friend.socket, "online_friends"),
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.friend.socket, "connect"),
        users.friend.socket.connect(),
      ]);

      expect(partialOnlinePayload).toEqual({
        onlineFriendIds: [users.main.id],
      });

      await Promise.all([
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.friend.socket, "presence_update"),
        waitForEvent(users.third.socket, "connect"),
        users.third.socket.connect(),
      ]);

      await Promise.all([
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.third.socket, "presence_update"),
        waitForEvent(users.friend.socket, "disconnect"),
        users.friend.socket.disconnect(),
      ]);

      const [allOnlinePayload] = await Promise.all([
        waitForEvent(users.friend.socket, "online_friends"),
        waitForEvent(users.main.socket, "presence_update"),
        waitForEvent(users.third.socket, "presence_update"),
        waitForEvent(users.friend.socket, "connect"),
        users.friend.socket.connect(),
      ]);

      expect(allOnlinePayload.onlineFriendIds).toEqual(
        expect.arrayContaining([users.main.id, users.third.id]),
      );
      expect(allOnlinePayload.onlineFriendIds).toHaveLength(2);
    });

    it("broadcasts deduplicated presence_update events and persists lastSeenAt upon disconnect", async () => {
      const friendEvents = [];
      const friendListener = (data) => friendEvents.push(data);
      users.friend.socket.on("presence_update", friendListener);

      const [friendOfflineEvent, thirdOfflineEvent] = await Promise.all([
        waitForEvent(users.friend.socket, "presence_update"),
        waitForEvent(users.third.socket, "presence_update"),
        expectOthersNoEvent(users, ["friend", "third"], "presence_update"),
        waitForEvent(users.main.socket, "disconnect"),
        users.main.socket.disconnect(),
      ]);

      await new Promise((resolve) => setTimeout(resolve, 50));
      users.friend.socket.off("presence_update", friendListener);

      expect(friendOfflineEvent).toEqual({
        userId: users.main.id,
        isOnline: false,
        lastSeenAt: expect.any(String),
      });
      expect(thirdOfflineEvent).toEqual(friendOfflineEvent);
      expect(friendEvents).toHaveLength(1);

      const userRes = await users.friend.agent
        .get(`/users/${users.main.id}`)
        .expect(200);
      expect(userRes.body.user.lastSeenAt).toBe(friendOfflineEvent.lastSeenAt);

      const friendOnlineEvents = [];
      const friendOnlineListener = (data) => friendOnlineEvents.push(data);
      users.friend.socket.on("presence_update", friendOnlineListener);

      const [friendOnlineEvent, thirdOnlineEvent] = await Promise.all([
        waitForEvent(users.friend.socket, "presence_update"),
        waitForEvent(users.third.socket, "presence_update"),
        expectOthersNoEvent(users, ["friend", "third"], "presence_update"),
        waitForEvent(users.main.socket, "connect"),
        users.main.socket.connect(),
      ]);

      await new Promise((resolve) => setTimeout(resolve, 50));
      users.friend.socket.off("presence_update", friendOnlineListener);

      expect(friendOnlineEvent).toEqual({
        userId: users.main.id,
        isOnline: true,
      });
      expect(thirdOnlineEvent).toEqual(friendOnlineEvent);
      expect(friendOnlineEvents).toHaveLength(1);
    });

    it("keeps a multi-tab user online until their last socket disconnects", async () => {
      const beforeUser = await prisma.user.findUnique({
        where: { id: users.main.id },
        select: { lastSeenAt: true },
      });

      const secondLogin = await request(server)
        .post("/login")
        .send({
          username: users.main.username,
          password: users.main.password,
        })
        .expect(200);

      const secondSocket = ioc(`http://localhost:${server.address().port}`, {
        extraHeaders: { Cookie: secondLogin.headers["set-cookie"] },
      });

      try {
        await Promise.all([
          waitForEvent(secondSocket, "connect"),
          waitForEvent(secondSocket, "online_friends"),
          expectOthersNoEvent(users, [], "presence_update"),
        ]);

        // Disconnect second tab while first tab remains connected -> should stay online
        await Promise.all([
          waitForEvent(secondSocket, "disconnect"),
          expectOthersNoEvent(users, [], "presence_update"),
          secondSocket.disconnect(),
        ]);

        const midUser = await prisma.user.findUnique({
          where: { id: users.main.id },
          select: { lastSeenAt: true },
        });
        expect(midUser.lastSeenAt).toEqual(beforeUser.lastSeenAt);

        // Disconnect last remaining tab -> should now mark offline and update lastSeenAt
        const [friendOfflineEvent, thirdOfflineEvent] = await Promise.all([
          waitForEvent(users.friend.socket, "presence_update"),
          waitForEvent(users.third.socket, "presence_update"),
          expectOthersNoEvent(users, ["friend", "third"], "presence_update"),
          waitForEvent(users.main.socket, "disconnect"),
          users.main.socket.disconnect(),
        ]);

        expect(friendOfflineEvent).toEqual({
          userId: users.main.id,
          isOnline: false,
          lastSeenAt: expect.any(String),
        });
        expect(thirdOfflineEvent).toEqual(friendOfflineEvent);

        const afterUser = await prisma.user.findUnique({
          where: { id: users.main.id },
          select: { lastSeenAt: true },
        });
        expect(afterUser.lastSeenAt.toISOString()).toBe(
          friendOfflineEvent.lastSeenAt,
        );
        expect(afterUser.lastSeenAt.getTime()).toBeGreaterThan(
          beforeUser.lastSeenAt.getTime(),
        );

        await Promise.all([
          waitForEvent(users.friend.socket, "presence_update"),
          waitForEvent(users.third.socket, "presence_update"),
          waitForEvent(users.main.socket, "connect"),
          users.main.socket.connect(),
        ]);
      } finally {
        secondSocket.disconnect();
      }
    });
  });
});
