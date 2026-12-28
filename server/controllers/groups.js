const { matchedData } = require("express-validator");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
const { deleteCloudinaryFile } = require("../middlewares/cloudinary");
const apiSelectors = require("./api-selectors");
const { HttpError } = require("../lib/errors");

module.exports.checkRole = (role) => async (req, res, next) => {
  const { id: userId } = req.user;
  const { groupId } = matchedData(req);

  const { role: currentRole } =
    (await getMembership(prisma, userId, groupId)) ?? {};

  const requiredRoles = role === "MEMBER" ? ["MEMBER", "ADMIN"] : ["ADMIN"];

  if (!currentRole || !requiredRoles.includes(currentRole)) {
    throw new HttpError(
      403,
      `You do not have ${role.toLowerCase()} membership in this chat.`,
    );
  }

  next();
};

module.exports.getGroup = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId } = matchedData(req);

  const group = await prisma.$transaction(async (tx) => {
    const membership = await getMembership(tx, userId, groupId);
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: !!membership
        ? apiSelectors.fullAccessGroup
        : apiSelectors.group,
    });

    return group;
  });

  res.json({ group });
};

module.exports.postGroup = async (req, res) => {
  const { id: userId } = req.user;
  const { name, description, memberIds } = matchedData(req);
  const { avatarUrl } = req;

  const allMembers = [...new Set([...memberIds, userId])];
  const otherMembers = allMembers.filter((id) => id !== userId);

  if (otherMembers.length === 0) {
    throw new HttpError(400, "You must add at least one other member");
  }

  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [
        { AND: [{ friendAId: userId }, { friendBId: { in: otherMembers } }] },
        { AND: [{ friendBId: userId }, { friendAId: { in: otherMembers } }] },
      ],
      endedAt: null,
    },
    select: { friendAId: true, friendBId: true },
  });

  const friendIds = new Set(
    friendships.map(({ friendAId, friendBId }) =>
      userId === friendAId ? friendBId : friendAId,
    ),
  );

  const unfoundMembers = otherMembers.filter((id) => !friendIds.has(id));

  if (unfoundMembers.length > 0) {
    throw new HttpError(
      409,
      `These members are not in your friend list: ${unfoundMembers.join(", ")}`,
    );
  }

  const { id: groupId, chat } = await prisma.group.create({
    data: {
      name,
      description,
      avatarUrl,
      memberships: {
        create: allMembers.map((memberId) => ({
          userId: memberId,
          role: memberId === userId ? "ADMIN" : "MEMBER",
        })),
      },
      chat: {
        create: {
          messages: {
            create: {
              type: "OPEN",
              userId,
              metadata: { isOldestMessage: true },
            },
          },
        },
      },
    },
    select: {
      id: true,
      chat: {
        select: {
          id: true,
          groupId: true,
          friendAId: true,
          friendBId: true,
          messages: {
            select: apiSelectors.message,
            take: 1,
            orderBy: { id: "desc" },
          },
        },
      },
    },
  });

  socketIo.addToGroupRoom(allMembers, groupId);
  socketIo.notifyGroup(groupId, "add_chat", { chat });
  socketIo.notifyGroup(groupId, "add_message", { message: chat.messages[0] });

  res.json({ success: true });
};

module.exports.patchGroup = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId, name, description } = matchedData(req);
  const { avatarUrl } = req;

  const { group, message, previousAvatarUrl } = await prisma.$transaction(
    async (tx) => {
      const previousGroup = avatarUrl
        ? await tx.group.findUnique({
            where: { id: groupId },
            select: { avatarUrl: true },
          })
        : null;

      const { chat, ...group } = await tx.group.update({
        where: { id: groupId },
        data: { name, description, avatarUrl },
        select: {
          id: true,
          name: !!name,
          description: !!description,
          avatarUrl: !!avatarUrl,
          chat: { select: { id: true } },
        },
      });

      const message = await tx.message.create({
        data: {
          chatId: chat.id,
          type: "PROFILE_UPDATE",
          userId,
          metadata: { updatedFields: { name, description, avatarUrl } },
        },
        select: apiSelectors.message,
      });

      return { group, message, previousAvatarUrl: previousGroup?.avatarUrl };
    },
  );

  if (avatarUrl && previousAvatarUrl && previousAvatarUrl !== avatarUrl) {
    await deleteCloudinaryFile(previousAvatarUrl);
  }

  socketIo.notifyGroup(groupId, "update_group", { group });
  socketIo.notifyGroup(groupId, "add_message", { message });

  res.json({ success: true });
};

async function getMembership(client, userId, groupId) {
  const membership = await client.membership.findUnique({
    where: {
      userId_groupId: { userId, groupId },
      endedAt: null,
    },
    select: { role: true },
  });

  return membership;
}
