// Market Radar – Server bei Cloudflare.
// Läuft alle 15 Minuten: Kurse prüfen, Signale protokollieren und auswerten,
// Hinweise, Daily Update und Abend-Update per Telegram senden, Wirtschaftsdaten sammeln.
// Läuft zusätzlich jede Minute: Flash-Crash-Wache (sehr klein, eine Abfrage).
// Die App holt sich über /api/... Einstellungen, Protokoll und Daten (nur mit Schlüssel).
//
// Geheimnisse (bei Cloudflare unter "Variablen und Geheimnisse" eintragen, nie ins Projekt):
//   SYNC_KEY        – selbst gewähltes Passwort, das auch in der App eingetragen wird
//   TELEGRAM_TOKEN  – Schlüssel des eigenen Telegram-Bots von @BotFather

import { WorkerEntrypoint } from 'cloudflare:workers';
import '../../logic.js';
const MR = globalThis.MR;

// Aufwärmen beim Start: Die Rechenfunktionen werden einmal vorab übersetzt.
// Das zählt zur Startzeit und nicht zum 10-ms-Rechenlimit der einzelnen Durchläufe.
{
  let p = 100; const k = [];
  for (let i = 0; i < 230; i++) { const o = p; p = p * (1 + Math.sin(i / 7) * 0.004); k.push({ t: i * 36e5, o, h: Math.max(o, p) * 1.002, l: Math.min(o, p) * 0.998, c: p, v: 1000 + (i % 9) * 50 }); }
  const an = MR.analyze(k, { htf: [{ label: 'Tag', dir: 1, bias: 40 }] });
  const items = [{ title: 'Bitcoin rally as ETF inflows rise', t: 0, s: 1, link: 'x', src: 'y' }];
  const dec = MR.decide(an, { meta: MR.meta('BTC'), news: MR.newsFor(items, MR.meta('BTC'), 1), macro: MR.macro(MR.events(), 0), fg: 50, pos: 'none', thr: 70, minCrv: 1.5, now: 0 });
  MR.market([{ sym: 'BTC', meta: MR.meta('BTC'), an, dec, chg: 1 }], { macro: MR.macro(MR.events(), 0), fg: { value: 50, cls: 'Neutral' }, thr: 70, now: 0, newsAll: MR.newsFor(items, { name: 'Krypto', keys: ['bitcoin'], crypto: true }, 1) });
  MR.signalCheck({ t: 0, dir: 1, entry: 100, stop: 98, target: 104, status: 'offen', m24: null }, k, 1e9, 1e8);
  // Indikator-Ampel einmal auf Tageskerzen durchrechnen
  const d = []; p = 100;
  for (let i = 0; i < 420; i++) { const o = p; p = p * (1 + Math.sin(i / 11) * 0.02); d.push({ t: Date.UTC(2025, 0, 1) + i * 864e5, o, h: Math.max(o, p) * 1.01, l: Math.min(o, p) * 0.99, c: p, v: 1 }); }
  const mo = MR.ltFromDaily(d, Date.UTC(2026, 3, 1)), P = MR.ratePrep(d, { months: mo, crypto: true, pi: true });
  MR.rateAt(P, 419, {}, true); MR.rateState(P, 418); MR.ltState(mo);
  const dz = []; p = 100; for (let i = 0; i < 1500; i++) { p = p * (1 + Math.sin(i / 23) * 0.012); dz.push({ t: Date.UTC(2022, 0, 1) + i * 864e5, o: p, h: p, l: p, c: p, v: 1 }); }
  MR.zoneCalc(dz, { btc: true, mvrv: 1.2, puell: 0.8 }); MR.cmMetrics(Array.from({ length: 366 }, (_, i) => ({ time: '2026-01-01', CapMVRVCur: '1.2', IssTotUSD: String(20 + i % 7) })));
  { const c = { BTC: MR.altStat(dz.slice(-140)) }; for (const a of MR.ALT.A) c[a.s] = MR.altStat(dz.slice(-140)); const f = MR.cleanRot({ amt: 1000 }), st = { B: MR.rotStat(dz.slice(-420)), G: null, A: null }, px = { B: 1, G: 1, A: 1, X: { SUI: 1 } }; for (let j = 0; j < 3; j++) { const M = MR.rotMoves(MR.rotPlan(st, false, f), f, px, MR.altPlan(c, f)); MR.rotDone(f, M, px, 1); } }
  const rg = MR.btcRegime(dz.slice(-420)); for (let j = 0; j < 3; j++) MR.trendPlan({ BTC: MR.trendTrade(dz.slice(-420), { btc: rg, now: 1e13 }), PAXG: MR.trendTrade(dz.slice(-420), { gold: true, now: 1e13 }) });
  { const x = MR.trendTrade(dz.slice(-420), { btc: rg, now: 1e13 }), res = Object.fromEntries(MR.TRADE.map(s => [s, { ...x, brk: true }])), rot = { w: 1, st: { G: { p: 2, sma: 1 }, A: { p: 1, sma: 2 } } }; let z = MR.botNew({}, 0); for (let j = 1; j < 4; j++) { const D = MR.botData(res, { ...rot, w: j }, { G: 1, A: 1 }); D.day = j; z = MR.botStep(z, {}, D, j).z; } MR.botReady(z, MR.botView(z, {}), 1, 'mid'); MR.botWait(z, res, rot); }
  { const O = MR.outlook(dz.slice(-720), { now: dz[dz.length - 1].t + 72e6 }), tr = MR.cleanTrades([{ sym: 'BTC', dir: 1, e: O.price * 0.8, stop: O.price * 0.75 }, { sym: 'ETH', dir: -1, e: O.price }]); for (const t of tr) MR.tradeCheck(t, O, { amp: { total: 0.2, verdict: { label: 'x' } }, t4: 1, news: MR.newsFor(items, MR.meta('BTC'), 1), ev: MR.agenda(0, 4e12) }); MR.newsTop(items, 1, ['BTC']); MR.kurz(O.lo); }
  MR.crashPlan(MR.cleanSpot({ crash: 100 }), { BTC: 5e4, ETH: 2e3 }); MR.crashStage('BTC', 5e4, 4e4); MR.crashRef(1, 2);
  MR.spotToday(MR.cleanSpot({}), { BTC: { price: 1, zone: MR.zoneCalc(dz.slice(-400), { btc: true }) } }, { now: 0 }); MR.pfView(MR.cleanSpot({ pf: [{ sym: 'BTC', qty: 1 }] }), {}, 0);
}

const VERSION = '2026-12-31.35';
const BIN = 'https://data-api.binance.vision/api/v3';
const KRAKEN_PAIR = MR.KRAKEN;
const KRAKEN_MIN = { '15m': 15, '1h': 60, '4h': 240, '1d': 1440, '1w': 10080 };
const TFL = { '15m': '15 Min.', '1h': '1 Std.', '4h': '4 Std.', '1d': 'Tag', '1w': 'Woche' };
const HTF = { '15m': ['1h', '4h'], '1h': ['4h', '1d'], '4h': ['1d', '1w'], '1d': ['1w'] };
const HTF_TTL = { '1h': 15, '4h': 30, '1d': 120, '1w': 720 }; // Minuten
const TFMS = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5 };
const HOLD = { '15m': 96, '1h': 72, '4h': 42, '1d': 30 };
const DEFAULTS = {
  wl: ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'ADA', 'LINK', 'PAXG'], tf: '1h', thr: 70, minCrv: 1.5, pos: {},
  acct: { acc: 1000, risk: 1, lev: 1 }, notify: { signals: true, events: true, news: true, report: true, reportHour: 8, dailyHour: 7, eve: true, eveHour: 21, mine: true, crash: true, results: true, lt: true, week: true, bk: true }, updated: 0
};
const FEEDS = [
  { n: 'Cointelegraph', u: 'https://cointelegraph.com/rss' },
  { n: 'CoinDesk', u: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { n: 'BTC-ECHO', u: 'https://www.btc-echo.de/feed/' },
  { n: 'Tagesschau Wirtschaft', u: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml' },
  { n: 'Federal Reserve', u: 'https://www.federalreserve.gov/feeds/press_monetary.xml' }
];
// Wirtschaftsdaten, bezeichnet wie bei der US-Notenbank St. Louis (FRED). FRED antwortet Servern bei Cloudflare nicht, deshalb hat jeder Wert zuerst eine andere Quelle (QUELLE)
const FRED = [
  { id: 'DGS10', name: 'US-Zinsen 10 Jahre', unit: '%', mode: 'diff' },
  { id: 'DFF', name: 'US-Leitzins', unit: '%', mode: 'diff' },
  { id: 'CPIAUCSL', name: 'US-Inflation (Jahresrate)', unit: '%', mode: 'yoy' },
  { id: 'DTWEXBGS', name: 'US-Dollar-Index', unit: '', mode: 'pct' },
  { id: 'SP500', name: 'S&P 500', unit: '', mode: 'pct' },
  { id: 'NASDAQCOM', name: 'Nasdaq', unit: '', mode: 'pct' },
  { id: 'DCOILWTICO', name: 'Öl (WTI)', unit: '$', mode: 'pct' }
];

// ---------- Hilfen ----------
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const de = (x, d = 2) => Number(x).toLocaleString('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = x => x == null || !isFinite(x) ? '–' : de(x, x >= 1000 ? 0 : x >= 1 ? 2 : 4) + ' $';
const viennaParts = t => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, label: `${p.day}.${p.month}.`, time: `${p.hour}:${p.minute}` };
};
function budget(max) {
  const B = { n: 0, max };
  B.fetch = async (url, init = {}, ms = 9000) => {
    if (B.n >= B.max) throw new Error('Anfrage-Limit dieses Durchlaufs erreicht');
    B.n++;
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms), headers: { 'User-Agent': 'MarketRadar/1.0', ...(init.headers || {}) } });
    return r;
  };
  B.json = async (url, init, ms) => { const r = await B.fetch(url, init, ms); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); };
  B.text = async (url, init, ms) => { const r = await B.fetch(url, init, ms); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
  B.left = () => B.max - B.n;
  return B;
}
async function kvGet(env, key, dflt) { try { const v = await env.KV.get(key, 'json'); return v == null ? dflt : v; } catch (e) { return dflt; } }
// Einstellungen möglichst frisch lesen: Der Speicher merkt sich Werte sonst bis zu einer Minute
async function kvFresh(env, key, dflt) { try { const v = await env.KV.get(key, { type: 'json', cacheTtl: 30 }); return v == null ? dflt : v; } catch (e) { return kvGet(env, key, dflt); } }
async function kvPut(env, key, val) { await env.KV.put(key, JSON.stringify(val)); }

// ---------- Sicherung und Zustand ----------
// Jeden Tag eine Kopie von allem, was eingetragen wurde, dazu Tagesstände, Bot, Protokoll und Prognosen. Die Texte werden nur zusammengesetzt, nicht gelesen: das kostet fast keine Rechenzeit.
// Alte Kopien löscht der Speicher selbst: nach 35 Tagen, die vom Monatsersten nach 400 Tagen
const BK = ['settings', 'hist', 'bot', 'log', 'fc'], tagIn = d => d.endsWith('-01') ? 400 : 35;
async function bkText(env, now) { const L = await Promise.all(BK.map(k => env.KV.get(k))); return L[0] ? `{"app":"market-radar","v":"${VERSION}","t":${now}${BK.map((k, i) => L[i] ? `,"${k}":${L[i]}` : '').join('')}}` : null; }
async function bkMake(env, now, name, days, st) {
  const x = await bkText(env, now); if (!x) return null; const { t, ...i } = MR.bkInfo({ app: 'market-radar', settings: st });
  await env.KV.put('bk:' + name, x, { expirationTtl: days * 86400, metadata: { t: now, n: x.length, ...i } }); return x;
}
const bkName = (now, vor) => `${vor ? 'vor' : 'hand'}-${new Date(now).toISOString().slice(0, 19)}`;
async function bkList(env) { const r = await env.KV.list({ prefix: 'bk:' }); return (r.keys || []).map(k => ({ id: k.name.slice(3), ...(k.metadata || {}) })).sort((a, b) => (b.t || 0) - (a.t || 0)); }
// Was ist schon länger nicht neu gerechnet worden? [Name, Stunden seit dem letzten Mal]
const alteDaten = (c, now) => [['Kaufzone', c.zone, 10], ['Trend-Regel', c.trend, 30], ['Chancen-Topf', c.alt, 30], ['Nachrichten', c.news, 8], ['Fear & Greed', c.fg, 12], ['Wirtschaftsdaten', c.macro, 30]].filter(x => x[1] && x[1].t).map(([n, x, h]) => [n, Math.round((now - x.t) / 36e5), h]).filter(x => x[1] > x[2]).map(x => x.slice(0, 2));
// Läuft alles? Für die Wache außerhalb (GitHub), die App und die Statusseite. Der große Durchlauf kommt alle 15 Minuten, die Crash-Wache hält sich etwa stündlich fest
function zustand(t, chk, now) { const a = t ? Math.round((now - t) / 6e4) : null, w = chk ? Math.round((now - chk) / 6e4) : null, why = [a == null || a > 50 ? `Durchlauf ${a == null ? 'fehlt' : `vor ${a} Min.`}` : null, w == null || w > 130 ? `Crash-Wache ${w == null ? 'fehlt' : `vor ${w} Min.`}` : null].filter(Boolean); return { ok: !why.length, durchlauf: a, wache: w, why }; }
// Datei an den eigenen Telegram-Chat schicken
async function tgDoc(B, env, chat, name, text, caption) {
  if (!env.TELEGRAM_TOKEN || !chat) return false; const f = new FormData(); f.append('chat_id', String(chat)); f.append('caption', caption); f.append('disable_notification', 'true'); f.append('document', new Blob([text], { type: 'application/json' }), name);
  try { return (await B.fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendDocument`, { method: 'POST', body: f })).ok; } catch (e) { return false; }
}
const bkFile = now => `market-radar-sicherung-${viennaParts(now).day}.json`, bkCap = st => `💾 Deine Sicherung: ${MR.bkText(MR.bkInfo({ app: 'market-radar', settings: st }))}.\nLass die Nachricht einfach stehen, mehr ist nicht zu tun. Brauchst du sie einmal: Datei speichern, dann in der App bei „Mehr“ und „Sicherung“ auf „Datei einspielen“ tippen.`;

// ---------- Kursdaten: Binance, ersatzweise Kraken ----------
async function klines(B, cache, sym, tf, limit, since) {
  const tryBinance = cache.src !== 'kraken' || (cache.srcT && Date.now() - cache.srcT > 6 * 3600e3); let short = null;
  if (tryBinance) {
    try {
      const url = `${BIN}/klines?symbol=${sym}USDT&interval=${tf}&limit=${limit}` + (since ? `&startTime=${since}` : '');
      const raw = await B.json(url);
      cache.src = 'binance';
      const k = raw.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] })); if (since || k.length >= Math.min(limit, 260) || !KRAKEN_PAIR[sym]) return k;
      short = k; // erst seit Kurzem bei Binance (HYPE seit September 2026): Kraken hat mehr Tage
    } catch (e) {
      if (e.status === 451 || e.status === 403) { cache.src = 'kraken'; cache.srcT = Date.now(); }
      else if (!KRAKEN_PAIR[sym]) throw e;
    }
  }
  const pair = KRAKEN_PAIR[sym];
  if (!pair) throw new Error(`${sym} gibt es bei Kraken nicht`);
  let rows; try {
    const j = await B.json(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${KRAKEN_MIN[tf]}` + (since ? `&since=${Math.floor(since / 1000)}` : ''));
    if (j.error && j.error.length) throw new Error(j.error.join(', '));
    rows = Object.entries(j.result || {}).find(([k, v]) => k !== 'last' && Array.isArray(v)); if (!rows) throw new Error('Kraken: keine Kerzen');
  } catch (e) { if (short) return short; throw e; }
  return short && short.length >= rows[1].length ? short : rows[1].slice(-limit).map(r => ({ t: r[0] * 1000, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] }));
}

