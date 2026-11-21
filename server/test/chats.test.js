const request = require("supertest");
const {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
} = require("@jest/globals");
const app = require("../app");

beforeAll(() => {
  const users = { main, friend1, friend2, mutual, outsider1, outsider2 };
  const friendships = {
    [getFriendshipKey(users.main.id, users.friendMember.id)]: {
      messages: [{ author: users.main.id, content: "test message" }],
    },
  };
});

beforeEach(() => {});
afterAll(() => {});

describe("Testing chats routes", () => {
  it("returns 401 if not logged in", async () => {
    await request(app).post("/chats").expect(401);
    await request(app).get("/chats/1/messages").expect(401);
    await request(app).post("/chats/1/messages").expect(401);
  });

  describe("GET /chats", () => {});
  describe("GET /chats/:chatId/messages", () => {
    it("returns error for trying to get other's direct", async () => {});
    it("returns error for trying to get unaffiliated group", async () => {});
    it("succeeds getting direct chat", async () => {});
    it("succeeds getting participating group chat", async () => {});
  });

  describe("POST /chats/:chatId/messages", () => {
    describe("direct chats", () => {
      it("returns error for writing to ended friendship", async () => {});
      it("returns error for writing to foreign direct", async () => {});
      it("succeeds sending text only", async () => {});
      it("succeeds sending attachment only", async () => {});
      it("succeeds sending text and attachment", async () => {});
    });
    describe("group chats", () => {
      it("returns error for writing to exited group", async () => {});
      it("returns error for writing to foreign group", async () => {});
      it("succeeds sending text only", async () => {});
      it("succeeds sending attachment only", async () => {});
      it("succeeds sending text and attachment", async () => {});
    });
  });
});
