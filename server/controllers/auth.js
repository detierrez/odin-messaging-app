const bcrypt = require("bcryptjs");
const prisma = require("../lib/prisma");

module.exports.getStatus = async (req, res, next) => {
  if (req.isAuthenticated()) {
    res.json();
  } else {
    return next({ code: 401, message: "Unauthenticated" });
  }
};

module.exports.postSignup = async (req, res, next) => {
  const { username, password } = req.body;

  const existingUser = await prisma.user.findUnique({ where: { username } });
  if (existingUser) {
    return next({ code: 409, message: "Username already exists" });
  }

  const hash = await bcrypt.hash(password, 12);
  await prisma.user.create({
    data: { username, password: { create: { hash } } },
  });

  return res.status(201).json();
};

module.exports.postLogin = (req, res) => {
  res.status(200).json({ user: req.user });
};

module.exports.postLogout = (req, res, next) => {
  req.logout(function (err) {
    if (err) {
      return next(err);
    }
    res.json();
  });
};
