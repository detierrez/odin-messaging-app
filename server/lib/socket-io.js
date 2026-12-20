const { createServer } = require("node:http");
const { Server } = require("socket.io");
const prisma = require("./prisma");
const m = require("../middlewares");

function onlyForHandshake(middleware) {
  return (req, res, next) => {
    const isHandshake = req._query.sid === undefined;
    if (isHandshake) {
      // // Node.js 22 removed the internal _header property and _implicitHeader()
      // // method that express-session relies on. Shim them back for compatibility.
      // if (typeof res._implicitHeader !== "function") {
      //   res._implicitHeader = function () {
      //     if (!this.headersSent) this.writeHead(this.statusCode);
      //   };
      // }
      // if (!("_header" in res)) {
      //   Object.defineProperty(res, "_header", {
      //     get() {
      //       return this.headersSent ? true : null;
      //     },
      //     configurable: true,
      //   });
      // }
      middleware(req, res, next);
    } else {
      next();
    }
  };
}

let io = null;

const initializeIo = (app, options) => {
  const server = createServer(app);
  io = new Server(server, options);

  io.engine.use(onlyForHandshake(m.session));
  io.engine.use(onlyForHandshake(m.passport.session));
  io.engine.use(
    onlyForHandshake((req, res, next) => {
      if (req.isAuthenticated()) {
        next();
      } else {
        res.writeHead(401);
        res.end();
      }
    }),
  );

  io.on("connection", async (socket) => {
    const userId = socket.request.user.id;
    const memberships = await prisma.membership.findMany({
      where: { userId, endedAt: null },
      select: { groupId: true },
    });

    socket.join(`user-${userId}`);
    memberships.forEach(({ groupId }) => socket.join(`group-${groupId}`));

    console.log(
      `user ${userId} joined rooms: ${Array.from(socket.rooms.values()).join(", ")}`,
    );
    socket.on("disconnect", () => {
      console.log(`user ${userId} disconnected`);
    });
  });

  return server;
};

function notifyUser(userIds, action, payload) {
  const rooms = getUserRoomIds(userIds);
  if (rooms.length === 0) return;
  console.log(`Notifying ${action} to '${rooms}'`);
  io.to(rooms).emit(action, payload);
}

function notifyRooms({ userIds = [], groupIds = [] }, action, payload) {
  const rooms = [...getUserRoomIds(userIds), ...getGroupRoomIds(groupIds)];
  if (rooms.length === 0) return;
  console.log(`Notifying ${action} to '${rooms}'`);
  io.to(rooms).emit(action, payload);
}

function addToGroupRoom(userIds, groupId) {
  io.in(getUserRoomIds(userIds)).socketsJoin(`group-${groupId}`);
}

function removeFromGroupRoom(userId, groupId) {
  io.in(`user-${userId}`).socketsLeave(`group-${groupId}`);
}

function closeGroupRoom(groupId) {
  io.in(`group-${groupId}`).socketsLeave(`group-${groupId}`);
}

function notifyGroup(groupId, action, payload) {
  io.to(`group-${groupId}`).emit(action, payload);
}

function getUserRoomIds(userIds) {
  userIds = Array.isArray(userIds) ? userIds : [userIds];
  return userIds.map((id) => `user-${id}`);
}

function getGroupRoomIds(groupIds) {
  groupIds = Array.isArray(groupIds) ? groupIds : [groupIds];
  return groupIds.map((id) => `group-${id}`);
}

module.exports = {
  initializeIo,
  notifyUser,
  notifyRooms,
  addToGroupRoom,
  removeFromGroupRoom,
  closeGroupRoom,
  notifyGroup,
};
