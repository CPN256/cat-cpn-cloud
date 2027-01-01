const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createServiceManager } = require("../src/ops/serviceManager");

function fakeSpawner() {
  const children = [];
  function spawnProcess(command, args, options) {
    const child = new EventEmitter();
    child.kill = signal => {
      child.killedWith = signal;
      queueMicrotask(() => child.emit("exit", 0, signal));
      return true;
    };
    child.command = command;
    child.args = args;
    child.options = options;
    children.push(child);
    return child;
  }
  return { spawnProcess, children };
}

test("service manager starts only its fixed allowlisted services", () => {
  const fake = fakeSpawner();
  const manager = createServiceManager({
    spawnProcess: fake.spawnProcess,
    scripts: { database: "/fixed/database.js", storage: "/fixed/storage.js" },
    logger: { info() {}, warn() {}, error() {} }
  });
  const result = manager.startAll();
  assert.equal(result.length, 2);
  assert.equal(fake.children.length, 2);
  assert.deepEqual(fake.children.map(child => child.args[0]), ["/fixed/database.js", "/fixed/storage.js"]);
  assert.throws(() => manager.start("shell"), /Unknown CAT CPN service/);
});

test("service manager stops a running service gracefully", async () => {
  const fake = fakeSpawner();
  const manager = createServiceManager({
    spawnProcess: fake.spawnProcess,
    scripts: { database: "/fixed/database.js" },
    logger: { info() {}, warn() {}, error() {} }
  });
  manager.start("database");
  const result = await manager.stop("database");
  assert.equal(fake.children[0].killedWith, "SIGTERM");
  assert.equal(result.status, "stopped");
  assert.equal(result.running, false);
});
