import { ApiError } from "../errors";

export const SERVER_BASE_URL = import.meta.env.VITE_SERVER_URL;

export async function fetchBackend(path, { body, method, signal } = {}) {
  const options = {
    signal,
    credentials: "include",
    method: method ?? (body ? "POST" : "GET"),
    ...(!body
      ? {}
      : body instanceof FormData
        ? { body }
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
  };

  const response = await fetch(SERVER_BASE_URL + path, options);
  const { status } = response;
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (import.meta.env.DEV) {
    console.log(`${options.method} ${path} > ${status}`, {
      body: options.body,
      payload,
    });
  }

  if (status >= 400) {
    throw new ApiError(payload);
  }

  return payload;
}
