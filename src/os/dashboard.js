function renderDashboard() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CAT CPN CLOUD · Server Dashboard</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,sans-serif;background:#07110d;color:#e9f5ee}
*{box-sizing:border-box}body{margin:0;padding:24px;max-width:1100px;margin-inline:auto}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
h1{color:#9de4b5;margin:4px 0}p,.muted{color:#9bb5a4}.panel,.tile{background:#102019;border:1px solid #244b37;border-radius:16px;padding:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:18px 0}
.value{font-size:1.45rem;font-weight:700;margin-top:8px;overflow-wrap:anywhere}
input,button{font:inherit;border-radius:10px;padding:12px;border:1px solid #386449;background:#0a1711;color:#e9f5ee}
button{background:#174c30;cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}
#auth{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}#token{flex:1;min-width:200px}
.service{display:flex;justify-content:space-between;gap:12px;padding:13px 0;border-bottom:1px solid #244b37}
.status{color:#9de4b5;font-weight:700}.bad{color:#ffb4a9}
small{color:#9bb5a4}.foot{margin-top:24px;font-size:.9rem}
</style></head><body>
<header><div><small>CAT CPN TECHNOLOGY</small><h1>Server Dashboard</h1><p>Live host and service monitoring</p></div><button id="refresh" disabled>Refresh</button></header>
<section class="panel"><strong>Administrator access</strong><p>Enter the server dashboard token configured by the server administrator. It is held only in this page's memory.</p>
<div id="auth"><input id="token" type="password" autocomplete="off" placeholder="CAT CPN admin token"><button id="connect">Connect</button></div><p id="message" role="status">Dashboard locked.</p></section>
<div class="grid">
<div class="tile"><small>HOST CPU</small><div class="value" id="cpu">—</div></div>
<div class="tile"><small>SYSTEM MEMORY FREE</small><div class="value" id="memory">—</div></div>
<div class="tile"><small>DISK AVAILABLE</small><div class="value" id="disk">—</div></div>
<div class="tile"><small>NODE PROCESS UPTIME</small><div class="value" id="uptime">—</div></div>
</div>
<section class="panel"><strong>Managed services</strong><div id="services" class="muted">Connect to load service status.</div></section>
<p class="foot">Monitoring only. Service start, stop and restart controls will be enabled when the persistent-host control agent is installed and secured.</p>
<script>
let adminToken="";
const el=id=>document.getElementById(id);
const fmt=n=>{if(!Number.isFinite(n))return "Unavailable";const units=["B","KB","MB","GB","TB"];let i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}return n.toFixed(1)+" "+units[i]};
const duration=s=>{s=Math.max(0,Math.floor(s||0));const d=Math.floor(s/86400);const h=Math.floor(s%86400/3600);const m=Math.floor(s%3600/60);return (d?d+"d ":"")+h+"h "+m+"m"};
async function load(){if(!adminToken)return;el("message").textContent="Loading…";try{const r=await fetch("/api/os/status",{headers:{"x-cat-admin-token":adminToken},cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Access denied");const rt=d.runtime;el("cpu").textContent=rt.process.cpuPercent+"%";el("memory").textContent=fmt(rt.system.memory.freeBytes)+" free";el("disk").textContent=rt.disk.available?fmt(rt.disk.availableBytes):"Unavailable";el("uptime").textContent=duration(rt.process.uptimeSeconds);el("services").innerHTML="";for(const s of d.services){const row=document.createElement("div");row.className="service";const name=document.createElement("span");name.textContent=s.name;const status=document.createElement("span");status.className="status"+(s.status==="online"?"":" bad");status.textContent=s.status;row.append(name,status);el("services").append(row)}el("message").textContent="Connected · "+d.summary.status+" · updated "+new Date(d.generatedAt).toLocaleTimeString();el("refresh").disabled=false}catch(e){adminToken="";el("message").textContent=e.message;el("refresh").disabled=true}}
el("connect").addEventListener("click",()=>{adminToken=el("token").value.trim();el("token").value="";load()});el("refresh").addEventListener("click",load);
</script></body></html>`;
}
module.exports = { renderDashboard };
