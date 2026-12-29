const { Router } = require("express");
const m = require("../middlewares");
const c = require("../controllers");

const auth = Router();

auth.get("/status", m.passport.protect, c.auth.getStatus);

auth.post("/signup", m.rateLimit.auth, m.validators.signup, c.auth.postSignup);

auth.post(
  "/login",
  m.rateLimit.auth,
  m.validators.login,
  m.passport.authenticate,
  c.auth.postLogin,
);

auth.post("/logout", c.auth.postLogout);

module.exports = auth;
