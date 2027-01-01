import { redirect } from "react-router";
import { authApi } from "@lib/api";
import { checkLoggedIn } from "@lib/auth";
import { ApiError, NetworkError } from "@lib/errors";
import { queries } from "@lib/queries";
import { queryClient } from "@lib/query-client";
import {
  connectSocket,
  disconnectSocket,
  flushChatEventQueue,
  startChatEventQueue,
} from "@lib/socket";

export const loaders = {
  async app() {
    if (!(await checkLoggedIn())) {
      disconnectSocket();
      return redirect("/login");
    }
    startChatEventQueue();
    await connectSocket();
    try {
      await Promise.all([
        queryClient.ensureQueryData(queries.ownId()),
        queryClient.ensureQueryData(queries.chats()),
      ]);
    } finally {
      flushChatEventQueue();
    }
    return null;
  },

  async auth() {
    if (await checkLoggedIn()) {
      return redirect("/");
    }
    return null;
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
      return new NetworkError();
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
      return new NetworkError();
    }
  },
};
