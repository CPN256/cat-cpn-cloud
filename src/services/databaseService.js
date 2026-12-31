const { getEngine, SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID } = require("./engineRuntime");
const crypto = require("node:crypto");
function cleanName(value) {
  if (typeof value !== "string") throw new TypeError("Name must be text");
  const name = value.trim();
  if (name.length < 2 || name.length > 80) throw new RangeError("Name must be 2 to 80 characters");
  return name;
}
async function createDatabase({ ownerId, name, description = "" }) {
  if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("A verified owner ID is required");
  const clean = cleanName(name);
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 63);
  if (slug.length < 2) throw new RangeError("Choose a database name with at least two letters or numbers");
  const engine = await getEngine();
  const existing = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "databases", filter: { ownerId: ownerId.trim(), slug }, limit: 1 });
  if (existing.length) throw Object.assign(new Error("A database with that name already exists"), { status: 409 });
  const databaseId = crypto.randomUUID();
  const meta = await engine.createDatabase({ id: databaseId, ownerId: ownerId.trim(), name: clean });
  const entry = await engine.insert({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "databases", document: { ...meta, ownerId: ownerId.trim(), slug, description: typeof description === "string" ? description.trim().slice(0, 500) : "", status: "active", quotaBytes: 104857600, usedBytes: 0 } });
  return { ...entry.data, id: databaseId, createdAt: meta.createdAt };
}
async function listDatabases(ownerId) {
  if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("A verified owner ID is required");
  const engine = await getEngine();
  const rows = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "databases", filter: { ownerId: ownerId.trim() }, limit: 500 });
  return rows.map(row => ({ ...row.data, id: row.data.id, createdAt: row.data.createdAt })).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
}
async function addRecord({ ownerId, databaseId, collection, record, createdBy = null }) {
  if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("A verified owner ID is required");
  if (typeof collection !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(collection)) throw new TypeError("Collection name may contain only letters, numbers, underscores and hyphens");
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("Record must be a JSON object");
  const engine = await getEngine();
  const metadata = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "databases", filter: { id: databaseId, ownerId: ownerId.trim(), status: "active" }, limit: 1 });
  if (!metadata.length) throw Object.assign(new Error("Database not found or not active"), { status: 404 });
  const database = metadata[0].data;
  const bytes = Buffer.byteLength(JSON.stringify(record), "utf8");
  if (bytes > 256 * 1024) throw Object.assign(new Error("A record cannot exceed 256 KB"), { status: 413 });
  if ((database.usedBytes || 0) + bytes > database.quotaBytes) throw Object.assign(new Error("Database storage quota exceeded"), { status: 413 });
  const saved = await engine.insert({ databaseId, ownerId: ownerId.trim(), collection, document: { ...record, createdBy } });
  await engine.update({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, id: metadata[0].id, patch: { usedBytes: (database.usedBytes || 0) + bytes } });
  return saved;
}
async function listRecords({ ownerId, databaseId, collection, filter = {}, limit = 100 }) {
  const engine = await getEngine();
  const metadata = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "databases", filter: { id: databaseId, ownerId: ownerId.trim(), status: "active" }, limit: 1 });
  if (!metadata.length) throw Object.assign(new Error("Database not found or not active"), { status: 404 });
  return engine.find({ databaseId, ownerId: ownerId.trim(), collection, filter, limit });
}
module.exports = { createDatabase, listDatabases, addRecord, listRecords };
