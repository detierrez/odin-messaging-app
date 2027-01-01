import { authApi } from "./api";
import { isUnauthenticatedError } from "./errors";
import { queries } from "./queries";
import { queryClient } from "./query-client";
import { disconnectSocket } from "./socket";

export async function checkLoggedIn() {
  try {
    await queryClient.fetchQuery(queries.status({ skipAuthRedirect: true }));
    return true;
  } catch (e) {
    if (isUnauthenticatedError(e)) {
      return false;
    }
  }
}

export async function logout() {
  if (await checkLoggedIn()) {
    await authApi.logout();
    disconnectSocket();
    queryClient.clear();
  }
}
