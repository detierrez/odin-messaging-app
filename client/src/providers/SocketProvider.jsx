import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { ConnectionContext } from "@contexts";
import { SERVER_BASE_URL } from "@lib/api";
import { DEFAULT_GROUP_NAME } from "@lib/constants";
import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";

export function SocketProvider({ children }) {
  const queryClient = useQueryClient();
  const socketRef = useRef(null);
  const [hasConnectionError, setHasConnectionError] = useState(false);

  const reconnect = useCallback(() => {
    const socket = socketRef.current;
    if (socket && !socket.connected) {
      socket.connect();
    }
  }, []);

  useEffect(() => {
    const socket = io(SERVER_BASE_URL, { withCredentials: true });
    socketRef.current = socket;

    socket.on("connect", () => setHasConnectionError(false));
    socket.on("connect_error", () => setHasConnectionError(true));
    socket.on("disconnect", (reason) => {
      if (reason !== "io client disconnect") {
        setHasConnectionError(true);
      }
    });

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

    socket.on("online_friends", ({ onlineFriendIds }) =>
      queryClient.setQueryData(["onlineUsers"], new Set(onlineFriendIds)),
    );

    socket.on("presence_update", ({ userId, isOnline, lastSeenAt }) => {
      queryClient.setQueryData(["onlineUsers"], (prev) => {
        const next = new Set(prev);
        if (isOnline) {
          next.add(userId);
        } else {
          next.delete(userId);
        }
        return next;
      });

      if (lastSeenAt !== undefined) {
        queryClient.setQueryData(["users", userId], (user) => {
          if (!user) return user;
          return { ...user, lastSeenAt };
        });
      }
    });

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

    socket.on("update_group", ({ group: { id: groupId, ...newData } }) =>
      queryClient.setQueryData(["groups", groupId], (group) => {
        if (!group) return group;
        const merged = { ...group, ...newData };
        return {
          ...merged,
          name: merged.name || DEFAULT_GROUP_NAME,
          avatarUrl: merged.avatarUrl || DEFAULT_GROUP_AVATAR,
        };
      }),
    );

    socket.on("add_membership", ({ membership }) => {
      const ownId = queryClient.getQueryData(["ownId"]);
      if (membership.userId === ownId) {
        queryClient.invalidateQueries({
          queryKey: ["groups", membership.groupId],
        });
        return;
      }

      queryClient.setQueryData(["groups", membership.groupId], (group) => {
        if (!group?.memberships) return group;
        if (group.memberships.some((m) => m.userId === membership.userId)) {
          return group;
        }
        return {
          ...group,
          memberships: [...group.memberships, membership],
        };
      });
    });

    socket.on("remove_membership", ({ membership }) =>
      queryClient.setQueryData(["groups", membership.groupId], (group) => {
        if (!group?.memberships) return group;
        return {
          ...group,
          memberships: group.memberships.filter(
            (m) => m.userId !== membership.userId,
          ),
        };
      }),
    );

    socket.on("update_membership", ({ membership }) =>
      queryClient.setQueryData(["groups", membership.groupId], (group) => {
        if (!group?.memberships) return group;
        return {
          ...group,
          memberships: group.memberships.map((m) =>
            m.userId === membership.userId ? { ...m, ...membership } : m,
          ),
        };
      }),
    );

    socket.on("add_chat", ({ chat }) => {
      queryClient.setQueryData(["chats"], (chats) => {
        if (!chats) return chats;
        return {
          ...chats,
          [chat.id]: chat,
        };
      });
    });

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
      socketRef.current = null;
    };
  }, [queryClient]);

  const value = useMemo(
    () => ({ hasConnectionError, reconnect }),
    [hasConnectionError, reconnect],
  );

  return (
    <ConnectionContext value={value}>{children}</ConnectionContext>
  );
}
