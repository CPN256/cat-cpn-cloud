const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createSupervisor } = require("../src/ops/supervisor");

test("supervisor launches only the fixed database entry point without a shell", () => {
  let call;
  const child = new EventEmitter();
  child.kill = () => true;
  const supervisor = createSupervisor({
    spawnProcess: (...args) => { call = args; return child; },
    logger: { info() {}, warn() {}, error() {} }
  });
  supervisor.start();
  assert.equal(call[0], process.execPath);
  assert.equal(call[1][0].endsWith("databaseServer.js"), true);
  assert.equal(call[2].shell, false);
  assert.equal(supervisor.status().running, true);
});

test("supervisor does not launch a second child when start is called twice", () => {
  let launches = 0;
  const child = new EventEmitter();
  child.kill = () => true;
  const supervisor = createSupervisor({
    spawnProcess: () => { launches++; return child; },
    logger: { info() {}, warn() {}, error() {} }
  });
  supervisor.start();
  supervisor.start();
  assert.equal(launches, 1);
});
