const request = require("supertest");
const { v2: cloudinary } = require("cloudinary");
const { store } = require("../middlewares/session");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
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

describe("Testing users routes", () => {
  const users = {
    user_1: {
      username: "usrmain",
      password: "password123",
      alias: "Test user 1",
      avatarUrl: "https://test.com/avatar.png",
      description: "I don't exist",
    },
    user_2: {
      username: "usrother",
      password: "password123",
      alias: "Test user 2",
      avatarUrl: "https://test.com/avatar2.png",
      description: "I don't exist either",
    },
    user_3: {
      username: "usrex",
      password: "password123",
    },
  };

  let agent;

  beforeAll(async () => {
    mockSocketIo();
    await seedUsers(users);
    agent = await loginAgent(app, users.user_1);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanupUsers(users);
    await store.shutdown();
  });

  it("returns 401 if not logged in", async () => {
    const res = await request(app).get("/users/me").expect(401);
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

    await request(app).patch("/users/me").send({ alias: "Hacker" }).expect(401);
    await request(app)
      .patch("/users/me/password")
      .send({ currentPassword: "password123", newPassword: "newpassword123" })
      .expect(401);
    await request(app).get(`/users/${users.user_2.id}`).expect(401);
  });

  describe("GET /users/me", () => {
    it("returns logged in user", async () => {
      const res = await agent.get("/users/me").expect(200);

      expect(res.body).toEqual({
        user: {
          id: users.user_1.id,
          username: users.user_1.username,
          alias: users.user_1.alias,
          avatarUrl: users.user_1.avatarUrl,
          description: users.user_1.description,
          lastSeenAt: null,
        },
      });
    });
  });

  describe("PATCH /users/me", () => {
    it("returns 422 if neither alias, description, nor avatar is provided", async () => {
      const res = await agent.patch("/users/me").send({}).expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              message: "Either alias, description or avatar must be provided",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if alias exceeds 64 characters", async () => {
      const res = await agent
        .patch("/users/me")
        .send({ alias: "a".repeat(65) })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "alias",
            message: "Alias cannot exceed 64 characters",
          }),
        ]),
      );
    });

    it("returns 422 if description exceeds 128 characters", async () => {
      const res = await agent
        .patch("/users/me")
        .send({ description: "d".repeat(129) })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "description",
            message: "Description cannot exceed 128 characters",
          }),
        ]),
      );
    });

    it("updates user alias and description", async () => {
      const updates = {
        alias: "Updated Alias",
        description: "Updated description",
      };

      const res = await agent.patch("/users/me").send(updates).expect(200);

      expect(res.body).toEqual({
        user: expect.objectContaining({
          id: users.user_1.id,
          username: users.user_1.username,
          alias: updates.alias,
          description: updates.description,
        }),
      });
      expect(socketIo.notifyRooms).toHaveBeenCalledWith(
        { userIds: [users.user_1.id], groupIds: [] },
        "update_user",
        {
          user: {
            id: users.user_1.id,
            alias: updates.alias,
            description: updates.description,
          },
        },
      );
    });

    it("notifies active friends and active group rooms while excluding ended relationships", async () => {
      const userIds = Object.values(users).map((u) => u.id);
      await cleanupGroups(userIds);
      await cleanupRelationships(userIds);

      await prisma.friendship.createMany({
        data: [
          getFriendshipKey(users.user_1.id, users.user_2.id),
          {
            ...getFriendshipKey(users.user_1.id, users.user_3.id),
            endedAt: new Date(),
          },
        ],
      });

      const activeGroup = await prisma.group.create({
        data: {
          name: "Active Shared Group",
          chat: { create: {} },
          memberships: {
            create: [
              { userId: users.user_1.id, role: "ADMIN" },
              { userId: users.user_2.id, role: "MEMBER" },
            ],
          },
        },
      });

      await prisma.group.create({
        data: {
          name: "Exited Group",
          chat: { create: {} },
          memberships: {
            create: [
              { userId: users.user_1.id, role: "MEMBER", endedAt: new Date() },
              { userId: users.user_2.id, role: "ADMIN" },
            ],
          },
        },
      });

      try {
        await agent
          .patch("/users/me")
          .send({ alias: "Broadcasted Alias" })
          .expect(200);

        expect(socketIo.notifyRooms).toHaveBeenCalledWith(
          {
            userIds: [users.user_1.id, users.user_2.id],
            groupIds: [activeGroup.id],
          },
          "update_user",
          {
            user: {
              id: users.user_1.id,
              alias: "Broadcasted Alias",
            },
          },
        );
      } finally {
        await cleanupGroups(userIds);
        await cleanupRelationships(userIds);
      }
    });

    it("updates user with only alias provided", async () => {
      const res = await agent
        .patch("/users/me")
        .send({ alias: "Only Alias" })
        .expect(200);

      expect(res.body.user).toEqual(
        expect.objectContaining({
          id: users.user_1.id,
          alias: "Only Alias",
        }),
      );
    });

    it("updates user with only description provided", async () => {
      const res = await agent
        .patch("/users/me")
        .send({ description: "Only description" })
        .expect(200);

      expect(res.body.user).toEqual(
        expect.objectContaining({
          id: users.user_1.id,
          description: "Only description",
        }),
      );
    });

    it("updates user avatar when file is uploaded", async () => {
      const uploadedAvatarUrl = "https://res.cloudinary.com/demo/avatar.png";
      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: uploadedAvatarUrl });

      const res = await agent
        .patch("/users/me")
        .attach("avatar", Buffer.from("fake-image-content"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(200);

      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(res.body.user).toEqual(
        expect.objectContaining({
          id: users.user_1.id,
          avatarUrl: uploadedAvatarUrl,
        }),
      );
    });

    it("deletes replaced Cloudinary avatar when uploading a new avatar", async () => {
      const oldUrl =
        "https://res.cloudinary.com/demo/image/upload/v1781901972/odinbox/user-1/avatar/old-user-pic.png";
      const newUrl =
        "https://res.cloudinary.com/demo/image/upload/v1781901973/odinbox/user-1/avatar/new-user-pic.png";

      await prisma.user.update({
        where: { id: users.user_1.id },
        data: { avatarUrl: oldUrl },
      });

      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: newUrl });
      const destroySpy = jest
        .spyOn(cloudinary.uploader, "destroy")
        .mockResolvedValueOnce({ result: "ok" });

      const res = await agent
        .patch("/users/me")
        .attach("avatar", Buffer.from("new-image"), {
          filename: "new.png",
          contentType: "image/png",
        })
        .expect(200);

      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(destroySpy).toHaveBeenCalledWith(
        "odinbox/user-1/avatar/old-user-pic",
      );
      expect(res.body.user.avatarUrl).toBe(newUrl);

      uploadSpy.mockRestore();
      destroySpy.mockRestore();
    });

    it("does not upload avatar to Cloudinary when validation fails", async () => {
      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({
          secure_url: "https://res.cloudinary.com/demo/should-not-upload.png",
        });

      await agent
        .patch("/users/me")
        .field("alias", "a".repeat(65))
        .attach("avatar", Buffer.from("fake-image"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(422);

      expect(uploadSpy).not.toHaveBeenCalled();
      uploadSpy.mockRestore();
    });
  });

  describe("PATCH /users/me/password", () => {
    it("returns 422 if currentPassword and newPassword are missing", async () => {
      const res = await agent.patch("/users/me/password").send({}).expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "currentPassword",
              message: "currentPassword is required",
            }),
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "newPassword",
              message: "newPassword is required",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if currentPassword length is invalid", async () => {
      for (const badPassword of ["short", "p".repeat(65)]) {
        const res = await agent
          .patch("/users/me/password")
          .send({
            currentPassword: badPassword,
            newPassword: "validnewpassword",
          })
          .expect(422);

        expect(res.body.errors).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "currentPassword",
              message:
                "currentPassword must be between 8 and 64 characters long",
            }),
          ]),
        );
      }
    });

    it("returns 422 if newPassword length is invalid", async () => {
      for (const badPassword of ["short", "p".repeat(65)]) {
        const res = await agent
          .patch("/users/me/password")
          .send({
            currentPassword: users.user_1.password,
            newPassword: badPassword,
          })
          .expect(422);

        expect(res.body.errors).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "newPassword",
              message: "newPassword must be between 8 and 64 characters long",
            }),
          ]),
        );
      }
    });

    it("returns 422 if newPassword is the same as currentPassword", async () => {
      const res = await agent
        .patch("/users/me/password")
        .send({
          currentPassword: users.user_1.password,
          newPassword: users.user_1.password,
        })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "newPassword",
            message: "newPassword must be different from currentPassword",
          }),
        ]),
      );
    });

    it("returns 401 with FAILED_AUTHENTICATION if currentPassword is incorrect", async () => {
      const res = await agent
        .patch("/users/me/password")
        .send({
          currentPassword: "wrongpassword123",
          newPassword: "newpassword456",
        })
        .expect(401);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNAUTHORIZED",
          code: 401,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "FAILED_AUTHENTICATION",
              message: "Incorrect current password",
            }),
          ]),
        }),
      );
    });

    it("updates password and requires the new password on subsequent logins", async () => {
      const updatedPassword = "updatedpassword456";

      const res = await agent
        .patch("/users/me/password")
        .send({
          currentPassword: users.user_1.password,
          newPassword: updatedPassword,
        })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      await request(app)
        .post("/login")
        .send({
          username: users.user_1.username,
          password: users.user_1.password,
        })
        .expect(401);

      await request(app)
        .post("/login")
        .send({
          username: users.user_1.username,
          password: updatedPassword,
        })
        .expect(200);

      await agent
        .patch("/users/me/password")
        .send({
          currentPassword: updatedPassword,
          newPassword: users.user_1.password,
        })
        .expect(200);
    });
  });

  describe("GET /users/:userId", () => {
    it("returns 422 if userId is not an integer", async () => {
      const res = await agent.get("/users/not-an-id").expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "userId",
              location: "params",
            }),
          ]),
        }),
      );
    });

    it("returns 404 if user does not exist", async () => {
      const nonExistentId = 99999999;
      const res = await agent.get(`/users/${nonExistentId}`).expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "User not found",
            }),
          ]),
        }),
      );
    });

    it("returns user if exists", async () => {
      const res = await agent.get(`/users/${users.user_2.id}`).expect(200);

      expect(res.body).toEqual({
        user: {
          id: users.user_2.id,
          username: users.user_2.username,
          alias: users.user_2.alias,
          avatarUrl: users.user_2.avatarUrl,
          description: users.user_2.description,
          lastSeenAt: null,
        },
      });
    });

    it("returns user lastSeenAt timestamp when populated", async () => {
      const lastSeenAt = new Date("2026-12-20T18:00:00.000Z");
      await prisma.user.update({
        where: { id: users.user_2.id },
        data: { lastSeenAt },
      });

      const res = await agent.get(`/users/${users.user_2.id}`).expect(200);
      expect(res.body.user.lastSeenAt).toBe(lastSeenAt.toISOString());
    });
  });
});
