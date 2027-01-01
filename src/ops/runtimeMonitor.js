const os = require("node:os");
const fs = require("node:fs/promises");
const path = require("node:path");

function cpuSnapshot() {
  return os.cpus().reduce((total, cpu) => {
    for (const [name, value] of Object.entries(cpu.times)) total[name] = (total[name] || 0) + value;
    return total;
  }, {});
}

function createRuntimeMonitor(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.env.CAT_DATABASE_PATH || path.join(process.cwd(), "cat-data", "databases"));
  let previousCpu = cpuSnapshot();
  let previousAt = process.hrtime.bigint();

  async function snapshot() {
    const currentCpu = cpuSnapshot();
    const now = process.hrtime.bigint();
    const elapsedMs = Number(now - previousAt) / 1e6;
    const totalDelta = Object.keys(currentCpu).reduce((sum, key) => sum + currentCpu[key] - (previousCpu[key] || 0), 0);
    const idleDelta = currentCpu.idle - (previousCpu.idle || 0);
    const cpuPercent = totalDelta > 0 ? Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100)) : 0;
    previousCpu = currentCpu;
    previousAt = now;

    const memory = process.memoryUsage();
    const systemMemory = {
      totalBytes: os.totalmem(),
      freeBytes: os.freemem()
    };
    let disk = { available: false, path: dataDir };
    try {
      const stats = await fs.statfs(dataDir);
      disk = {
        available: true,
        path: dataDir,
        totalBytes: Number(stats.blocks) * Number(stats.bsize),
        freeBytes: Number(stats.bfree) * Number(stats.bsize),
        availableBytes: Number(stats.bavail) * Number(stats.bsize)
      };
    } catch (error) {
      if (error.code !== "ENOENT") disk.error = "Disk statistics unavailable";
    }

    return {
      process: {
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        cpuPercent: Number(cpuPercent.toFixed(2)),
        memoryBytes: memory.rss,
        heapUsedBytes: memory.heapUsed,
        heapTotalBytes: memory.heapTotal
      },
      system: {
        platform: process.platform,
        architecture: process.arch,
        cpuCores: os.cpus().length,
        loadAverage: os.loadavg(),
        memory: systemMemory
      },
      disk,
      sampledAt: new Date().toISOString()
    };
  }

  return { snapshot };
}

module.exports = { createRuntimeMonitor };
