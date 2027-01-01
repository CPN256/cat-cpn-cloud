const path = require("node:path");
const { spawn } = require("node:child_process");

function createSupervisor(options = {}) {
  const spawnProcess = options.spawnProcess || spawn;
  const logger = options.logger || console;
  const script = path.join(__dirname, "..", "databaseServer.js");
  const maxRestarts = Number.isInteger(options.maxRestarts) ? options.maxRestarts : 5;
  const baseDelayMs = Number.isInteger(options.baseDelayMs) ? options.baseDelayMs : 1000;
  const maxDelayMs = Number.isInteger(options.maxDelayMs) ? options.maxDelayMs : 30_000;
  const stablePeriodMs = Number.isInteger(options.stablePeriodMs) ? options.stablePeriodMs : 60_000;
  const schedule = options.schedule || setTimeout;
  const cancel = options.cancel || clearTimeout;
  let child = null;
  let restartTimer = null;
  let stableTimer = null;
  let restartCount = 0;
  let stopping = false;
  let started = false;

  function clearTimers() {
    if (restartTimer) cancel(restartTimer);
    if (stableTimer) cancel(stableTimer);
    restartTimer = null;
    stableTimer = null;
  }

  function launch() {
    if (stopping) return;
    logger.info("CAT CPN supervisor: starting database server");
    let processHandle;
    try {
      processHandle = spawnProcess(process.execPath, [script], {
        cwd: path.join(__dirname, "..", ".."),
        env: { ...process.env },
        shell: false,
        windowsHide: true,
        stdio: "inherit"
      });
    } catch (error) {
      handleExit(null, 1, error);
      return;
    }
    child = processHandle;
    let handled = false;
    const finish = (code, signal, error) => {
      if (handled) return;
      handled = true;
      if (stableTimer) cancel(stableTimer);
      stableTimer = null;
      if (child === processHandle) child = null;
      handleExit(code, signal, error);
    };
    processHandle.once("error", error => finish(null, null, error));
    processHandle.once("exit", (code, signal) => finish(code, signal));
    stableTimer = schedule(() => {
      stableTimer = null;
      if (child === processHandle && !stopping) restartCount = 0;
    }, stablePeriodMs);
    stableTimer?.unref?.();
  }

  function handleExit(code, signal, error) {
    if (stopping) return;
    if (error) logger.error("CAT CPN database server failed to launch:", error.message);
    else logger.warn(`CAT CPN database server exited (code=${code}, signal=${signal || "none"})`);
    if (restartCount >= maxRestarts) {
      logger.error("CAT CPN supervisor stopped automatic recovery after reaching its restart limit");
      return;
    }
    const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** restartCount));
    restartCount++;
    logger.warn(`CAT CPN supervisor: restart ${restartCount}/${maxRestarts} scheduled in ${delay}ms`);
    restartTimer = schedule(() => {
      restartTimer = null;
      launch();
    }, delay);
    restartTimer?.unref?.();
  }

  function start() {
    if (started) return;
    started = true;
    stopping = false;
    launch();
  }

  async function stop() {
    stopping = true;
    clearTimers();
    const current = child;
    if (!current) return;
    await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(forceTimer);
        resolve();
      };
      current.once("exit", finish);
      const forceTimer = setTimeout(() => {
        if (child === current) current.kill("SIGKILL");
        finish();
      }, 10_000);
      current.kill("SIGTERM");
    });
    if (child === current) child = null;
  }

  function status() {
    return {
      running: Boolean(child),
      stopping,
      restartCount,
      restartLimit: maxRestarts,
      restartScheduled: Boolean(restartTimer)
    };
  }

  return { start, stop, status };
}

module.exports = { createSupervisor };
