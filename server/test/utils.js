const bcrypt = require("bcryptjs");
const request = require("supertest");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
const { toSorted } = require("../lib/utils");

const seedUsers = async (users) => {
  for (const [key, user] of Object.entries(users)) {
    const { password, id: _id, ...profile } = user;
    const hash = await bcrypt.hash(password, 10);

    const record = await prisma.user.upsert({
      where: { username: user.username },
      update: {
        lastSeenAt: null,
        ...profile,
        password: {
          upsert: {
            create: { hash },
            update: { hash },
          },
        },
      },
      create: {
        lastSeenAt: null,
        ...profile,
        password: {
          create: { hash },
        },
      },
    });

    users[key].id = record.id;
  }
};

const loginAgent = async (target, { username, password }) => {
  const agent = request.agent(target);
  await agent.post("/login").send({ username, password }).expect(200);
  return agent;
};

const cleanupRelationships = async (userIds) => {
  await prisma.request.deleteMany({
    where: {
      OR: [{ senderId: { in: userIds } }, { receiverId: { in: userIds } }],
    },
  });
  await prisma.friendship.deleteMany({
    where: {
      OR: [{ friendAId: { in: userIds } }, { friendBId: { in: userIds } }],
    },
  });
};

const cleanupGroups = async (userIds) => {
  await prisma.group.deleteMany({
    where: {
      memberships: {
        some: { userId: { in: userIds } },
      },
    },
  });
};

const cleanupUsers = async (users) => {
  const userList = Object.values(users);
  const userIds = userList.map((u) => u.id).filter(Boolean);
  const usernames = userList.map((u) => u.username).filter(Boolean);

  if (userIds.length > 0) {
    await cleanupGroups(userIds);
    await cleanupRelationships(userIds);
  }

  if (usernames.length > 0) {
    await prisma.user.deleteMany({
      where: { username: { in: usernames } },
    });
  }
};

const getFriendshipKey = (userId1, userId2) => {
  const [friendAId, friendBId] = toSorted([userId1, userId2]);
  return { friendAId, friendBId };
};

const mockSocketIo = () => {
  jest.spyOn(socketIo, "notifyUser").mockImplementation(() => {});
  jest.spyOn(socketIo, "notifyRooms").mockImplementation(() => {});
  jest.spyOn(socketIo, "notifyGroup").mockImplementation(() => {});
  jest.spyOn(socketIo, "addToGroupRoom").mockImplementation(() => {});
  jest.spyOn(socketIo, "removeFromGroupRoom").mockImplementation(() => {});
  jest.spyOn(socketIo, "closeGroupRoom").mockImplementation(() => {});
};

module.exports = {
  seedUsers,
  loginAgent,
  cleanupRelationships,
  cleanupGroups,
  cleanupUsers,
  getFriendshipKey,
  mockSocketIo,
};
