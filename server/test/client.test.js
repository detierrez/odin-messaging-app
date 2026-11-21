require("dotenv/config");

const request = require("supertest");
const ioc = require("socket.io-client");
const prisma = require("../lib/prisma");
const server = require("../server");
const { store } = require("../middlewares/session");

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, (data) => resolve(data));
  });
}

async function registerUser(users, username, password = "password123") {
  const agent = request.agent(server);
  await agent.post("/signup").send({ username, password });
  const loginResponse = await agent.post("/login").send({ username, password });
  const id = loginResponse.body.user.id;
  const socket = ioc(`http://localhost:${server.address().port}`, {
    extraHeaders: { Cookie: loginResponse.headers["set-cookie"] },
  });
  await new Promise((resolve) => socket.once("connect", resolve));
  users[username] = { username, password, id, agent, socket };
}

describe("Testing socket notifications", () => {
  let users = {};

  beforeAll(async () => {
    await server.start();
    await registerUser(users, "main");
    await registerUser(users, "other");
  });

  afterAll(async () => {
    for (const user of Object.values(users)) {
      user.socket.disconnect();
      await prisma.user.delete({ where: { username: user.username } });
    }
    await new Promise((resolve) => server.close(resolve));
    await store.shutdown();
  });

  it("succeeds", () => expect(true).toBe(true));

  describe("testing request notifications", () => {
    let request, listener;
    beforeAll(() => {
      request = {
        receiverId: users.other.id,
        senderId: users.main.id,
      };
      listener = jest.fn((data) => {
        expect(data).toEqual({ request });
      });
    });

    beforeEach(() => {
      listener.mockClear();
    });

    afterAll(() => {
      users.main.socket.removeAllListeners();
      users.other.socket.removeAllListeners();
    });

    it("succeeds receiving add request notifications", async () => {
      const [mainResponse, otherResponse] = await Promise.all([
        waitForEvent(users.main.socket, "add_request"),
        waitForEvent(users.other.socket, "add_request"),
        users.main.agent
          .post("/requests")
          .send({ username: users.other.username }),
      ]);

      expect(mainResponse).toEqual({ request });
      expect(otherResponse).toEqual({ request });
    });

    it("succeeds receiving remove request notifications upon request deletion", async () => {
      const [mainResponse, otherResponse] = await Promise.all([
        waitForEvent(users.main.socket, "remove_request"),
        waitForEvent(users.other.socket, "remove_request"),
        users.main.agent.delete(`/requests/${users.other.id}`),
      ]);

      expect(mainResponse).toEqual({ request });
      expect(otherResponse).toEqual({ request });
    });

    it("succeeds receiving remove request notifications upon request acceptance", async () => {
      await users.main.agent
        .post("/requests")
        .send({ username: users.other.username });
      const [mainResponse, otherResponse] = await Promise.all([
        waitForEvent(users.main.socket, "remove_request"),
        waitForEvent(users.other.socket, "remove_request"),
        users.other.agent.post(`/friends/${users.main.id}`),
      ]);

      expect(mainResponse).toEqual({ request });
      expect(otherResponse).toEqual({ request });
    });
  });
});
