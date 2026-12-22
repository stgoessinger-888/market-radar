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
let bear = false, cmDown = false, dayDown = false, tgBad = 0;
function bearBars(end, lim) { const out = [], day = 864e5, last = Math.floor(clock / day) * day; for (let i = lim - 1; i >= 0; i--) { const t = Math.min(last, Math.floor(end / day) * day) - i * day, ago = (last - t) / day, p = ago > 200 ? 90000 + 4000 * Math.sin(ago / 9) : 52000 + 38000 * (ago / 200) ** 1.6; out.push([t, String(p * 1.001), String(p * 1.01), String(p * 0.99), String(p), '1000']); } return out; }
globalThis.fetch = async (url, init = {}) => {
  calls++; const u = new URL(url);
  const res = (body, status = 200, type = 'application/json') => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': type } });
  if (u.hostname === 'data-api.binance.vision') {
    if (binanceBlocked) return res({ msg: 'restricted location' }, 451);
    const sym = u.searchParams.get('symbol').replace('USDT', ''), tf = u.searchParams.get('interval'), lim = +u.searchParams.get('limit');
    if (u.pathname.endsWith('/ticker/price')) return res({ symbol: 'EURUSDT', price: '1.25' });
    if (tf === '1M') return res(monthly(sym, lim));
    if (dayDown && tf === '1d') return res({ msg: 'down' }, 500);
    if (bear && tf === '1d') return res(bearBars(+(u.searchParams.get('endTime') || clock), lim));
    if (sym === 'NOPE') return res({ msg: 'Invalid symbol' }, 400);
    return res(kl(Math.min(lim, 300), STEP[tf], sym === 'SOL' ? 0.003 : -0.0005, 100));
  }
  if (u.hostname === 'community-api.coinmetrics.io') { if (cmDown) return res({ error: 'limit' }, 429); const from = Date.parse(u.searchParams.get('start_time')), rows = []; for (let t = from; t < clock - 864e5; t += 864e5) rows.push({ asset: 'btc', time: new Date(t).toISOString(), CapMVRVCur: '0.92', IssTotUSD: String(t > clock - 40 * 864e5 ? 20e6 : 50e6) }); return res({ data: rows }); }
  if (u.hostname === 'fapi.binance.com' && u.pathname.endsWith('/klines')) return res(monthly(u.searchParams.get('symbol'), +u.searchParams.get('limit')));
  if (u.hostname === 'api.kraken.com' && dayDown) return res({ error: ['EService:Unavailable'] }, 503);
  if (u.hostname === 'api.kraken.com') { const iv = +u.searchParams.get('interval'); return res({ error: [], result: { XXBTZUSD: kl(720, iv * 60e3, 0.001, 100).map(r => [r[0] / 1000, r[1], r[2], r[3], r[4], r[4], r[5], 10]), last: 1 } }); }
  if (u.hostname === 'api.alternative.me') return res({ data: [{ value: '40', value_classification: 'Fear', timestamp: String(NOW / 1000) }] });
  if (u.hostname === 'fred.stlouisfed.org') { const id = u.searchParams.get('id'); let csv = 'observation_date,' + id + '\n'; for (let m = 0; m < 14; m++) csv += `2025-${String((m % 12) + 1).padStart(2, '0')}-01,${(100 + m).toFixed(2)}\n`.replace('2025-01', m >= 12 ? '2026-01' : '2025-01').replace('2025-02', m >= 12 ? '2026-02' : '2025-02'); return res(csv, 200, 'text/csv'); }
  if (u.hostname === 'api.telegram.org') {
    if (u.pathname.endsWith('/getUpdates')) return res({ ok: true, result: calls < 5 ? [{ update_id: 7, message: { chat: { id: 42, type: 'private' }, from: { first_name: 'Stefan' }, text: '/start' } }] : [] });
    if (u.pathname.endsWith('/getMe')) return res({ ok: true, result: { username: 'stefan_radar_bot' } });
    if (u.pathname.endsWith('/sendMessage')) { const m = JSON.parse(init.body); if (tgBad && (tgBad === 2 || m.parse_mode)) return res({ ok: false, description: 'Bad Request' }, 400); sent.push(m); return res({ ok: true }); }
  }
  const t = new Date(NOW - 3600e3).toUTCString();
  return res(`<rss><item><title>Bitcoin rally continues</title><link>https://x.example/a</link><pubDate>${t}</pubDate></item></rss>`, 200, 'application/xml');
};
const store = new Map();
const env = { KV: { get: async (k, t) => store.has(k) ? JSON.parse(store.get(k)) : null, put: async (k, v) => { store.set(k, v); } }, SYNC_KEY: 'test-schluessel-123', TELEGRAM_TOKEN: 'x', APP_ORIGIN: 'https://stgoessinger-888.github.io', APP_URL: 'https://stgoessinger-888.github.io/market-radar/' };
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log('ok  ', m); };

