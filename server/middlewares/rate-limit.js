const expressRateLimit = require("express-rate-limit");
const { HttpError } = require("../lib/errors");

const rateLimit = expressRateLimit.rateLimit || expressRateLimit;

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const isRateLimitSkipped = () =>
  process.env.NODE_ENV === "development" ||
  (process.env.NODE_ENV === "test" &&
    process.env.ENABLE_RATE_LIMIT_IN_TEST !== "true");

const createLimiter = ({
  windowMs = FIFTEEN_MINUTES_MS,
  limit = 100,
  message = "Too many requests, please try again later.",
  skip,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req, res) =>
      isRateLimitSkipped() || (skip ? skip(req, res) : false),
    handler: (req, res, next, options) => {
      next(
        new HttpError(options.statusCode, message, {
          type: "RATE_LIMIT_EXCEEDED",
        }),
      );
    },
  });

const api = createLimiter({
  limit: 300,
  message: "Too many requests, please try again later.",
});

const auth = createLimiter({
  limit: 15,
  message: "Too many authentication attempts, please try again later.",
});

const requests = createLimiter({
  limit: 30,
  message: "Too many friend requests, please try again later.",
});

const upload = createLimiter({
  limit: 30,
  message: "Too many file uploads, please try again later.",
  skip: (req) => !req.is("multipart/form-data"),
});

module.exports = {
  createLimiter,
  api,
  auth,
  requests,
  upload,
};
