require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : false }));
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/api/health", (_req, res) => {
  const dbStates = ["disconnected", "connected", "connecting", "disconnecting"];
  const database = dbStates[mongoose.connection.readyState] || "unknown";
  res.status(200).json({
    ok: true,
    service: "CAT CPN CLOUD",
    server: "running",
    database,
    objectStorage: process.env.OBJECT_STORAGE_CONFIGURED === "true" ? "configured" : "not_configured",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/info", (_req, res) => {
  res.json({
    name: "CAT CPN CLOUD",
    version: "0.1.0",
    services: ["server-api", "database-connectivity", "cloud-storage-foundation"]
  });
});

app.get("/", (_req, res) => {
  res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CAT CPN CLOUD</title><style>
:root{color-scheme:dark;font-family:system-ui;background:#07110d;color:#e9f5ee}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
main{width:min(680px,100%);background:#102019;border:1px solid #244b37;border-radius:22px;padding:28px;box-sizing:border-box}
h1{margin:0;color:#9de4b5}p{color:#b8cbbf;line-height:1.6}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:24px}
article{background:#0a1711;border:1px solid #244b37;border-radius:14px;padding:16px}
small{color:#9bb5a4}strong{display:block;margin-top:8px}
a{color:#9de4b5}
</style></head><body><main><small>CAT CPN TECHNOLOGY</small><h1>CAT CPN CLOUD</h1>
<p>Your cloud infrastructure foundation. Server, database and storage services are being assembled.</p>
<div class="cards"><article><small>SERVER</small><strong id="server">Checking…</strong></article>
<article><small>DATABASE</small><strong id="database">Checking…</strong></article>
<article><small>CLOUD STORAGE</small><strong id="storage">Checking…</strong></article></div>
<p><a href="/api/health">View service health</a> · <a href="/api/info">API information</a></p>
</main><script>
fetch('/api/health').then(r=>r.json()).then(d=>{
document.getElementById('server').textContent=d.server;
document.getElementById('database').textContent=d.database;
document.getElementById('storage').textContent=d.objectStorage;
}).catch(()=>{document.getElementById('server').textContent='Unavailable'});
</script></body></html>`);
});

app.use((req, res) => res.status(404).json({ error: "Route not found" }));
app.use((err, _req, res, _next) => {
  console.error("Request error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  if (process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
      console.log("MongoDB connected");
    } catch (error) {
      console.error("MongoDB connection failed:", error.message);
    }
  } else {
    console.warn("MONGODB_URI is not configured; API will run without database connectivity.");
  }

  app.listen(PORT, () => console.log(`CAT CPN CLOUD listening on port ${PORT}`));
}

start();
