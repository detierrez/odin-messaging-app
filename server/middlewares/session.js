const expressSession = require("express-session");
const { PrismaSessionStore } = require("@quixo3/prisma-session-store");
const prisma = require("../lib/prisma");

const store = new PrismaSessionStore(prisma, {
  checkPeriod: 10 * 60 * 1000, //ms: 10 minutes interval to check for expired sessions
  dbRecordIdIsSessionId: true,
});

const createSessionOptions = (env = process.env) => {
  const isProduction = env.NODE_ENV === "production";

  return {
    cookie: {
      maxAge: Number(env.SESSION_MAX_AGE) || 7 * 24 * 60 * 60 * 1000, //ms: 7 days
      httpOnly: true,
      secure: isProduction,
      sameSite: env.SESSION_SAME_SITE || (isProduction ? "none" : "lax"),
    },
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store,
  };
};

const session = expressSession(createSessionOptions());

module.exports.session = session;
module.exports.store = store;
module.exports.createSessionOptions = createSessionOptions;
