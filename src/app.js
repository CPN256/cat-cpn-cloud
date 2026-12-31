const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { register, login, getUser } = require("./services/authService");
const { requireAuth } = require("./middleware/requireAuth");
const databaseService = require("./services/databaseService");
const { persistentStorageAvailable } = require("./services/engineRuntime");

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : false }));
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false });

app.get("/api/health", (_req, res) => {
  const persistent = persistentStorageAvailable();
  res.json({
    ok: true,
    service: "CAT CPN CLOUD",
    server: "running",
    database: persistent ? "CAT CPN engine (persistent server required)" : "persistent database server required",
    storageMode: persistent ? "local persistent disk expected" : "serverless ephemeral disk blocked",
    authentication: process.env.JWT_SECRET ? "configured" : "needs_configuration",
    objectStorage: process.env.OBJECT_STORAGE_CONFIGURED === "true" ? "configured" : "not_configured",
    timestamp: new Date().toISOString()
  });
});
app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  try { res.status(201).json(await register(req.body || {})); }
  catch (error) { next(error); }
});
app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try { res.json(await login(req.body || {})); }
  catch (error) { next(error); }
});
app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getUser(req.user.sub);
    if (!user) return res.status(401).json({ error: "Account no longer exists" });
    res.json({ user });
  } catch (error) { next(error); }
});
app.post("/api/databases", requireAuth, async (req, res, next) => {
  try {
    const database = await databaseService.createDatabase({ ownerId: req.user.sub, name: req.body?.name, description: req.body?.description });
    res.status(201).json({ database });
  } catch (error) { next(error); }
});
app.get("/api/databases", requireAuth, async (req, res, next) => {
  try { res.json({ databases: await databaseService.listDatabases(req.user.sub) }); }
  catch (error) { next(error); }
});
app.post("/api/databases/:databaseId/collections/:collection/records", requireAuth, async (req, res, next) => {
  try {
    const record = await databaseService.addRecord({ ownerId: req.user.sub, databaseId: req.params.databaseId, collection: req.params.collection, record: req.body?.record, createdBy: req.user.sub });
    res.status(201).json({ record });
  } catch (error) { next(error); }
});
app.get("/api/databases/:databaseId/collections/:collection/records", requireAuth, async (req, res, next) => {
  try {
    const records = await databaseService.listRecords({ ownerId: req.user.sub, databaseId: req.params.databaseId, collection: req.params.collection, limit: req.query.limit });
    res.json({ records });
  } catch (error) { next(error); }
});
app.get("/api/info", (_req, res) => res.json({
  name: "CAT CPN CLOUD",
  version: "0.3.0",
  services: ["server-api", "account-authentication", "cat-cpn-database-engine", "cloud-storage-foundation"]
}));
app.get("/", (_req, res) => res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CAT CPN CLOUD</title><style>
:root{color-scheme:dark;font-family:system-ui;background:#07110d;color:#e9f5ee}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
main{width:min(680px,100%);background:#102019;border:1px solid #244b37;border-radius:22px;padding:28px;box-sizing:border-box}
h1{margin:0;color:#9de4b5}p{color:#b8cbbf;line-height:1.6}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:24px}
article{background:#0a1711;border:1px solid #244b37;border-radius:14px;padding:16px}
small{color:#9bb5a4}strong{display:block;margin-top:8px}a{color:#9de4b5}
</style></head><body><main><small>CAT CPN TECHNOLOGY</small><h1>CAT CPN CLOUD</h1>
<p>Your cloud infrastructure foundation. CAT CPN's own database engine is being connected to persistent server storage.</p>
<div class="cards"><article><small>SERVER</small><strong id="server">Checking…</strong></article>
<article><small>DATABASE ENGINE</small><strong id="database">Checking…</strong></article>
<article><small>CLOUD STORAGE</small><strong id="storage">Checking…</strong></article></div>
<p><a href="/api/health">View service health</a> · <a href="/api/info">API information</a></p>
</main><script>
fetch('/api/health').then(r=>r.json()).then(d=>{
document.getElementById('server').textContent=d.server;
document.getElementById('database').textContent=d.database;
document.getElementById('storage').textContent=d.objectStorage;
}).catch(()=>{document.getElementById('server').textContent='Unavailable'});
</script></body></html>`));
app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use((err, _req, res, _next) => {
  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) console.error("Request error:", err.message);
  if (err.code === 11000) return res.status(409).json({ error: "An account or database with those details already exists" });
  res.status(status).json({ error: status >= 500 ? "Internal server error" : err.message });
});
module.exports = app;