// ---------- Nachrichten (RSS direkt) ----------
function decode(raw) {
  const chars = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '').trim()
    .replace(/&(#[xX][a-fA-F0-9]+|#\d+|\w+);/g, (_, s) => {
      if (s[0] !== '#') return chars[s] || '';
      const n = s[1].toLowerCase() === 'x' ? parseInt(s.slice(2), 16) : +s.slice(1);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    });
}
function parseRss(xml, src, now) {
  return xml.split(/<item(?:\s[^>]*)?>/i).slice(1, 26).flatMap(item => {
    const title = decode((item.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 240);
    const t = Date.parse(decode((item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || ''));
    const link = decode((item.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
    if (!title || !isFinite(t) || t > now + 60e3 || now - t > 7 * 864e5 || !/^https:\/\//.test(link)) return [];
    return [{ title, t, link, src, desc: '', s: MR.sentiment(title) }];
  });
}
// ---------- Wirtschaftsdaten ----------
const fredRows = csv => csv.trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && r[1] !== '' && r[1] !== '.' && isFinite(+r[1])).map(r => ({ d: r[0], v: +r[1] }));
// Für die Rotation: Kurs, 200-Tage-Linie und Schwankung zum letzten Wochenschluss, dazu die Linie von heute
const rotOf = (k, now, wd) => { const w = MR.rotWeek(now), x = MR.rotStat(k, { asOf: w, wd }), y = MR.rotStat(k, { wd }); return x && { w, p: +x.p.toPrecision(7), sma: +x.sma.toPrecision(7), vol: +x.vol.toFixed(4), d: x.d, now: y ? +y.sma.toPrecision(7) : null }; };
function parseFred(csv, mode) {
  const rows = fredRows(csv);
  if (rows.length < 2) throw new Error('zu wenige Werte');
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  if (mode === 'yoy') {
    const back = rows.find(r => r.d.slice(0, 7) === (+last.d.slice(0, 4) - 1) + last.d.slice(4, 7));
    const back2 = rows.find(r => r.d.slice(0, 7) === (+prev.d.slice(0, 4) - 1) + prev.d.slice(4, 7));
    if (!back || !back2) throw new Error('kein Vorjahreswert');
    const v = (last.v / back.v - 1) * 100, pv = (prev.v / back2.v - 1) * 100;
    return { v, chg: v - pv, d: last.d };
  }
  return { v: last.v, chg: mode === 'pct' ? (last.v / prev.v - 1) * 100 : last.v - prev.v, d: last.d };
}
// US-Börsen als ETF-Token bei Kraken: Ersatz, weil FRED von Cloudflare aus oft nicht antwortet. SPYx kostet rund ein Zehntel des S&P 500, deshalb mal zehn
async function tokKraken(B, now, pair, mult) {
  const j = await B.json(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1440&asset_class=tokenized_asset`);
  const rows = Object.entries(j.result || {}).find(([k, v]) => k !== 'last' && Array.isArray(v)); if (!rows) throw new Error((j.error || []).join(', ') || 'keine Kerzen');
  const k = rows[1].map(r => ({ t: r[0] * 1000, c: +r[4] * mult })).filter(r => ![0, 6].includes(new Date(r.t).getUTCDay())), done = k.filter(r => r.t + 864e5 <= now), a = done[done.length - 1], b = done[done.length - 2];
  return { v: +a.c.toFixed(1), chg: (a.c / b.c - 1) * 100, d: new Date(a.t).toISOString().slice(0, 10), rs: rotOf(done, now, true), src: 'Kraken' };
}
// Reihe, neueste zuerst [{ d, v }]: letzter Wert, Veränderung zum vorigen und in rund einem Monat
const tagS = t => new Date(t).toISOString().slice(0, 10);
function reihe(L, pct) {
  if (L.length < 2) throw new Error('zu wenige Werte'); const a = L[0], d = b => pct ? (a.v / b.v - 1) * 100 : a.v - b.v, alt = t => (Date.parse(a.d) - Date.parse(t.d)) / 864e5, b = L.find(x => alt(x) >= 28) || L[L.length - 1];
  return { v: +a.v.toFixed(3), d: a.d, chg: +d(L[1]).toFixed(3), m: alt(b) >= 20 ? +d(b).toFixed(3) : null };
}
// US-Finanzministerium: Rendite der zehnjährigen Anleihe, dieser und der vorige Monat
async function zins10(B, now) {
  const D = new Date(now), hol = async k => (await B.text(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${tagS(Date.UTC(D.getUTCFullYear(), D.getUTCMonth() - k, 1)).slice(0, 7).replace('-', '')}`, {}, 12000)).split('<entry>').slice(1).map(e => ({ d: (/<d:NEW_DATE[^>]*>(\d{4}-\d\d-\d\d)/.exec(e) || [])[1], v: +(/<d:BC_10YEAR [^>]*>([\d.]+)</.exec(e) || [])[1] })).filter(x => x.d && x.v > 0);
  return { ...reihe((await Promise.all([hol(0), hol(1)])).flat().sort((a, b) => a.d < b.d ? 1 : -1)), src: 'US-Finanzministerium' };
}
// Notenbank von New York: tatsächlicher Tageszins und die Spanne, die die Fed vorgibt. since = seit wann sie gilt, was = Obergrenze davor
async function leitzins(B) {
  const L = (await B.json('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/120.json', {}, 12000)).refRates.map(x => ({ d: x.effectiveDate, v: +x.percentRate, lo: +x.targetRateFrom, hi: +x.targetRateTo })).filter(x => x.v >= 0 && x.hi > 0).sort((a, b) => a.d < b.d ? 1 : -1), i = L.findIndex(x => x.hi !== L[0].hi);
  return { ...reihe(L), lo: L[0].lo, hi: L[0].hi, ...(i > 0 ? { since: L[i - 1].d, was: L[i].hi } : {}), src: 'Notenbank von New York' };
}
// Verbraucherpreise USA (CPI-U). Amtliche Indexstände als Grundlage für den Vergleich mit dem Vorjahr, neue kommen dazu. Oktober 2025 fehlt: Wegen des Stillstands der Behörden wurde nicht erhoben
const CPI0 = { '2025-09': 324.8, '2025-11': 324.122, '2025-12': 324.054, '2026-01': 325.252, '2026-02': 326.785, '2026-03': 330.213, '2026-04': 333.02, '2026-05': 335.123, '2026-06': 333.952, '2026-07': 333.918, '2026-08': 334.98, '2026-09': 336.94, '2026-11': 336.04 };
const monat = (m, k) => tagS(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)).slice(0, 7);
// Letzte Veröffentlichung vor now. Sie enthält den Monat davor
const cpiTag = now => [{ t: Date.UTC(2026, 11, 10, 13, 30) }, ...MR.events().filter(e => e.type === 'cpi')].filter(e => e.t < now - 5 * 6e4 && now - e.t < 50 * 864e5).pop() || null;
const cpiSoll = now => { const e = cpiTag(now), D = tagS(now); return e ? monat(tagS(e.t).slice(0, 7), -1) : monat(D.slice(0, 7), +D.slice(8) >= 16 ? -1 : -2); };
// Das Finanzministerium veröffentlicht am selben Tag Tageswerte für inflationsgeschützte Anleihen. Der Erste des Monats entspricht dem vorletzten, das Monatsende nähert sich dem letzten Indexstand.
// Jeder Tageswert steht bei jeder Anleihe einmal, daran sind sie zu erkennen
function tipsCpi(x) {
  const N = new Map(); for (const m of x.matchAll(/(^|[^\d.])(\d{3}\.\d{5})(?!\d)/g)) N.set(m[2], (N.get(m[2]) || 0) + 1); const max = Math.max(0, ...N.values()), T = [...N].filter(([, n]) => n >= max * 0.8).map(([v]) => +v), n = T.length;
  if (max < 3 || n < 28 || n > 31) throw new Error('Datei anders als erwartet'); return [T[0], T[0] + (T[n - 1] - T[0]) * n / (n - 1)];
}
function cpiText(x) {
  const t = x.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' '), a = /CONSUMER PRICE INDEX\s*\W{1,3}\s*(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER) (20\d\d)/i.exec(t), b = /\(CPI-U\) (?:increased|decreased|rose|fell|declined|advanced)[^.]{0,20}[\d.]+ percent over the last 12 months to an index level of (\d{3}\.\d{1,3})/i.exec(t);
  if (!a || !b) throw new Error('Text anders als erwartet'); return { m: `${a[2]}-${String(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'].indexOf(a[1].toLowerCase()) + 1).padStart(2, '0')}`, v: +b[1] };
}
async function cpiTask(B, now, alt) {
  const k = { ...CPI0, ...(alt && alt.k) }, bad = []; let src = 'US-Arbeitsministerium', neu = k[cpiSoll(now)] ? {} : null; // {} = der neueste Monat ist schon bekannt
  if (!neu) try { const j = await B.json('https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0', {}, 12000); if (j.status !== 'REQUEST_SUCCEEDED') throw new Error('Tageslimit'); neu = Object.fromEntries(j.Results.series[0].data.filter(x => /^M(0[1-9]|1[0-2])$/.test(x.period) && +x.value > 0).map(x => [`${x.year}-${x.period.slice(1)}`, +x.value])); src = 'US-Arbeitsministerium'; } catch (e) { bad.push('BLS ' + e.message); }
  const e = cpiTag(now), tag = e && tagS(e.t), M = tag && tag.slice(0, 7);
  // Pressemeldung des Amts: „… increased 3.7 percent over the last 12 months to an index level of 336.040 (1982-84=100)“
  if (!neu) try { const x = cpiText(await B.text('https://www.bls.gov/news.release/cpi.nr0.htm', {}, 9000)); neu = { [x.m]: x.v }; } catch (e2) { bad.push('Pressemeldung ' + String(e2.message).slice(0, 40)); }
  if (!neu && e) for (const u of [`https://www.treasurydirect.gov/xml/CPI_${tag.replace(/-/g, '')}.xml`]) try { const [a, b] = tipsCpi(await B.text(u, {}, 9000)); neu = { [monat(M, -2)]: +a.toFixed(3), [monat(M, -1)]: +b.toFixed(3) }; src = 'US-Finanzministerium'; break; } catch (e2) { bad.push('TreasuryDirect ' + String(e2.message).slice(0, 40)); }
  if (!neu) throw new Error(bad.join(', ')); Object.assign(k, neu); const Y = Object.keys(k).sort().reverse().map(m => ({ d: m, v: (k[m] / k[monat(m, -12)] - 1) * 100 })).filter(x => isFinite(x.v)), r1 = v => Math.round(v * 10) / 10; if (!Y.length || !(Y[0].v > -6 && Y[0].v < 25)) throw new Error('kein Vergleich mit dem Vorjahr möglich');
  return { ...FRED.find(f => f.id === 'CPIAUCSL'), v: +Y[0].v.toFixed(2), d: Y[0].d, chg: Y[1] ? +(r1(Y[0].v) - r1(Y[1].v)).toFixed(1) : null, src, q: now, k: Object.fromEntries(Object.entries(k).filter(([m]) => m >= monat(Y[0].d, -14))) };
}
// Dollar-Index nach der Formel der Börse ICE, aus den Wechselkursen bei Kraken. Die Schwedische Krone (4 % Gewicht) gibt es dort nicht, sie zählt mit 11 Kronen je Euro
const DXY = [['EURUSD', -0.576], ['USDJPY', 0.136], ['GBPUSD', -0.119], ['USDCAD', 0.091], ['USDCHF', 0.036]];
async function dollar(B, now) {
  const seit = Math.floor((now - 40 * 864e5) / 1000), R = await Promise.all(DXY.map(async ([p]) => { const j = await B.json(`https://api.kraken.com/0/public/OHLC?pair=${p}&interval=1440&since=${seit}`), r = Object.entries(j.result || {}).find(([k, v]) => k !== 'last' && Array.isArray(v)); if (!r) throw new Error(`${p} fehlt`); return new Map(r[1].map(x => [+x[0], +x[4]])); }));
  const L = [...R[0].keys()].filter(t => R.every(m => m.get(t) > 0)).sort((a, b) => b - a).map(t => ({ d: tagS(t * 1000), v: 50.14348112 * DXY.reduce((a, [, w], i) => a * R[i].get(t) ** w, 1) * (11 / R[0].get(t)) ** 0.042 })); return { ...reihe(L, true), src: 'Kraken (aus Wechselkursen berechnet)' };
}
// Öl (WTI): Dauer-Kontrakt bei OKX, folgt dem Preis an der Rohstoffbörse
async function oel(B) {
  let err; for (const h of ['www.okx.com', 'eea.okx.com']) try { const j = await B.json(`https://${h}/api/v5/market/candles?instId=CL-USDT-SWAP&bar=1Dutc&limit=40`, {}, 8000); if (String(j.code) !== '0' || !(j.data || []).length) throw new Error('OKX meldet ' + j.code); return { ...reihe(j.data.map(r => ({ d: tagS(+r[0]), v: +r[4] })).sort((a, b) => a.d < b.d ? 1 : -1), true), src: 'OKX' }; } catch (e) { err = e; }
  throw err;
}
const QUELLE = { DGS10: zins10, DFF: leitzins, DTWEXBGS: dollar, DCOILWTICO: oel }, MOEGLICH = { DGS10: [-2, 20], DFF: [-1, 20], DTWEXBGS: [60, 170], DCOILWTICO: [5, 400] };
// Der Leitzins ändert sich nur nach einem Termin: höchstens einmal am Tag fragen, nach dem Termin sofort. q = zuletzt geholt. Die Inflation holt cpiTask, hier bleibt der alte Stand, solange er nicht veraltet ist
const nochGut = (x, now) => { if (!x) return false; if (x.id === 'CPIAUCSL') return !!x.q && x.d >= monat(cpiSoll(now), -2); if (x.id !== 'DFF' || !x.q || now - x.q > 20 * 36e5) return false; const e = MR.events().filter(e => e.type === 'fomc' && e.t <= now).pop(); return !e || x.q > e.t; };
async function loadMacro(B, now, old) {
  const cosd = new Date(now - 420 * 864e5).toISOString().slice(0, 10), bad = [], week = MR.rotWeek(now), schlecht = (f, e) => bad.push(f.id + ': ' + String(e.message).slice(0, 40));
  const res = await Promise.all(FRED.map(async f => {
    let alt = (old && old.items || []).find(x => x.id === f.id) || null; if (nochGut(alt, now)) return alt; if (alt && f.id === 'CPIAUCSL' && String(alt.d).slice(0, 7) < monat(cpiSoll(now), -2)) alt = null;
    if (QUELLE[f.id]) try { const x = await QUELLE[f.id](B, now), [lo, hi] = MOEGLICH[f.id]; if (!(x.v > lo && x.v < hi)) throw new Error('unmöglicher Wert ' + x.v); return { ...f, ...x, q: now }; } catch (e) { schlecht(f, e); }
    try { const csv = await B.text(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${f.id}&cosd=${cosd}`, {}, 12000); return { ...f, ...parseFred(csv, f.mode), src: 'FRED', ...(f.id === 'SP500' ? { rs: rotOf(fredRows(csv).map(r => ({ t: Date.parse(r.d), c: r.v })), now, true) } : {}) }; } catch (e) { schlecht(f, e); return alt; }
  }));
  const n = FRED.findIndex(f => f.id === 'SP500');
  if (!res[n] || !res[n].rs || res[n].rs.w !== week || bad.some(x => x.startsWith('SP500'))) { try { const x = await tokKraken(B, now, 'SPYxUSD', 10); if (x.rs) res[n] = { ...FRED[n], ...x }; else bad.push('SPYx: zu wenig Tage'); } catch (e) { bad.push('SPYx: ' + String(e.message).slice(0, 40)); } }
  const q = FRED.findIndex(f => f.id === 'NASDAQCOM');
  if (!res[q] || res[q].name !== FRED[q].name || bad.some(x => x.startsWith('NASDAQCOM'))) { try { const { rs, ...x } = await tokKraken(B, now, 'QQQxUSD', 1); res[q] = { ...FRED[q], ...x, name: 'Nasdaq 100 (QQQ)', unit: '$' }; } catch (e) { bad.push('QQQx: ' + String(e.message).slice(0, 40)); } }
  return { t: now, v: 6, bad, items: res.filter(Boolean) };
}

// ---------- OKX: Bestände lesen ----------
// Zugang nur mit Leserecht, die drei Werte liegen als Geheimnisse bei Cloudflare (OKX_KEY, OKX_SECRET, OKX_PASS). Hier gibt es keinen Befehl zum Kaufen, Verkaufen oder Auszahlen
const OKX_ERR = { 50100: 'Der API-Zugang ist gesperrt.', 50102: 'Die Uhrzeit passt nicht. Versuch es gleich noch einmal.', 50105: 'Die Passphrase stimmt nicht (OKX_PASS).', 50110: 'Der Zugang ist auf bestimmte IP-Adressen beschränkt. Leg ihn ohne IP-Adresse neu an.', 50111: 'Der API-Schlüssel stimmt nicht (OKX_KEY).', 50113: 'Der geheime Schlüssel stimmt nicht (OKX_SECRET).', 50114: 'Dem Zugang fehlt das Leserecht.', 50119: 'Diesen API-Schlüssel kennt OKX nicht (OKX_KEY). Vielleicht wurde er gelöscht.', 50120: 'Dem Zugang fehlt das Leserecht.' };
const okxDa = env => !!(env.OKX_KEY && env.OKX_SECRET && env.OKX_PASS), txt = s => new TextEncoder().encode(s);
async function okxSign(secret, text) { const k = await crypto.subtle.importKey('raw', txt(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, txt(text))))); }
async function okxGet(B, env, host, path) {
  const t = new Date().toISOString(), r = await B.fetch(`https://${host}${path}`, { headers: { 'OK-ACCESS-KEY': env.OKX_KEY.trim(), 'OK-ACCESS-SIGN': await okxSign(env.OKX_SECRET.trim(), t + 'GET' + path), 'OK-ACCESS-TIMESTAMP': t, 'OK-ACCESS-PASSPHRASE': env.OKX_PASS.trim(), 'Content-Type': 'application/json' } }, 8000);
  let j = null; try { j = await r.json(); } catch (e) {} if (!j || j.code == null) throw new Error('OKX antwortet nicht (HTTP ' + r.status + ')'); if (String(j.code) !== '0') { const e = new Error(OKX_ERR[j.code] || `OKX meldet Fehler ${j.code}`); e.code = String(j.code); throw e; } return j.data || [];
}
async function okxTask(env, host) {
  const B = budget(12); if (!okxDa(env)) { const r = await B.fetch('https://eea.okx.com/api/v5/public/time', {}, 6000), j = await r.json().catch(() => null); if (!j || String(j.code) !== '0') throw new Error('HTTP ' + r.status); return { probe: true }; }
  let err; for (const h of host ? [host] : ['eea.okx.com', 'www.okx.com']) try {
    const [acc, fund, sav, cfg] = await Promise.all([okxGet(B, env, h, '/api/v5/account/balance'), okxGet(B, env, h, '/api/v5/asset/balances'), okxGet(B, env, h, '/api/v5/finance/savings/balance').catch(() => null), okxGet(B, env, h, '/api/v5/account/config').catch(() => null)]);
    const b = {}, p = {}, add = (c, v) => { if (c && +v > 0) b[c] = +((b[c] || 0) + +v).toFixed(10); };
    for (const d of (acc[0] && acc[0].details) || []) { add(d.ccy, d.cashBal != null && d.cashBal !== '' ? d.cashBal : d.eq); if (+d.eq > 0 && +d.eqUsd > 0) p[d.ccy] = +(+d.eqUsd / +d.eq).toPrecision(7); } for (const d of fund) add(d.ccy, d.bal); for (const d of sav || []) add(d.ccy, d.amt);
    return { host: h, b, p, earn: !!sav, perm: cfg && cfg[0] && cfg[0].perm != null ? String(cfg[0].perm) : null };
  } catch (e) { err = err || e; if (e.code !== '50119') break; }
  throw err;
}

// ---------- Telegram ----------
const tgApi = (B, env, method, body) => B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
// Knöpfe unter einer Nachricht: Reihen aus [Text, Daten]
const kb = rows => rows && rows.length ? { reply_markup: { inline_keyboard: rows.map(x => x.map(([text, d]) => ({ text, callback_data: d }))) } } : {};
async function tgSend(B, env, chat, text, x = {}) {
  if (!env.TELEGRAM_TOKEN || !chat) return false;
  const post = body => B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, disable_web_page_preview: true, ...body, ...x }) });
  const lg = t => t.replace(/<[^>]+>/g, '').length; // Telegram zählt ohne Formatierung, erlaubt sind 4096 Zeichen
  if (lg(text) > 3900) {
    let ok = true, part = '';
    for (const block of text.split('\n\n')) { if (part && lg(part) + lg(block) > 3800) { ok = (await tgSend(B, env, chat, part)) && ok; part = ''; } part += (part ? '\n\n' : '') + block; }
    return lg(part) > 3900 ? tgSend(B, env, chat, part.slice(0, part.lastIndexOf('\n', 3800)), x) && ok : (await tgSend(B, env, chat, part, x)) && ok;
  }
  try { return !!(await post({ text, parse_mode: 'HTML' })).ok; }
  catch (e) {
    if (e.status !== 400) return false;
    // Telegram mag die Formatierung nicht: als einfachen Text noch einmal senden
    try { return !!(await post({ text: text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') })).ok; } catch (e2) { return false; }
  }
}
// Befehle, die Telegram im Menü neben dem Textfeld anzeigt
const CMDS = [['heute', 'Das machst du heute, mit Knöpfen'], ['trades', 'Offene Trades ansehen und schließen'], ['alarm', 'Kurs-Alarm, zum Beispiel /alarm gold 3500'], ['geld', 'Was in welchem Topf liegt'], ['haushalt', 'Haushalt: Was heute noch drin ist'], ['aufgaben', 'Deine Aufgaben zum Abhaken'], ['ausblick', 'Abend-Update: Prognose und Check deiner Trades'], ['rotation', 'Wohin mit dem Geld: aktuelle Aufteilung'], ['crash', 'Kaufkurse für einen Flash Crash'], ['bot', 'Trading-Bot (Spielgeld): Kontostand und Trades'], ['woche', 'Wochenrückblick: Trades und Geld'], ['sicherung', 'Alle deine Eingaben als Datei'], ['status', 'Aktuelle Marktlage'], ['hilfe', 'Was du mir schreiben kannst']];
const TASTEN = { keyboard: [[{ text: '☀️ Heute' }, { text: '☑️ Aufgaben' }, { text: '🏠 Haushalt' }], [{ text: '🎯 Trades' }, { text: '🔔 Alarme' }, { text: '💰 Geld' }], [{ text: '🌙 Ausblick' }, { text: '❓ Hilfe' }]], resize_keyboard: true, is_persistent: true, input_field_placeholder: 'z. B. Gold short 3750 Stop 3850' };
const WORTE = { heute: 'heute', update: 'heute', trades: 'trades', trade: 'trades', alarm: 'alarm', alarme: 'alarm', geld: 'geld', konto: 'geld', portfolio: 'geld', ausblick: 'ausblick', abend: 'ausblick', morgen: 'ausblick', rotation: 'rotation', crash: 'crash', bot: 'bot', woche: 'woche', 'wochenrückblick': 'woche', sicherung: 'sicherung', backup: 'sicherung', haushalt: 'haushalt', budget: 'haushalt', ausgaben: 'haushalt', aufgaben: 'aufgaben', todo: 'aufgaben', todos: 'aufgaben', status: 'status', lage: 'status', hilfe: 'hilfe', help: 'hilfe', start: 'start' };
const mengeT = v => v.toLocaleString('de-AT', { maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : 6 }), dNr = t => Math.floor(t / 864e5), kurz6 = v => String(+(+v).toPrecision(6)), mitGeld = (st, eur) => x => { const v = st.cur === 'EUR' && eur > 0 ? x / eur : x; return de(v, v && Math.abs(v) < 10 ? 2 : 0) + (v === x && !(st.cur === 'EUR' && eur > 0) ? ' $' : ' €'); };
// Knöpfe zu den Trade-Checks. Alles Nötige steht im Knopf selbst (höchstens 64 Zeichen): Art | Kennung | Werte
const tradeKb = checks => (checks || []).filter(c => c.id && !/^pos-/.test(c.id) && !['keep', 'nodata'].includes(c.act)).slice(0, 5).flatMap(c => { const p = c.act === 'stopped' || c.act === 'touched' ? c.stop : c.act === 'target' ? c.target : null, w = c.act === 'target' ? 'ziel' : p ? 'stop' : 'plan'; return [...(c.newStop ? [[[`🔒 ${c.name}: Stop ${MR.pxT(c.newStop)} ist gesetzt`, `s|${c.id}|${kurz6(c.newStop)}`]]] : []), [[`✔️ ${c.name} ist zu`, `c|${c.id}|${p ? kurz6(p) : ''}|${w}`], ...(['stopped', 'touched', 'target', 'wait'].includes(c.act) ? [['Ist noch offen', `o|${c.id}`]] : [])]]; });
// Knöpfe zur Liste „Das machst du heute“
function dayKb(D, checks, now) {
  const d = dNr(now), R = []; for (const x of D.L) {
    if (x.k === 'spot') R.push([['✅ Nachgekauft', `b|${d}|${D.T.ohne ? '' : D.T.rows.filter(q => q.now > 0.5 && q.nowQty).map(q => q.sym + kurz6(q.now)).join('|')}`]]);
    else if (x.k === 'sell' && x.f > 0) R.push([[`✅ ${MR.ltAsset(x.id).name}${x.f < 1 ? `: ${Math.round(x.f * 100)} %` : ''} verkauft`, `v|${d}|${x.id}|${x.f}`]]);
    else if (x.k === 'rot') R.push([['✅ Umgeschichtet', `r|${d}`]]); else if (x.k === 'bal') R.push([['✅ Ausgeglichen', `e|${d}`]]);
    else if (x.k === 'task') R.push([[`✅ ${x.t.slice(0, 40)}`, `t|${x.id}`]]); else if (x.k === 'plan') R.push([['✅ So verteilt', `p|${d}|${D.P.steps.map(q => q.k + kurz6(q.amt)).join('|')}`]]);
  }
  return [...tradeKb(checks), ...R].filter(z => z.every(b => b[1].length <= 64)).slice(0, 12);
}
// Sofortige Antworten: Telegram ruft den Server an, statt dass er alle 15 Minuten nachfragt. Die eigene Adresse lernt der Server aus einem Aufruf der Statusseite oder der App
const HOOK_V = 1;
async function hookSecret(env) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('market-radar|' + env.TELEGRAM_TOKEN)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
async function hookCare(B, env, now) {
  const h = await kvGet(env, 'hook', null); if (!h || !h.url || !env.TELEGRAM_TOKEN) return null; if (h.ok && h.v === HOOK_V && now - h.t < 6 * 36e5) return h;
  let n; try {
    const i = (await tgApi(B, env, 'getWebhookInfo')).result || {}, url = h.url + '/tg', neu = i.url !== url || h.v !== HOOK_V;
    if (neu) await tgApi(B, env, 'setWebhook', { url, secret_token: await hookSecret(env), allowed_updates: ['message', 'callback_query'], max_connections: 1 });
    n = { url: h.url, ok: true, v: HOOK_V, t: now, since: neu ? now : h.since || now, err: !neu && i.last_error_date && now / 1000 - i.last_error_date < 6 * 3600 ? String(i.last_error_message || 'Fehler').slice(0, 120) : null };
  } catch (e) { n = { ...h, ok: false, t: now, err: e.message }; }
  await kvPut(env, 'hook', n); return n.ok ? n : null;
}
async function tgSave(env, old, set, now) { const s = cleanSettings({ ...old, ...set }); s.updated = Math.max(now, (+old.updated || 0) + 1); await kvPut(env, 'settings', s); return s; }
const NICHT_DA = 'Dafür muss zuerst die App mit dem Server verbunden sein: App öffnen, „Mehr“, dann „Einstellungen“.';
// Eine Änderung eintragen und „Rückgängig“ möglich machen. x: { key: Knopf-Kennung gegen doppeltes Tippen, mid, kb }
async function tgDo(B, env, chat, st, a, x, now) {
  const res = MR.act(st, a, { now, m: mitGeld(st, x.eur), px: x.px, rot: x.rot }); if (res.err) return res;
  const D = await kvGet(env, 'tgd', { u: [], d: {} }), id = now.toString(36), rec = { id, t: now, b: MR.backOf(st, res), key: x.key || null, mid: x.mid || null, kb: x.kb || null };
  await tgSave(env, st, res.set, now); D.u = [rec, ...D.u].slice(0, 10); if (x.key) D.d = Object.fromEntries(Object.entries({ ...D.d, [x.key]: now }).sort((p, q) => q[1] - p[1]).slice(0, 60)); await kvPut(env, 'tgd', D);
  const rows = a.k === 'close' && res.jid && a.w === 'plan' ? [[['War aus dem Bauch', `w|${res.jid}|bauch`]], [['↩️ Rückgängig', `u|${id}`]]] : [[['↩️ Rückgängig', `u|${id}`]]];
  await tgSend(B, env, chat, `${x.head || '✅ '}${x.text ? x.text(res) : esc(res.t)}`, kb(x.rows ? [...x.rows, ...rows] : rows)); return res;
}
// Tipp auf einen Knopf
async function tgPress(B, env, q, tg, now) {
  const say = (text, alert) => tgApi(B, env, 'answerCallbackQuery', { callback_query_id: q.id, text: String(text).slice(0, 190), show_alert: !!alert }).catch(() => {}), M = q.message, chat = M && M.chat && M.chat.id;
  if (!tg.owner || !q.from || q.from.id !== tg.owner.id || chat !== tg.owner.id) return say('Dieser Bot ist privat.');
  const data = String(q.data || ''), [k, id, ...v] = data.split('|'), key = `${M.message_id}|${data}`, mk = (M.reply_markup && M.reply_markup.inline_keyboard) || []; if (k === 'x') return say('Schon erledigt.');
  const old = await kvFresh(env, 'settings', null); if (!old) return say(NICHT_DA, true); const st = cleanSettings(old), edit = rows => tgApi(B, env, 'editMessageReplyMarkup', { chat_id: chat, message_id: M.message_id, reply_markup: { inline_keyboard: rows } }).catch(() => {});
  const D = await kvGet(env, 'tgd', { u: [], d: {} });
  if (k === 'u') {
    const rec = D.u.find(y => y.id === id); if (!rec) { await edit([]); return say('Das ist schon zu lange her. Bitte korrigiere es in der App.', true); }
    const res = MR.undo(st, rec.b); if (res.err) return say(res.err, true); await tgSave(env, st, res.set, now); D.u = D.u.filter(y => y !== rec); if (rec.key) delete D.d[rec.key]; await kvPut(env, 'tgd', D); await say('Rückgängig gemacht'); if (rec.q) return edit(mk.map(z => z.map(b => b.callback_data === data ? rec.q : b)));
    await tgApi(B, env, 'editMessageText', { chat_id: chat, message_id: M.message_id, text: `↩️ Rückgängig gemacht. (${String(M.text || '').slice(0, 300)})` }).catch(() => {}); if (rec.mid && rec.kb) await tgApi(B, env, 'editMessageReplyMarkup', { chat_id: chat, message_id: rec.mid, reply_markup: { inline_keyboard: rec.kb } }).catch(() => {}); return;
  }
  if (D.d[key]) return say('Das ist schon eingetragen.'); if (['b', 'v', 'p', 'k', 'r', 'e'].includes(k) && Math.abs(dNr(now) - +id) > 4) return say('Diese Nachricht ist schon älter. Tippe auf „Heute“ für den neuesten Stand.', true);
  if (k === 't') {
    const res = MR.act(st, { k: 'done', id }, { now }); if (res.err) return say(res.err, true); const rid = now.toString(36), q0 = mk.flat().find(b => b.callback_data === data) || { text: '✅ Erledigt', callback_data: data };
    await tgSave(env, st, res.set, now); D.u = [{ id: rid, t: now, b: MR.backOf(st, res), key, q: q0 }, ...D.u].slice(0, 10); D.d = Object.fromEntries(Object.entries({ ...D.d, [key]: now }).sort((p, q) => q[1] - p[1]).slice(0, 60)); await kvPut(env, 'tgd', D);
    await edit(mk.map(z => z.map(b => b.callback_data === data ? { text: `✓ ${q0.text.replace(/^✅ /, '').slice(0, 30)} · doch nicht`, callback_data: `u|${rid}` } : b))); return say(res.t);
  }
  const paare = () => v.map(y => y.match(/^([A-Z]+)([\d.e+-]+)$/)).filter(Boolean).map(y => [y[1], +y[2]]), T = st.trades.find(t => t.id === id), ohne = k === 'b' && !(st.spot.amt > 0);
  const a = k === 'b' ? { k: 'spot', rows: ohne ? [] : paare() } : k === 'k' ? { k: 'crash', rows: paare() } : k === 'v' ? { k: 'sell', s: v[0], f: +v[1] } : k === 'r' ? { k: 'rot' } : k === 'p' ? { k: 'plan', steps: Object.fromEntries(paare()) } : k === 'e' ? { k: 'bal' } : k === 's' ? { k: 'stop', id, v: +v[0] } : k === 'c' ? { k: 'close', id, p: +v[0] || null, w: v[1] || 'plan' } : k === 'o' ? { k: 'open', id } : k === 'w' ? { k: 'why', id, w: v[0] } : k === 'a' ? (v[0] === 'x' ? { k: 'alarmX', id } : { k: 'alarmN', id, neu: 'a' + now.toString(36) }) : null; if (!a) return say('Das kenne ich nicht.');
  const syms = a.rows ? a.rows.map(y => y[0]) : a.k === 'sell' ? [a.s] : a.k === 'close' && !a.p && T ? [T.sym] : [], need = syms.map(MR.TSYM).filter(y => KRAKEN_PAIR[y]), px = need.length || (st.cur === 'EUR' && !ohne) ? await quotes(B, need.length ? need : ['BTC']) : {}, rot = k === 'r' ? rotInfo(await kvGet(env, 'cache', {}), st) : null;
  // Der gedrückte Knopf wird zu „Erledigt“, die anderen bleiben
  const done = mk.map(z => z.map(b => b.callback_data === data ? { text: '✓ Erledigt', callback_data: 'x' } : b)), still = ['w', 'a', 'o'].includes(k);
  if (still) { const res = MR.act(st, a, { now, px }); if (res.err) return say(res.err, true); await tgSave(env, st, res.set, now); await edit(k === 'a' ? (v[0] === 'x' ? mk.filter(z => !z.some(b => b.callback_data === data)) : done) : k === 'w' ? mk.filter(z => !z.some(b => b.callback_data === data)) : done); return say(res.t, k === 'o'); }
  const res = await tgDo(B, env, chat, st, a, { px, rot, eur: px.EUR, key, mid: M.message_id, kb: mk }, now); if (res.err) return say(res.err, true); await say('Eingetragen'); await edit(done);
}
// Offene Trades mit Kurs und Knöpfen
function tradesText(st, q, m) {
  if (!st.trades.length) return { t: '🎯 <b>Keine offenen Trades</b>\n\nNeuen Trade eintragen: Schreib mir zum Beispiel\n„Gold short 3750 Stop 3850 Ziel 3600“', rows: [] };
  const L = ['🎯 <b>Deine offenen Trades</b>', ''], rows = []; for (const t of st.trades.slice(0, 12)) {
    const p = q[t.sym], r = p && t.s0 && t.dir * (t.e - t.s0) > 0 ? t.dir * (p - t.e) / Math.abs(t.e - t.s0) : null, pl = p ? t.dir * (p / t.e - 1) : null, n = `${MR.tName(t.sym)} ${t.dir === 1 ? 'Long' : 'Short'}`;
    L.push(`${pl == null ? '⚪' : pl >= 0 ? '🟢' : '🔴'} <b>${esc(n)}</b>${pl != null ? ` ${MR.sg(pl * 100, 1)} %` : ''}${r != null ? ` (${MR.sg(r, 1)} R)` : ''}${pl != null && t.qty ? ` ${pl >= 0 ? '+' : '−'}${m(Math.abs(t.qty * (p - t.e)))}` : ''}`, `    Kurs ${MR.pxT(p)} · Einstieg ${MR.pxT(t.e)} · Stop ${MR.pxT(t.stop)}${t.target ? ` · Ziel ${MR.pxT(t.target)}` : ''}`); rows.push([[`✔️ ${n} ist zu`, `c|${t.id}||plan`]]);
  }
  L.push('', 'Stop ändern: „Stop Gold 3800“. Mit Kurs schließen: „Gold zu 3700“.'); return { t: L.join('\n'), rows };
}
function geldText(st, cache, q, m, now) {
  const info = Object.fromEntries(st.spot.pf.map(e => [e.sym, { price: q[MR.TSYM(e.sym)] || null, st: { error: 'x' } }])), V = MR.pfView(st.spot, info, now), I = rotInfo(cache, st), P = MR.planView(st.plan, { S: V.total, R: I ? I.M.V.total : st.rot.amt, T: st.plan.T, K: st.spot.crash, C: st.plan.C }, { now, rot: st.rot.lv }), fehlt = V.items.filter(x => x.value == null).map(x => x.name);
  if (!(P.sum > 0)) return '💰 <b>Noch nichts eingetragen</b>\n\nÖffne die App bei „Geld“ und trag ein, wie viel du anlegen willst. Sie teilt es auf deine Töpfe auf.';
  return [`💰 <b>Dein Geld: ${m(P.sum)}</b>`, '', ...P.rows.filter(x => x.ist > 0.5 || (P.on && x.w > 0)).map(x => `• <b>${esc(x.name)}</b> ${m(x.ist)}${P.sum ? ` (${Math.round(x.ist / P.sum * 100)} %${P.on ? `, Plan ${Math.round(x.w * 100)} %` : ''})` : ''}`), ...(V.items.length ? ['', '<b>Langfristig im Einzelnen</b>', ...V.items.slice(0, 12).map(x => `• ${esc(x.name)} ${x.value != null ? m(x.value) : 'ohne Kurs'}${x.pl != null ? ` (${MR.sg(x.pl * 100, 0)} %)` : ''}`), ...(V.cash > 0.5 ? [`• Kasse für Nachkäufe ${m(V.cash)}`] : [])] : []), ...(fehlt.length ? ['', `Ohne Kurs, nicht mitgezählt: ${esc(fehlt.join(', '))}`] : []), ...(P.on && P.steps.length ? ['', `👉 Zu verteilen: ${P.steps.map(x => `${esc(x.name)} ${m(x.amt)}`).join(', ')}`] : [])].join('\n');
}
// ---------- Haushalt und Aufgaben ----------
function hausText(st, now) {
  const v = MR.hhView(st, now), E = MR.euro; if (!v.da) return '🏠 <b>Haushalt noch leer</b>\n\nSchreib mir einfach, was du ausgibst:\n„12,50 Essen“ oder „Ausgabe 45 Tanken gestern“.\n\nEinnahmen, feste Kosten und dein Haushaltsgeld trägst du in der App ein: „Geld“, dann „Haushalt“.';
  const L = [`🏠 <b>Haushalt · ${MR.monName(v.D).split(' ')[0]}</b>`, '', hausZeile(v)]; if (v.kat.length) L.push('', ...v.kat.slice(0, 9).map(([k, a]) => `• ${k} ${E(a)}`));
  if (v.fi || v.vi) L.push('', `<b>Dein Monat:</b> ${E(v.fi + v.vi)} rein, ${E(v.fo)} feste Kosten${v.lim ? `, ${E(v.lim)} Haushaltsgeld` : ''}${v.sav ? `, ${E(v.sav)} Sparen` : ''}. Übrig: ${E(v.frei + v.vi)}.`); if (v.g) L.push(`🎯 ${esc(v.g.n || 'Sparziel')}: ${E(v.g.h)} von ${E(v.g.a)} (${Math.round(v.g.p * 100)} %)${v.g.fertig ? `, fertig im ${MR.monName(v.g.fertig)}` : ''}`);
  L.push('', 'Eintragen: „12,50 Essen“ oder „Einnahme 500 Verkauf“.'); return L.join('\n');
}
const hausZeile = v => { const E = MR.euro, t = v.left === 1 ? 'letzter Tag' : `noch ${v.left} Tage`; return !v.lim ? `Diesen Monat ausgegeben: <b>${E(v.vo)}</b>` : `${DOT[v.c]} ${v.rest < 0 ? `Haushaltsgeld um <b>${E(-v.rest)}</b> überzogen` : v.noch >= 0 ? `Heute noch <b>${E(v.noch)}</b> möglich` : `Heute <b>${E(-v.noch)}</b> mehr als geplant, für die nächsten Tage bleiben ${E(v.left > 1 ? v.rest / (v.left - 1) : 0)} pro Tag`} (${E(v.vo)} von ${E(v.limM)}, ${t})`; };
function todoText(st, now) {
  const v = MR.todoView(st.todo, now), z = x => `• ${esc(x.n)}${x.d && x.d !== MR.WIEN(now) ? `, ${MR.todoWann(x.d, now)}` : ''}${x.r ? ` (${MR.T_WH[x.r]})` : ''}`, lob = v.woche ? `👏 ${v.woche} diese Woche erledigt${v.serie > 1 ? `, ${v.serie} Tage in Folge` : ''}.` : null, neu = 'Neue Aufgabe: „Aufgabe Müll rausbringen morgen“ oder „Aufgabe Training jeden Montag“.';
  if (!v.n) return { t: ['☑️ <b>Keine offenen Aufgaben</b>', lob, '', neu].filter(x => x != null).join('\n'), rows: [] };
  const L = ['☑️ <b>Deine Aufgaben</b>'], G = [['⏰ Überfällig', v.spaet], ['👉 Heute', v.heute], ['Nächste 7 Tage', v.bald], ['Später', v.spaeter], ['Ohne Datum', v.ohne]]; for (const [n, A] of G) if (A.length) L.push('', `<b>${n}</b>`, ...A.slice(0, 12).map(z), ...(A.length > 12 ? [`… und ${A.length - 12} weitere in der App`] : []));
  if (lob) L.push('', lob); L.push('', neu); return { t: L.join('\n'), rows: [...v.spaet, ...v.heute, ...v.bald, ...v.ohne].slice(0, 10).map(x => [[`✅ ${x.n.slice(0, 40)}`, `t|${x.id}`]]) };
}
const alarmText = (st, q, hit) => st.al.length ? ['🔔 <b>Deine Kurs-Alarme</b>', '', ...st.al.map(a => `• ${esc(MR.alText(a))}${hit && hit[a.id] ? `, ausgelöst am ${viennaParts(hit[a.id]).label}` : q[a.s] ? ` (jetzt ${MR.pxT(q[a.s])}, ${MR.sg((a.p / q[a.s] - 1) * 100, 1)} % entfernt)` : ''}`), '', 'Neuer Alarm: „Alarm Bitcoin unter 40000“'].join('\n') : '🔔 <b>Noch kein Alarm gestellt</b>\n\nSchreib mir zum Beispiel:\n„Alarm Gold über 4000“\n„Alarm Bitcoin unter 40000“\n\nGeprüft wird jede Minute. Du bekommst dann sofort eine Nachricht.';
// Text oder Befehl. Ergebnis: { ask: 'day' | 'eve' } heißt, dass eine große Rechnung nötig ist
async function tgText(B, env, m, tg, now) {
  const chat = m.chat.id, send = (t, x) => tgSend(B, env, chat, t, x), raw = m.text.trim(), low = raw.toLowerCase(), w = low.replace(/^\/([a-zäöüß_]+)@\S+/, '$1').match(/[a-zäöüß]+/g) || [], cmd = (/^\//.test(raw) || w.length <= 2) && WORTE[w[0]] || (/^alarme?$/.test(w[0] || '') ? 'alarm' : null);
  if (cmd === 'start') { await send(helpText(), { reply_markup: TASTEN }); return {}; } if (cmd === 'hilfe') { await send(helpText(), { reply_markup: TASTEN }); return {}; }
  if (cmd === 'heute') return { ask: 'day' }; if (cmd === 'ausblick') return { ask: 'eve' };
  if (cmd === 'status') { const x = await kvGet(env, 'state', null); await send(x ? statusText(x, env) : 'Noch keine Daten. Der erste Durchlauf kommt in den nächsten 15 Minuten.'); return {}; }
  const old = await kvFresh(env, 'settings', null), st = cleanSettings(old), eurQ = async syms => { const L = [...new Set(syms.map(MR.TSYM).filter(s => KRAKEN_PAIR[s]))]; return L.length || st.cur === 'EUR' ? quotes(B, L.length ? L : ['BTC']) : {}; };
  if (cmd === 'crash') { await send(crashPlanText(st, await kvGet(env, 'crash', null), await eurQ([]), env)); return {}; }
  if (cmd === 'rotation') { const I = rotInfo(await kvGet(env, 'cache', {}), st), q = await eurQ([]); await send(I ? rotText(I, { full: true, eur: st.cur === 'EUR' ? q.EUR : null, env }).join('\n') : 'Die Rotation wird gerade berechnet. Versuch es in 15 Minuten noch einmal.', I && I.M.act ? kb([[['✅ Umgeschichtet', `r|${dNr(now)}`]]]) : {}); return {}; }
  if (cmd === 'bot') { const [z, cache] = await Promise.all([kvGet(env, 'bot', null), kvGet(env, 'cache', {})]), q = await eurQ([]); await send(z && cache.trend ? botText(z, st.bot, cache, { full: true, now, eur: st.cur === 'EUR' ? q.EUR : null, env }).join('\n') : 'Der Bot startet gerade. Versuch es in 15 Minuten noch einmal.'); return {}; }
  if (cmd === 'woche') { const q = await eurQ([]); const [hist, c] = await Promise.all([kvGet(env, 'hist', []), kvGet(env, 'cache', {})]); await send(weekText({ st, hist, now, env, zone: c.zone, eur: st.cur === 'EUR' ? q.EUR : null })); return {}; }
  if (cmd === 'sicherung') { const x = await bkText(env, now); if (!x || !(await tgDoc(B, env, chat, bkFile(now), x, bkCap(st)))) await send(x ? 'Die Datei konnte ich gerade nicht schicken. Versuch es später noch einmal.' : NICHT_DA); return {}; }
  if (cmd === 'haushalt' && !/\d/.test(raw)) { await send(hausText(st, now)); return {}; } if ((cmd === 'aufgaben' && (w.length === 1 || /^\/?aufgaben/i.test(raw))) || /^\/?(neue )?aufgabe:?$/i.test(raw)) { const x = todoText(st, now); await send(x.t, kb(x.rows)); return {}; }
  // „Aufgabe Müll rausbringen morgen“, „12,50 Essen“, „Einnahme 500 Verkauf“
  const auf = /^\/?(neue\s+)?(aufgabe|todo|to-do|erinnere?|merke?)(?=[\s:]|$)/i.test(raw) ? MR.liesAufgabe(raw.replace(/^\//, ''), now) : null, geldE = auf ? null : MR.liesGeld(raw, now), trag = async (a, x) => { if (!old) { await send(NICHT_DA); return {}; } const res = await tgDo(B, env, chat, st, a, x, now); if (res.err) await send('⚠️ ' + esc(res.err)); return {}; };
  if (auf && auf.pre) return trag({ k: 'todo', t: { id: 'a' + now.toString(36), n: auf.n, d: auf.d, r: auf.r, t: now } }, { head: '☑️ ', text: r => `<b>${esc(r.t)}</b>${auf.d ? '\nSie steht an dem Tag im Daily Update.' : '\nOhne Datum. Schreib zum Beispiel „bis Freitag“ dazu, dann erinnere ich dich.'}` });
  const eintrag = () => trag({ k: 'geld', e: { id: 'h' + now.toString(36), ...geldE } }, { head: geldE.k === 1 ? '💶 ' : '🏠 ', text: r => `<b>${esc(r.t)}</b>\n${hausZeile(MR.hhView({ ...st, ...r.set }, now))}` }); if (geldE && geldE.pre) return eintrag();
  if (cmd === 'trades') { const q = await eurQ(st.trades.map(t => t.sym)), x = tradesText(st, q, mitGeld(st, q.EUR)); await send(x.t, kb(x.rows)); return {}; }
  if (cmd === 'geld') { const q = await eurQ(st.spot.pf.map(e => e.sym)); await send(geldText(st, await kvGet(env, 'cache', {}), q, mitGeld(st, q.EUR), now)); return {}; }
  const o = MR.lies(raw), frage = /\?\s*$/.test(raw), n0 = Object.values(o.n)[0];
  if (cmd === 'alarm') {
    if (!n0) { const [q, H] = await Promise.all([eurQ(st.al.map(a => a.s)), kvGet(env, 'crashHit', {})]); await send(alarmText(st, q, H.al), kb(st.al.slice(0, 12).map(a => [[`🗑 ${MR.alText(a)}`, `a|${a.id}|x`]]))); return {}; }
    if (!old) { await send(NICHT_DA); return {}; } if (!o.sym) { await send('Für welchen Wert? Schreib zum Beispiel „Alarm Gold über 4000“.'); return {}; } if (!KRAKEN_PAIR[o.sym]) { await send(`Für ${esc(MR.tName(o.sym))} habe ich keinen Kurs im Minutentakt, da geht leider kein Alarm.`); return {}; }
    const q = await quotes(B, [o.sym]), p0 = q[o.sym], p = MR.numDe(n0, p0), d = o.ab || (p0 && p < p0 ? -1 : 1), nm = esc(MR.tName(o.sym)); if (!p || (p0 && (p / p0 > 10 || p / p0 < 0.1))) { await send(`Den Kurs habe ich nicht verstanden. ${nm} steht gerade bei ${MR.pxT(p0)}.`); return {}; }
    if (p0 && d * (p0 - p) >= 0) { await send(`${nm} steht schon bei ${MR.pxT(p0)}, also ${d === 1 ? 'über' : 'unter'} ${MR.pxT(p)}.`); return {}; }
    const a = { id: 'a' + now.toString(36), s: o.sym, p, d, t: now, n: o.rest.filter(y => !['bei', 'auf', 'ist', 'wenn', 'dollar', 'usd'].includes(y)).join(' ') }, res = await tgDo(B, env, chat, st, { k: 'alarm', a }, { head: '🔔 ', text: () => `<b>Alarm gestellt: ${esc(MR.alText(a))}</b>\n${p0 ? `Jetzt ${MR.pxT(p0)}. ` : ''}Ich prüfe jede Minute und melde mich dann.` }, now); if (res.err) await send(esc(res.err)); return {};
  }
  if (o.sym && !frage) {
    const q = await eurQ([o.sym]), p0 = q[o.sym] || null, N = k => o.n[k] != null ? MR.numDe(o.n[k], k === 'qty' || k === 'amt' ? null : p0) : null, nm = esc(MR.tName(o.sym)), geld = mitGeld(st, q.EUR), T = st.trades.filter(t => t.sym === o.sym).sort((a, b) => b.t - a.t)[0], tun = async (a, x) => { if (!old) { await send(NICHT_DA); return {}; } const res = await tgDo(B, env, chat, st, a, { px: q, eur: q.EUR, ...x }, now); if (res.err) await send('⚠️ ' + esc(res.err)); return {}; };
    if (o.dir && (o.n.e || o.n.stop)) {
      const x = MR.tradeTry({ sym: o.sym, dir: o.dir, e: N('e') || p0, stop: N('stop'), target: N('target'), qty: N('qty') }, p0, now); if (x.err) { await send('⚠️ ' + esc(x.err)); return {}; }
      const t = x.t, loss = t.qty && t.stop ? t.qty * Math.abs(t.e - t.stop) : null, crv = t.stop && t.target ? Math.abs(t.target - t.e) / Math.abs(t.e - t.stop) : null;
      return tun({ k: 'trade', t }, { text: () => [`<b>${nm} ${t.dir === 1 ? 'Long' : 'Short'} eingetragen</b>`, `Einstieg ${MR.pxT(t.e)}${o.n.e ? '' : ' (Kurs von jetzt)'} · ${t.stop ? `Stop ${MR.pxT(t.stop)}` : 'noch kein Stop'}${t.target ? ` · Ziel ${MR.pxT(t.target)}` : ''}${t.qty ? ` · Menge ${t.qty.toLocaleString('de-AT', { maximumFractionDigits: 6 })}` : ''}`, loss ? `Beim Stop verlierst du ${geld(loss)}${st.acct.acc > 0 ? `, das sind ${de(loss / st.acct.acc * 100, 1)} % vom Trading-Konto` : ''}.` : null, crv ? `Chance-Risiko 1 : ${de(crv, 1)}.` : null, t.stop ? null : `⚠️ Ohne Stop kann ein einziger Trade viel Geld kosten. Schreib zum Beispiel „Stop ${nm} ${Math.round(t.e * (t.dir === 1 ? 0.97 : 1.03))}“.`].filter(Boolean).join('\n') });
    }
    if (o.kauf && (o.n.qty || o.n.amt)) { const p = N('e') || p0; if (!p) { await send(`Für ${nm} habe ich gerade keinen Kurs. Schreib ihn dazu, zum Beispiel „0,01 ${nm} gekauft bei 38500“.`); return {}; } const u = N('amt') ? N('amt') * (o.cur === '€' || (!o.cur && st.cur === 'EUR') ? q.EUR || 1 : 1) : null; return tun({ k: o.kauf === 1 ? 'buy' : 'sold', s: o.sym, q: N('qty') || u / p, p }); }
    if (o.zu) { if (!T) { await send(`Für ${nm} ist kein Trade offen.`); return {}; } return tun({ k: 'close', id: T.id, p: N('e'), w: 'plan' }); }
    if (!o.dir && (o.n.stop || (o.n.target && !o.n.e))) { if (!T) { await send(`Für ${nm} ist kein Trade offen. Neuer Trade: „${nm} long 3700 Stop 3600“.`); return {}; } return tun({ k: o.n.stop ? 'stop' : 'ziel', id: T.id, v: N('stop') || N('target') }); }
    if (p0) { await send(`<b>${nm}: ${MR.pxT(p0)}</b>${st.cur === 'EUR' && q.EUR ? ` (${de(p0 / q.EUR, p0 > 1000 ? 0 : 2)} €)` : ''}\n\nTrade eintragen: „${nm} long 3700 Stop 3600“\nAlarm stellen: „Alarm ${nm} über 4000“`.replace(/3700/g, kurz6(MR.tick(p0))).replace(/3600/g, kurz6(MR.tick(p0 * 0.97))).replace(/4000/g, kurz6(MR.tick(p0 * 1.05)))); return {}; }
  }
  if (geldE && geldE.sicher && !frage && !o.sym && !o.dir) return eintrag();
  await send(helpText(), { reply_markup: TASTEN }); return {};
}
// Eine Nachricht oder ein Knopf von Telegram. Ergebnis: { ask }, wenn das Daily oder Abend-Update gerechnet werden soll
async function tgUpdate(B, env, u, tg, now) {
  tg.offset = Math.max(tg.offset && u.update_id - tg.offset > -1000 ? tg.offset : 0, u.update_id);
  if (u.callback_query) { await tgPress(B, env, u.callback_query, tg, now); return {}; }
  const m = u.message; if (!m || !m.chat || m.chat.type !== 'private') return {}; const cmd = String(m.text || '').trim().split(/\s+/)[0].toLowerCase().replace(/@.*$/, ''), name = [m.from && m.from.first_name, m.from && m.from.last_name].filter(Boolean).join(' ') || 'du';
  if (!tg.owner && cmd === '/start') {
    tg.owner = { id: m.chat.id, name, since: now }; tg.neu = 2;
    await tgSend(B, env, m.chat.id, `👋 Hallo ${esc(name)}, Market Radar ist jetzt mit deinem Telegram verbunden.\n\nDu bekommst hier neue Signale, Hinweise vor wichtigen US-Terminen, Risikomeldungen, jeden Morgen das Daily Update und jeden Abend den Ausblick auf morgen.\n\nUnten sind Tasten für das Wichtigste. „Hilfe“ zeigt, was du mir schreiben kannst.`, { reply_markup: TASTEN }); return {};
  }
  if (!tg.owner || m.chat.id !== tg.owner.id) { await tgSend(B, env, m.chat.id, 'Dieser Bot ist privat.'); return {}; }
  if (typeof m.text !== 'string') { await tgSend(B, env, m.chat.id, m.voice || m.audio ? 'Sprachnachrichten kann ich nicht anhören. Tipp auf das Mikrofon deiner Tastatur und diktier den Satz, zum Beispiel „Gold short 3750 Stop 3850“.' : 'Damit kann ich nichts anfangen. Schreib „Hilfe“, dann siehst du, was geht.'); return {}; }
  return tgText(B, env, m, tg, now);
}
async function tgSetup(B, env, tg) {
  let ch = false; if (!tg.bot) { try { const me = await tgApi(B, env, 'getMe'); tg.bot = me.result && me.result.username; ch = true; } catch (e) {} }
  if (tg.cmds !== CMDS.length) { tg.cmds = CMDS.length; ch = true; try { await tgApi(B, env, 'setMyCommands', { commands: CMDS.map(([command, description]) => ({ command, description })) }); } catch (e) {} }
  return ch;
}
// Ersatzweg ohne direkten Draht: alle 15 Minuten nachfragen
async function tgPoll(B, env, tg, now) {
  if (!env.TELEGRAM_TOKEN) return { changed: false, error: 'Kein Telegram-Schlüssel hinterlegt' };
  const ask = []; const j = await B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/getUpdates?offset=${(tg.offset || 0) + 1}&timeout=0&allowed_updates=%5B%22message%22%2C%22callback_query%22%5D`); let changed = await tgSetup(B, env, tg);
  for (const u of j.result || []) { changed = true; try { const q = await tgUpdate(B, env, u, tg, now); if (q.ask) ask.push(q.ask); } catch (e) { console.log('Telegram', e && e.stack); } }
  return { changed, ask };
}
const ICON = { long: '🟢', short: '🔴', exit: '🟠', hold: '🔵', wait: '🟡', pause: '⛔', nodata: '⚪' };
function statusText(st, env) {
  const p = viennaParts(st.t);
  const lines = [`📊 <b>Market Radar · ${p.label} ${p.time}</b>`, `Marktlage: <b>${st.market.score == null ? '–' : st.market.score}/100</b> · ${esc(st.market.verdict)}`, ''];
  for (const b of st.market.bullets.slice(0, 7)) lines.push('• ' + esc(b.text));
  lines.push('');
  for (const r of st.coins) if (r.code) lines.push(`${ICON[r.code] || '•'} ${esc(r.name)}: ${esc(r.label)}${r.total != null ? ` (${r.total})` : ''} · ${usd(r.price)}`);
  if (st.strat) lines.push('', `Strategie: ${esc(st.strat)} · ${TFL[st.tf]}-Kerzen`);
  if (st.zone) lines.push('', `₿ Bitcoin-Kaufzone: <b>${esc(st.zone.label)}</b> (${st.zone.buyN} von ${st.zone.buyMax} Boden-Signalen, Stand ${viennaParts(st.zone.t).label} ${viennaParts(st.zone.t).time})`);
  if (st.amp && st.amp.list && st.amp.list.length) lines.push('', '🚦 Ampel (Spot): ' + st.amp.list.map(a => `${a.state === 1 ? '🟢' : '🔴'} ${esc(MR.ltAsset(a.sym).name)} ${esc(a.label)}`).join(' · '));
  if (st.macro && st.macro.length) { lines.push(''); lines.push(st.macro.slice(0, 5).map(m => `${esc(m.name)} ${de(m.v, m.unit === '%' ? 2 : m.v >= 1000 ? 0 : 1)}${m.unit === '%' ? ' %' : ''}`).join(' · ')); }
  lines.push('', `<a href="${esc(env.APP_URL)}">App öffnen</a>`);
  return lines.join('\n');
}
function helpText() {
  return ['🕹 <b>Telegram ist deine Fernbedienung</b>', '', '<b>Einfach schreiben (oder diktieren)</b>',
    '• „Gold short 3750 Stop 3850 Ziel 3600“ trägt einen Trade ein', '• „Stop Gold 3800“ ändert den Stop', '• „Gold zu 3700“ schließt ihn, das Ergebnis kommt ins Tagebuch', '• „Bitcoin gekauft für 50 €“ kommt ins Portfolio', '• „Alarm Bitcoin unter 40000“ meldet sich, sobald der Kurs da ist', '• „12,50 Essen“ oder „Ausgabe 45 Tanken gestern“ kommt in den Haushalt', '• „Aufgabe Müll rausbringen jeden Montag“ merke ich mir und erinnere dich', '',
    '<b>Befehle</b>', ...CMDS.map(([c, t]) => `/${c} – ${esc(t)}`), '',
    '<b>Was von selbst kommt</b>',
    '☀️ Daily Update: jeden Morgen, was heute zu tun ist, mit Knöpfen zum Abhaken.',
    '🌙 Abend-Update: Ausblick und Check deiner offenen Trades.',
    '🎯 Dein Stop oder Ziel ist erreicht: innerhalb von 15 Minuten.',
    '🔔 Kurs-Alarm und ⚡ Flash Crash: jede Minute geprüft.',
    '₿ Kaufzone: Mehrere Boden-Signale sind gleichzeitig an. Das ist selten, historisch waren das gute Nachkauf-Tage.',
    '🟢 Long prüfen / 🔴 Short prüfen / 🟠 Ausstieg prüfen: Signale nur zum Beobachten.',
    '📒 Wochenrückblick: jeden Sonntag nach dem Abend-Update, dazu deine Sicherung als Datei.',
    '⛔ Heute nicht traden: US-Termin, Risikomeldung oder extreme Schwankung.',
    '', 'Ergebnisse in R: 1 R ist das Risiko bis zum Stop. +2 R = doppelt so viel gewonnen wie riskiert.',
    '', 'Gekauft oder verkauft wird hier nichts, das machst du bei deiner Börse. Keine Anlageberatung.'].join('\n');
}
function signalText(e, r, env) {
  const p = viennaParts(e.t);
  return [`${ICON[e.dir === 1 ? 'long' : 'short']} <b>${esc(r.name)}: ${esc(r.label || (e.dir === 1 ? 'Long prüfen' : 'Short prüfen'))}</b> · Score ${e.score}`,
    e.trail ? `Kurs ${usd(e.entry)} · Stop ${usd(e.stop)} · kein festes Ziel` : `Kurs ${usd(e.entry)} · Stop ${usd(e.stop)} · Ziel ${usd(e.target)}`,
    e.trail ? `Stop mit dem Kurs nachziehen (Abstand ${de(e.trail, 1)}× ATR = ${usd(e.trail * e.atr)}) · ${TFL[e.tf]}-Kerzen · ${p.time} Uhr` : `Chance-Risiko 1 : ${de(e.crv, 1)} · ${TFL[e.tf]}-Kerzen · ${p.time} Uhr`,
    r.trend ? `Trend: ${esc(r.trend)}` : null, '', esc(r.text), '', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`].filter(x => x !== null).join('\n');
}
function reportText(st, env, open) {
  const p = viennaParts(st.t);
  const lines = [`☀️ <b>Morgenbericht · ${p.label}</b>`, `Marktlage: <b>${st.market.score == null ? '–' : st.market.score}/100</b> · ${esc(st.market.verdict)}`, esc(st.market.line), ''];
  for (const b of st.market.bullets.slice(0, 8)) lines.push('• ' + esc(b.text));
  const setups = st.coins.filter(r => r.code === 'long' || r.code === 'short');
  lines.push('', setups.length ? 'Setups: ' + setups.map(r => `${esc(r.name)} ${r.code === 'long' ? 'Long' : 'Short'} (${r.total})`).join(', ') : 'Keine Setups über deiner Schwelle.');
  if (open.length) lines.push('Offene Signale: ' + open.map(e => `${esc(e.sym)} ${e.dir === 1 ? 'Long' : 'Short'}`).join(', '));
  if (st.macro && st.macro.length) { lines.push(''); for (const m of st.macro) lines.push(`${esc(m.name)}: ${de(m.v, m.unit === '%' ? 2 : m.v >= 1000 ? 0 : 1)}${m.unit === '%' ? ' %' : m.unit === '$' ? ' $' : ''} (${m.mode === 'pct' ? MR.sg(m.chg, 1) + ' %' : MR.sg(m.chg, 2)})`); }
  lines.push('', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`);
  return lines.join('\n');
}

// ---------- Teilaufgaben ----------
function compactAn(an) {
  if (!an || an.error) return { error: (an && an.error) || 'Keine Daten' };
  const i = an.ind;
  return { bias: an.bias, dir: an.dir, tech: an.tech, adj: an.adj, mtfAll: an.mtfAll, htfTop: an.htfTop, htfTopLabel: an.htfTopLabel,
    ind: { price: i.price, ema50: i.ema50, sma200: i.sma200, atr: i.atr, atrRatio: i.atrRatio, adx: i.adx, pb: i.pb, pbLevel: i.pbLevel, res: i.res.slice(0, 6), sup: i.sup.slice(0, 6) } };
}
async function coinTask(env, a) {
  const B = budget(12), cache = { src: a.src, srcT: a.srcT }, out = { sym: a.sym, htf: {} };
  try {
    const k = await klines(B, cache, a.sym, a.tf, 260);
    const htf = [];
    for (const tf of HTF[a.tf]) {
      const c = a.htf[tf];
      if (c) { if (c.dir != null) htf.push({ label: TFL[tf], dir: c.dir, bias: c.bias }); continue; }
      try { const x = MR.analyze(await klines(B, cache, a.sym, tf, 220)); out.htf[tf] = x.error ? { dir: null } : { dir: x.dir, bias: x.bias }; if (!x.error) htf.push({ label: TFL[tf], dir: x.dir, bias: x.bias }); }
      catch (e) { out.htf[tf] = { dir: null }; }
    }
    const last = k[k.length - 1], back = k.find(b => b.t >= last.t - 864e5);
    out.price = last.c; out.chg24 = back ? (last.c / back.o - 1) * 100 : null;
    out.an = compactAn(MR.analyze(k, { htf, label: TFL[a.tf] }));
  } catch (e) { out.error = e.message; }
  out.src = cache.src; out.srcT = cache.srcT;
  return out;
}
async function newsTask(f, now) {
  const B = budget(2);
  const xml = await B.text(f.u, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
  return parseRss(xml.slice(0, 2e6), f.n, now).map(it => { MR.feat(it); return it; });
}
async function checkTask(e, now, src) {
  const B = budget(3), cache = { src };
  const iv = e.tf === '15m' ? '15m' : '1h';
  const ks = (await klines(B, cache, e.sym, iv, 1000, e.t)).filter(b => b.t + TFMS[iv] <= now);
  return MR.signalCheck(e, ks, now, HOLD[e.tf] * TFMS[e.tf]);
}
// Langfrist-Check: Monatsschluss gegen 10-Monats-Linie (Binance, ersatzweise Kraken-Tageskerzen)
// Langfrist je Wert: Monatsschluss gegen 10-Monats-Linie und Indikator-Ampel (Binance, ersatzweise Kraken-Tageskerzen).
// Ein Wert pro Aufruf, damit jeder Aufruf im Rechenlimit bleibt.
const toBars = d => d.map(r => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
// Kaufzone eines Spot-Werts: 2000 Tageskerzen, bei Bitcoin dazu MVRV und Puell von Coin Metrics.
// Eigene Teilaufgabe, damit sie ihr eigenes Rechenlimit hat.
async function zoneOne(sym, now, src) {
  const B = budget(5), a = MR.ltAsset(sym), btc = sym === 'BTC'; let days = null, cm = null, w200 = null;
  if (a.kind !== 'Krypto') return null;
  const load = async () => {
    if (src !== 'kraken') {
      try {
        const u = `${BIN}/klines?symbol=${a.pair}&interval=1d&limit=1000`, d = await B.json(u); days = toBars(d);
        if (d.length >= 1000) { try { days = toBars(await B.json(`${u}&endTime=${d[0][0] - 1}`)).concat(days); } catch (e) {} }
      } catch (e) {}
    }
    if (!days) {
      // Kraken liefert nur 720 Tage, dafür reichen die Wochenkerzen für die 200-Wochen-Linie
      const K = () => ({ src: 'kraken', srcT: Date.now() }), [d, w] = await Promise.all([klines(B, K(), sym, '1d', 720), klines(B, K(), sym, '1w', 200).catch(() => [])]);
      days = d; if (w.length >= 200) w200 = w.reduce((x, r) => x + r.c, 0) / w.length;
    }
  };
  const chain = async () => {
    const from = new Date(now - 400 * 864e5).toISOString().slice(0, 10);
    const j = await B.json(`https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur,IssTotUSD&frequency=1d&page_size=1000&start_time=${from}`);
    cm = MR.cmMetrics(j && j.data);
  };
  await Promise.all([load(), btc ? chain().catch(() => {}) : null]);
  const Z = MR.zoneCalc(days, { btc, mvrv: cm && cm.mvrv, puell: cm && cm.puell, w200 });
  if (Z.error) return null;
  return { zone: Z.zone, label: Z.label, c: Z.c, buyN: Z.buyN, buyMax: Z.buyMax, need: Z.need, hotN: Z.hotN, hotMax: Z.hotMax, price: Z.price, onchain: Z.onchain, mvrv: Z.mvrv, puell: Z.puell, buy: Z.buy.map(x => ({ name: x.name, on: x.on, value: x.value, thr: x.thr })), hot: Z.hot.filter(x => x.on).map(x => x.name) };
}
// Trend-Regel: Tageskerzen von Gold und den 10 größten Coins, einmal am Tag nach Tagesschluss (Grundlage für den Trading-Bot)
async function trendTask(syms, now, src, regime) {
  const B = budget(syms.length * 2 + 1), out = {};
  await Promise.all(syms.map(async sym => {
    try {
      const k = await klines(B, { src, srcT: src === 'kraken' ? Date.now() : 0 }, sym, '1d', 420), gold = sym === 'PAXG', r = MR.trendTrade(k, { now, gold, btc: regime });
      out[sym] = r.error ? { code: 'nodata' } : r; if (gold || sym === 'BTC') { out[sym].rs = rotOf(k, now, gold); out[sym].h = k.slice(-30).map(x => +x.c.toPrecision(6)); } // h: 30 Tage für das Widget
    } catch (e) { out[sym] = { code: 'nodata' }; }
  }));
  return out;
}
// Chancen-Topf: Stand vom letzten Wochenschluss (w) und von gestern Abend (d) je Coin, höchstens 5 Coins pro Aufruf
async function altTask(syms, now, src) {
  const B = budget(syms.length * 2 + 1), w = MR.rotWeek(now), d = Math.floor(now / 864e5) * 864e5, out = {};
  await Promise.all(syms.map(async sym => {
    try { const k = await klines(B, { src, srcT: src === 'kraken' ? Date.now() : 0 }, sym, '1d', 140), at = t => { const x = MR.altStat(k, t); return x && x.d === t - 864e5 ? x : null; }; out[sym] = { w: at(w), d: at(d) }; } catch (e) {}
  }));
  return out;
}
async function regimeTask(now, src) {
  const k = await klines(budget(2), { src, srcT: src === 'kraken' ? Date.now() : 0 }, 'BTC', '1d', 720);
  return MR.btcRegime(k.slice(-420));
}
// Ausblick für einen Wert: übliche Spanne bis morgen, 4-Stunden-Trend und was seit der letzten Prognose passiert ist
async function outOne(sym, now, src, since) {
  const B = budget(4), K = () => ({ src, srcT: src === 'kraken' ? Date.now() : 0 });
  const [d, h] = await Promise.all([klines(B, K(), sym, '1d', 720), klines(B, K(), sym, '1h', 720).catch(() => [])]);
  const O = MR.outlook(d, { now, price: h.length ? h[h.length - 1].c : null });
  if (O.error) return null;
  O.bars = O.bars.concat(h.slice(-30).map(r => [r.t, r.l, r.h]));
  const win = (a, b) => { const x = h.filter(r => r.t >= a - 12e4 && r.t < b - 12e4); return x.length ? { h: Math.max(...x.map(r => r.h)), l: Math.min(...x.map(r => r.l)), o: x[0].o, n: x.length } : null; };
  const day = win(now - 864e5, now + 36e5); if (day) O.chg24 = O.price / day.o - 1;
  if (since) { const y = win(since, since + 864e5); if (y && y.n >= 20) O.y = [y.l, y.h]; }
  const r = h.length ? MR.resample(h, 4, 36e5).bars : []; if (r.length >= 80) { const x = MR.analyze(r.slice(-220)); if (!x.error) O.t4 = x.dir; }
  return O;
}
const zoneState = (z, t) => ({ t, zone: z.zone, label: z.label, buyN: z.buyN, buyMax: z.buyMax, need: z.need, hotN: z.hotN, hotMax: z.hotMax, mvrv: z.mvrv, puell: z.puell, onchain: z.onchain });
async function ltOne(sym, now, src) {
  const B = budget(4), a = MR.ltAsset(sym), base = a.fut ? 'https://fapi.binance.com/fapi/v1/klines' : `${BIN}/klines`, out = {}, btc = sym === 'BTC';
  let months = null, days = null;
  if (a.fut || src !== 'kraken') {
    try {
      const [m, d] = await Promise.all([B.json(`${base}?symbol=${a.pair}&interval=1M&limit=60`), B.json(`${base}?symbol=${a.pair}&interval=1d&limit=1000`)]);
      months = MR.ltMonths(m, now); days = toBars(d);
    } catch (e) { if (a.fut) throw e; }
  }
  if (!days) { days = await klines(B, { src: 'kraken', srcT: Date.now() }, a.pair.replace(/USDT$/, ''), '1d', 720); months = MR.ltFromDaily(days, now); }
  const st = MR.ltState(months);
  out.lt = st.error ? { error: st.error } : { trend: st.trend, flip: st.flip, since: st.since, s10: st.s10, close: st.close, closeT: st.closeT, price: st.price, liveSide: st.liveSide, maxDD: st.maxDD };
  if (days.length >= 260) {
    const dd = days.slice(-1000), P = MR.ratePrep(dd, { months, crypto: a.kind === 'Krypto', pi: btc, sym }), n = dd.length, L = MR.rateAt(P, n - 1, {}, true);
    out.amp = { live: { total: L.total, verdict: L.verdict, buy: L.buy, neutral: L.neutral, sell: L.sell }, state: MR.rateState(P, n - 2), price: dd[n - 1].c, chg24: dd[n - 2] ? dd[n - 1].c / dd[n - 2].c - 1 : null };
  }
  return out;
}
async function ltTask(env, syms, now, src) {
  const out = {};
  for (const sym of syms) { try { out[sym] = await ltOne(sym, now, src); } catch (e) { out[sym] = { error: e.status === 451 || e.status === 403 ? 'Börse von hier nicht erreichbar' : e.message }; } }
  return out;
}
function ltInfoOf(all) {
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { st: v && v.lt && !v.lt.error ? v.lt : { error: (v && (v.error || (v.lt && v.lt.error))) || 'keine Daten' }, price: v && ((v.amp && v.amp.price) || (v.lt && v.lt.price)), amp: v && v.amp ? { live: v.amp.live, state: v.amp.state } : undefined, zone: v && v.zone ? v.zone : undefined }]));
}
// ---------- Daily Update: jeden Morgen, was heute zu tun ist ----------
// Ausgeblendete Teile (Einstellung „Was brauchst du?“) kommen auch in den Nachrichten nicht vor. Auf einen Befehl antwortet der Bot weiter
const da = (st, k) => !(st.aus || []).includes(k);
const DOT = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' };
// Dieselbe Liste wie auf der Startseite der App. o: { all, st, cache, now, eur, checks, coins }
function dayList(o) {
  const { all, st, cache, now, eur } = o, sp = st.spot, info = ltInfoOf(all), m = x => eur ? de(x / eur, 0) + ' €' : de(x, 0) + ' $', T = MR.spotToday(sp, info, { now }), V = MR.pfView(sp, info, now), zone = all.BTC && all.BTC.zone, today = viennaParts(now).day; let I = null; try { I = rotInfo(cache, st, all); } catch (e) {}
  const M = I && I.M, P = MR.planView(st.plan, { S: V.total, R: M ? M.V.total : st.rot.amt, T: st.plan.T, K: sp.crash, C: st.plan.C }, { now, rot: st.rot.lv, worstS: V.worst });
  const ev = MR.events().filter(e => ['hoch', 'mittel'].includes(e.impact) && viennaParts(e.t).day === today && e.t > now - 3600e3).map(e => ({ t: `${viennaParts(e.t).time} Uhr: ${e.name}`, s: e.impact === 'hoch' ? 'Ab 2 Stunden davor und bis 1 Stunde danach keine neuen Trades.' : 'Kann die Kurse kurz bewegen. Rund um die Uhrzeit nicht neu einsteigen, Stops prüfen.' }));
  const L = MR.todayList({ spot: T, mo: MR.wochenziel(sp, now).h === 0, zone, checks: o.checks, rot: da(st, 'rotation') ? M : null, sell: V.items.filter(x => x.advice.c === 'red' && x.advice.sell), plan: da(st, 'plan') ? P : null, ev, m, tasks: da(st, 'todo') ? MR.todoHeute(st.todo, now).L : [] });
  const pos = (o.coins || []).filter(c => c.code === 'exit' && !(o.checks || []).some(x => x.sym === MR.TSYM(c.sym))).slice(0, 3).map(c => ({ k: 'pos', c: 'yellow', t: `Deine Position ${c.name}: ${c.label}`, s: '' })); if (pos.length) L.splice(L.filter(x => !x.info).length, 0, ...pos);
  return { L, T, V, P, I, m, info, zone, H: MR.todayHead(L) };
}
// Tagesstand für Verlauf und Wochenrückblick: [Tag, Summe, langfristig, Rotation, Trading, Crash-Kasse, Bargeld, Bot, Bitcoin, Gold, S&P 500]
function histAdd(old, day, D, bot, cache) {
  const p = botPx(cache), n = v => v > 0 ? +(+v).toPrecision(7) : 0, I = D.P.rows.map(x => n(x.ist)), b = D.info.BTC && D.info.BTC.price; return [...(Array.isArray(old) ? old : []).filter(x => x[0] !== day), [day, n(D.P.sum), ...I, bot ? n(MR.botView(bot, p).total) : 0, n(b || p.BTC), n(p.PAXG), n(p.SP500)]].slice(-500);
}
// Wochenrückblick: sonntags nach dem Abend-Update, mit /woche jederzeit
// zone = Bitcoin-Kaufzone von jetzt: Ist sie offen oder wurde gekauft, steht dabei, ob das Wochenziel erreicht ist
function weekText(o) {
  const { st, hist, now, env, eur } = o, conv = x => eur ? x / eur : x, mon = x => { const v = conv(x); return de(v, Math.abs(v) < 100 ? 2 : 0) + (eur ? ' €' : ' $'); }, q = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + mon(Math.abs(x)), pc = x => MR.sg(x * 100, 1) + ' %', mid = midnight(now), wd = (new Date(mid + 12 * 36e5).getUTCDay() + 6) % 7, from = mid - wd * 864e5, dm = t => dayName(t, { day: 'numeric', month: 'long' });
  const W = MR.jrStats(st.jr, { from: midnight(from + 12 * 36e5) }), A = MR.jrStats(st.jr), L = [`📒 <b>Dein Wochenrückblick · ${esc(dm(from + 12 * 36e5))} bis ${esc(dm(now))}</b>`, '', '<b>Deine Trades</b>'], one = x => `${esc(MR.tName(x.s))} ${x.d === 1 ? 'Long' : 'Short'} ${x.g != null ? q(x.g) : pc(x.p)}${x.r != null ? ` (${MR.sg(x.r, 1)} R)` : ''}`;
  if (W.n) L.push(`${W.n} beendet, ${W.win} im Plus${W.g != null ? `, zusammen <b>${q(W.g)}</b> nach Gebühren` : ''}.`, ...W.L.slice(0, 6).map(x => `${x.p > 0 ? '🟢' : '🔴'} ${one(x)}`)); else L.push('Diese Woche keinen Trade beendet.');
  if (A.n > W.n) L.push(`Seit Beginn: ${A.n} Trades, ${Math.round(A.win / A.n * 100)} % im Plus${A.g != null ? `, ${q(A.g)}` : ''}.`); for (const t of MR.jrTips(A, mon).filter(t => t.c !== 'grey').slice(0, 3)) L.push(`💡 ${esc(t.t)}`);
  if (!A.n) L.push('Beendest du einen Trade, tippe in der App auf „Geschlossen“. Dann steht hier, womit du Geld verdienst.');
  const H = Array.isArray(hist) ? hist : [], last = H[H.length - 1], ref = H.filter(x => Date.parse(x[0] + 'T12:00Z') <= now - 6.5 * 864e5).pop() || H[0], ch = i => last && ref && ref !== last && last[i] > 0 && ref[i] > 0 ? last[i] / ref[i] - 1 : null;
  if (last) {
    L.push('', '<b>Dein Geld</b>'); if (last[1] > 0) L.push(`Insgesamt ${mon(last[1])}${ch(1) != null ? `, ${q(last[1] - ref[1])} seit ${esc(dayName(Date.parse(ref[0] + 'T12:00Z'), { weekday: 'long' }))} (Ein- und Auszahlungen zählen mit)` : ''}.`); else L.push('Noch nichts eingetragen. In der App bei „Geld“ siehst du dann auch den Verlauf.');
    const V = [['Bitcoin', 8], ['Gold', 9], ['S&amp;P 500', 10]].filter(([, i]) => ch(i) != null).map(([n, i]) => `${n} ${pc(ch(i))}`); if (V.length) L.push(`Markt diese Woche: ${V.join(', ')}.`); if (last[7] > 0) L.push(`🤖 Bot (Spielgeld): ${mon(last[7])}${ch(7) != null ? `, diese Woche ${pc(ch(7))}` : ''}.`);
  }
  if (st.spot.method === 'zone') { const Z = MR.wochenziel(st.spot, now), an = o.zone && ['buy', 'strong'].includes(o.zone.zone); if (Z.k != null) L.push('', `🎯 <b>Wochenziel erreicht:</b> Du hast am ${dayName(st.spot.doneT, { weekday: 'long' })} nachgekauft.`); else if (an) L.push('', '🎯 <b>Wochenziel noch offen:</b> Nachkaufen geht bis Sonntag, am Montag beginnt die neue Woche.'); }
  const TV = MR.todoView(st.todo, now), HV = MR.hhView(st, now), mo = MR.tagD(MR.tagN(HV.D) - wd), aus = st.hv.filter(x => x.k === -1 && x.d >= mo && x.d <= HV.D).reduce((a, x) => a + x.a, 0); if ((da(st, 'todo') && (TV.woche || TV.n)) || (da(st, 'haus') && aus)) L.push('', '<b>Alltag</b>', ...(da(st, 'todo') && (TV.woche || TV.n) ? [`☑️ ${TV.woche} ${TV.woche === 1 ? 'Aufgabe' : 'Aufgaben'} erledigt${TV.serie > 2 ? ` (${TV.serie} Tage in Folge 👏)` : ''}, ${TV.n} offen.`] : []), ...(aus && da(st, 'haus') ? [`🏠 ${MR.euro(aus)} ausgegeben${HV.lim ? `, im Monat ${MR.euro(HV.vo)} von ${MR.euro(HV.limM)}` : ''}.`] : []));
  const ev = MR.agenda(mid + 864e5, mid + 8 * 864e5).slice(0, 5); L.push('', '<b>Nächste Woche</b>', ...(ev.length ? ev.map(e => `• ${esc(dayName(e.t, { weekday: 'short', day: 'numeric', month: 'numeric' }))}${e.day ? '' : ` ${viennaParts(e.t).time} Uhr`} ${e.impact === 'hoch' ? `<b>${esc(e.name)}</b>` : esc(e.name)}`) : ['• Keine wichtigen Termine.']));
  L.push('', `<a href="${esc(env.APP_URL)}#journal">Tagebuch öffnen</a> · Keine Anlageberatung.`); return L.join('\n');
}
// ---------- Märkte auf einen Blick, oben im Daily Update ----------
// Dieselbe Übersicht wie auf der Seite „Märkte“ der App. alt = Stand vom letzten Tag { K, G, A }: Was sich seither geändert hat, bekommt ein „neu“
const pz = x => x == null || !isFinite(x) ? '' : ` (${MR.sg(x, 1)} %)`, goldLinie = cache => { const g = cache.trend && cache.trend.res && cache.trend.res.PAXG; return g && g.rs ? g.rs.now : null; };
function maerkte({ all, cache, coins, now, alt }) {
  const coin = s => (coins || []).find(c => c.sym === s && c.price > 0), T = (cache.trend && cache.trend.res) || {}, b = coin('BTC'), A = all.BTC && all.BTC.amp, g = coin('PAXG') || coin('XAUT'), gp = g ? g.price : T.PAXG && T.PAXG.price;
  const M = MR.maerkte({ zone: all.BTC && all.BTC.zone, gold: gp, linie: goldLinie(cache), stk: cache.stk }, now), neu = (k, w) => alt && alt[k] && alt[k] !== w ? ' 🆕' : '', L = [], add = (x, n, k, ...t) => L.push(`${DOT[x.c]} <b>${n}: ${x.w}</b>${neu(k, x.w)}`, ...t.filter(Boolean).map(y => `    ${y}`));
  const bp = b ? b.price : A ? A.price : null; add(M.K, 'Krypto', 'K', bp ? `Bitcoin ${usd(bp)}${pz(b ? b.chg24 : A.chg24 != null ? A.chg24 * 100 : null)}` : '', M.K.s, ['ETH', 'SOL', 'XRP'].map(coin).filter(c => c && c.chg24 != null).map(c => `${esc(c.name)} ${MR.sg(c.chg24, 1)} %`).join(' · '));
  add(M.G, 'Gold', 'G', gp > 0 ? `${usd(gp)} je Unze${pz(g && g.chg24)}` : 'Ich versuche es weiter.', M.G.s, g && g.label ? `Kurzfristig: ${esc(g.label)}` : '');
  if (M.A.n) L.push(M.A.top.length ? `📈 Stärkste Aktien (3 Monate): ${M.A.top.map(x => `${x.n} ${MR.sg(x.r * 100, 0)} %${alt && alt.A && !alt.A.includes(x.k) ? ' 🆕' : ''}`).join(', ')}` : `📈 Aktien: Keine der ${M.A.n} großen ist gerade im Aufwärtstrend.`);
  L.M = { K: M.K.w, G: M.G.w, A: M.A.top.map(x => x.k) }; return L;
}
// Einzelaktien als Token bei Kraken, einmal am Tag nach Tagesschluss
async function aktienTask(syms, now) {
  const B = budget(syms.length + 1), out = {};
  await Promise.all(syms.map(async s => {
    try {
      const j = await B.json(`https://api.kraken.com/0/public/OHLC?pair=${s}xUSD&interval=1440&asset_class=tokenized_asset`), r = Object.entries(j.result || {}).find(([k, v]) => k !== 'last' && Array.isArray(v)), x = r && MR.aktieStat(r[1].map(q => ({ t: q[0] * 1000, c: +q[4] })), now); if (x) out[s] = x;
    } catch (e) {}
  }));
  return out;
}
// Einzelheiten zum Aufklappen: In Telegram sind nur die ersten Zeilen zu sehen, antippen zeigt den Rest
const klapp = Z => `<blockquote expandable>${Z.join('\n')}</blockquote>`;
const listText = (L, T) => { let n = 0; return L.map(x => { const q = x.k === 'spot' ? T.rows.filter(r => r.now > 0.5 && r.nowQty).map(r => `${de(r.nowQty, r.nowQty >= 1 ? 3 : 5)} ${r.sym}`) : []; return x.info ? `⚠️ <b>${esc(x.t)}</b>\n    ${esc(x.s)}` : `${++n}. ${DOT[x.c] || '⚪'} <b>${esc(x.t)}</b>${x.s ? `\n    ${esc(x.s)}` : ''}${(x.li || []).map(y => `\n    • ${esc(y)}`).join('')}${q.length ? `\n    Menge ungefähr: ${esc(q.join(', '))}` : ''}`; }); };
function dailyText(o) {
  const { state, all, sp, cache, flips, env, now, coins, eur, month } = o; 
  const vp = viennaParts(now), day = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(now));
  const Mk = maerkte({ ...o, alt: o.mk0 }), D = o.D || dayList(o), { T } = D, zp = T.method === 'zone', bz = D.zone, L = [`☀️ <b>Daily Update · ${esc(day)}</b>`, '', `<b>${D.H.n ? '👉' : '✅'} ${esc(D.H.t)}</b>`, ...listText(D.L, T), '', '<b>🌍 Deine Märkte</b>', ...Mk];
  if (o.merk) o.merk(Mk.M);

  const B = [], sigs = z => z.buy.map(x => `${x.on ? '✅' : '▫️'} ${esc(x.name)} ${esc(x.value)}`).join(' · ');
  if (bz) B.push(`₿ <b>Nachkaufen:</b> ${bz.zone === 'hot' ? `nein, Bitcoin ist überhitzt (${bz.hotN} von ${bz.hotMax} Hoch-Signalen: ${esc(bz.hot.join(', '))})` : bz.zone === 'normal' ? `heute kein Bitcoin kaufen, ${bz.buyN} von ${bz.buyMax} Boden-Signalen, gekauft wird ab ${bz.need}` : `${bz.zone === 'strong' ? 'sehr günstig' : 'Kaufzone'}, ${bz.buyN} von ${bz.buyMax} Boden-Signalen${T.done && zp ? `. Wochenziel erreicht, weiter geht es am ${MR.wochenziel(sp, now).neu}` : ''}`}.\n    ${sigs(bz)}`);
  else B.push('₿ <b>Nachkaufen:</b> Heute fehlen die Tageskurse, bitte in der App nachsehen.');
  const alts = MR.LT.filter(a => a.sym !== 'BTC' && all[a.sym] && all[a.sym].zone && all[a.sym].zone.zone !== 'normal').map(a => { const z = all[a.sym].zone; return `${esc(a.name)} ${z.zone === 'hot' ? `überhitzt (${z.hotN}/${z.hotMax})` : `Kaufzone (${z.buyN}/${z.buyMax})`}`; }); if (alts.length) B.push(`🔎 ${alts.join(' · ')}`);
  const keep = (o.checks || []).filter(x => x.act === 'keep'); if (keep.length) B.push(`🟢 <b>Trades laufen lassen:</b> ${keep.map(x => `${esc(x.name)} ${x.side}${x.r != null ? ` ${MR.sg(x.r, 1)} R` : ''}`).join(', ')}`);
  if (o.rot && da(o.st, 'rotation') && (o.monday || !o.rot.M.act)) B.push(rotText(o.rot, { monday: o.monday, eur, env, kurz: true }).join('\n    ').replace(/\n {8}•/g, '\n    •'));
  if (o.bot && da(o.st, 'bot')) B.push(botText(o.bot, o.botCfg, cache, { eur, since: cache.botSeen || 0, monday: o.monday, now, env }).join('\n    '));
  const HV = MR.hhView(o.st, now), TH = MR.todoHeute(o.st.todo, now); if (TH.mehr && da(o.st, 'todo')) B.push(`☑️ Dazu ${TH.mehr} weitere Aufgaben, alle mit /aufgaben.`);
  if (da(o.st, 'haus')) { if (HV.day === 1 && HV.monate[0] && HV.monate[0].id === MR.plusM(HV.D, -1).slice(0, 7)) { const q = HV.monate[0]; B.push(`🏠 <b>Dein ${MR.monName(q.id).split(' ')[0]}:</b> ${MR.euro(q.i)} rein, ${MR.euro(q.o)} raus, ${q.r >= 0 ? `${MR.euro(q.r)} übrig` : `${MR.euro(-q.r)} zu viel ausgegeben`}.${q.k[0] ? ` Am meisten für ${q.k[0][0]} (${MR.euro(q.k[0][1])}).` : ''}`); } if (HV.lim) B.push(`🏠 <b>Haushalt:</b> ${hausZeile(HV).replace(/^\S+ /, '')}`); }
  const setups = (coins || []).filter(c => c.code === 'long' || c.code === 'short').sort((x, y) => (y.total || 0) - (x.total || 0));
  if (setups.length && o.st.notify.signals !== false) B.push(`👀 Kurzfristige Signale, nur zum Beobachten: ${setups.slice(0, 5).map(c => `${esc(c.name)} ${c.code === 'short' ? 'Short' : /Kauf/.test(c.label) ? 'Kauf' : 'Long'} (${c.total})`).join(', ')}`);
  const other = MR.agenda(midnight(now), midnight(now) + 864e5).filter(e => e.impact === 'info');
  if (!D.L.some(x => x.k === 'ev')) B.push('📅 Heute keine wichtigen US-Termine.'); if (other.length) B.push('📅 ' + other.map(e => `${e.day ? '' : viennaParts(e.t).time + ' Uhr '}${esc(e.name)}`).join(' · '));
  const alt = alteDaten(cache, now); if (alt.length) B.push(`🔧 Nicht ganz frisch: ${alt.map(([n, h]) => `${esc(n)} (${h >= 48 ? `${Math.round(h / 24)} Tage` : `${h} Std.`} alt)`).join(', ')}. Ich versuche es weiter.`);
  L.push('', klapp(['<b>👀 Alles im Blick</b>', ...B]));

  if (flips && flips.length) { L.push('', '<b>🔀 Trend hat gedreht</b>'); for (const f of flips) { const A = all[f.sym].amp; L.push(`${A.state.state === 1 ? '🟢' : '🔴'} ${esc(MR.ltAsset(f.sym).name)}: jetzt ${A.state.state === 1 ? 'aufwärts' : 'abwärts'} (${A.live.buy} Indikatoren nach oben, ${A.live.sell} nach unten)`); } }
  if (month) {
    const lt = Object.entries(all).filter(([, v]) => v && v.lt && !v.lt.error);
    if (lt.length) { L.push('', '<b>📅 Monatscheck (Trendregel: Monatsschluss gegen 10-Monats-Linie)</b>'); for (const [k, v] of lt) L.push(`${v.lt.trend === 1 ? '🟢' : '🔴'} ${esc(MR.ltAsset(k).name)}: ${v.lt.trend === 1 ? 'Aufwärtstrend' : 'Abwärtstrend'}${v.lt.flip ? ' (NEU)' : ''}`); }
  }

  // Markt
  const fg = cache.fg, m = state.market || {};
  const K = ['<b>📊 Kurse und Stimmung</b>', `Marktlage ${m.score == null ? '–' : m.score}/100, ${esc(m.verdict || '')}${fg ? ` · Fear &amp; Greed ${fg.value} (${esc(MR.FG_DE[fg.cls] || fg.cls)})` : ''}`];
  for (const a of MR.LT) { const v = all[a.sym]; if (!v || !v.amp) continue; const A = v.amp, z = v.zone, w = (coins || []).find(c => c.sym === a.sym && c.chg24 != null), ch = w ? w.chg24 : A.chg24 != null ? A.chg24 * 100 : null; K.push(`${DOT[A.live.verdict.c] || '⚪'} ${esc(a.name)} ${usd(A.price)}${ch != null ? ` (${MR.sg(ch, 1)} %)` : ''} · Trend ${esc(A.live.verdict.w)}${z && a.sym !== 'BTC' ? ` · Kaufzone ${z.buyN}/${z.buyMax}` : ''}`); }
  L.push('', klapp(K), '', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`);
  return L.join('\n');
}
// Offene Trades: aus „Meine offenen Trades“, dazu Positionen aus der Watchlist, bei denen nur Long oder Short eingetragen ist
function openTrades(st) {
  return [...st.trades, ...Object.entries(st.pos).filter(([s, v]) => v !== 'none' && !st.trades.some(t => t.sym === MR.TSYM(s))).map(([s, v]) => ({ id: 'pos-' + s, sym: MR.TSYM(s), dir: v === 'short' ? -1 : 1, e: null, stop: null, s0: null, target: null, qty: null, t: 0, src: 'own' }))].slice(0, 20);
}
const midnight = t => { const p = viennaParts(t); const [h, m] = p.time.split(':').map(Number); return Math.floor(t / 6e4) * 6e4 - (h * 60 + m) * 6e4; };
const dayName = (t, o) => new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', ...o }).format(new Date(t));
function tradeChecks(o) {
  const { trades, O, A, cache, items, now, st, eur } = o, end = now + 26 * 3600e3, today = viennaParts(now).day;
  const ev = MR.agenda(now, end).filter(e => e.impact === 'hoch').map(e => ({ ...e, when: `${viennaParts(e.t).day === today ? 'Heute' : 'Morgen'} ${viennaParts(e.t).time} Uhr` }));
  const res = cache.trend && now - cache.trend.t < 30 * 3600e3 ? cache.trend.res : {};
  return trades.map(t => MR.tradeCheck(t, O[t.sym], { amp: A[t.sym] && { total: A[t.sym].live.total, verdict: A[t.sym].live.verdict }, t4: O[t.sym] ? O[t.sym].t4 : null, rule: res[t.sym], news: MR.newsFor(items, MR.meta(t.sym), now), ev, now, acc: st.acct.acc, m: x => eur ? de(x / eur, 0) + ' €' : de(x, 0) + ' $' }));
}
const tradeHead = x => `${DOT[x.c]} <b>${esc(x.name)} ${x.side}</b>${x.pl != null ? ` ${MR.sg(x.pl * 100, 1)} %` : ''}${x.r != null ? ` (${MR.sg(x.r, 1)} R)` : ''}`;
function eveText(o) {
  const { state, st, O, A, cache, fc, y, items, now, env, trades, log } = o, sp = st.spot, L = [`🌙 <b>Abend-Update · ${esc(dayName(now, { weekday: 'long', day: 'numeric', month: 'long' }))}</b>`];
  const mid = midnight(now), tom = mid + 864e5 + 12 * 3600e3, at = viennaParts(now).time.replace(/^(\d+):0\d$/, '$1'), hm = t => viennaParts(t).time, wdT = dayName(tom, { weekday: 'long' });

  // Oben steht nur, was heute Abend zu tun ist und was morgen wichtig wird. Alles andere ist zum Aufklappen
  const P1 = [], P2 = [], P3 = [], P4 = [], tun = [];
  // 1. Offene Trades
  const C = tradeChecks(o);
  if (C.length) L.push('', '<b>👉 Deine offenen Trades</b>');
  MR.tradeSort(C).slice(0, 8).forEach((x, i) => {
    const ch = [x.pStop != null ? `Stop ${MR.chanceTxt(x.pStop)}` : null, x.pTarget != null ? `Ziel ${MR.chanceTxt(x.pTarget)}` : null, x.pNew != null ? `neuer Stop ${MR.chanceTxt(x.pNew)}` : null].filter(Boolean);
    L.push(`${i + 1}. ${tradeHead(x)}: <b>${esc(x.label)}</b>`, `    ${esc(x.text)}`);
    const w = x.why.filter(q => q.c !== 'green').concat(x.why.filter(q => q.c === 'green')).slice(0, 3); if (ch.length || w.length) P1.push(`<b>${esc(x.name)} ${x.side}</b>`); if (ch.length) P1.push(`Chance bis morgen Abend: ${esc(ch.join(' · '))}`);
    if (w.length) P1.push(w.map(q => `${q.c === 'green' ? '▲' : q.c === 'red' ? '▼' : '●'} ${esc(q.text)}`).join('\n'));
  });

  if (C.some(x => x.newStop)) L.push('Den Stop änderst du bei deiner Börse. Danach in der App auf „übernehmen“ tippen, damit das nächste Update stimmt.');

  // 2. Prognose bis morgen Abend
  const core = ['BTC', 'ETH', 'SOL', 'XRP', 'PAXG'], K = MR.kurz;
  P2.push(`<b>🔮 Prognose bis morgen ${at} Uhr</b>`, 'In diesem Bereich bleibt der Kurs mit rund 80 % Wahrscheinlichkeit:');
  for (const s of [...core, ...trades.map(t => t.sym)].filter((x, i, a) => a.indexOf(x) === i)) { const q = O[s]; if (q) P2.push(`• <b>${esc(MR.tName(s))}</b> ${K(q.price)} $${q.chg24 != null ? ` (heute ${MR.sg(q.chg24 * 100, 1)} %)` : ''}: ${K(q.lo, q.price)} bis ${K(q.hi, q.price)} $`); }
  const b = O.BTC, a = A.BTC;
  if (b) {
    const up = a && MR.UP_NEXT[a.live.verdict.code];
    if (up) P2.push(`Richtung: ${up[0] >= 47 && up[0] <= 53 ? 'offen' : up[0] > 53 ? 'leicht aufwärts' : 'leicht abwärts'}. Kurzfristig, also fürs Trading, zeigt der Trend bei Bitcoin ${esc(a.live.verdict.w)}. An solchen Tagen stand Bitcoin am nächsten Tag in ${up[0]} von 100 Fällen höher, das ist fast ein Münzwurf.`);
    P2.push(`Üblicher Verlauf: ${esc(MR.dayPlan(tom).text)}`);
    P2.push(`Unter ${K(b.lo, b.price)} $ wäre der Tag ungewöhnlich schwach, über ${K(b.hi, b.price)} $ ungewöhnlich stark. Dann nicht hinterherlaufen und Stops stehen lassen.`);
    P2.push(`In 7 Tagen (80 %): Bitcoin zwischen ${K(b.lo7, b.price)} und ${K(b.hi7, b.price)} $.`);
  }

  // 3. Termine
  const evL = (e, d) => `${d ? esc(dayName(e.t, { weekday: 'short', day: 'numeric', month: 'numeric' })) + ' ' : ''}${e.day ? '' : hm(e.t) + ' Uhr '}${e.impact === 'hoch' ? '<b>' + esc(e.name) + '</b>' : esc(e.name)}`;
  const T1 = MR.agenda(now, mid + 2 * 864e5), T2 = MR.agenda(mid + 2 * 864e5, mid + 9 * 864e5), big = T1.concat(T2).some(e => e.impact === 'hoch') ? null : MR.events().find(e => e.impact === 'hoch' && e.t >= mid + 9 * 864e5);
  L.push('', `<b>📅 Was ansteht</b>`);
  if (T1.length) for (const e of T1) L.push(`• ${viennaParts(e.t).day === viennaParts(now).day ? 'Heute noch' : 'Morgen'}: ${evL(e)}${e.impact === 'hoch' ? '. Ab 2 Stunden davor keine neuen Trades' : ''}`); else L.push(`• Morgen (${esc(wdT)}): keine wichtigen Termine`);
  { const v = MR.todoView(st.todo, now), mo = v.bald.filter(x => x.d === MR.tagD(MR.tagN(MR.WIEN(now)) + 1)), n = A => A.slice(0, 5).map(x => esc(x.n)).join(', ') + (A.length > 5 ? ` und ${A.length - 5} weitere` : ''), off = [...v.spaet, ...v.heute]; if (off.length) L.push(`• ☑️ Noch offen: ${n(off)}`); if (mo.length) L.push(`• ☑️ Aufgaben morgen: ${n(mo)}`); }
  if (T2.length) L.push('• Danach: ' + T2.slice(0, 4).map(e => evL(e, true)).join(' · '));
  if (big) L.push(`• Nächster großer Termin: ${evL(big, true)}`);

  // 4. Was die Regeln morgen prüfen
  P3.push('<b>📋 Deine Regeln morgen</b>');
  const z = cache.zone, W = MR.wochenziel(sp, now), wo = sp.method !== 'zone' ? '' : W.h === 6 ? ' Morgen ist Montag, dein Kauftag.' : W.k != null ? ` Dein Wochenziel ist erreicht, weiter geht es am ${W.neu}.` : ' Dein Wochenkauf ist noch offen.';
  if (z) P3.push(z.zone === 'buy' || z.zone === 'strong' ? `• Spot: Bitcoin ist in der Kaufzone (${z.buyN} von ${z.buyMax} Boden-Signalen).${wo}` : z.zone === 'hot' ? `• Spot: Bitcoin ist überhitzt (${z.hotN} von ${z.hotMax} Hoch-Signalen). Nicht nachkaufen, Teilgewinn prüfen.` : `• Spot: keine Kaufzone (${z.buyN} von ${z.buyMax} Boden-Signalen, nötig sind ${z.need}).`);
  if (o.bot && da(st, 'bot')) {
    const open = Object.entries(o.bot.pos); if (open.length) P3.push(`• Bot (Spielgeld) hat offen: ${open.map(([s, q]) => `${esc(MR.botName(s))}${q.st ? ` (Stop ${MR.pxT(q.st)} zum Tagesschluss um ${MR.closeAt(now)})` : ''}`).join(', ')}.`);
    for (const x of MR.botWait(o.bot, cache.trend && cache.trend.res, cache.rot).filter(x => x.c !== 'grey' && !(x.k !== 'C' && x.c === 'green'))) P3.push(`• Bot, ${x.name}: ${esc(x.text)}`);
  }

  // 5. Flash Crash: Kaufkurse und was aus den letzten Crash-Käufen wurde
  if (o.crash && o.crash.R && st.notify.crash !== false && da(st, 'crash')) {
    const { R, neu, log: cl } = o.crash, { mon, px } = crashMoney(st, o.eur), P = MR.crashPlan(sp, R), X = P.rows.filter(r => r.L), seen = {};
    let muss = false; const X0 = ['<b>⚡ Falls es crasht</b>'];
    for (const h of (cl || []).filter(h => now - h.t < 5 * 864e5 && O[h.s])) {
      if (seen[h.s + h.n]) continue; seen[h.s + h.n] = 1; const w = MR.crashFollow(h, O[h.s].price, zoneOn(cache), now); if (w.code === 'sell') muss = true;
      X0.push(`• Crash-Kauf vom ${esc(dayName(h.t, { weekday: 'long' }))}, ${esc(MR.tName(h.s))} Teil ${h.n} bei ${MR.pxT(h.lv)}: jetzt ${MR.sg(w.chg * 100, 1)} %. ${w.code === 'sell' ? `<b>${w.text}</b>` : w.text}`);
    }
    if (neu.length) X0.push('Kaufkurse für deine Limit-Kauforders (Spot, ohne Hebel)' + (neu.length < X.length ? ` (neu bei ${neu.map(s => esc(MR.ltAsset(s).name)).join(', ')})` : '') + ':', ...crashList(P, px, mon));
    else X0.push(`Kaufkurse unverändert, nichts zu tun: ${X.map(r => `${esc(r.name)} ab ${MR.pxT(r.L.lv[0])}`).join(', ')}.`);
    if (!P.cash && neu.length) X0.push('Trag in der App bei „Falls es crasht“ deine Crash-Kasse ein, dann stehen hier auch die Beträge.');
      // Was Arbeit macht, bleibt sichtbar: ein fälliger Verkauf oder neue Kaufkurse, wenn eine Crash-Kasse da ist
    if (muss || (neu.length && P.cash)) tun.push(X0); else P3.push(...X0);
  }

  // 6. Markt und Nachrichten
  const m = state.market || {}, fg = cache.fg, sx = (cache.macro && cache.macro.items || []).filter(x => ['SP500', 'NASDAQCOM'].includes(x.id)), nw = MR.newsTop(items, now, trades.map(t => t.sym), 3);
  P4.push('<b>📊 Markt und Nachrichten</b>', `Marktlage ${m.score == null ? '–' : m.score}/100, ${esc(m.verdict || '')}${fg ? ` · Fear &amp; Greed ${fg.value} (${esc(MR.FG_DE[fg.cls] || fg.cls)}${fg.y != null ? `, gestern ${fg.y}` : ''})` : ''}`);
  if (sx.length) P4.push('US-Börsen zuletzt: ' + sx.map(x => `${esc(x.name.replace(/ \(.*/, ''))} ${MR.sg(x.chg, 1)} %`).join(', '));
  const U = MR.umfeld(cache.macro && cache.macro.items, now); if (U.R.length > 1) P4.push(`🌍 Umfeld ${U.t}: ${U.R.filter(x => x.id !== 'DFF').map(x => `${x.k} ${x.w}${x.p ? ' ' + x.p : ''}`).join(', ')}`);
  if (nw.n) P4.push(`${nw.n} Meldungen in 24 Stunden: ${nw.pos} positiv, ${nw.neg} negativ`); else P4.push('Keine passenden Meldungen in den letzten 24 Stunden.');
  for (const it of nw.top) P4.push(`• <a href="${esc(it.link)}">${esc(it.title)}</a> (${esc(it.src)})`);

  // 7. Kontrolle: Hat die letzte Prognose gestimmt?
  if (y) { const r = Object.entries(y.r || {}); if (r.length) P2.push(`🎯 Prognose von gestern: ${r.filter(x => x[1]).length} von ${r.length} im Bereich (${r.map(([s, v]) => `${esc(MR.tName(s))} ${v ? '✓' : '✗'}`).join(', ')})${fc.n >= 15 ? `. Seit dem Start ${Math.round(fc.k / fc.n * 100)} % von ${fc.n}` : ''}`); }
  const td = log.filter(e => e.tOut > mid && e.r != null && e.status !== 'offen'); if (td.length && st.notify.signals !== false) P4.push(`👀 Signale zum Beobachten, heute beendet: ${td.length}, zusammen ${MR.sg(td.reduce((x, e) => x + e.r, 0), 1)} R`);
  // Die Märkte in einer Zeile
  const kz = s => { const q = O[s]; return q ? `${esc(MR.tName(s))} ${K(q.price)} $${q.chg24 != null ? ` (${MR.sg(q.chg24 * 100, 1)} %)` : ''}` : null; }, spx = sx.find(x => x.id === 'SP500'), M0 = [kz('BTC'), kz('PAXG'), spx && spx.chg != null ? `S&amp;P 500 ${MR.sg(spx.chg, 1)} %` : null].filter(Boolean);
  if (M0.length) L.splice(1, 0, M0.join(' · ')); for (const t of tun) L.push('', ...t);
  for (const x of [P1.length ? ['<b>🔎 Zu deinen Trades</b>', ...P1] : P1, P2, P3, P4]) if (x.length) L.push('', klapp(x));
  L.push('', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Prognosen sind Wahrscheinlichkeiten, keine Garantie. Keine Anlageberatung.`);
  return L.join('\n');
}
export class Task extends WorkerEntrypoint {
  coin(a) { return coinTask(this.env, a); }
  news(f, now) { return newsTask(f, now); }
  macro(now, old) { return loadMacro(budget(30), now, old); }
  cpi(now, alt) { return cpiTask(budget(6), now, alt); }
  check(e, now, src) { return checkTask(e, now, src); }
  lt(syms, now, src) { return ltTask(this.env, syms, now, src); }
  zone(sym, now, src) { return zoneOne(sym, now, src); }
  regime(now, src) { return regimeTask(now, src); }
  trend(syms, now, src, regime) { return trendTask(syms, now, src, regime); }
  out(sym, now, src, since) { return outOne(sym, now, src, since); }
  alt(syms, now, src) { return altTask(syms, now, src); }
  aktien(syms, now) { return aktienTask(syms, now); }
  okx(host) { return okxTask(this.env, host); }
}

// ---------- Geld-Rotation ----------
// Einmal pro Woche festhalten, wo Bitcoin, Gold und Aktien zum Wochenschluss standen. Fehlt am Montag um 6 Uhr noch etwas, gilt dafür der alte Stand
function rotCheck(cache, now) {
  const w = MR.rotWeek(now), T = (cache.trend && cache.trend.res) || {}, sp = ((cache.macro && cache.macro.items) || []).find(x => x.id === 'SP500'), rs = { B: T.BTC && T.BTC.rs, G: T.PAXG && T.PAXG.rs, A: sp && sp.rs }, n = ['B', 'G', 'A'].filter(k => rs[k] && rs[k].w === w).length, old = cache.rot;
  if (old && old.w === w && n <= old.n) return;
  if (n === 3 || (n && now - w > 5 * 36e5)) cache.rot = { w, t: now, n, st: Object.fromEntries(['B', 'G', 'A'].map(k => [k, rs[k] && rs[k].w === w ? rs[k] : (old && old.st[k]) || null])), zone: old && old.w === w ? old.zone : zoneOn(cache) };
}
const rotPx = (cache, all) => { const T = (cache.trend && cache.trend.res) || {}, sp = ((cache.macro && cache.macro.items) || []).find(x => x.id === 'SP500'), b = all && all.BTC && all.BTC.amp; return { B: (b && b.price) || (T.BTC && T.BTC.price) || null, G: (T.PAXG && T.PAXG.price) || null, A: sp ? sp.v : null }; };
function rotInfo(cache, st, all) {
  if (!cache.rot) return null; const px = rotPx(cache, all), plan = MR.rotPlan(cache.rot.st, cache.rot.zone, st.rot), al = cache.alt, ap = al && al.w === cache.rot.w ? MR.altPlan(al.c, st.rot) : null;
  px.X = al ? Object.fromEntries(Object.entries({ ...al.c, ...al.d }).map(([s, x]) => [s, x.p])) : {}; return { plan, px, ap, cfg: st.rot, M: MR.rotMoves(plan, st.rot, px, ap) };
}
// Chancen-Topf in einer Zeile: zu, offen und was drin ist
function altLine(I, o) {
  const { ap, cfg, M, px } = I; if (!ap || !cfg.use.X) return null; const H = Object.entries((cfg.h && cfg.h.X) || {}).filter(([s]) => M.X[s] > 0), T = ap.themes[0], best = T && T.best;
  const kopf = ap.open ? `🌱 Chancen-Topf: offen.${H.length ? ` Drin: ${H.map(([s, q]) => `${esc(MR.altOf(s).n)} ${MR.sg(((px.X[s] || q.p) / q.e - 1) * 100, 0)} %`).join(', ')}.` : ''}${M.moves.some(m => m.why === 'neu') ? '' : ' Kein neuer Ausbruch.'}` : `🌱 Chancen-Topf (KI, Tokenisierung und Co.): zu. Er öffnet, wenn Bitcoin die Woche über rund ${MR.kurz(ap.btc.sma)} $ schließt, das ist die 100-Tage-Linie.`;
  return kopf + (o.full && best ? ` Stärkstes Thema: ${esc(T.name)}, vorne ${esc(best.n)} (${MR.sg(best.r * 100, 0)} % in 90 Tagen, Bitcoin ${MR.sg(ap.btc.r * 100, 0)} %).` : '');
}
// monday: Wochen-Check, full: Antwort auf /rotation mit Begründung
function rotText(I, o) {
  const { plan, M, cfg } = I, oben = o.kurz && M.act, mon = x => o.eur ? de(x / o.eur, 0) + ' €' : de(x, 0) + ' $', L = [], ziel = esc(MR.rotSplit(M.start ? M.tgt : M.act ? M.to : M.tgt)), head = o.monday ? 'Rotation, Wochen-Check' : 'Rotation';
  const topf = () => { const g = M.V.total - cfg.inn; return `Dein Topf: ${mon(M.V.total)}${cfg.inn > 0 && Math.abs(g) >= 0.5 ? ` (${g > 0 ? '+' : '−'}${mon(Math.abs(g))} seit ${viennaParts(cfg.h.t0).label})` : ''}.`; };
  const zug = M.moves.map(m => `    • ${esc(m.name)}${m.s && m.s !== m.name ? ` (${esc(m.s)})` : ''} <b>${m.d < 0 && m.all ? 'ganz verkaufen' : `für ${mon(Math.abs(m.d))} ${m.d > 0 ? 'kaufen' : 'verkaufen'}`}</b>${m.d < 0 && m.all ? ` (${mon(-m.d)})` : ''}${m.why ? `, ${esc(MR.ALT_WHY[m.why])}` : ''}`);
  if (!cfg.h) {
    L.push(`🔄 <b>${head}:</b> Laut Regel gerade ${ziel}.`);
    if (cfg.amt > 0 && oben) L.push('Was dafür zu tun ist, steht oben.'); else if (cfg.amt > 0) L.push(`So startest du mit ${mon(cfg.amt)}:`, ...zug, `    • Der Rest (${mon(M.tgt.C * M.V.total)}) wartet in USDC.`, 'Danach in der App bei „Geld-Rotation“ auf „Erledigt“ tippen.'); else L.push('Trag in der App bei „Geld-Rotation“ deinen Betrag ein, dann stehen hier die Beträge.');
  } else if (oben) L.push(`🔄 <b>${head}: umschichten</b>, die Schritte stehen oben. Danach: ${ziel}. ${topf()}`);
  else if (M.act) L.push(`🔄 <b>${head}: umschichten</b>${o.monday || o.full ? '' : ' (noch offen)'}`, ...zug, `Danach: ${ziel}. ${topf()} In der App „Erledigt“ tippen.`);
  else L.push(`🔄 <b>${head}: nichts umschichten.</b> ${esc(MR.rotSplit(M.V.w))}. ${topf()}`);
  if (o.full || (M.core && cfg.h)) for (const x of plan.rows) L.push(`${{ green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' }[MR.rotWhy(x).c]} ${esc(x.name)}: ${esc(MR.rotWhy(x).text)}`);
  const al = o.full || o.monday || !cfg.h || M.moves.some(m => m.k === 'X') ? altLine(I, o) : null; if (al) L.push(al);
  if (o.full) L.push('', 'Neu geprüft wird jeden Montag, die Nachricht kommt mit dem Daily Update.', `<a href="${esc(o.env.APP_URL)}#rotation">App öffnen</a> · Keine Garantie, keine Anlageberatung.`);
  return L;
}

// ---------- Trading-Bot (Spielgeld) ----------
// Speicher 'bot': Konto, offene und letzte Trades. Handelt höchstens einmal am Tag, kurz nach Tagesschluss (0 Uhr UTC), Gold und Aktien einmal pro Woche
const botPx = cache => { const p = {}, sp = ((cache.macro && cache.macro.items) || []).find(x => x.id === 'SP500'); for (const [s, x] of Object.entries((cache.trend && cache.trend.res) || {})) if (x && x.price > 0) p[s] = x.price; if (sp && sp.v > 0) p.SP500 = sp.v; return p; };
function botTick(old, cache, cfg, now) {
  const T = cache.trend; let z = old, changed = false; if (!z || z.v !== 1 || z.id !== cfg.id) { z = MR.botNew(cfg, now); changed = true; }
  if (!T || T.v !== 3 || T.day !== new Date(now).toISOString().slice(0, 10)) return { z, changed }; // nur mit frischen Kursen handeln
  const p = botPx(cache), r = MR.botStep(z, cfg, MR.botData(T.res, cache.rot, { G: p.PAXG, A: p.SP500 }), now); return { z: r.z, changed: changed || r.changed };
}
// since: Trades seit der letzten Nachricht, monday: Wochenstand, full: Antwort auf /bot
function botText(z, cfg, cache, o) {
  const V = MR.botView(z, botPx(cache)), c = MR.cleanBot(cfg), mon = x => { const v = o.eur ? x / o.eur : x; return de(v, Math.abs(v) < 100 ? 2 : 0) + (o.eur ? ' €' : ' $'); }, pm = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + mon(Math.abs(x)), L = [];
  const W = MR.botWait(z, cache.trend && cache.trend.res, cache.rot), stand = `Kontostand ${mon(V.total)} (${MR.sg(V.r * 100, 1)} % seit ${viennaParts(z.t0).label})`;
  const zeile = e => e.k === 'buy' ? `🤖 <b>Bot kauft ${esc(MR.botName(e.s))}</b> (Spielgeld): ${mon(e.v)} zu ${MR.pxT(e.p)}. ${e.st ? `Stop ${MR.pxT(e.st)} (${MR.sg((e.st / e.p - 1) * 100, 1)} %), gilt zum Tagesschluss.` : 'Verkauft wird erst nach einem Wochenschluss unter der 200-Tage-Linie.'}` : `🤖 <b>Bot verkauft ${esc(MR.botName(e.s))}</b> (Spielgeld) zu ${MR.pxT(e.p)}: ${MR.sg(e.r * 100, 1)} %, ${pm(e.g)} nach Gebühren. Grund: ${esc(MR.BOT_WHY[e.why] || 'Regel')}.`;
  const neu = o.full ? [] : (z.ev || []).filter(e => e.t > o.since).slice(0, 10).reverse(), offen = V.pos.map(x => `${esc(x.name)} ${MR.sg(x.r * 100, 1)} %${o.full && x.st ? ` (Stop ${MR.pxT(x.st)})` : ''}`);
  if (o.full) L.push('🤖 <b>Trading-Bot (Spielgeld)</b>', `${stand}.`, V.pos.length ? `Offen: ${offen.join(', ')}.` : 'Gerade ist kein Trade offen.', `Bisher ${V.n} abgeschlossene Trades${V.n ? `, ${V.win} davon im Plus` : ''}, Gebühren ${mon(V.fees)}.`, '');
  else if (neu.length) L.push(...neu.map(zeile), `${stand}${offen.length ? `, offen: ${offen.join(', ')}` : ''}.`);
  else L.push(`🤖 <b>Bot (Spielgeld): heute kein Trade.</b> ${stand}${offen.length ? `, offen: ${offen.join(', ')}` : ''}.`);
  if (!c.on) L.push('Der Bot macht Pause: Er kauft nichts Neues, bis du ihn in der App wieder einschaltest.');
  else if (o.full || o.monday) L.push(...(o.full ? ['<b>Worauf er wartet</b>'] : []), ...W.map(x => `• ${x.name}: ${esc(x.text)}`));
  else if (!neu.length && !V.pos.some(x => x.coin) && W[0]) L.push(`Coins: ${esc(W[0].text)}`);
  if (o.full || (o.monday && V.n)) { const R = MR.botReady(z, V, o.now, c.lv); L.push(...(o.full ? ['', `<b>Läuft er wie im Test?</b> ${R.n} von ${R.L.length} Punkten erfüllt`, ...R.L.map(x => `${x.ok ? '✅' : '▫️'} ${esc(x.text)}`), '', R.ok ? '🔓 Alle Punkte erfüllt. Echtes Geld schaltet sich trotzdem nicht von selbst ein.' : (e => `🔒 Echtes Geld bleibt gesperrt, frühestens ab ${+e.ab.slice(8)}.${+e.ab.slice(5, 7)}.${e.ab.slice(0, 4)}.`)(MR.botEcht(z, V, o.now, c.lv))] : [`Läuft er wie im Test? ${R.n} von ${R.L.length} Punkten erfüllt.`])); }
  if (o.full) L.push('', `Der Bot bewegt kein echtes Geld. <a href="${esc(o.env.APP_URL)}#bot">App öffnen</a> · Keine Garantie, keine Anlageberatung.`);
  return L;
}

// ---------- Flash-Crash-Wache: läuft jede Minute ----------
// Speicher: 'crash' = Bezugskurse vom Abend, 'crashHit' = erreichte Stufen (schreibt nur die Wache)
const crashSyms = st => ['BTC', ...MR.LT.filter(a => a.sym !== 'BTC' && st.spot.w[a.sym] > 0).map(a => a.sym)];
const crashHour = N => N.eve !== false && N.eveHour != null ? N.eveHour : 21;
const spot2 = (B, s) => B.json(`https://api.coinbase.com/v2/prices/${s}-USD/spot`, {}, 5000).then(j => +j.data.amount || null).catch(() => null);
// Kurse aller Werte mit einer Abfrage. Gerechnet wird die Mitte zwischen Kauf- und Verkaufsgebot, damit ein einzelner Ausreißer nichts auslöst
async function quotes(B, syms, extra = []) {
  const q = { src: 'Kraken' }, zus = extra.filter(s => KRAKEN_PAIR[s] && !syms.includes(s));
  // Kurse für Alarme: erst alles zusammen, bei einem Fehler noch einmal ohne sie
  if (zus.length) { const a = await quotes(B, [...syms.filter(s => KRAKEN_PAIR[s]), ...zus]).catch(() => null); if (a && a.src === 'Kraken' && a.BTC > 0) return a; }
  try {
    const j = await B.json(`https://api.kraken.com/0/public/Ticker?pair=${[...syms.map(s => KRAKEN_PAIR[s]), 'EURUSD'].join(',')}`, {}, 6000);
    const R = Object.fromEntries(Object.entries(j.result || {}).map(([k, v]) => [k.replace(/^X(\w{3})ZUSD$/, '$1USD').replace('ZEURZUSD', 'EURUSD'), v]));
    for (const s of syms) { const v = R[KRAKEN_PAIR[s]], a = v && v.a ? +v.a[0] : 0, b = v && v.b ? +v.b[0] : 0; if (a > 0 && b > 0) q[s] = (a + b) / 2; }
    if (R.EURUSD && R.EURUSD.c) q.EUR = +R.EURUSD.c[0] || null;
  } catch (e) {}
  // Im Crash sind Börsen oft überlastet: dann Coinbase
  if (!(q[syms.includes('BTC') ? 'BTC' : syms[0]] > 0)) { q.src = 'Coinbase'; await Promise.all(syms.map(s => spot2(B, s).then(p => { if (p) q[s] = p; }))); }
  return q;
}
function crashRefs(C, P, now, day) {
  const R = { ...((C && C.R) || {}) };
  for (const [s, p] of Object.entries(P)) { const r = MR.crashRef(R[s], p); if (r) R[s] = r; }
  return { ...(C || {}), day, t: now, R };
}
const zoneOn = cache => !!(cache && cache.zone && (cache.zone.zone === 'buy' || cache.zone.zone === 'strong'));
const crashMoney = (st, eur) => {
  const e = st.cur === 'EUR' && eur > 0 ? eur : null;
  return { mon: x => e ? de(x / e, 0) + ' €' : de(x, 0) + ' $', px: p => MR.pxT(p) + (e ? ` (≈ ${MR.pxT(MR.tick(p / e)).replace(/\s*\$$/, '')} €)` : '') };
};
const crashList = (P, px, mon) => P.rows.filter(r => r.L).map(r => `• <b>${esc(r.name)}</b>: ${r.L.lv.map(px).join(' · ')}${r.amt > 0 ? `, je ${mon(r.amt)}` : ''}`);
function crashText(o) {
  const { kind, fresh, q, R, st, cache, env, now, probe } = o, { mon, px } = crashMoney(st, q.EUR), P = MR.crashPlan(st.spot, R), nm = s => esc(MR.ltAsset(s).name), pc = s => de((1 - q[s] / R[s]) * 100, 0);
  const L = probe ? ['🔔 <b>PROBE-ALARM, kein echter Crash</b>', 'So sieht die Nachricht im Ernstfall aus:', ''] : [], end = `<a href="${esc(env.APP_URL)}#crash">App öffnen</a> · Keine Garantie, keine Anlageberatung.`;
  if (kind === 'pre') {
    L.push(`⚠️ <b>Bitcoin fällt schnell: −${pc('BTC')} %</b>`, `Kurs ${px(q.BTC)}, am Abend waren es ${MR.pxT(R.BTC)}.`, '', '<b>Noch nicht kaufen, nur vorbereiten:</b>', '1. Liegt genug Guthaben auf deinem Spot-Konto?', '2. Sind diese Limit-Kauforders eingestellt?', ...crashList(P, px, mon), '3. Bei offenen Trades die Stops nicht lockern.', '',
      'In rund 3 von 10 Fällen ging es bis zum nächsten Abend auf den ersten Kaufkurs weiter. Dann melde ich mich sofort.', end);
    return L.join('\n');
  }
  if (kind === 'solo') {
    const x = fresh[0];
    L.push(`⚠️ <b>Nur ${fresh.map(f => nm(f.s)).join(' und ')} stürzt ab: −${pc(x.s)} %</b>`, `Kurs ${px(q[x.s])}, am Abend waren es ${MR.pxT(R[x.s])}. Bitcoin hält sich (${MR.sg((q.BTC / R.BTC - 1) * 100, 0)} %).`, '', '<b>Nicht automatisch kaufen.</b> Fällt nur ein Wert, steckt meist eine eigene schlechte Nachricht dahinter, zum Beispiel ein Hack oder eine Klage. Prüf zuerst den Grund. Hast du dort eine Limit-Kauforder, nimm sie vorerst heraus.', end);
    return L.join('\n');
  }
  // Kaufkurs erreicht
  const lead = fresh.find(f => f.s === 'BTC') || fresh[0];
  L.push('⚡ <b>FLASH CRASH: Kaufkurs erreicht</b>', `Bitcoin ${px(q.BTC)}, ${pc('BTC')} % unter dem Abendkurs (${MR.pxT(R.BTC)})`, '', '<b>👉 Jetzt kaufen</b>');
  const buys = MR.crashBuys(P, fresh, q);
  for (const b of buys) L.push(b.none ? `• ${esc(b.name)}: steht nicht in deinem Plan` : `• <b>${esc(b.name)}, ${b.part}</b>: ${b.amt > 0 ? `${mon(b.amt)} (≈ ${de(b.qty, b.qty >= 1 ? 2 : 5)} ${b.s})` : P.cash > 0 ? 'kein Betrag, deine Crash-Kasse ist dafür zu klein' : `${b.k > 1 ? b.k + ' Drittel' : 'ein Drittel'} deiner Crash-Kasse`}, höchstens ${px(b.lim)} bezahlen`);
  const next = buys.filter(b => b.next && b.next.length).map(b => `${esc(b.name)} ${b.next.map(MR.pxT).join(' und ')}`);
  const steps = ['Nur Spot, kein Hebel. Limit-Order statt „Market“.', 'Steht der Kurs schon über deinem Höchstpreis, nicht hinterherlaufen.'];
  if (next.length) steps.push(`Nächste Limit-Kauforders einstellen: ${next.join(', ')}.`);
  steps.push(zoneOn(cache) ? `Danach: behalten. Bitcoin ist in der Kaufzone (${cache.zone.buyN} von ${cache.zone.buyMax} Boden-Signalen).` : `Danach: nach ${MR.CRASH.days} Tagen wieder verkaufen. Außerhalb der Kaufzone lohnte sich im Test vor allem die schnelle Erholung.`);
  L.push('', '<b>So gehst du vor</b>', ...steps.map((x, i) => `${i + 1}. ${x}`));
  const nw = probe ? null : MR.newsTop((cache && cache.news && cache.news.items) || [], now, [], 1).top.filter(it => now - it.t < 3 * 3600e3)[0];
  if (nw) L.push('', `📰 Neueste Meldung: <a href="${esc(nw.link)}">${esc(nw.title)}</a> (${esc(nw.src)})`);
  L.push('', `📊 Bitcoin fiel seit 2017 39-mal auf den ersten Kaufkurs. Einen Tag später stand er 32-mal höher. Er kann aber weiter fallen, im März 2020 noch einmal um 42 %.${lead.s !== 'BTC' || fresh.length > 1 ? ' Für Ethereum, Solana und XRP ist das nicht so genau geprüft.' : ''}`);
  if (!P.cash) L.push('Trag in der App bei „Falls es crasht“ deine Crash-Kasse ein, dann stehen hier genaue Beträge.');
  L.push(end); return L.join('\n');
}
// Antwort auf /crash
function crashPlanText(st, C, q, env) {
  const { mon, px } = crashMoney(st, q && q.EUR), P = MR.crashPlan(st.spot, C && C.R), b = C && C.R && C.R.BTC;
  if (!b) return 'Die Kaufkurse werden gerade berechnet. Versuch es in ein paar Minuten noch einmal.';
  return ['⚡ <b>Deine Kaufkurse für einen Flash Crash</b>', '', ...crashList(P, px, mon), '', 'Stell sie als Limit-Kauforders (Spot, ohne Hebel) bei deiner Börse ein. Dann wird auch gekauft, wenn du schläfst.', P.cash ? `Crash-Kasse: ${mon(P.cash)}, aufgeteilt in drei Teile.` : 'Trag in der App bei „Falls es crasht“ deine Crash-Kasse ein, dann stehen hier auch die Beträge.', 'Ändern sich die Kurse, steht es im Abend-Update.', '', `<a href="${esc(env.APP_URL)}#crash">App öffnen</a> · Keine Anlageberatung.`].join('\n');
}
// Knopf „Gekauft“ unter dem Crash-Alarm: genau die Beträge aus der Nachricht
const crashKb = (o, fresh) => { const L = MR.crashBuys(MR.crashPlan(o.st.spot, o.R), fresh, o.q).filter(b => b.amt > 0); return L.length ? kb([[['✅ Gekauft', `k|${dNr(o.now)}|${L.map(b => b.s + kurz6(b.amt)).join('|')}`]]]) : {}; };
const SENT = {}; // Gedächtnis dieser Umgebung: Der Speicher braucht manchmal eine Minute, bis er überall gleich ist
async function watch(env, now = Date.now()) {
  const [settings, C0, H] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'crash', null), kvGet(env, 'crashHit', {})]);
  const st = cleanSettings(settings), N = st.notify, syms = crashSyms(st), AL = st.al.filter(a => KRAKEN_PAIR[a.s] && !(H.al && H.al[a.id])), B = budget(16), q = await quotes(B, syms, [...new Set(AL.map(a => a.s))]), out = { t: now, src: q.src, sent: [] };
  if (!(q.BTC > 0)) return { ...out, error: 'keine Kurse' };
  const vp = viennaParts(now), P = Object.fromEntries(syms.filter(s => q[s] > 0).map(s => [s, q[s]])), evening = vp.hour * 60 + +vp.time.slice(3) >= crashHour(N) * 60 + 20;
  let C = C0, dirty = false;
  // Bezugskurse: Das setzt normalerweise das Abend-Update. Fällt es aus, springt die Wache 20 Minuten später ein. Neue Werte bekommen sofort einen
  const miss = Object.fromEntries(Object.entries(P).filter(([s]) => !(C && C.R && C.R[s] > 0)));
  if (evening && (!C || C.day !== vp.day)) { C = crashRefs(C, P, now, vp.day); await kvPut(env, 'crash', C); }
  else if (Object.keys(miss).length) { C = crashRefs(C, miss, now, C ? C.day : null); await kvPut(env, 'crash', C); }
  const drop = 1 - q.BTC / C.R.BTC, fresh = [];
  for (const s of syms) {
    const ref = C.R[s]; if (!(P[s] > 0) || !(ref > 0)) continue;
    let n = MR.crashStage(s, ref, P[s]); const h = H[s] && H[s].ref === ref ? H[s] : null, m = SENT[s] && SENT[s].ref === ref && Math.abs(now - SENT[s].t) < 6e5 ? SENT[s] : null, wide = s === 'BTC' || drop >= MR.CRASH.wide;
    let was = Math.max(h && !(h.solo && wide) ? h.n : 0, m && !(m.solo && wide) ? m.n : 0);
    if (s !== 'BTC' && n < 1) continue; if (n <= was) continue;
    // Zweite Quelle muss den Absturz bestätigen (höchstens 1,5 % Unterschied)
    if (q.src === 'Kraken') { const p2 = await spot2(B, s); if (p2) n = Math.min(n, MR.crashStage(s, ref, p2 * 0.985)); if (n <= was) { out.odd = s; continue; } }
    fresh.push({ s, n, was: Math.floor(was), wide, ref });
  }
  if (fresh.length) {
    const [tg, cache] = await Promise.all([kvGet(env, 'tg', {}), kvGet(env, 'cache', {})]), chat = N.crash !== false && tg.owner && tg.owner.id, buy = fresh.filter(f => f.n >= 1 && f.wide), solo = fresh.filter(f => !f.wide), pre = fresh.filter(f => f.n < 1), o = { q, R: C.R, st, cache, env, now };
    for (const [kind, list] of [['buy', buy], ['solo', solo], ['pre', buy.length ? [] : pre]]) {
      if (!list.length) continue;
      if (chat && !(await tgSend(B, env, chat, crashText({ ...o, kind, fresh: list }), kind === 'buy' ? crashKb(o, list) : {}))) { out.fail = true; continue; } // nicht zugestellt: in der nächsten Minute noch einmal
      for (const f of list) {
        H[f.s] = SENT[f.s] = { ref: f.ref, n: f.n, t: now, ...(kind === 'solo' ? { solo: true } : {}) }; dirty = true;
        if (kind === 'buy') H.log = [...Array.from({ length: f.n - f.was }, (_, i) => ({ s: f.s, n: f.was + i + 1, lv: MR.crashLevels(f.s, f.ref).lv[f.was + i], p: +q[f.s].toPrecision(6), t: now, z: zoneOn(cache) })).reverse(), ...(H.log || [])].slice(0, 40);
      }
      out.sent.push(kind + ':' + list.map(f => f.s + f.n).join('+'));
    }
  }
  // Eigene Kurs-Alarme
  for (const a of AL) if (a.r && q[a.s] > 0 && a.d * (q[a.s] - a.p) < 0 && !(H.alR && H.alR[a.id])) { H.alR = { ...(H.alR || {}), [a.id]: now }; dirty = true; }
  const hit = AL.filter(a => q[a.s] > 0 && a.d * (q[a.s] - a.p) >= 0 && (!a.r || (H.alR && H.alR[a.id])) && !(SENT['al' + a.id] && Math.abs(now - SENT['al' + a.id]) < 6e5));
  if (hit.length) {
    const tg = await kvGet(env, 'tg', {}), chat = tg.owner && tg.owner.id; for (const a of hit.slice(0, 5)) {
      if (chat && !(await tgSend(B, env, chat, `🔔 <b>${esc(MR.alText(a))}</b>\nKurs jetzt ${MR.pxT(q[a.s])}.${a.n ? `\nDeine Notiz: ${esc(a.n)}` : ''}`, kb([[['Noch einmal melden', `a|${a.id}|r`], ['Löschen', `a|${a.id}|x`]]])))) { out.fail = true; continue; }
      const da = new Set(st.al.map(y => y.id)); H.al = Object.fromEntries(Object.entries({ ...(H.al || {}), [a.id]: now }).filter(([y]) => da.has(y))); if (H.alR) H.alR = Object.fromEntries(Object.entries(H.alR).filter(([y]) => da.has(y) && !H.al[y])); SENT['al' + a.id] = now; dirty = true; out.sent.push('al:' + a.s);
    }
  }
  // Alle 15 Minuten nachsehen, ob der große Durchlauf noch kommt. Bleibt er aus, einmal melden (nach 12 Stunden noch einmal), und Bescheid geben, wenn er wieder läuft
  if (Math.floor(now / 6e4) % 15 === 10) {
    const m = /^\{"t":(\d+)/.exec((await env.KV.get('state').catch(() => null)) || ''), t = m ? +m[1] : 0, steht = t > 0 && now - t > 50 * 6e4; out.steht = steht;
    if (steht ? !H.down || now - H.down.told > 12 * 36e5 : t && H.down) {
      const tg = await kvGet(env, 'tg', {}), chat = tg.owner && tg.owner.id, a = viennaParts(steht ? t : H.down.t), z = viennaParts(t);
      const okS = !chat || await tgSend(B, env, chat, steht ? `⚠️ <b>Der Server rechnet gerade nicht</b>\nLetzter Durchlauf: ${a.label} um ${a.time} Uhr. Solange kommen keine Updates, und die Ampel zeigt den alten Stand. Die Crash-Wache und deine Kurs-Alarme laufen weiter.\n\nMeistens behebt sich das von selbst, ich sage dir dann Bescheid. Dauert es länger als einen halben Tag, öffne Claude und schreib: „Mein Market-Radar-Server steht.“` : `✅ <b>Der Server läuft wieder</b>\nDie Pause ging von ${a.label} ${a.time} bis ${z.label} ${z.time} Uhr. Du musst nichts tun.`);
      if (okS) { if (steht) H.down = { t, told: now }; else delete H.down; dirty = true; out.sent.push(steht ? 'steht' : 'läuft'); }
    }
  }
  // Rund einmal pro Stunde festhalten, dass die Wache lebt und die zweite Börse antwortet
  if (!H.chk || !('two' in H) || now - H.chk > 55 * 6e4) { const p2 = q.src === 'Kraken' ? await spot2(B, 'BTC') : null; H.chk = now; H.src = q.src; H.two = p2 ? +(p2 / q.BTC - 1).toFixed(5) : null; dirty = true; }
  if (dirty) await kvPut(env, 'crashHit', H);
  return { ...out, drop, R: C.R };
}

// ---------- Einstellungen ----------
const KEEP = ['trades', 'rot', 'bot', 'plan', 'jr', 'jf', 'al', 'auto', 'led', 'hh', 'hf', 'hv', 'hm', 'todo', 'aus'];
function cleanSettings(s) {
  const o = { ...DEFAULTS, ...(s || {}) };
  o.wl = Array.isArray(o.wl) ? o.wl.map(x => String(x).toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(Boolean).slice(0, 15) : DEFAULTS.wl;
  if (!o.wl.length) o.wl = DEFAULTS.wl.slice();
  if (!TFMS[o.tf]) o.tf = '1h';
  o.thr = Math.min(95, Math.max(40, +o.thr || 70));
  o.minCrv = Math.min(5, Math.max(0.5, +o.minCrv || 1.5));
  o.pos = typeof o.pos === 'object' && o.pos ? Object.fromEntries(Object.entries(o.pos).filter(([k, v]) => ['none', 'long', 'short'].includes(v)).slice(0, 30)) : {};
  o.acct = { acc: Math.max(0, +(o.acct && o.acct.acc) || 1000), risk: Math.min(10, Math.max(0.1, +(o.acct && o.acct.risk) || 1)), lev: Math.min(125, Math.max(1, Math.round(+(o.acct && o.acct.lev) || 1))) };
  o.notify = { ...DEFAULTS.notify, ...(o.notify || {}) };
  o.notify.reportHour = Math.min(23, Math.max(0, Math.round(+o.notify.reportHour)));
  o.notify.dailyHour = Math.min(23, Math.max(0, Math.round(o.notify.dailyHour == null ? 7 : +o.notify.dailyHour)));
  o.notify.eveHour = Math.min(23, Math.max(0, Math.round(o.notify.eveHour == null ? 21 : +o.notify.eveHour)));
  o.trades = MR.cleanTrades(o.trades);
  o.cur = o.cur === 'EUR' ? 'EUR' : 'USD';
  o.strat = MR.cleanStrat(o.strat);
  o.spot = MR.cleanSpot(MR.migrateSpot(o.spot));
  o.rot = MR.cleanRot(o.rot);
  o.bot = MR.cleanBot(o.bot);
  o.plan = MR.cleanPlan(o.plan);
  o.jr = MR.cleanJr(o.jr); o.jf = MR.jfOf(o.jf, o.jr);
  o.al = MR.cleanAl(o.al); o.auto = MR.cleanAuto(o.auto); o.led = MR.cleanLed(o.led);
  o.hh = MR.cleanHh(o.hh); o.hf = MR.cleanHf(o.hf); o.hv = MR.cleanHv(o.hv); o.hm = MR.cleanHm(o.hm); o.todo = MR.cleanTodo(o.todo);
  o.aus = MR.cleanAus(o.aus);
  o.updated = +o.updated || 0;
  return o;
}

// ---------- Ein Durchlauf ----------
// ask = 'day' oder 'eve': Antwort auf /heute oder /ausblick. Dann wird nur gerechnet und geantwortet, nichts gespeichert und nichts anderes gemeldet
async function run(env, now = Date.now(), ctx = null, ask = null) {
  const B = budget(ask ? 42 : 48); // bei einer Antwort hat der Aufruf schon ein paar Abfragen verbraucht, Cloudflare erlaubt 50
  // Teilaufgaben laufen als eigene Aufrufe (eigenes Rechenlimit); ohne ctx.exports direkt hier
  const T = ctx && ctx.exports && ctx.exports.Task;
  let taskN = 0; const TASK_MAX = 30; // Cloudflare erlaubt 32 Teilaufgaben je Durchlauf
  const task = async (name, ...args) => {
    if (B.n >= B.max || taskN >= TASK_MAX) throw new Error('Anfrage-Limit dieses Durchlaufs erreicht');
    B.n++; taskN++;
    if (T) return T[name](...args);
    return name === 'coin' ? coinTask(env, args[0]) : name === 'news' ? newsTask(args[0], args[1]) : name === 'macro' ? loadMacro(budget(30), args[0], args[1]) : name === 'cpi' ? cpiTask(budget(6), args[0], args[1]) : name === 'lt' ? ltTask(env, args[0], args[1], args[2]) : name === 'zone' ? zoneOne(args[0], args[1], args[2]) : name === 'regime' ? regimeTask(args[0], args[1]) : name === 'trend' ? trendTask(args[0], args[1], args[2], args[3]) : name === 'out' ? outOne(args[0], args[1], args[2], args[3]) : name === 'alt' ? altTask(args[0], args[1], args[2]) : name === 'aktien' ? aktienTask(args[0], args[1]) : name === 'okx' ? okxTask(env, args[0]) : checkTask(args[0], args[1], args[2]);
  };
  const [settings, cache, tg, prev, log, bot0] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'cache', {}), kvGet(env, 'tg', { owner: null, offset: 0 }), kvGet(env, 'state', null), kvGet(env, 'log', []), kvGet(env, 'bot', null)]);
  let st = cleanSettings(settings); const errors = [];
  cache.htf = cache.htf || {}; cache.warned = cache.warned || {};

  // Telegram: Normalerweise ruft Telegram den Server direkt an. Klappt das nicht, wird hier nachgefragt
  let tgChanged = false;
  if (!ask) try {
    const hook = await hookCare(B, env, now);
    if (hook) { tgChanged = await tgSetup(B, env, tg); if (tg.owner && tg.neu === 1) { tg.neu = 2; tgChanged = true; await tgSend(B, env, tg.owner.id, '🏠 <b>Neu: Haushalt und Aufgaben</b>\n\n• Schreib einfach „12,50 Essen“ oder „Einnahme 500 Verkauf“. Ich rechne mit, wie viel heute noch drin ist.\n• „Aufgabe Müll rausbringen jeden Montag“ oder „Aufgabe Steuer bis 15.1.“ kommt an dem Tag ins Daily Update, zum Abhaken mit einem Tipp.\n• Unten sind zwei neue Tasten dafür.\n\nEinnahmen, feste Kosten und dein Sparziel trägst du in der App ein: „Geld“, dann „Haushalt“.', { reply_markup: TASTEN, disable_notification: true }); } else if (tg.owner && !tg.neu) { tg.neu = 1; tgChanged = true; await tgSend(B, env, tg.owner.id, '🕹 <b>Neu: Telegram ist jetzt deine Fernbedienung</b>\n\n• Unter den Nachrichten sind Knöpfe: „Nachgekauft“, „Ist zu“, „Stop ist gesetzt“. Ein Tipp, und App und Tagebuch wissen Bescheid.\n• Neuer Trade: Schreib einfach „Gold short 3750 Stop 3850“.\n• Kurs-Alarm: „Alarm Bitcoin unter 40000“.\n• Unten sind Tasten für Heute, Trades, Alarme und Geld.\n\nAntworten kommen jetzt sofort. „Hilfe“ zeigt alles.', { reply_markup: TASTEN, disable_notification: true }); } }
    else { const q = await tgPoll(B, env, tg, now); tgChanged = q.changed; if (q.ask && q.ask.includes('eve')) cache.askEve = now; if (q.ask && q.ask.includes('day')) cache.askDay = now; if (q.changed) st = cleanSettings(await kvFresh(env, 'settings', null)); }
  } catch (e) { errors.push('Telegram: ' + e.message); }
  const N = st.notify;
  const chat = tg.owner && tg.owner.id;
  const vp = viennaParts(now), dHour = N.dailyHour != null ? N.dailyHour : 7, dayDue = chat && !ask && N.report !== false && vp.hour >= dHour && cache.reportDay !== vp.day, daily = dayDue || !!(chat && (ask === 'day' || cache.askDay));
  const eveDue = chat && !ask && N.eve !== false && vp.hour >= (N.eveHour != null ? N.eveHour : 21) && cache.eveDay !== vp.day, eve = !daily && (eveDue || !!(chat && (ask === 'eve' || cache.askEve))), busy = daily || eve;

  // Stimmung (stündlich), Nachrichten (halbstündlich), Wirtschaftsdaten (alle 6 Std.)
  const side = [];
  if (!cache.fg || now - cache.fg.t > 3600e3) side.push(B.json('https://api.alternative.me/fng/?limit=8').then(j => { cache.fg = { t: now, value: +j.data[0].value, cls: j.data[0].value_classification, y: j.data[1] ? +j.data[1].value : null, w: j.data[7] ? +j.data[7].value : null }; }).catch(e => errors.push('Fear & Greed: ' + e.message)));
  const spOk = m => { const x = m.items.find(x => x.id === 'SP500'); return !!(x && x.rs && x.rs.w === MR.rotWeek(now)); }; // ohne S&P 500 öfter versuchen
  const neuDa = cache.macro && MR.events().some(e => ['cpi', 'fomc'].includes(e.type) && e.t > cache.macro.t && e.t < now - 8 * 6e4); // Inflation oder Zinsentscheid ist gerade herausgekommen
  if (!cache.macro || (!busy && (now - cache.macro.t > 6 * 3600e3 || cache.macro.v !== 6 || neuDa || (now - cache.macro.t > 25 * 6e4 && !spOk(cache.macro))))) side.push(task('macro', now, cache.macro).then(m => { cache.macro = m; }).catch(e => errors.push('Wirtschaftsdaten: ' + e.message)));
  // Inflation: einmal pro Stunde versuchen, bis der neueste Monat da ist
  const cpiAlt = cache.macro && cache.macro.items.find(x => x.id === 'CPIAUCSL'); let cpiNeu = null; if (!busy && !(cpiAlt && cpiAlt.q && cpiAlt.d >= cpiSoll(now)) && !(cache.cpiT && now - cache.cpiT < 55 * 6e4)) { cache.cpiT = now; side.push(task('cpi', now, cpiAlt && cpiAlt.k ? cpiAlt : null).then(x => { cpiNeu = x; cache.cpiErr = null; }).catch(e => { cache.cpiErr = e.message; })); }
  if (!cache.news || (!busy && now - cache.news.t > 30 * 60e3)) side.push(Promise.all(FEEDS.map(f => task('news', f, now).catch(() => null))).then(groups => {
    const ok = groups.filter(Boolean);
    if (ok.length) cache.news = { t: now, ok: ok.length, items: ok.flat().sort((a, b) => b.t - a.t).slice(0, 80) };
    else errors.push('Nachrichten: keine Quelle erreichbar');
  }));

  // Kurse: je Wert eine Teilaufgabe
  const jobs = st.wl.map(sym => {
    const htf = {};
    for (const tf of HTF[st.tf]) { const c = cache.htf[sym + tf]; if (c && now - c.t < HTF_TTL[tf] * 60e3) htf[tf] = c; }
    return task('coin', { sym, tf: st.tf, htf, src: cache.src, srcT: cache.srcT, now }).catch(e => ({ sym, error: e.message }));
  });
  const [results] = await Promise.all([Promise.all(jobs), Promise.all(side)]);
  if (cpiNeu && cache.macro && !(cpiAlt && cpiAlt.q && cpiAlt.d > cpiNeu.d)) { const i = FRED.findIndex(f => f.id === 'CPIAUCSL'), L = cache.macro.items.filter(x => x.id !== 'CPIAUCSL'); L.splice(Math.min(i, L.length), 0, cpiNeu); cache.macro.items = L; }

  const macro = MR.macro(MR.events(), now), items = (cache.news && cache.news.items) || [], fg = cache.fg ? cache.fg.value : null;
  const coins = [];
  for (const res of results) {
    const meta = MR.meta(res.sym);
    if (res.src) { cache.src = res.src; if (res.srcT) cache.srcT = res.srcT; }
    for (const [tf, v] of Object.entries(res.htf || {})) cache.htf[res.sym + tf] = { t: now, ...v };
    if (res.error || !res.an || res.an.error) {
      const msg = res.error || (res.an && res.an.error) || 'Keine Daten';
      errors.push(`${res.sym}: ${msg}`);
      coins.push({ sym: res.sym, name: meta.name, code: 'nodata', label: 'Keine Daten', text: msg });
      continue;
    }
    const an = res.an;
    const dec = MR.decide(an, { meta, news: MR.newsFor(items, meta, now), macro, fg: meta.crypto ? fg : null, pos: st.pos[res.sym] || 'none', thr: st.thr, minCrv: st.minCrv, strat: st.strat, spot: st.spot.on, now });
    coins.push({
      sym: res.sym, name: meta.name, price: res.price, chg24: res.chg24,
      code: dec.action.code, label: dec.action.label, text: dec.action.text, total: dec.total, plan: dec.plan, dir: an.dir,
      trend: (an.mtfAll || []).map(t => `${t.label} ${MR.ARROW[t.dir + 1]}`).join(' · '), an, dec, meta
    });
  }
  const mk = MR.market(coins.filter(c => c.an).map(c => ({ sym: c.sym, meta: c.meta, an: c.an, dec: c.dec, chg: c.chg24 })),
    { macro, fg: cache.fg, thr: st.thr, now, newsAll: MR.newsFor(items, { name: 'Krypto', keys: ['bitcoin', 'crypto', 'krypto'], crypto: true }, now) });

  // Signal-Protokoll: neue Signale festhalten
  const fresh = [];
  if (!ask) for (const r of coins) {
    if (r.code !== 'long' && r.code !== 'short') continue;
    const dir = r.code === 'long' ? 1 : -1;
    if (log.some(e => e.sym === r.sym && e.tf === st.tf && e.dir === dir && (e.status === 'offen' || now - e.t < 12 * 3600e3))) continue;
    const e = { id: now + '-' + r.sym, sym: r.sym, tf: st.tf, t: now, dir, entry: r.plan.entry, stop: r.plan.stop, stop0: r.plan.stop, target: r.plan.target, trail: r.plan.trail || null, atr: r.plan.atr || null, crv: r.plan.crv, score: r.total, status: 'offen', r: null, m24: null, src: 'server', spot: st.spot.on || undefined };
    log.unshift(e); fresh.push([e, r]);
  }
  if (log.length > 400) log.length = 400;

  // Offene Signale auswerten
  const done = []; let logChanged = fresh.length > 0;
  const todo = ask ? [] : log.filter(x => x.status === 'offen' || (x.m24 == null && now - x.t > 24 * 3600e3 && now - x.t < 30 * 864e5)).slice(0, Math.max(0, Math.min(busy ? 2 : 6, B.left() - (busy ? 16 : 12))));
  await Promise.all(todo.map(async e => {
    try {
      const was = e.status, upd = await task('check', e, now, cache.src);
      Object.assign(e, upd); if (Object.keys(upd).length) logChanged = true;
      if (was === 'offen' && e.status !== 'offen') done.push(e);
    } catch (err) {}
  }));

  // Telegram-Hinweise
  const prevCodes = (prev && prev.codes) || {};
  if (chat && !ask) {
    if (N.events) for (const ev of MR.events()) {
      const left = ev.t - now;
      if (ev.impact === 'hoch' && left > 0 && left <= 45 * 60e3 && !cache.warned[ev.id]) {
        cache.warned[ev.id] = now;
        await tgSend(B, env, chat, `⏰ <b>${esc(ev.name)} in ${Math.round(left / 60e3)} Min.</b> (${viennaParts(ev.t).time} Uhr)\nKeine neuen Trades eröffnen, offene Stops prüfen.\n${esc(MR.EV_INFO[ev.type])}`);
      }
    }
    const warn = MR.newsFor(items, { name: 'Krypto', keys: ['bitcoin', 'crypto', 'krypto'], crypto: true }, now).warn;
    if (N.news && warn && !cache.warned['n:' + warn.title]) {
      cache.warned['n:' + warn.title] = now;
      await tgSend(B, env, chat, `⚠️ <b>Risikomeldung</b>\n${esc(warn.title)} (${esc(warn.src)})\nNeue Einstiege sind für 6 Stunden gesperrt.\n<a href="${esc(warn.link)}">Meldung öffnen</a>`);
    }
    if (N.signals) for (const [e, r] of fresh) await tgSend(B, env, chat, signalText(e, r, env));
    for (const r of coins) {
      if (r.code === 'exit' && prevCodes[r.sym] && prevCodes[r.sym] !== 'exit' && N.signals)
        await tgSend(B, env, chat, `🟠 <b>${esc(r.name)}: ${esc(r.label)}</b>\n${esc(r.text)}\nKurs ${usd(r.price)} · Trend: ${esc(r.trend)}`);
    }
    if (N.results) for (const e of done) {
      const ok = e.r > 0, what = { ziel: 'Ziel erreicht', stop: 'Stop erreicht', trail: 'Nachgezogener Stop erreicht', zeit: 'Zeit abgelaufen' }[e.status];
      await tgSend(B, env, chat, `${ok ? '✅' : '❌'} <b>${esc(MR.meta(e.sym).name)} ${e.dir === 1 ? (e.spot ? 'Kauf' : 'Long') : 'Short'}</b> vom ${viennaParts(e.t).label}: ${what}, ${e.r > 0 ? '+' : e.r < 0 ? '−' : '±'}${de(Math.abs(e.r), 2)} R`);
    }
  }
  // Bestände bei OKX einmal pro Stunde lesen und mit dem Portfolio abgleichen. Ohne Zugang nur prüfen, ob OKX erreichbar ist
  if (!ask && !busy && B.left() > 8 && taskN < TASK_MAX - 12 && (!cache.okx || now - cache.okx.v > (okxDa(env) ? 55 * 6e4 : 6 * 36e5) || !!cache.okx.on !== okxDa(env))) {
    const old = cache.okx || {}; try { const x = await task('okx', okxDa(env) ? old.host : null); cache.okx = x.probe ? { v: now, t: now, probe: true } : { ...x, on: true, v: now, t: now }; } catch (e) { cache.okx = { ...old, on: okxDa(env), v: now, err: e.message.replace(/https?:\S+/g, '') }; }
    if (cache.okx.err && okxDa(env)) errors.push('OKX: ' + cache.okx.err);
  }
  if (!ask && st.auto.on && cache.okx && cache.okx.on && !cache.okx.err && now - cache.okx.t < 20 * 6e4) try {
    const px = { ...Object.fromEntries(Object.entries((cache.trend && cache.trend.res) || {}).map(([s, x]) => [s, x && x.price])), ...Object.fromEntries(coins.filter(c => c.price > 0).map(c => [c.sym, c.price])) }, src = { okx: cache.okx.b, led: st.led.b, p: cache.okx.p };
    if (MR.autoPf(st, src, px, now).ch.length) { const f = cleanSettings(await kvFresh(env, 'settings', null)), r = MR.autoPf(f, src, px, now); if (f.auto.on && r.ch.length) {
      st = await tgSave(env, f, { spot: MR.cleanSpot({ ...f.spot, pf: r.pf }), auto: { ...f.auto, s: r.s } }, now); const big = r.ch.filter(x => x.v == null || x.v >= 10);
      if (chat && big.length) await tgSend(B, env, chat, `🔄 <b>Portfolio abgeglichen</b>\n${big.slice(0, 8).map(x => `• ${esc(x.name)}: ${x.d > 0 ? '+' : '−'}${mengeT(Math.abs(x.d))}, jetzt ${mengeT(x.to)}`).join('\n')}\nQuelle: OKX und Ledger.`, { disable_notification: true });
    } }
  } catch (e) { errors.push('Abgleich: ' + e.message); }
  // Eigene Trades: sofort melden, wenn der Kurs Stop oder Ziel erreicht (je Trade und Eintrag nur einmal).
  // Beim Trend-Trade zählt der Stop erst zum Tagesschluss, deshalb meldet ihn das Daily Update
  if (chat && !ask && N.mine !== false && st.trades.length) {
    const P = Object.fromEntries(coins.filter(c => c.price > 0).map(c => [c.sym, c.price])), miss = [...new Set(st.trades.map(t => t.sym))].filter(s => !P[s] && KRAKEN_PAIR[s]).slice(0, 10);
    if (miss.length && B.left() > (busy ? 24 : 14)) try {
      const j = await B.json(`https://api.kraken.com/0/public/Ticker?pair=${miss.map(s => KRAKEN_PAIR[s]).join(',')}`), R = Object.fromEntries(Object.entries(j.result || {}).map(([k, v]) => [k.replace(/^X(\w{3})ZUSD$/, '$1USD'), +(v.c || [])[0]]));
      for (const s of miss) if (R[KRAKEN_PAIR[s]] > 0) P[s] = R[KRAKEN_PAIR[s]];
    } catch (e) {}
    const old = cache.tAl || {}, al = {};
    for (const t of st.trades) {
      const p = P[t.sym], d = t.dir, key = `${t.id}|${t.ts}`; if (old[key]) al[key] = old[key]; if (!p) continue;
      const hit = t.target && d * (p - t.target) >= 0 ? 'z' : t.stop && t.src !== 'trend' && d * (p - t.stop) <= 0 ? 's' : null; if (!hit || (al[key] || '').includes(hit)) continue;
      const nm = `${esc(MR.tName(t.sym))} ${d === 1 ? 'Long' : 'Short'}`, pl = ` (${MR.sg(d * (p / t.e - 1) * 100, 1)} %)`, end = `Ist der Trade zu, tippe unten.${t.sym === 'PAXG' ? ' Goldkurs vom Token PAXG, vergleich ihn kurz mit deinem Broker.' : ''}\n<a href="${esc(env.APP_URL)}">App öffnen</a>`;
      const sentOk = await tgSend(B, env, chat, hit === 'z' ? `🎯 <b>${nm}: Ziel erreicht</b>\nKurs ${MR.pxT(p)}, dein Ziel ${MR.pxT(t.target)}${pl}. Mit Verkaufsorder bist du draußen. Sonst nimm den Gewinn mit oder zieh den Stop nach.\n${end}`
        : `🔴 <b>${nm}: Stop erreicht</b>\nKurs ${MR.pxT(p)}, dein Stop ${MR.pxT(t.stop)}${pl}. Mit Stop-Order bist du draußen. Ohne Order: jetzt schließen, nicht warten.\n${end}`, kb([[[`✔️ ${MR.tName(t.sym)} ist zu`, `c|${t.id}|${kurz6(hit === 'z' ? t.target : t.stop)}|${hit === 'z' ? 'ziel' : 'stop'}`], ['Ist noch offen', `o|${t.id}`]]]));
      if (sentOk) al[key] = (al[key] || '') + hit;
    }
    cache.tAl = al;
  }
  for (const [k, t] of Object.entries(cache.warned)) if (now - t > 14 * 864e5) delete cache.warned[k];

  // Zustand für App und /status
  const state = {
    t: now, tf: st.tf, strat: MR.stratText(st.strat), src: cache.src || 'binance', budget: B.n, errors: errors.slice(0, 12),
    market: { score: mk.score, verdict: mk.verdict, line: mk.line, bullets: mk.bullets },
    coins: coins.map(c => ({ sym: c.sym, name: c.name, price: c.price, chg24: c.chg24, code: c.code, label: c.label, text: c.text, total: c.total, trend: c.trend })),
    codes: Object.fromEntries(coins.map(c => [c.sym, c.code])),
    macro: cache.macro ? cache.macro.items : [], fg: cache.fg || null, newsT: cache.news ? cache.news.t : null, amp: cache.amp || null, zone: cache.zone || null
  };

  // Trend-Regel einmal am Tag rechnen, sobald der Tag bei den Börsen zu Ende ist (0 Uhr UTC)
  const uday = new Date(now).toISOString().slice(0, 10), tt = cache.trendTry && cache.trendTry.day === uday ? cache.trendTry.n : 0;
  let slow = false; // je Durchlauf nur eine der großen Rechnungen
  if (!busy && (!cache.trend || cache.trend.day !== uday || cache.trend.v !== 3) && now % 864e5 > 4 * 60e3 && tt < 6 && B.left() > 9 && taskN + 7 <= TASK_MAX) {
    cache.trendTry = { day: uday, n: tt + 1 }; slow = true;
    try {
      const reg = await task('regime', now, cache.src), G = []; for (let i = 0; i < MR.TRADE.length; i += 5) G.push(MR.TRADE.slice(i, i + 5));
      const res = Object.assign({}, ...await Promise.all(G.map(g => task('trend', g, now, cache.src, reg).catch(() => ({}))))), n = Object.values(res).filter(x => x.code !== 'nodata').length;
      if (n >= 8 && res.BTC && res.BTC.code !== 'nodata') cache.trend = { day: uday, t: now, v: 3, res }; else errors.push(`Trend-Regel: nur ${n} von ${MR.TRADE.length} Kursen`);
    } catch (e) { errors.push('Trend-Regel: ' + e.message); }
    state.errors = errors.slice(0, 12);
  }
  state.trend = cache.trend || null;
  // Chancen-Topf: 20 Altcoins und Bitcoin, auch einmal am Tag nach Tagesschluss
  const altTry = cache.altTry && cache.altTry.day === uday ? cache.altTry.n : 0;
  if (!busy && !slow && !(cache.alt && cache.alt.day === uday && cache.alt.v === 1) && now % 864e5 > 4 * 60e3 && altTry < 6 && B.left() > 7 && taskN + 5 <= TASK_MAX) {
    cache.altTry = { day: uday, n: altTry + 1 }; slow = true;
    try {
      const L = ['BTC', ...MR.ALT.A.map(a => a.s)], G = []; for (let i = 0; i < L.length; i += 5) G.push(L.slice(i, i + 5));
      const res = Object.assign({}, ...await Promise.all(G.map(g => task('alt', g, now, cache.src).catch(() => ({}))))), pick = k => Object.fromEntries(Object.entries(res).filter(([, v]) => v[k]).map(([s, v]) => [s, v[k]])), c = pick('w'), n = Object.keys(c).length;
      if (c.BTC && n >= 15) cache.alt = { day: uday, t: now, v: 1, w: MR.rotWeek(now), c, d: pick('d') }; else errors.push(`Chancen-Topf: nur ${n} von ${L.length} Kursen`);
    } catch (e) { errors.push('Chancen-Topf: ' + e.message); }
    state.errors = errors.slice(0, 12);
  }
  state.alt = cache.alt || null;
  // Die stärksten Aktien: einmal am Tag nach Tagesschluss, in einem ruhigen Durchlauf
  const stkTry = cache.stkTry && cache.stkTry.day === uday ? cache.stkTry.n : 0;
  if (!busy && !slow && !(cache.stk && cache.stk.day === uday) && now % 864e5 > 4 * 60e3 && stkTry < 6 && B.left() > 5 && taskN + 2 <= TASK_MAX) {
    cache.stkTry = { day: uday, n: stkTry + 1 }; const S = Object.keys(MR.AKTIEN);
    const res = Object.assign({}, ...await Promise.all([S.slice(0, 5), S.slice(5)].map(g => task('aktien', g, now).catch(() => ({}))))), n = Object.keys(res).length;
    if (n >= 6) cache.stk = { day: uday, t: now, res }; else errors.push(`Aktien: nur ${n} von ${S.length} Kursen`);
    state.errors = errors.slice(0, 12);
  }
  state.stk = cache.stk || null;
  rotCheck(cache, now); state.rot = cache.rot || null;
  // Trading-Bot (Spielgeld)
  let bot = bot0, botNeu = false; if (!ask) try { const q = botTick(bot0, cache, st.bot, now); bot = q.z; botNeu = q.changed; } catch (e) { errors.push('Bot: ' + e.message); state.errors = errors.slice(0, 12); }
  state.bot = bot;
  // Alle vier Punkte grün: einmal Bescheid geben. Mehr passiert nicht, echtes Geld bleibt gesperrt
  if (botNeu && bot && chat && cache.echt !== bot.id && MR.botReady(bot, MR.botView(bot, botPx(cache)), now, MR.cleanBot(st.bot).lv).ok) {
    if (await tgSend(B, env, chat, '🤖 <b>Der Bot hat alle vier Punkte erfüllt</b>\n\nEr läuft seit 90 Tagen, hat genug Trades gemacht, liegt nach Gebühren im Plus, und sein größter Rückgang blieb klein.\n\nEchtes Geld ist trotzdem noch gesperrt und schaltet sich nicht von selbst ein. Wenn du darüber nachdenkst, öffne Claude und schreib: „Bot mit echtem Geld“. Dann geht ihr es gemeinsam durch: kleiner Betrag, feste Verlustgrenze, kein Recht zum Auszahlen.\n\nDrei gute Monate sind noch kein Beweis. Keine Anlageberatung.')) cache.echt = bot.id;
  }

  // Bitcoin-Kaufzone alle 4 Stunden prüfen. Rutscht der Kurs tagsüber hinein, kommt sofort ein Hinweis (höchstens alle 3 Tage)
  if (!busy && B.left() > 3 && taskN < TASK_MAX && (!cache.zone || now - cache.zone.t > 4 * 3600e3)) {
    try {
      const z = await task('zone', 'BTC', now, cache.src), was = cache.zone;
      if (z) {
        cache.zone = zoneState(z, now); state.zone = cache.zone;
        const enter = z.zone !== 'normal' && was && was.zone === 'normal', kind = z.zone === 'hot' ? 'hot' : 'buy';
        if (chat && enter && N.report !== false && !(cache.zoneAlert && cache.zoneAlert.kind === kind && now - cache.zoneAlert.t < 3 * 864e5)) {
          cache.zoneAlert = { kind, t: now };
          await tgSend(B, env, chat, kind === 'hot'
            ? `🔴 <b>Bitcoin ist überhitzt</b>: ${z.hotN} von ${z.hotMax} Hoch-Signalen (${esc(z.hot.join(', '))}) bei ${usd(z.price)}.\nNicht nachkaufen, Teilgewinn prüfen (höchstens 10 % pro Woche).\n\n<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`
            : `🟢 <b>Bitcoin ist jetzt in der Kaufzone</b>: ${z.buyN} von ${z.buyMax} Boden-Signalen bei ${usd(z.price)}.\n${z.buy.map(x => `${x.on ? '✅' : '▫️'} ${esc(x.name)} ${esc(x.value)}`).join(' · ')}${st.spot.method !== 'zone' ? '' : MR.wochenziel(st.spot, now).k != null ? `\nDiese Woche hast du schon gekauft. Weiter geht es am ${MR.wochenziel(st.spot, now).neu}.` : '\nDu kannst diese Woche nachkaufen. Einmal reicht.'}\n\n<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`);
        }
      }
    } catch (e) { errors.push('Kaufzone: ' + e.message); state.errors = errors.slice(0, 12); }
  }

  // Ausblick und Ampel je Wert laden (für Abend-Update und Trade-Check), so weit das Anfrage-Limit reicht
  const loadOut = async (out, lt, since) => {
    const O = {}, A = {}, free = () => Math.max(0, Math.min(B.left() - 4, TASK_MAX - taskN));
    await Promise.all(out.slice(0, free()).map(s => task('out', s, now, cache.src, since).then(v => { if (v) O[s] = v; }).catch(e => errors.push(`Ausblick ${s}: ${e.message}`))));
    await Promise.all(lt.slice(0, free()).map(s => task('lt', [s === 'PAXG' ? 'GOLD' : s], now, cache.src).then(v => { const x = Object.values(v)[0]; if (x && x.amp) A[s] = x.amp; }).catch(e => errors.push(`Ampel ${s}: ${e.message}`))));
    return { O, A };
  };
  const trades = openTrades(st), tsym = [...new Set(trades.map(t => t.sym))].slice(0, 6);
  const eurRate = async () => { if (st.cur !== 'EUR' || B.left() < 3) return null; try { return +(await B.json(`${BIN}/ticker/price?symbol=EURUSDT`)).price || null; } catch (e) { try { const j = await B.json('https://api.kraken.com/0/public/Ticker?pair=EURUSD'); return +Object.values(j.result)[0].c[0] || null; } catch (e2) { return null; } } };

  // Abend-Update: Ausblick bis zum nächsten Abend und Check der offenen Trades (Standard 21 Uhr Wien, oder auf /ausblick)
  if (eve && B.left() > 6) {
    const fc = await kvGet(env, 'fc', { n: 0, k: 0, days: [] }), y = fc.days[0] && now - fc.days[0].t < 50 * 3600e3 && now - fc.days[0].t > 22 * 3600e3 ? fc.days[0] : null, core = ['BTC', 'ETH', 'SOL', 'XRP', 'PAXG'];
    const all = [...new Set([...tsym, ...core])], { O, A } = await loadOut(all, [...new Set([...tsym, 'BTC', ...core])], y && !y.r ? y.t : null);
    const tries = cache.eveTry && cache.eveTry.day === vp.day ? cache.eveTry.n : 0;
    if (!O.BTC && tries < 2 && !ask) { cache.eveTry = { day: vp.day, n: tries + 1 }; errors.push('Abend-Update: Bitcoin-Kurse fehlen, neuer Versuch in 15 Minuten'); }
    else {
      if (y && !y.r) { y.r = {}; for (const [s, [, lo, hi]] of Object.entries(y.x)) if (O[s] && O[s].y) { const ok = O[s].y[0] >= lo && O[s].y[1] <= hi; y.r[s] = ok ? 1 : 0; fc.n++; if (ok) fc.k++; } }
      // Kaufkurse für einen Flash Crash: Abendkurs als neuer Bezug, wenn er mehr als 5 % vom alten entfernt ist
      let crash = null, C = await kvGet(env, 'crash', null); const cs = crashSyms(st);
      try {
        if (eveDue && (!C || C.day !== vp.day)) C = crashRefs(C, Object.fromEntries(cs.filter(s => O[s]).map(s => [s, O[s].price])), now, vp.day);
        if (C && C.R) crash = { R: C.R, neu: cs.filter(s => C.R[s] && (C.told || {})[s] !== C.R[s]), log: (await kvGet(env, 'crashHit', {})).log };
      } catch (e) { errors.push('Crash-Kaufkurse: ' + e.message); }
      let text; try { text = eveText({ state, st, O, A, cache, fc, y, items, now, env, trades, log, crash, bot, eur: await eurRate() }); } catch (e) { errors.push('Abend-Update Text: ' + e.message); text = statusText(state, env); }
      const sentOk = await tgSend(B, env, chat, text, kb(tradeKb(MR.tradeSort(tradeChecks({ trades, O, A, cache, items, now, st, eur: null })))));
      if (crash && !ask) { if (sentOk) C.told = { ...C.R }; if (sentOk || eveDue) await kvPut(env, 'crash', C); }
      if (eveDue) {
        cache.eveDay = vp.day; cache.eveSent = sentOk;
        if (!sentOk) { errors.push('Abend-Update: Telegram hat die Nachricht nicht angenommen'); const f = cache.eveFail && cache.eveFail.day === vp.day ? cache.eveFail.n + 1 : 1; cache.eveFail = { day: vp.day, n: f }; if (f < 3) cache.eveDay = null; }
        if (cache.eveDay && Object.keys(O).length) { fc.days.unshift({ t: now, d: vp.day, x: Object.fromEntries(core.filter(s => O[s]).map(s => [s, [O[s].price, O[s].lo, O[s].hi].map(v => +v.toPrecision(6))])) }); fc.days = fc.days.slice(0, 60); }
      }
      delete cache.askEve;
      if (!ask) await kvPut(env, 'fc', fc);
    }
    state.errors = errors.slice(0, 12); state.budget = B.n;
  }

  // Daily Update: einmal am Tag ab der eingestellten Uhrzeit (Standard 7 Uhr Wien)
  if (daily && B.left() > 4) {
    const all = {};
    try {
      const w = st.spot.w, plan = MR.LT.filter(a => w[a.sym] > 0).map(a => a.sym);
      const syms = [...new Set(['BTC', ...plan, ...st.spot.pf.map(e => e.sym)])].slice(0, 9);
      // Erst die Kaufzonen, dann die Ampeln; was über dem Anfrage-Limit liegt, fällt weg
      const jobs2 = [...syms.filter(k => k === 'BTC' || MR.LT.some(a => a.sym === k)).map(k => ['zone', k]), ...syms.map(k => ['lt', k])].slice(0, Math.max(1, Math.min(B.left() - 4, TASK_MAX - taskN) - tsym.length));
      const parts = await Promise.all(jobs2.map(([w, k]) => (w === 'zone' ? task('zone', k, now, cache.src).then(z => z && { [k]: { zone: z } }) : task('lt', [k], now, cache.src)).catch(e => { errors.push(`${k}: ${e.message}`); return null; })));
      for (const part of parts) for (const [k, v] of Object.entries(part || {})) all[k] = { ...all[k], ...v };
    } catch (e) { errors.push('Daily Update: ' + e.message); }
    const tries = cache.dailyTry && cache.dailyTry.day === vp.day ? cache.dailyTry.n : 0, again = dayDue && !(all.BTC && all.BTC.zone) && tries < 2;
    if (again) { cache.dailyTry = { day: vp.day, n: tries + 1 }; errors.push('Daily Update: Bitcoin-Kurse fehlen, neuer Versuch in 15 Minuten'); }
    else {
    const prevS = cache.ampState || {}, flips = [];
    for (const [sym, v] of Object.entries(all)) if (v && v.amp) { const s0 = prevS[sym]; if (s0 != null && s0 !== v.amp.state.state) flips.push({ sym }); prevS[sym] = v.amp.state.state; }
    cache.ampState = prevS; cache.ampDay = vp.day; if (dayDue) cache.reportDay = vp.day;
    cache.amp = { t: now, list: Object.entries(all).filter(([, v]) => v && v.amp).map(([k, v]) => ({ sym: k, label: v.amp.live.verdict.label, state: v.amp.state.state })) };
    const bz = all.BTC && all.BTC.zone; if (bz) cache.zone = zoneState(bz, now);
    let text, checks = []; const eur = await eurRate();
    if (trades.length) { try { const { O, A } = await loadOut(tsym, []); for (const s of tsym) { const v = all[s === 'PAXG' ? 'GOLD' : s]; if (v && v.amp) A[s] = v.amp; } checks = tradeChecks({ trades, O, A, cache, items, now, st, eur }).filter(x => x.act !== 'nodata'); } catch (e) { errors.push('Trade-Check: ' + e.message); } }
    const month = N.lt !== false && cache.ltMonth !== vp.day.slice(0, 7); cache.ltMonth = vp.day.slice(0, 7);
    let rot = null; const monday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', weekday: 'short' }).format(new Date(now)) === 'Mon'; try { rot = rotInfo(cache, st, all); if (rot && !(monday || (st.rot.h && rot.M.act) || !cache.rotHi)) rot = null; } catch (e) { errors.push('Rotation: ' + e.message); }
    let D = null; try { D = dayList({ all, st, cache, now, eur, checks, coins }); if (dayDue) await kvPut(env, 'hist', histAdd(await kvGet(env, 'hist', []), vp.day, D, bot, cache)); } catch (e) { errors.push('Tagesstand: ' + e.message); }
    try { text = dailyText({ D, state, st, all, sp: st.spot, log, cache, flips, env, now, coins, eur, month, checks, rot, monday, bot, botCfg: st.bot, mk0: cache.mk && cache.mk.day !== vp.day ? cache.mk : null, merk: M => { if (dayDue) cache.mk = { day: vp.day, ...M }; } }); }
    catch (e) { errors.push('Daily Update Text: ' + e.message); text = reportText(state, env, log.filter(x => x.status === 'offen')); }
    const daySent = await tgSend(B, env, chat, text, D ? kb(dayKb(D, checks, now)) : {}); if (ask) return state; delete cache.askDay; if (dayDue) cache.dailySent = daySent; if (rot && cache.dailySent) cache.rotHi = 1; if (cache.dailySent) cache.botSeen = now;
    // Zustellung fehlgeschlagen: beim nächsten Durchlauf noch einmal (höchstens dreimal)
    if (dayDue && !cache.dailySent) { errors.push('Daily Update: Telegram hat die Nachricht nicht angenommen'); const f = cache.dailyFail && cache.dailyFail.day === vp.day ? cache.dailyFail.n + 1 : 1; cache.dailyFail = { day: vp.day, n: f }; if (f < 3) cache.reportDay = null; }
    state.zone = cache.zone || null; state.amp = cache.amp || null;
    }
    state.errors = errors.slice(0, 12); state.budget = B.n;
  }

  if (ask) return state;
  // Wochenrückblick: sonntags im nächsten Durchlauf nach dem Abend-Update
  if (chat && !busy && N.week !== false && new Date(midnight(now) + 12 * 36e5).getUTCDay() === 0 && vp.hour >= (N.eveHour != null ? N.eveHour : 21) && cache.weekDay !== vp.day && B.left() > 2) {
    try { if (await tgSend(B, env, chat, weekText({ st, hist: await kvGet(env, 'hist', []), now, env, zone: cache.zone, eur: await eurRate() }))) cache.weekDay = vp.day; } catch (e) { errors.push('Wochenrückblick: ' + e.message); state.errors = errors.slice(0, 12); }
  }

  // Sicherung: jede Nacht im Speicher, am Sonntag nach dem Abend-Update als Datei in den eigenen Telegram-Chat (zweiter Ort, falls hier alles verloren geht)
  if (!busy && vp.hour >= 3 && cache.bkDay !== vp.day) try { if (await bkMake(env, now, vp.day, tagIn(vp.day), st)) cache.bkDay = vp.day; } catch (e) { errors.push('Sicherung: ' + e.message); state.errors = errors.slice(0, 12); }
  if (chat && !busy && N.bk !== false && new Date(midnight(now) + 12 * 36e5).getUTCDay() === 0 && vp.hour >= (N.eveHour != null ? N.eveHour : 21) && cache.bkTg !== vp.day && (N.week === false || cache.weekDay === vp.day) && B.left() > 2) {
    const x = await bkText(env, now).catch(() => null); if (x && await tgDoc(B, env, chat, bkFile(now), x, bkCap(st))) cache.bkTg = vp.day;
  }
  if (!busy && vp.hour >= 3 && cache.hhDay !== vp.day && (st.hv.length || st.hf.length)) try { cache.hhDay = vp.day; const f0 = await kvFresh(env, 'settings', null), f = f0 && cleanSettings(f0), r = f && MR.hhRoll(f, now); if (r) st = await tgSave(env, f, r, now); } catch (e) { errors.push('Haushalt: ' + e.message); state.errors = errors.slice(0, 12); }
  state.alt0 = alteDaten(cache, now); state.bk = cache.bkDay || null;

  const writes = [kvPut(env, 'state', state), kvPut(env, 'cache', cache)];
  if (logChanged) writes.push(kvPut(env, 'log', log));
  if (tgChanged) writes.push(kvPut(env, 'tg', tg));
  if (botNeu) writes.push(kvPut(env, 'bot', bot));
  await Promise.all(writes);
  return state;
}

// ---------- Schnittstelle für die App ----------
// Stand von OKX für die App. fehlt = welche der drei Werte bei Cloudflare noch nicht hinterlegt sind
const okxState = (x, env) => ({ on: okxDa(env), fehlt: ['OKX_KEY', 'OKX_SECRET', 'OKX_PASS'].filter(k => !env[k]), ...(x && x.on && okxDa(env) ? { t: x.t || null, err: x.err || null, b: x.b || {}, p: x.p || {}, earn: !!x.earn, perm: x.perm || null } : {}) });
function cors(env) {
  return { 'Access-Control-Allow-Origin': env.APP_ORIGIN || '*', 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
}
const json = (env, obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(env) } });
function authorized(req, env) {
  const key = env.SYNC_KEY || '', got = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!key || key.length < 8 || got.length !== key.length) return false;
  let diff = 0; for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
