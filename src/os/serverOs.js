const os = require("node:os");
const { createRuntimeMonitor } = require("../ops/runtimeMonitor");

const DEFAULT_SERVICES = [
  { name: "database", url: process.env.CAT_DATABASE_HEALTH_URL || "http://127.0.0.1:3100/health" },
  { name: "storage", url: process.env.CAT_STORAGE_HEALTH_URL || "http://127.0.0.1:3200/health" }
];

function createServerOs(options = {}) {
  const monitor = options.monitor || createRuntimeMonitor(options.monitorOptions);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const services = options.services || DEFAULT_SERVICES;
  const timeoutMs = Number.isInteger(options.timeoutMs) ? options.timeoutMs : 2500;

  async function checkService(service) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    timer.unref?.();
    try {
      const response = await fetchImpl(service.url, {
        method: "GET",
        headers: { accept: "application/json" },
        signal: controller.signal
      });
      let payload = null;
      try { payload = await response.json(); } catch {}
      return {
        name: service.name,
        status: response.ok ? "online" : "unhealthy",
        httpStatus: response.status,
        details: payload && typeof payload === "object" ? payload : undefined
      };
    } catch (error) {
      return {
        name: service.name,
        status: "offline",
        error: error.name === "AbortError" ? "Health check timed out" : "Health check unavailable"
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function snapshot() {
    const [runtime, serviceStates] = await Promise.all([
      monitor.snapshot(),
      Promise.all(services.map(checkService))
    ]);
    const online = serviceStates.filter(item => item.status === "online").length;
    return {
      platform: {
        name: os.type(),
        release: os.release(),
        hostname: os.hostname(),
        nodeVersion: process.version,
        architecture: os.arch(),
        uptimeSeconds: Math.floor(os.uptime())
      },
      runtime,
      services: serviceStates,
      summary: {
        totalServices: serviceStates.length,
        onlineServices: online,
        offlineServices: serviceStates.length - online,
        status: online === serviceStates.length ? "healthy" : online > 0 ? "degraded" : "offline"
      },
      generatedAt: new Date().toISOString()
    };
  }

  return { snapshot };
}

module.exports = { createServerOs };
