import { fetchBackend } from "./client";

export const authApi = {
  login(username, password, signal) {
    return fetchBackend("/login", {
      body: { username, password },
      signal,
    });
  },

  logout(signal) {
    return fetchBackend("/logout", { method: "POST", signal });
  },
};
