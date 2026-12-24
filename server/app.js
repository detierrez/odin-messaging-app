const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const index = require("./routes");

const app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(express.json());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use("/", index);

module.exports = app;
