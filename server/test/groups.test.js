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

describe("Testing groups routes", () => {
  const users = {
    main: { username: "grpmain", password: "password123" },
    friendMember: { username: "grpfriendmember", password: "password123" },
    friendOutsider: { username: "grpfriendoutsider", password: "password123" },
    friendExMember: { username: "grpfriendexmember", password: "password123" },
    stranger: { username: "grpstranger", password: "password123" },
  };

  let groups;
  let agent;

  beforeAll(async () => {
    mockSocketIo();
    await seedUsers(users);

    const friendships = [
      getFriendshipKey(users.main.id, users.friendMember.id),
      getFriendshipKey(users.main.id, users.friendOutsider.id),
      getFriendshipKey(users.main.id, users.friendExMember.id),
    ];

    const userIds = Object.values(users).map((u) => u.id);
    await cleanupRelationships(userIds);
    await prisma.friendship.createMany({ data: friendships });

    agent = await loginAgent(app, users.main);
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    const userIds = Object.values(users).map((u) => u.id);
    await cleanupGroups(userIds);

  const ownedGroup = await prisma.group.create({
    data: {
      name: "Owned Group",
      description: "Group where main is ADMIN",
      avatarUrl: "https://test.com/owned.png",
      chat: { create: {} },
      memberships: {
        create: [
          { userId: users.main.id, role: "ADMIN" },
          { userId: users.friendMember.id, role: "MEMBER" },
          {
            userId: users.friendExMember.id,
            role: "MEMBER",
            endedAt: new Date(),
          },
        ],
      },
    },
    include: { chat: true },
  });

  const memberGroup = await prisma.group.create({
    data: {
      name: "Member Group",
      description: "Group where main is MEMBER",
      chat: { create: {} },
      memberships: {
        create: [
          { userId: users.friendMember.id, role: "ADMIN" },
          { userId: users.main.id, role: "MEMBER" },
        ],
      },
    },
    include: { chat: true },
  });

  const strangerGroup = await prisma.group.create({
    data: {
      name: "Stranger Group",
      description: "Secret description",
      avatarUrl: "https://test.com/stranger.png",
      chat: { create: {} },
      memberships: {
        create: [{ userId: users.stranger.id, role: "ADMIN" }],
      },
    },
    include: { chat: true },
  });

  groups = {
    owned: ownedGroup,
    member: memberGroup,
    stranger: strangerGroup,
  };
});

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanupUsers(users);
    await store.shutdown();
  });

  it("returns 401 if not logged in", async () => {
    await request(app).post("/groups").expect(401);
    await request(app).get("/groups/1").expect(401);
    await request(app).patch("/groups/1").expect(401);
    await request(app).delete("/groups/1/members/me").expect(401);
    await request(app).post("/groups/1/members").expect(401);
    await request(app).delete("/groups/1/members").expect(401);
    await request(app).patch("/groups/1/members/1").expect(401);
    await request(app).delete("/groups/1/members/1").expect(401);
  });

  describe("POST /groups", () => {
    it("should return 422 if memberIds contains non-integer", async () => {
      const res = await agent
        .post("/groups")
        .send({ name: "Bad Group", memberIds: [1, "not-an-int", 2] })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
          }),
        ]),
      );
    });

    it("should return 422 if memberIds contains non-positive value", async () => {
      const res = await agent
        .post("/groups")
        .send({ name: "Bad Group", memberIds: [1, 2, -1] })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
          }),
        ]),
      );
    });

    it("should return 422 if name exceeds 64 characters", async () => {
      const res = await agent
        .post("/groups")
        .send({
          name: "n".repeat(65),
          memberIds: [users.friendMember.id],
        })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "name",
          }),
        ]),
      );
    });

    it("should return 422 if description exceeds 128 characters", async () => {
      const res = await agent
        .post("/groups")
        .send({
          name: "Valid Name",
          description: "d".repeat(129),
          memberIds: [users.friendMember.id],
        })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "description",
          }),
        ]),
      );
    });

    it("should return 400 if no other members are provided besides creator", async () => {
      await agent
        .post("/groups")
        .send({
          name: "Solo Group",
          memberIds: [users.main.id],
        })
        .expect(400);
    });

    it("should return 409 if any member is not in user's friend list", async () => {
      await agent
        .post("/groups")
        .send({
          name: "Mixed Group",
          memberIds: [users.friendMember.id, users.stranger.id],
        })
        .expect(409);
    });

    it("should successfully create a group with valid friends", async () => {
      const res = await agent
        .post("/groups")
        .send({
          name: "New Squad",
          description: "Our group chat",
          memberIds: [users.friendMember.id, users.friendOutsider.id],
        })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const { id: newGroupId } = await prisma.group.findFirst({
        where: { name: "New Squad" },
        select: { id: true },
      });

      const groupRes = await agent.get(`/groups/${newGroupId}`).expect(200);
      expect(groupRes.body.group).toEqual(
        expect.objectContaining({
          id: newGroupId,
          name: "New Squad",
          description: "Our group chat",
          memberships: expect.arrayContaining([
            { userId: users.main.id, groupId: newGroupId, role: "ADMIN" },
            {
              userId: users.friendMember.id,
              groupId: newGroupId,
              role: "MEMBER",
            },
            {
              userId: users.friendOutsider.id,
              groupId: newGroupId,
              role: "MEMBER",
            },
          ]),
        }),
      );
    });

    it("should successfully create a group with avatar upload", async () => {
      const uploadedUrl = "https://res.cloudinary.com/demo/group-avatar.png";
      jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: uploadedUrl });

      const res = await agent
        .post("/groups")
        .field("name", "Avatar Squad")
        .field("memberIds", users.friendMember.id)
        .attach("avatar", Buffer.from("fake-image"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const { id: newGroupId } = await prisma.group.findFirst({
        where: { name: "Avatar Squad" },
        select: { id: true },
      });

      const groupRes = await agent.get(`/groups/${newGroupId}`).expect(200);
      expect(groupRes.body.group.avatarUrl).toBe(uploadedUrl);
    });
  });

  describe("GET /groups/:groupId", () => {
    it("should return 422 if groupId is not an integer", async () => {
      const res = await agent.get("/groups/not-an-id").expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "groupId",
            location: "params",
          }),
        ]),
      );
    });

    it("should return full group details (including description and memberships) if user is an active member", async () => {
      const res = await agent.get(`/groups/${groups.owned.id}`).expect(200);

      expect(res.body).toEqual({
        group: {
          id: groups.owned.id,
          name: groups.owned.name,
          description: groups.owned.description,
          avatarUrl: groups.owned.avatarUrl,
          chat: { id: groups.owned.chat.id },
          memberships: expect.arrayContaining([
            {
              userId: users.main.id,
              groupId: groups.owned.id,
              role: "ADMIN",
            },
            {
              userId: users.friendMember.id,
              groupId: groups.owned.id,
              role: "MEMBER",
            },
          ]),
        },
      });
      expect(res.body.group.memberships).toHaveLength(2);
    });

    it("should return public group details (without description and memberships) if user is not an active member", async () => {
      const res = await agent.get(`/groups/${groups.stranger.id}`).expect(200);

      expect(res.body).toEqual({
        group: {
          id: groups.stranger.id,
          name: groups.stranger.name,
          avatarUrl: groups.stranger.avatarUrl,
          chat: { id: groups.stranger.chat.id },
        },
      });
      expect(res.body.group.description).toBeUndefined();
      expect(res.body.group.memberships).toBeUndefined();
    });

    it("should return null group if group does not exist", async () => {
      const res = await agent.get("/groups/99999999").expect(200);

      expect(res.body).toEqual({ group: null });
    });
  });

  describe("DELETE /groups/:groupId/members/me", () => {
    it("should return 422 if groupId is not an integer", async () => {
      await agent.delete("/groups/not-an-id/members/me").expect(422);
    });

    it("should return 403 if user is not an active member of the group", async () => {
      await agent
        .delete(`/groups/${groups.stranger.id}/members/me`)
        .expect(403);
    });

    it("should successfully leave group if user is a MEMBER", async () => {
      const res = await agent
        .delete(`/groups/${groups.member.id}/members/me`)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.member.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toBeUndefined();
      expect(groupRes.body.group.description).toBeUndefined();
    });

    it("should successfully leave group and promote another member to ADMIN if user is an ADMIN", async () => {
      const res = await agent
        .delete(`/groups/${groups.owned.id}/members/me`)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const friendAgent = request.agent(app);
      await friendAgent
        .post("/login")
        .send({
          username: users.friendMember.username,
          password: users.friendMember.password,
        })
        .expect(200);

      const groupRes = await friendAgent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toEqual([
        {
          userId: users.friendMember.id,
          groupId: groups.owned.id,
          role: "ADMIN",
        },
      ]);
    });

    it("should successfully leave group if user is the last remaining member", async () => {
      await agent
        .delete(`/groups/${groups.owned.id}/members/${users.friendMember.id}`)
        .expect(200);

      const res = await agent
        .delete(`/groups/${groups.owned.id}/members/me`)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toBeUndefined();
    });
  });

  describe("PATCH /groups/:groupId", () => {
    it("should return 422 if groupId is not an integer", async () => {
      await agent
        .patch("/groups/not-an-id")
        .send({ name: "Updated" })
        .expect(422);
    });

    it("should return 403 if user is not an active member of the group", async () => {
      await agent
        .patch(`/groups/${groups.stranger.id}`)
        .send({ name: "Hijacked" })
        .expect(403);
    });

    it("should return 403 if user is a MEMBER but not an ADMIN", async () => {
      await agent
        .patch(`/groups/${groups.member.id}`)
        .send({ name: "Member Edit" })
        .expect(403);
    });

    it("should return 422 if neither name, description, nor avatar is provided", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}`)
        .send({})
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
          }),
        ]),
      );
    });

    it("should return 422 if name exceeds 64 characters", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}`)
        .send({ name: "n".repeat(65) })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "name",
          }),
        ]),
      );
    });

    it("should return 422 if description exceeds 128 characters", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}`)
        .send({ description: "d".repeat(129) })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "description",
          }),
        ]),
      );
    });

    it("should successfully update group name and description if user is ADMIN", async () => {
      const updates = {
        name: "Renamed Group",
        description: "Updated group description",
      };

      const res = await agent
        .patch(`/groups/${groups.owned.id}`)
        .send(updates)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group).toEqual(
        expect.objectContaining({
          id: groups.owned.id,
          name: updates.name,
          description: updates.description,
        }),
      );
    });

    it("should successfully update group avatar if user is ADMIN", async () => {
      const uploadedUrl = "https://res.cloudinary.com/demo/updated-group.png";
      jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: uploadedUrl });

      const res = await agent
        .patch(`/groups/${groups.owned.id}`)
        .attach("avatar", Buffer.from("fake-image"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.avatarUrl).toBe(uploadedUrl);
    });

    it("should delete replaced Cloudinary group avatar when uploading a new avatar", async () => {
      const oldGroupUrl =
        "https://res.cloudinary.com/demo/image/upload/v1781901972/odinbox/user-1/avatar/old-group-pic.webp";
      const newGroupUrl =
        "https://res.cloudinary.com/demo/image/upload/v1781901973/odinbox/user-1/avatar/new-group-pic.webp";

      await prisma.group.update({
        where: { id: groups.owned.id },
        data: { avatarUrl: oldGroupUrl },
      });

      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({ secure_url: newGroupUrl });
      const destroySpy = jest
        .spyOn(cloudinary.uploader, "destroy")
        .mockResolvedValueOnce({ result: "ok" });

      await agent
        .patch(`/groups/${groups.owned.id}`)
        .attach("avatar", Buffer.from("new-group-image"), {
          filename: "group.webp",
          contentType: "image/webp",
        })
        .expect(200);

      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(destroySpy).toHaveBeenCalledWith(
        "odinbox/user-1/avatar/old-group-pic",
      );

      uploadSpy.mockRestore();
      destroySpy.mockRestore();
    });

    it("should not upload group avatar to Cloudinary when validation fails", async () => {
      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValueOnce({
          secure_url: "https://res.cloudinary.com/demo/should-not-upload.png",
        });

      await agent
        .patch(`/groups/${groups.owned.id}`)
        .field("name", "n".repeat(65))
        .attach("avatar", Buffer.from("fake-image"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(422);

      expect(uploadSpy).not.toHaveBeenCalled();
      uploadSpy.mockRestore();
    });
  });

  describe("POST /groups/:groupId/members", () => {
    it("should return 422 if groupId is not an integer", async () => {
      await agent
        .post("/groups/not-an-id/members")
        .send({ memberId: users.friendOutsider.id })
        .expect(422);
    });

    it("should return 403 if user is not an ADMIN of the group", async () => {
      await agent
        .post(`/groups/${groups.member.id}/members`)
        .send({ memberId: users.friendOutsider.id })
        .expect(403);
    });

    it("should return 422 if memberId is missing", async () => {
      const res = await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({})
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "memberId",
          }),
        ]),
      );
    });

    it("should return 422 if memberId is not a positive integer", async () => {
      const res = await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: -3 })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "memberId",
          }),
        ]),
      );
    });

    it("should return 422 if trying to add oneself", async () => {
      await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: users.main.id })
        .expect(422);
    });

    it("should return 404 if target user does not exist", async () => {
      await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: 99999999 })
        .expect(404);
    });

    it("should return 409 if target user is already an active member", async () => {
      await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: users.friendMember.id })
        .expect(409);
    });

    it("should return 422 if target user is not a friend", async () => {
      await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: users.stranger.id })
        .expect(422);
    });

    it("should successfully add a friend to the group", async () => {
      const res = await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: users.friendOutsider.id })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toEqual(
        expect.arrayContaining([
          {
            userId: users.friendOutsider.id,
            groupId: groups.owned.id,
            role: "MEMBER",
          },
        ]),
      );
    });

    it("should successfully re-add a former member who previously left", async () => {
      const res = await agent
        .post(`/groups/${groups.owned.id}/members`)
        .send({ memberId: users.friendExMember.id })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toEqual(
        expect.arrayContaining([
          {
            userId: users.friendExMember.id,
            groupId: groups.owned.id,
            role: "MEMBER",
          },
        ]),
      );
    });
  });

  describe("PATCH /groups/:groupId/members/:memberId", () => {
    it("should return 422 if groupId or memberId is not an integer", async () => {
      await agent
        .patch("/groups/not-an-id/members/1")
        .send({ role: "ADMIN" })
        .expect(422);
      await agent
        .patch(`/groups/${groups.owned.id}/members/not-an-id`)
        .send({ role: "ADMIN" })
        .expect(422);
    });

    it("should return 403 if user is not an ADMIN of the group", async () => {
      await agent
        .patch(`/groups/${groups.member.id}/members/${users.friendMember.id}`)
        .send({ role: "MEMBER" })
        .expect(403);
    });

    it("should return 422 if role is missing", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}/members/${users.friendMember.id}`)
        .send({})
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "role",
          }),
        ]),
      );
    });

    it("should return 422 if role is invalid", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}/members/${users.friendMember.id}`)
        .send({ role: "OWNER" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "VALIDATION_ERROR",
            field: "role",
          }),
        ]),
      );
    });

    it("should return 422 if trying to update own role", async () => {
      await agent
        .patch(`/groups/${groups.owned.id}/members/${users.main.id}`)
        .send({ role: "MEMBER" })
        .expect(422);
    });

    it("should return 404 if target user is not an active member of the group", async () => {
      await agent
        .patch(`/groups/${groups.owned.id}/members/${users.friendOutsider.id}`)
        .send({ role: "ADMIN" })
        .expect(404);
    });

    it("should successfully update member role", async () => {
      const res = await agent
        .patch(`/groups/${groups.owned.id}/members/${users.friendMember.id}`)
        .send({ role: "ADMIN" })
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toEqual(
        expect.arrayContaining([
          {
            userId: users.friendMember.id,
            groupId: groups.owned.id,
            role: "ADMIN",
          },
        ]),
      );
    });
  });

  describe("DELETE /groups/:groupId/members/:memberId", () => {
    it("should return 422 if groupId or memberId is not an integer", async () => {
      await agent.delete("/groups/not-an-id/members/1").expect(422);
      await agent
        .delete(`/groups/${groups.owned.id}/members/not-an-id`)
        .expect(422);
    });

    it("should return 403 if user is not an ADMIN of the group", async () => {
      await agent
        .delete(`/groups/${groups.member.id}/members/${users.friendMember.id}`)
        .expect(403);
    });

    it("should return 422 if trying to remove oneself", async () => {
      await agent
        .delete(`/groups/${groups.owned.id}/members/${users.main.id}`)
        .expect(422);
    });

    it("should return 404 if target user is not an active member of the group", async () => {
      await agent
        .delete(`/groups/${groups.owned.id}/members/${users.friendOutsider.id}`)
        .expect(404);
    });

    it("should successfully remove member from the group", async () => {
      const res = await agent
        .delete(`/groups/${groups.owned.id}/members/${users.friendMember.id}`)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.memberships).toEqual([
        {
          userId: users.main.id,
          groupId: groups.owned.id,
          role: "ADMIN",
        },
      ]);
    });
  });

  describe("DELETE /groups/:groupId/members", () => {
    it("should return 422 if groupId is not an integer", async () => {
      await agent.delete("/groups/not-an-id/members").expect(422);
    });

    it("should return 403 if user is not an active member of the group", async () => {
      await agent.delete(`/groups/${groups.stranger.id}/members`).expect(403);
    });

    it("should return 403 if user is a MEMBER but not an ADMIN", async () => {
      await agent.delete(`/groups/${groups.member.id}/members`).expect(403);
    });

    it("should successfully close the group, end all active memberships, and record a CLOSE message", async () => {
      const exMemberBefore = await prisma.membership.findUnique({
        where: {
          userId_groupId: {
            userId: users.friendExMember.id,
            groupId: groups.owned.id,
          },
        },
      });

      const res = await agent
        .delete(`/groups/${groups.owned.id}/members`)
        .expect(200);

      expect(res.body).toEqual({ success: true });

      const groupRes = await agent
        .get(`/groups/${groups.owned.id}`)
        .expect(200);
      expect(groupRes.body.group.description).toBeUndefined();
      expect(groupRes.body.group.memberships).toBeUndefined();

      const activeMemberships = await prisma.membership.count({
        where: { groupId: groups.owned.id, endedAt: null },
      });
      expect(activeMemberships).toBe(0);

      const exMemberAfter = await prisma.membership.findUnique({
        where: {
          userId_groupId: {
            userId: users.friendExMember.id,
            groupId: groups.owned.id,
          },
        },
      });
      expect(exMemberAfter.endedAt).toEqual(exMemberBefore.endedAt);

      const messagesRes = await agent
        .get(`/chats/${groups.owned.chat.id}/messages`)
        .expect(200);
      expect(messagesRes.body.messages[0]).toEqual(
        expect.objectContaining({
          chatId: groups.owned.chat.id,
          userId: users.main.id,
          type: "CLOSE",
          content: null,
          attachmentUrl: null,
          metadata: null,
        }),
      );

      await agent
        .post(`/chats/${groups.owned.chat.id}/messages`)
        .send({ content: "Cannot post to closed group" })
        .expect(404);

      await agent.delete(`/groups/${groups.owned.id}/members`).expect(403);
    });
  });
});
