const request = require("supertest");
const { v2: cloudinary } = require("cloudinary");
const { store } = require("../middlewares/session");
const prisma = require("../lib/prisma");
const app = require("../app");
const {
  seedUsers,
  loginAgent,
  cleanupRelationships,
  cleanupGroups,
  cleanupUsers,
  getFriendshipKey,
  mockSocketIo,
} = require("./utils");

describe("Testing chats routes", () => {
  const users = {
    main: { username: "chatmain", password: "password123" },
    friend: { username: "chatfriend", password: "password123" },
    exFriend: { username: "chatxfriend", password: "password123" },
    outsider1: { username: "chatoutsider1", password: "password123" },
    outsider2: { username: "chatoutsider2", password: "password123" },
    lonely: { username: "chatlonely", password: "password123" },
  };

  let chats;
  let agent;
  let lonelyAgent;

  beforeAll(async () => {
    await seedUsers(users);
    agent = await loginAgent(app, users.main);
    lonelyAgent = await loginAgent(app, users.lonely);
  });

  beforeEach(async () => {
    mockSocketIo();

    const userIds = Object.values(users).map((u) => u.id);
    await cleanupGroups(userIds);
    await cleanupRelationships(userIds);

  const beforeCutoff = new Date("2026-01-01T10:00:00.000Z");
  const cutoff = new Date("2026-01-01T12:00:00.000Z");
  const afterCutoff = new Date("2026-01-01T14:00:00.000Z");

  const activeFriendshipKey = getFriendshipKey(users.main.id, users.friend.id);
  const endedFriendshipKey = getFriendshipKey(users.main.id, users.exFriend.id);
  const foreignFriendshipKey = getFriendshipKey(
    users.outsider1.id,
    users.outsider2.id,
  );

  await prisma.friendship.createMany({
    data: [
      activeFriendshipKey,
      { ...endedFriendshipKey, endedAt: cutoff },
      foreignFriendshipKey,
    ],
  });

  const activeDirect = await prisma.chat.create({
    data: {
      ...activeFriendshipKey,
      messages: {
        create: Array.from({ length: 7 }, (_, i) => ({
          userId: i % 2 === 0 ? users.main.id : users.friend.id,
          content: `Direct msg ${i + 1}`,
          sentAt: new Date(beforeCutoff.getTime() + i * 1000),
        })),
      },
    },
    include: { messages: { orderBy: { id: "asc" } } },
  });

  const endedDirect = await prisma.chat.create({
    data: {
      ...endedFriendshipKey,
      messages: {
        create: [
          {
            userId: users.main.id,
            content: "Before unfriend 1",
            sentAt: beforeCutoff,
          },
          {
            userId: users.exFriend.id,
            content: "At unfriend cutoff",
            sentAt: cutoff,
          },
          {
            userId: users.exFriend.id,
            content: "After unfriend",
            sentAt: afterCutoff,
          },
        ],
      },
    },
    include: { messages: { orderBy: { id: "asc" } } },
  });

  const foreignDirect = await prisma.chat.create({
    data: {
      ...foreignFriendshipKey,
      messages: {
        create: {
          userId: users.outsider1.id,
          content: "Outsiders only",
        },
      },
    },
    include: { messages: true },
  });

  const activeGroupRecord = await prisma.group.create({
    data: {
      name: "Active Group",
      memberships: {
        create: [
          { userId: users.main.id, role: "ADMIN" },
          { userId: users.friend.id, role: "MEMBER" },
        ],
      },
      chat: {
        create: {
          messages: {
            create: [
              { userId: users.main.id, content: "Group msg 1" },
              { userId: users.friend.id, content: "Group msg 2" },
              { userId: users.main.id, content: "Group msg 3" },
            ],
          },
        },
      },
    },
    include: {
      chat: { include: { messages: { orderBy: { id: "asc" } } } },
    },
  });

  const exitedGroupRecord = await prisma.group.create({
    data: {
      name: "Exited Group",
      memberships: {
        create: [
          { userId: users.main.id, role: "MEMBER", endedAt: cutoff },
          { userId: users.friend.id, role: "ADMIN" },
        ],
      },
      chat: {
        create: {
          messages: {
            create: [
              {
                userId: users.main.id,
                content: "Before leave",
                sentAt: beforeCutoff,
              },
              {
                userId: users.friend.id,
                content: "At leave cutoff",
                sentAt: cutoff,
              },
              {
                userId: users.friend.id,
                content: "After leave",
                sentAt: afterCutoff,
              },
            ],
          },
        },
      },
    },
    include: {
      chat: { include: { messages: { orderBy: { id: "asc" } } } },
    },
  });

  const foreignGroupRecord = await prisma.group.create({
    data: {
      name: "Foreign Group",
      memberships: {
        create: [
          { userId: users.outsider1.id, role: "ADMIN" },
          { userId: users.outsider2.id, role: "MEMBER" },
        ],
      },
      chat: {
        create: {
          messages: {
            create: {
              userId: users.outsider1.id,
              content: "Secret group msg",
            },
          },
        },
      },
    },
    include: { chat: { include: { messages: true } } },
  });

  chats = {
    activeDirect,
    endedDirect,
    foreignDirect,
    activeGroup: activeGroupRecord.chat,
    exitedGroup: exitedGroupRecord.chat,
    foreignGroup: foreignGroupRecord.chat,
  };
});

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanupUsers(users);
    await store.shutdown();
  });

  it("returns 401 if not logged in", async () => {
    await request(app).get("/chats").expect(401);
    await request(app).get("/chats/1/messages").expect(401);
    await request(app).post("/chats/1/messages").expect(401);
  });

  describe("GET /chats", () => {
    it("returns all affiliated direct and group chats with only the latest message", async () => {
      const res = await agent.get("/chats").expect(200);

      const expectedIds = [
        chats.activeDirect.id,
        chats.endedDirect.id,
        chats.activeGroup.id,
        chats.exitedGroup.id,
      ];

      expect(res.body.chats).toHaveLength(4);
      expect(res.body.chats.map((c) => c.id)).toEqual(
        expect.arrayContaining(expectedIds),
      );
      expect(res.body.chats.map((c) => c.id)).not.toContain(
        chats.foreignDirect.id,
      );
      expect(res.body.chats.map((c) => c.id)).not.toContain(
        chats.foreignGroup.id,
      );

      const activeDirectRes = res.body.chats.find(
        (c) => c.id === chats.activeDirect.id,
      );
      expect(activeDirectRes.friendId).toBe(users.friend.id);
      expect(activeDirectRes.groupId).toBeNull();
      expect(activeDirectRes).not.toHaveProperty("friendAId");
      expect(activeDirectRes).not.toHaveProperty("friendBId");
      expect(activeDirectRes.messages).toHaveLength(1);
      expect(activeDirectRes.messages[0]).toEqual(
        expect.objectContaining({
          id: chats.activeDirect.messages[6].id,
          content: "Direct msg 7",
        }),
      );

      const endedDirectRes = res.body.chats.find(
        (c) => c.id === chats.endedDirect.id,
      );
      expect(endedDirectRes.friendId).toBe(users.exFriend.id);
      expect(endedDirectRes.groupId).toBeNull();

      const activeGroupRes = res.body.chats.find(
        (c) => c.id === chats.activeGroup.id,
      );
      expect(activeGroupRes.friendId).toBeNull();
      expect(activeGroupRes.groupId).toBe(chats.activeGroup.groupId);
      expect(activeGroupRes).not.toHaveProperty("friendAId");
      expect(activeGroupRes).not.toHaveProperty("friendBId");
      expect(activeGroupRes.messages).toHaveLength(1);
      expect(activeGroupRes.messages[0]).toEqual(
        expect.objectContaining({
          id: chats.activeGroup.messages[2].id,
          content: "Group msg 3",
        }),
      );
    });

    it("returns an empty array when the user has no chats", async () => {
      const res = await lonelyAgent.get("/chats").expect(200);

      expect(res.body).toEqual({ chats: [] });
    });
  });

  describe("GET /chats/:chatId/messages", () => {
    describe("validation", () => {
      it("returns 422 if chatId is not an integer", async () => {
        const res = await agent.get("/chats/abc/messages").expect(422);

        expect(res.body).toEqual(
          expect.objectContaining({
            status: "UNPROCESSABLE_ENTITY",
            code: 422,
            errors: expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
                location: "params",
                field: "chatId",
              }),
            ]),
          }),
        );
      });

      it("returns 422 if cursor is not a positive integer", async () => {
        for (const cursor of ["abc", "0", "-5"]) {
          const res = await agent
            .get(`/chats/1/messages?cursor=${cursor}`)
            .expect(422);

          expect(res.body.errors).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
                location: "query",
                field: "cursor",
                message: "cursor must be a positive integer",
              }),
            ]),
          );
        }
      });

      it("returns 422 if limit is less than 1 or greater than 100", async () => {
        for (const limit of ["0", "-1", "101"]) {
          const res = await agent
            .get(`/chats/1/messages?limit=${limit}`)
            .expect(422);

          expect(res.body.errors).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
                location: "query",
                field: "limit",
                message: "limit must be an integer between 1 and 100",
              }),
            ]),
          );
        }
      });
    });

    it("returns 404 for a nonexistent chatId", async () => {
      await agent.get("/chats/999999/messages").expect(404);
    });

    it("returns 404 for trying to get other's direct chat", async () => {
      await agent
        .get(`/chats/${chats.foreignDirect.id}/messages`)
        .expect(404);
    });

    it("returns 404 for trying to get unaffiliated group chat", async () => {
      await agent.get(`/chats/${chats.foreignGroup.id}/messages`).expect(404);
    });

    it("succeeds getting direct chat with default limit of 5 in descending order", async () => {
      const res = await agent
        .get(`/chats/${chats.activeDirect.id}/messages`)
        .expect(200);

      expect(res.body.messages).toHaveLength(5);
      expect(res.body.messages.map((m) => m.content)).toEqual([
        "Direct msg 7",
        "Direct msg 6",
        "Direct msg 5",
        "Direct msg 4",
        "Direct msg 3",
      ]);
    });

    it("supports custom limit and cursor pagination without duplicates", async () => {
      const page1 = await agent
        .get(`/chats/${chats.activeDirect.id}/messages?limit=3`)
        .expect(200);

      expect(page1.body.messages.map((m) => m.content)).toEqual([
        "Direct msg 7",
        "Direct msg 6",
        "Direct msg 5",
      ]);

      const cursor1 = page1.body.messages[page1.body.messages.length - 1].id;
      const page2 = await agent
        .get(
          `/chats/${chats.activeDirect.id}/messages?limit=3&cursor=${cursor1}`,
        )
        .expect(200);

      expect(page2.body.messages.map((m) => m.content)).toEqual([
        "Direct msg 4",
        "Direct msg 3",
        "Direct msg 2",
      ]);

      const cursor2 = page2.body.messages[page2.body.messages.length - 1].id;
      const page3 = await agent
        .get(
          `/chats/${chats.activeDirect.id}/messages?limit=3&cursor=${cursor2}`,
        )
        .expect(200);

      expect(page3.body.messages.map((m) => m.content)).toEqual([
        "Direct msg 1",
      ]);

      const cursor3 = page3.body.messages[page3.body.messages.length - 1].id;
      const page4 = await agent
        .get(
          `/chats/${chats.activeDirect.id}/messages?limit=3&cursor=${cursor3}`,
        )
        .expect(200);

      expect(page4.body.messages).toEqual([]);
    });

    it("succeeds getting participating group chat", async () => {
      const res = await agent
        .get(`/chats/${chats.activeGroup.id}/messages`)
        .expect(200);

      expect(res.body.messages.map((m) => m.content)).toEqual([
        "Group msg 3",
        "Group msg 2",
        "Group msg 1",
      ]);
    });

    it("only returns messages sent at or before endedAt for an ended friendship", async () => {
      const res = await agent
        .get(`/chats/${chats.endedDirect.id}/messages`)
        .expect(200);

      expect(res.body.messages.map((m) => m.content)).toEqual([
        "At unfriend cutoff",
        "Before unfriend 1",
      ]);
    });

    it("only returns messages sent at or before endedAt for an exited group", async () => {
      const res = await agent
        .get(`/chats/${chats.exitedGroup.id}/messages`)
        .expect(200);

      expect(res.body.messages.map((m) => m.content)).toEqual([
        "At leave cutoff",
        "Before leave",
      ]);
    });
  });

  describe("POST /chats/:chatId/messages", () => {
    describe("validation", () => {
      it("returns 422 if chatId is not an integer", async () => {
        const res = await agent
          .post("/chats/abc/messages")
          .send({ content: "Hello" })
          .expect(422);

        expect(res.body).toEqual(
          expect.objectContaining({
            status: "UNPROCESSABLE_ENTITY",
            code: 422,
            errors: expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
                location: "params",
                field: "chatId",
              }),
            ]),
          }),
        );
      });

      it("returns 422 if neither content nor attachment is provided", async () => {
        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .send({})
          .expect(422);

        expect(res.body).toEqual(
          expect.objectContaining({
            status: "UNPROCESSABLE_ENTITY",
            code: 422,
            errors: expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
              }),
            ]),
          }),
        );
      });

      it("returns 422 if content is only whitespace without an attachment", async () => {
        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .send({ content: "   " })
          .expect(422);

        expect(res.body).toEqual(
          expect.objectContaining({
            status: "UNPROCESSABLE_ENTITY",
            code: 422,
            errors: expect.arrayContaining([
              expect.objectContaining({
                type: "VALIDATION_ERROR",
              }),
            ]),
          }),
        );
      });

      it("returns 422 if content exceeds 2048 characters", async () => {
        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .send({ content: "a".repeat(2049) })
          .expect(422);

        expect(res.body.errors).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              location: "body",
              field: "content",
              message: "Message content cannot exceed 2048 characters",
            }),
          ]),
        );
      });

      it("returns 422 if content exceeds 2048 characters even with an attachment", async () => {
        const uploadSpy = jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: "https://res.cloudinary.com/demo/too-long.png" });

        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .field("content", "a".repeat(2049))
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "pic.png",
            contentType: "image/png",
          })
          .expect(422);

        expect(uploadSpy).not.toHaveBeenCalled();
        expect(res.body.errors).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              location: "body",
              field: "content",
              message: "Message content cannot exceed 2048 characters",
            }),
          ]),
        );
      });
    });

    it("returns 404 for a nonexistent chatId", async () => {
      await agent
        .post("/chats/999999/messages")
        .send({ content: "Hello nowhere" })
        .expect(404);
    });

    describe("direct chats", () => {
      it("returns 404 for writing to ended friendship", async () => {
        await agent
          .post(`/chats/${chats.endedDirect.id}/messages`)
          .send({ content: "Should fail" })
          .expect(404);
      });

      it("returns 404 for writing to foreign direct chat", async () => {
        await agent
          .post(`/chats/${chats.foreignDirect.id}/messages`)
          .send({ content: "Should fail" })
          .expect(404);
      });

      it("succeeds sending text only and trims whitespace", async () => {
        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .send({ content: "  Hello direct!  " })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeDirect.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: "Hello direct!",
            attachmentUrl: null,
            metadata: null,
          }),
        );

        const stored = await prisma.message.findUnique({
          where: { id: res.body.message.id },
        });
        expect(stored).toMatchObject({
          chatId: chats.activeDirect.id,
          userId: users.main.id,
          type: "USER_MESSAGE",
          content: "Hello direct!",
          attachmentUrl: null,
        });
      });

      it("succeeds sending text of exact maximum length (2048 characters)", async () => {
        const maxContent = "a".repeat(2048);
        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .send({ content: maxContent })
          .expect(200);

        expect(res.body.message.content).toBe(maxContent);
      });

      it("succeeds sending attachment only", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/direct-only.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "pic.png",
            contentType: "image/png",
          })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeDirect.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: null,
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );

        const stored = await prisma.message.findUnique({
          where: { id: res.body.message.id },
        });
        expect(stored).toMatchObject({
          content: null,
          attachmentUrl: uploadedUrl,
        });
      });

      it("succeeds sending text and attachment", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/direct-both.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const res = await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .field("content", "Look at this")
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "pic.png",
            contentType: "image/png",
          })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeDirect.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: "Look at this",
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );
      });

      it("returns 500 and does not persist a message when Cloudinary upload fails", async () => {
        const consoleSpy = jest
          .spyOn(console, "log")
          .mockImplementation(() => {});
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockRejectedValueOnce(new Error("Cloudinary down"));

        const countBefore = await prisma.message.count({
          where: { chatId: chats.activeDirect.id },
        });

        await agent
          .post(`/chats/${chats.activeDirect.id}/messages`)
          .field("content", "Should not be saved")
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "pic.png",
            contentType: "image/png",
          })
          .expect(500);

        const countAfter = await prisma.message.count({
          where: { chatId: chats.activeDirect.id },
        });

        consoleSpy.mockRestore();
        expect(countAfter).toBe(countBefore);
      });
    });

    describe("group chats", () => {
      it("returns 404 for writing to exited group", async () => {
        await agent
          .post(`/chats/${chats.exitedGroup.id}/messages`)
          .send({ content: "Should fail" })
          .expect(404);
      });

      it("returns 404 for writing to foreign group", async () => {
        await agent
          .post(`/chats/${chats.foreignGroup.id}/messages`)
          .send({ content: "Should fail" })
          .expect(404);
      });

      it("succeeds sending text only", async () => {
        const res = await agent
          .post(`/chats/${chats.activeGroup.id}/messages`)
          .send({ content: "Hello group!" })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeGroup.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: "Hello group!",
            attachmentUrl: null,
            metadata: null,
          }),
        );

        const stored = await prisma.message.findUnique({
          where: { id: res.body.message.id },
        });
        expect(stored).toMatchObject({
          chatId: chats.activeGroup.id,
          userId: users.main.id,
          content: "Hello group!",
          attachmentUrl: null,
        });
      });

      it("succeeds sending attachment only", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/group-only.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const res = await agent
          .post(`/chats/${chats.activeGroup.id}/messages`)
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "group.png",
            contentType: "image/png",
          })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeGroup.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: null,
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );
      });

      it("succeeds sending text and attachment", async () => {
        const uploadedUrl = "https://res.cloudinary.com/demo/group-both.png";
        jest
          .spyOn(cloudinary.uploader, "upload")
          .mockResolvedValueOnce({ secure_url: uploadedUrl });

        const res = await agent
          .post(`/chats/${chats.activeGroup.id}/messages`)
          .field("content", "Group photo")
          .attach("attachment", Buffer.from("fake-image"), {
            filename: "group.png",
            contentType: "image/png",
          })
          .expect(200);

        expect(res.body.message).toEqual(
          expect.objectContaining({
            chatId: chats.activeGroup.id,
            userId: users.main.id,
            type: "USER_MESSAGE",
            content: "Group photo",
            attachmentUrl: uploadedUrl,
            metadata: null,
          }),
        );
      });
    });
  });
});
