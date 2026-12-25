const { Router } = require("express");
const m = require("../middlewares");
const c = require("../controllers");

const { validators: v } = m;

const chats = Router();

chats.get("/", c.chats.getChats);

chats.get(
  "/:chatId/messages",
  v.paramId("chatId"),
  v.getMessages,
  c.messages.getMessages,
);

chats.post(
  "/:chatId/messages",
  v.paramId("chatId"),
  m.parseFile("attachment"),
  v.postMessage,
  m.uploadToCloudinary("attachment"),
  c.messages.postMessage,
);

module.exports = chats;
