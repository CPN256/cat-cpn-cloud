require("dotenv").config();
const { getEngine } = require("./services/engineRuntime");
const app = require("./app");
const PORT = Number(process.env.PORT) || 3000;
async function start() {
  await getEngine();
  app.listen(PORT, () => console.log(`CAT CPN CLOUD listening on port ${PORT}`));
}
if (require.main === module) start().catch(error => {
  console.error("CAT CPN Database Engine failed to start:", error.message);
  process.exitCode = 1;
});
module.exports = app;
