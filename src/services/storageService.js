const path = require("node:path");
const crypto = require("node:crypto");
const { CatStorageEngine } = require("../storage/storageEngine");

let instance;
function remoteConfigured() {
  return Boolean(process.env.CAT_STORAGE_SERVER_URL && (process.env.CAT_STORAGE_SHARED_SECRET || "").length >= 32);
}
async function remoteRequest(method, pathname, ownerId, body, headers = {}) {
  const base = process.env.CAT_STORAGE_SERVER_URL;
  const secret = process.env.CAT_STORAGE_SHARED_SECRET || "";
  if (!base || secret.length < 32) throw Object.assign(new Error("CAT CPN Storage Server connection is not configured"), { status: 503 });
  const timestamp = String(Date.now());
  const bytes = body || Buffer.alloc(0);
  const nonce = crypto.randomUUID();
  const filename = headers["x-cat-filename"] || "";
  const contentType = headers["content-type"] || "";
  const canonical = [method, pathname, timestamp, nonce, ownerId, filename, contentType].join(String.fromCharCode(10)) + String.fromCharCode(10);
  const signature = crypto.createHmac("sha256", secret).update(canonical).update(bytes).digest("hex");
  const response = await fetch(new URL(pathname, base), {
    method,
    headers: {
      "x-cat-owner": ownerId,
      "x-cat-timestamp": timestamp,
      "x-cat-signature": signature,
      "x-cat-nonce": nonce,
      "x-cat-nonce": nonce,
      "x-cat-nonce": nonce,
      ...headers
    },
    body: method === "GET" || method === "DELETE" ? undefined : bytes,
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw Object.assign(new Error(payload.error || "CAT CPN Storage Server request failed"), { status: response.status });
  }
  return response;
}
const remoteStorage = {
  async upload({ ownerId, filename, folder = "root", content, contentType = "application/octet-stream" }) {
    const pathname = "/internal/storage/files?folder=" + encodeURIComponent(folder);
    const response = await remoteRequest("POST", pathname, ownerId, content, {
      "content-type": contentType,
      "x-cat-filename": filename
    });
    return (await response.json()).file;
  },
  async list({ ownerId, folder }) {
    const pathname = "/internal/storage/files" + (folder === undefined ? "" : "?folder=" + encodeURIComponent(folder));
    return (await (await remoteRequest("GET", pathname, ownerId)).json()).files;
  },
  async usage({ ownerId }) {
    return (await (await remoteRequest("GET", "/internal/storage/usage", ownerId)).json()).usage;
  },
  async read({ ownerId, fileId }) {
    const response = await remoteRequest("GET", "/internal/storage/files/" + encodeURIComponent(fileId) + "/download", ownerId);
    const filename = decodeURIComponent(response.headers.get("x-cat-filename") || "download");
    const content = Buffer.from(await response.arrayBuffer());
    return { file: { filename, contentType: response.headers.get("content-type") || "application/octet-stream" }, content };
  },
  async delete({ ownerId, fileId }) {
    const response = await remoteRequest("DELETE", "/internal/storage/files/" + encodeURIComponent(fileId), ownerId);
    return (await response.json()).deleted === true;
  }
};
async function getStorage() {
  if (remoteConfigured()) return remoteStorage;
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const error = new Error("Set CAT_STORAGE_SERVER_URL and CAT_STORAGE_SHARED_SECRET to connect the persistent CAT CPN Storage Server");
    error.status = 503;
    throw error;
  }
  if (!instance) {
    instance = new CatStorageEngine({
      dataDir: process.env.CAT_STORAGE_PATH || path.join(process.cwd(), "cat-data", "storage")
    }).init().catch(error => { instance = null; throw error; });
  }
  return instance;
}
module.exports = { getStorage, remoteConfigured };
