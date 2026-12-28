const express = require("express");
const WebSocket = require("ws");

const app = express();
const PORT = process.env.PORT || 3000;
const SYMBOL = process.env.DERIV_SYMBOL || "1HZ100V";
const APP_ID = process.env.DERIV_APP_ID || "1089";
const MAX_TICKS = 5000;

let ticks = [];
let connected = false;
let lastError = "";
let lastTickAt = null;
let ws;
let reconnectTimer;

function connectDeriv() {
  clearTimeout(reconnectTimer);
  try {
    ws = new WebSocket(`wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(APP_ID)}`);
    ws.on("open", () => {
      connected = true;
      lastError = "";
      ws.send(JSON.stringify({ ticks: SYMBOL, subscribe: 1 }));
    });
    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.error) {
        lastError = msg.error.message || "Deriv API error";
        return;
      }
      if (msg.msg_type === "tick" && msg.tick) {
        const quote = String(msg.tick.quote);
        const digits = quote.replace(/\D/g, "");
        const digit = digits.length ? Number(digits[digits.length - 1]) : null;
        const item = {
          epoch: Number(msg.tick.epoch) || Math.floor(Date.now()/1000),
          quote,
          digit,
          symbol: msg.tick.symbol || SYMBOL
        };
        if (digit !== null && Number.isFinite(digit)) {
          ticks.push(item);
          if (ticks.length > MAX_TICKS) ticks = ticks.slice(-MAX_TICKS);
          lastTickAt = Date.now();
        }
      }
    });
    ws.on("close", () => {
      connected = false;
      reconnectTimer = setTimeout(connectDeriv, 3000);
    });
    ws.on("error", (e) => {
      connected = false;
      lastError = e.message || "WebSocket connection error";
      try { ws.close(); } catch {}
    });
  } catch (e) {
    connected = false;
    lastError = e.message || "Could not connect";
    reconnectTimer = setTimeout(connectDeriv, 5000);
  }
}
connectDeriv();

app.get("/", (_req, res) => res.type("html").send(INDEX_HTML));
app.get("/api/status", (_req, res) => {
  res.json({
    connected,
    symbol: SYMBOL,
    count: ticks.length,
    latest: ticks.length ? ticks[ticks.length - 1] : null,
    lastTickAt,
    error: lastError
  });
});
app.get("/api/ticks", (req, res) => {
  const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 500));
  res.json({ symbol: SYMBOL, count: ticks.length, ticks: ticks.slice(-limit) });
});
app.get("/health", (_req, res) => res.json({ ok: true }));

