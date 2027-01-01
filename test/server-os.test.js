const test = require("node:test");
const assert = require("node:assert/strict");
const { createServerOs } = require("../src/os/serverOs");

test("server OS snapshot reports platform, runtime and service health", async () => {
  const monitor = { snapshot: async () => ({ process: { uptimeSeconds: 12 }, disk: { available: true } }) };
  const serverOs = createServerOs({
    monitor,
    services: [
      { name: "database", url: "http://database/health" },
      { name: "storage", url: "http://storage/health" }
    ],
    fetchImpl: async url => ({
      ok: url.includes("database"),
      status: url.includes("database") ? 200 : 503,
      json: async () => ({ ok: url.includes("database") })
    })
  });

  const result = await serverOs.snapshot();
  assert.equal(result.platform.nodeVersion, process.version);
  assert.deepEqual(result.runtime, { process: { uptimeSeconds: 12 }, disk: { available: true } });
  assert.equal(result.services[0].status, "online");
  assert.equal(result.services[1].status, "unhealthy");
  assert.equal(result.summary.status, "degraded");
});

test("server OS snapshot marks unreachable services offline without failing the snapshot", async () => {
  const serverOs = createServerOs({
    monitor: { snapshot: async () => ({}) },
    services: [{ name: "database", url: "http://database/health" }],
    fetchImpl: async () => { throw new Error("connection refused"); }
  });
  const result = await serverOs.snapshot();
  assert.equal(result.services[0].status, "offline");
  assert.equal(result.summary.status, "offline");
});
