import { fetchBackend } from "./client";

export const authApi = {
  getStatus(signal) {
    return fetchBackend("/status", { signal });
  },

  signup(username, password, signal) {
    return fetchBackend("/signup", {
      body: { username, password },
      signal,
    });
  },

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