// Eigene Adresse merken, damit Telegram den Server direkt anrufen kann. Gilt nur für die echte Adresse, nicht für Vorschau-Adressen
async function merkAdresse(env, url) { if (!/^market-radar\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname) || !env.TELEGRAM_TOKEN) return; const h = await kvGet(env, 'hook', null); if (!h || h.url !== url.origin) await kvPut(env, 'hook', { url: url.origin, ok: false, t: 0 }); }
const gleich = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
// ---------- Daten für das Widget am Startbildschirm ----------
// Öffentlich abrufbar, deshalb nur Marktdaten und der Spielgeld-Bot in Prozent, nie eigene Beträge, Trades oder Aufgaben
let WIDGET = null; // Gedächtnis dieser Umgebung, damit viele Abrufe nicht viele Abfragen auslösen
async function widgetData(env, now) {
  if (WIDGET && now - WIDGET.at < 4 * 6e4 && now >= WIDGET.at) return WIDGET;
  const [st, c, bot] = await Promise.all([kvGet(env, 'state', null), kvGet(env, 'cache', {}), kvGet(env, 'bot', null)]), coin = s => ((st && st.coins) || []).find(x => x.sym === s && x.price > 0), T = (c.trend && c.trend.res) || {}, r3 = v => +(+v).toPrecision(6);
  // Kurs vom letzten Durchlauf, dazu die Tagesschlüsse der letzten 30 Tage
  const wert = s => { const x = coin(s), t = T[s] || {}, p = (x && x.price) || t.price, h = t.h || []; return p ? { p: r3(p), ch: x && x.chg24 != null ? +(+x.chg24).toFixed(2) : null, h: h.length ? [...h, r3(p)].slice(-30) : [] } : null; };
  const z = c.zone, v = bot ? MR.botView(bot, botPx(c)) : null, ev = MR.agenda(now, now + 40 * 864e5).find(e => e.impact === 'hoch');
  return (WIDGET = { at: now, t: (st && st.t) || null, zone: z ? { n: z.buyN, max: z.buyMax, need: z.need, c: z.zone === 'hot' ? 'red' : z.zone === 'normal' ? 'yellow' : 'green', strong: z.zone === 'strong' } : null, btc: wert('BTC'), gold: wert('PAXG'), bot: v ? { pct: +(v.r * 100 || 0).toFixed(1), open: Object.keys(bot.pos).map(MR.botName).slice(0, 3), n: bot.n, since: bot.t0 } : null, next: ev ? { n: ev.name, t: ev.t, day: !!ev.day } : null });
}
async function handle(req, env, ctx) {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/', spaeter = p => { const q = p.catch(e => console.log('Nebenaufgabe fehlgeschlagen', e && e.stack)); if (ctx && ctx.waitUntil) ctx.waitUntil(q); return q; };
  // Telegram meldet eine Nachricht oder einen Knopf. Nur mit dem geheimen Kennwort, das der Server selbst gesetzt hat
  if (path === '/tg' && req.method === 'POST') {
    if (!env.TELEGRAM_TOKEN || !gleich(req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '', await hookSecret(env))) return json(env, { error: 'Nicht gefunden' }, 404);
    let u; try { u = await req.json(); } catch (e) { return new Response('ok'); } const tg = await kvGet(env, 'tg', { owner: null, offset: 0 }), B = budget(20), now = Date.now(); if (!u || !u.update_id || (tg.offset >= u.update_id && tg.offset - u.update_id < 1000)) return new Response('ok');
    try { const o = await tgUpdate(B, env, u, tg, now); await kvPut(env, 'tg', tg); if (o.ask) { await tgApi(B, env, 'sendChatAction', { chat_id: tg.owner.id, action: 'typing' }).catch(() => {}); spaeter(run(env, now, ctx, o.ask)); } }
    catch (e) { console.log('Telegram', e && e.stack); if (tg.owner) await tgSend(budget(3), env, tg.owner.id, 'Das hat gerade nicht geklappt. Bitte versuch es noch einmal.'); }
    return new Response('ok');
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
  if (path === '/') {
    spaeter(merkAdresse(env, url));
    const [st, c, cr, hit, bot, hook] = await Promise.all([kvGet(env, 'state', null), kvGet(env, 'cache', {}), kvGet(env, 'crash', null), kvGet(env, 'crashHit', {}), kvGet(env, 'bot', null), kvGet(env, 'hook', null)]), at = t => t ? `${viennaParts(t).label} ${viennaParts(t).time}` : 'noch nie';
    const mk = c.macro && c.macro.items.map(x => `${x.name} ${de(x.v, x.unit === '%' ? 2 : 1)} (${x.d}${x.src ? ', ' + x.src : ''})`).join('; '), lines = ['Market Radar Server läuft.', `Version ${VERSION}`, `Letzter Durchlauf: ${at(st && st.t)}${st ? `, ${st.coins.filter(x => x.code !== 'nodata').length} von ${st.coins.length} Werten, ${(st.errors || []).length} Hinweise, Kurse von ${st.src}` : ''}`,
      `Kaufzone geprüft: ${at(c.zone && c.zone.t)}${c.zone ? `, ${c.zone.buyN} von ${c.zone.buyMax} Boden-Signalen, MVRV und Puell ${c.zone.onchain ? 'da' : 'fehlen'}` : ''}`, `Trend-Regel: ${c.trend ? `${at(c.trend.t)}, ${Object.values(c.trend.res).filter(x => x.code !== 'nodata').length} von ${MR.TRADE.length} Werten` : 'noch nicht gerechnet'}`, `Letztes Daily Update: ${c.reportDay || 'noch keins'}${c.reportDay && c.dailySent != null ? `, Telegram ${c.dailySent ? 'zugestellt' : 'nicht zugestellt'}` : ''}`, `Letztes Abend-Update: ${c.eveDay || 'noch keins'}${c.eveDay && c.eveSent != null ? `, Telegram ${c.eveSent ? 'zugestellt' : 'nicht zugestellt'}` : ''}`,
      (() => { const a = alteDaten(c, Date.now()), z = zustand(st && st.t, hit.chk, Date.now()); return `Zustand: ${z.ok ? 'alles läuft' : z.why.join(', ')}${a.length ? `, ältere Daten: ${a.map(([n, h]) => `${n} (${h} Std.)`).join(', ')}` : ''}. Letzte Sicherung: ${c.bkDay || 'noch keine'}`; })(),
      `Telegram: ${hook && hook.ok ? `antwortet sofort, seit ${at(hook.since)}, geprüft ${at(hook.t)}${hook.err ? `, letzter Fehler: ${hook.err}` : ''}` : `fragt alle 15 Minuten nach${hook && hook.err ? ` (${hook.err})` : ''}`}`,
      `OKX: ${c.okx ? c.okx.on ? c.okx.err ? `Zugang da, Fehler: ${c.okx.err}` : `Bestände gelesen ${at(c.okx.t)}, ${/trade|withdraw/.test(c.okx.perm || '') ? 'ACHTUNG: Zugang darf mehr als lesen' : 'nur Leserecht'}` : c.okx.err ? `nicht erreichbar (${c.okx.err})` : `erreichbar ${at(c.okx.t)}, noch kein Zugang hinterlegt` : 'noch nicht geprüft'}`,
      `Flash-Crash-Wache: ${hit.chk ? `läuft jede Minute, Stand ${at(hit.chk)}, Kurse von ${hit.src}${hit.two != null ? `, bestätigt durch Coinbase (${MR.sg(hit.two * 100, 2)} %)` : 'two' in hit ? ', zweite Börse antwortet nicht' : ''}` : 'noch nicht gestartet'}${cr && cr.R && cr.R.BTC ? `, erster Kaufkurs für Bitcoin ${MR.pxT(MR.crashLevels('BTC', cr.R.BTC).lv[0])}` : ''}`,
      (() => { const m = c.macro, x = m && m.items.find(x => x.id === 'SP500'); return `Wirtschaftsdaten: ${m ? `${at(m.t)}, ${m.items.length} von ${FRED.length}${x ? `, S&P 500 ${de(x.v, 0)} vom ${x.d}${x.src ? ` (${x.src})` : ''}` : ''}${m.bad && m.bad.length ? `, Fehler: ${m.bad.slice(0, 6).join('; ')}` : ''}${c.cpiErr ? `, Inflation: ${c.cpiErr}` : ''}. ${mk}` : 'noch keine'}`; })(),
      `Geld-Rotation: ${c.rot ? `Wochenstand ${viennaParts(c.rot.w).label}, ` + MR.rotPlan(c.rot.st, c.rot.zone, null).rows.map(x => x.nodata ? `${x.name} ohne Kurs` : `${x.name} ${MR.sg(x.dist * 100, 1)} % zur 200-Tage-Linie (${x.on === 1 ? 'an' : x.on ? 'halb, Kaufzone' : 'aus'})`).join(', ') : 'noch nicht gerechnet'}`,
      (() => { const a = c.alt, P = a && MR.altPlan(a.c, null); return `Chancen-Topf: ${P ? `${at(a.t)}, ${P.n} von ${MR.ALT.A.length} Coins, ${P.open ? 'offen' : 'zu'} (Bitcoin ${MR.sg(P.btc.dist * 100, 1)} % zur 100-Tage-Linie)${P.cand.length ? `, Ausbruch: ${P.cand.map(x => x.s).join(', ')}` : ''}, stärkstes Thema ${P.themes[0].name}` : 'noch nicht gerechnet'}`; })(),
      `Aktien: ${c.stk ? `${at(c.stk.t)}, ${Object.keys(c.stk.res).length} von ${Object.keys(MR.AKTIEN).length}, vorne ${MR.maerkte({ stk: c.stk }, Date.now()).A.top.map(x => `${x.n} ${MR.sg(x.r * 100, 0)} % (${x.d})`).join(', ') || 'keine im Aufwärtstrend'}` : 'noch nicht geladen'}`,
      `Trading-Bot (Spielgeld): ${bot ? `läuft seit ${at(bot.t0)}, letzter Schritt ${at(bot.t)}, geprüfter Tag ${bot.day ? new Date(bot.day * 864e5).toISOString().slice(0, 10) : 'noch keiner'}, ${Object.keys(bot.pos).length} offene und ${bot.n} abgeschlossene Trades` : 'noch nicht gestartet'}`];
    return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...cors(env) } });
  }
  // Für die Wache außerhalb: 200 = alles läuft, 503 = etwas steht. Nur Zeiten, nichts Persönliches
  if (path === '/health' && req.method === 'GET') { const now = Date.now(), [x, hit] = await Promise.all([env.KV.get('state').catch(() => null), kvGet(env, 'crashHit', {})]), m = /^\{"t":(\d+)/.exec(x || ''), z = zustand(m && +m[1], hit.chk, now); return new Response(JSON.stringify({ ...z, version: VERSION }), { status: z.ok ? 200 : 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } }); }
  if (path === '/widget' && req.method === 'GET') return new Response(JSON.stringify(await widgetData(env, Date.now())), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=120', 'Access-Control-Allow-Origin': '*' } });
  if (!path.startsWith('/api/')) return json(env, { error: 'Nicht gefunden' }, 404);
  if (!env.SYNC_KEY) return json(env, { error: 'Auf dem Server ist noch kein SYNC_KEY hinterlegt.' }, 503);
  if (!authorized(req, env)) return json(env, { error: 'Falscher Schlüssel.' }, 401);
  spaeter(merkAdresse(env, url));
  const tg = await kvGet(env, 'tg', { owner: null, offset: 0 });
  if (path === '/api/state' && req.method === 'GET') {
    const [settings, state, log, fc, cr, hit] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'state', null), kvGet(env, 'log', []), kvGet(env, 'fc', null), kvGet(env, 'crash', null), kvGet(env, 'crashHit', {})]);
    return json(env, { settings: settings ? cleanSettings(settings) : null, state, log, fc: fc ? { n: fc.n, k: fc.k, days: fc.days.slice(0, 14) } : null, crash: cr && cr.R ? { R: cr.R, t: cr.t, hit: Object.fromEntries(MR.LT.filter(a => hit[a.sym]).map(a => [a.sym, hit[a.sym]])), log: (hit.log || []).slice(0, 12), chk: hit.chk || null } : null, al: hit.al || {}, okx: okxState((await kvGet(env, 'cache', {})).okx, env), telegram: { token: !!env.TELEGRAM_TOKEN, direkt: !!(await kvGet(env, 'hook', {})).ok, bot: tg.bot || null, owner: tg.owner ? tg.owner.name : null } });
  }
  // Bestände bei OKX sofort lesen (Knopf „Jetzt prüfen“)
  if (path === '/api/okx' && req.method === 'POST') {
    if (!okxDa(env)) return json(env, { okx: okxState(null, env) });
    const cache = await kvGet(env, 'cache', {}), now = Date.now(); try { cache.okx = { ...(await okxTask(env, cache.okx && cache.okx.host)), on: true, v: now, t: now }; } catch (e) { cache.okx = { ...(cache.okx || {}), on: true, v: now, err: e.message.replace(/https?:\S+/g, '') }; }
    await kvPut(env, 'cache', cache); return json(env, { okx: okxState(cache.okx, env) });
  }
  // Sicherungen: Liste, jetzt sichern, eine laden, eine zurückholen
  if (path === '/api/backup' && req.method === 'GET') return json(env, { list: await bkList(env) });
  if (path === '/api/backup' && req.method === 'POST') { const now = Date.now(), old = await kvFresh(env, 'settings', null); if (!old) return json(env, { error: 'Es ist noch nichts gespeichert.' }, 404); await bkMake(env, now, bkName(now), 35, cleanSettings(old)); return json(env, { ok: true, t: now }); }
  if (path === '/api/backup/restore' && req.method === 'POST') {
    let q; try { q = await req.json(); } catch (e) { return json(env, { error: 'Ungültige Daten' }, 400); } const id = String((q && q.id) || ''), datei = !!(q && q.data); if (!datei && !/^[a-z0-9:.T-]{8,40}$/i.test(id)) return json(env, { error: 'Diese Sicherung gibt es nicht.' }, 404);
    const b = datei ? q.data : await kvGet(env, 'bk:' + id, null), now = Date.now(); if (!MR.bkInfo(b)) return json(env, { error: 'Diese Sicherung gibt es nicht mehr.' }, 404);
    // Den jetzigen Stand vorher sichern, damit man wieder zurückkann. Bot, Protokoll und Verlauf bleiben, wie sie sind, außer sie fehlen
    const old = await kvFresh(env, 'settings', null); if (old) await bkMake(env, now, bkName(now, true), 35, cleanSettings(old)); const s = cleanSettings(b.settings); s.updated = Math.max(now, (+(old && old.updated) || 0) + 1); await kvPut(env, 'settings', s);
    const da = await Promise.all(BK.slice(1).map(k => env.KV.get(k))); for (const [i, k] of BK.slice(1).entries()) if ((!da[i] || da[i] === '[]') && b[k] && typeof b[k] === 'object' && Array.isArray(b[k]) === ['hist', 'log'].includes(k)) await kvPut(env, k, b[k]);
    return json(env, { settings: s, t: b.t });
  }
  if (path.startsWith('/api/backup/') && req.method === 'GET') { const id = decodeURIComponent(path.slice(12)), x = id === 'jetzt' ? await bkText(env, Date.now()) : /^[a-z0-9:.T-]{8,40}$/i.test(id) ? await env.KV.get('bk:' + id) : null; return x ? new Response(x, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(env) } }) : json(env, { error: 'Diese Sicherung gibt es nicht.' }, 404); }
  if (path === '/api/hist' && req.method === 'GET') return json(env, { hist: await kvGet(env, 'hist', []) });
  if (path === '/api/settings' && req.method === 'PUT') {
    let body; try { body = await req.json(); } catch (e) { return json(env, { error: 'Ungültige Daten' }, 400); }
    const old = await kvGet(env, 'settings', null);
    const inS = (body && body.settings) || {};
    for (const k of KEEP) if (inS[k] === undefined && old && old[k] !== undefined) inS[k] = old[k]; // ältere App-Version auf einem anderen Gerät: nichts löschen, was sie nicht kennt
    const s = cleanSettings(inS);
    // Mit base (letzter gemeinsamer Stand) führt die App selbst zusammen, wenn inzwischen jemand anderes gespeichert hat. Ohne base (ältere App) zählt der neuere Stand
    if (body.base != null) { if (old && +old.updated > +body.base) return json(env, { settings: cleanSettings(old), kept: 'merge' }); s.updated = Math.max(Date.now(), old ? +old.updated + 1 : 0); }
    else if (old && +old.updated > s.updated) return json(env, { settings: cleanSettings(old), kept: 'server' });
    s.updated = s.updated || Date.now();
    await kvPut(env, 'settings', s);
    return json(env, { settings: s });
  }
  if (path === '/api/run' && req.method === 'POST') {
    try { const state = await run(env, Date.now(), ctx); return json(env, { state }); } catch (e) { return json(env, { error: e.message }, 500); }
  }
  if (path === '/api/telegram/test' && req.method === 'POST') {
    if (!env.TELEGRAM_TOKEN) return json(env, { error: 'Auf dem Server ist noch kein TELEGRAM_TOKEN hinterlegt.' }, 400);
    const B = budget(12);
    try { if (!(await kvGet(env, 'hook', {})).ok) { const r = await tgPoll(B, env, tg, Date.now()); if (r.changed) await kvPut(env, 'tg', tg); } } catch (e) { return json(env, { error: 'Telegram nicht erreichbar: ' + e.message }, 502); }
    if (!tg.owner) return json(env, { error: `Noch nicht verbunden. Schreib deinem Bot${tg.bot ? ' @' + tg.bot : ''} in Telegram „/start“ und versuch es dann noch einmal.`, bot: tg.bot || null }, 409);
    const ok = await tgSend(B, env, tg.owner.id, '✅ Testnachricht von Market Radar. Die Verbindung funktioniert.');
    return json(env, ok ? { ok: true, owner: tg.owner.name, bot: tg.bot } : { error: 'Senden fehlgeschlagen.' }, ok ? 200 : 502);
  }
  // Probe-Alarm: So sieht die Nachricht im Ernstfall aus
  if (path === '/api/crash/test' && req.method === 'POST') {
    if (!tg.owner) return json(env, { error: 'Telegram ist noch nicht verbunden.' }, 409);
    const [settings, cr, cache] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'crash', null), kvGet(env, 'cache', {})]), st = cleanSettings(settings), B = budget(10), q = await quotes(B, crashSyms(st)), R = cr && cr.R && cr.R.BTC ? cr.R : q.BTC > 0 ? crashRefs(null, Object.fromEntries(crashSyms(st).filter(s => q[s] > 0).map(s => [s, q[s]])), 0, null).R : null;
    if (!R) return json(env, { error: 'Gerade sind keine Kurse erreichbar. Versuch es in einer Minute noch einmal.' }, 502);
    const ok = await tgSend(B, env, tg.owner.id, crashText({ kind: 'buy', probe: true, fresh: [{ s: 'BTC', n: 1, was: 0, wide: true }], q: { ...q, BTC: MR.crashLevels('BTC', R.BTC).lv[0] * 0.998 }, R, st, cache, env, now: Date.now() }));
    return json(env, ok ? { ok: true } : { error: 'Senden fehlgeschlagen.' }, ok ? 200 : 502);
  }
  if (path === '/api/telegram/reset' && req.method === 'POST') {
    tg.owner = null; await kvPut(env, 'tg', tg);
    return json(env, { ok: true });
  }
  if (path === '/api/log/clear' && req.method === 'POST') { await kvPut(env, 'log', []); return json(env, { ok: true }); }
  return json(env, { error: 'Nicht gefunden' }, 404);
}

