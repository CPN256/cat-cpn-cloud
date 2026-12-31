require("dotenv").config();
const mongoose = require("mongoose");
const app = require("../src/app");

let connectionPromise;
module.exports = async (req, res) => {
  if (process.env.MONGODB_URI && mongoose.connection.readyState !== 1) {
    if (!connectionPromise) {
      connectionPromise = mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
        .catch((error) => {
          connectionPromise = null;
          console.error("MongoDB connection failed:", error.message);
        });
    }
    await connectionPromise;
  }
  return app(req, res);
};
