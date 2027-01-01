require("dotenv").config();
const http = require("node:http");
const path = require("node:path");

// Keep all durable CAT CPN data under one configurable directory. On Android,
// the default is ./cat-data inside the project, not a Linux-only /var/lib path.
const DATA_DIR = path.resolve(process.env.CAT_CLOUD_DATA_DIR || path.join(process.cwd(), "cat-data"));
process.env.CAT_CLOUD_DATA_DIR = DATA_DIR;
process.env.CAT_DATABASE_PATH = process.env.CAT_DATABASE_PATH || path.join(DATA_DIR, "database");
process.env.CAT_STORAGE_PATH = process.env.CAT_STORAGE_PATH || path.join(DATA_DIR, "storage");
process.env.CAT_PERSIST_STATE_PATH = process.env.CAT_PERSIST_STATE_PATH || path.join(DATA_DIR, "persist", "services.json");

const { start: startHostAgent, shutdown: stopHostAgent } = require("./hostAgent");

const PORT = Number(process.env.PORT) || 3000;
const STARTUP_TIMEOUT_MS = Number(process.env.CAT_CLOUD_STARTUP_TIMEOUT_MS) || 60_000;
let apiServer;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForService(name, url, deadline) {
  let lastError = "not ready";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500), cache: "no-store" });
      if (response.ok) return;
      lastError = "HTTP " + response.status;
    } catch (error) {
      lastError = error.name === "AbortError" ? "health check timed out" : "not reachable";
    }
    await sleep(750);
  }
  throw new Error(name + " did not become ready before timeout (" + lastError + ")");
}

async function start() {
  if ((process.env.CAT_HOST_AGENT_SECRET || "").length < 32 ||
      (process.env.CAT_ENGINE_SHARED_SECRET || "").length < 32 ||
      (process.env.CAT_STORAGE_SHARED_SECRET || "").length < 32 ||
      (process.env.JWT_SECRET || "").length < 32 ||
      (process.env.CAT_OS_ADMIN_TOKEN || "").length < 32) {
    throw new Error("Configure all five private secrets (each at least 32 characters) before starting CAT CPN CLOUD");
  }

  // Private service ports stay on loopback. Only the main API is exposed on
  // the phone's LAN interface; internet access needs a separately secured
  // HTTPS tunnel/reverse proxy and is not enabled automatically.
  process.env.HOST = "127.0.0.1";
  process.env.CAT_DATABASE_PORT = process.env.CAT_DATABASE_PORT || "3100";
  process.env.CAT_STORAGE_PORT = process.env.CAT_STORAGE_PORT || "3200";
  process.env.CAT_HOST_AGENT_BIND = "127.0.0.1";
  process.env.CAT_HOST_AGENT_PORT = process.env.CAT_HOST_AGENT_PORT || "3300";
  process.env.CAT_ENGINE_SERVER_URL = "http://127.0.0.1:" + process.env.CAT_DATABASE_PORT;
  process.env.CAT_STORAGE_SERVER_URL = "http://127.0.0.1:" + process.env.CAT_STORAGE_PORT;
  process.env.CAT_HOST_AGENT_URL = "http://127.0.0.1:" + process.env.CAT_HOST_AGENT_PORT;

  await startHostAgent();
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  await Promise.all([
    waitForService("CAT CPN Database", "http://127.0.0.1:" + process.env.CAT_DATABASE_PORT + "/ready", deadline),
    waitForService("CAT CPN Storage", "http://127.0.0.1:" + process.env.CAT_STORAGE_PORT + "/ready", deadline)
  ]);

  const app = require("./app");
  apiServer = http.createServer(app);
  await new Promise((resolve, reject) => {
    apiServer.once("error", reject);
    apiServer.listen(PORT, "0.0.0.0", () => {
      apiServer.removeListener("error", reject);
      console.log("CAT CPN CLOUD online on port " + PORT);
      console.log("Data directory: " + DATA_DIR);
      console.log("LAN dashboard: http://PHONE-LAN-IP:" + PORT + "/dashboard");
      resolve();
    });
  });
  return apiServer;
}

async function shutdown(signal) {
  console.log("CAT CPN CLOUD shutting down after " + signal);
  if (apiServer) await new Promise(resolve => apiServer.close(resolve));
  await stopHostAgent(signal || "shutdown");
}

if (require.main === module) {
  start().then(() => {
    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.once(signal, () => shutdown(signal).then(() => process.exit(0)).catch(error => {
        console.error("CAT CPN CLOUD shutdown error:", error.message);
        process.exit(1);
      }));
    }
  }).catch(async error => {
    console.error("CAT CPN CLOUD startup failed:", error.message);
    try { await stopHostAgent("startup-failure"); } catch {}
    process.exitCode = 1;
  });
}

module.exports = { start, shutdown, waitForService };
