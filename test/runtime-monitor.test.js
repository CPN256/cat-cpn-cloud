const test = require("node:test");
const assert = require("node:assert/strict");
const { createRuntimeMonitor } = require("../src/ops/runtimeMonitor");

test("runtime monitor reports process, system and disk status without throwing", async () => {
  const monitor = createRuntimeMonitor();
  const result = await monitor.snapshot();
  assert.equal(typeof result.process.pid, "number");
  assert.equal(typeof result.process.memoryBytes, "number");
  assert.ok(result.process.cpuPercent >= 0 && result.process.cpuPercent <= 100);
  assert.ok(result.system.cpuCores > 0);
  assert.equal(typeof result.system.memory.totalBytes, "number");
  assert.equal(typeof result.disk.available, "boolean");
  assert.equal(typeof result.sampledAt, "string");
});
