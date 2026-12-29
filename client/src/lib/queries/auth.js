import { queryOptions } from "@tanstack/react-query";
import { authApi } from "../api";
import { isUnauthenticatedError } from "../errors";

export const authQueries = {
  status({ skipAuthRedirect = false } = {}) {
    return queryOptions({
      queryKey: ["status"],
      queryFn: ({ signal }) => authApi.getStatus(signal),
      meta: { skipAuthRedirect },
      retry: (failureCount, error) =>
        !isUnauthenticatedError(error) && failureCount < 3,
    });
  },
};
