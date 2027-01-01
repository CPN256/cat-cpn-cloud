const { createServiceManager } = require("./ops/serviceManager");

const serviceManager = createServiceManager();

async function main() {
  serviceManager.startAll();
  const stop = signal => {
    console.log(`CAT CPN Service Manager received ${signal}; stopping services`);
    serviceManager.stopAll().finally(() => process.exit(0));
  };
  process.once("SIGINT", () => stop("SIGINT"));
  process.once("SIGTERM", () => stop("SIGTERM"));
}

if (require.main === module) {
  main().catch(error => {
    console.error("CAT CPN Service Manager failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { serviceManager };
