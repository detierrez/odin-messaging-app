import { queryOptions } from "@tanstack/react-query";
import { friendsApi } from "../api";

export const friendQueries = {
  requests() {
    return queryOptions({
      queryKey: ["requests"],
      queryFn: async ({ client, signal }) => {
        const { requests } = await friendsApi.getRequests(signal);
        const ownId = client.getQueryData(["ownId"]);
        return requests.reduce(
          (grouped, { senderId, receiverId }) => {
            if (senderId === ownId) {
              grouped.sentTo.add(receiverId);
            } else {
              grouped.receivedFrom.add(senderId);
            }
            return grouped;
          },
          { sentTo: new Set(), receivedFrom: new Set() },
        );
      },
      staleTime: Infinity,
    });
  },

  friends() {
    return queryOptions({
      queryKey: ["friends"],
      queryFn: async ({ signal }) =>
        new Set(await friendsApi.getFriends(signal)),
      staleTime: Infinity,
    });
  },
};
