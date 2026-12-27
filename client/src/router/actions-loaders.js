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

function createNetworkError() {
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

export const loaders = {
  async app() {
    if (!(await checkLoggedIn())) {
      return redirect("/login");
    }
    return null;
  },

  async auth() {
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
      return createNetworkError();
    }
  },

  async signup({ request }) {
    const formData = await request.formData();
    const username = formData.get("username");
    const password = formData.get("password");
    const confirmPassword = formData.get("confirmPassword");

    if (password !== confirmPassword) {
      return {
        body: {
          errors: [
            {
              type: "VALIDATION_ERROR",
              field: "confirmPassword",
              message: "Passwords do not match",
            },
          ],
        },
      };
    }

    try {
      await authApi.signup(username, password);
      const params = new URLSearchParams({
        registered: "1",
        ...(username ? { username: String(username).trim() } : {}),
      });
      return redirect(`/login?${params.toString()}`);
    } catch (e) {
      if (e instanceof ApiError) {
        return e;
      }
      return createNetworkError();
    }
  },
};
