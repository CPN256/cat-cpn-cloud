const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { PersistenceController } = require("../src/persist/persistenceController");

test("CAT CPN PERSIST saves desired service state and restores it", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-persist-"));
  const filePath = path.join(directory, "state", "services.json");
  try {
    const first = new PersistenceController({ filePath });
    await first.init();
    await first.setDesired("storage", "stopped");
    const second = new PersistenceController({ filePath });
    await second.init();
    assert.deepEqual(second.snapshot().services.map(item => [item.name, item.desired]), [
      ["database", "running"], ["storage", "stopped"]
    ]);
    const calls = [];
    await second.restore({
      start(name) { calls.push(["start", name]); },
      async stop(name) { calls.push(["stop", name]); }
    });
    assert.deepEqual(calls, [["start", "database"], ["stop", "storage"]]);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("CAT CPN PERSIST rejects unsupported services and states", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "cat-cpn-persist-"));
  try {
    const controller = new PersistenceController({ filePath: path.join(directory, "state.json") });
    await controller.init();
    await assert.rejects(controller.setDesired("unknown", "running"), /Unsupported/);
    await assert.rejects(controller.setDesired("database", "paused"), /Unsupported/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
