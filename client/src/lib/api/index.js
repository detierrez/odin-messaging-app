import { authApi } from "./auth";
import { usersApi } from "./users";
import { friendsApi } from "./friends";
import { groupsApi } from "./groups";
import { chatsApi } from "./chats";

export { SERVER_BASE_URL } from "./client";
export { authApi, usersApi, friendsApi, groupsApi, chatsApi };

export const api = {
  ...authApi,
  ...usersApi,
  ...friendsApi,
  ...groupsApi,
  ...chatsApi,
};
