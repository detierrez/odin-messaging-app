import { redirect } from "react-router";
import { authApi } from "@lib/api";
import { ApiError, isUnauthenticatedError } from "@lib/errors";
import { queries } from "@lib/queries";
import { queryClient } from "@lib/query-client";

const checkLoggedIn = async () => {
  try {
    await queryClient.fetchQuery(queries.ownId());
    return true;
  } catch (e) {
    if (isUnauthenticatedError(e)) {
      return false;
    }
    throw new Error("Error getting profile", { cause: e });
  }
};

export const loaders = {
  async app() {
    if (!(await checkLoggedIn())) {
      return redirect("/login");
    }
    return null;
  },

  async login() {
    if (await checkLoggedIn()) {
      return redirect("/");
    }
    return null;
  },

  async logout() {
    if (await checkLoggedIn()) {
      await authApi.logout();
      queryClient.clear();
    }
    return redirect("/login");
  },
};

export const actions = {
  async login({ request }) {
    const formData = await request.formData();
    try {
      await authApi.login(formData.get("username"), formData.get("password"));
      queryClient.clear();
      return redirect("/");
    } catch (e) {
      if (e instanceof ApiError) {
        return e;
      }
      return {
        body: {
          errors: [
            {
              type: "NETWORK_ERROR",
              message: "Unable to connect to the server. Please try again.",
            },
          ],
        },
      };
    }
  },
};
