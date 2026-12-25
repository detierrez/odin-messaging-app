import { queryOptions } from "@tanstack/react-query";
import { usersApi } from "../api";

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
        usersApi
          .getUser(userId, signal)
          .then((user) => ({ ...user, name: user.alias ?? user.username })),
      enabled: !!userId,
    });
  },
};
