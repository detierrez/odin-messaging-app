import { userQueries } from "./users";
import { friendQueries } from "./friends";
import { groupQueries } from "./groups";
import { chatQueries } from "./chats";

export const queries = {
  ...userQueries,
  ...friendQueries,
  ...groupQueries,
  ...chatQueries,
};
