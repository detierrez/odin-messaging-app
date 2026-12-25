const multer = require("multer");
const { HttpError } = require("../lib/errors");
const rateLimit = require("./rate-limit");

const MAX_FILE_SIZE =
  Number(process.env.MAX_UPLOAD_SIZE_BYTES) || 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      new HttpError(
        415,
        `Unsupported file type '${file.mimetype}'. Allowed types: JPEG, PNG, WebP, GIF, AVIF`,
        {
          type: "INVALID_FILE_TYPE",
          field: file.fieldname,
        },
      ),
    );
  }

  cb(null, true);
};

const parseFile = (fieldName) => [
  rateLimit.upload,
  (req, res, next) => {
    const upload = multer({
      storage,
      limits: { fileSize: MAX_FILE_SIZE, files: 1 },
      fileFilter,
    }).single(fieldName);

    upload(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(
            new HttpError(
              413,
              `File exceeds the maximum allowed size of ${Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB`,
              {
                type: "FILE_TOO_LARGE",
                field: err.field || fieldName,
              },
            ),
          );
        }

        return next(
          new HttpError(400, err.message, {
            type: "INVALID_UPLOAD",
            field: err.field || fieldName,
          }),
        );
      }

      return next(err);
    });
  },
];

module.exports = {
  parseFile,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES,
};
