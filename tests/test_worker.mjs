// Testet den Cloudflare-Server lokal: nachgebauter Speicher (KV), nachgebaute Abrufe, Zeitmessung.
import assert from 'node:assert/strict';
const dir = process.argv[2];
const W = await import(dir + '/worker/src/index.js');
const MR = globalThis.MR;
const NOW = Date.UTC(2027, 0, 12, 7, 0); // 08:00 Wien, Tag vor CPI
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
function kl(n, step, drift, start) { let p = start; const out = []; const t0 = Math.floor(NOW / step) * step - (n - 1) * step;
  for (let i = 0; i < n; i++) { const o = p; p = p * (1 + drift + 0.008 * rnd()); out.push([t0 + i * step, String(o), String(Math.max(o, p) * 1.002), String(Math.min(o, p) * 0.998), String(p), String(1000 + 500 * rnd())]); } return out; }
const STEP = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5 };
const sent = []; let calls = 0, binanceBlocked = false, clock = NOW;
function monthly(sym, lim) { const d = new Date(clock), rows = []; let p = 100;
  for (let i = lim - 1; i >= 0; i--) { const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1), ct = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1) - 1, o = p;
    p = p * (1 + (sym === 'ETH' ? -0.03 : 0.025) + 0.02 * rnd()); rows.push([t, String(o), String(Math.max(o, p) * 1.03), String(Math.min(o, p) * 0.97), String(p), '1000', ct]); }
  return rows; }
// Bärenmarkt für den Test der Kaufzone: 2000 Tage seitwärts, dann 200 Tage deutlich gefallen
let bear = false, cmDown = false, dayDown = false, tgBad = 0, tgQueue = []; const cmdSet = []; let tkr = null, cb = null, cbDown = false, krDown = false, tkCalls = 0, kvPuts = 0, spx = null, fredDown = false, spyx = null, altP = null, tkErr = null, okx = {}; const api = [], okxQ = [];
// Zusammenhängender Kursverlauf in Stunden (für Abend-Update und Prognose-Kontrolle): Tages- und Stundenkerzen passen zueinander
let mkt = false; const H0 = Date.UTC(2024, 5, 1), PATH = {};
function hours(sym) { if (PATH[sym]) return PATH[sym]; let q = [...sym].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2147483647, p = { BTC: 60000, ETH: 3000, SOL: 100, XRP: 1, PAXG: 3000 }[sym] || 50; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647 - 0.5), v = sym === 'PAXG' ? 0.004 : 0.012, a = [];
  for (let i = 0; i < 25000; i++) { const o = p; p = p * (1 + v * r()); a.push([H0 + i * 36e5, o, Math.max(o, p) * (1 + v / 4 * Math.abs(r())), Math.min(o, p) * (1 - v / 4 * Math.abs(r())), p, 1000]); } return (PATH[sym] = a); }
function mktBars(sym, tf, lim, end) { const step = STEP[tf], H = hours(sym).filter(b => b[0] < Math.min(end, clock)), out = []; for (const b of H) { const t = Math.floor(b[0] / step) * step, l = out[out.length - 1]; if (l && l[0] === t) { l[2] = Math.max(l[2], b[2]); l[3] = Math.min(l[3], b[3]); l[4] = b[4]; } else out.push([t, ...b.slice(1)]); } return out.slice(-lim).map(b => [b[0], ...b.slice(1).map(String)]); }
function bearBars(end, lim) { const out = [], day = 864e5, last = Math.floor(clock / day) * day; for (let i = lim - 1; i >= 0; i--) { const t = Math.min(last, Math.floor(end / day) * day) - i * day, ago = (last - t) / day, p = ago > 200 ? 90000 + 4000 * Math.sin(ago / 9) : 52000 + 38000 * (ago / 200) ** 1.6; out.push([t, String(p * 1.001), String(p * 1.01), String(p * 0.99), String(p), '1000']); } return out; }
globalThis.fetch = async (url, init = {}) => {
  calls++; const u = new URL(url);
  const res = (body, status = 200, type = 'application/json') => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': type } });
  if (u.hostname === 'data-api.binance.vision') {
    if (binanceBlocked) return res({ msg: 'restricted location' }, 451);
    const sym = u.searchParams.get('symbol').replace('USDT', ''), tf = u.searchParams.get('interval'), lim = +u.searchParams.get('limit');
    if (u.pathname.endsWith('/ticker/price')) return res({ symbol: 'EURUSDT', price: '1.25' });
    if (tf === '1M') return res(monthly(sym, lim));
    if (altP && tf === '1d' && lim === 140) { if (altP.miss === sym) return res({ msg: 'down' }, 500); const last = Math.floor(clock / 864e5); return res(Array.from({ length: 140 }, (_, k) => 139 - k).map(i => { const p = String((altP[sym] || altP.rest)(i)); return [(last - i) * 864e5, p, p, p, p, '1000']; })); }
    if (mkt && !dayDown) return res(mktBars(sym, tf, lim, +(u.searchParams.get('endTime') || clock)));
    if (dayDown && tf === '1d') return res({ msg: 'down' }, 500);
    if (bear && tf === '1d') return res(bearBars(+(u.searchParams.get('endTime') || clock), lim));
    if (sym === 'NOPE') return res({ msg: 'Invalid symbol' }, 400);
    return res(kl(Math.min(lim, 300), STEP[tf], sym === 'SOL' ? 0.003 : -0.0005, 100));
  }
  if (u.hostname === 'community-api.coinmetrics.io') { if (cmDown) return res({ error: 'limit' }, 429); const from = Date.parse(u.searchParams.get('start_time')), rows = []; for (let t = from; t < clock - 864e5; t += 864e5) rows.push({ asset: 'btc', time: new Date(t).toISOString(), CapMVRVCur: '0.92', IssTotUSD: String(t > clock - 40 * 864e5 ? 20e6 : 50e6) }); return res({ data: rows }); }
  if (u.hostname === 'fapi.binance.com' && u.pathname.endsWith('/klines')) return res(monthly(u.searchParams.get('symbol'), +u.searchParams.get('limit')));
  if (u.hostname === 'api.kraken.com' && ['SPYxUSD', 'QQQxUSD'].includes(u.searchParams.get('pair'))) { if (!spyx) return res({ error: ['EQuery:Unknown asset pair'] }); const last = Math.floor(clock / 864e5); return res({ error: [], result: { [u.searchParams.get('pair')]: Array.from({ length: 470 }, (_, k) => 469 - k).map(i => [(last - i) * 86400, '1', '1', '1', String(spyx(i)), '1', '1', 5]), last: 1 } }); }
  if (u.hostname === 'api.kraken.com' && dayDown) return res({ error: ['EService:Unavailable'] }, 503);
  if (u.hostname === 'api.coinbase.com') { const c = u.pathname.split('/')[3].replace('-USD', ''); if (cbDown || !tkr) return res({}, 500); return res({ data: { amount: String((cb && cb[c]) || tkr[c]) } }); }
  if (u.hostname === 'api.kraken.com' && u.pathname.endsWith('/Ticker') && tkr) { if (krDown) return res({}, 502); tkCalls++; const KEY = { XBTUSD: 'XXBTZUSD', ETHUSD: 'XETHZUSD', XRPUSD: 'XXRPZUSD', EURUSD: 'ZEURZUSD' }, S = { XBTUSD: 'BTC', ETHUSD: 'ETH', SOLUSD: 'SOL', XRPUSD: 'XRP', EURUSD: 'EUR', PAXGUSD: 'PAXG' }; if (tkErr && u.searchParams.get('pair').includes(tkErr)) return res({ error: ['EQuery:Unknown asset pair'] }); return res({ error: [], result: Object.fromEntries(u.searchParams.get('pair').split(',').map(p => { const v = tkr[S[p]]; return [KEY[p] || p, { a: [String(v * 1.0002), '1', '1'], b: [String(v * 0.9998), '1', '1'], c: [String(tkr.wick && S[p] === 'BTC' ? tkr.wick : v), '1'] }]; })) }); }
  if (u.hostname === 'api.kraken.com' && u.pathname.endsWith('/Ticker')) return res({ error: [], result: Object.fromEntries(u.searchParams.get('pair').split(',').map(p => [p === 'LTCUSD' ? 'XLTCZUSD' : p, { c: [String(p === 'LTCUSD' ? 80 : 25), '1'] }])) });
  if (u.hostname === 'api.kraken.com') { const iv = +u.searchParams.get('interval'); return res({ error: [], result: { XXBTZUSD: kl(720, iv * 60e3, 0.001, 100).map(r => [r[0] / 1000, r[1], r[2], r[3], r[4], r[4], r[5], 10]), last: 1 } }); }
  if (/okx\.com$/.test(u.hostname)) { okxQ.push([u.hostname, u.pathname, init.headers]); if (okx === 'down') return res('<html>Blocked</html>', 403, 'text/html'); if (u.pathname.endsWith('/public/time')) return res({ code: '0', data: [{ ts: '1' }] }); if (okx.code || (okx.host && okx.host !== u.hostname)) return res({ code: okx.code || '50119', msg: 'x' }, 401); const D = okx[u.pathname.replace('/api/v5/', '')]; return D ? res({ code: '0', data: D }) : res({ code: '50120', msg: 'perm' }, 401); }
  if (u.hostname === 'api.alternative.me') return res({ data: [{ value: '40', value_classification: 'Fear', timestamp: String(NOW / 1000) }] });
  if (u.hostname === 'fred.stlouisfed.org' && fredDown) return res('Forbidden', 403, 'text/plain');
  if (u.hostname === 'fred.stlouisfed.org' && spx && u.searchParams.get('id') === 'SP500') { let c = 'observation_date,SP500\n'; const last = Math.floor(clock / 864e5) - 1; for (let i = 419; i >= 0; i--) { const d = last - i; if (![0, 6].includes(new Date(d * 864e5).getUTCDay())) c += `${new Date(d * 864e5).toISOString().slice(0, 10)},${d % 97 === 0 ? '' : spx(i).toFixed(2)}\n`; } return res(c, 200, 'text/csv'); }
  if (u.hostname === 'fred.stlouisfed.org') { const id = u.searchParams.get('id'); let csv = 'observation_date,' + id + '\n'; for (let m = 0; m < 14; m++) csv += `2025-${String((m % 12) + 1).padStart(2, '0')}-01,${(100 + m).toFixed(2)}\n`.replace('2025-01', m >= 12 ? '2026-01' : '2025-01').replace('2025-02', m >= 12 ? '2026-02' : '2025-02'); return res(csv, 200, 'text/csv'); }
  if (u.hostname === 'api.telegram.org') {
    if (u.pathname.endsWith('/getUpdates') && tgQueue.length) return res({ ok: true, result: tgQueue.splice(0).map((text, i) => ({ update_id: 100 + calls + i, message: { chat: { id: 42, type: 'private' }, from: { first_name: 'Stefan' }, text } })) });
    if (u.pathname.endsWith('/getUpdates')) return res({ ok: true, result: calls < 5 ? [{ update_id: 7, message: { chat: { id: 42, type: 'private' }, from: { first_name: 'Stefan' }, text: '/start' } }] : [] });
    if (u.pathname.endsWith('/getMe')) return res({ ok: true, result: { username: 'stefan_radar_bot' } });
    if (u.pathname.endsWith('/setMyCommands')) { cmdSet.push(JSON.parse(init.body).commands.map(c => c.command).join()); return res({ ok: true, result: true }); }
    if (/\/(setWebhook|getWebhookInfo|answerCallbackQuery|editMessage\w+|sendChatAction)$/.test(u.pathname)) { const name = u.pathname.split('/').pop(), b = JSON.parse(init.body); api.push([name, b]); return res({ ok: true, result: name === 'getWebhookInfo' ? { url: (api.filter(x => x[0] === 'setWebhook').pop() || [0, {}])[1].url || '' } : true }); }
    if (u.pathname.endsWith('/sendMessage')) { const m = JSON.parse(init.body); if (tgBad && (tgBad === 2 || m.parse_mode)) return res({ ok: false, description: 'Bad Request' }, 400); sent.push(m); return res({ ok: true }); }
  }
  const t = new Date((mkt ? clock : NOW) - 3600e3).toUTCString();
  if (mkt) return res(`<rss><item><title>Gold steigt: Anleger suchen Schutz vor Inflation</title><link>https://x.example/g</link><pubDate>${t}</pubDate></item><item><title>Bitcoin rally &amp; ETF inflows</title><link>https://x.example/a</link><pubDate>${t}</pubDate></item></rss>`, 200, 'application/xml');
  return res(`<rss><item><title>Bitcoin rally continues</title><link>https://x.example/a</link><pubDate>${t}</pubDate></item></rss>`, 200, 'application/xml');
};
const store = new Map();
const env = { KV: { get: async (k, t) => store.has(k) ? JSON.parse(store.get(k)) : null, put: async (k, v) => { kvPuts++; store.set(k, v); } }, SYNC_KEY: 'test-schluessel-123', TELEGRAM_TOKEN: 'x', APP_ORIGIN: 'https://stgoessinger-888.github.io', APP_URL: 'https://stgoessinger-888.github.io/market-radar/' };
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log('ok  ', m); };

