import { useGroup, useUser } from "./useQueries";

export function useChatProfile(chat, { waitAvatar = false } = {}) {
  const { friendId, groupId } = chat;
  const groupQuery = useGroup(groupId, { waitAvatar });
  const userQuery = useUser(friendId, { waitAvatar });

  const { group, user, ...restOfQuery } = groupId ? groupQuery : userQuery;

  return { profile: groupId ? group : user, ...restOfQuery };
}
