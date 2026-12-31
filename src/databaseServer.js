const express = require("express");
const helmet = require("helmet");
const crypto = require("node:crypto");
const { CatDatabaseEngine } = require("./engine/storageEngine");

const app = express();
const secret = process.env.CAT_ENGINE_SHARED_SECRET || "";
const engine = new CatDatabaseEngine();
const SYSTEM_DATABASE_ID = "cat-cpn-system";
const SYSTEM_OWNER_ID = "cat-cpn-internal";
app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "300kb", verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); } }));

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function authenticate(req, res, next) {
  if (secret.length < 32) return res.status(503).json({ error: "Engine service authentication is not configured" });
  const timestamp = req.get("x-cat-timestamp") || "";
  const supplied = req.get("x-cat-signature") || "";
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 60_000) return res.status(401).json({ error: "Request timestamp is invalid or expired" });
  const expected = crypto.createHmac("sha256", secret).update(timestamp).update(".").update(req.rawBody || Buffer.alloc(0)).digest("hex");
  if (!safeEqual(supplied, expected)) return res.status(401).json({ error: "Request signature is invalid" });
  next();
}
app.get("/health", (_req, res) => res.json({ ok: true, service: "CAT CPN Database Server", engine: "CAT-CPN-DB/0.1" }));
app.post("/internal/execute", authenticate, async (req, res) => {
  try {
    const { operation, args } = req.body || {};
    if (!args || typeof args !== "object" || Array.isArray(args)) return res.status(400).json({ error: "Invalid operation arguments" });
    let result;
    switch (operation) {
      case "createDatabase": result = await engine.createDatabase(args); break;
      case "verifyOwner": result = await engine.verifyOwner(args.databaseId, args.ownerId); break;
      case "insert": result = await engine.insert(args); break;
      case "find": result = await engine.find(args); break;
      case "update": result = await engine.update(args); break;
      case "delete": result = await engine.delete(args); break;
      case "createIndex": result = await engine.createIndex(args); break;
      default: return res.status(400).json({ error: "Unsupported engine operation" });
    }
    res.json({ result });
  } catch (error) {
    res.status(Number.isInteger(error.status) ? error.status : 400).json({ error: error.message });
  }
});
const port = Number(process.env.PORT) || 3100;
async function start() {
  if (secret.length < 32) throw new Error("Set CAT_ENGINE_SHARED_SECRET to a private random value of at least 32 characters");
  await engine.init();
  try {
    await engine.createDatabase({ id: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, name: "CAT CPN System" });
  } catch (error) {
    if (error.status !== 409) throw error;
    await engine.verifyOwner(SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID);
  }
  app.listen(port, () => console.log("CAT CPN Database Server listening on port " + port));
}
if (require.main === module) start().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = app;
