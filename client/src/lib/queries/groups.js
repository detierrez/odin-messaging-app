import { queryOptions } from "@tanstack/react-query";
import { groupsApi } from "../api";

export const groupQueries = {
  group(groupId) {
    return queryOptions({
      queryKey: ["groups", groupId],
      queryFn: ({ signal }) => groupsApi.getGroup(groupId, signal),
      enabled: !!groupId,
    });
  },
};
