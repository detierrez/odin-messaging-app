import { useEffect } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { SERVER_BASE_URL } from "@lib/api";
import { DEFAULT_USER_AVATAR } from "@lib/images";

export function SocketProvider({ children }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = io(SERVER_BASE_URL, { withCredentials: true });

    socket.on("update_user", ({ user: { id: userId, ...newData } }) =>
      queryClient.setQueryData(["users", userId], (user) => {
        if (!user) return user;
        const merged = { ...user, ...newData };
        return {
          ...merged,
          name: merged.alias || merged.username,
          avatarUrl: merged.avatarUrl || DEFAULT_USER_AVATAR,
        };
      }),
    );

    const updateRequest = (request, action) => {
      queryClient.setQueryData(["requests"], (requests) => {
        if (!requests) return requests;
        const ownId = queryClient.getQueryData(["ownId"]);
        const isSent = request.senderId === ownId;
        const key = isSent ? "sentTo" : "receivedFrom";
        const otherUserId = isSent ? request.receiverId : request.senderId;
        const nextSet = new Set(requests[key]);
        nextSet[action](otherUserId);
        return { ...requests, [key]: nextSet };
      });
    };

    socket.on("add_request", ({ request }) => updateRequest(request, "add"));
    socket.on("remove_request", ({ request }) =>
      updateRequest(request, "delete"),
    );

    const updateFriend = (friendId, action) => {
      queryClient.setQueryData(["friends"], (friends) => {
        if (!friends) return friends;
        const nextSet = new Set(friends);
        nextSet[action](friendId);
        return nextSet;
      });
    };

    socket.on("add_friend", ({ friendId }) => updateFriend(friendId, "add"));
    socket.on("remove_friend", ({ friendId }) =>
      updateFriend(friendId, "delete"),
    );

    socket.on("add_message", ({ message }) => {
      queryClient.setQueryData(
        ["chats", message.chatId, "messages"],
        (data) => {
          if (!data) return data;
          const [firstPage = [], ...rest] = data.pages;
          return {
            pages: [[message, ...firstPage], ...rest],
            pageParams: data.pageParams,
          };
        },
      );

      queryClient.setQueryData(["chats"], (chats) => {
        if (!chats?.[message.chatId]) return chats;
        return {
          ...chats,
          [message.chatId]: {
            ...chats[message.chatId],
            messages: [message],
          },
        };
      });
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [queryClient]);

  return children;
}