// 1. Erster Durchlauf
const ctx = { exports: { Task: new W.Task({}, env) } };
let c0 = process.cpuUsage(); let st = await W.run(env, NOW, ctx); let cpu = process.cpuUsage(c0);
console.log('  CPU erster Durchlauf:', ((cpu.user + cpu.system) / 1000).toFixed(1), 'ms, Anfragen', st.budget, '| Fehler', st.errors, st.coins.filter(c => c.code === 'nodata').map(c => c.text));
ok(st.coins.length === 8 && st.coins.every(c => c.code), 'Alle 8 Werte bewertet (ohne Meme-Coin)');
ok(st.budget <= 48, 'Anfrage-Limit von Cloudflare (50) eingehalten');
ok(JSON.parse(store.get('tg')).owner.id === 42, 'Telegram: erstes /start verbindet den Besitzer');
ok(sent.some(m => /verbunden/.test(m.text)), 'Telegram: Begrüßung gesendet');
const daily1 = sent.find(m => /Daily Update/.test(m.text));
console.log('  ' + (daily1 ? daily1.text : 'kein Daily Update').split('\n').join('\n  '));
ok(daily1 && /Heute zu tun/.test(daily1.text) && /Bitcoin/.test(daily1.text) && /US-Inflation|keine wichtigen US-Termine/.test(daily1.text) && /Markt/.test(daily1.text), 'Daily Update ab 7 Uhr Wiener Zeit: To-do, Bitcoin, Termine, Markt');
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
ok(zMsg && /Ja, heute Bitcoin nachkaufen/.test(zMsg) && /von 6 Boden-Signalen/.test(zMsg) && /MVRV 0,92/.test(zMsg) && /Puell/.test(zMsg), 'Kaufzone mit MVRV und Puell im Daily Update');
ok(/Vorschlag: <b>1\D?500 €<\/b>/.test(zMsg), 'Vorschlag aus der Kasse, in Euro umgerechnet');
ok(stZ.zone && stZ.zone.buyMax === 6 && ['buy', 'strong'].includes(stZ.zone.zone), 'Kaufzone steht auch im Zustand für die App');
cmDown = true; clock = Date.UTC(2027, 1, 5, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
const zMsg2 = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t));
ok(zMsg2 && /von 4 Boden-Signalen/.test(zMsg2) && !/MVRV/.test(zMsg2), 'Coin Metrics nicht erreichbar: Kaufzone nur mit Kurs-Signalen');
await req('/api/settings', 'PUT', { settings: { cur: 'EUR', spot: { method: 'zone', amt: 250, res: 3000, accM: '2027-02', doneT: clock, w: { BTC: 100 } }, updated: NOW + 5 } });
clock = Date.UTC(2027, 1, 6, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
ok(sent.slice(nA).some(m => /Diese Woche schon nachgekauft, nächster Kauf frühestens/.test(m.text)), 'Höchstens ein Nachkauf pro Woche');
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
// Trend-Trades im Daily Update: eröffnen mit Stop und Größe, schließen, offene mit Stop
cacheKV = JSON.parse(store.get('cache')); clock = Date.UTC(2027, 1, 9, 6, 0);
cacheKV.trend = { day: '2027-02-09', t: clock - 3 * 3600e3, res: { PAXG: { code: 'entry', e: 4200, s0: 4000, price: 4210, strength: 1.1, dist: 0.01, btcUp: null, up200: true }, ETH: { code: 'exit', last: { r: 1.2 }, btcUp: false }, SOL: { code: 'in', since: clock - 9e8, r: 2.1, stop: 100, btcUp: false }, ADA: { code: 'nodata' } } };
store.set('cache', JSON.stringify(cacheKV)); nA = sent.length; await W.run(env, clock, ctx);
const tMsg = sent.slice(nA).map(m => m.text).find(t => /Daily Update/.test(t)); console.log('  ' + tMsg.split('\n').slice(2, 12).join('\n  '));
ok(/Trend-Trade eröffnen: Gold Long/.test(tMsg) && /Stop 4\D?000 \$/.test(tMsg) && /1,0 % Risiko/.test(tMsg) && /schließen: Ethereum/.test(tMsg) && /Offen laut Trend-Regel, Stop nachziehen: Solana \+2,1 R/.test(tMsg), 'Trend-Trades stehen mit Einstieg, Stop und Größe im Daily Update');
// Telegram lehnt die Formatierung ab: als einfacher Text; lehnt es alles ab: beim nächsten Durchlauf neu
tgBad = 1; clock = Date.UTC(2027, 1, 10, 6, 0); nA = sent.length; await W.run(env, clock, ctx);
ok(sent.slice(nA).some(m => /Daily Update/.test(m.text) && !m.parse_mode && !/<b>/.test(m.text)), 'Telegram lehnt Formatierung ab: Daily Update kommt als einfacher Text');
tgBad = 2; clock = Date.UTC(2027, 1, 11, 6, 0); nA = sent.length; await W.run(env, clock, ctx); tgBad = 0; await W.run(env, clock + 9e5, ctx);
ok(sent.slice(nA).filter(m => /Daily Update/.test(m.text)).length === 1, 'Zustellung fehlgeschlagen: 15 Minuten später noch einmal');
const home = await (await W.handle(new Request('https://x.workers.dev/'), env, {})).text(); console.log('  ' + home.split('\n').join('\n  '));
ok(/Version/.test(home) && /Kaufzone geprüft/.test(home) && !/42|Stefan|Portfolio/.test(home), 'Startseite zeigt nur Version und Zeiten, nichts Privates');
bear = false;
r = await req('/api/state'); const s = await r.json();
ok(r.headers.get('Access-Control-Allow-Origin') === env.APP_ORIGIN && s.telegram.owner === 'Stefan' && s.state && Array.isArray(s.log), 'Zustand für die App abrufbar (nur von der eigenen App-Adresse)');
r = await req('/api/telegram/test', 'POST'); ok((await r.json()).ok, 'Telegram-Testnachricht');
const env2 = { ...env, SYNC_KEY: undefined }; r = await W.handle(new Request('https://x.workers.dev/api/state'), env2, {}); ok(r.status === 503, 'Ohne SYNC_KEY auf dem Server: klare Meldung');
ok(!sent.some(m => /<script/.test(m.text)), 'Keine ungeschützten Inhalte in Nachrichten');
console.log(`\nAlle ${pass} Server-Tests bestanden`);
