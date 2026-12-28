const express = require("express");
const WebSocket = require("ws");
const path = require("path");
const app = express();
app.use(express.json({limit:"32kb"}));
const PORT = process.env.PORT || 3000;
const DEFAULT_SYMBOL = process.env.DERIV_SYMBOL || "1HZ100V";
const APP_ID = process.env.DERIV_APP_ID || "1089";
const MAX_TICKS = 5000;
const ALLOWED_SYMBOLS = new Set(["1HZ100V","R_100","1HZ50V","R_50","1HZ25V","R_25"]);
let symbol = DEFAULT_SYMBOL;
let ticks = [];
let connected = false;
let lastError = "";
let lastTickAt = null;
let ws = null;
let reconnectTimer = null;
let manuallyStopped = false;
let generation = 0;
function digitFromQuote(quote, pipSize) {
  const q = String(quote);
  const inferred = q.includes(".") ? q.split(".")[1].length : 0;
  const decimals = Number.isInteger(pipSize) && pipSize >= 0 && pipSize <= 8 ? pipSize : inferred;
  const fixed = Number(quote).toFixed(decimals);
  const digits = fixed.replace(/\D/g, "");
  return digits.length ? Number(digits[digits.length - 1]) : null;
}
function stopSocket() {
  clearTimeout(reconnectTimer); reconnectTimer = null;
  if (ws) { const old = ws; ws = null; try { old.removeAllListeners(); old.close(); } catch (_) {} }
  connected = false;
}
function connectDeriv() {
  clearTimeout(reconnectTimer);
  if (manuallyStopped) return;
  stopSocket();
  const myGeneration = ++generation;
  try {
    const candidate = new WebSocket(`wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(APP_ID)}`);
    ws = candidate;
    candidate.on("open", () => {
      if (myGeneration !== generation) return;
      connected = true; lastError = "";
      candidate.send(JSON.stringify({ ticks: symbol, subscribe: 1 }));
    });
    candidate.on("message", raw => {
      if (myGeneration !== generation) return;
      let msg; try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
      if (msg.error) { lastError = `${msg.error.code || "Deriv error"}: ${msg.error.message || "API error"}`; return; }
      if (msg.msg_type === "tick" && msg.tick) {
        const quote = String(msg.tick.quote);
        const digit = digitFromQuote(msg.tick.quote, msg.tick.pip_size);
        if (!Number.isInteger(digit) || digit < 0 || digit > 9) return;
        const item = { epoch: Number(msg.tick.epoch) || Math.floor(Date.now()/1000), quote, digit, symbol: msg.tick.symbol || symbol };
        ticks.push(item); if (ticks.length > MAX_TICKS) ticks = ticks.slice(-MAX_TICKS);
        lastTickAt = Date.now();
      }
    });
    candidate.on("close", (code, reason) => {
      if (myGeneration !== generation) return;
      connected = false; ws = null;
      if (!manuallyStopped) { lastError = `WebSocket closed (${code}${reason?.length ? ": "+reason.toString() : ""})`; reconnectTimer = setTimeout(connectDeriv, 3000); }
    });
    candidate.on("error", err => {
      if (myGeneration !== generation) return;
      connected = false; lastError = err?.message || "WebSocket connection error";
      try { candidate.close(); } catch (_) {}
    });
  } catch (e) {
    connected = false; lastError = e.message || "Could not connect";
    if (!manuallyStopped) reconnectTimer = setTimeout(connectDeriv, 5000);
  }
}
function switchMarket(next) {
  if (!ALLOWED_SYMBOLS.has(next)) return false;
  symbol = next; ticks = []; lastTickAt = null; lastError = ""; manuallyStopped = false; stopSocket(); connectDeriv(); return true;
}
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/api/status", (_req, res) => res.json({ connected, symbol, count: ticks.length, latest: ticks.length ? ticks[ticks.length - 1] : null, lastTickAt, error: lastError, manuallyStopped }));
app.get("/api/ticks", (req, res) => { const limit = Math.min(MAX_TICKS, Math.max(1, Number(req.query.limit) || 500)); res.json({ symbol, count: ticks.length, ticks: ticks.slice(-limit) }); });
app.post("/api/market", (req, res) => { const next = String(req.body?.symbol || ""); if (!switchMarket(next)) return res.status(400).json({ error: "Unsupported market" }); res.json({ ok: true, symbol }); });
app.post("/api/connect", (_req, res) => { manuallyStopped = false; if (!connected) connectDeriv(); res.json({ ok: true, connecting: !connected, symbol }); });
app.post("/api/disconnect", (_req, res) => { manuallyStopped = true; generation++; stopSocket(); res.json({ ok: true, connected: false, symbol }); });
app.get("/health", (_req, res) => res.json({ ok: true }));
connectDeriv();
app.listen(PORT, "0.0.0.0", () => console.log(`Deriv combined digit analyzer listening on ${PORT}; symbol=${symbol}`));
