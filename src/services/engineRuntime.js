const crypto = require("node:crypto");
const { CatDatabaseEngine } = require("../engine/storageEngine");
const localEngine = new CatDatabaseEngine();
const SYSTEM_DATABASE_ID = "cat-cpn-system";
const SYSTEM_OWNER_ID = "cat-cpn-internal";
let initialization;
function persistentStorageAvailable() {
  return Boolean(process.env.CAT_ENGINE_SERVER_URL && process.env.CAT_ENGINE_SHARED_SECRET);
}
async function remoteCall(operation, args) {
  const base = process.env.CAT_ENGINE_SERVER_URL;
  const secret = process.env.CAT_ENGINE_SHARED_SECRET || "";
  if (!base || secret.length < 32) {
    const error = new Error("CAT CPN Database Server connection is not configured");
    error.status = 503;
    throw error;
  }
  const timestamp = String(Date.now());
  const body = JSON.stringify({ operation, args });
  const signature = crypto.createHmac("sha256", secret).update(timestamp).update(".").update(body).digest("hex");
  const response = await fetch(new URL("/internal/execute", base), {
    method: "POST",
    headers: { "content-type": "application/json", "x-cat-timestamp": timestamp, "x-cat-signature": signature },
    body,
    signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "CAT CPN Database Server request failed");
    error.status = response.status;
    throw error;
  }
  return payload.result;
}
const remoteEngine = Object.fromEntries(["createDatabase","verifyOwner","insert","find","update","delete","createIndex"].map(operation => [operation, args => remoteCall(operation, args)]));
function getEngine() {
  if (persistentStorageAvailable()) return Promise.resolve(remoteEngine);
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const error = new Error("Set CAT_ENGINE_SERVER_URL and CAT_ENGINE_SHARED_SECRET to connect the persistent CAT CPN Database Server");
    error.status = 503;
    throw error;
  }
  if (!initialization) initialization = (async () => {
    await localEngine.init();
    try {
      await localEngine.createDatabase({ id: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, name: "CAT CPN System" });
    } catch (error) {
      if (error.status !== 409) throw error;
      await localEngine.verifyOwner(SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID);
    }
    return localEngine;
  })().catch(error => { initialization = null; throw error; });
  return initialization;
}
module.exports = { getEngine, persistentStorageAvailable, SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID };
