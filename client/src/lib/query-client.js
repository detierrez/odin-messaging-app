import { MutationCache, QueryClient } from "@tanstack/react-query";
import { isUnauthenticatedError } from "./errors";

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error) => {
      if (isUnauthenticatedError(error)) {
        window.location.replace("/logout");
      }
    },
  }),
});
