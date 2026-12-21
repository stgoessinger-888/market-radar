// Market Radar – Server bei Cloudflare.
// Läuft alle 15 Minuten: Kurse prüfen, Signale protokollieren und auswerten,
// Hinweise und Morgenbericht per Telegram senden, Wirtschaftsdaten sammeln.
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
}

const BIN = 'https://data-api.binance.vision/api/v3';
const KRAKEN_PAIR = { BTC: 'XBTUSD', ETH: 'ETHUSD', SOL: 'SOLUSD', XRP: 'XRPUSD', DOGE: 'XDGUSD', ADA: 'ADAUSD', LINK: 'LINKUSD', PAXG: 'PAXGUSD', AVAX: 'AVAXUSD', DOT: 'DOTUSD', LTC: 'LTCUSD', TRX: 'TRXUSD', SUI: 'SUIUSD', TON: 'TONUSD' };
const KRAKEN_MIN = { '15m': 15, '1h': 60, '4h': 240, '1d': 1440, '1w': 10080 };
const TFL = { '15m': '15 Min.', '1h': '1 Std.', '4h': '4 Std.', '1d': 'Tag', '1w': 'Woche' };
const HTF = { '15m': ['1h', '4h'], '1h': ['4h', '1d'], '4h': ['1d', '1w'], '1d': ['1w'] };
const HTF_TTL = { '1h': 15, '4h': 30, '1d': 120, '1w': 720 }; // Minuten
const TFMS = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5 };
const HOLD = { '15m': 96, '1h': 72, '4h': 42, '1d': 30 };
const DEFAULTS = {
  wl: ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'ADA', 'LINK', 'PAXG'], tf: '1h', thr: 70, minCrv: 1.5, pos: {},
  acct: { acc: 1000, risk: 1, lev: 1 }, notify: { signals: true, events: true, news: true, report: true, reportHour: 8, results: true, lt: true }, updated: 0
};
const FEEDS = [
  { n: 'Cointelegraph', u: 'https://cointelegraph.com/rss' },
  { n: 'CoinDesk', u: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { n: 'BTC-ECHO', u: 'https://www.btc-echo.de/feed/' },
  { n: 'Tagesschau Wirtschaft', u: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml' },
  { n: 'Federal Reserve', u: 'https://www.federalreserve.gov/feeds/press_monetary.xml' }
];
// Wirtschaftsdaten der US-Notenbank St. Louis (FRED), frei abrufbar ohne Schlüssel
const FRED = [
  { id: 'DGS10', name: 'US-Rendite 10 Jahre', unit: '%', mode: 'diff' },
  { id: 'DFF', name: 'US-Leitzins (effektiv)', unit: '%', mode: 'diff' },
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
async function kvPut(env, key, val) { await env.KV.put(key, JSON.stringify(val)); }

// ---------- Kursdaten: Binance, ersatzweise Kraken ----------
async function klines(B, cache, sym, tf, limit, since) {
  const tryBinance = cache.src !== 'kraken' || (cache.srcT && Date.now() - cache.srcT > 6 * 3600e3);
  if (tryBinance) {
    try {
      const url = `${BIN}/klines?symbol=${sym}USDT&interval=${tf}&limit=${limit}` + (since ? `&startTime=${since}` : '');
      const raw = await B.json(url);
      cache.src = 'binance';
      return raw.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
    } catch (e) {
      if (e.status === 451 || e.status === 403) { cache.src = 'kraken'; cache.srcT = Date.now(); }
      else if (!KRAKEN_PAIR[sym]) throw e;
    }
  }
  const pair = KRAKEN_PAIR[sym];
  if (!pair) throw new Error(`${sym} gibt es bei Kraken nicht`);
  const j = await B.json(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${KRAKEN_MIN[tf]}` + (since ? `&since=${Math.floor(since / 1000)}` : ''));
  if (j.error && j.error.length) throw new Error(j.error.join(', '));
  const rows = Object.entries(j.result || {}).find(([k, v]) => k !== 'last' && Array.isArray(v));
  if (!rows) throw new Error('Kraken: keine Kerzen');
  return rows[1].slice(-limit).map(r => ({ t: r[0] * 1000, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] }));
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
// ---------- Wirtschaftsdaten (FRED) ----------
function parseFred(csv, mode) {
  const rows = csv.trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && r[1] !== '.' && isFinite(+r[1])).map(r => ({ d: r[0], v: +r[1] }));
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
async function loadMacro(B, now, old) {
  const cosd = new Date(now - 420 * 864e5).toISOString().slice(0, 10);
  const res = await Promise.all(FRED.map(f => B.text(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${f.id}&cosd=${cosd}`, {}, 12000)
    .then(csv => ({ ...f, ...parseFred(csv, f.mode) })).catch(() => (old && old.items || []).find(x => x.id === f.id) || null)));
  return { t: now, items: res.filter(Boolean) };
}

// ---------- Telegram ----------
async function tgSend(B, env, chat, text) {
  if (!env.TELEGRAM_TOKEN || !chat) return false;
  try {
    const j = await B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    return !!j.ok;
  } catch (e) { return false; }
}
async function tgPoll(B, env, tg, state) {
  if (!env.TELEGRAM_TOKEN) return { changed: false, error: 'Kein Telegram-Schlüssel hinterlegt' };
  let changed = false;
  const j = await B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/getUpdates?offset=${(tg.offset || 0) + 1}&timeout=0&allowed_updates=%5B%22message%22%5D`);
  if (!tg.bot) { try { const me = await B.json(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/getMe`); tg.bot = me.result && me.result.username; changed = true; } catch (e) {} }
  for (const u of j.result || []) {
    tg.offset = Math.max(tg.offset || 0, u.update_id); changed = true;
    const m = u.message; if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') continue;
    const cmd = m.text.trim().split(/\s+/)[0].toLowerCase().replace(/@.*$/, '');
    const name = [m.from && m.from.first_name, m.from && m.from.last_name].filter(Boolean).join(' ') || 'du';
    if (!tg.owner && cmd === '/start') {
      tg.owner = { id: m.chat.id, name, since: Date.now() };
      await tgSend(B, env, m.chat.id, `👋 Hallo ${esc(name)}, Market Radar ist jetzt mit deinem Telegram verbunden.\n\nDu bekommst hier neue Signale, Hinweise vor wichtigen US-Terminen, Risikomeldungen und morgens einen kurzen Marktbericht.\n\nBefehle: /status für die aktuelle Lage, /hilfe für Erklärungen.`);
      continue;
    }
    if (!tg.owner || m.chat.id !== tg.owner.id) { await tgSend(B, env, m.chat.id, 'Dieser Bot ist privat.'); continue; }
    if (cmd === '/status' || cmd === '/start') await tgSend(B, env, m.chat.id, state ? statusText(state, env) : 'Noch keine Daten. Der erste Durchlauf kommt in den nächsten 15 Minuten.');
    else await tgSend(B, env, m.chat.id, helpText());
  }
  return { changed };
}
const ICON = { long: '🟢', short: '🔴', exit: '🟠', hold: '🔵', wait: '🟡', pause: '⛔', nodata: '⚪' };
function statusText(st, env) {
  const p = viennaParts(st.t);
  const lines = [`📊 <b>Market Radar · ${p.label} ${p.time}</b>`, `Marktlage: <b>${st.market.score == null ? '–' : st.market.score}/100</b> · ${esc(st.market.verdict)}`, ''];
  for (const b of st.market.bullets.slice(0, 7)) lines.push('• ' + esc(b.text));
  lines.push('');
  for (const r of st.coins) if (r.code) lines.push(`${ICON[r.code] || '•'} ${esc(r.name)}: ${esc(r.label)}${r.total != null ? ` (${r.total})` : ''} · ${usd(r.price)}`);
  if (st.strat) lines.push('', `Strategie: ${esc(st.strat)} · ${TFL[st.tf]}-Kerzen`);
  if (st.amp && st.amp.list && st.amp.list.length) lines.push('', '🚦 Ampel (Spot): ' + st.amp.list.map(a => `${a.state === 1 ? '🟢' : '🔴'} ${esc(MR.ltAsset(a.sym).name)} ${esc(a.label)}`).join(' · '));
  if (st.macro && st.macro.length) { lines.push(''); lines.push(st.macro.slice(0, 5).map(m => `${esc(m.name)} ${de(m.v, m.unit === '%' ? 2 : m.v >= 1000 ? 0 : 1)}${m.unit === '%' ? ' %' : ''}`).join(' · ')); }
  lines.push('', `<a href="${esc(env.APP_URL)}">App öffnen</a>`);
  return lines.join('\n');
}
function helpText() {
  return ['ℹ️ <b>So funktioniert Market Radar</b>', '',
    '🟢 Long prüfen / 🔴 Short prüfen: Der Score liegt über deiner Schwelle und das Chance-Risiko passt. Einstieg, Stop und Ziel selbst prüfen.',
    '🟢 Kauf prüfen: dasselbe im Spot-Modus, nur Käufe ohne Hebel.',
    '🟠 Ausstieg prüfen / Verkauf prüfen: Der Trend dreht gegen deine eingetragene Position.',
    '📅 Langfrist-Check: am Monatsanfang die Trendregel für deine Spot-Werte.',
    '⛔ Heute nicht traden: US-Termin, Risikomeldung oder extreme Schwankung.',
    '', 'Ergebnisse in R: 1 R ist das Risiko bis zum Stop. +2 R = doppelt so viel gewonnen wie riskiert.',
    '', '/status – aktuelle Lage', '/hilfe – diese Erklärung', '', 'Keine Anlageberatung.'].join('\n');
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
async function ltOne(sym, now, src) {
  const B = budget(4), a = MR.ltAsset(sym), base = a.fut ? 'https://fapi.binance.com/fapi/v1/klines' : `${BIN}/klines`, out = {};
  let months = null, days = null;
  if (a.fut || src !== 'kraken') {
    try {
      const [m, d] = await Promise.all([B.json(`${base}?symbol=${a.pair}&interval=1M&limit=60`), B.json(`${base}?symbol=${a.pair}&interval=1d&limit=1000`)]);
      months = MR.ltMonths(m, now); days = d.map(r => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
    } catch (e) { if (a.fut) throw e; }
  }
  if (!days) { days = await klines(B, { src: 'kraken', srcT: Date.now() }, a.pair.replace(/USDT$/, ''), '1d', 720); months = MR.ltFromDaily(days, now); }
  const st = MR.ltState(months);
  out.lt = st.error ? { error: st.error } : { trend: st.trend, flip: st.flip, since: st.since, s10: st.s10, close: st.close, closeT: st.closeT, price: st.price, liveSide: st.liveSide, maxDD: st.maxDD };
  if (days.length >= 260) {
    const P = MR.ratePrep(days, { months, crypto: a.kind === 'Krypto', pi: sym === 'BTC', sym }), n = days.length, L = MR.rateAt(P, n - 1, {}, true);
    out.amp = { live: { total: L.total, verdict: L.verdict, buy: L.buy, neutral: L.neutral, sell: L.sell }, state: MR.rateState(P, n - 2), price: days[n - 1].c };
  }
  return out;
}
async function ltTask(env, syms, now, src) {
  const out = {};
  for (const sym of syms) { try { out[sym] = await ltOne(sym, now, src); } catch (e) { out[sym] = { error: e.status === 451 || e.status === 403 ? 'Börse von hier nicht erreichbar' : e.message }; } }
  return out;
}
const ltRes = all => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v && v.lt ? v.lt : { error: (v && v.error) || 'keine Daten' }]));
function ltInfoOf(all) {
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { st: v && v.lt && !v.lt.error ? v.lt : { error: (v && (v.error || (v.lt && v.lt.error))) || 'keine Daten' }, price: v && ((v.lt && v.lt.price) || (v.amp && v.amp.price)), amp: v && v.amp ? { live: v.amp.live, state: v.amp.state } : undefined }]));
}
function ampText(flips, all, sp, env) {
  const DOT = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' }, info = ltInfoOf(all), V = MR.pfView(sp, info), lines = ['🚦 <b>Ampel-Wechsel</b>', ''];
  for (const f of flips) {
    const A = all[f.sym].amp, L = A.live, nm = MR.ltAsset(f.sym).name, it = V.items.find(x => x.sym === f.sym), inPlan = sp.w[f.sym] > 0;
    lines.push(`${A.state.state === 1 ? '🟢' : '🔴'} <b>${esc(nm)}</b>: jetzt ${A.state.state === 1 ? 'Kaufen' : 'Verkaufen'} · Note ${MR.sg(L.total, 2)} (${L.buy} Kaufen, ${L.neutral} Neutral, ${L.sell} Verkaufen)`);
    lines.push(`    → Ampel-Regel: ${A.state.state === 1 ? (inPlan ? 'wieder investieren, laut Plan kaufen' : 'investiert sein') : 'Bargeld halten, nichts nachkaufen'}${it && A.state.state === -1 ? `. Du hast ${esc(nm)} im Portfolio: Verkauf prüfen` : ''}.`);
  }
  const rest = Object.entries(all).filter(([k, v]) => v && v.amp && !flips.some(f => f.sym === k)).map(([k, v]) => `${DOT[v.amp.state.state === 1 ? 'green' : 'red']} ${esc(MR.ltAsset(k).name)}`);
  if (rest.length) lines.push('', 'Unverändert: ' + rest.join(' · '));
  lines.push('', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`);
  return lines.join('\n');
}
function ltText(res, sp, env, now) {
  const mon = new Date(now).toLocaleDateString('de-AT', { month: 'long', year: 'numeric', timeZone: 'Europe/Vienna' });
  const any = Object.values(res).map(x => x && x.lt).find(x => x && x.closeT), DOT = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚪' };
  const info = ltInfoOf(res);
  const lines = [`📅 <b>Langfrist-Check ${esc(mon)}</b>`];
  if (any) lines.push(`Monatsschluss ${esc(new Date(any.closeT).toLocaleDateString('de-AT', { month: 'long', timeZone: 'UTC' }))} gegen die 10-Monats-Linie.`);
  const T = MR.spotToday(sp, info, { now });
  if (T.rows.length) {
    lines.push('', `<b>Dein Plan (${esc(MR.LT_METHODS[T.method])})</b>`);
    for (const r of T.rows) {
      const L = r.light, what = L.reason === 'nodata' ? 'keine Daten' : r.now > 0.5 && r.toRes < 0.5 ? 'kaufen' : r.now > 0.5 ? 'nur einen Teil kaufen' : 'nichts kaufen, Geld zur Seite legen';
      lines.push(`${DOT[L.c] || '⚪'} ${esc(r.name)}: ${esc(L.label)}${res[r.sym] && res[r.sym].lt && res[r.sym].lt.flip && T.method !== 'amp' ? ' (NEU)' : ''} → ${what}`);
    }
  }
  const V = MR.pfView(sp, info);
  if (V.items.length) {
    lines.push('', '<b>Dein Portfolio</b>');
    const notGreen = V.items.filter(x => x.advice.c !== 'green');
    for (const x of notGreen) lines.push(`${DOT[x.advice.c] || '⚪'} ${esc(x.name)}: ${esc(x.advice.label)}`);
    const green = V.items.filter(x => x.advice.c === 'green');
    if (green.length) lines.push(`🟢 ${esc(green.map(x => x.name).join(', '))}: halten`);
  }
  lines.push('', 'Beträge und Details stehen in der App ganz oben bei der Ampel.', `<a href="${esc(env.APP_URL)}">App öffnen</a> · Keine Anlageberatung.`);
  return lines.join('\n');
}
export class Task extends WorkerEntrypoint {
  coin(a) { return coinTask(this.env, a); }
  news(f, now) { return newsTask(f, now); }
  macro(now, old) { return loadMacro(budget(10), now, old); }
  check(e, now, src) { return checkTask(e, now, src); }
  lt(syms, now, src) { return ltTask(this.env, syms, now, src); }
}

// ---------- Einstellungen ----------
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
  o.strat = MR.cleanStrat(o.strat);
  o.spot = MR.cleanSpot(o.spot);
  o.updated = +o.updated || 0;
  return o;
}

// ---------- Ein Durchlauf ----------
async function run(env, now = Date.now(), ctx = null) {
  const B = budget(48);
  // Teilaufgaben laufen als eigene Aufrufe (eigenes Rechenlimit); ohne ctx.exports direkt hier
  const T = ctx && ctx.exports && ctx.exports.Task;
  const task = async (name, ...args) => {
    if (B.n >= B.max) throw new Error('Anfrage-Limit dieses Durchlaufs erreicht');
    B.n++;
    if (T) return T[name](...args);
    return name === 'coin' ? coinTask(env, args[0]) : name === 'news' ? newsTask(args[0], args[1]) : name === 'macro' ? loadMacro(budget(10), args[0], args[1]) : name === 'lt' ? ltTask(env, args[0], args[1], args[2]) : checkTask(args[0], args[1], args[2]);
  };
  const [settings, cache, tg, prev, log] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'cache', {}), kvGet(env, 'tg', { owner: null, offset: 0 }), kvGet(env, 'state', null), kvGet(env, 'log', [])]);
  const st = cleanSettings(settings), errors = [];
  const N = st.notify;
  cache.htf = cache.htf || {}; cache.warned = cache.warned || {};

  // Telegram-Befehle
  let tgChanged = false;
  try { tgChanged = (await tgPoll(B, env, tg, prev)).changed; } catch (e) { errors.push('Telegram: ' + e.message); }
  const chat = tg.owner && tg.owner.id;

  // Stimmung (stündlich), Nachrichten (halbstündlich), Wirtschaftsdaten (alle 6 Std.)
  const side = [];
  if (!cache.fg || now - cache.fg.t > 3600e3) side.push(B.json('https://api.alternative.me/fng/?limit=1').then(j => { cache.fg = { t: now, value: +j.data[0].value, cls: j.data[0].value_classification }; }).catch(e => errors.push('Fear & Greed: ' + e.message)));
  if (!cache.macro || now - cache.macro.t > 6 * 3600e3) side.push(task('macro', now, cache.macro).then(m => { cache.macro = m; }).catch(e => errors.push('Wirtschaftsdaten: ' + e.message)));
  if (!cache.news || now - cache.news.t > 30 * 60e3) side.push(Promise.all(FEEDS.map(f => task('news', f, now).catch(() => null))).then(groups => {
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
  for (const r of coins) {
    if (r.code !== 'long' && r.code !== 'short') continue;
    const dir = r.code === 'long' ? 1 : -1;
    if (log.some(e => e.sym === r.sym && e.tf === st.tf && e.dir === dir && (e.status === 'offen' || now - e.t < 12 * 3600e3))) continue;
    const e = { id: now + '-' + r.sym, sym: r.sym, tf: st.tf, t: now, dir, entry: r.plan.entry, stop: r.plan.stop, stop0: r.plan.stop, target: r.plan.target, trail: r.plan.trail || null, atr: r.plan.atr || null, crv: r.plan.crv, score: r.total, status: 'offen', r: null, m24: null, src: 'server', spot: st.spot.on || undefined };
    log.unshift(e); fresh.push([e, r]);
  }
  if (log.length > 400) log.length = 400;

  // Offene Signale auswerten
  const done = []; let logChanged = fresh.length > 0;
  const todo = log.filter(x => x.status === 'offen' || (x.m24 == null && now - x.t > 24 * 3600e3 && now - x.t < 30 * 864e5)).slice(0, Math.max(0, Math.min(6, B.left() - 12)));
  await Promise.all(todo.map(async e => {
    try {
      const was = e.status, upd = await task('check', e, now, cache.src);
      Object.assign(e, upd); if (Object.keys(upd).length) logChanged = true;
      if (was === 'offen' && e.status !== 'offen') done.push(e);
    } catch (err) {}
  }));

  // Telegram-Hinweise
  const prevCodes = (prev && prev.codes) || {};
  if (chat) {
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
  for (const [k, t] of Object.entries(cache.warned)) if (now - t > 14 * 864e5) delete cache.warned[k];

  // Zustand für App und /status
  const state = {
    t: now, tf: st.tf, strat: MR.stratText(st.strat), src: cache.src || 'binance', budget: B.n, errors: errors.slice(0, 12),
    market: { score: mk.score, verdict: mk.verdict, line: mk.line, bullets: mk.bullets },
    coins: coins.map(c => ({ sym: c.sym, name: c.name, price: c.price, chg24: c.chg24, code: c.code, label: c.label, text: c.text, total: c.total, trend: c.trend })),
    codes: Object.fromEntries(coins.map(c => [c.sym, c.code])),
    macro: cache.macro ? cache.macro.items : [], fg: cache.fg || null, newsT: cache.news ? cache.news.t : null, amp: cache.amp || null
  };

  // Morgenbericht
  const vp = viennaParts(now);
  if (chat && N.report && vp.hour === N.reportHour && cache.reportDay !== vp.day) {
    cache.reportDay = vp.day;
    await tgSend(B, env, chat, reportText(state, env, log.filter(e => e.status === 'offen')));
  }
  // Langfrist: einmal am Tag ab der Uhrzeit des Morgenberichts (Ampel-Wechsel), am 1. bis 3. des Monats zusätzlich der Monatscheck
  const ym = vp.day.slice(0, 7), dom = +vp.day.slice(8, 10);
  const wantMonth = dom <= 3 && cache.ltMonth !== ym, wantDay = st.spot.method === 'amp' && cache.ampDay !== vp.day;
  if (chat && N.lt && vp.hour >= N.reportHour && (wantMonth || wantDay)) {
    const w = st.spot.w, plan = MR.LT.filter(a => w[a.sym] > 0).map(a => a.sym);
    const syms = [...new Set([...(plan.length ? plan : ['BTC', 'ETH', 'GOLD', 'SILVER']), ...st.spot.pf.map(e => e.sym)])].slice(0, 10).filter((_, i) => i < Math.max(0, B.left() - 4));
    if (syms.length) {
      const parts = await Promise.all(syms.map(sym => task('lt', [sym], now, cache.src).catch(e => ({ [sym]: { error: e.message } }))));
      const all = Object.assign({}, ...parts), okAll = Object.values(all).some(x => x && !x.error);
      if (okAll) {
        cache.ampDay = vp.day;
        const prevS = cache.ampState || {}, flips = [];
        for (const [sym, v] of Object.entries(all)) if (v && v.amp) { const s0 = prevS[sym]; if (s0 != null && s0 !== v.amp.state.state) flips.push({ sym }); prevS[sym] = v.amp.state.state; }
        cache.ampState = prevS;
        cache.amp = { t: now, list: Object.entries(all).filter(([, v]) => v && v.amp).map(([k, v]) => ({ sym: k, label: v.amp.live.verdict.label, state: v.amp.state.state })) };
        if (wantMonth) { cache.ltMonth = ym; await tgSend(B, env, chat, ltText(all, st.spot, env, now)); }
        else if (flips.length && st.spot.method === 'amp') await tgSend(B, env, chat, ampText(flips, all, st.spot, env));
      } else errors.push('Langfrist: keine Kurse erreichbar');
    }
  }

  const writes = [kvPut(env, 'state', state), kvPut(env, 'cache', cache)];
  if (logChanged) writes.push(kvPut(env, 'log', log));
  if (tgChanged) writes.push(kvPut(env, 'tg', tg));
  await Promise.all(writes);
  return state;
}

// ---------- Schnittstelle für die App ----------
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
async function handle(req, env, ctx) {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
  if (path === '/') return new Response('Market Radar Server läuft.', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...cors(env) } });
  if (!path.startsWith('/api/')) return json(env, { error: 'Nicht gefunden' }, 404);
  if (!env.SYNC_KEY) return json(env, { error: 'Auf dem Server ist noch kein SYNC_KEY hinterlegt.' }, 503);
  if (!authorized(req, env)) return json(env, { error: 'Falscher Schlüssel.' }, 401);
  const tg = await kvGet(env, 'tg', { owner: null, offset: 0 });
  if (path === '/api/state' && req.method === 'GET') {
    const [settings, state, log] = await Promise.all([kvGet(env, 'settings', null), kvGet(env, 'state', null), kvGet(env, 'log', [])]);
    return json(env, { settings: settings ? cleanSettings(settings) : null, state, log, telegram: { token: !!env.TELEGRAM_TOKEN, bot: tg.bot || null, owner: tg.owner ? tg.owner.name : null } });
  }
  if (path === '/api/settings' && req.method === 'PUT') {
    let body; try { body = await req.json(); } catch (e) { return json(env, { error: 'Ungültige Daten' }, 400); }
    const old = await kvGet(env, 'settings', null);
    const s = cleanSettings(body && body.settings);
    if (old && +old.updated > s.updated) return json(env, { settings: cleanSettings(old), kept: 'server' });
    s.updated = s.updated || Date.now();
    await kvPut(env, 'settings', s);
    return json(env, { settings: s });
  }
  if (path === '/api/run' && req.method === 'POST') {
    try { const state = await run(env, Date.now(), ctx); return json(env, { state }); } catch (e) { return json(env, { error: e.message }, 500); }
  }
  if (path === '/api/telegram/test' && req.method === 'POST') {
    if (!env.TELEGRAM_TOKEN) return json(env, { error: 'Auf dem Server ist noch kein TELEGRAM_TOKEN hinterlegt.' }, 400);
    const B = budget(5);
    try { const r = await tgPoll(B, env, tg, await kvGet(env, 'state', null)); if (r.changed) await kvPut(env, 'tg', tg); } catch (e) { return json(env, { error: 'Telegram nicht erreichbar: ' + e.message }, 502); }
    if (!tg.owner) return json(env, { error: `Noch nicht verbunden. Schreib deinem Bot${tg.bot ? ' @' + tg.bot : ''} in Telegram „/start“ und versuch es dann noch einmal.`, bot: tg.bot || null }, 409);
    const ok = await tgSend(B, env, tg.owner.id, '✅ Testnachricht von Market Radar. Die Verbindung funktioniert.');
    return json(env, ok ? { ok: true, owner: tg.owner.name, bot: tg.bot } : { error: 'Senden fehlgeschlagen.' }, ok ? 200 : 502);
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
  scheduled: (ev, env, ctx) => { ctx.waitUntil(run(env, ev.scheduledTime || Date.now(), ctx).catch(e => console.log('Durchlauf fehlgeschlagen', e && e.stack))); }
};
export { run, handle, parseRss, parseFred, cleanSettings, klines, coinTask, ltTask, ltText, ampText };
