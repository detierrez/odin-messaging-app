const request = require("supertest");
const { v2: cloudinary } = require("cloudinary");
const app = require("../app");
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
    });
  });
});
