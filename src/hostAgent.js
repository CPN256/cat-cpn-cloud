const http = require("node:http");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const { createServiceManager } = require("./ops/serviceManager");
const { createRuntimeMonitor } = require("./ops/runtimeMonitor");
const { PersistenceController } = require("./persist/persistenceController");

const secret = process.env.CAT_HOST_AGENT_SECRET || "";
const manager = createServiceManager();
const monitor = createRuntimeMonitor();
const persistence = new PersistenceController();
const nonces = new Map();
let ready = false;

function send(res, status, data) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": body.length, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(body);
}
function equal(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function authenticate(req, body) {
  const timestamp = req.headers["x-cat-timestamp"] || "";
  const nonce = req.headers["x-cat-nonce"] || "";
  const supplied = req.headers["x-cat-signature"] || "";
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 60_000) throw Object.assign(new Error("Expired request"), { status: 401 });
  if (!/^[a-f0-9-]{36}$/.test(nonce)) throw Object.assign(new Error("Invalid request nonce"), { status: 401 });
  const now = Date.now();
  for (const [key, created] of nonces) if (now - created > 120_000) nonces.delete(key);
  if (nonces.has(nonce)) throw Object.assign(new Error("Request already used"), { status: 401 });
  const canonical = [req.method, req.url, timestamp, nonce].join("\n") + "\n";
  const expected = crypto.createHmac("sha256", secret).update(canonical).update(body).digest("hex");
  if (!equal(supplied, expected)) throw Object.assign(new Error("Invalid request signature"), { status: 401 });
  if (nonces.size > 10000) nonces.clear();
  nonces.set(nonce, now);
}
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw Object.assign(new Error("Request too large"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://cat-cpn-agent.local");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, service: "CAT CPN Host Agent", ready });
  try {
    if (!ready) throw Object.assign(new Error("Host agent is starting"), { status: 503 });
    const body = await readBody(req);
    authenticate(req, body);
    if (req.method === "GET" && url.pathname === "/internal/status") {
      const runtime = await monitor.snapshot();
      return send(res, 200, { runtime, services: manager.status(), persistence: persistence.snapshot(manager.status()), generatedAt: new Date().toISOString() });
    }
    if (req.method === "GET" && url.pathname === "/internal/persist/status") {
      return send(res, 200, { persistence: persistence.snapshot(manager.status()), generatedAt: new Date().toISOString() });
    }
    if (req.method === "POST" && url.pathname === "/internal/services/action") {
      let input;
      try { input = JSON.parse(body.toString("utf8")); } catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
      const { service, action } = input || {};
      if (!["database", "storage"].includes(service) || !["start", "stop", "restart"].includes(action)) throw Object.assign(new Error("Unsupported service action"), { status: 400 });
      const desired = action === "stop" ? "stopped" : "running";
      await persistence.setDesired(service, desired);
      let result;
      if (action === "start") result = manager.start(service);
      if (action === "stop") result = await manager.stop(service);
      if (action === "restart") result = await manager.restart(service);
      return send(res, 200, { ok: true, service, action, desired, state: result });
    }
    return send(res, 404, { error: "Route not found" });
  } catch (error) {
    return send(res, Number.isInteger(error.status) ? error.status : 500, { error: Number.isInteger(error.status) ? error.message : "Host agent error" });
  }
});
server.requestTimeout = 10000;
server.headersTimeout = 12000;
server.keepAliveTimeout = 5000;

async function start() {
  if (secret.length < 32) throw new Error("Set CAT_HOST_AGENT_SECRET to a private random value of at least 32 characters");
  const port = Number(process.env.CAT_HOST_AGENT_PORT) || 3300;
  const host = process.env.CAT_HOST_AGENT_BIND || "127.0.0.1";
  await persistence.init();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => { server.removeListener("error", reject); ready = true; resolve(); });
  });
  if (process.env.CAT_AGENT_AUTOSTART !== "false") await persistence.restore(manager);
  console.log("CAT CPN Host Agent listening on " + host + ":" + port);
}
async function shutdown(signal) {
  ready = false;
  await manager.stopAll();
  await new Promise(resolve => server.close(resolve));
  console.log("CAT CPN Host Agent stopped after " + signal);
}
if (require.main === module) start().then(() => {
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => shutdown(signal).finally(() => process.exit(0)));
}).catch(error => { console.error("CAT CPN Host Agent failed:", error.message); process.exitCode = 1; });
module.exports = { server, start, shutdown };
