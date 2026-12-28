import { queryOptions } from "@tanstack/react-query";
import { usersApi } from "../api";
import { DEFAULT_USER_AVATAR } from "../images";

export const userQueries = {
  ownId() {
    return queryOptions({
      queryKey: ["ownId"],
      queryFn: ({ signal }) => usersApi.getOwnUserId(signal),
      staleTime: Infinity,
    });
  },

  user(userId) {
    return queryOptions({
      queryKey: ["users", userId],
      queryFn: ({ signal }) =>
        usersApi.getUser(userId, signal).then((user) => ({
          ...user,
          name: user.alias || user.username,
          avatarUrl: user.avatarUrl || DEFAULT_USER_AVATAR,
        })),
      enabled: !!userId,
      staleTime: Infinity,
    });
  },

  onlineUsers() {
    return queryOptions({
      queryKey: ["onlineUsers"],
      queryFn: () => new Set(),
      staleTime: Infinity,
      gcTime: Infinity,
    });
  },
};
