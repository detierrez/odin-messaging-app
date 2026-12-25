require("dotenv/config");
const { v2: cloudinary } = require("cloudinary");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function extractPublicId(url) {
  if (!url || typeof url !== "string") return null;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.hostname !== "res.cloudinary.com") {
    return null;
  }

  const uploadMatch = parsed.pathname.match(
    /\/upload\/(?:v\d+\/)?(.+?)(?:\.[^./]+)?$/,
  );
  if (uploadMatch) {
    return uploadMatch[1];
  }

  const fallbackMatch = parsed.pathname.match(
    /^\/[^/]+\/(.+?)(?:\.[^./]+)?$/,
  );
  return fallbackMatch ? fallbackMatch[1] : null;
}

async function deleteCloudinaryFile(url) {
  const publicId = extractPublicId(url);
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.log(err);
  }
}

const uploadToCloudinary = (fieldName) => async (req, res, next) => {
  const { file } = req;
  if (file) {
    const b64 = Buffer.from(file.buffer).toString("base64");
    const dataURI = `data:${file.mimetype};base64,${b64}`;
    const result = await cloudinary.uploader.upload(dataURI, {
      folder: `odinbox/user-${req.user.id}/${fieldName}`,
    });
    req[`${fieldName}Url`] = result.secure_url;
  }

  next();
};

module.exports = {
  uploadToCloudinary,
  deleteCloudinaryFile,
  extractPublicId,
};
