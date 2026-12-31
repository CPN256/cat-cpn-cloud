const { CatDatabaseEngine } = require("../engine/storageEngine");
const engine = new CatDatabaseEngine();
const SYSTEM_DATABASE_ID = "cat-cpn-system";
const SYSTEM_OWNER_ID = "cat-cpn-internal";
let initialization;
function persistentStorageAvailable() {
  return process.env.VERCEL !== "1" && process.env.AWS_LAMBDA_FUNCTION_NAME === undefined;
}
async function getEngine() {
  if (!persistentStorageAvailable()) {
    const error = new Error("Persistent CAT CPN database storage is not available in this serverless runtime. Connect the API gateway to the CAT CPN Database Server.");
    error.status = 503;
    error.code = "PERSISTENT_STORAGE_REQUIRED";
    throw error;
  }
  if (!initialization) {
    initialization = (async () => {
      await engine.init();
      try {
        await engine.createDatabase({ id: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, name: "CAT CPN System" });
      } catch (error) {
        if (error.status !== 409) throw error;
        await engine.verifyOwner(SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID);
      }
      return engine;
    })().catch(error => { initialization = null; throw error; });
  }
  return initialization;
}
module.exports = { getEngine, persistentStorageAvailable, SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID };
