const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

/**
 * CAT CPN Database Engine v0.1
 * Append-only JSONL storage with tenant isolation and replay on startup.
 * Use only on a persistent server filesystem, never ephemeral serverless storage.
 */
class CatDatabaseEngine {
  constructor({ dataDir = process.env.CAT_DATABASE_PATH || path.join(process.cwd(), "cat-data") } = {}) {
    this.dataDir = path.resolve(dataDir);
    this.locks = new Map();
    this.indexes = new (require("./indexManager").IndexManager)();
    this.ready = false;
  }

  async init() {
    await fs.mkdir(path.join(this.dataDir, "databases"), { recursive: true, mode: 0o700 });
    this.ready = true;
    return this;
  }

  assertReady() {
    if (!this.ready) throw new Error("CAT CPN Database Engine is not initialized");
  }

  safeId(value, label = "id") {
    if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) {
      throw new TypeError("Invalid " + label);
    }
    return value;
  }

  databaseFile(databaseId) {
    return path.join(this.dataDir, "databases", this.safeId(databaseId, "database ID") + ".jsonl");
  }

  async withLock(key, task) {
    const previous = this.locks.get(key) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    const tail = previous.then(() => current);
    this.locks.set(key, tail);
    await previous;
    try { return await task(); }
    finally {
      release();
      if (this.locks.get(key) === tail) this.locks.delete(key);
    }
  }

  async append(databaseId, event) {
    this.assertReady();
    const file = this.databaseFile(databaseId);
    const line = JSON.stringify({ ...event, at: new Date().toISOString() }) + "\n";
    await this.withLock(file, async () => {
      const handle = await fs.open(file, "a", 0o600);
      try { await handle.write(line); await handle.sync(); }
      finally { await handle.close(); }
    });
  }

  async replay(databaseId) {
    this.assertReady();
    const file = this.databaseFile(databaseId);
    let raw;
    try { raw = await fs.readFile(file, "utf8"); }
    catch (error) { if (error.code === "ENOENT") return []; throw error; }
    const records = new Map();
    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { break; } // Ignore an incomplete final log line.
      if (event.type === "insert") records.set(event.record.id, event.record);
      if (event.type === "update" && records.has(event.id)) {
        const prior = records.get(event.id);
        records.set(event.id, { ...prior, ...event.patch, id: event.id });
      }
      if (event.type === "delete") records.delete(event.id);
    }
    return [...records.values()];
  }

  async createDatabase({ ownerId, name, id = crypto.randomUUID() }) {
    this.assertReady();
    if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("Owner ID is required");
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) throw new TypeError("Database name must be 2 to 80 characters");
    const databaseId = this.safeId(id, "database ID");
    const meta = { id: databaseId, ownerId: ownerId.trim(), name: name.trim(), createdAt: new Date().toISOString(), engine: "CAT-CPN-DB/0.1" };
    const file = this.databaseFile(databaseId);
    await this.withLock(file, async () => {
      try { await fs.access(file); const error = new Error("Database already exists"); error.status = 409; throw error; }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      const handle = await fs.open(file, "wx", 0o600);
      try { await handle.write(JSON.stringify({ type: "metadata", database: meta }) + "\n"); await handle.sync(); }
      finally { await handle.close(); }
    });
    return meta;
  }

  async verifyOwner(databaseId, ownerId) {
    const file = this.databaseFile(databaseId);
    let first;
    try { first = (await fs.readFile(file, "utf8")).split("\n", 1)[0]; }
    catch (error) { if (error.code === "ENOENT") { const missing = new Error("Database not found"); missing.status = 404; throw missing; } throw error; }
    const event = JSON.parse(first);
    if (event.type !== "metadata" || event.database.ownerId !== ownerId) {
      const denied = new Error("Database not found"); denied.status = 404; throw denied;
    }
    return event.database;
  }

  async insert({ databaseId, ownerId, collection, document }) {
    await this.verifyOwner(databaseId, ownerId);
    if (typeof collection !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(collection)) throw new TypeError("Invalid collection name");
    if (!document || typeof document !== "object" || Array.isArray(document)) throw new TypeError("Document must be a JSON object");
    const serialized = JSON.stringify(document);
    if (Buffer.byteLength(serialized, "utf8") > 256 * 1024) { const error = new Error("Document exceeds 256 KB"); error.status = 413; throw error; }
    const record = { id: crypto.randomUUID(), collection, data: JSON.parse(serialized), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await this.append(databaseId, { type: "insert", record });
    this.indexes.invalidate(databaseId);
    return record;
  }

  async find({ databaseId, ownerId, collection, filter = {}, limit = 100 }) {
    await this.verifyOwner(databaseId, ownerId);
    if (typeof collection !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(collection)) throw new TypeError("Invalid collection name");
    if (!filter || typeof filter !== "object" || Array.isArray(filter)) throw new TypeError("Filter must be an object");
    const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
    const rows = await this.replay(databaseId);
    if (this.indexes.invalidDatabases.has(databaseId)) this.indexes.rebuild(databaseId, rows);
    const candidateIds = this.indexes.findCandidates(databaseId, collection, filter);
    return rows
      .filter(row => (!candidateIds || candidateIds.has(row.id)) && row.collection === collection &&
        Object.entries(filter).every(([key, value]) => row.data[key] === value))
      .slice(0, safeLimit);
  }

  async createIndex({ databaseId, ownerId, collection, field }) {
    await this.verifyOwner(databaseId, ownerId);
    if (typeof collection !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(collection)) throw new TypeError("Invalid collection name");
    if (typeof field !== "string" || !/^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(field)) throw new TypeError("Invalid index field");
    const rows = (await this.replay(databaseId)).filter(row => row.collection === collection);
    this.indexes.build(databaseId, collection, field, rows);
    return { databaseId, collection, field, entries: rows.length, type: "memory-hash" };
  }

  async update({ databaseId, ownerId, id, patch }) {
    await this.verifyOwner(databaseId, ownerId);
    this.safeId(id, "record ID");
    if (!patch || typeof patch !== "object" || Array.isArray(patch) || Object.hasOwn(patch, "id")) throw new TypeError("Patch must be an object and cannot change the record ID");
    const current = (await this.replay(databaseId)).find(row => row.id === id);
    if (!current) { const error = new Error("Record not found"); error.status = 404; throw error; }
    const updated = { ...current, data: { ...current.data, ...patch }, updatedAt: new Date().toISOString() };
    await this.append(databaseId, { type: "update", id, patch: { data: updated.data, updatedAt: updated.updatedAt } });
    this.indexes.invalidate(databaseId);
    return updated;
  }

  async delete({ databaseId, ownerId, id }) {
    await this.verifyOwner(databaseId, ownerId);
    this.safeId(id, "record ID");
    const exists = (await this.replay(databaseId)).some(row => row.id === id);
    if (!exists) return false;
    await this.append(databaseId, { type: "delete", id });
    this.indexes.invalidate(databaseId);
    return true;
  }
}

module.exports = { CatDatabaseEngine };
