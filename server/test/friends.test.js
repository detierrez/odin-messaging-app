const request = require("supertest");
const { store } = require("../middlewares/session");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
const app = require("../app");
const {
  seedUsers,
  loginAgent,
  cleanupRelationships,
  cleanupUsers,
  getFriendshipKey,
  mockSocketIo,
} = require("./utils");

describe("Testing friends routes", () => {
  const users = {
    main: { username: "frdmain", password: "password123" },
    friendA: { username: "frda", password: "password123" },
    friendB: { username: "frdb", password: "password123" },
    exFriend: { username: "frdex", password: "password123" },
    newFriend: { username: "frdnew", password: "password123" },
    idol: { username: "frdidol", password: "password123" },
    stranger: { username: "frdstranger", password: "password123" },
  };

  let friendships;
  let requests;
  let chats;
  let agent;

  beforeAll(async () => {
    mockSocketIo();
    await seedUsers(users);

    requests = [
      { senderId: users.main.id, receiverId: users.idol.id },
      { senderId: users.newFriend.id, receiverId: users.main.id },
      { senderId: users.exFriend.id, receiverId: users.main.id },
    ];

    friendships = [
      getFriendshipKey(users.main.id, users.friendA.id),
      getFriendshipKey(users.main.id, users.friendB.id),
      {
        ...getFriendshipKey(users.main.id, users.exFriend.id),
        endedAt: new Date(),
      },
    ];

    chats = [
      getFriendshipKey(users.main.id, users.friendA.id),
      getFriendshipKey(users.main.id, users.friendB.id),
      getFriendshipKey(users.main.id, users.exFriend.id),
    ];

    agent = await loginAgent(app, users.main);
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    const ids = Object.values(users).map((user) => user.id);
    await cleanupRelationships(ids);
    await prisma.request.createMany({ data: requests });
    await prisma.friendship.createMany({ data: friendships });
    await prisma.chat.createMany({ data: chats });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanupUsers(users);
    await store.shutdown();
  });

  it("returns 401 if not logged in", async () => {
    await request(app).get("/friends").expect(401);
    await request(app).post(`/friends/${users.newFriend.id}`).expect(401);
    await request(app).delete(`/friends/${users.friendA.id}`).expect(401);
  });

  describe("GET /friends", () => {
    it("returns active friends", async () => {
      const response = await agent.get("/friends").expect(200);

      expect(response.body.friendIds).toEqual(
        expect.arrayContaining([users.friendA.id, users.friendB.id]),
      );

      expect(response.body.friendIds).toEqual(
        expect.not.arrayContaining([
          users.exFriend.id,
          users.newFriend.id,
          users.stranger.id,
        ]),
      );
    });

    it("returns empty array if user has no friends", async () => {
      await prisma.friendship.deleteMany({
        where: {
          OR: [
            getFriendshipKey(users.main.id, users.friendA.id),
            getFriendshipKey(users.main.id, users.friendB.id),
          ],
        },
      });

      const response = await agent.get("/friends").expect(200);

      expect(response.body.friendIds).toEqual([]);
    });
  });

  describe("POST /friends/:friendId", () => {
    it("returns 422 if friendId is not an integer", async () => {
      const response = await agent.post("/friends/not-an-id").expect(422);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "friendId",
              location: "params",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if trying to befriend oneself", async () => {
      const response = await agent
        .post(`/friends/${users.main.id}`)
        .expect(422);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You cannot befriend yourself",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if user does not exist", async () => {
      const response = await agent.post("/friends/99999999").expect(404);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
        }),
      );
    });

    it("returns 409 if there is no request", async () => {
      const response = await agent
        .post(`/friends/${users.stranger.id}`)
        .expect(409);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You do not have a friend request from this user",
            }),
          ]),
        }),
      );
    });

    it("returns 409 if there is a sent request", async () => {
      const response = await agent
        .post(`/friends/${users.idol.id}`)
        .expect(409);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You do not have a friend request from this user",
            }),
          ]),
        }),
      );
    });

    it("adds friend if there is a received request", async () => {
      const response = await agent
        .post(`/friends/${users.newFriend.id}`)
        .expect(200);

      expect(response.body).toEqual({ friendId: users.newFriend.id });

      const deletedRequest = await prisma.request.findUnique({
        where: {
          senderId_receiverId: {
            senderId: users.newFriend.id,
            receiverId: users.main.id,
          },
        },
      });
      expect(deletedRequest).toBeNull();

      const friendship = await prisma.friendship.findUnique({
        where: {
          friendAId_friendBId: getFriendshipKey(
            users.main.id,
            users.newFriend.id,
          ),
        },
        include: { chat: { include: { messages: true } } },
      });

      expect(friendship).not.toBeNull();
      expect(friendship.endedAt).toBeNull();
      expect(friendship.chat).not.toBeNull();
      expect(friendship.chat.messages).toEqual([
        expect.objectContaining({
          type: "OPEN",
          userId: users.main.id,
          metadata: {
            targetUserId: users.newFriend.id,
            isOldestMessage: true,
          },
        }),
      ]);

      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        [users.main.id, users.newFriend.id],
        "remove_request",
        {
          request: {
            senderId: users.newFriend.id,
            receiverId: users.main.id,
          },
        },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.main.id,
        "add_friend",
        { friendId: users.newFriend.id },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.newFriend.id,
        "add_friend",
        { friendId: users.main.id },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.main.id,
        "add_chat",
        {
          chat: expect.objectContaining({
            id: friendship.chat.id,
            groupId: null,
            friendId: users.newFriend.id,
          }),
        },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.newFriend.id,
        "add_chat",
        {
          chat: expect.objectContaining({
            id: friendship.chat.id,
            groupId: null,
            friendId: users.main.id,
          }),
        },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        [users.main.id, users.newFriend.id],
        "add_message",
        {
          message: expect.objectContaining({
            chatId: friendship.chat.id,
            type: "OPEN",
            userId: users.main.id,
          }),
        },
      );
    });

    it("resumes a previously ended friendship", async () => {
      const response = await agent
        .post(`/friends/${users.exFriend.id}`)
        .expect(200);

      expect(response.body).toEqual({ friendId: users.exFriend.id });

      const friendship = await prisma.friendship.findUnique({
        where: {
          friendAId_friendBId: getFriendshipKey(
            users.main.id,
            users.exFriend.id,
          ),
        },
      });

      expect(friendship).not.toBeNull();
      expect(friendship.endedAt).toBeNull();
    });
  });

  describe("DELETE /friends/:friendId", () => {
    it("returns 422 if friendId is not an integer", async () => {
      const response = await agent.delete("/friends/not-an-id").expect(422);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "friendId",
              location: "params",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if trying to unfriend oneself", async () => {
      const response = await agent
        .delete(`/friends/${users.main.id}`)
        .expect(422);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You cannot unfriend yourself",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if user does not exist", async () => {
      const response = await agent.delete("/friends/99999999").expect(404);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
        }),
      );
    });

    it("returns 409 if not friends", async () => {
      const response = await agent
        .delete(`/friends/${users.stranger.id}`)
        .expect(409);

      expect(response.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
        }),
      );
    });

    it("ends an active friendship", async () => {
      const response = await agent
        .delete(`/friends/${users.friendA.id}`)
        .expect(200);

      expect(response.body).toEqual({ friendId: users.friendA.id });

      const updatedFriendship = await prisma.friendship.findUnique({
        where: {
          friendAId_friendBId: getFriendshipKey(
            users.main.id,
            users.friendA.id,
          ),
        },
      });
      expect(updatedFriendship.endedAt).not.toBeNull();

      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.main.id,
        "remove_friend",
        { friendId: users.friendA.id },
      );
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        users.friendA.id,
        "remove_friend",
        { friendId: users.main.id },
      );
    });
  });
});
