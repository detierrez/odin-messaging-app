const request = require("supertest");
const { v2: cloudinary } = require("cloudinary");
const app = require("../app");
const { MAX_FILE_SIZE } = require("../middlewares/multer");
const { extractPublicId } = require("../middlewares/cloudinary");
const { store, createSessionOptions } = require("../middlewares/session");
const { seedUsers, cleanupUsers, mockSocketIo } = require("./utils");

describe("Testing session, HTTP security headers, and rate limiting", () => {
  const users = {
    main: {
      username: "secmain",
      password: "password123",
    },
  };

  beforeAll(async () => {
    mockSocketIo();
    await seedUsers(users);
  });

  afterEach(() => {
    delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanupUsers(users);
    await store.shutdown();
  });

  describe("Proxy trust and Helmet HTTP headers", () => {
    it("configures trust proxy to 1 hop", () => {
      expect(app.get("trust proxy")).toBe(1);
    });

    it("sets Helmet security headers and hides x-powered-by", async () => {
      const res = await request(app).get("/status").expect(401);

      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
      expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    });
  });

  describe("Session configuration", () => {
    it("does not set session cookies on unauthenticated requests (saveUninitialized: false)", async () => {
      const statusRes = await request(app).get("/status").expect(401);
      expect(statusRes.headers["set-cookie"]).toBeUndefined();

      const usersRes = await request(app).get("/users/me").expect(401);
      expect(usersRes.headers["set-cookie"]).toBeUndefined();
    });

    it("sets HttpOnly and SameSite=Lax cookie flags upon login in non-production", async () => {
      const res = await request(app)
        .post("/login")
        .send({ username: users.main.username, password: users.main.password })
        .expect(200);

      const cookies = res.headers["set-cookie"];
      expect(cookies).toBeDefined();
      expect(cookies[0]).toMatch(/HttpOnly/i);
      expect(cookies[0]).toMatch(/SameSite=Lax/i);
      expect(cookies[0]).not.toMatch(/;\s*Secure/i);
    });

    it("enables secure and cross-site cookie flags in production session options", () => {
      const prodOptions = createSessionOptions({
        NODE_ENV: "production",
        SESSION_SECRET: "prod-secret",
      });

      expect(prodOptions.resave).toBe(false);
      expect(prodOptions.saveUninitialized).toBe(false);
      expect(prodOptions.cookie).toEqual(
        expect.objectContaining({
          httpOnly: true,
          secure: true,
          sameSite: "none",
        }),
      );

      const customSameSiteOptions = createSessionOptions({
        NODE_ENV: "production",
        SESSION_SECRET: "prod-secret",
        SESSION_SAME_SITE: "lax",
      });
      expect(customSameSiteOptions.cookie.sameSite).toBe("lax");
    });
  });

  describe("Rate limiting", () => {
    beforeEach(() => {
      process.env.ENABLE_RATE_LIMIT_IN_TEST = "true";
    });

    it("throttles auth routes after 15 attempts per client IP with structured 429 JSON", async () => {
      const clientIp = "203.0.113.10";

      for (let i = 0; i < 15; i++) {
        await request(app)
          .post("/login")
          .set("X-Forwarded-For", clientIp)
          .send({})
          .expect(422);
      }

      const blocked = await request(app)
        .post("/login")
        .set("X-Forwarded-For", clientIp)
        .send({})
        .expect(429);

      expect(blocked.headers["ratelimit"]).toBeDefined();
      expect(blocked.body).toEqual(
        expect.objectContaining({
          status: "TOO_MANY_REQUESTS",
          code: 429,
          errors: [
            {
              type: "RATE_LIMIT_EXCEEDED",
              message:
                "Too many authentication attempts, please try again later.",
            },
          ],
        }),
      );

      // Distinct client IP behind reverse proxy is not throttled
      await request(app)
        .post("/signup")
        .set("X-Forwarded-For", "203.0.113.11")
        .send({})
        .expect(422);
    });

    it("skips rate limiting when NODE_ENV is development", async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "development";
      const clientIp = "203.0.113.12";

      try {
        for (let i = 0; i < 20; i++) {
          await request(app)
            .post("/login")
            .set("X-Forwarded-For", clientIp)
            .send({})
            .expect(422);
        }
      } finally {
        process.env.NODE_ENV = originalNodeEnv;
      }
    });

    it("throttles POST /requests after 30 attempts", async () => {
      const clientIp = "203.0.113.20";
      const agent = request.agent(app);

      await agent
        .post("/login")
        .set("X-Forwarded-For", clientIp)
        .send({ username: users.main.username, password: users.main.password })
        .expect(200);

      for (let i = 0; i < 30; i++) {
        await agent
          .post("/requests")
          .set("X-Forwarded-For", clientIp)
          .send({})
          .expect(422);
      }

      const blocked = await agent
        .post("/requests")
        .set("X-Forwarded-For", clientIp)
        .send({})
        .expect(429);

      expect(blocked.body).toEqual(
        expect.objectContaining({
          status: "TOO_MANY_REQUESTS",
          code: 429,
          errors: [
            {
              type: "RATE_LIMIT_EXCEEDED",
              message: "Too many friend requests, please try again later.",
            },
          ],
        }),
      );
    });

    it("throttles multipart file uploads after 30 attempts without throttling JSON updates", async () => {
      const clientIp = "203.0.113.30";
      const agent = request.agent(app);

      await agent
        .post("/login")
        .set("X-Forwarded-For", clientIp)
        .send({ username: users.main.username, password: users.main.password })
        .expect(200);

      // JSON non-multipart requests bypass the upload limiter
      for (let i = 0; i < 35; i++) {
        await agent
          .patch("/users/me")
          .set("X-Forwarded-For", clientIp)
          .send({ alias: `Alias ${i}` })
          .expect(200);
      }

      const uploadSpy = jest
        .spyOn(cloudinary.uploader, "upload")
        .mockResolvedValue({
          secure_url: "https://res.cloudinary.com/demo/rate-limit.png",
        });

      for (let i = 0; i < 30; i++) {
        await agent
          .patch("/users/me")
          .set("X-Forwarded-For", clientIp)
          .attach("avatar", Buffer.from("fake-image"), {
            filename: "avatar.png",
            contentType: "image/png",
          })
          .expect(200);
      }

      expect(uploadSpy).toHaveBeenCalledTimes(30);

      const blocked = await agent
        .patch("/users/me")
        .set("X-Forwarded-For", clientIp)
        .attach("avatar", Buffer.from("fake-image"), {
          filename: "avatar.png",
          contentType: "image/png",
        })
        .expect(429);

      // 31st upload was rejected before reaching Multer / Cloudinary
      expect(uploadSpy).toHaveBeenCalledTimes(30);
      expect(blocked.body).toEqual(
        expect.objectContaining({
          status: "TOO_MANY_REQUESTS",
          code: 429,
          errors: [
            {
              type: "RATE_LIMIT_EXCEEDED",
              message: "Too many file uploads, please try again later.",
            },
          ],
        }),
      );

      uploadSpy.mockRestore();
    });
  });

  describe("File upload hardening and Cloudinary public_id extraction", () => {
    it("extracts Cloudinary public_id and ignores external non-Cloudinary URLs", () => {
      expect(
        extractPublicId(
          "https://res.cloudinary.com/demo/image/upload/v1781901972/odinbox/user-1/avatar/pic123.png",
        ),
      ).toBe("odinbox/user-1/avatar/pic123");
      expect(
        extractPublicId(
          "https://res.cloudinary.com/demo/image/upload/odinbox/user-1/avatar/no-version.webp",
        ),
      ).toBe("odinbox/user-1/avatar/no-version");
      expect(extractPublicId("https://test.com/external-avatar.png")).toBeNull();
      expect(extractPublicId(null)).toBeNull();
    });

    it("rejects disallowed MIME types (including SVG and non-images) with 415 without uploading", async () => {
      const agent = request.agent(app);
      await agent
        .post("/login")
        .send({ username: users.main.username, password: users.main.password })
        .expect(200);

      const uploadSpy = jest.spyOn(cloudinary.uploader, "upload");

      for (const [filename, contentType] of [
        ["doc.pdf", "application/pdf"],
        ["xss.svg", "image/svg+xml"],
      ]) {
        const res = await agent
          .patch("/users/me")
          .attach("avatar", Buffer.from("disallowed-content"), {
            filename,
            contentType,
          })
          .expect(415);

        expect(res.body).toEqual(
          expect.objectContaining({
            status: "UNSUPPORTED_MEDIA_TYPE",
            code: 415,
            errors: [
              expect.objectContaining({
                type: "INVALID_FILE_TYPE",
                field: "avatar",
              }),
            ],
          }),
        );
      }

      expect(uploadSpy).not.toHaveBeenCalled();
      uploadSpy.mockRestore();
    });

    it("rejects oversized files exceeding MAX_FILE_SIZE with 413 without uploading", async () => {
      const agent = request.agent(app);
      await agent
        .post("/login")
        .send({ username: users.main.username, password: users.main.password })
        .expect(200);

      const uploadSpy = jest.spyOn(cloudinary.uploader, "upload");
      const oversizedBuffer = Buffer.alloc(MAX_FILE_SIZE + 1, 0);

      const res = await agent
        .patch("/users/me")
        .attach("avatar", oversizedBuffer, {
          filename: "huge.png",
          contentType: "image/png",
        })
        .expect(413);

      expect(uploadSpy).not.toHaveBeenCalled();
      expect(res.body).toEqual(
        expect.objectContaining({
          status: "PAYLOAD_TOO_LARGE",
          code: 413,
          errors: [
            expect.objectContaining({
              type: "FILE_TOO_LARGE",
              field: "avatar",
            }),
          ],
        }),
      );

      uploadSpy.mockRestore();
    });
  });
});
