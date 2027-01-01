const path = require("node:path");
const { CatStorageEngine } = require("../storage/storageEngine");

let instance;
async function getStorage() {
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const error = new Error("CAT CPN Storage API needs a persistent disk host; serverless temporary disks are disabled");
    error.status = 503;
    throw error;
  }
  if (!instance) {
    instance = new CatStorageEngine({
      dataDir: process.env.CAT_STORAGE_PATH || path.join(process.cwd(), "cat-data", "storage")
    }).init().catch(error => { instance = null; throw error; });
  }
  return instance;
}
module.exports = { getStorage };
