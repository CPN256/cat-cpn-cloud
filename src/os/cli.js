const { createServerOs } = require("./serverOs");

async function main() {
  const report = await createServerOs().snapshot();
  console.log(JSON.stringify(report, null, 2));
  if (report.summary.status !== "healthy") process.exitCode = 1;
}

if (require.main === module) {
  main().catch(error => {
    console.error("CAT CPN Server OS status check failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { main };
