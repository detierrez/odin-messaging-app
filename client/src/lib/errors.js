export class ApiError extends Error {
  constructor(payload) {
    super(payload.status);
    this.body = payload;
  }
}

export class NetworkError extends Error {
  constructor(message = "Unable to connect to the server. Please try again.") {
    super(message);
    this.body = {
      errors: [
        {
          type: "NETWORK_ERROR",
          message,
        },
      ],
    };
  }
}

export function isUnauthenticatedError(error) {
  return (
    error instanceof ApiError &&
    error.body?.errors?.[0]?.type === "UNAUTHENTICATED"
  );
}
