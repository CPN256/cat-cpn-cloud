const { createSupervisor } = require("./ops/supervisor");

const supervisor = createSupervisor();

async function main() {
  supervisor.start();
  const stop = signal => {
    console.log(`CAT CPN supervisor received ${signal}`);
    supervisor.stop().finally(() => process.exit(0));
  };
  process.once("SIGINT", () => stop("SIGINT"));
  process.once("SIGTERM", () => stop("SIGTERM"));
}

if (require.main === module) main().catch(error => {
  console.error("CAT CPN supervisor failed:", error.message);
  process.exitCode = 1;
});

module.exports = { supervisor };