// 1. Erster Durchlauf
const ctx = { exports: { Task: new W.Task({}, env) } };
let c0 = process.cpuUsage(); let st = await W.run(env, NOW, ctx); let cpu = process.cpuUsage(c0);
console.log('  CPU erster Durchlauf:', ((cpu.user + cpu.system) / 1000).toFixed(1), 'ms, Anfragen', st.budget, '| Fehler', st.errors, st.coins.filter(c => c.code === 'nodata').map(c => c.text));
ok(st.coins.length === 8 && st.coins.every(c => c.code), 'Alle 8 Werte bewertet (ohne Meme-Coin)');
ok(st.budget <= 48, 'Anfrage-Limit von Cloudflare (50) eingehalten');
ok(JSON.parse(store.get('tg')).owner.id === 42, 'Telegram: erstes /start verbindet den Besitzer');
ok(sent.some(m => /verbunden/.test(m.text)), 'Telegram: Begrüßung gesendet');
ok(cmdSet.join('|') === 'heute,trades,alarm,geld,ausblick,rotation,crash,bot,woche,status,hilfe' && JSON.parse(store.get('tg')).cmds === 11, 'Telegram-Menü mit den Befehlen, nur einmal eingerichtet');
const daily1 = sent.find(m => /Daily Update ·/.test(m.text));
console.log('  ' + (daily1 ? daily1.text : 'kein Daily Update').split('\n').join('\n  '));
ok(daily1 && /(👉 .*zu tun|✅ Heute musst du nichts tun|dringend)/.test(daily1.text) && /Alles im Blick/.test(daily1.text) && /Bitcoin/.test(daily1.text) && /US-Inflation|keine wichtigen US-Termine/.test(daily1.text) && /Markt/.test(daily1.text), 'Daily Update ab 7 Uhr Wiener Zeit: To-do, Bitcoin, Termine, Markt');
const logA = JSON.parse(store.get('log') || '[]');
console.log('  Signale:', st.coins.map(c => c.sym + ':' + c.code).join(' '), '| protokolliert', logA.length);
ok(logA.length === sent.filter(m => /prüfen<\/b> · Score/.test(m.text)).length, 'Jedes neue Signal protokolliert und per Telegram gemeldet');

// 2. Zweiter Durchlauf 15 Min. später: Cache spart Anfragen, keine doppelten Meldungen
const nSent = sent.length; c0 = process.cpuUsage(); st = await W.run(env, NOW + 15 * 60e3, ctx); cpu = process.cpuUsage(c0);
console.log('  CPU zweiter Durchlauf:', ((cpu.user + cpu.system) / 1000).toFixed(1), 'ms, Anfragen', st.budget);
console.log('  neu im 2. Durchlauf:', sent.slice(nSent).map(m => m.text.split('\n')[0])); ok(!sent.slice(nSent).some(m => logA.some(e => m.text.includes(MR.meta(e.sym).name + ':'))), 'Keine doppelten Meldungen für schon gemeldete Signale');
ok(st.macro.length === 7 && st.macro.find(m => m.id === 'CPIAUCSL'), 'Wirtschaftsdaten (FRED) geladen');

// 3. Vor US-Inflationsdaten: Warnung genau einmal
const nB = sent.length; const s3 = await W.run(env, Date.UTC(2027, 0, 13, 12, 50)); console.log('  3. Durchlauf', s3.budget, s3.errors, sent.slice(nB).map(m => m.text.split('\n')[0]));
await W.run(env, Date.UTC(2027, 0, 13, 13, 5));
console.log('  CPI-Hinweise:', sent.filter(m => /US-Inflation \(CPI\) in/.test(m.text)).map(m => m.text.split('\n')[0])); ok(sent.filter(m => /^⏰ <b>US-Inflation/.test(m.text)).length === 1, 'Hinweis vor US-Inflationsdaten genau einmal');

// 4. Binance gesperrt → Kraken
binanceBlocked = true; store.delete('cache'); store.set('settings', JSON.stringify({ wl: ['BTC', 'ETH', 'QQQ'], updated: 1 }));
st = await W.run(env, NOW + 3 * 3600e3);
ok(st.src === 'kraken' && st.coins.find(c => c.sym === 'BTC').code !== 'nodata', 'Binance gesperrt: weiter mit Kraken');
ok(st.coins.find(c => c.sym === 'QQQ').code === 'nodata', 'Wert ohne Kraken-Paar wird ehrlich als „Keine Daten“ gezeigt');
binanceBlocked = false; store.delete('settings');

