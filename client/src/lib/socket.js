import { io } from "socket.io-client";
import { SERVER_BASE_URL } from "@lib/api";
import { DEFAULT_GROUP_NAME } from "@lib/constants";
import { DEFAULT_GROUP_AVATAR, DEFAULT_USER_AVATAR } from "@lib/images";
import { queryClient } from "@lib/query-client";

export const socket = io(SERVER_BASE_URL, {
  withCredentials: true,
  autoConnect: false,
});

let isChatQueueActive = false;
let queuedChatEvents = [];

function applyAddChat(chat) {
  queryClient.setQueryData(["chats"], (chats) => {
    if (!chats) return chats;
    return {
      ...chats,
      [chat.id]: chat,
    };
  });
}

function applyAddMessage(message) {
  queryClient.setQueryData(["chats", message.chatId, "messages"], (data) => {
    if (!data) return data;
    const [firstPage = [], ...rest] = data.pages;
    if (firstPage.some((m) => m.id === message.id)) {
      return data;
    }
    return {
      pages: [[message, ...firstPage], ...rest],
      pageParams: data.pageParams,
    };
  });

  queryClient.setQueryData(["chats"], (chats) => {
    const chat = chats?.[message.chatId];
    if (!chat) return chats;
    const latest = chat.messages?.at(-1);
    if (latest && (latest.id === message.id || latest.sentAt > message.sentAt)) {
      return chats;
    }
    return {
      ...chats,
      [message.chatId]: {
        ...chat,
        messages: [message],
      },
    };
  });
}

function enqueueOrRunChatEvent(handler) {
  if (isChatQueueActive) {
    queuedChatEvents.push(handler);
  } else {
    handler();
  }
}

export function startChatEventQueue() {
  isChatQueueActive = true;
  queuedChatEvents = [];
}

export function flushChatEventQueue() {
  isChatQueueActive = false;
  const events = queuedChatEvents;
  queuedChatEvents = [];
  for (const replay of events) {
    replay();
  }
}

export function clearChatEventQueue() {
  isChatQueueActive = false;
  queuedChatEvents = [];
}

function registerCacheListeners() {
  socket.io.on("reconnect", () => {
    queryClient.invalidateQueries({ queryKey: ["chats"] });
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
    enqueueOrRunChatEvent(() => applyAddChat(chat));
  });

  socket.on("add_message", ({ message }) => {
    enqueueOrRunChatEvent(() => applyAddMessage(message));
  });
}

registerCacheListeners();

export function connectSocket() {
  if (socket.connected) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const onDone = () => {
      socket.off("connect", onDone);
      socket.off("connect_error", onDone);
      resolve();
    };

    socket.on("connect", onDone);
    socket.on("connect_error", onDone);
    socket.connect();
  });
}

export function disconnectSocket() {
  clearChatEventQueue();
  if (socket.connected || socket.active) {
    socket.disconnect();
  }
}