const INDEX_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Deriv Digit Statistics Lab</title>\n<style>\n:root{color-scheme:dark;--bg:#081426;--panel:#10213a;--gold:#e9bd68;--text:#f6f2e8;--muted:#aab8ca;--line:#2b405d}\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px system-ui,Arial,sans-serif}\nmain{max-width:760px;margin:auto;padding:18px}.brand{color:var(--gold);font-weight:800;letter-spacing:.08em}\nh1{font-size:1.65rem;margin:.4rem 0}p{color:var(--muted);line-height:1.45}.panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px;margin:14px 0}\n.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.pill{border:1px solid var(--line);padding:8px 11px;border-radius:999px;color:var(--muted);font-size:.9rem}\n.status{font-weight:700}.good{color:#8de0a6}.bad{color:#ff9999}.digit{font-size:4.4rem;font-weight:850;color:var(--gold);line-height:1.15;text-align:center}\nbutton,select{background:#172c48;color:var(--text);border:1px solid #47607e;border-radius:10px;padding:12px;font-size:1rem}\nbutton.primary{background:var(--gold);color:#101b2c;font-weight:800;border:0;flex:1}button:disabled{opacity:.45}\n.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.stat{background:#0a192d;border-radius:10px;padding:12px}.value{font-size:1.35rem;font-weight:750}.small{font-size:.85rem;color:var(--muted)}\n.bar{height:9px;background:#273b55;border-radius:99px;overflow:hidden}.bar span{display:block;height:100%;background:var(--gold)}\n@media(max-width:430px){main{padding:12px}.grid{grid-template-columns:1fr}.digit{font-size:3.8rem}}\n</style></head>\n<body><main>\n<div class=\"brand\">BOUNDLESS \u2022 STATISTICS LAB</div>\n<h1>Deriv Digit Analyzer</h1>\n<p>Manual, demo-only statistical monitor. It does not place trades or guarantee the next digit.</p>\n<div class=\"panel\">\n<div class=\"row\"><span id=\"status\" class=\"status bad\">Connecting\u2026</span><span class=\"pill\" id=\"market\">Market: \u2014</span><span class=\"pill\" id=\"count\">Ticks: 0</span></div>\n<p id=\"latest\">Waiting for live ticks\u2026</p>\n<div class=\"row\"><label for=\"history\">Sample size</label><select id=\"history\"><option value=\"100\">Last 100 ticks</option><option value=\"300\" selected>Last 300 ticks</option><option value=\"500\">Last 500 ticks</option><option value=\"1000\">Last 1000 ticks</option></select><button id=\"refresh\">Refresh</button></div>\n</div>\n<div class=\"panel\">\n<div class=\"small\" style=\"text-align:center\">STATISTICAL GUESS \u2014 NOT A RELIABLE FORECAST</div>\n<div class=\"digit\" id=\"pred\">\u2014</div>\n<p id=\"reason\" style=\"text-align:center\">Press the button when you're ready to review a new estimate.</p>\n<button id=\"analyze\" class=\"primary\">ANALYZE NEXT DIGIT</button>\n<div class=\"row\" style=\"margin-top:10px\"><button id=\"copy\">Copy digit</button><button id=\"reset\">Clear prediction</button><span class=\"pill\" id=\"timer\">30-second window: idle</span></div>\n</div>\n<div class=\"panel\"><h3>Recent sample statistics</h3><div class=\"grid\" id=\"stats\"></div><p class=\"small\">Digits are normally close to 10% each in a fair last-digit process. A frequent digit in the recent sample does not mean it is more likely on the next tick.</p></div>\n<div class=\"panel\"><h3>Digit frequencies</h3><div id=\"freq\"></div></div>\n<p class=\"small\">Tick history is held in the server's memory and can be lost when the free host sleeps or restarts. The browser can close while the server is awake, but free hosting is not guaranteed to collect ticks continuously. Use demo mode only.</p>\n</main>\n<script>\nlet sample=[], prediction=null, timerId=null, deadline=0;\nconst $=id=>document.getElementById(id);\nasync function load(){\n try{\n  const [s,t]=await Promise.all([fetch('/api/status').then(r=>r.json()),fetch('/api/ticks?limit='+$('history').value).then(r=>r.json())]);\n  sample=t.ticks||[];\n  $('status').textContent=s.connected?'\u25cf Connected':'\u25cf Disconnected';\n  $('status').className='status '+(s.connected?'good':'bad');\n  $('market').textContent='Market: '+(s.symbol||'\u2014');\n  $('count').textContent='Ticks: '+s.count;\n  $('latest').textContent=s.latest?`Latest quote: ${s.latest.quote} \u2022 last digit: ${s.latest.digit}`:(s.error||'Waiting for live ticks\u2026');\n  drawStats();\n }catch(e){$('status').textContent='\u25cf Server unavailable';$('status').className='status bad';}\n}\nfunction drawStats(){\n const ds=sample.map(x=>Number(x.digit)).filter(x=>x>=0&&x<=9), n=ds.length;\n const counts=Array(10).fill(0);ds.forEach(d=>counts[d]++);\n const mode=Math.max(...counts), expected=n/10;\n $('stats').innerHTML=`<div class=\"stat\"><div class=\"small\">Sample size</div><div class=\"value\">${n}</div></div><div class=\"stat\"><div class=\"small\">Expected per digit at 10%</div><div class=\"value\">${expected.toFixed(1)}</div></div><div class=\"stat\"><div class=\"small\">Most frequent count</div><div class=\"value\">${mode}</div></div><div class=\"stat\"><div class=\"small\">Baseline hit rate</div><div class=\"value\">10%</div></div>`;\n $('freq').innerHTML=counts.map((c,d)=>`<div style=\"margin:9px 0\"><div class=\"row\" style=\"justify-content:space-between\"><span>Digit ${d}</span><span>${c} (${n?(100*c/n).toFixed(1):'0.0'}%)</span></div><div class=\"bar\"><span style=\"width:${n?100*c/n:0}%\"></span></div></div>`).join('');\n}\n$('analyze').onclick=()=>{\n if(sample.length<30){$('reason').textContent='Waiting for at least 30 ticks before estimating.';return}\n const ds=sample.map(x=>Number(x.digit)).filter(x=>x>=0&&x<=9), c=Array(10).fill(0);\n ds.forEach(d=>c[d]++);\n // Laplace-smoothed frequency estimate: descriptive only, not evidence of predictive edge.\n const sm=c.map(x=>(x+1)/(ds.length+10));\n prediction=sm.indexOf(Math.max(...sm));\n $('pred').textContent=prediction;\n $('reason').textContent=`Digit ${prediction} has the highest smoothed frequency in the selected recent sample (${(100*sm[prediction]).toFixed(1)}% estimated sample frequency). This is not a validated next-tick prediction.`;\n deadline=Date.now()+30000; clearInterval(timerId);\n function tick(){const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('timer').textContent=left?`30-second window: ${left}s remaining`:'30-second window: expired';if(!left)clearInterval(timerId)}\n tick();timerId=setInterval(tick,250);\n};\n$('copy').onclick=async()=>{if(prediction===null)return;try{await navigator.clipboard.writeText(String(prediction));$('copy').textContent='Copied';setTimeout(()=>$('copy').textContent='Copy digit',1500)}catch{$('reason').textContent='Predicted digit: '+prediction+' (select and copy it manually).'}};\n$('reset').onclick=()=>{prediction=null;$('pred').textContent='\u2014';$('reason').textContent='Press the button when ready.';$('timer').textContent='30-second window: idle';clearInterval(timerId)};\n$('refresh').onclick=load;$('history').onchange=load;load();setInterval(load,2000);\n</script></body></html>";

app.listen(PORT, "0.0.0.0", () => console.log(`Deriv tick collector listening on ${PORT}`));
