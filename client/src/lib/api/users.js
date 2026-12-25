import { fetchBackend } from "./client";

export const usersApi = {
  async getOwnUserId(signal) {
    const { user } = await fetchBackend("/users/me", { signal });
    return user.id;
  },

  async getUser(userId, signal) {
    const { user } = await fetchBackend(`/users/${userId}`, { signal });
    return user;
  },

  updateProfile({ alias, description: desc, file }, signal) {
    const formData = new FormData();
    (alias || alias === "") && formData.append("alias", alias);
    (desc || desc === "") && formData.append("description", desc);
    file && formData.append("avatar", file);

    return fetchBackend("/users/me", {
      method: "PATCH",
      body: formData,
      signal,
    });
  },
};
