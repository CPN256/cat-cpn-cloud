const http = require("node:http");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const { CatDatabaseEngine } = require("./engine/storageEngine");
const { createRuntimeMonitor } = require("./ops/runtimeMonitor");

// CAT CPN Server Core: native HTTP, bounded concurrency and graceful shutdown.
const engine = new CatDatabaseEngine();
const secret = process.env.CAT_ENGINE_SHARED_SECRET || "";
const SYSTEM_DATABASE_ID = "cat-cpn-system";
const SYSTEM_OWNER_ID = "cat-cpn-internal";
const MAX_BODY_BYTES = 300 * 1024;
const MAX_ACTIVE_REQUESTS = Number(process.env.CAT_MAX_ACTIVE_REQUESTS) || 100;
const startedAt = Date.now();
const metrics = { requests: 0, succeeded: 0, failed: 0, rejected: 0 };
const runtimeMonitor = createRuntimeMonitor();
let activeRequests = 0;
let ready = false;
let draining = false;

function send(res, status, payload) {
  if (res.headersSent || res.destroyed) return;
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": body.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer"
  });
  res.end(body);
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function authenticate(req, rawBody) {
  if (secret.length < 32) {
    const error = new Error("Engine service authentication is not configured");
    error.status = 503;
    throw error;
  }
  const timestamp = req.headers["x-cat-timestamp"] || "";
  const supplied = req.headers["x-cat-signature"] || "";
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 60_000) {
    const error = new Error("Request timestamp is invalid or expired");
    error.status = 401;
    throw error;
  }
  const expected = crypto.createHmac("sha256", secret)
    .update(String(timestamp)).update(".").update(rawBody).digest("hex");
  if (!safeEqual(supplied, expected)) {
    const error = new Error("Request signature is invalid");
    error.status = 401;
    throw error;
  }
}

async function execute(operation, args) {
  switch (operation) {
    case "createDatabase": return engine.createDatabase(args);
    case "verifyOwner": return engine.verifyOwner(args.databaseId, args.ownerId);
    case "insert": return engine.insert(args);
    case "find": return engine.find(args);
    case "update": return engine.update(args);
    case "delete": return engine.delete(args);
    case "createIndex": return engine.createIndex(args);
    default: {
      const error = new Error("Unsupported engine operation");
      error.status = 400;
      throw error;
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://cat-cpn.internal");
  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, {
      ok: true, service: "CAT CPN Database Server", engine: "CAT-CPN-DB/0.1",
      status: draining ? "draining" : ready ? "running" : "starting",
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      activeRequests, capacity: MAX_ACTIVE_REQUESTS
    });
  }
  if (req.method === "GET" && url.pathname === "/ready") {
    return send(res, ready && !draining ? 200 : 503, { ready: ready && !draining });
  }
  if (req.method === "GET" && url.pathname === "/internal/metrics") {
    try {
      authenticate(req, Buffer.alloc(0));
      const runtime = await runtimeMonitor.snapshot();
      return send(res, 200, { metrics: { ...metrics, activeRequests, uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000) }, runtime });
    } catch (error) {
      return send(res, Number.isInteger(error.status) ? error.status : 500, { error: Number.isInteger(error.status) ? error.message : "Internal server error" });
    }
  }
  if (req.method !== "POST" || url.pathname !== "/internal/execute") {
    return send(res, 404, { error: "Route not found" });
  }
  if (!ready || draining) {
    metrics.rejected++;
    return send(res, 503, { error: "CAT CPN Database Server is not accepting requests" });
  }
  if (activeRequests >= MAX_ACTIVE_REQUESTS) {
    metrics.rejected++;
    return send(res, 503, { error: "Server is busy; retry shortly" });
  }
  activeRequests++;
  metrics.requests++;
  try {
    const rawBody = await readBody(req);
    authenticate(req, rawBody);
    let input;
    try { input = JSON.parse(rawBody.toString("utf8")); }
    catch { const error = new Error("Request body must be valid JSON"); error.status = 400; throw error; }
    const { operation, args } = input || {};
    if (typeof operation !== "string" || !args || typeof args !== "object" || Array.isArray(args)) {
      const error = new Error("Invalid operation arguments"); error.status = 400; throw error;
    }
    const result = await execute(operation, args);
    metrics.succeeded++;
    return send(res, 200, { result });
  } catch (error) {
    metrics.failed++;
    return send(res, Number.isInteger(error.status) ? error.status : 500, {
      error: Number.isInteger(error.status) ? error.message : "Internal server error"
    });
  } finally {
    activeRequests--;
  }
});

server.requestTimeout = 20_000;
server.headersTimeout = 25_000;
server.keepAliveTimeout = 5_000;
server.maxRequestsPerSocket = 1000;

async function start() {
  if (secret.length < 32) throw new Error("Set CAT_ENGINE_SHARED_SECRET to a private random value of at least 32 characters");
  await engine.init();
  try {
    await engine.createDatabase({ id: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, name: "CAT CPN System" });
  } catch (error) {
    if (error.status !== 409) throw error;
    await engine.verifyOwner(SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID);
  }
  const port = Number(process.env.CAT_DATABASE_PORT) || 3100;
  const host = process.env.HOST || "0.0.0.0";
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.removeListener("error", reject);
      ready = true;
      console.log(`CAT CPN Database Server listening on ${host}:${port}`);
      resolve();
    });
  });
  return server;
}

async function shutdown(signal = "shutdown") {
  if (draining) return;
  draining = true;
  ready = false;
  console.log(`CAT CPN Database Server draining after ${signal}`);
  const closed = new Promise(resolve => {
    if (!server.listening) return resolve();
    server.close(resolve);
    server.closeIdleConnections?.();
  });
  const deadline = new Promise(resolve => setTimeout(resolve, 15_000));
  await Promise.race([closed, deadline]);
  if (activeRequests > 0) server.closeAllConnections?.();
}

if (require.main === module) {
  start().then(() => {
    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.once(signal, () => shutdown(signal).finally(() => process.exit(0)));
    }
  }).catch(error => {
    console.error("CAT CPN Database Server failed to start:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { server, start, shutdown, metrics };