// 5. Schnittstelle für die App
const req = (path, method = 'GET', body, key = env.SYNC_KEY) => W.handle(new Request('https://x.workers.dev' + path, { method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, {});
ok((await req('/api/state', 'GET', null, 'falsch')).status === 401, 'Ohne richtigen Schlüssel kein Zugriff');
let r = await req('/api/settings', 'PUT', { settings: { wl: ['btc', 'eth', '<x>'], tf: '4h', thr: 75, updated: NOW } });
ok(r.status === 200 && (await r.json()).settings.wl.join() === 'BTC,ETH,X', 'Einstellungen speichern und bereinigen');
r = await req('/api/settings', 'PUT', { settings: { wl: ['SOL'], updated: NOW - 1000 } });
ok((await r.json()).kept === 'server', 'Ältere Einstellungen überschreiben neuere nicht');
r = await req('/api/settings', 'PUT', { settings: { tf: '4h', thr: 50, strat: { exit: 'trail', stop: 7, side: 'long', entry: 'quatsch' }, updated: NOW + 1 } });
const cs = (await r.json()).settings.strat;
ok(cs.exit === 'trail' && cs.stop === 1.5 && cs.side === 'long' && cs.entry === 'score', 'Strategie wird gespeichert und bereinigt');
const nT = sent.length; st = await W.run(env, NOW + 9e5, ctx);
const logT = JSON.parse(store.get('log')).filter(e => e.tf === '4h');
console.log('  Strategie-Lauf:', st.strat, '| neue 4h-Signale', logT.length);
ok(st.strat.includes('nachgezogener Stop') && logT.every(e => e.trail === 1.5 && e.target === null && e.atr > 0 && e.dir === 1), 'Server nutzt die Strategie: nur Long, nachgezogener Stop');
ok(logT.length === 0 || sent.slice(nT).some(m => /kein festes Ziel/.test(m.text)), 'Telegram-Signal nennt den nachgezogenen Stop');
// Spot-Modus und Langfrist-Check am Monatsanfang
r = await req('/api/settings', 'PUT', { settings: { tf: '4h', thr: 50, strat: { exit: 'target' }, spot: { v: 2, on: true, method: 'trend', w: { BTC: 50, ETH: 0, SOL: 50 }, qty: { BTC: 0.1, DOGE: 5 } }, updated: NOW + 2 } });
const sp = (await r.json()).settings.spot;
ok(sp.on && sp.w.BTC === 50 && sp.w.SOL === 50 && sp.w.XRP === 0 && sp.qty.BTC === 0.1 && !('DOGE' in sp.qty), 'Spot-Einstellungen gespeichert und bereinigt');
clock = Date.UTC(2027, 1, 1, 6, 30); const nL = sent.length; st = await W.run(env, clock, ctx);
const newMsgs = sent.slice(nL).map(m => m.text), dmsg = newMsgs.find(t => /Daily Update/.test(t));
console.log('  Spot-Lauf:', st.coins.map(c => c.sym + ':' + c.code).join(' '), '| Fehler:', st.errors.join('; ') || 'keine');
ok(!st.coins.some(c => c.code === 'short') && st.coins.every(c => c.label !== 'Long prüfen'), 'Spot-Modus: keine Shorts, Käufe heißen „Kauf prüfen“');
ok(!newMsgs.some(t => /Short prüfen|Long prüfen/.test(t)), 'Telegram im Spot-Modus ohne Long/Short-Signale');
ok(dmsg && /Daily Update/.test(dmsg) && /Bitcoin/.test(dmsg), 'Daily Update am nächsten Tag um 7:30 Uhr Wiener Zeit');
const nL2 = sent.length; await W.run(env, clock + 15 * 60e3, ctx);
ok(!sent.slice(nL2).some(m => /Daily Update/.test(m.text)), 'Daily Update nur einmal am Tag');
// Ampel-Wechsel stehen im Daily Update, aber erst ab dem zweiten Tag
await req('/api/settings', 'PUT', { settings: { spot: { v: 2, on: false, method: 'amp', w: { BTC: 50, ETH: 50 }, pf: [{ sym: 'BTC', qty: 0.1 }] }, updated: NOW + 3 } });
clock = Date.UTC(2027, 1, 2, 6, 5); let nA = sent.length; await W.run(env, clock, ctx);
let cacheKV = JSON.parse(store.get('cache'));
ok(cacheKV.ampState && cacheKV.ampState.BTC != null && cacheKV.ampState.ETH != null && !sent.slice(nA).some(m => /Ampel-Wechsel/.test(m.text)), 'Ampel: ohne Vortag keine Wechsel-Meldung');
cacheKV.ampState.BTC = -cacheKV.ampState.BTC; store.set('cache', JSON.stringify(cacheKV));
clock = Date.UTC(2027, 1, 3, 6, 5); nA = sent.length; await W.run(env, clock, ctx);
const ampMsg = sent.slice(nA).map(m => m.text).find(t => /Ampel-Wechsel/.test(t));
console.log('  ' + (ampMsg || 'keine Ampel-Meldung').split('\n').join('\n  '));
ok(ampMsg && /Bitcoin: jetzt/.test(ampMsg) && !/Ethereum: jetzt/.test(ampMsg) && /Daily Update/.test(ampMsg), 'Ampel-Wechsel steht im Daily Update, nur für den Wert, der gewechselt hat');
// Kaufzone: Bärenmarkt mit On-Chain-Daten, Beträge in Euro
await req('/api/settings', 'PUT', { settings: { cur: 'EUR', spot: { method: 'zone', amt: 250, res: 3750, accM: '2027-02', w: { BTC: 100 }, pf: [{ sym: 'BTC', qty: 0.1, avg: 60000 }] }, updated: NOW + 4 } });
cacheKV = JSON.parse(store.get('cache')); cacheKV.src = 'binance'; store.set('cache', JSON.stringify(cacheKV));
bear = true; clock = Date.UTC(2027, 1, 4, 6, 0); nA = sent.length; let stZ = await W.run(env, clock, ctx);
const zMsg = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t));
console.log('  ' + (zMsg || 'kein Daily Update').split('\n').slice(0, 6).join('\n  '), '| Fehler', stZ.errors.filter(e => /Daily/.test(e)));
ok(zMsg && /1\. 🟢 <b>Bitcoin für .* nachkaufen<\/b>/.test(zMsg) && /Menge ungefähr: 0,\d+ BTC/.test(zMsg) && /von 6 Boden-Signalen/.test(zMsg) && /MVRV 0,92/.test(zMsg) && /Puell/.test(zMsg), 'Kaufzone mit MVRV und Puell im Daily Update');
ok(/Bitcoin für 1\D?500 € nachkaufen/.test(zMsg), 'Vorschlag aus der Kasse, in Euro umgerechnet');
ok(stZ.zone && stZ.zone.buyMax === 6 && ['buy', 'strong'].includes(stZ.zone.zone), 'Kaufzone steht auch im Zustand für die App');
cmDown = true; clock = Date.UTC(2027, 1, 5, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
const zMsg2 = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t));
ok(zMsg2 && /von 4 Boden-Signalen/.test(zMsg2) && !/MVRV/.test(zMsg2), 'Coin Metrics nicht erreichbar: Kaufzone nur mit Kurs-Signalen');
await req('/api/settings', 'PUT', { settings: { cur: 'EUR', spot: { method: 'zone', amt: 250, res: 3000, accM: '2027-02', doneT: clock, w: { BTC: 100 } }, updated: NOW + 5 } });
clock = Date.UTC(2027, 1, 6, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
ok(sent.slice(nA).some(m => /Diese Woche schon gekauft, wieder ab/.test(m.text)), 'Höchstens ein Nachkauf pro Woche');
// Bitcoin-Kurse fehlen um 7 Uhr: zwei weitere Versuche, dann kommt das Update trotzdem
dayDown = true; clock = Date.UTC(2027, 1, 7, 6, 0); nA = sent.length; await W.run(env, clock, ctx); await W.run(env, clock + 9e5, ctx);
ok(!sent.slice(nA).some(m => /Daily Update/.test(m.text)), 'Fehlen die Bitcoin-Kurse, wird 15 Minuten später neu versucht');
await W.run(env, clock + 18e5, ctx);
ok(sent.slice(nA).filter(m => /Daily Update/.test(m.text)).length === 1 && /fehlen die Tageskurse/.test(sent.slice(nA).find(m => /Daily Update/.test(m.text)).text), 'Nach zwei Fehlversuchen kommt das Update trotzdem, mit klarem Hinweis');
dayDown = false; bear = false; cmDown = false;
// Über Kraken (nur 720 Tage) kommt die 200-Wochen-Linie aus Wochenkerzen: auch dort sechs Signale
{ const z = await new W.Task({}, env).zone('BTC', clock, 'kraken'); ok(z && z.buyMax === 6 && z.buy.some(x => x.name === '200-Wochen-Linie'), 'Kraken: 200-Wochen-Linie aus Wochenkerzen'); }
// Sofort-Hinweis, wenn Bitcoin tagsüber in die Kaufzone rutscht
cacheKV = JSON.parse(store.get('cache')); cacheKV.zone = { t: clock - 5 * 3600e3, zone: 'normal', buyN: 1, buyMax: 6, need: 3 }; cacheKV.reportDay = '2027-02-08'; cacheKV.src = 'binance'; store.set('cache', JSON.stringify(cacheKV));
bear = true; clock = Date.UTC(2027, 1, 8, 14, 0); nA = sent.length; await W.run(env, clock, ctx); await W.run(env, clock + 5 * 3600e3, ctx);
ok(sent.slice(nA).filter(m => /jetzt in der Kaufzone/.test(m.text)).length === 1, 'Sofort-Hinweis beim Eintritt in die Kaufzone, nur einmal');
// Trading-Bot im Daily Update: läuft seit dem ersten Durchlauf mit, ohne Trade eine Zeile mit Grund
store.delete('bot'); clock = Date.UTC(2027, 1, 9, 3, 0); await W.run(env, clock, ctx); clock += 9e5; await W.run(env, clock, ctx); clock = Date.UTC(2027, 1, 9, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
const tMsg = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t)); console.log('  ' + tMsg.split('\n').slice(2, 12).join('\n  '));
ok(/🤖 <b>Bot \(Spielgeld\): heute kein Trade\.<\/b> Kontostand 800 € \(±0,0 % seit /.test(tMsg) && /Coins: gesperrt, weil Bitcoin .* unter seiner 200-Tage-Linie liegt/.test(tMsg) && JSON.parse(store.get('bot')).start === 1000, 'Bot läuft von selbst mit 1.000 $ Spielgeld und steht im Daily Update');
// Telegram lehnt die Formatierung ab: als einfacher Text; lehnt es alles ab: beim nächsten Durchlauf neu
tgBad = 1; clock = Date.UTC(2027, 1, 10, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
ok(sent.slice(nA).some(m => /Daily Update/.test(m.text) && !m.parse_mode && !/<b>/.test(m.text)), 'Telegram lehnt Formatierung ab: Daily Update kommt als einfacher Text');
tgBad = 2; clock = Date.UTC(2027, 1, 11, 6, 0); nA = sent.length; await W.run(env, clock, ctx); tgBad = 0; await W.run(env, clock + 9e5, ctx);
ok(sent.slice(nA).filter(m => /Daily Update/.test(m.text)).length === 1, 'Zustellung fehlgeschlagen: 15 Minuten später noch einmal');
// ---------- Abend-Update: Prognose, offene Trades, Kontrolle am nächsten Tag ----------
mkt = true; bear = false; const priceAt = (sym, t) => hours(sym).filter(b => b[0] < t).pop()[4];
const e1 = Date.UTC(2027, 1, 11, 20, 0), pG = priceAt('PAXG', e1), pB = priceAt('BTC', e1), pE = priceAt('ETH', e1);
cacheKV = JSON.parse(store.get('cache')); cacheKV.src = 'binance'; cacheKV.trend = { day: '2027-02-11', t: e1 - 12 * 3600e3, v: 3, res: { PAXG: { code: 'in', since: e1 - 9e8, e: pG * 0.9, s0: pG * 0.87, stop: pG * 0.96, r: 3, strength: 1.1, dist: 0, btcUp: null, up200: true }, ETH: { code: 'out', hi55: pE * 1.03, dist: -0.03, up200: true, btcUp: true } } }; cacheKV.htf = {}; delete cacheKV.news; delete cacheKV.fg; store.set('cache', JSON.stringify(cacheKV));
await req('/api/settings', 'PUT', { settings: { cur: 'EUR', wl: ['BTC', 'ETH', 'PAXG'], pos: { BTC: 'none' }, acct: { acc: 2000, risk: 1, lev: 1 }, trades: [
  { sym: 'Gold', dir: 1, e: pG * 0.9, stop: pG * 0.87, target: pG * 1.2, t: e1 - 9e8, src: 'trend' }, { sym: 'BTC', dir: -1, e: pB * 0.95, stop: pB * 0.99, qty: 0.1, t: e1 - 4 * 36e5, ts: e1 - 4 * 36e5 }, { sym: 'ETHUSDT', dir: 1, e: pE * 0.99, qty: 1 }, { sym: '', e: 5 } ],
  spot: { v: 2, method: 'zone', amt: 250, w: { BTC: 100 } }, updated: NOW + 9 } });
ok((await (await req('/api/state')).json()).settings.trades.length === 3, 'Offene Trades werden gespeichert und bereinigt');
{ const keep = JSON.parse(store.get('settings')), { trades, ...rest } = keep; await req('/api/settings', 'PUT', { settings: { ...rest, updated: NOW + 9 } }); ok(JSON.parse(store.get('settings')).trades.length === 3, 'Ältere App-Version ohne Trades löscht sie nicht'); }
clock = e1 - 9e5; nA = sent.length; await W.run(env, clock, ctx);
ok(!sent.slice(nA).some(m => /Abend-Update/.test(m.text)), 'Vor 21 Uhr kein Abend-Update');
clock = e1; nA = sent.length; let c1 = process.cpuUsage(); let stE = await W.run(env, clock, ctx); c1 = process.cpuUsage(c1);
const eMsg = sent.slice(nA).map(m => m.text).find(t => /Abend-Update/.test(t)); console.log('  ' + (eMsg || 'kein Abend-Update').split('\n').join('\n  ')); console.log('  Zeichen', (eMsg || '').length, '| Anfragen', stE.budget, '| Fehler', stE.errors);
ok(eMsg && /Gold Long/.test(eMsg) && /Stop nachziehen: .* → /.test(eMsg) && /Bitcoin Short/.test(eMsg) && /Stop erreicht: schließen/.test(eMsg) && /Ethereum Long/.test(eMsg) && /Stop setzen bei/.test(eMsg), 'Abend-Update: jeder offene Trade mit klarer Anweisung');
ok(/Prognose bis morgen 21 Uhr/.test(eMsg) && (eMsg.match(/ bis [\d.,\s  ]+ \$/g) || []).length >= 5 && /Münzwurf/.test(eMsg) && /In 7 Tagen/.test(eMsg), 'Abend-Update: Bereich je Wert, Richtung ehrlich, 7-Tage-Bereich');
ok(/Was ansteht/.test(eMsg) && /Produzentenpreise|US-|keine wichtigen Termine/.test(eMsg) && /Deine Regeln morgen/.test(eMsg) && /Gold steigt: Anleger/.test(eMsg) && /Marktlage/.test(eMsg), 'Abend-Update: Termine, Regeln, Markt, Nachrichten');
ok(stE.budget <= 48 && !/<script|undefined|NaN|null/.test(eMsg), 'Abend-Update im Anfrage-Limit und ohne Lücken im Text');
nA = sent.length; await W.run(env, clock + 9e5, ctx); ok(!sent.slice(nA).some(m => /Abend-Update/.test(m.text)), 'Abend-Update nur einmal am Tag');
let fcKV = JSON.parse(store.get('fc')); ok(fcKV.days.length === 1 && Object.keys(fcKV.days[0].x).length === 5 && fcKV.days[0].x.BTC[1] < fcKV.days[0].x.BTC[0] && fcKV.days[0].x.BTC[2] > fcKV.days[0].x.BTC[0], 'Prognose wird für die Kontrolle gespeichert');
// Am Morgen stehen Trades mit Handlungsbedarf im Daily Update
clock = Date.UTC(2027, 1, 12, 6, 0); nA = sent.length; await W.run(env, clock, ctx); const mMsg = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t)); console.log('  ' + mMsg.split('\n').filter(x => /Long|Short/.test(x)).join('\n  '));
ok(/Gold Long/.test(mMsg) && /Ethereum Long/.test(mMsg), 'Daily Update prüft offene Trades mit');
clock = e1 + 864e5; nA = sent.length; await W.run(env, clock, ctx); const eMsg2 = sent.slice(nA).map(m => m.text).find(t => /Abend-Update/.test(t));
ok(/Bitcoin Short[^\n]*Stop (wurde berührt\. Noch offen\?|erreicht)/.test(eMsg2) && /noch offen/.test(eMsg2), 'Am nächsten Abend: berührter Stop wird nachgefragt'); ok(/tippe in der App/.test(eMsg2), 'Hinweis, die App nachzuführen');
// Kaufkurse für den Flash Crash im Abend-Update: erst die Liste, dann „unverändert“, danach die Nachkontrolle von Crash-Käufen
{ const tx = eMsg => (eMsg.split('⚡ Falls es crasht</b>')[1] || '').split('\n\n')[0]; ok(/Kaufkurse für deine Limit-Kauforders/.test(tx(eMsg)) && (/unverändert, nichts zu tun/.test(tx(eMsg2)) || /Kaufkurse für deine/.test(tx(eMsg2))), 'Abend-Update nennt die Crash-Kaufkurse');
  const C1 = JSON.parse(store.get('crash')); ok(C1.R.BTC > 0 && C1.told.BTC === C1.R.BTC && C1.day === '2027-02-12', 'Abend-Update setzt den Bezugskurs');
  const L0 = MR.crashLevels('BTC', C1.R.BTC).lv; store.set('crashHit', JSON.stringify({ log: [{ s: 'BTC', n: 2, lv: L0[1], t: clock - 864e5, z: false }, { s: 'BTC', n: 1, lv: L0[0], t: clock - 3.2 * 864e5, z: false }] })); const cz = JSON.parse(store.get('cache')), z0 = cz.zone; cz.zone = { ...z0, zone: 'normal', t: clock }; store.set('cache', JSON.stringify(cz));
  tgQueue = ['/ausblick']; nA = sent.length; await W.run(env, clock + 9e5, ctx); const e3 = tx(sent.slice(nA).map(m => m.text).find(t => /Abend-Update ·/.test(t))); console.log('  ' + e3.trim().split('\n').join('\n  ')); ok(/Teil 1 bei .*Drei Tage sind um, laut Plan verkaufen/.test(e3) && /Teil 2 bei .*Tag 2 von 3, laufen lassen/.test(e3) && /unverändert/.test(e3), 'Crash-Käufe werden bis zum Verkauf begleitet'); store.delete('crashHit'); }
const day1 = hours('BTC').filter(b => b[0] >= e1 && b[0] < e1 + 864e5), hitB = Math.min(...day1.map(b => b[3])) >= fcKV.days[0].x.BTC[1] && Math.max(...day1.map(b => b[2])) <= fcKV.days[0].x.BTC[2];
fcKV = JSON.parse(store.get('fc')); console.log('  ' + eMsg2.split('\n').find(x => /Prognose von gestern/.test(x)), fcKV.n, fcKV.k);
ok(/Prognose von gestern: \d von 5 im Bereich/.test(eMsg2) && fcKV.n === 5 && fcKV.days.length === 2 && fcKV.days[1].r.BTC === (hitB ? 1 : 0), 'Am nächsten Abend wird die Prognose mit den echten Kursen verglichen');
// Befehl /ausblick: sofort, ohne das Abend-Update zu ersetzen
clock = Date.UTC(2027, 1, 13, 6, 0); await W.run(env, clock, ctx); clock = Date.UTC(2027, 1, 13, 11, 0); tgQueue = ['/ausblick']; nA = sent.length; await W.run(env, clock, ctx);
ok(sent.slice(nA).some(m => /Abend-Update/.test(m.text)) && JSON.parse(store.get('cache')).eveDay === '2027-02-12' && JSON.parse(store.get('fc')).days.length === 2, '/ausblick schickt das Update sofort und zählt nicht als Abend-Update');
clock += 9e5; nA = sent.length; await W.run(env, clock, ctx); ok(!sent.slice(nA).some(m => /Abend-Update/.test(m.text)), '/ausblick nur einmal');
// Ausgeschaltet, Kurse fehlen, Zustellung scheitert
await req('/api/settings', 'PUT', { settings: { wl: ['BTC'], notify: { eve: false }, trades: [], updated: NOW + 10 } }); clock = Date.UTC(2027, 1, 13, 20, 0); nA = sent.length; await W.run(env, clock, ctx);
ok(!sent.slice(nA).some(m => /Abend-Update/.test(m.text)), 'Abend-Update lässt sich ausschalten');
await req('/api/settings', 'PUT', { settings: { wl: ['BTC'], notify: { eveHour: 22 }, trades: [], updated: NOW + 11 } }); clock = Date.UTC(2027, 1, 14, 20, 0); nA = sent.length; await W.run(env, clock, ctx); const n21 = sent.slice(nA).filter(m => /Abend-Update/.test(m.text)).length;
dayDown = true; clock = Date.UTC(2027, 1, 14, 21, 0); await W.run(env, clock, ctx); const n22 = sent.slice(nA).filter(m => /Abend-Update/.test(m.text)).length; dayDown = false; tgBad = 2; await W.run(env, clock + 9e5, ctx); tgBad = 0; await W.run(env, clock + 18e5, ctx);
const e22 = sent.slice(nA).filter(m => /Abend-Update/.test(m.text)); ok(n21 === 0 && n22 === 0 && e22.length === 1 && /Keine eingetragen/.test(e22[0].text), 'Uhrzeit einstellbar; bei fehlenden Kursen oder gescheiterter Zustellung kommt es 15 Minuten später');
// Eigene Trades: sofort melden, wenn Stop oder Ziel erreicht ist, je Eintrag nur einmal
{ clock = Date.UTC(2027, 1, 15, 10, 0); const pb = priceAt('BTC', clock), pg = priceAt('PAXG', clock), T = [
    { id: 'a', sym: 'BTC', dir: 1, e: pb * 1.05, stop: pb * 1.01, s0: pb * 1.01, t: 5, ts: 5 }, { id: 'b', sym: 'Gold', dir: 1, e: pg * 0.9, stop: pg * 0.88, target: pg * 0.99, t: 5, ts: 5 },
    { id: 'c', sym: 'ETH', dir: 1, e: 5, stop: 4e5, t: 5, ts: 5, src: 'trend' }, { id: 'd', sym: 'LTC', dir: -1, e: 70, stop: 78, t: 5, ts: 5 }, { id: 'f', sym: 'LINK', dir: 1, e: 24, stop: 20, target: 30, t: 5, ts: 5 }], al = i => sent.slice(i).map(m => m.text).filter(t => /: (Stop|Ziel) erreicht<\/b>/.test(t));
  await req('/api/settings', 'PUT', { settings: { wl: ['BTC', 'ETH', 'PAXG'], trades: T, updated: NOW + 12 } }); nA = sent.length; let sA = await W.run(env, clock, ctx); const a1 = al(nA); console.log('  ' + a1.join('\n').split('\n').join('\n  '));
  ok(a1.length === 3 && a1.some(t => /Bitcoin Long: Stop erreicht/.test(t)) && a1.some(t => /Gold Long: Ziel erreicht/.test(t) && /PAXG/.test(t)) && a1.some(t => /Litecoin Short: Stop erreicht/.test(t)), 'Eigene Trades: Stop und Ziel werden sofort gemeldet, auch außerhalb der Watchlist; Trend-Trade nicht'); ok(sA.budget <= 48, 'Anfrage-Limit eingehalten');
  nA = sent.length; await W.run(env, clock + 9e5, ctx); ok(al(nA).length === 0, 'Jede Meldung nur einmal');
  T[0].ts = 6; await req('/api/settings', 'PUT', { settings: { wl: ['BTC', 'ETH', 'PAXG'], trades: T, updated: NOW + 13 } }); nA = sent.length; await W.run(env, clock + 18e5, ctx); ok(al(nA).length === 1, 'Nach einer Änderung am Trade wird neu geprüft');
  T[0].ts = 7; await req('/api/settings', 'PUT', { settings: { wl: ['BTC', 'ETH', 'PAXG'], trades: T, notify: { mine: false }, updated: NOW + 14 } }); nA = sent.length; await W.run(env, clock + 27e5, ctx); ok(al(nA).length === 0, 'Sofort-Meldung lässt sich ausschalten'); }
