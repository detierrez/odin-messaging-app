import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isUnauthenticatedError } from "./errors";

function handleAuthError(error) {
  if (isUnauthenticatedError(error)) {
    window.location.replace("/logout");
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (!query.meta?.skipAuthRedirect) {
        handleAuthError(error);
      }
    },
  }),
  mutationCache: new MutationCache({ onError: handleAuthError }),
});
