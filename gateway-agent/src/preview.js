/**
 * LOCAL SIMULATOR PREVIEW — http://127.0.0.1:<GATEWAY_PREVIEW_PORT>
 * Shows what the MOCK controller currently holds, drawn as a dot-matrix scrolling board, with a
 * permanent "SIMULATED" label. Read-only (no buttons that change anything), bound to localhost
 * only, and it shows no secrets. It is NOT a picture of the physical LED board.
 */
import http from 'node:http';

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CampusConnect gateway — SIMULATOR</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a}
header{background:#0b1f4b;color:#fff;padding:14px 20px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.badge{background:#7c3aed;color:#fff;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;letter-spacing:.04em}
main{max-width:1000px;margin:0 auto;padding:20px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:16px}
canvas{width:100%;image-rendering:pixelated;background:#050505;border-radius:6px}
.muted{color:#64748b;font-size:13px}.ok{color:#047857}.bad{color:#b91c1c}
ul{padding-left:18px;margin:6px 0}li{font-size:13px;margin:2px 0}
</style></head><body>
<header><strong>CampusConnect LED gateway</strong><span class="badge">SIMULATED CONTROLLER — NOT THE PHYSICAL BOARD</span><span id="conn" class="muted"></span></header>
<main><div id="screens"></div><div class="card"><strong>Recent gateway events</strong><ul id="events"></ul></div>
<p class="muted">This page shows the mock adapter's in-memory program. Physical delivery requires a documented controller adapter.</p></main>
<script>
const COLORS={red:'#ff2a1a',green:'#21d36b',yellow:'#ffd400',amber:'#ffaa00',blue:'#2f6bff',white:'#ffffff'};
const boards={};const bitmaps={};
// Rasterise the text once with the browser's font, then sample it as LED dots.
function bitmap(text,H){const key=H+'|'+text;if(bitmaps[key])return bitmaps[key];const fs=Math.max(6,Math.floor(H*0.8));
const m=document.createElement('canvas').getContext('2d');m.font='bold '+fs+'px sans-serif';const w=Math.ceil(m.measureText(text).width)+2;
const c=document.createElement('canvas');c.width=w;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.font='bold '+fs+'px sans-serif';x.textBaseline='middle';x.fillText(text,1,H/2+1);
const d=x.getImageData(0,0,w,H).data;const on=new Uint8Array(w*H);for(let i=0;i<w*H;i++)on[i]=d[i*4+3]>110?1:0;return(bitmaps[key]={w,on});}
function draw(id,s,off){const c=document.getElementById('c-'+id);if(!c)return;const W=s.widthPx,H=s.heightPx,P=5;c.width=W*P;c.height=H*P;const x=c.getContext('2d');x.fillStyle='#050505';x.fillRect(0,0,c.width,c.height);
const text=s.current?s.current.text:'(no program)';const col=COLORS[(s.current&&s.current.color)||'red']||'#ff2a1a';const b=bitmap(text,H);
const scroll=s.current&&s.current.effect==='scroll_left';const start=scroll?W-(off%(b.w+W)):0;
for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const bx=xx-start;const lit=bx>=0&&bx<b.w&&b.on[y*b.w+bx];x.fillStyle=lit?col:'#1c0808';x.beginPath();x.arc(xx*P+P/2,y*P+P/2,P*0.38,0,6.3);x.fill();}}
let off=0;setInterval(()=>{off+=1;for(const id in boards)draw(id,boards[id],off);},60);
async function load(){try{const s=await (await fetch('/state.json',{cache:'no-store'})).json();
document.getElementById('conn').innerHTML=s.connected?'<span class="ok">Backend connected</span>':'<span class="bad">Backend NOT connected'+(s.lastError?': '+s.lastError.replace(/</g,''):'')+'</span>';
const wrap=document.getElementById('screens');wrap.innerHTML='';
for(const sc of s.screens){boards[sc.screenId]=sc;const d=document.createElement('div');d.className='card';
const cur=sc.current?('Current program: “'+sc.current.text.replace(/</g,'&lt;')+'” · '+(sc.current.effect||'')+' · speed '+sc.current.speed+' · received '+sc.current.at):'No program received yet';
d.innerHTML='<strong>'+(sc.label||sc.screenId).replace(/</g,'')+'</strong> <span class="badge">'+(sc.simulated?'SIMULATED':'REAL ADAPTER')+'</span><div class="muted">'+sc.widthPx+'×'+sc.heightPx+' px · '+String(sc.colorMode||'').replace('_',' ')+' · mock mode: '+sc.mode+'</div><canvas id="c-'+sc.screenId+'"></canvas><div class="muted">'+cur+'</div>';wrap.appendChild(d);}
if(!s.screens.length)wrap.innerHTML='<div class="card">No screens are configured in controllers.json.</div>';
document.getElementById('events').innerHTML=s.events.map(e=>'<li>'+e.at.slice(11,19)+' — '+String(e.text).replace(/</g,'&lt;')+'</li>').join('')||'<li class="muted">No events yet</li>';
}catch(e){document.getElementById('conn').textContent='Preview cannot reach the gateway agent';}}
load();setInterval(load,2000);
</script></body></html>`;

export function startPreview(agent, { port, host = '127.0.0.1', logger }) {
  if (!port) return null;
  const server = http.createServer((req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'" };
    if (req.method !== 'GET') {
      res.writeHead(405, headers);
      return res.end();
    }
    if (req.url === '/state.json') {
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ simulatedPreview: true, ...agent.status() }));
    }
    if (req.url === '/' || req.url === '/index.html') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    res.writeHead(404, headers);
    return res.end();
  });
  server.listen(port, host, () => logger?.info(`Simulator preview on http://${host}:${port} (local only)`));
  server.on('error', (err) => logger?.warn(`Simulator preview not started: ${err.message}`));
  return server;
}
