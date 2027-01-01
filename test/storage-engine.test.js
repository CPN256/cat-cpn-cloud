const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { CatStorageEngine } = require("../src/storage/storageEngine");

test("storage uploads, lists, reads, tracks quota and deletes files", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-storage-"));
  try {
    const storage = await new CatStorageEngine({ dataDir: dir, defaultQuotaBytes: 20 }).init();
    const saved = await storage.upload({ ownerId: "owner_a", filename: "hello.txt", folder: "Documents", content: Buffer.from("hello"), contentType: "text/plain" });
    assert.equal(saved.sizeBytes, 5);
    assert.equal((await storage.list({ ownerId: "owner_a", folder: "Documents" })).length, 1);
    const downloaded = await storage.read({ ownerId: "owner_a", fileId: saved.id });
    assert.equal(downloaded.content.toString(), "hello");
    assert.deepEqual(await storage.usage({ ownerId: "owner_a" }), { usedBytes: 5, quotaBytes: 20, remainingBytes: 15, fileCount: 1 });
    assert.equal(await storage.delete({ ownerId: "owner_a", fileId: saved.id }), true);
    assert.equal((await storage.usage({ ownerId: "owner_a" })).usedBytes, 0);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("storage isolates owners and rejects traversal-like names and quota overflow", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-storage-"));
  try {
    const storage = await new CatStorageEngine({ dataDir: dir, defaultQuotaBytes: 3 }).init();
    const saved = await storage.upload({ ownerId: "owner_a", filename: "a.txt", content: Buffer.from("abc") });
    await assert.rejects(() => storage.read({ ownerId: "owner_b", fileId: saved.id }), { status: 404 });
    await assert.rejects(() => storage.upload({ ownerId: "owner_a", filename: "../secret", content: Buffer.from("x") }), TypeError);
    await assert.rejects(() => storage.upload({ ownerId: "owner_a", filename: "b.txt", content: Buffer.from("x") }), { status: 413 });
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("storage survives engine restart using persistent metadata and objects", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-storage-"));
  try {
    const first = await new CatStorageEngine({ dataDir: dir }).init();
    const saved = await first.upload({ ownerId: "owner_a", filename: "persist.bin", content: Buffer.from([1, 2, 3]) });
    const second = await new CatStorageEngine({ dataDir: dir }).init();
    const restored = await second.read({ ownerId: "owner_a", fileId: saved.id });
    assert.deepEqual([...restored.content], [1, 2, 3]);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
