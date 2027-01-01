const express = require("express");
const crypto = require("node:crypto");
const { createServerOs } = require("./os/serverOs");
const { renderDashboard } = require("./os/dashboard");
const { renderPersistDashboard } = require("./persist/dashboard");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { register, login, getUser } = require("./services/authService");
const { requireAuth } = require("./middleware/requireAuth");
const databaseService = require("./services/databaseService");
const { persistentStorageAvailable } = require("./services/engineRuntime");
const { getStorage, remoteConfigured } = require("./services/storageService");

const app = express();
const serverOs = createServerOs();
// Trust the single Vercel reverse-proxy hop for client IP handling.
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString("base64");
  next();
});
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", (_req, res) => `'nonce-${res.locals.cspNonce}'`]
    }
  }
}));
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : false }));
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false });



async function callHostAgent(method, route, payload) {
  const base = process.env.CAT_HOST_AGENT_URL || "";
  const secret = process.env.CAT_HOST_AGENT_SECRET || "";
  if (!base || secret.length < 32) throw Object.assign(new Error("Persistent host agent is not configured"), { status: 503 });
  const target = new URL(route, base);
  const loopbackHttp = target.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname);
  if (target.protocol !== "https:" && !(process.env.NODE_ENV === "production" && loopbackHttp)) throw Object.assign(new Error("Host agent URL must use HTTPS unless it is the private local loopback address"), { status: 503 });
  const body = payload === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(payload));
  const timestamp = String(Date.now());
  const nonce = crypto.randomUUID();
  const canonical = [method, target.pathname + target.search, timestamp, nonce].join("\n") + "\n";
  const signature = crypto.createHmac("sha256", secret).update(canonical).update(body).digest("hex");
  const response = await fetch(target, {
    method,
    headers: { "x-cat-timestamp": timestamp, "x-cat-nonce": nonce, "x-cat-signature": signature, ...(payload === undefined ? {} : { "content-type": "application/json" }) },
    body: payload === undefined ? undefined : body,
    signal: AbortSignal.timeout(6000),
    cache: "no-store"
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw Object.assign(new Error(data.error || "Host agent request failed"), { status: response.status });
  return data;
}
function hasAdminAccess(req) {
  const expected = process.env.CAT_OS_ADMIN_TOKEN || "";
  const supplied = req.get("x-cat-admin-token") || "";
  if (expected.length < 32 || supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}
app.get("/dashboard", (_req, res) => {
  res.type("html").set("cache-control", "no-store").send(renderDashboard(res.locals.cspNonce));
});
app.get("/persist", (_req, res) => {
  res.type("html").set("cache-control", "no-store").send(renderPersistDashboard(res.locals.cspNonce));
});
app.get("/api/os/status", async (req, res, next) => {
  if (!hasAdminAccess(req)) return res.status(401).json({ error: "Administrator access required" });
  try {
    const configured = Boolean(process.env.CAT_HOST_AGENT_URL && (process.env.CAT_HOST_AGENT_SECRET || "").length >= 32);
    const snapshot = configured
      ? { ...(await callHostAgent("GET", "/internal/status")), hostAgent: "connected", controlEnabled: true }
      : { ...(await serverOs.snapshot()), hostAgent: "not_configured", controlEnabled: false };
    res.set("cache-control", "no-store").json(snapshot);
  } catch (error) { next(error); }
});
app.post("/api/os/services/action", async (req, res, next) => {
  if (!hasAdminAccess(req)) return res.status(401).json({ error: "Administrator access required" });
  const { service, action } = req.body || {};
  if (!["database", "storage"].includes(service) || !["start", "stop", "restart"].includes(action)) {
    return res.status(400).json({ error: "Choose a supported service and action" });
  }
  try {
    const result = await callHostAgent("POST", "/internal/services/action", { service, action });
    res.set("cache-control", "no-store").json(result);
  } catch (error) { next(error); }
});

app.get("/api/persist/status", async (req, res, next) => {
  if (!hasAdminAccess(req)) return res.status(401).json({ error: "Administrator access required" });
  try {
    const configured = Boolean(process.env.CAT_HOST_AGENT_URL && (process.env.CAT_HOST_AGENT_SECRET || "").length >= 32);
    if (!configured) return res.status(503).json({ error: "Persistent host agent is not configured; CAT CPN PERSIST requires a persistent host" });
    const result = await callHostAgent("GET", "/internal/persist/status");
    res.set("cache-control", "no-store").json(result);
  } catch (error) { next(error); }
});

app.get("/api/persist/diagnostics", async (req, res, next) => {
  if (!hasAdminAccess(req)) return res.status(401).json({ error: "Administrator access required" });
  const base = process.env.CAT_HOST_AGENT_URL || "";
  const secret = process.env.CAT_HOST_AGENT_SECRET || "";
  const configured = Boolean(base && secret.length >= 32);
  let secureTransport = false;
  try {
    const target = new URL(base);
    secureTransport = target.protocol === "https:";
    const loopbackHttp = target.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname);
    if (process.env.NODE_ENV === "production" && !secureTransport && !loopbackHttp) {
      return res.status(503).json({ error: "Host agent transport is not secure. Configure an HTTPS host-agent URL." });
    }
  } catch {
    if (base) return res.status(503).json({ error: "Host agent URL is invalid." });
  }
  if (!configured) return res.status(503).json({ error: "Host agent is not configured. Set the host URL and matching secret on the persistent host connection." });
  const startedAt = Date.now();
  try {
    const status = await callHostAgent("GET", "/internal/status");
    const roundTripMs = Date.now() - startedAt;
    res.set("cache-control", "no-store").json({
      connection: { configured: true, secureTransport, hostAgentReady: true, roundTripMs },
      runtime: status.runtime || null,
      services: status.services || [],
      persistence: status.persistence || null,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/health", (_req, res) => {
  const persistent = persistentStorageAvailable();
  res.json({
    ok: true,
    service: "CAT CPN CLOUD",
    server: "running",
    database: persistent ? "CAT CPN engine (persistent server required)" : "persistent database server required",
    storageMode: persistent ? "local persistent disk expected" : "serverless ephemeral disk blocked",
    authentication: process.env.JWT_SECRET ? "configured" : "needs_configuration",
    objectStorage: remoteConfigured() ? "CAT CPN Storage Server connected" : "storage server connection required",
    timestamp: new Date().toISOString()
  });
});
app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  try { res.status(201).json(await register(req.body || {})); }
  catch (error) { next(error); }
});
app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try { res.json(await login(req.body || {})); }
  catch (error) { next(error); }
});
app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getUser(req.user.sub);
    if (!user) return res.status(401).json({ error: "Account no longer exists" });
    res.json({ user });
  } catch (error) { next(error); }
});
app.post("/api/databases", requireAuth, async (req, res, next) => {
  try {
    const database = await databaseService.createDatabase({ ownerId: req.user.sub, name: req.body?.name, description: req.body?.description });
    res.status(201).json({ database });
  } catch (error) { next(error); }
});
app.get("/api/databases", requireAuth, async (req, res, next) => {
  try { res.json({ databases: await databaseService.listDatabases(req.user.sub) }); }
  catch (error) { next(error); }
});
app.post("/api/databases/:databaseId/collections/:collection/records", requireAuth, async (req, res, next) => {
  try {
    const record = await databaseService.addRecord({ ownerId: req.user.sub, databaseId: req.params.databaseId, collection: req.params.collection, record: req.body?.record, createdBy: req.user.sub });
    res.status(201).json({ record });
  } catch (error) { next(error); }
});
app.get("/api/databases/:databaseId/collections/:collection/records", requireAuth, async (req, res, next) => {
  try {
    const records = await databaseService.listRecords({ ownerId: req.user.sub, databaseId: req.params.databaseId, collection: req.params.collection, limit: req.query.limit });
    res.json({ records });
  } catch (error) { next(error); }
});