mkt = false; clock = Date.UTC(2027, 1, 15, 14, 0);
const home = await (await W.handle(new Request('https://x.workers.dev/'), env, {})).text(); console.log('  ' + home.split('\n').join('\n  '));
ok(/Version/.test(home) && /Letztes Abend-Update: 2027-02-14, Telegram zugestellt/.test(home) && /Kaufzone geprüft/.test(home) && !/42|Stefan|Portfolio/.test(home), 'Startseite zeigt nur Version und Zeiten, nichts Privates');
bear = false;
r = await req('/api/state'); const s = await r.json();
ok(r.headers.get('Access-Control-Allow-Origin') === env.APP_ORIGIN && s.telegram.owner === 'Stefan' && s.state && Array.isArray(s.log), 'Zustand für die App abrufbar (nur von der eigenen App-Adresse)');
r = await req('/api/telegram/test', 'POST'); ok((await r.json()).ok, 'Telegram-Testnachricht');
const env2 = { ...env, SYNC_KEY: undefined }; r = await W.handle(new Request('https://x.workers.dev/api/state'), env2, {}); ok(r.status === 503, 'Ohne SYNC_KEY auf dem Server: klare Meldung');
ok(!sent.some(m => /<script/.test(m.text)), 'Keine ungeschützten Inhalte in Nachrichten');
// ---------- Flash-Crash-Wache ----------
{
  mkt = false; const D = Date.UTC(2027, 2, 10), t = (h, m = 0) => D + h * 36e5 + m * 6e4, W0 = { wl: ['BTC', 'ETH', 'SOL', 'PAXG'], spot: { v: 2, method: 'zone', amt: 200, w: { BTC: 70, ETH: 10, SOL: 10, XRP: 10 }, crash: 900 }, updated: NOW + 20 }, put = x => req('/api/settings', 'PUT', { settings: { ...W0, ...x } });
  const last = i => sent.slice(i).map(m => m.text), base = { BTC: 50000, ETH: 2000, SOL: 100, XRP: 1, EUR: 1.16 };
  store.delete('crash'); store.delete('crashHit'); await put({}); tkr = { ...base }; let i0 = sent.length, puts0 = kvPuts;
  let w = await W.watch(env, t(10)); ok(w.R.BTC === 50000 && w.R.XRP === 1 && w.sent.length === 0 && sent.length === i0, 'Wache: erste Prüfung setzt Bezugskurse, keine Nachricht'); ok(kvPuts - puts0 === 2 && tkCalls === 1, 'Eine Abfrage, zwei Speichervorgänge beim Start');
  puts0 = kvPuts; for (let m = 1; m < 50; m++) await W.watch(env, t(10, m)); ok(kvPuts === puts0 && tkCalls === 50, 'Ruhige Minuten: eine Abfrage, kein Speichervorgang');
  tkr = { ...base, BTC: 47000, ETH: 1850 }; w = await W.watch(env, t(11)); ok(w.sent.length === 0, 'Normaler Rückgang (−6 %): kein Alarm');
  tkr = { ...base, wick: 30000 }; w = await W.watch(env, t(11, 1)); ok(w.sent.length === 0, 'Einzelner Ausreißer bei den Abschlüssen löst nichts aus');
  tkr = { ...base, BTC: 44900, ETH: 1780, SOL: 88, XRP: 0.9 }; i0 = sent.length; w = await W.watch(env, t(11, 5)); let m = last(i0); ok(w.sent.join() === 'pre:BTC0.5' && m.length === 1 && /Bitcoin fällt schnell: −10 %/.test(m[0]) && /Noch nicht kaufen/.test(m[0]) && /42.500.\$ · 40.000.\$ · 37.500.\$, je 210 \$/.test(m[0]), 'Vorwarnung bei −10 % mit Limit-Orders');
  await W.watch(env, t(11, 6)); ok(sent.length === i0 + 1, 'Vorwarnung nur einmal');
  tkr = { ...base, BTC: 42300, ETH: 1650, SOL: 78, XRP: 0.8 }; cb = { ...tkr, BTC: 43800 }; i0 = sent.length; w = await W.watch(env, t(11, 9)); ok(w.odd === 'BTC' && sent.length === i0, 'Nur eine Börse fällt: kein Kaufalarm'); cb = null;
  tgBad = 2; w = await W.watch(env, t(11, 10)); ok(w.fail && JSON.parse(store.get('crashHit')).BTC.n === 0.5, 'Telegram nimmt nicht an: Stufe bleibt offen'); tgBad = 0;
  i0 = sent.length; w = await W.watch(env, t(11, 11)); m = last(i0); console.log('  ' + (m[0] || '').replace(/<[^>]+>/g, '').split('\n').join('\n  ')); ok(w.sent.join() === 'buy:BTC1' && /FLASH CRASH/.test(m[0]) && /Bitcoin, Teil 1 von 3<\/b>: 210 \$ \(≈ 0,00496 BTC\), höchstens 43.780.\$ bezahlen/.test(m[0]) && /40.000.\$ und 37.500.\$/.test(m[0]), 'Kaufkurs 1: Nachricht mit Betrag, Höchstpreis und nächsten Orders');
  await W.watch(env, t(11, 12)); ok(sent.length === i0 + 1, 'Kaufkurs nur einmal gemeldet');
  tkr = { ...base, BTC: 37000, ETH: 1490, SOL: 66, XRP: 0.7 }; i0 = sent.length; w = await W.watch(env, t(11, 20)); m = last(i0); ok(m.length === 1 && /Bitcoin, Teil 2 bis 3 von 3<\/b>: 420 \$/.test(m[0]) && /Solana, Teil 1 bis 2 von 3/.test(m[0]) && /Ethereum, Teil 1 von 3/.test(m[0]) && /XRP, Teil 1 bis 2 von 3/.test(m[0]), 'Schneller Sturz: mehrere Teile und Werte in einer Nachricht');
  const H = JSON.parse(store.get('crashHit')); ok(H.BTC.n === 3 && H.log.filter(x => x.s === 'BTC').map(x => x.n).join() === '3,2,1' && H.log.length === 8, 'Alle Käufe stehen im Protokoll');
  tkr = { ...base, BTC: 45500, ETH: 1800, SOL: 90, XRP: 0.9 }; i0 = sent.length; await W.watch(env, t(12)); tkr = { ...base, BTC: 42000, ETH: 1650, SOL: 78, XRP: 0.8 }; await W.watch(env, t(12, 5)); ok(sent.length === i0, 'Erholung und neuer Rückgang am selben Tag: keine doppelte Meldung');
  // Abend: neuer Bezug, wenn das Abend-Update ihn nicht gesetzt hat
  tkr = { ...base, BTC: 44000, ETH: 1750, SOL: 85, XRP: 0.99 }; w = await W.watch(env, t(20, 10)); ok(w.R.BTC === 50000, 'Vor 21:20 Uhr bleibt der Bezug'); w = await W.watch(env, t(20, 21)); ok(w.R.BTC === 44000 && w.R.SOL === 85 && w.R.XRP === 1, 'Abends neuer Bezug, aber nur bei mehr als 5 % Abweichung');
  tkr = { BTC: 37300, ETH: 1500, SOL: 70, XRP: 0.85, EUR: 1.16 }; i0 = sent.length; w = await W.watch(env, t(23)); ok(w.sent.join() === 'buy:BTC1' && /37.400|38.520/.test(last(i0)[0]), 'Nach dem neuen Bezug gelten neue Kaufkurse');
  // Nur ein Wert stürzt ab
  store.delete('crash'); store.delete('crashHit'); tkr = { ...base }; await W.watch(env, t(30)); tkr = { ...base, SOL: 74 }; i0 = sent.length; w = await W.watch(env, t(30, 5)); m = last(i0); ok(w.sent.join() === 'solo:SOL1' && /Nur Solana stürzt ab: −26 %/.test(m[0]) && /Nicht automatisch kaufen/.test(m[0]), 'Fällt nur ein Wert, gibt es eine Warnung statt eines Kaufs');
  tkr = { ...base, BTC: 42000, SOL: 70 }; i0 = sent.length; w = await W.watch(env, t(30, 9)); m = last(i0); ok(w.sent.join() === 'buy:BTC1+SOL1' && m.length === 1, 'Zieht Bitcoin nach, kommt der Wert doch in den Kaufplan');
  // Kraken weg: Coinbase springt ein; alles weg: keine falsche Meldung
  store.delete('crash'); store.delete('crashHit'); tkr = { ...base }; await W.watch(env, t(54)); krDown = true; tkr = { ...base, BTC: 41000 }; i0 = sent.length; w = await W.watch(env, t(54, 5)); ok(w.src === 'Coinbase' && w.sent.join() === 'buy:BTC1', 'Kraken nicht erreichbar: Coinbase springt ein'); cbDown = true; w = await W.watch(env, t(54, 6)); ok(w.error === 'keine Kurse' && sent.length === i0 + 1, 'Keine Kurse: keine falsche Meldung'); krDown = cbDown = false;
  // Ausgeschaltet
  store.delete('crash'); store.delete('crashHit'); tkr = { ...base }; await put({ notify: { crash: false }, updated: NOW + 21 }); await W.watch(env, t(80)); tkr = { ...base, BTC: 40500 }; i0 = sent.length; await W.watch(env, t(80, 3)); ok(sent.length === i0 && JSON.parse(store.get('crashHit')).BTC.n === 1, 'Ausgeschaltet: keine Nachricht, die App weiß trotzdem Bescheid');
  // Euro, ohne Crash-Kasse, Probe-Alarm, /crash
  await put({ cur: 'EUR', spot: { ...W0.spot, crash: 0 }, updated: NOW + 22 }); store.delete('crashHit'); store.delete('crash'); tkr = { ...base }; await W.watch(env, t(104)); tkr = { ...base, BTC: 42400 }; i0 = sent.length; await W.watch(env, t(104, 3)); m = last(i0); ok(/ein Drittel deiner Crash-Kasse/.test(m[0]) && /≈ 36.550 €/.test(m[0]) && /Trag in der App/.test(m[0]), 'Euro-Anzeige und Hinweis ohne Crash-Kasse');
  i0 = sent.length; const pr = await req('/api/crash/test', 'POST'); m = last(i0); ok(pr.status === 200 && /^🔔 <b>PROBE-ALARM/.test(m[0]) && /FLASH CRASH/.test(m[0]) && JSON.parse(store.get('crashHit')).log.length === 1, 'Probe-Alarm ist gekennzeichnet und ändert nichts');
  const sj = await (await req('/api/state')).json(); ok(sj.crash.R.BTC === 50000 && sj.crash.hit.BTC.n === 1 && sj.crash.log.length === 1 && sj.crash.chk > 0, 'App bekommt Kaufkurse und Stufen');
  tgQueue = ['/crash']; i0 = sent.length; clock = t(105); await W.run(env, clock, ctx); m = last(i0); ok(m.some(x => /Deine Kaufkurse für einen Flash Crash/.test(x) && /Bitcoin<\/b>: 42.500/.test(x)), 'Befehl /crash zeigt die Kaufkurse');
  const pg = await (await W.handle(new Request('https://x.dev/'), env)).text(); ok(/Flash-Crash-Wache: läuft jede Minute/.test(pg) && !/50000|crash.*900/.test(pg), 'Statusseite zeigt die Wache, aber keine Beträge');
  tkr = null; clock = NOW;
}

