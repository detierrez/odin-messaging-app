import { fetchBackend } from "./client";

export const friendsApi = {
  getRequests(signal) {
    return fetchBackend("/requests", { signal });
  },

  sendRequest(username, signal) {
    return fetchBackend("/requests", { body: { username }, signal });
  },

  deleteRequest(userId, signal) {
    return fetchBackend(`/requests/${userId}`, { method: "DELETE", signal });
  },

  async getFriends(signal) {
    const { friendIds } = await fetchBackend("/friends", { signal });
    return friendIds;
  },

  acceptRequest(userId, signal) {
    return fetchBackend(`/friends/${userId}`, { method: "POST", signal });
  },

  removeFriend(friendId, signal) {
    return fetchBackend(`/friends/${friendId}`, { method: "DELETE", signal });
  },
};
