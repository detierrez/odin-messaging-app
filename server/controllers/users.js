const bcrypt = require("bcryptjs");
const { matchedData } = require("express-validator");
const prisma = require("../lib/prisma");
const socketIo = require("../lib/socket-io");
const { HttpError } = require("../lib/errors");
const { deleteCloudinaryFile } = require("../middlewares/cloudinary");
const apiSelectors = require("./api-selectors");

module.exports.getMe = async (req, res) => {
  const { id: userId } = req.user;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: apiSelectors.user,
  });

  res.json({ user });
};

module.exports.patchMe = async (req, res) => {
  const { id: userId } = req.user;
  const { alias, description } = matchedData(req);
  const { avatarUrl } = req;

  const previousUser = avatarUrl
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      })
    : null;

  const { friendshipsA, friendshipsB, memberships, ...user } =
    await prisma.user.update({
      where: { id: userId },
      data: { alias, description, avatarUrl },
      select: {
        ...apiSelectors.user,
        friendshipsA: {
          where: { endedAt: null },
          select: { friendAId: true },
        },
        friendshipsB: {
          where: { endedAt: null },
          select: { friendBId: true },
        },
        memberships: {
          where: { endedAt: null },
          select: { groupId: true },
        },
      },
    });

  if (
    avatarUrl &&
    previousUser?.avatarUrl &&
    previousUser.avatarUrl !== avatarUrl
  ) {
    await deleteCloudinaryFile(previousUser.avatarUrl);
  }

  const friendIds = [
    ...friendshipsA.map(({ friendAId }) => friendAId),
    ...friendshipsB.map(({ friendBId }) => friendBId),
  ];
  const groupIds = memberships.map(({ groupId }) => groupId);

  socketIo.notifyRooms(
    { userIds: [userId, ...friendIds], groupIds },
    "update_user",
    {
      user: {
        id: userId,
        ...(alias ? { alias } : {}),
        ...(description ? { description } : {}),
        ...(avatarUrl ? { avatarUrl } : {}),
      },
    },
  );

  res.json({ user });
};

module.exports.patchPassword = async (req, res) => {
  const { id: userId } = req.user;
  const { currentPassword, newPassword } = matchedData(req);

  const passwordRecord = await prisma.password.findUnique({
    where: { userId },
    select: { hash: true },
  });

  const isCurrentPasswordValid =
    passwordRecord &&
    (await bcrypt.compare(currentPassword, passwordRecord.hash));

  if (!isCurrentPasswordValid) {
    throw new HttpError(401, "Incorrect current password", {
      type: "FAILED_AUTHENTICATION",
    });
  }

  const hash = await bcrypt.hash(newPassword, 12);

  await prisma.password.update({
    where: { userId },
    data: { hash },
  });

  res.json({ success: true });
};

module.exports.getUser = async (req, res) => {
  const { userId } = matchedData(req);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: apiSelectors.user,
  });

  if (!user) {
    throw new HttpError(404, "User not found");
  }

  res.json({ user });
};
