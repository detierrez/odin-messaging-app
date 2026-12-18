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

describe("Testing requests routes", () => {
  const users = {
    main: { username: "reqmain", password: "password123" },
    friend: { username: "reqfriend", password: "password123" },
    idol: { username: "reqidol", password: "password123" },
    fan: { username: "reqfan", password: "password123" },
    stranger: { username: "reqstranger", password: "password123" },
  };

  let agent;

  beforeAll(async () => {
    mockSocketIo();
    await seedUsers(users);
    agent = await loginAgent(app, users.main);
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    const userIds = Object.values(users).map((u) => u.id);
    await cleanupRelationships(userIds);

    await prisma.friendship.create({
      data: { ...getFriendshipKey(users.main.id, users.friend.id), endedAt: null },
    });

    await prisma.request.createMany({
      data: [
        { senderId: users.main.id, receiverId: users.idol.id },
        { senderId: users.fan.id, receiverId: users.main.id },
      ],
    });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanupUsers(users);
    await store.shutdown();
  });

  it("returns 401 if not logged in", async () => {
    const res = await request(app).get("/requests").expect(401);
    expect(res.body).toEqual(
      expect.objectContaining({
        status: "UNAUTHORIZED",
        code: 401,
        errors: expect.arrayContaining([
          expect.objectContaining({
            message: "Unauthenticated.",
            type: "UNAUTHENTICATED",
          }),
        ]),
      }),
    );

    await request(app)
      .post("/requests")
      .send({ userId: users.stranger.id })
      .expect(401);
    await request(app).delete(`/requests/${users.idol.id}`).expect(401);
  });

  describe("GET /requests", () => {
    it("gets user's requests", async () => {
      const res = await agent.get("/requests").expect(200);

      expect(res.body.requests).toHaveLength(2);
      expect(res.body.requests).toEqual(
        expect.arrayContaining([
          { senderId: users.main.id, receiverId: users.idol.id },
          { senderId: users.fan.id, receiverId: users.main.id },
        ]),
      );
    });

    it("only returns requests involving the logged-in user", async () => {
      await prisma.request.create({
        data: { senderId: users.idol.id, receiverId: users.stranger.id },
      });

      const res = await agent.get("/requests").expect(200);

      expect(res.body.requests).toHaveLength(2);
      expect(res.body.requests).not.toEqual(
        expect.arrayContaining([
          { senderId: users.idol.id, receiverId: users.stranger.id },
        ]),
      );
    });

    it("returns an empty array if the user has no requests", async () => {
      await prisma.request.deleteMany({
        where: {
          OR: [{ senderId: users.main.id }, { receiverId: users.main.id }],
        },
      });

      const res = await agent.get("/requests").expect(200);

      expect(res.body).toEqual({ requests: [] });
    });
  });

  describe("POST /requests", () => {
    it("returns 422 if neither userId nor username is provided", async () => {
      const res = await agent.post("/requests").send({}).expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              message: "Either username or userId must be provided",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if userId is not a positive integer", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: -5 })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "userId",
            message: "userId must be a positive integer",
          }),
        ]),
      );
    });

    it("returns 422 if username has an invalid format", async () => {
      const res = await agent
        .post("/requests")
        .send({ username: "123invalid" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "username",
            message: "username must start with a letter",
          }),
        ]),
      );
    });

    it("returns 422 if sent to oneself by userId", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: users.main.id })
        .expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You cannot send a request to yourself.",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if sent to oneself by username", async () => {
      const res = await agent
        .post("/requests")
        .send({ username: users.main.username })
        .expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You cannot send a request to yourself.",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if user does not exist by userId", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: 99999999 })
        .expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "User not found.",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if user does not exist by username", async () => {
      const res = await agent
        .post("/requests")
        .send({ username: "nonexistentuser" })
        .expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "User not found.",
            }),
          ]),
        }),
      );
    });

    it("returns 409 if there is already a sent request", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: users.idol.id })
        .expect(409);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You already sent a request to this user",
            }),
          ]),
        }),
      );
    });

    it("returns 409 if there is already a received request", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: users.fan.id })
        .expect(409);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You already have a pending request from this user",
            }),
          ]),
        }),
      );
    });

    it("returns 409 if users are already friends", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: users.friend.id })
        .expect(409);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "CONFLICT",
          code: 409,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "You are already friends.",
            }),
          ]),
        }),
      );
    });

    it("allows sending a request if a previous friendship has ended", async () => {
      const key = getFriendshipKey(users.main.id, users.friend.id);
      await prisma.friendship.update({
        where: { friendAId_friendBId: key },
        data: { endedAt: new Date() },
      });

      const res = await agent
        .post("/requests")
        .send({ userId: users.friend.id })
        .expect(200);

      expect(res.body).toEqual({
        request: {
          senderId: users.main.id,
          receiverId: users.friend.id,
        },
      });
    });

    it("posts a request by id", async () => {
      const res = await agent
        .post("/requests")
        .send({ userId: users.stranger.id })
        .expect(200);

      expect(res.body).toEqual({
        request: {
          senderId: users.main.id,
          receiverId: users.stranger.id,
        },
      });

      const created = await prisma.request.findUnique({
        where: {
          senderId_receiverId: {
            senderId: users.main.id,
            receiverId: users.stranger.id,
          },
        },
      });
      expect(created).not.toBeNull();
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        [users.main.id, users.stranger.id],
        "add_request",
        {
          request: {
            senderId: users.main.id,
            receiverId: users.stranger.id,
          },
        },
      );
    });

    it("posts a request by username", async () => {
      const res = await agent
        .post("/requests")
        .send({ username: users.stranger.username })
        .expect(200);

      expect(res.body).toEqual({
        request: {
          senderId: users.main.id,
          receiverId: users.stranger.id,
        },
      });

      const created = await prisma.request.findUnique({
        where: {
          senderId_receiverId: {
            senderId: users.main.id,
            receiverId: users.stranger.id,
          },
        },
      });
      expect(created).not.toBeNull();
    });
  });

  describe("DELETE /requests/:otherUserId", () => {
    it("returns 422 if otherUserId is not an integer", async () => {
      const res = await agent.delete("/requests/not-an-id").expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "otherUserId",
              location: "params",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if the request does not exist", async () => {
      const res = await agent
        .delete(`/requests/${users.stranger.id}`)
        .expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "Request not found",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if the request is between two other users", async () => {
      await prisma.request.create({
        data: { senderId: users.idol.id, receiverId: users.stranger.id },
      });

      const res = await agent
        .delete(`/requests/${users.stranger.id}`)
        .expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "Request not found",
            }),
          ]),
        }),
      );
    });

    it("deletes sent request", async () => {
      const res = await agent
        .delete(`/requests/${users.idol.id}`)
        .expect(200);

      expect(res.body).toEqual({
        request: {
          senderId: users.main.id,
          receiverId: users.idol.id,
        },
      });

      const deleted = await prisma.request.findUnique({
        where: {
          senderId_receiverId: {
            senderId: users.main.id,
            receiverId: users.idol.id,
          },
        },
      });
      expect(deleted).toBeNull();
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        [users.main.id, users.idol.id],
        "remove_request",
        {
          request: {
            senderId: users.main.id,
            receiverId: users.idol.id,
          },
        },
      );
    });

    it("deletes received request", async () => {
      const res = await agent.delete(`/requests/${users.fan.id}`).expect(200);

      expect(res.body).toEqual({
        request: {
          senderId: users.fan.id,
          receiverId: users.main.id,
        },
      });

      const deleted = await prisma.request.findUnique({
        where: {
          senderId_receiverId: {
            senderId: users.fan.id,
            receiverId: users.main.id,
          },
        },
      });
      expect(deleted).toBeNull();
      expect(socketIo.notifyUser).toHaveBeenCalledWith(
        [users.main.id, users.fan.id],
        "remove_request",
        {
          request: {
            senderId: users.fan.id,
            receiverId: users.main.id,
          },
        },
      );
    });
  });
});
