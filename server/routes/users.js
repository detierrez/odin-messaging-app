const { Router } = require("express");
const m = require("../middlewares");
const c = require("../controllers");

const { validators: v } = m;

const users = Router();

users.get("/me", c.users.getMe);
users.patch(
  "/me",
  m.parseFile("avatar"),
  v.patchMe,
  m.uploadToCloudinary("avatar"),
  c.users.patchMe,
);
users.patch(
  "/me/password",
  m.rateLimit.auth,
  v.patchPassword,
  c.users.patchPassword,
);
users.get("/:userId", v.paramId("userId"), c.users.getUser);

module.exports = users;

