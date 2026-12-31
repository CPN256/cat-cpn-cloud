const CloudDatabase = require("../models/CloudDatabase");
const CloudRecord = require("../models/CloudRecord");

function cleanName(value) {
  if (typeof value !== "string") throw new TypeError("Name must be text");
  const name = value.trim();
  if (name.length < 2 || name.length > 80) throw new RangeError("Name must be 2 to 80 characters");
  return name;
}

async function createDatabase({ ownerId, name, description = "" }) {
  if (typeof ownerId !== "string" || !ownerId.trim()) {
    throw new TypeError("A verified owner ID is required");
  }
  const clean = cleanName(name);
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 63);
  if (slug.length < 2) throw new RangeError("Choose a database name with at least two letters or numbers");
  return CloudDatabase.create({
    ownerId: ownerId.trim(),
    name: clean,
    slug,
    description: typeof description === "string" ? description.trim().slice(0, 500) : "",
    status: "active"
  });
}

async function listDatabases(ownerId) {
  if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("A verified owner ID is required");
  return CloudDatabase.find({ ownerId: ownerId.trim() }).sort({ createdAt: -1 }).lean();
}

async function addRecord({ ownerId, databaseId, collection, record, createdBy = null }) {
  if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("A verified owner ID is required");
  if (typeof collection !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(collection)) {
    throw new TypeError("Collection name may contain only letters, numbers, underscores and hyphens");
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("Record must be a JSON object");
  }
  const database = await CloudDatabase.findOne({
    _id: databaseId,
    ownerId: ownerId.trim(),
    status: "active"
  });
  if (!database) {
    const error = new Error("Database not found or not active");
    error.status = 404;
    throw error;
  }
  const serialized = JSON.stringify(record);
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > 256 * 1024) {
    const error = new Error("A record cannot exceed 256 KB");
    error.status = 413;
    throw error;
  }
  if (database.usedBytes + bytes > database.quotaBytes) {
    const error = new Error("Database storage quota exceeded");
    error.status = 413;
    throw error;
  }
  const saved = await CloudRecord.create({
    databaseId: database._id,
    ownerId: database.ownerId,
    collection,
    record,
    createdBy
  });
  await CloudDatabase.updateOne({ _id: database._id, ownerId: database.ownerId }, { $inc: { usedBytes: bytes } });
  return saved;
}

module.exports = { createDatabase, listDatabases, addRecord };
