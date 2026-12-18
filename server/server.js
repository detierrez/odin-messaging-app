const { initializeIo } = require("./lib/socket-io");
const app = require("./app");

const server = initializeIo(app, {
  cors: { origin: process.env.CLIENT_URL, credentials: true },
});

server.start = (port = process.env.PORT) =>
  new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`Server running on http://localhost:${server.address().port}`);
      resolve();
    });
  });

module.exports = server;
