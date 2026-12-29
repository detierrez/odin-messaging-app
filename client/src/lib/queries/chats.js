import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { chatsApi } from "../api";

export const chatQueries = {
  chats() {
    return queryOptions({
      queryKey: ["chats"],
      queryFn: async ({ signal }) => {
        const fetchedChats = await chatsApi.getInbox(signal);
        return fetchedChats.reduce(
          (chats, chat) => ((chats[chat.id] = chat), chats),
          {},
        );
      },
      staleTime: Infinity,
    });
  },

  messages(chatId) {
    return infiniteQueryOptions({
      queryKey: ["chats", chatId, "messages"],
      queryFn: ({ pageParam, signal }) => {
        const { cursor, limit } = pageParam ?? {};
        return chatsApi.loadMessages(chatId, cursor, limit, signal);
      },
      initialPageParam: { cursor: null, limit: 10 },
      getNextPageParam: (lastPage, _, lastParams) => {
        const oldest = lastPage?.at(-1);
        if (!oldest || oldest.metadata?.isOldestMessage) {
          return null;
        }
        return { ...lastParams, cursor: oldest.id };
      },
      select: (data) => (data ? data.pages.flat().reverse() : data),
      staleTime: Infinity,
    });
  },
};
