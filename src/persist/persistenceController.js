const fs = require("node:fs/promises");
const path = require("node:path");

const SERVICES = Object.freeze(["database", "storage"]);

class PersistenceController {
  constructor({ filePath = process.env.CAT_PERSIST_STATE_PATH || path.join(process.env.CAT_DATABASE_PATH || path.join(process.cwd(), "cat-data"), "persist", "services.json") } = {}) {
    this.filePath = path.resolve(filePath);
    this.desired = { database: "running", storage: "running" };
    this.writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, "utf8"));
      if (parsed && parsed.version === 1 && parsed.services && typeof parsed.services === "object") {
        for (const name of SERVICES) {
          if (parsed.services[name] === "running" || parsed.services[name] === "stopped") this.desired[name] = parsed.services[name];
        }
      }
    } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
      if (error instanceof SyntaxError) throw new Error("CAT CPN PERSIST state file is invalid; refusing to overwrite it");
      await this.save();
    }
    return this;
  }

  async save() {
    const snapshot = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), services: this.desired }, null, 2) + "\n";
    const temporary = this.filePath + ".tmp";
    const handle = await fs.open(temporary, "w", 0o600);
    try { await handle.writeFile(snapshot, "utf8"); await handle.sync(); }
    finally { await handle.close(); }
    await fs.rename(temporary, this.filePath);
  }

  setDesired(service, state) {
    if (!SERVICES.includes(service) || !["running", "stopped"].includes(state)) throw new TypeError("Unsupported persistent service state");
    this.writeQueue = this.writeQueue.then(async () => {
      const previous = this.desired[service];
      this.desired[service] = state;
      try { await this.save(); }
      catch (error) { this.desired[service] = previous; throw error; }
    });
    return this.writeQueue;
  }

  snapshot(actualServices = []) {
    const actual = new Map(actualServices.map(item => [item.name, item]));
    return {
      engine: "CAT CPN PERSIST",
      version: 1,
      stateFile: this.filePath,
      services: SERVICES.map(name => ({
        name,
        desired: this.desired[name],
        actual: actual.get(name)?.status || "unknown",
        inSync: this.desired[name] === (actual.get(name)?.status === "running" ? "running" : actual.get(name)?.status === "stopped" ? "stopped" : "unknown")
      }))
    };
  }

  async restore(manager) {
    for (const name of SERVICES) {
      if (this.desired[name] === "running") manager.start(name);
      else await manager.stop(name);
    }
  }
}

module.exports = { PersistenceController, SERVICES };
