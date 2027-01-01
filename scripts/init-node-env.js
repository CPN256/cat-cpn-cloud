#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const target = path.resolve(process.cwd(), ".env");
const keys = [
  "JWT_SECRET",
  "CAT_OS_ADMIN_TOKEN",
  "CAT_HOST_AGENT_SECRET",
  "CAT_ENGINE_SHARED_SECRET",
  "CAT_STORAGE_SHARED_SECRET"
];

if (fs.existsSync(target)) {
  console.error("Refusing to overwrite an existing .env file.");
  console.error("Keep your current secrets safe. Back up the file before making changes.");
  process.exit(1);
}

const lines = [
  "# CAT CPN CLOUD private node configuration",
  "# Keep this file private. Never commit or share it.",
  "NODE_ENV=production",
  "PORT=3000",
  "CAT_CLOUD_PORT=3000",
  ...keys.map(key => key + "=" + crypto.randomBytes(48).toString("base64url")),
  ""
];

try {
  const fd = fs.openSync(target, "wx", 0o600);
  try {
    fs.writeFileSync(fd, lines.join("\n"), { encoding: "utf8" });
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.chmodSync(target, 0o600);
  console.log("Created private .env file with five independent secrets.");
  console.log("The secret values were not printed.");
  console.log("Next: docker compose -f compose.yml up -d --build");
} catch (error) {
  console.error("Could not create .env:", error.message);
  process.exit(1);
}
