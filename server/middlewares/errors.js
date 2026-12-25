const { HttpError } = require("../lib/errors");

const throwNotFoundError = (req, res, next) => {
  return next(new HttpError(404));
};

const maskInternalErrors = (err, req, res, next) => {
  console.log(err);

  if (err instanceof HttpError) {
    return next(err);
  }
  if (err.name?.match(/^PrismaClient.*$/)) {
    // DB error
    return next(new HttpError(502));
  }
  if (typeof err.code === "number") {
    return next(new HttpError(err.code, err.message));
  }
  // Any other unknown error
  return next(new HttpError(500));
};

const respondWithError = (err, req, res, next) => {
  res.status(err.body.code).json({ ...err.body });
};

module.exports = {
  throwNotFoundError,
  maskInternalErrors,
  respondWithError,
};
