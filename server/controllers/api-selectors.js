const user = {
  id: true,
  username: true,
  alias: true,
  avatarUrl: true,
  description: true,
  lastSeenAt: true,
};

const message = {
  id: true,
  chatId: true,
  userId: true,
  type: true,
  sentAt: true,
  content: true,
  attachmentUrl: true,
  metadata: true,
};

const friendship = {
  friendAId: true,
  friendBId: true,
  endedAt: true,
  chat: { select: { id: true } },
};

const group = {
  id: true,
  name: true,
  description: false,
  avatarUrl: true,
  chat: { select: { id: true } },
  memberships: false,
};

const fullAccessGroup = {
  ...group,
  description: true,
  memberships: {
    where: { endedAt: null },
    select: { userId: true, groupId: true, role: true },
  },
};

const apiSelectors = {
  user,
  message,
  friendship,
  group,
  fullAccessGroup,
};

module.exports = apiSelectors;
