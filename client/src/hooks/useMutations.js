import { useMutation } from "@tanstack/react-query";
import { chatsApi, friendsApi, groupsApi, usersApi } from "@lib/api";

export function useUpdateProfile() {
  return useMutation({
    mutationFn: ({ field, value }) => usersApi.updateProfile({ [field]: value }),
  });
}

export function useSendRequest() {
  return useMutation({
    mutationFn: (username) => friendsApi.sendRequest(username),
  });
}

export function useRespondToRequest() {
  return useMutation({
    mutationFn: ({ accept, userId }) =>
      accept ? friendsApi.acceptRequest(userId) : friendsApi.deleteRequest(userId),
  });
}

export function useRemoveFriend() {
  return useMutation({
    mutationFn: (friendId) => friendsApi.removeFriend(friendId),
  });
}

export function useCreateGroup() {
  return useMutation({
    mutationFn: ({ name, description, memberIds, file }) =>
      groupsApi.createGroup(name, description, memberIds, file),
  });
}

export function useSendMessage() {
  return useMutation({
    mutationFn: ({ chatId, content, attachment }) =>
      chatsApi.postMessage(chatId, content, attachment),
  });
}
