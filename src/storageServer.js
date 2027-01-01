const http = require("node:http");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const { CatStorageEngine, MAX_FILE_BYTES } = require("./storage/storageEngine");

const secret = process.env.CAT_STORAGE_SHARED_SECRET || "";
const storage = new CatStorageEngine();
const MAX_ACTIVE = Number(process.env.CAT_STORAGE_MAX_ACTIVE_REQUESTS) || 40;
let ready = false;
let draining = false;
let active = 0;
const metrics = { requests: 0, succeeded: 0, failed: 0, rejected: 0 };
const startedAt = Date.now();
const seenNonces = new Map();

function sendJson(res, status, value) {
  if (res.headersSent || res.destroyed) return;
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": body.length, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(body);
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function authenticate(req, body) {
  if (secret.length < 32) throw Object.assign(new Error("Storage service authentication is not configured"), { status: 503 });
  const timestamp = req.headers["x-cat-timestamp"] || "";
  const supplied = req.headers["x-cat-signature"] || "";
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 60_000) throw Object.assign(new Error("Request timestamp is invalid or expired"), { status: 401 });
  const message = req.method + "\n" + req.url + "\n" + timestamp + "\n";
  const nonce = req.headers["x-cat-nonce"] || "";
  const ownerId = req.headers["x-cat-owner"] || "";
  const filenameValue = req.headers["x-cat-filename"] || "";
  const contentType = req.headers["content-type"] || "";
  if (!/^[a-f0-9-]{36}$/.test(nonce)) throw Object.assign(new Error("Request nonce is invalid"), { status: 401 });
  const now = Date.now();
  for (const [key, time] of seenNonces) if (now - time > 120_000) seenNonces.delete(key);
  if (seenNonces.has(nonce)) throw Object.assign(new Error("Request has already been used"), { status: 401 });
  const canonical = [req.method, req.url, timestamp, nonce, ownerId, filenameValue, contentType].join(String.fromCharCode(10)) + String.fromCharCode(10);
  const expected = crypto.createHmac("sha256", secret).update(canonical).update(body).digest("hex");
  if (!safeEqual(supplied, expected)) throw Object.assign(new Error("Request signature is invalid"), { status: 401 });
  seenNonces.set(nonce, now);
  if (!safeEqual(supplied, expected)) throw Object.assign(new Error("Request signature is invalid"), { status: 401 });
}
async function readBody(req, maxBytes = MAX_FILE_BYTES) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("Request body exceeds the storage upload limit"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function owner(req) {
  const value = req.headers["x-cat-owner"];
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) throw Object.assign(new Error("Invalid storage owner"), { status: 400 });
  return value;
}
function filename(req) {
  const value = req.headers["x-cat-filename"];
  if (typeof value !== "string" || !value || value.length > 180 || /[\\/\0]/.test(value) || /[\u0000-\u001f\u007f]/.test(value) || value === "." || value === "..") throw Object.assign(new Error("Invalid filename"), { status: 400 });
  return value;
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://cat-cpn-storage.internal");
  if (req.method === "GET" && url.pathname === "/health") return sendJson(res, 200, { ok: true, service: "CAT CPN Storage Server", status: draining ? "draining" : ready ? "running" : "starting", uptimeSeconds: Math.floor((Date.now()-startedAt)/1000), activeRequests: active, capacity: MAX_ACTIVE });
  if (req.method === "GET" && url.pathname === "/ready") return sendJson(res, ready && !draining ? 200 : 503, { ready: ready && !draining });
  if (!url.pathname.startsWith("/internal/storage/")) return sendJson(res, 404, { error: "Route not found" });
  if (!ready || draining) { metrics.rejected++; return sendJson(res, 503, { error: "Storage server is not accepting requests" }); }
  if (active >= MAX_ACTIVE) { metrics.rejected++; return sendJson(res, 503, { error: "Storage server is busy" }); }
  active++; metrics.requests++;
  try {
    const isUpload = req.method === "POST" && url.pathname === "/internal/storage/files";
    const body = await readBody(req, isUpload ? MAX_FILE_BYTES : 16 * 1024);
    authenticate(req, body);
    const ownerId = owner(req);
    let result;
    if (isUpload) {
      const folder = url.searchParams.get("folder") || "root";
      result = await storage.upload({ ownerId, filename: filename(req), folder, content: body, contentType: req.headers["content-type"] || "application/octet-stream" });
      metrics.succeeded++; return sendJson(res, 201, { file: result });
    }
    if (req.method === "GET" && url.pathname === "/internal/storage/files") {
      result = await storage.list({ ownerId, folder: url.searchParams.has("folder") ? url.searchParams.get("folder") : undefined });
      metrics.succeeded++; return sendJson(res, 200, { files: result });
    }
    if (req.method === "GET" && url.pathname === "/internal/storage/usage") {
      result = await storage.usage({ ownerId });
      metrics.succeeded++; return sendJson(res, 200, { usage: result });
    }
    const download = url.pathname.match(/^\/internal\/storage\/files\/([a-f0-9-]{36})\/download$/);
    if (req.method === "GET" && download) {
      const item = await storage.read({ ownerId, fileId: download[1] });
      res.writeHead(200, { "content-type": item.file.contentType, "content-length": String(item.content.length), "x-cat-filename": encodeURIComponent(item.file.filename), "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(item.content); metrics.succeeded++; return;
    }
    const remove = url.pathname.match(/^\/internal\/storage\/files\/([a-f0-9-]{36})$/);
    if (req.method === "DELETE" && remove) {
      const deleted = await storage.delete({ ownerId, fileId: remove[1] });
      metrics.succeeded++; return sendJson(res, deleted ? 200 : 404, { deleted });
    }
    return sendJson(res, 404, { error: "Storage operation not found" });
  } catch (error) {
    metrics.failed++;
    return sendJson(res, Number.isInteger(error.status) ? error.status : 500, { error: Number.isInteger(error.status) ? error.message : "Internal storage error" });
  } finally { active--; }
});
server.requestTimeout = 30_000;
server.headersTimeout = 35_000;
server.keepAliveTimeout = 5_000;
async function start() {
  if (secret.length < 32) throw new Error("Set CAT_STORAGE_SHARED_SECRET to a private random value of at least 32 characters");
  await storage.init();
  const port = Number(process.env.CAT_STORAGE_PORT || process.env.PORT) || 3200;
  const host = process.env.HOST || "0.0.0.0";
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => { server.removeListener("error", reject); ready = true; console.log(`CAT CPN Storage Server listening on ${host}:${port}`); resolve(); });
  });
  return server;
}
async function shutdown(signal = "shutdown") {
  if (draining) return;
  draining = true; ready = false;
  console.log(`CAT CPN Storage Server draining after ${signal}`);
  await new Promise(resolve => {
    if (!server.listening) return resolve();
    server.close(resolve); server.closeIdleConnections?.();
    const timer = setTimeout(() => { server.closeAllConnections?.(); resolve(); }, 15_000);
    timer.unref?.();
  });
}
if (require.main === module) start().then(() => {
  for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => shutdown(signal).finally(() => process.exit(0)));
}).catch(error => { console.error("CAT CPN Storage Server failed to start:", error.message); process.exitCode = 1; });
module.exports = { server, start, shutdown, metrics };
