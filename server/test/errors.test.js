const express = require("express");
const request = require("supertest");
const app = require("../app");
const { store } = require("../middlewares/session");
const {
  throwNotFoundError,
  maskInternalErrors,
  respondWithError,
} = require("../middlewares/errors");
const { HttpError } = require("../lib/errors");

describe("Testing error middleware", () => {
  let consoleSpy;

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  afterAll(async () => {
    await store.shutdown();
  });

  describe("unknown routes (throwNotFoundError)", () => {
    it("returns 404 NOT_FOUND for unknown routes", async () => {
      const res = await request(app).get("/this-route-does-not-exist").expect(404);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "NOT_FOUND",
          code: 404,
          timestamp: expect.any(String),
        }),
      );
    });
  });

  describe("maskInternalErrors and respondWithError", () => {
    const createTestApp = (routeHandler) => {
      const testApp = express();
      testApp.get("/test", routeHandler);
      testApp.use(throwNotFoundError, maskInternalErrors, respondWithError);
      return testApp;
    };

    it("passes HttpError through with its status code and message", async () => {
      const testApp = createTestApp(() => {
        throw new HttpError(403, "Custom forbidden message");
      });

      const res = await request(testApp).get("/test").expect(403);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "FORBIDDEN",
          code: 403,
          errors: [{ message: "Custom forbidden message" }],
        }),
      );
    });

    it("masks PrismaClient errors as 502 BAD_GATEWAY", async () => {
      const testApp = createTestApp(() => {
        const err = new Error("Sensitive SQL / Prisma error");
        err.name = "PrismaClientKnownRequestError";
        throw err;
      });

      const res = await request(testApp).get("/test").expect(502);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "BAD_GATEWAY",
          code: 502,
        }),
      );
      expect(JSON.stringify(res.body)).not.toContain("Sensitive SQL");
    });

    it("masks unexpected internal errors as 500 INTERNAL_SERVER_ERROR", async () => {
      const testApp = createTestApp(() => {
        throw new Error("Sensitive internal failure");
      });

      const res = await request(testApp).get("/test").expect(500);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "INTERNAL_SERVER_ERROR",
          code: 500,
        }),
      );
      expect(JSON.stringify(res.body)).not.toContain("Sensitive internal");
    });

    it("converts errors with an HTTP code property into HttpError", async () => {
      const testApp = createTestApp(() => {
        const err = new Error("Payload too large");
        err.code = 413;
        throw err;
      });

      const res = await request(testApp).get("/test").expect(413);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "PAYLOAD_TOO_LARGE",
          code: 413,
          errors: [{ message: "Payload too large" }],
        }),
      );
    });
  });
});
