import { queryOptions } from "@tanstack/react-query";
import { groupsApi } from "../api";
import { DEFAULT_GROUP_NAME } from "../constants";
import { DEFAULT_GROUP_AVATAR } from "../images";

export const groupQueries = {
  group(groupId) {
    return queryOptions({
      queryKey: ["groups", groupId],
      queryFn: ({ signal }) =>
        groupsApi.getGroup(groupId, signal).then((group) => ({
          ...group,
          name: group.name || DEFAULT_GROUP_NAME,
          avatarUrl: group.avatarUrl || DEFAULT_GROUP_AVATAR,
        })),
      enabled: !!groupId,
      staleTime: Infinity,
    });
  },
};
