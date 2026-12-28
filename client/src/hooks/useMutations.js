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

export function useLeaveGroup() {
  return useMutation({
    mutationFn: (groupId) => groupsApi.leaveGroup(groupId),
  });
}

export function useCloseGroup() {
  return useMutation({
    mutationFn: (groupId) => groupsApi.closeGroup(groupId),
  });
}

export function useUpdateGroup() {
  return useMutation({
    mutationFn: ({ groupId, ...fields }) =>
      groupsApi.updateGroup(groupId, fields),
  });
}

export function useAddMember() {
  return useMutation({
    mutationFn: ({ groupId, memberId }) =>
      groupsApi.addMember(groupId, memberId),
  });
}

export function useUpdateMember() {
  return useMutation({
    mutationFn: ({ groupId, memberId, role }) =>
      groupsApi.updateMember(groupId, memberId, role),
  });
}

export function useRemoveMember() {
  return useMutation({
    mutationFn: ({ groupId, memberId }) =>
      groupsApi.removeMember(groupId, memberId),
  });
}

export function useSendMessage() {
  return useMutation({
    mutationFn: ({ chatId, content, attachment }) =>
      chatsApi.postMessage(chatId, content, attachment),
  });
}
