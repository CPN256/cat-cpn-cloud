require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");
const PORT = Number(process.env.PORT) || 3000;

async function start() {
  if (process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
      console.log("MongoDB connected");
    } catch (error) {
      console.error("MongoDB connection failed:", error.message);
    }
  } else {
    console.warn("MONGODB_URI is not configured; API will run without database connectivity.");
  }
  app.listen(PORT, () => console.log(`CAT CPN CLOUD listening on port ${PORT}`));
}

if (require.main === module) start();
module.exports = app;