export default {
  fetch: (req, env, ctx) => handle(req, env, ctx).catch(e => json(env, { error: 'Serverfehler: ' + e.message }, 500)),
  // Jede Minute die Flash-Crash-Wache, alle 15 Minuten der große Durchlauf
  scheduled: (ev, env, ctx) => { ctx.waitUntil((ev.cron === '* * * * *' ? watch(env, ev.scheduledTime || Date.now()) : run(env, ev.scheduledTime || Date.now(), ctx)).catch(e => console.log('Durchlauf fehlgeschlagen', e && e.stack))); }
};
// Noch einmal aufwärmen, jetzt mit den Funktionen von oben: Die Wache läuft jede Minute und soll fast keine Rechenzeit brauchen
{
  { const h = cleanSettings({ hv: [{ id: 'a', d: '2026-12-01', a: 5, k: -1, c: 'Essen' }], hf: [{ id: 'b', n: 'x', a: 5 }], hh: { lim: 5, g: { a: 5 } }, todo: [{ id: 'c', n: 'x', d: '2026-12-01', r: 'w' }, { id: 'd', n: 'y', x: 5 }] }); for (let j = 0; j < 3; j++) { MR.hhView(h, 1798e9); MR.hhRoll(h, 1798e9); MR.todoHeute(h.todo, 1798e9); MR.liesGeld('12,50 Essen gestern', 1798e9); MR.liesAufgabe('Aufgabe x jeden Montag', 1798e9); } hausText(h, 1798e9); todoText(h, 1798e9); }
  viennaParts(0); const st = cleanSettings({ cur: 'EUR', spot: { v: 2, method: 'zone', w: { BTC: 70, ETH: 10, SOL: 10, XRP: 10 }, crash: 300 } }), R = { BTC: 5e4, ETH: 2e3, SOL: 100, XRP: 1 }, q = { BTC: 42e3, ETH: 1500, SOL: 70, XRP: 0.7, EUR: 1.1 }, o = { q, R, st, cache: {}, env: { APP_URL: '' }, now: 0 };
  crashText({ ...o, kind: 'buy', fresh: [{ s: 'BTC', n: 1, was: 0, wide: true }] }); crashText({ ...o, kind: 'pre', fresh: [] }); crashRefs(null, q, 0, null);
}
export { run, watch, okxTask, okxSign, hookSecret, tgText, dayKb, tradeKb, crashText, handle, tipsCpi, cpiText, cpiTask, parseRss, parseFred, cleanSettings, klines, coinTask, ltTask, dailyText, eveText, maerkte, aktienTask, loadMacro, botTick, botText };