// Geld-Rotation: Wochen-Check am Montag, Start, Umschichten, Befehl
{ mkt = true; tkr = null; spx = i => 7000 * (1 - i * 0.0004) + (i % 7) * 12; const Mo = Date.UTC(2027, 2, 15); ok(new Date(Mo).getUTCDay() === 1 && MR.rotWeek(Mo + 5e7) === Mo && MR.rotWeek(Mo - 1) === Mo - 7 * 864e5, 'Die Woche beginnt am Montag um 0 Uhr UTC');
  const W0 = { wl: ['BTC', 'ETH', 'PAXG'], cur: 'USD', spot: { v: 2, method: 'zone', amt: 200, w: { BTC: 100 } } }, put = x => req('/api/settings', 'PUT', { settings: { ...W0, ...x } }), daily = async t => { clock = t; const c = JSON.parse(store.get('cache')); c.reportDay = null; store.set('cache', JSON.stringify(c)); const i0 = sent.length; await W.run(env, t, ctx); const m = sent.slice(i0).map(m => m.text).find(x => /Daily Update/.test(x)); return m; };
  store.set('cache', JSON.stringify({ ...JSON.parse(store.get('cache')), src: 'binance', rot: null, rotHi: 0, trend: null, trendTry: null, macro: null, reportDay: '2027-03-15', eveDay: '2027-03-15' })); await put({ updated: NOW + 40 });
  clock = Mo + 20 * 6e4; const s1 = await W.run(env, clock, ctx), R = s1.rot; ok(R && R.w === Mo && R.n === 3 && R.st.B.d === Mo - 864e5 && R.st.G.d === Mo - 3 * 864e5 && R.st.A.d === Mo - 3 * 864e5 && R.st.A.vol > 0 && Math.abs(R.st.A.p - 7000 * (1 - 2 * 0.0004) - 24) < 1 + 12, 'Wochenstand: Bitcoin bis Sonntag, Gold und Aktien bis Freitag'); console.log('  ', JSON.stringify(R));
  const st0 = await (await req('/api/state', 'GET')).json(); ok(st0.state.rot.w === Mo && st0.settings.rot.lv === 'mid' && st0.settings.rot.h === null, 'App bekommt den Wochenstand');
  let m = await daily(Mo + 6 * 36e5); console.log('  ' + m.split('\n').filter((x, i, a) => /Rotation/.test(x) || (i && /Rotation/.test(a[i - 1]))).join('\n  ')); ok(/Rotation, Wochen-Check:<\/b> Laut Regel gerade .*Aktien \d+ %/.test(m) && /deinen Betrag ein/.test(m), 'Montag ohne Betrag: Aufteilung und Hinweis'); ok(JSON.parse(store.get('cache')).rotHi === 1, 'Einmal vorgestellt');
  m = await daily(Mo + 30 * 36e5); ok(!/Rotation/.test(m), 'Dienstag ohne Betrag: keine Zeile');
  await put({ rot: { lv: 'mid', amt: 2000 }, updated: NOW + 41 }); m = await daily(Mo + (7 * 24 + 6) * 36e5); console.log('  ' + (m.split('🔄')[1] || '–').split(/\n\d+\. |\n\n/)[0].split('\n').join('\n  ')); ok(/Rotation starten: 2\D?000 \$ aufteilen/.test(m) && /• Aktien für [\d\s\u00a0\u202f.]+ \$ kaufen/.test(m) && /Der Rest \(/.test(m), 'Betrag eingetragen: Startaufteilung mit Beträgen');
  const px = { B: JSON.parse(store.get('cache')).trend.res.BTC.price, G: JSON.parse(store.get('cache')).trend.res.PAXG.price, A: JSON.parse(store.get('cache')).macro.items.find(x => x.id === 'SP500').v }, cfg = (await (await req('/api/state', 'GET')).json()).settings.rot, c1 = JSON.parse(store.get('cache')).rot, plan = MR.rotPlan(c1.st, c1.zone, cfg), done = MR.rotDone(cfg, MR.rotMoves(plan, cfg, px), px, clock);
  await put({ rot: done, updated: NOW + 42 }); m = await daily(Mo + (8 * 24 + 6) * 36e5); ok(!/Rotation/.test(m), 'Alles erledigt: an anderen Tagen keine Zeile'); await put({ updated: NOW + 43 }); ok((await (await req('/api/state', 'GET')).json()).settings.rot.h.t === done.h.t, 'Ältere App-Version löscht die Rotation nicht');
  m = await daily(Mo + (14 * 24 + 6) * 36e5); console.log('  ' + (m.split('🔄')[1] || '–').split(/\n\d+\. |\n\n/)[0].split('\n').join('\n  ')); ok(/Wochen-Check: nichts umschichten/.test(m) && /Dein Topf: /.test(m), 'Montag ohne Änderung: nichts umschichten');
  spx = i => 7000 * (1 + i * 0.0006); const c2 = JSON.parse(store.get('cache')); c2.macro = null; store.set('cache', JSON.stringify(c2)); clock = Mo + (21 * 24) * 36e5 + 20 * 6e4; await W.run(env, clock, ctx); m = await daily(Mo + (21 * 24 + 6) * 36e5); console.log('  ' + (m.split('🔄')[1] || '–').split(/\n\d+\. |\n\n/)[0].split('\n').join('\n  ')); ok(/Wochen-Check: umschichten/.test(m) && /• Aktien ganz verkaufen \([^)]+\)/.test(m) && /🔴 Aktien: [\d,]+ % unter der 200-Tage-Linie/.test(m), 'Aktien fallen unter die Linie: umschichten mit Grund');
  m = await daily(Mo + (22 * 24 + 6) * 36e5); ok(/\d+\. 🟡 <b>Rotation: umschichten<\/b>/.test(m), 'Noch nicht erledigt: am nächsten Tag erinnern');
  tgQueue = ['/rotation']; const i1 = sent.length; await W.run(env, clock + 9e5, ctx); const rm = sent.slice(i1).map(x => x.text).find(x => /🔄/.test(x)); console.log('  ' + rm.replace(/<[^>]+>/g, '').split('\n').join('\n  ')); ok(/umschichten/.test(rm) && /jeden Montag/.test(rm) && /#rotation/.test(rm), 'Befehl /rotation');
  // Ohne S&P-Daten am Montag: alter Stand bleibt, Bitcoin und Gold laufen weiter
  spx = i => i > 200 ? 0 : 7000; const c3 = JSON.parse(store.get('cache')); c3.macro = null; store.set('cache', JSON.stringify(c3)); clock = Mo + (28 * 24 + 1) * 36e5; let s3 = await W.run(env, clock, ctx); ok(s3.rot.w === Mo + 21 * 864e5, 'Unvollständig in der Nacht: warten'); clock = Mo + (28 * 24 + 5.3) * 36e5; s3 = await W.run(env, clock, ctx); ok(s3.rot.w === Mo + 28 * 864e5 && s3.rot.n < 3 && s3.rot.st.A, 'Am Morgen gilt für Aktien der alte Stand');
  fredDown = true; spyx = i => 730 - i * 0.2; const c4 = JSON.parse(store.get('cache')); c4.macro.t = 0; store.set('cache', JSON.stringify(c4)); clock += 9e5; const s4 = await W.run(env, clock, ctx), sp = s4.macro.find(x => x.id === 'SP500'); ok(sp.src === 'Kraken' && sp.v > 7200 && sp.v < 7300 && s4.rot.n === 3 && s4.rot.st.A.p > s4.rot.st.A.sma, 'FRED nicht erreichbar: S&P 500 kommt von Kraken'); { const q = s4.macro.find(x => x.id === 'NASDAQCOM'); ok(q.name === 'Nasdaq 100 (QQQ)' && q.v > 700 && q.v < 740 && Math.abs(q.chg) < 0.1 && !q.rs, 'Nasdaq kommt dann auch von Kraken'); } const pg2 = await (await W.handle(new Request('https://x.dev/'), env)).text(); console.log('   ' + pg2.split('\n').filter(x => /Wirtschaft|Rotation/.test(x)).join('\n   ')); ok(/S&P 500 7\D?2\d\d vom .* \(Kraken\), Fehler: DGS10: HTTP 403/.test(pg2), 'Statusseite nennt Quelle und Fehler'); fredDown = false; spyx = null; spx = null; }

// Chancen-Topf: Altcoins einmal am Tag, Käufe und Verkäufe am Montag
{ mkt = true; tkr = null; spx = i => 7000 * (1 - i * 0.0004) + (i % 7) * 12; const Mo = Date.UTC(2027, 3, 19), D = 864e5, show = m => console.log('  ' + (m.split('🔄')[1] || '–').split(/\n\d+\. |\n\n/)[0].replace(/<[^>]+>/g, '').split('\n').join('\n  '));
  const put = x => req('/api/settings', 'PUT', { settings: { wl: ['BTC', 'ETH', 'PAXG'], cur: 'USD', spot: { v: 2, method: 'zone', amt: 200, w: { BTC: 100 } }, ...x } }), night = async t => { for (let j = 0; j < 3; j++) { clock = t + j * 9e5; await W.run(env, clock, ctx); } }, daily = async t => { clock = t; const c = JSON.parse(store.get('cache')); c.reportDay = null; store.set('cache', JSON.stringify(c)); const i0 = sent.length; await W.run(env, t, ctx); return sent.slice(i0).map(m => m.text).find(x => /Daily Update/.test(x)); };
  const up = (p, g) => i => p * (1 - i * g), dn = (p, g) => i => p * (1 + i * g); altP = { BTC: up(90000, 0.001), SUI: up(4, 0.004), VVV: up(30, 0.005), TAO: up(400, 0.0045), RENDER: up(9, 0.0042), HYPE: i => i === 20 ? 90 : up(70, 0.004)(i), rest: dn(10, 0.002) };
  store.set('cache', JSON.stringify({ ...JSON.parse(store.get('cache')), src: 'binance', rot: null, trend: null, trendTry: null, alt: null, altTry: null, macro: null, reportDay: '2027-04-19', eveDay: '2027-04-19' })); await put({ rot: { lv: 'mid', amt: 1000 }, updated: NOW + 60 });
  const c0 = calls; clock = Mo + 20 * 6e4; let s1 = await W.run(env, clock, ctx); ok(s1.trend.res.BTC && !s1.alt, 'Trend und Chancen-Topf laufen nicht im selben Durchlauf'); clock += 9e5; s1 = await W.run(env, clock, ctx);
  ok(s1.alt && s1.alt.w === Mo && Object.keys(s1.alt.c).length === 21 && s1.alt.c.SUI.d === Mo - D && s1.alt.c.SUI.p === s1.alt.c.SUI.hi && s1.alt.d.SUI.p > 0 && !s1.errors.length, 'Alle 20 Coins und Bitcoin mit Wochenstand'); clock += 9e5; const s2 = await W.run(env, clock, ctx); ok(s2.alt.t === s1.alt.t, 'Nur einmal am Tag gerechnet'); console.log('   Speicherbedarf', JSON.stringify(s1.alt).length, 'Zeichen');
  let m = await daily(Mo + 6 * 36e5); show(m); ok(/Venice \(VVV\) für 20 \$ kaufen, neuer Ausbruch/.test(m) && /Bittensor \(TAO\)/.test(m) && /Sui \(SUI\)/.test(m) && !/Render \(RENDER\)/.test(m) && !/Hyperliquid/.test(m.split('🌱')[0]) && /🌱 Chancen-Topf: offen\./.test(m), 'Montag, Bitcoin über der Linie: starke Coins kaufen, höchstens 2 je Thema');
  const C = JSON.parse(store.get('cache')), cfg = (await (await req('/api/state', 'GET')).json()).settings.rot, px = { B: C.trend.res.BTC.price, G: C.trend.res.PAXG.price, A: C.macro.items.find(x => x.id === 'SP500').v, X: Object.fromEntries(Object.entries(C.alt.d).map(([k, v]) => [k, v.p])) }, M = MR.rotMoves(MR.rotPlan(C.rot.st, C.rot.zone, cfg), cfg, px, MR.altPlan(C.alt.c, cfg)), done = MR.rotDone(cfg, M, px, clock); ok(Object.keys(done.h.X).sort().join() === 'SUI,TAO,VVV', 'Erledigt: drei Coins gemerkt');
  await put({ rot: done, updated: NOW + 61 }); ok(JSON.stringify((await (await req('/api/state', 'GET')).json()).settings.rot.h.X) === JSON.stringify(done.h.X), 'Server behält die Coins'); m = await daily(Mo + (24 + 6) * 36e5); ok(!/Rotation/.test(m), 'Dienstag: keine Zeile');
  // Woche 2: Sui fällt unter seine Linie, Venice hat sich vervierfacht, ein Kurs fehlt
  const w2 = Mo + 7 * D; altP = { ...altP, SUI: i => i < 9 ? 1.2 : up(4, 0.004)(i - 7), VVV: i => i < 5 ? 128 : up(30, 0.005)(i - 7), miss: 'TAO' }; await night(w2 + 20 * 6e4); m = await daily(w2 + 6 * 36e5); show(m); ok(/Sui \(SUI\) ganz verkaufen \(\d+ \$\), unter seiner 100-Tage-Linie/.test(m) && /Venice \(VVV\) für \d+ \$ verkaufen, Gewinn mitnehmen/.test(m) && !/Bittensor \(TAO\) (für|ganz)/.test(m) && /Render \(RENDER\)|Drin:/.test(m), 'Verkaufen unter der Linie, Gewinn mitnehmen, ohne Kurs nichts tun');
  // Woche 3: Bitcoin unter der Linie, alles raus und Topf zu
  const w3 = w2 + 7 * D; altP = { ...altP, BTC: dn(60000, 0.002), miss: null }; await night(w3 + 20 * 6e4); m = await daily(w3 + 6 * 36e5); show(m); ok(/Bittensor \(TAO\) ganz verkaufen \(\d+ \$\), Bitcoin ist unter seiner 100-Tage-Linie/.test(m) && /🌱 Chancen-Topf \(KI, Tokenisierung und Co\.\): zu\. Er öffnet, wenn Bitcoin die Woche über rund 66\D?100 \$ schließt/.test(m), 'Bitcoin unter der Linie: alles verkaufen, Topf zu');
  tgQueue = ['/rotation']; const i1 = sent.length; await W.run(env, clock + 9e5, ctx); const rm = sent.slice(i1).map(x => x.text).find(x => /🔄/.test(x)); console.log('  ' + rm.replace(/<[^>]+>/g, '').split('\n').join('\n  ')); ok(/Stärkstes Thema: KI, vorne Venice/.test(rm), '/rotation nennt das stärkste Thema');
  const pg = await (await W.handle(new Request('https://x.dev/'), env)).text(); console.log('   ' + pg.split('\n').find(x => /Chancen-Topf/.test(x))); ok(/Chancen-Topf: 03\.05\. .*20 von 20 Coins, zu \(Bitcoin −/.test(pg), 'Statusseite zeigt den Chancen-Topf');
  await put({ rot: { ...done, use: { X: false } }, updated: NOW + 62 }); m = await daily(w3 + 30 * 36e5); show(m); ok(/Chancen-Topf ausgeschaltet/.test(m) && !/🌱/.test(m), 'Ausgeschaltet: Coins verkaufen, keine Zeile mehr');
  altP = null; await put({ rot: {}, updated: NOW + 63 }); clock = NOW; }

// Trading-Bot (Spielgeld): kauft nach einem Ausbruch und nach dem Wochenschluss, verkauft beim Stop, meldet alles im Daily Update
{ mkt = true; tkr = null; const D = 864e5, Mo = Date.UTC(2027, 5, 7), iso = t => new Date(t).toISOString().slice(0, 10), K = k => JSON.parse(store.get(k)); ok(new Date(Mo).getUTCDay() === 1, 'Start an einem Montag');
  const R = (day, o = {}) => Object.fromEntries(MR.TRADE.map(s => [s, { code: 'out', price: 100, close: 100, t: day - D, atr: 5, loP: 80, hi55: 120, s200: 90, up200: true, btcUp: true, dist: -1 / 6, strength: 1.1, brk: false, ...(o[s] || {}) }])), rot = (w, g, a) => ({ w, t: w, n: 3, zone: false, st: { B: { p: 100, sma: 90, vol: 0.5, d: w - D }, G: { p: g, sma: 4000, vol: 0.2, d: w - 3 * D }, A: { p: a, sma: 6500, vol: 0.15, d: w - 3 * D } } });
  const put = x => req('/api/settings', 'PUT', { settings: { wl: ['BTC', 'ETH', 'PAXG'], cur: 'USD', spot: { v: 2, method: 'zone', amt: 200, w: { BTC: 100 } }, ...x } }), set = (day, res, r) => { const c = K('cache'); store.set('cache', JSON.stringify({ ...c, src: 'binance', trend: { day: iso(day), t: day + 1e6, v: 3, res }, rot: r, alt: { ...c.alt, day: iso(day), v: 1 }, macro: { ...(c.macro || {}), t: day + 9e5, v: 4, items: [{ id: 'SP500', name: 'S&P 500', v: 7000, chg: 0, d: iso(day), unit: '', mode: 'pct', rs: r.st.A && { ...r.st.A, w: r.w } }] }, reportDay: iso(day), eveDay: iso(day), botSeen: day - 1 })); };
  const night = async day => { clock = day + 20 * 6e4; const st = await W.run(env, clock, ctx); clock += 9e5; await W.run(env, clock, ctx); return st; }, daily = async day => { clock = day + 5 * 36e5; const c = K('cache'); c.reportDay = null; store.set('cache', JSON.stringify(c)); const i0 = sent.length; await W.run(env, clock, ctx); const m = sent.slice(i0).map(m => m.text).find(x => /Daily Update/.test(x)), t = m.split('\n').filter((x, i, a) => { while (i > 0 && /^    /.test(a[i])) i--; return /🤖/.test(a[i]); }).join('\n'); console.log('  ' + t.replace(/<[^>]+>/g, '').split('\n').join('\n  ')); return t; };
  await put({ bot: { amt: 1000, lv: 'mid', fee: 0.4, id: 77 }, updated: NOW + 80 }); ok((await (await req('/api/state')).json()).settings.bot.id === 77, 'Bot-Einstellungen werden gespeichert'); await put({ updated: NOW + 81 }); ok(K('settings').bot.id === 77, 'Ältere App-Version löscht die Bot-Einstellungen nicht');
  // Montag: Solana bricht aus, Gold über der Linie, Aktien darunter
  set(Mo, R(Mo, { SOL: { brk: true, close: 101, price: 101, strength: 1.3 }, PAXG: { price: 4200 } }), rot(Mo, 4200, 6400)); let p0 = kvPuts, st1 = await night(Mo), z = K('bot'); const f = 0.005, soll = 1000 * 0.01 / 15 * 101;
  ok(z.id === 77 && Object.keys(z.pos).sort().join() === 'PAXG,SOL' && Math.abs(z.pos.PAXG.q * 4200 - 250) < 0.01 && Math.abs(z.pos.SOL.q * 101 - (1000 - 250 * f) * 0.01 / 15 * 101) < 0.05 && Math.abs(z.pos.SOL.st - 86) < 1e-9 && Math.abs(z.cash - (1000 - (250 + z.pos.SOL.q * 101) * (1 + f))) < 1e-6, `Kauf: Gold 25 %, Solana nach Risiko (rund ${soll.toFixed(0)} $), Gebühren abgezogen`);
  ok(st1.bot && st1.bot.pos.SOL && !st1.errors.some(x => /Bot/.test(x)), 'App bekommt den Stand'); let m = await daily(Mo); ok(/Bot kauft Gold<\/b> \(Spielgeld\): 250 \$ zu/.test(m) && /Verkauft wird erst nach einem Wochenschluss/.test(m) && /Bot kauft Solana<\/b> \(Spielgeld\): 67,\d\d \$ zu 101,00\D\$\. Stop 86,00\D\$ \(−14,9 %\)/.test(m) && /Kontostand 99\d \$ \(−0,2 % seit /.test(m), 'Daily Update nennt die Käufe mit Betrag und Stop');
  // Dienstag: nichts Neues, nur eine Zeile. Zweimal am Tag wird nicht gehandelt
  const w1 = JSON.stringify(K('bot').pos); await W.run(env, clock + 9e5, ctx); ok(JSON.stringify(K('bot').pos) === w1, 'Am selben Tag kein zweiter Handel');
  set(Mo + D, R(Mo + D, { SOL: { close: 140, price: 140, brk: true, strength: 1.5, loP: 90 }, PAXG: { price: 4200 } }), rot(Mo, 4200, 6400)); await night(Mo + D); z = K('bot'); ok(Math.abs(z.pos.SOL.st - 125) < 1e-9 && z.log.length === 0, 'Stop wandert mit'); m = await daily(Mo + D); ok(/heute kein Trade/.test(m) && /Solana \+\d\d,\d %/.test(m) && !/Worauf/.test(m), 'Dienstag: kein Trade, Gewinn sichtbar');
  // Mittwoch: Schluss unter dem Stop
  set(Mo + 2 * D, R(Mo + 2 * D, { SOL: { close: 120, price: 121, strength: 1.2, loP: 90 }, PAXG: { price: 4200 } }), rot(Mo, 4200, 6400)); await night(Mo + 2 * D); z = K('bot'); ok(!z.pos.SOL && z.log[0].s === 'SOL' && z.log[0].why === 'stop' && z.log[0].g > 0 && z.n === 1 && z.win === 1 && z.eq.length === 3, 'Schluss unter dem Stop: verkauft'); m = await daily(Mo + 2 * D); ok(/Bot verkauft Solana<\/b> \(Spielgeld\) zu 121,00\D\$: \+18,\d %, \+12,\d\d \$ nach Gebühren\. Grund: Stop erreicht/.test(m), 'Daily Update nennt den Verkauf mit Gewinn');
  // Nächster Montag: Gold schließt die Woche unter der Linie, Bitcoin gesperrt
  const M2 = Mo + 7 * D; set(M2, R(M2, { BTC: { btcUp: false, price: 80, s200: 100 }, PAXG: { price: 3900 } }), rot(M2, 3900, 6400)); await night(M2); z = K('bot'); ok(!z.pos.PAXG && z.log[0].why === 'linie' && z.log[0].g < 0 && z.wk.G === M2, 'Gold unter der Linie: nach dem Wochenschluss verkauft'); m = await daily(M2); ok(/Bot verkauft Gold/.test(m) && /• Coins: gesperrt, weil Bitcoin 20 % unter seiner 200-Tage-Linie liegt \(100,0 \$\)/.test(m) && /• Gold: 2,5 % unter der 200-Tage-Linie\. Kauf ab einem Wochenschluss über rund 4\D?000 \$/.test(m) && /Läuft er wie im Test\? \d von 4 Punkten/.test(m), 'Montag: Wochenstand mit Gründen');
  tgQueue = ['/bot']; let i1 = sent.length; await W.run(env, clock + 9e5, ctx); const bm = sent.slice(i1).map(x => x.text).find(x => /🤖/.test(x)); console.log('  ' + bm.replace(/<[^>]+>/g, '').split('\n').join('\n  ')); ok(/2 abgeschlossene Trades, 1 davon im Plus/.test(bm) && /Läuft er wie im Test\?<\/b> \d von 4/.test(bm) && /bewegt kein echtes Geld/.test(bm) && !/undefined|NaN|null/.test(bm), 'Befehl /bot');
  clock = M2 + 20 * 36e5; { const c = K('cache'); c.eveDay = null; store.set('cache', JSON.stringify(c)); } i1 = sent.length; await W.run(env, clock, ctx); const em = sent.slice(i1).map(x => x.text).find(x => /Abend-Update ·/.test(x)); ok(/• Bot, Coins: gesperrt/.test(em) && /• Bot, Gold: /.test(em), 'Abend-Update: worauf der Bot wartet');
  const pg = await (await W.handle(new Request('https://x.dev/'), env)).text(), pl = pg.split('\n').find(x => /Trading-Bot/.test(x)); console.log('   ' + pl); ok(/0 offene und 2 abgeschlossene Trades/.test(pl) && !/\$/.test(pl), 'Statusseite: Bot ohne Beträge');
  // Neu starten und pausieren
  await put({ bot: { amt: 500, lv: 'high', fee: 0.1, id: 78, on: false }, updated: NOW + 82 }); const M3 = M2 + D; set(M3, R(M3, { SOL: { brk: true, close: 101, price: 101 }, PAXG: { price: 4200 } }), rot(M2, 4200, 6400)); await night(M3); z = K('bot'); ok(z.id === 78 && z.start === 500 && !Object.keys(z.pos).length && z.n === 0, 'Neu gestartet mit 500 $, Pause: kein Kauf'); m = await daily(M3); ok(/macht Pause/.test(m), 'Pause steht im Daily Update');
  // Veraltete Kurse: nicht handeln
  const old = W.botTick({ ...MR.botNew({ id: 5 }, 0), id: 5 }, { trend: { v: 3, day: '2027-01-01', res: R(M3, { SOL: { brk: true } }) } }, { id: 5, on: true, amt: 1000, lv: 'mid', fee: 0.4 }, M3); ok(!old.changed && !Object.keys(old.z.pos).length, 'Mit Kursen von gestern wird nicht gehandelt');
  await put({ updated: NOW + 83 }); clock = NOW; }

// Trade-Tagebuch, Tagesstand und Wochenrückblick am Sonntag
{ const K = k => JSON.parse(store.get(k) || 'null'), So = Date.UTC(2027, 5, 13), h = 36e5; // Sonntag, Sommerzeit: 21 Uhr Wien = 19 Uhr UTC
  const J = [{ id: 'a', s: 'PAXG', d: -1, e: 4000, x: 3880, q: 0.5, st: 4060, t0: So - 5 * 864e5, t1: So - 3 * 864e5, f: 0.1, w: 'ziel' }, { id: 'b', s: 'BTC', d: 1, e: 60000, x: 59000, q: 0.01, st: 59000, t0: So - 2 * 864e5, t1: So - 864e5, f: 0.1, w: 'stop' }, { id: 'c', s: 'BTC', d: 1, e: 60000, x: 61000, q: 0.01, t0: 1, t1: So - 40 * 864e5, f: 0.1, w: 'plan', n: 'x<b>' }];
  await req('/api/settings', 'PUT', { settings: { cur: 'USD', wl: ['BTC', 'ETH', 'PAXG'], spot: { method: 'zone', amt: 100, res: 500, w: { BTC: 100 }, pf: [{ sym: 'BTC', qty: 0.1, avg: 50000 }] }, jr: J, updated: Date.now() + 1e11 } }); ok(K('settings').jr.length === 3, 'Tagebuch wird gespeichert');
  let c = K('cache'); c.reportDay = null; c.eveDay = null; c.weekDay = null; store.set('cache', JSON.stringify(c)); clock = So - 864e5 + 5 * h; await W.run(env, clock, ctx); const H = K('hist'); ok(H.length >= 1 && H[H.length - 1].length === 11 && H[H.length - 1][1] > 500 && H[H.length - 1][8] > 0, 'Tagesstand mit dem Daily Update gespeichert');
  clock = So + 5 * h; await W.run(env, clock, ctx);
  store.set('hist', JSON.stringify([['2027-06-05', 1000, 1000, 0, 0, 0, 0, 1000, 50000, 4000, 7000], ['2027-06-12', 1100, 1100, 0, 0, 0, 0, 1010, 45000, 4100, 7070]]));
  clock = So + 19 * h; let i = sent.length; await W.run(env, clock, ctx); ok(!sent.slice(i).some(m => /Wochenrückblick ·/.test(m.text)), 'Sonntag 21 Uhr: zuerst das Abend-Update'); clock += 15 * 6e4; i = sent.length; await W.run(env, clock, ctx); const w = (sent.slice(i).find(m => /Wochenrückblick ·/.test(m.text)) || {}).text || ''; console.log('  ' + w.split('\n').join('\n  '));
  ok(/7\. Juni bis 13\. Juni/.test(w) && /2 beendet, 1 im Plus/.test(w) && /Gold Short \+/.test(w) && /Seit Beginn: 3 Trades/.test(w) && /Bitcoin −10,0 %, Gold \+2,5 %/.test(w) && /\+100 \$ seit Samstag/.test(w) && /Bot \(Spielgeld\): 1\D?010 \$, diese Woche \+1,0 %/.test(w), 'Wochenrückblick 15 Minuten später: Trades, Geld, Markt, Bot');
  clock += 15 * 6e4; i = sent.length; await W.run(env, clock, ctx); ok(!sent.slice(i).some(m => /Wochenrückblick ·/.test(m.text)), 'Wochenrückblick nur einmal'); tgQueue = ['/woche']; clock += 15 * 6e4; i = sent.length; await W.run(env, clock, ctx); ok(sent.slice(i).some(m => /Wochenrückblick ·/.test(m.text)), '/woche liefert ihn jederzeit');
  ok((await (await req('/api/hist')).json()).hist.length >= 2, 'App bekommt den Verlauf'); }

// ---------- Telegram als Fernbedienung ----------
{ const K = k => JSON.parse(store.get(k) || 'null'), echt = Date.now, wait = [], cx = { exports: ctx.exports, waitUntil: q => wait.push(q) }, H = 'https://market-radar.stefan.workers.dev'; clock = Date.UTC(2027, 6, 7, 5, 0); Date.now = () => clock;
  tkr = { BTC: 40000, ETH: 2000, SOL: 100, XRP: 1, PAXG: 3700, EUR: 1.1 }; let uid = 70000, mid = 500, i;
  const los = async (u, sec, key = {}) => { i = sent.length; const r = await W.handle(new Request(H + '/tg', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': sec, ...key }, body: JSON.stringify({ update_id: ++uid, ...u }) }), env, cx); await Promise.all(wait.splice(0)); return { status: r.status, neu: sent.slice(i), txt: sent.slice(i).map(m => m.text).join('\n') }; };
  const sec = await W.hookSecret(env), sag = (text, id = 42) => { clock += 6e4; return los({ message: { message_id: ++mid, chat: { id, type: 'private' }, from: { id, first_name: 'Stefan' }, text } }, sec); };
  const tipp = (m, data, id = 42) => { clock += 6e4; api.length = 0; return los({ callback_query: { id: 'q', from: { id }, data, message: { message_id: m.message_id || 77, chat: { id, type: 'private' }, text: 'x', reply_markup: m.reply_markup } } }, sec); }, toast = () => (api.find(x => x[0] === 'answerCallbackQuery') || [0, {}])[1].text || '', knopf = (m, re) => m.reply_markup.inline_keyboard.flat().find(b => re.test(b.text));
  // Direkter Draht
  await W.handle(new Request('https://x.workers.dev/'), env, cx); await W.handle(new Request('https://abc123-market-radar.stefan.workers.dev/'), env, cx); await Promise.all(wait.splice(0)); ok(!K('hook'), 'Fremde und Vorschau-Adressen werden nicht gemerkt'); await W.handle(new Request(H + '/'), env, cx); await Promise.all(wait.splice(0)); ok(K('hook').url === H && !K('hook').ok, 'Server lernt seine eigene Adresse');
  let c = K('cache'); c.reportDay = '2027-07-07'; c.eveDay = '2027-07-06'; store.set('cache', JSON.stringify(c)); const t0 = K('tg'); delete t0.neu; store.set('tg', JSON.stringify(t0)); i = sent.length; api.length = 0; await W.run(env, clock, ctx); const sw = api.find(x => x[0] === 'setWebhook'); ok(sw && sw[1].url === H + '/tg' && sw[1].secret_token === sec && sec.length === 64 && K('hook').ok && sent.slice(i).filter(m => /Fernbedienung/.test(m.text) && m.reply_markup.keyboard).length === 1, 'Direkter Draht eingerichtet, einmal vorgestellt, mit Tasten');
  clock += 9e5; i = sent.length; api.length = 0; tgQueue = ['/status']; await W.run(env, clock, ctx); ok(!sent.slice(i).some(m => /Fernbedienung/.test(m.text)) && tgQueue.length === 1 && !api.length, 'Danach wird nicht mehr nachgefragt'); tgQueue = [];
  let x = await los({ message: {} }, 'falsch'); ok(x.status === 404 && !x.neu.length, 'Ohne geheimes Kennwort: abgelehnt'); x = await sag('/trades', 4711); ok(/privat/.test(x.txt) && x.neu[0].chat_id === 4711, 'Fremde bekommen keine Daten');
  // Trades per Text
  const set0 = K('settings'); set0.trades = []; set0.al = []; set0.cur = 'USD'; set0.acct = { acc: 5000, risk: 1, lev: 1 }; set0.plan = { on: true, lv: 'mid', T: 5000, C: 100 }; set0.jr = []; set0.jf = 0.1; store.set('settings', JSON.stringify(set0)); const up0 = set0.updated;
  x = await sag('Gold short 3.750, Stop 3.850 Ziel 3.600 Menge 0,5'); console.log('  ' + x.txt.replace(/\n/g, '\n  ')); let T = K('settings').trades; ok(T.length === 1 && T[0].sym === 'PAXG' && T[0].dir === -1 && T[0].e === 3750 && T[0].stop === 3850 && T[0].target === 3600 && T[0].qty === 0.5 && K('settings').updated > up0 && /Beim Stop verlierst du 50 \$, das sind 1,0 % vom Trading-Konto/.test(x.txt) && /1 : 1,5/.test(x.txt), 'Trade per Nachricht eingetragen');
  const alt = uid; uid--; x = await sag('Gold short 3.750'); ok(!x.neu.length && K('settings').trades.length === 1 && alt === uid, 'Doppelt zugestellte Nachricht zählt nur einmal'); x = await sag('Stop Gold 3800'); ok(K('settings').trades[0].stop === 3800 && K('settings').trades[0].s0 === 3850 && /Börse/.test(x.txt), 'Stop per Nachricht geändert'); x = await tipp(x.neu[0], knopf(x.neu[0], /Rückgängig/).callback_data); ok(K('settings').trades[0].stop === 3850 && api.some(y => y[0] === 'editMessageText'), 'Rückgängig stellt den alten Stop her');
  x = await sag('/trades'); console.log('  ' + x.txt.replace(/\n/g, '\n  ')); ok(/🟢 <b>Gold Short<\/b> 1,3|🟢 <b>Gold Short<\/b> \+1,3 % \(\+0,5 R\) \+25,00 \$|\+25 \$/.test(x.txt) && knopf(x.neu[0], /Gold Short ist zu/), 'Liste der offenen Trades mit Kurs und Knopf');
  for (const q of ['Soll ich Gold kaufen?', 'gold short', 'hallo wie gehts dir heute so']) { x = await sag(q); ok(K('settings').trades.length === 1 && x.neu.length === 1, `„${q}“ trägt nichts ein`); } x = await sag('Gold long 3700 Stop 3900'); ok(/Stop passt nicht/.test(x.txt) && K('settings').trades.length === 1, 'Unsinniger Stop wird abgelehnt'); x = await sag('BTC long 40 000'); ok(K('settings').trades.length === 2 && /Ohne Stop/.test(x.txt) && /Stop Bitcoin 38800/.test(x.txt), 'Trade ohne Stop: Hinweis'); await tipp(x.neu[0], knopf(x.neu[0], /Rückgängig/).callback_data);
  x = await sag('Gold zu 3.700'); console.log('  ' + x.txt.replace(/\n/g, '\n  ')); let S1 = K('settings'); ok(!S1.trades.length && S1.jr.length === 1 && S1.jr[0].x === 3700 && S1.jr[0].w === 'plan' && S1.plan.T > 5020 && S1.plan.T < 5025 && S1.acct.acc === S1.plan.T && /Gold Short ist zu bei 3.700/.test(x.txt), 'Trade per Nachricht geschlossen, Ergebnis im Tagebuch'); const zu = x.neu[0];
  await tipp(zu, knopf(zu, /Bauch/).callback_data); ok(K('settings').jr[0].w === 'bauch' && /Bauch/.test(toast()), 'Grund nachtragen'); await tipp(zu, knopf(zu, /Rückgängig/).callback_data); S1 = K('settings'); ok(S1.trades.length === 1 && !S1.jr.length && S1.plan.T === 5000, 'Schließen rückgängig: Trade wieder da, Tagebuch leer');
  // Kauf ins Portfolio
  x = await sag('Bitcoin gekauft für 100 €'); let pf = K('settings').spot.pf.find(e => e.sym === 'BTC'), vor = set0.spot.pf.find(e => e.sym === 'BTC'); ok(Math.abs(pf.qty - ((vor && vor.qty) || 0) - 110 / 40000) < 1e-9, 'Kauf in Euro kommt ins Portfolio'); await tipp(x.neu[0], knopf(x.neu[0], /Rückgängig/).callback_data); x = await sag('5 BTC verkauft bei 41000'); ok(/Du hast nur/.test(x.txt), 'Mehr verkaufen als da ist geht nicht');
  // Kurs-Alarme, geprüft in der Minuten-Wache
  x = await sag('/alarm gold 4000 Gewinn mitnehmen'); ok(K('settings').al.length === 1 && K('settings').al[0].d === 1 && /Gold über 4.000/.test(x.txt), 'Alarm gestellt'); x = await sag('Alarm Bitcoin unter 38.000'); ok(K('settings').al[1].d === -1, 'Alarm nach unten'); x = await sag('Alarm Bitcoin unter 45.000'); ok(K('settings').al.length === 2 && /steht schon bei/.test(x.txt), 'Alarm, der sofort auslösen würde, wird abgelehnt');
  i = sent.length; clock += 6e4; await W.watch(env, clock); ok(!sent.slice(i).some(m => /🔔/.test(m.text)), 'Alarm wartet'); tkr = { ...tkr, PAXG: 4010 }; clock += 6e4; await W.watch(env, clock); let al = sent.slice(i).filter(m => /🔔/.test(m.text)); ok(al.length === 1 && /Gold über 4.000/.test(al[0].text) && /gewinn mitnehmen/.test(al[0].text), 'Alarm löst aus, mit Notiz'); clock += 20 * 6e4; await W.watch(env, clock); ok(sent.slice(i).filter(m => /🔔/.test(m.text)).length === 1 && (await (await req('/api/state')).json()).al[K('settings').al[0].id] > 0, 'Alarm nur einmal, App weiß davon');
  await tipp(al[0], knopf(al[0], /Noch einmal/).callback_data); ok(K('settings').al[0].r === 1, 'Alarm wieder scharf'); i = sent.length; clock += 6e4; await W.watch(env, clock); ok(sent.length === i, 'Kurs noch darüber: kein zweiter Alarm'); tkr = { ...tkr, PAXG: 3900 }; clock += 6e4; await W.watch(env, clock); tkr = { ...tkr, PAXG: 4005 }; clock += 6e4; await W.watch(env, clock); ok(sent.slice(i).filter(m => /🔔/.test(m.text)).length === 1, 'Nach dem nächsten Überschreiten kommt er wieder');
  tkErr = 'PAXG'; i = sent.length; clock += 11 * 6e4; const w = await W.watch(env, clock); ok(!w.error && w.R.BTC > 0 && w.src === 'Kraken', 'Kennt die Börse einen Alarm-Wert nicht mehr, läuft die Crash-Wache trotzdem'); tkErr = null; x = await sag('Alarme'); ok(/Bitcoin unter 38.000/.test(x.txt) && x.neu[0].reply_markup.inline_keyboard.length === 2, 'Liste der Alarme'); await tipp(x.neu[0], x.neu[0].reply_markup.inline_keyboard[0][0].callback_data); ok(K('settings').al.length === 1, 'Alarm gelöscht');
  // Heute: Liste mit Knöpfen, sofort und ohne den Zwischenstand zu verändern
  bear = true; const s2 = K('settings'); s2.spot = { ...s2.spot, method: 'zone', w: { BTC: 100 }, res: 400, amt: 100, accM: '2027-07', doneT: 0, pf: [{ sym: 'BTC', qty: 0.1, avg: 50000 }], hotT: {} }; store.set('settings', JSON.stringify(s2)); const vorher = store.get('cache'), logV = store.get('log'); x = await sag('☀️ Heute'); const day = x.neu.find(m => /Daily Update ·/.test(m.text)); ok(day && store.get('cache') === vorher && store.get('log') === logV && x.neu.length === 1 && api.length >= 0, '„Heute“ antwortet sofort und ändert sonst nichts'); console.log('  Knöpfe:', day.reply_markup.inline_keyboard.flat().map(b => b.text + ' [' + b.callback_data + ']').join(' | ')); ok(day.reply_markup.inline_keyboard.flat().every(b => b.callback_data.length <= 64), 'Knöpfe passen in das Limit von Telegram');
  day.message_id = 88; const kn = knopf(day, /Nachgekauft/), betrag = +kn.callback_data.match(/BTC([\d.]+)/)[1]; x = await tipp(day, kn.callback_data); console.log('  ' + x.txt); let sp = K('settings').spot; ok(Math.abs(sp.pf[0].qty - 0.1 - betrag / 40000) < 1e-9 && Math.abs(sp.res - (400 - betrag)) < 0.01 && sp.doneT === clock && api.some(y => y[0] === 'editMessageReplyMarkup' && y[1].reply_markup.inline_keyboard.flat().some(b => /Erledigt/.test(b.text))), 'Knopf „Nachgekauft“: Portfolio und Kasse stimmen'); const best = x.neu[0];
  x = await tipp(day, kn.callback_data); ok(!x.neu.length && /schon eingetragen/.test(toast()), 'Zweimal tippen zählt einmal'); await tipp(best, knopf(best, /Rückgängig/).callback_data); sp = K('settings').spot; ok(sp.pf[0].qty === 0.1 && sp.res === 400 && !sp.doneT && api.some(y => y[0] === 'editMessageReplyMarkup' && y[1].message_id === 88), 'Rückgängig: alles wie vorher, Knopf wieder da');
  x = await tipp(best, knopf(best, /Rückgängig/).callback_data); ok(/zu lange her/.test(toast()), 'Rückgängig nur einmal'); x = await tipp(day, kn.callback_data.replace(/^b\|\d+/, 'b|20000')); ok(/schon älter/.test(toast()) && K('settings').spot.pf[0].qty === 0.1, 'Knöpfe aus alten Nachrichten tun nichts mehr'); x = await tipp(day, kn.callback_data, 4711); ok(/privat/.test(toast()) && K('settings').spot.pf[0].qty === 0.1, 'Fremde können nichts antippen');
  x = await sag('Geld'); console.log('  ' + x.txt.replace(/\n/g, '\n  ')); ok(/Dein Geld: /.test(x.txt) && /Langfristig<\/b> 4.400/.test(x.txt) && /Trading<\/b> 5.000/.test(x.txt), '„Geld“ zeigt die Töpfe'); x = await sag('gold'); ok(/Gold: 4.005/.test(x.txt), 'Nur ein Name: aktueller Kurs'); x = await los({ message: { message_id: 1, chat: { id: 42, type: 'private' }, from: { id: 42 }, voice: {} } }, sec); ok(/Mikrofon/.test(x.txt), 'Sprachnachricht: Hinweis aufs Diktieren');
  const sv = store.get('settings'); store.delete('settings'); x = await sag('Gold short 3750 Stop 3850'); ok(/App mit dem Server verbunden/.test(x.txt) && !store.has('settings'), 'Ohne verbundene App wird nichts angelegt'); store.set('settings', sv);
  const page = await (await W.handle(new Request(H + '/'), env, cx)).text(); ok(/Telegram: antwortet sofort/.test(page), 'Statusseite zeigt den direkten Draht'); store.delete('hook'); Date.now = echt; tkr = null; bear = false; }

// ---------- OKX nur mit Leserecht ----------
{ const { createHmac } = await import('node:crypto'), K = k => JSON.parse(store.get(k)), sg = await W.okxSign('geheim', '2020-12-08T09:08:57.715ZGET/api/v5/account/balance?ccy=BTC'); ok(sg === createHmac('sha256', 'geheim').update('2020-12-08T09:08:57.715ZGET/api/v5/account/balance?ccy=BTC').digest('base64'), 'OKX: Unterschrift wie in der Anleitung der Börse');
  const e3 = { ...env, OKX_KEY: ' k1 ', OKX_SECRET: 's1', OKX_PASS: 'p1' }, c3 = { exports: { Task: new W.Task({}, e3) } }; ok((await W.okxTask(env)).probe === true, 'OKX: ohne Zugang nur Erreichbarkeit'); okx = { host: 'eea.okx.com', 'account/balance': [{ details: [{ ccy: 'BTC', cashBal: '0.05', eq: '0.05', eqUsd: '2500' }, { ccy: 'USDC', cashBal: '100', eq: '100', eqUsd: '100' }, { ccy: 'ETH', cashBal: '0', eq: '0' }] }], 'asset/balances': [{ ccy: 'BTC', bal: '0.01' }, { ccy: 'EUR', bal: '20' }], 'finance/savings/balance': [{ ccy: 'USDC', amt: '40' }], 'account/config': [{ perm: 'read_only' }] };
  okxQ.length = 0; let r = await W.okxTask(e3); ok(r.b.BTC === 0.06 && r.b.USDC === 140 && r.b.EUR === 20 && r.p.BTC === 50000 && !('ETH' in r.b) && r.perm === 'read_only' && okxQ.every(q => q[0] === 'eea.okx.com' && q[2]['OK-ACCESS-KEY'] === 'k1' && q[2]['OK-ACCESS-PASSPHRASE'] === 'p1' && /^\d{4}-.*\.\d{3}Z$/.test(q[2]['OK-ACCESS-TIMESTAMP'])), 'OKX: Bestände aus Handels-, Guthaben- und Zinskonto zusammengezählt'); okx.host = 'www.okx.com'; ok((await W.okxTask(e3)).host === 'www.okx.com', 'OKX: andere Region wird gefunden');
  for (const [c, m] of [['50105', /Passphrase/], ['50113', /OKX_SECRET/], ['50110', /IP-Adresse/], ['50119', /kennt OKX nicht/]]) { okx = { code: c }; await assert.rejects(W.okxTask(e3), m); } okx = 'down'; await assert.rejects(W.okxTask(e3), /antwortet nicht \(HTTP 403\)/); ok(true, 'OKX: Fehler in klaren Worten');
  // Im Durchlauf: stündlich lesen, abgleichen, melden. Ein Ausfall löscht nichts
  okx = { 'account/balance': [{ details: [{ ccy: 'BTC', cashBal: '0.05', eq: '0.05', eqUsd: '2500' }] }], 'asset/balances': [], 'account/config': [{ perm: 'read_only,trade' }] }; const s0 = K('settings'); s0.spot.pf = [{ sym: 'BTC', qty: 0.25, avg: 40000 }]; s0.rot = {}; s0.led = { t: 1, b: { BTC: 0.2 } }; s0.auto = { on: true, ex: {}, s: ['BTC'] }; s0.trades = []; store.set('settings', JSON.stringify(s0)); let c = K('cache'); clock = Date.UTC(2027, 7, 4, 9, 0); c.reportDay = '2027-08-04'; delete c.okx; store.set('cache', JSON.stringify(c));
  let i = sent.length; await W.run(e3, clock, c3); ok(K('cache').okx.b.BTC === 0.05 && !sent.slice(i).some(m => /abgeglichen/.test(m.text)) && K('settings').updated === s0.updated, 'OKX: passt schon, nichts zu melden'); okx['account/balance'][0].details[0].cashBal = '0.07'; clock += 15 * 6e4; await W.run(e3, clock, c3); ok(K('cache').okx.b.BTC === 0.05, 'OKX: höchstens einmal pro Stunde'); clock += 60 * 6e4; i = sent.length; await W.run(e3, clock, c3); const m = sent.slice(i).find(x => /abgeglichen/.test(x.text)); console.log('  ' + (m && m.text.replace(/\n/g, '\n  '))); ok(m && /Bitcoin: \+0,02, jetzt 0,27/.test(m.text) && Math.abs(K('settings').spot.pf[0].qty - 0.27) < 1e-9 && K('settings').updated > s0.updated, 'OKX: Kauf bei der Börse landet im Portfolio, mit Meldung');
  okx = 'down'; clock += 60 * 6e4; await W.run(e3, clock, c3); ok(/HTTP 403/.test(K('cache').okx.err) && Math.abs(K('settings').spot.pf[0].qty - 0.27) < 1e-9 && K('cache').okx.b.BTC === 0.07, 'OKX: Ausfall ändert das Portfolio nicht'); const pg = await (await W.handle(new Request('https://x.workers.dev/'), e3, {})).text(); ok(/OKX: Zugang da, Fehler/.test(pg) && !/0[.,]07/.test(pg), 'Statusseite nennt keine Beträge');
  okx = { 'account/balance': [{ details: [{ ccy: 'BTC', cashBal: '0.07', eq: '0.07', eqUsd: '3500' }] }], 'asset/balances': [], 'account/config': [{ perm: 'read_only,trade' }] }; const q = await (await W.handle(new Request('https://x.workers.dev/api/okx', { method: 'POST', headers: { Authorization: 'Bearer ' + env.SYNC_KEY } }), e3, {})).json(); ok(q.okx.on && q.okx.b.BTC === 0.07 && /trade/.test(q.okx.perm) && !q.okx.err && !JSON.stringify(q).includes('s1'), 'Knopf „Jetzt prüfen“, Schlüssel bleiben auf dem Server'); const q2 = await (await req('/api/state')).json(); ok(!q2.okx.on && q2.okx.fehlt.length === 3, 'App sieht, welche Werte noch fehlen'); okx = {}; }

// Coin erst seit Kurzem bei Binance (HYPE): die längere Reihe von Kraken zählt
{ const bin = n => Array.from({ length: n }, (_, i) => [i * 864e5, '1', '2', '0.5', '1.5', '9']), kra = n => ({ error: [], result: { HYPEUSD: Array.from({ length: n }, (_, i) => [i * 86400, '7', '8', '6', '7', '7', '3', 1]), last: 1 } });
  const B = (n, m) => ({ json: async url => { if (url.includes('binance')) return bin(n); if (m == null) throw new Error('HTTP 520'); return kra(m); } }), K = (n, m, lim = 420) => W.klines(B(n, m), {}, 'HYPE', '1d', lim);
  const a = await K(91, 700), b = await K(420, 700), c = await K(91, null), d = await K(91, 50);
  ok(a.length === 420 && a[0].c === 7 && b.length === 420 && b[0].c === 1.5 && c.length === 91 && d.length === 91 && d[0].c === 1.5, 'Kurze Reihe bei Binance: Kraken ergänzt, ohne Kraken bleibt die kurze'); }

// SHOW=1 zeigt die Nachrichten so, wie sie in Telegram ankommen
if (process.env.SHOW) { const plain = m => m.text.replace(/<[^>]+>/g, ''), E = sent.filter(m => /Abend-Update ·/.test(m.text || '')), D = sent.filter(m => /Daily Update/.test(m.text || '')); console.log('\n===== ABEND 1\n' + plain(E[0]) + '\n===== ABEND 2\n' + plain(E[1]) + '\n===== MORGEN\n' + (D.length ? plain(D[D.length - 1]) : '–')); }
console.log(`\nAlle ${pass} Server-Tests bestanden`);
