const { initializeIo } = require("./lib/socket-io");
const app = require("./app");

const server = initializeIo(app, {
  cors: { origin: process.env.CLIENT_URL, credentials: true },
});

server.start = () =>
  new Promise((resolve) => {
    server.listen(process.env.PORT, () => {
      console.log(`Server running on http://localhost:${process.env.PORT}`);
      resolve();
    });
  });

module.exports = server;
