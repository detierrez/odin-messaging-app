const { matchedData } = require("express-validator");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
const { HttpError } = require("../lib/errors");
const apiSelectors = require("./api-selectors");

module.exports.postMember = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId, memberId } = matchedData(req);

  if (userId === memberId) {
    throw new HttpError(422, "You cannot add yourself.");
  }

  const { membership, message, chat } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: memberId },
      select: {
        memberships: { where: { groupId, endedAt: null } },
        friendshipsA: { where: { friendAId: userId, endedAt: null } },
        friendshipsB: { where: { friendBId: userId, endedAt: null } },
      },
    });

    if (!user) {
      throw new HttpError(404, "User not found.");
    }

    if (user.memberships.length > 0) {
      throw new HttpError(409, "This user is already a member.");
    }

    if (!(user.friendshipsA.length > 0 || user.friendshipsB.length > 0)) {
      throw new HttpError(422, "You are not friends with this user.");
    }

    const { group, ...membership } = await tx.membership.upsert({
      where: { userId_groupId: { userId: memberId, groupId } },
      update: { endedAt: null, role: "MEMBER" },
      create: { userId: memberId, groupId },
      select: {
        userId: true,
        groupId: true,
        role: true,
        group: {
          select: {
            chat: {
              select: {
                id: true,
                groupId: true,
                friendAId: true,
                friendBId: true,
              },
            },
          },
        },
      },
    });

    const message = await tx.message.create({
      data: {
        chatId: group.chat.id,
        type: "JOIN",
        userId,
        metadata: { targetUserId: memberId },
      },
      select: apiSelectors.message,
    });

    const chat = { ...group.chat, messages: [message] };

    return { membership, message, chat };
  });

  socketIo.addToGroupRoom(memberId, groupId);
  socketIo.notifyGroup(groupId, "add_membership", {
    membership,
  });
  socketIo.notifyUser(memberId, "add_chat", { chat });
  socketIo.notifyGroup(groupId, "add_message", { message });

  res.json({ success: true });
};

module.exports.deleteMembers = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId } = matchedData(req);

  const { message } = await prisma.$transaction(async (tx) => {
    const now = new Date();

    await tx.membership.updateMany({
      where: { groupId, endedAt: null },
      data: { endedAt: now },
    });

    const { id: chatId } = await tx.chat.findUnique({
      where: { groupId },
      select: { id: true },
    });

    const message = await tx.message.create({
      data: { chatId, type: "CLOSE", userId, sentAt: now },
      select: apiSelectors.message,
    });

    return { message };
  });

  socketIo.notifyGroup(groupId, "add_message", { message });
  socketIo.notifyGroup(groupId, "update_group", {
    group: { id: groupId, description: null, memberships: null },
  });
  socketIo.closeGroupRoom(groupId);

  res.json({ success: true });
};

module.exports.patchMember = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId, memberId, role } = matchedData(req);

  if (userId === memberId) {
    throw new HttpError(422, "You cannot update your own role");
  }

  const { membership, message } = await prisma.$transaction(async (tx) => {
    let query;
    try {
      query = await tx.membership.update({
        where: { userId_groupId: { userId: memberId, groupId }, endedAt: null },
        data: { role },
        select: {
          userId: true,
          groupId: true,
          role: true,
          group: { select: { chat: { select: { id: true } } } },
        },
      });
    } catch (error) {
      throw error.code === "P2025"
        ? new HttpError(404, "Member not found.")
        : error;
    }

    const { group, ...membership } = query;

    const message = await tx.message.create({
      data: {
        userId,
        chatId: group.chat.id,
        type: "ROLE_UPDATE",
        metadata: { targetUserId: memberId, role },
      },
      select: apiSelectors.message,
    });

    return { membership, message };
  });

  socketIo.notifyGroup(groupId, "add_message", { message });
  socketIo.notifyGroup(groupId, "update_membership", { membership });

  res.json({ success: true });
};

module.exports.deleteMember = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId, memberId } = matchedData(req);

  if (userId === memberId) {
    throw new HttpError(422, "You cannot remove yourself.");
  }

  const { membership, message } = await prisma.$transaction(async (tx) => {
    let query;

    try {
      query = await tx.membership.update({
        where: { userId_groupId: { userId: memberId, groupId }, endedAt: null },
        data: { endedAt: new Date() },
        select: {
          userId: true,
          groupId: true,
          group: { select: { chat: { select: { id: true } } } },
        },
      });
    } catch (error) {
      throw error.code === "P2025"
        ? new HttpError(404, "Member not found.")
        : error;
    }

    const { group, ...membership } = query;

    const message = await tx.message.create({
      data: {
        chatId: group.chat.id,
        type: "LEAVE",
        userId,
        metadata: { targetUserId: memberId },
      },
      select: apiSelectors.message,
    });

    return { membership, message };
  });

  socketIo.notifyGroup(groupId, "add_message", { message });
  socketIo.removeFromGroupRoom(memberId, groupId);
  socketIo.notifyGroup(groupId, "remove_membership", { membership });
  socketIo.notifyUser(memberId, "update_group", {
    group: { id: groupId, description: null, memberships: null },
  });

  res.json({ success: true });
};

module.exports.deleteMemberMe = async (req, res) => {
  const { id: userId } = req.user;
  const { groupId } = matchedData(req);

  const { membership, message, promotedMembership, promotionMessage } =
    await prisma.$transaction(async (tx) => {
      const {
        group: {
          chat: { id: chatId },
        },
        ...membership
      } = await tx.membership.update({
        where: { userId_groupId: { userId, groupId }, endedAt: null },
        data: { endedAt: new Date() },
        select: {
          userId: true,
          groupId: true,
          role: true,
          group: { select: { chat: { select: { id: true } } } },
        },
      });

      const message = await tx.message.create({
        data: {
          chatId,
          userId,
          type: "LEAVE",
        },
        select: apiSelectors.message,
      });

      if (membership.role !== "ADMIN") {
        return { membership, message };
      }

      const succeedingMembership = await tx.membership.findFirst({
        where: { groupId, endedAt: null },
        select: { userId: true },
      });

      if (!succeedingMembership) {
        return { membership, message };
      }

      const promotedId = succeedingMembership.userId;
      const role = "ADMIN";
      const promotedMembership = await tx.membership.update({
        where: {
          userId_groupId: { userId: promotedId, groupId },
        },
        data: { role },
        select: { userId: true, groupId: true, role: true },
      });

      const promotionMessage = await tx.message.create({
        data: {
          chatId,
          type: "ROLE_UPDATE",
          userId: promotedId,
          metadata: { role },
        },
        select: apiSelectors.message,
      });

      return {
        membership,
        message,
        promotedMembership,
        promotionMessage,
      };
    });

  socketIo.notifyGroup(groupId, "add_message", { message });
  socketIo.removeFromGroupRoom(userId, groupId);
  socketIo.notifyGroup(groupId, "remove_membership", { membership });
  socketIo.notifyUser(userId, "update_group", {
    group: { id: groupId, description: null, memberships: null },
  });

  if (promotedMembership) {
    socketIo.notifyGroup(groupId, "add_message", { message: promotionMessage });
    socketIo.notifyGroup(groupId, "update_membership", {
      membership: promotedMembership,
    });
  }

  res.json({ success: true });
};
