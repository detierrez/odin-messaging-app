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
const onlineUsers = new Set();

const presenceTargetsSelect = {
  friendshipsA: {
    where: { endedAt: null },
    select: { friendAId: true },
  },
  friendshipsB: {
    where: { endedAt: null },
    select: { friendBId: true },
  },
  memberships: {
    where: { endedAt: null },
    select: { groupId: true },
  },
};

function extractPresenceTargets({ friendshipsA, friendshipsB, memberships }) {
  return {
    friendIds: [
      ...friendshipsA.map(({ friendAId }) => friendAId),
      ...friendshipsB.map(({ friendBId }) => friendBId),
    ],
    groupIds: memberships.map(({ groupId }) => groupId),
  };
}

const initializeIo = (app, options) => {
  const server = createServer(app);
  io = new Server(server, options);
  onlineUsers.clear();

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
    const userRoom = `user-${userId}`;

    const wasOffline = !onlineUsers.has(userId);
    onlineUsers.add(userId);
    socket.join(userRoom);

    socket.on("disconnect", async () => {
      console.log(`user ${userId} disconnected`);

      const remainingSockets = await io.in(userRoom).fetchSockets();
      if (remainingSockets.length > 0 || !onlineUsers.has(userId)) {
        return;
      }
      onlineUsers.delete(userId);

      const lastSeenAt = new Date();
      let userRecord;
      try {
        userRecord = await prisma.user.update({
          where: { id: userId },
          data: { lastSeenAt },
          select: presenceTargetsSelect,
        });
      } catch (error) {
        if (error.code === "P2025" || error.code === "P2028") return;
        console.error(error);
        return;
      }

      const activeSockets = await io.in(userRoom).fetchSockets();
      if (activeSockets.length > 0) {
        return;
      }

      const { friendIds, groupIds } = extractPresenceTargets(userRecord);
      notifyPresence(
        userId,
        { userIds: friendIds, groupIds },
        { userId, isOnline: false, lastSeenAt },
      );
    });

    let userRecord;
    try {
      userRecord = await prisma.user.findUnique({
        where: { id: userId },
        select: presenceTargetsSelect,
      });
    } catch (error) {
      console.error(error);
      return;
    }

    if (!userRecord || socket.disconnected) {
      return;
    }

    const { friendIds, groupIds } = extractPresenceTargets(userRecord);
    groupIds.forEach((groupId) => socket.join(`group-${groupId}`));

    console.log(
      `user ${userId} joined rooms: ${Array.from(socket.rooms.values()).join(", ")}`,
    );

    socket.emit("online_friends", {
      onlineFriendIds: getOnlineUserIds(friendIds),
    });

    if (wasOffline) {
      notifyPresence(
        userId,
        { userIds: friendIds, groupIds },
        { userId, isOnline: true },
      );
    }
  });

  return server;
};

function notifyPresence(actorUserId, { userIds = [], groupIds = [] }, payload) {
  const rooms = [...getUserRoomIds(userIds), ...getGroupRoomIds(groupIds)];
  if (rooms.length === 0) return;
  io.to(rooms).except(`user-${actorUserId}`).emit("presence_update", payload);
}

function isUserOnline(userId) {
  return (io?.sockets.adapter.rooms.get(`user-${userId}`)?.size ?? 0) > 0;
}

function getOnlineUserIds(userIds) {
  userIds = Array.isArray(userIds) ? userIds : [userIds];
  return userIds.filter((id) => isUserOnline(id));
}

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
