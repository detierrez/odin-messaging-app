const request = require("supertest");
const { store } = require("../middlewares/session");
const app = require("../app");
const { seedUsers, cleanupUsers } = require("./utils");

describe("Testing auth routes", () => {
  const users = {
    existing: {
      username: "authexisting",
      password: "a_correct_password123",
    },
    new: {
      username: "authnew",
      password: "a_correct_password123",
    },
  };

  beforeAll(async () => {
    await seedUsers({ existing: users.existing });
  });

  afterAll(async () => {
    await cleanupUsers(users);
    await store.shutdown();
  });

  describe("GET /status", () => {
    it("succeeds if authenticated", async () => {
      const agent = request.agent(app);

      await agent
        .post("/login")
        .send({ ...users.existing })
        .expect(200);
      await agent.get("/status").expect(200);
    });

    it("fails if not authenticated", async () => {
      await request(app).get("/status").expect(401);
    });
  });

  describe("POST /signup", () => {
    it("returns 422 if username and password are missing", async () => {
      const res = await request(app).post("/signup").send({}).expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "username",
            }),
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "password",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if username does not start with a letter", async () => {
      const res = await request(app)
        .post("/signup")
        .send({ username: "123user", password: "password123" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "username",
            message: "username must start with a letter",
          }),
        ]),
      );
    });

    it("returns 422 if username contains non-alphanumeric characters", async () => {
      const res = await request(app)
        .post("/signup")
        .send({ username: "invalid_user!", password: "password123" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "username",
            message: "username must only contain letters and numbers",
          }),
        ]),
      );
    });

    it("returns 422 if password is shorter than 8 characters", async () => {
      const res = await request(app)
        .post("/signup")
        .send({ username: "validuser", password: "short" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "password",
            message: "password must be between 8 and 64 characters long",
          }),
        ]),
      );
    });

    it("returns 422 if password is longer than 64 characters", async () => {
      const res = await request(app)
        .post("/signup")
        .send({
          username: "validuser",
          password:
            "averylongpasswordthatwilldefinitelynotpassanychecksintheapplication",
        })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "password",
            message: "password must be between 8 and 64 characters long",
          }),
        ]),
      );
    });

    it("fails if username already exists", async () => {
      await request(app)
        .post("/signup")
        .send({ ...users.existing })
        .expect(409);
    });

    it("succeeds with valid credentials", async () => {
      const agent = request.agent(app);

      await agent
        .post("/login")
        .send({ ...users.new })
        .expect(401);
      await agent
        .post("/signup")
        .send({ ...users.new })
        .expect(201);
      await agent
        .post("/login")
        .send({ ...users.new })
        .expect(200);
    });
  });

  describe("POST /login", () => {
    it("returns 422 if username and password are missing", async () => {
      const res = await request(app).post("/login").send({}).expect(422);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNPROCESSABLE_ENTITY",
          code: 422,
          errors: expect.arrayContaining([
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "username",
            }),
            expect.objectContaining({
              type: "VALIDATION_ERROR",
              field: "password",
            }),
          ]),
        }),
      );
    });

    it("returns 422 if username has invalid format", async () => {
      const res = await request(app)
        .post("/login")
        .send({ username: "123user", password: "password123" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "username",
            message: "username must start with a letter",
          }),
        ]),
      );
    });

    it("returns 422 if password is shorter than 8 characters", async () => {
      const res = await request(app)
        .post("/login")
        .send({ username: "validuser", password: "short" })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "password",
            message: "password must be between 8 and 64 characters long",
          }),
        ]),
      );
    });

    it("returns 422 if password is longer than 64 characters", async () => {
      const res = await request(app)
        .post("/login")
        .send({
          username: "validuser",
          password:
            "averylongpasswordthatwilldefinitelynotpassanychecksintheapplication",
        })
        .expect(422);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "password",
            message: "password must be between 8 and 64 characters long",
          }),
        ]),
      );
    });

    it("returns 401 if user does not exist", async () => {
      const res = await request(app)
        .post("/login")
        .send({ username: "nonexistentuser", password: "password123" })
        .expect(401);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNAUTHORIZED",
          code: 401,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "Incorrect username or password",
              type: "FAILED_AUTHENTICATION",
            }),
          ]),
        }),
      );
    });

    it("returns 401 if password is incorrect", async () => {
      const res = await request(app)
        .post("/login")
        .send({ username: users.existing.username, password: "wrongpassword" })
        .expect(401);

      expect(res.body).toEqual(
        expect.objectContaining({
          status: "UNAUTHORIZED",
          code: 401,
          errors: expect.arrayContaining([
            expect.objectContaining({
              message: "Incorrect username or password",
              type: "FAILED_AUTHENTICATION",
            }),
          ]),
        }),
      );
    });

    it("returns 200 and sets session cookie if credentials are valid", async () => {
      const res = await request(app)
        .post("/login")
        .send({ ...users.existing })
        .expect(200);

      expect(res.headers["set-cookie"]).toBeDefined();
    });
  });

  describe("POST /logout", () => {
    it("returns 200 and logs out the user", async () => {
      const agent = request.agent(app);

      await agent
        .post("/login")
        .send({ ...users.existing })
        .expect(200);
      await agent.get("/status").expect(200);
      await agent.post("/logout").expect(200);
      await agent.get("/status").expect(401);
    });

    it("succeeds even if not logged in", async () => {
      await request(app).post("/logout").expect(200);
    });
  });
});
