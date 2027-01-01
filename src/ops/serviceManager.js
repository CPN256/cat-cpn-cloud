const path = require("node:path");
const { spawn } = require("node:child_process");

const SERVICE_SCRIPTS = Object.freeze({
  database: path.join(__dirname, "..", "databaseServer.js"),
  storage: path.join(__dirname, "..", "storageServer.js")
});

function createServiceManager(options = {}) {
  const spawnProcess = options.spawnProcess || spawn;
  const logger = options.logger || console;
  const scripts = options.scripts || SERVICE_SCRIPTS;
  const maxRestarts = Number.isInteger(options.maxRestarts) ? options.maxRestarts : 5;
  const baseDelayMs = Number.isInteger(options.baseDelayMs) ? options.baseDelayMs : 1000;
  const maxDelayMs = Number.isInteger(options.maxDelayMs) ? options.maxDelayMs : 30_000;
  const schedule = options.schedule || setTimeout;
  const cancel = options.cancel || clearTimeout;
  const states = new Map(Object.keys(scripts).map(name => [name, {
    name, status: "stopped", restartCount: 0, child: null,
    restartTimer: null, stableTimer: null, generation: 0
  }]));
  let shuttingDown = false;

  function getState(name) {
    const state = states.get(name);
    if (!state) throw new Error("Unknown CAT CPN service");
    return state;
  }

  function clearStateTimers(state) {
    if (state.restartTimer) cancel(state.restartTimer);
    if (state.stableTimer) cancel(state.stableTimer);
    state.restartTimer = null;
    state.stableTimer = null;
  }

  function launch(state) {
    if (shuttingDown || state.status === "running" || state.status === "starting") return;
    clearStateTimers(state);
    state.status = "starting";
    const generation = ++state.generation;
    logger.info(`CAT CPN Service Manager: starting ${state.name}`);
    let child;
    try {
      child = spawnProcess(process.execPath, [scripts[state.name]], {
        cwd: path.join(__dirname, "..", ".."),
        env: { ...process.env },
        shell: false,
        windowsHide: true,
        stdio: "inherit"
      });
    } catch (error) {
      handleExit(state, generation, null, 1, null, error);
      return;
    }
    state.child = child;
    state.status = "running";
    let handled = false;
    const finish = (code, signal, error) => {
      if (handled) return;
      handled = true;
      if (state.generation !== generation) return;
      if (state.stableTimer) cancel(state.stableTimer);
      state.stableTimer = null;
      state.child = null;
      handleExit(state, generation, child, code, signal, error);
    };
    child.once("error", error => finish(null, null, error));
    child.once("exit", (code, signal) => finish(code, signal));
    state.stableTimer = schedule(() => {
      state.stableTimer = null;
      if (state.generation === generation && state.child === child && !shuttingDown) {
        state.restartCount = 0;
      }
    }, options.stablePeriodMs || 60_000);
    state.stableTimer?.unref?.();
  }

  function handleExit(state, generation, child, code, signal, error) {
    if (shuttingDown || state.generation !== generation) {
      state.status = "stopped";
      return;
    }
    state.status = "failed";
    if (error) logger.error(`CAT CPN ${state.name} failed to launch:`, error.message);
    else logger.warn(`CAT CPN ${state.name} exited (code=${code}, signal=${signal || "none"})`);
    if (state.restartCount >= maxRestarts) {
      logger.error(`CAT CPN ${state.name}: automatic restart limit reached`);
      return;
    }
    const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** state.restartCount));
    state.restartCount++;
    state.status = "restarting";
    state.restartTimer = schedule(() => {
      state.restartTimer = null;
      launch(state);
    }, delay);
    state.restartTimer?.unref?.();
  }

  function start(name) {
    launch(getState(name));
    return status(name);
  }

  async function stop(name) {
    const state = getState(name);
    clearStateTimers(state);
    state.generation++;
    const child = state.child;
    state.child = null;
    state.status = "stopping";
    if (!child) {
      state.status = "stopped";
      return status(name);
    }
    await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(forceTimer);
        resolve();
      };
      child.once("exit", finish);
      const forceTimer = setTimeout(() => {
        child.kill("SIGKILL");
        finish();
      }, 10_000);
      child.kill("SIGTERM");
    });
    state.status = "stopped";
    return status(name);
  }

  function restart(name) {
    const state = getState(name);
    return stop(name).then(() => {
      state.restartCount = 0;
      launch(state);
      return status(name);
    });
  }

  function startAll() {
    for (const name of states.keys()) start(name);
    return status();
  }

  async function stopAll() {
    shuttingDown = true;
    await Promise.all([...states.keys()].map(name => stop(name)));
    return status();
  }

  function status(name) {
    if (name) {
      const state = getState(name);
      return {
        name: state.name,
        status: state.status,
        running: Boolean(state.child),
        restartCount: state.restartCount,
        restartLimit: maxRestarts,
        restartScheduled: Boolean(state.restartTimer)
      };
    }
    return [...states.keys()].map(key => status(key));
  }

  return { start, stop, restart, startAll, stopAll, status };
}

module.exports = { createServiceManager, SERVICE_SCRIPTS };
