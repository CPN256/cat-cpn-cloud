const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;
const NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,79}$/;

class CatStorageEngine {
  constructor(options = {}) {
    this.rootDir = path.resolve(options.dataDir || process.env.CAT_STORAGE_PATH || path.join(process.cwd(), "cat-data", "storage"));
    this.defaultQuotaBytes = options.defaultQuotaBytes || DEFAULT_QUOTA_BYTES;
    this.maxFileBytes = options.maxFileBytes || MAX_FILE_BYTES;
    this.locks = new Map();
    this.ready = false;
  }
  async init() {
    await fs.mkdir(path.join(this.rootDir, "objects"), { recursive: true, mode: 0o700 });
    await fs.mkdir(path.join(this.rootDir, "metadata"), { recursive: true, mode: 0o700 });
    this.ready = true;
    return this;
  }
  assertReady() { if (!this.ready) throw new Error("CAT CPN Storage Engine is not initialized"); }
  ownerKey(ownerId) {
    if (typeof ownerId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(ownerId)) throw new TypeError("Invalid owner ID");
    return ownerId;
  }
  safeFolder(folder = "root") {
    if (typeof folder !== "string" || folder.length > 80 || (folder !== "root" && !NAME_PATTERN.test(folder))) throw new TypeError("Invalid folder name");
    return folder;
  }
  safeFilename(filename) {
    if (typeof filename !== "string" || filename.length < 1 || filename.length > 180 ||
        filename === "." || filename === ".." || /[\\/\0]/.test(filename) ||
        /[\u0000-\u001f\u007f]/.test(filename)) throw new TypeError("Invalid filename");
    return filename;
  }
  async withLock(key, task) {
    const previous = this.locks.get(key) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    const tail = previous.then(() => current);
    this.locks.set(key, tail);
    await previous;
    try { return await task(); }
    finally { release(); if (this.locks.get(key) === tail) this.locks.delete(key); }
  }
  metadataPath(ownerId) { return path.join(this.rootDir, "metadata", this.ownerKey(ownerId) + ".json"); }
  objectPath(ownerId, fileId) {
    this.ownerKey(ownerId);
    if (typeof fileId !== "string" || !/^[a-f0-9-]{36}$/.test(fileId)) throw new TypeError("Invalid file ID");
    return path.join(this.rootDir, "objects", this.ownerKey(ownerId), fileId + ".blob");
  }
  async readMetadata(ownerId) {
    try {
      const data = JSON.parse(await fs.readFile(this.metadataPath(ownerId), "utf8"));
      if (!Array.isArray(data.files)) throw new Error("Invalid storage metadata");
      return data;
    } catch (error) {
      if (error.code === "ENOENT") return { ownerId, quotaBytes: this.defaultQuotaBytes, files: [] };
      throw error;
    }
  }
  async writeMetadata(ownerId, metadata) {
    const target = this.metadataPath(ownerId);
    const temp = target + "." + crypto.randomUUID() + ".tmp";
    const handle = await fs.open(temp, "wx", 0o600);
    try { await handle.writeFile(JSON.stringify(metadata)); await handle.sync(); }
    finally { await handle.close(); }
    await fs.rename(temp, target);
  }
  async setQuota({ ownerId, quotaBytes }) {
    this.assertReady(); this.ownerKey(ownerId);
    if (!Number.isSafeInteger(quotaBytes) || quotaBytes < 0) throw new TypeError("Quota must be a non-negative integer");
    return this.withLock(ownerId, async () => {
      const metadata = await this.readMetadata(ownerId);
      const usedBytes = metadata.files.reduce((sum, file) => sum + file.sizeBytes, 0);
      if (quotaBytes < usedBytes) { const error = new Error("Quota cannot be lower than current storage usage"); error.status = 409; throw error; }
      metadata.quotaBytes = quotaBytes;
      await this.writeMetadata(ownerId, metadata);
      return { quotaBytes, usedBytes };
    });
  }
  async upload({ ownerId, filename, folder = "root", content, contentType = "application/octet-stream" }) {
    this.assertReady(); this.ownerKey(ownerId);
    filename = this.safeFilename(filename); folder = this.safeFolder(folder);
    if (!Buffer.isBuffer(content)) throw new TypeError("File content must be a Buffer");
    if (content.length > this.maxFileBytes) { const error = new Error("File exceeds the maximum upload size"); error.status = 413; throw error; }
    if (typeof contentType !== "string" || contentType.length > 120 || /[\r\n]/.test(contentType)) throw new TypeError("Invalid content type");
    return this.withLock(ownerId, async () => {
      const metadata = await this.readMetadata(ownerId);
      const usedBytes = metadata.files.reduce((sum, file) => sum + file.sizeBytes, 0);
      if (usedBytes + content.length > metadata.quotaBytes) { const error = new Error("Storage quota exceeded"); error.status = 413; throw error; }
      const fileId = crypto.randomUUID();
      const directory = path.join(this.rootDir, "objects", ownerId);
      await fs.mkdir(directory, { recursive: true, mode: 0o700 });
      const target = this.objectPath(ownerId, fileId);
      const handle = await fs.open(target, "wx", 0o600);
      try { await handle.writeFile(content); await handle.sync(); }
      finally { await handle.close(); }
      const record = {
        id: fileId, ownerId, filename, folder, contentType, sizeBytes: content.length,
        checksumSha256: crypto.createHash("sha256").update(content).digest("hex"),
        createdAt: new Date().toISOString()
      };
      try { metadata.files.push(record); await this.writeMetadata(ownerId, metadata); }
      catch (error) { await fs.rm(target, { force: true }); throw error; }
      return record;
    });
  }
  async list({ ownerId, folder } = {}) {
    this.assertReady(); this.ownerKey(ownerId);
    if (folder !== undefined) folder = this.safeFolder(folder);
    const metadata = await this.readMetadata(ownerId);
    return metadata.files.filter(file => folder === undefined || file.folder === folder)
      .map(({ id, filename, folder: fileFolder, contentType, sizeBytes, checksumSha256, createdAt }) =>
        ({ id, filename, folder: fileFolder, contentType, sizeBytes, checksumSha256, createdAt }));
  }
  async read({ ownerId, fileId }) {
    this.assertReady(); this.ownerKey(ownerId);
    const metadata = await this.readMetadata(ownerId);
    const record = metadata.files.find(file => file.id === fileId);
    if (!record) { const error = new Error("File not found"); error.status = 404; throw error; }
    const content = await fs.readFile(this.objectPath(ownerId, fileId));
    return { file: { ...record }, content };
  }
  async delete({ ownerId, fileId }) {
    this.assertReady(); this.ownerKey(ownerId);
    return this.withLock(ownerId, async () => {
      const metadata = await this.readMetadata(ownerId);
      const index = metadata.files.findIndex(file => file.id === fileId);
      if (index < 0) return false;
      metadata.files.splice(index, 1);
      await this.writeMetadata(ownerId, metadata);
      await fs.rm(this.objectPath(ownerId, fileId), { force: true });
      return true;
    });
  }
  async usage({ ownerId }) {
    this.assertReady(); this.ownerKey(ownerId);
    const metadata = await this.readMetadata(ownerId);
    const usedBytes = metadata.files.reduce((sum, file) => sum + file.sizeBytes, 0);
    return { usedBytes, quotaBytes: metadata.quotaBytes, remainingBytes: Math.max(0, metadata.quotaBytes - usedBytes), fileCount: metadata.files.length };
  }
}
module.exports = { CatStorageEngine, DEFAULT_QUOTA_BYTES, MAX_FILE_BYTES };
