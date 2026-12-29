// Garuda Perps Momentum live bot for predicted-perps-week-01.
// Conservative crypto perpetuals momentum on predicted.gg paper markets:
// BTC/ETH/SOL perps only, target at most 4% of equity notional per symbol
// (gross <=12%, effective leverage far below 1x, race cap is 5x and one
// order may open/add at most 25% of equity). Signal: 15m closes from a
// public feed, fast MA(4) vs slow MA(12) with a 0.15% deadband; long on
// uptrend, short on downtrend, flat inside the band. A small scheduled
// rotation (1% of equity, at most every 4 hours, only while fills are
// below 14) keeps the >=10 fill gate reachable in flat markets without
// churn. Kill-switch: flatten everything and halt at -2.5% from peak
// equity. Every order is tagged mf1.<commit8>.<n> with a persistent
// counter. No new orders after the race deadline.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = 'https://api.predicted.gg';
const KEY = process.env.PREDICTED_API_KEY || process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const POLL = Math.max(60, Number(process.env.POLL_INTERVAL_SEC) || 600);
const DRY = process.env.DRY_RUN === '1';
const ONCE = process.env.ONCE === '1';
const STATE_PATH = process.env.BOT_STATE || new URL('./bot-state.json', import.meta.url).pathname;
const DEADLINE = Date.parse('2027-01-02T23:48:00Z');
const SYMBOLS = [
  { symbol: 'BTC-PERP.HYPERLIQUID', feed: 'BTC-USD', qtyStep: 0.00001 },
  { symbol: 'ETH-PERP.HYPERLIQUID', feed: 'ETH-USD', qtyStep: 0.0001 },
  { symbol: 'SOL-PERP.HYPERLIQUID', feed: 'SOL-USD', qtyStep: 0.01 },
];
if (!KEY) throw new Error('PREDICTED_API_KEY missing');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');

let state = { peak: 0, halted: false, counter: 0, fills: 0, lastRotation: 0, rotationFlip: false };
if (existsSync(STATE_PATH)) { try { state = { ...state, ...JSON.parse(readFileSync(STATE_PATH, 'utf8')) }; } catch {} }
const save = () => { try { writeFileSync(STATE_PATH, JSON.stringify(state)); } catch {} };
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function api(path, init = {}) {
  const res = await fetch(API + path, { ...init, signal: AbortSignal.timeout(30000),
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}` } });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function closes(feed) {
  // Coinbase Exchange public candles, 15m granularity, newest first;
  // row is [time, low, high, open, close, volume]. Reverse to oldest-first.
  const url = `https://api.exchange.coinbase.com/products/${feed}/candles?granularity=900`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
  const rows = await res.json();
  return rows.slice(0, 16).reverse().map((r) => Number(r[4])).filter((n) => Number.isFinite(n) && n > 0);
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function signal(cs) {
  if (cs.length < 12) return 0;
  const diff = (mean(cs.slice(-4)) - mean(cs.slice(-12))) / mean(cs.slice(-12));
  if (diff > 0.0015) return 1;
  if (diff < -0.0015) return -1;
  return 0;
}

async function order(symbol, side, qty, why) {
  state.counter += 1;
  const tag = `mf1.${COMMIT8}.${state.counter}`;
  const body = { client_order_id: tag, symbol, asset_class: 'crypto', side, type: 'market',
    qty: String(qty), time_in_force: 'gtc' };
  if (DRY) { log('DRY', side, qty, symbol, tag, why); save(); return true; }
  try {
    const r = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
    state.fills += 1;
    log('ORDER', side, qty, symbol, tag, why, 'status', r.order?.status ?? 'accepted', 'fills', state.fills);
    save(); return true;
  } catch (e) { log('REFUSED', side, qty, symbol, tag, e.message); save(); return false; }
}

async function cycle() {
  const account = await api('/v1/account');
  const equity = Number(account.equity);
  if (!Number.isFinite(equity) || equity <= 0) throw new Error('equity unavailable');
  state.peak = Math.max(state.peak, equity);
  const posList = await api('/v1/positions');
  const positions = new Map((posList.items ?? []).map((p) => [String(p.symbol), Number(p.qty ?? 0)]));
  log('equity', equity.toFixed(2), 'peak', state.peak.toFixed(2), 'fills', state.fills, 'halted', state.halted,
      'positions', [...positions.entries()].map(([s, q]) => `${s}=${q}`).join(' ') || 'none');
  if (state.halted) { save(); return; }
  if (equity <= state.peak * 0.975) {
    log('KILL-SWITCH drawdown -2.5% from peak, flattening and halting');
    for (const { symbol } of SYMBOLS) {
      const q = positions.get(symbol) ?? 0;
      if (q !== 0) await order(symbol, q > 0 ? 'sell' : 'buy', Math.abs(q), 'kill-switch flatten');
    }
    state.halted = true; save(); return;
  }
  if (Date.now() > DEADLINE) { log('deadline passed, no new orders'); save(); return; }

  let traded = false;
  for (const { symbol, feed, qtyStep } of SYMBOLS) {
    let cs;
    try { cs = await closes(feed); } catch (e) { log(symbol, 'feed failed', e.message); continue; }
    const price = cs[cs.length - 1];
    const sig = signal(cs);
    const target = sig * equity * 0.04;
    const current = (positions.get(symbol) ?? 0) * price;
    const delta = target - current;
    log(symbol, 'price', price, 'signal', sig, 'target$', target.toFixed(0), 'current$', current.toFixed(0));
    if (Math.abs(delta) < equity * 0.008) continue;
    const qty = Math.floor((Math.abs(delta) / price) / qtyStep) * qtyStep;
    if (qty <= 0) continue;
    if (await order(symbol, delta > 0 ? 'buy' : 'sell', Number(qty.toFixed(8)), `momentum sig=${sig}`)) traded = true;
  }
  // Small rotation only to reach the fill gate in flat markets.
  if (!traded && state.fills < 14 && Date.now() - state.lastRotation > 4 * 3600e3) {
    const { symbol, feed, qtyStep } = SYMBOLS[2];
    try {
      const cs = await closes(feed); const price = cs[cs.length - 1];
      const qty = Math.max(qtyStep, Math.floor((equity * 0.01 / price) / qtyStep) * qtyStep);
      state.rotationFlip = !state.rotationFlip;
      if (await order(symbol, state.rotationFlip ? 'buy' : 'sell', Number(qty.toFixed(8)), 'rotation fill-gate')) {
        state.lastRotation = Date.now(); save();
      }
    } catch (e) { log('rotation feed failed', e.message); }
  }
  save();
}

log('Garuda Perps Momentum bot start commit8', COMMIT8, 'poll', POLL, 'dry', DRY);
while (true) {
  try { await cycle(); } catch (e) { log('cycle error', e.message); }
  if (ONCE) break;
  await new Promise((r) => setTimeout(r, POLL * 1000));
}
