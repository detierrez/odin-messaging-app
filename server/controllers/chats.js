const prisma = require("../lib/prisma");
const apiSelectors = require("./api-selectors");

module.exports.getChats = async (req, res) => {
  const { id: userId } = req.user;

  const rawChats = await prisma.chat.findMany({
    where: {
      OR: [
        { group: { memberships: { some: { userId } } } },
        { OR: [{ friendAId: userId }, { friendBId: userId }] },
      ],
    },
    select: {
      id: true,
      groupId: true,
      friendAId: true,
      friendBId: true,
      messages: {
        select: apiSelectors.message,
        orderBy: { id: "desc" },
        take: 1,
      },
    },
  });

  const chats = rawChats.map(({ friendAId, friendBId, ...chat }) => ({
    ...chat,
    friendId:
      friendAId === null ? null : friendAId === userId ? friendBId : friendAId,
  }));

  res.json({ chats });
};
