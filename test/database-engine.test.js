const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { CatDatabaseEngine } = require("../src/engine/storageEngine");

test("CAT CPN engine creates, indexes, updates, deletes and reopens a database", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-db-"));
  try {
    const engine = await new CatDatabaseEngine({ dataDir: dir }).init();
    const db = await engine.createDatabase({ ownerId: "owner-a", name: "Test database", id: "db_test" });
    const first = await engine.insert({ databaseId: db.id, ownerId: "owner-a", collection: "people", document: { name: "Amina", city: "Seeta" } });
    await engine.insert({ databaseId: db.id, ownerId: "owner-a", collection: "people", document: { name: "Brian", city: "Kampala" } });
    const index = await engine.createIndex({ databaseId: db.id, ownerId: "owner-a", collection: "people", field: "city" });
    assert.equal(index.type, "memory-hash");
    assert.equal((await engine.find({ databaseId: db.id, ownerId: "owner-a", collection: "people", filter: { city: "Seeta" } })).length, 1);
    await engine.update({ databaseId: db.id, ownerId: "owner-a", id: first.id, patch: { city: "Kampala" } });
    assert.equal((await engine.find({ databaseId: db.id, ownerId: "owner-a", collection: "people", filter: { city: "Kampala" } })).length, 2);
    assert.equal(await engine.delete({ databaseId: db.id, ownerId: "owner-a", id: first.id }), true);
    assert.equal((await engine.find({ databaseId: db.id, ownerId: "owner-a", collection: "people" })).length, 1);
    await assert.rejects(() => engine.find({ databaseId: db.id, ownerId: "owner-b", collection: "people" }), { status: 404 });
    const reopened = await new CatDatabaseEngine({ dataDir: dir }).init();
    assert.equal((await reopened.find({ databaseId: db.id, ownerId: "owner-a", collection: "people" })).length, 1);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