const storageUpload = express.raw({
  type: ["application/octet-stream", "application/pdf", "image/*", "audio/*", "video/*", "text/plain"],
  limit: "10mb"
});
function storageFilename(req) {
  const value = req.get("x-cat-filename") || "";
  let filename;
  try { filename = decodeURIComponent(value); }
  catch { throw Object.assign(new Error("Filename header is invalid"), { status: 400 }); }
  if (!filename || filename.length > 180 || filename.includes("/") || filename.includes("\\\\") || /[\\u0000-\\u001f\\u007f]/.test(filename) || filename === "." || filename === "..") {
    throw Object.assign(new Error("A safe filename is required in the X-CAT-Filename header"), { status: 400 });
  }
  return filename;
}
app.post("/api/storage/files", requireAuth, storageUpload, async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) throw Object.assign(new Error("Send the file as a raw binary request body"), { status: 400 });
    const storage = await getStorage();
    const file = await storage.upload({
      ownerId: req.user.sub,
      filename: storageFilename(req),
      folder: typeof req.query.folder === "string" ? req.query.folder : "root",
      content: req.body,
      contentType: req.get("content-type") || "application/octet-stream"
    });
    res.status(201).json({ file });
  } catch (error) { next(error); }
});
app.get("/api/storage/files", requireAuth, async (req, res, next) => {
  try {
    const storage = await getStorage();
    const folder = typeof req.query.folder === "string" ? req.query.folder : undefined;
    res.json({ files: await storage.list({ ownerId: req.user.sub, folder }) });
  } catch (error) { next(error); }
});
app.get("/api/storage/usage", requireAuth, async (req, res, next) => {
  try {
    const storage = await getStorage();
    res.json({ usage: await storage.usage({ ownerId: req.user.sub }) });
  } catch (error) { next(error); }
});
app.get("/api/storage/files/:fileId/download", requireAuth, async (req, res, next) => {
  try {
    const storage = await getStorage();
    const { file, content } = await storage.read({ ownerId: req.user.sub, fileId: req.params.fileId });
    const safeName = file.filename.replace(/["\\\\\\r\\n]/g, "_");
    res.set({
      "content-type": file.contentType,
      "content-length": String(content.length),
      "content-disposition": `attachment; filename="${safeName}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    });
    res.send(content);
  } catch (error) { next(error); }
});
app.delete("/api/storage/files/:fileId", requireAuth, async (req, res, next) => {
  try {
    const storage = await getStorage();
    const deleted = await storage.delete({ ownerId: req.user.sub, fileId: req.params.fileId });
    if (!deleted) return res.status(404).json({ error: "File not found" });
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get("/api/info", (_req, res) => res.json({
  name: "CAT CPN CLOUD",
  version: "0.3.0",
  services: ["server-api", "account-authentication", "cat-cpn-database-engine", "cat-cpn-storage-api", "cat-cpn-server-dashboard", "cat-cpn-persist"]
}));
app.get("/", (_req, res) => res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CAT CPN CLOUD</title><style>
:root{color-scheme:dark;font-family:system-ui;background:#07110d;color:#e9f5ee}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
main{width:min(680px,100%);background:#102019;border:1px solid #244b37;border-radius:22px;padding:28px;box-sizing:border-box}
h1{margin:0;color:#9de4b5}p{color:#b8cbbf;line-height:1.6}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:24px}
article{background:#0a1711;border:1px solid #244b37;border-radius:14px;padding:16px}
small{color:#9bb5a4}strong{display:block;margin-top:8px}a{color:#9de4b5}
</style></head><body><main><small>CAT CPN TECHNOLOGY</small><h1>CAT CPN CLOUD</h1>
<p>Your cloud infrastructure foundation. CAT CPN's own database engine is being connected to persistent server storage.</p>
<div class="cards"><article><small>SERVER</small><strong id="server">Checking…</strong></article>
<article><small>DATABASE ENGINE</small><strong id="database">Checking…</strong></article>
<article><small>CLOUD STORAGE</small><strong id="storage">Checking…</strong></article></div>
<p><a href="/api/health">View service health</a> · <a href="/api/info">API information</a></p>
</main><script nonce="${res.locals.cspNonce}">
fetch('/api/health').then(r=>r.json()).then(d=>{
document.getElementById('server').textContent=d.server;
document.getElementById('database').textContent=d.database;
document.getElementById('storage').textContent=d.objectStorage;
}).catch(()=>{document.getElementById('server').textContent='Unavailable'});
</script></body></html>`));
app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use((err, _req, res, _next) => {
  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) console.error("Request error:", err.message);
  if (err.code === 11000) return res.status(409).json({ error: "An account or database with those details already exists" });
  res.status(status).json({ error: status >= 500 ? "Internal server error" : err.message });
});
module.exports = app;
