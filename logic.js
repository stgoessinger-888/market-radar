// Market Radar – Rechenlogik (Indikatoren, Score, Entscheidungen, Backtest).
// Läuft im Browser und später auch auf dem Cloudflare-Server.
const MR = (() => {
  const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- Indikatoren ----------
  function ema(v, n) {
    const out = new Array(v.length).fill(null);
    if (v.length < n) return out;
    let e = avg(v.slice(0, n)); out[n - 1] = e;
    const k = 2 / (n + 1);
    for (let i = n; i < v.length; i++) { e = v[i] * k + e * (1 - k); out[i] = e; }
    return out;
  }
  function emaSparse(v, n) {
    const i0 = v.findIndex(x => x != null);
    if (i0 < 0) return v.map(() => null);
    return v.slice(0, i0).map(() => null).concat(ema(v.slice(i0), n));
  }
  function sma(v, n) {
    const out = new Array(v.length).fill(null); let s = 0;
    for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s / n; }
    return out;
  }
  function rsi(c, n = 14) {
    const out = new Array(c.length).fill(null);
    if (c.length <= n) return out;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
    g /= n; l /= n;
    const val = () => l === 0 ? 100 : 100 - 100 / (1 + g / l);
    out[n] = val();
    for (let i = n + 1; i < c.length; i++) {
      const d = c[i] - c[i - 1];
      g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n;
      out[i] = val();
    }
    return out;
  }
  function macd(c) {
    const a = ema(c, 12), b = ema(c, 26);
    const line = c.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null);
    const sig = emaSparse(line, 9);
    const hist = line.map((x, i) => x != null && sig[i] != null ? x - sig[i] : null);
    return { line, sig, hist };
  }
  function atr(h, l, c, n = 14) {
    const tr = c.map((_, i) => i === 0 ? h[0] - l[0] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
    const out = new Array(c.length).fill(null);
    if (c.length < n) return out;
    let a = avg(tr.slice(0, n)); out[n - 1] = a;
    for (let i = n; i < c.length; i++) { a = (a * (n - 1) + tr[i]) / n; out[i] = a; }
    return out;
  }
  // ADX mit +DI / −DI (Wilder): Trendstärke und -richtung
  function adx(h, l, c, n = 14) {
    const len = c.length, out = { adx: new Array(len).fill(null), pdi: new Array(len).fill(null), mdi: new Array(len).fill(null) };
    if (len < 2 * n + 1) return out;
    const TR = i => Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    const DM = i => { const up = h[i] - h[i - 1], dn = l[i - 1] - l[i]; return [up > dn && up > 0 ? up : 0, dn > up && dn > 0 ? dn : 0]; };
    let tr = 0, pdm = 0, mdm = 0;
    for (let i = 1; i <= n; i++) { tr += TR(i); const d = DM(i); pdm += d[0]; mdm += d[1]; }
    const dxs = []; let a = null;
    for (let i = n; i < len; i++) {
      if (i > n) { tr = tr - tr / n + TR(i); const d = DM(i); pdm = pdm - pdm / n + d[0]; mdm = mdm - mdm / n + d[1]; }
      const pdi = tr ? 100 * pdm / tr : 0, mdi = tr ? 100 * mdm / tr : 0;
      const dx = pdi + mdi ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0;
      out.pdi[i] = pdi; out.mdi[i] = mdi;
      if (a == null) { dxs.push(dx); if (dxs.length === n) { a = avg(dxs); out.adx[i] = a; } }
      else { a = (a * (n - 1) + dx) / n; out.adx[i] = a; }
    }
    return out;
  }
  // Wendepunkte (Swing-Hochs/-Tiefs) als Widerstände und Unterstützungen
  function levels(k, price, w = 5, end = k.length - 1) {
    const from = Math.max(w, end + 1 - 300), res = [], sup = [];
    for (let i = from; i <= end - w; i++) {
      let hi = true, lo = true;
      for (let j = i - w; j <= i + w; j++) { if (j === i) continue; if (k[j].h > k[i].h) hi = false; if (k[j].l < k[i].l) lo = false; }
      if (hi && k[i].h > price) res.push(k[i].h);
      if (lo && k[i].l < price) sup.push(k[i].l);
    }
    res.sort((a, b) => a - b); sup.sort((a, b) => b - a);
    return { res, sup };
  }
  // Trade-Vorschlag: Stop 1,5× ATR, Ziel am nächsten Widerstand/Unterstützung (sonst 2× Risiko)
  function plan(an, dir, o = {}) {
    const i = an.ind, d = dir === -1 ? -1 : 1, mult = o.stopAtr || 1.5;
    const entry = o.entry != null ? o.entry : i.price;
    const stop = o.stop != null ? o.stop : entry - d * mult * i.atr;
    const risk = Math.abs(entry - stop);
    if (o.trail) {
      // Kein festes Ziel: Der Stop wird mit dem Kurs nachgezogen (höchster bzw. tiefster Kurs − Vielfaches der ATR)
      const valid = risk > 0 && (d === 1 ? stop < entry : stop > entry);
      return { dir: d, entry, stop, target: null, risk, crv: null, auto: 'trail', trail: mult, atr: i.atr, valid };
    }
    let target = o.target, auto = 'manual';
    if (target == null) {
      const lv = d === 1 ? i.res : i.sup;
      const t = lv.find(x => (d === 1 ? x > entry : x < entry) && Math.abs(x - entry) > 0.25 * i.atr);
      if (t != null) { target = t; auto = 'level'; } else { target = entry + d * 2 * risk; auto = 'r2'; }
    }
    const valid = risk > 0 && (d === 1 ? stop < entry && target > entry : stop > entry && target < entry);
    return { dir: d, entry, stop, target, risk, crv: valid ? Math.abs(target - entry) / risk : null, auto, valid };
  }
  // Positionsgröße aus Konto, Risiko pro Trade und Hebel (alles in USD)
  function size(p, a) {
    const riskAmt = a.account * a.riskPct / 100, lev = Math.max(1, a.lev || 1);
    const qty = p.risk > 0 ? riskAmt / p.risk : 0, value = qty * p.entry, margin = value / lev;
    const liq = lev > 1 ? p.entry * (1 - p.dir * (1 / lev - 0.005)) : null;
    return {
      riskAmt, qty, value, margin, lev, liq, gain: qty * Math.abs(p.target - p.entry),
      tooBig: margin > a.account, stopBeyondLiq: liq != null && (p.dir === 1 ? p.stop <= liq : p.stop >= liq)
    };
  }

  const de = (x, d = 1) => Number(x).toLocaleString('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sg = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '−' : '±') + de(Math.abs(x), d);

  // ---------- Technische Analyse ----------
  // Alle Indikator-Reihen einmal berechnen (für die Live-Ansicht und den Backtest)
  function series(k) {
    const c = k.map(x => x.c), h = k.map(x => x.h), l = k.map(x => x.l), v = k.map(x => x.v);
    return { k, c, h, l, v, e20: ema(c, 20), e50: ema(c, 50), s200: sma(c, 200), r: rsi(c), m: macd(c), a: atr(h, l, c), x: adx(h, l, c) };
  }
  function analyze(k, opts = {}) {
    if (!k || k.length < 60) return { error: 'Zu wenige Kursdaten für die Indikatoren.' };
    return evalAt(series(k), k.length - 1, opts);
  }
  // Bewertung an Kerze i: i gilt als die laufende Kerze, Volumen nutzt die 3 Kerzen davor
  function evalAt(S, i, opts = {}) {
    if (i < 59) return { error: 'Zu wenige Kursdaten für die Indikatoren.' };
    const { k, c, h, l, v, e20, e50, s200, r, m, a, x } = S, n = i + 1, price = c[i];
    const ind = { price, ema20: e20[i], ema50: e50[i], sma200: s200[i], rsi: r[i], macd: m.line[i], macdSig: m.sig[i], hist: m.hist[i], histPrev: m.hist[i - 1], atr: a[i], adx: x.adx[i], pdi: x.pdi[i], mdi: x.mdi[i] };
    const lv = levels(k, price, 5, i); ind.res = lv.res; ind.sup = lv.sup;
    ind.atrPct = a[i] / price * 100;
    const ap = [];
    for (let j = Math.max(14, n - 100); j < n; j++) if (a[j] != null) ap.push(a[j] / c[j]);
    ap.sort((x, y) => x - y);
    ind.atrRatio = (a[i] / price) / (ap[Math.floor(ap.length / 2)] || (a[i] / price));
    // Volumen: letzte 3 abgeschlossene Kerzen gegen die 20 davor
    const vr = avg(v.slice(n - 4, n - 1)), vb = avg(v.slice(n - 24, n - 4));
    ind.volRatio = vb > 0 ? vr / vb : 1;
    ind.move3 = (c[n - 2] - c[n - 5]) / c[n - 5] * 100;
    const win = k.slice(Math.max(0, n - 50), n);
    ind.hi50 = Math.max(...win.map(x => x.h)); ind.lo50 = Math.min(...win.map(x => x.l));
    ind.funding = opts.funding;
    // Rücksetzer: Kerze berührt die EMA 20 und schließt wieder auf der Trendseite (live: letzte abgeschlossene Kerze)
    const j = opts.closed ? i : i - 1;
    ind.pb = l[j] <= e20[j] && c[j] > e20[j] && e20[j] > e50[j] ? 1 : h[j] >= e20[j] && c[j] < e20[j] && e20[j] < e50[j] ? -1 : 0;
    ind.pbLevel = e20[i];

    const sig = [];
    const add = (key, name, value, pts, max, text) => sig.push({ key, name, value, pts, max, text, dir: Math.sign(pts) });

    add('e20', 'EMA 20', ind.ema20, price > ind.ema20 ? 10 : -10, 10,
      price > ind.ema20 ? 'Kurs über EMA 20: kurzfristig haben die Käufer die Oberhand.' : 'Kurs unter EMA 20: kurzfristig drücken die Verkäufer.');
    add('e50', 'EMA 20 / EMA 50', ind.ema50, ind.ema20 > ind.ema50 ? 20 : -20, 20,
      ind.ema20 > ind.ema50 ? 'EMA 20 liegt über EMA 50: der mittelfristige Trend zeigt nach oben.' : 'EMA 20 liegt unter EMA 50: der mittelfristige Trend zeigt nach unten.');
    if (ind.sma200 == null) add('s200', 'SMA 200', null, 0, 0, 'Noch zu wenige Kerzen für die SMA 200.');
    else add('s200', 'SMA 200', ind.sma200, price > ind.sma200 ? 20 : -20, 20,
      price > ind.sma200 ? 'Kurs über SMA 200: der große Trend ist bullisch.' : 'Kurs unter SMA 200: der große Trend ist bärisch.');
    {
      const hh = ind.hist, hp = ind.histPrev; let p, t;
      if (hh >= 0 && hh >= hp) { p = 15; t = 'MACD über der Signallinie und der Schwung nimmt zu.'; }
      else if (hh >= 0) { p = 5; t = 'MACD noch positiv, aber der Aufwärtsschwung lässt nach.'; }
      else if (hh < hp) { p = -15; t = 'MACD unter der Signallinie und der Verkaufsdruck nimmt zu.'; }
      else { p = -5; t = 'MACD noch negativ, aber der Abwärtsschwung lässt nach.'; }
      add('macd', 'MACD', hh, p, 15, t);
    }
    {
      const x = ind.rsi; let p, t;
      if (x > 70) { p = 5; t = 'RSI über 70: überkauft. Starker Schwung, aber Rücksetzer werden wahrscheinlicher.'; }
      else if (x >= 55) { p = 15; t = 'RSI zwischen 55 und 70: gesunder Aufwärtsschwung.'; }
      else if (x >= 45) { p = 0; t = 'RSI um 50: kein Übergewicht von Käufern oder Verkäufern.'; }
      else if (x >= 30) { p = -15; t = 'RSI zwischen 30 und 45: die Verkäufer haben mehr Kraft.'; }
      else { p = -5; t = 'RSI unter 30: überverkauft. Starker Abverkauf, aber Erholungen werden wahrscheinlicher.'; }
      add('rsi', 'RSI (14)', x, p, 15, t);
    }
    if (ind.volRatio > 1.3 && Math.abs(ind.move3) > 0.2)
      add('vol', 'Volumen', ind.volRatio, 10 * Math.sign(ind.move3), 10,
        `Volumen ${de(ind.volRatio, 1)}× über dem Schnitt bestätigt die ${ind.move3 > 0 ? 'Aufwärts' : 'Abwärts'}bewegung.`);
    else add('vol', 'Volumen', ind.volRatio, 0, 10, `Volumen ${de(ind.volRatio, 1)}× vom Schnitt: keine besondere Bestätigung.`);
    if (typeof ind.funding === 'number' && isFinite(ind.funding)) {
      const f = ind.funding * 100; let p = 0, t = `Funding ${sg(f, 3)} %: normal, keine Seite ist überfüllt.`;
      if (f > 0.05) { p = -5; t = `Funding ${sg(f, 3)} %: sehr viele Long-Wetten. Gefahr, dass Longs ausgestoppt werden.`; }
      else if (f < -0.03) { p = 5; t = `Funding ${sg(f, 3)} %: viele Short-Wetten. Ein Short-Squeeze nach oben ist möglich.`; }
      add('fund', 'Funding Rate', f, p, 5, t);
    }

    const maxSum = sig.reduce((x, s) => x + s.max, 0);
    const bias = Math.round(sig.reduce((x, s) => x + s.pts, 0) / maxSum * 100);
    const dir = bias >= 25 ? 1 : bias <= -25 ? -1 : 0;
    let tech = Math.abs(bias); const adj = [];
    if (dir === 1 && ind.rsi > 70) { tech -= 15; adj.push('RSI überkauft −15'); }
    if (dir === -1 && ind.rsi < 30) { tech -= 15; adj.push('RSI überverkauft −15'); }
    if (ind.atrRatio > 2) { tech -= 20; adj.push('sehr hohe Schwankung −20'); }
    else if (ind.atrRatio < 0.5) { tech -= 10; adj.push('kaum Bewegung −10'); }
    if (dir !== 0 && ind.volRatio > 1.3 && Math.sign(ind.move3) === dir) { tech += 10; adj.push('Volumen bestätigt +10'); }
    else if (ind.volRatio < 0.72) { tech -= 10; adj.push('wenig Volumen −10'); }
    if (ind.adx != null) {
      if (ind.adx < 18) { tech -= 10; adj.push('schwacher Trend laut ADX −10'); }
      else if (ind.adx >= 25 && dir !== 0 && Math.sign(ind.pdi - ind.mdi) === dir) { tech += 5; adj.push('starker Trend laut ADX +5'); }
    }
    // Höhere Zeitrahmen: Bestätigung +5, Gegenrichtung −15
    const htf = (opts.htf || []).filter(t => t && t.dir != null);
    if (dir !== 0) for (const t of htf) {
      if (t.dir === dir) { tech += 5; adj.push(`${t.label} bestätigt +5`); }
      else if (t.dir === -dir) { tech -= 15; adj.push(`${t.label} dagegen −15`); }
    }
    tech = clamp(Math.round(tech), 0, 100);
    const mtfAll = [{ label: opts.label || 'Basis', bias, dir, base: true }, ...htf];

    return { bias, dir, tech, adj, sig, ind, mtfAll, htfTop: htf.length ? htf[htf.length - 1].dir : null, htfTopLabel: htf.length ? htf[htf.length - 1].label : null, series: { e20, e50, s200, rsi: r } };
  }

  // ---------- Nachrichten-Stimmung ----------
  const POS = ['surge', 'soar', 'rally', 'rallies', 'jump', 'gain', 'bull$', 'bulls$', 'bullish', 'record high', 'all-time high', 'approv', 'inflow', 'adopt', 'partnership', 'breakout', 'rebound', 'recover', 'upgrade', 'accumulat', 'climb', 'boost', 'steig', 'rekord', 'zufluss', 'zuflüsse', 'zulassung', 'genehmig', 'bullisch', 'erholung', 'erholt', 'anstieg', 'allzeithoch', 'gewinn', 'legt zu', 'plus$'];
  const NEG = ['crash', 'plunge', 'drop', 'fall', 'slip', 'slump', 'tumble', 'bear$', 'bears$', 'bearish', 'hack', 'exploit', 'attack', 'lawsuit', 'sue$', 'sues$', 'sued$', 'ban$', 'bans$', 'banned', 'outflow', 'liquidat', 'fraud', 'charge', 'sell-off', 'selloff', 'fear$', 'fears$', 'decline', 'recession', 'halt$', 'halts$', 'halted', 'loss', 'warn', 'collapse', 'fällt', 'absturz', 'stürzt', 'verlust', 'klage', 'verbot', 'abfluss', 'abflüsse', 'bärisch', 'einbruch', 'rückgang', 'rezession', 'angst', 'sinkt', 'minus', 'pleite', 'insolven', 'betrug'];
  const rx = w => { const whole = w.endsWith('$'), b = whole ? w.slice(0, -1) : w; return new RegExp('(^|[^a-zäöüß])' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (whole ? '(?![a-zäöüß])' : ''), 'i'); };
  const POSR = POS.map(rx), NEGR = NEG.map(rx);
  // Zweideutige Titel (Fragen, Verneinungen, Gerüchte) zählen neutral
  const AMBIG = /\?|(^|[^a-zäöüß])(jedoch|trotzdem|dennoch|aber|but|despite|nicht|kein|keine|keinen|dementiert|könnte|könnten|falls|wenn|could|may|might|would|if|not|no|denies|rumou?rs?|gerücht|gerüchte)(?![a-zäöüß])/i;
  // Schwere Risikomeldungen: blockieren neue Einstiege für 6 Stunden
  const SEVERE = /(^|[^a-zäöüß])(hack|hacks|hacked|hacker|exploit|exploited|bankruptcy|bankrupt|insolvenz|insolvent|gehackt|diebstahl|stolen|handelsstopp|depeg|depegged|trading halt|withdrawals? (suspended|halted|paused|frozen)|auszahlungen (gestoppt|eingefroren|ausgesetzt))(?![a-zäöüß])/i;
  // Allgemeine Krypto- oder Makro-Meldungen, die den ganzen Markt betreffen
  const CRYPTO = /crypto|krypto|stablecoin|digital asset|blockchain|binance|coinbase|kraken|(^|[^a-z])etfs?([^a-z]|$)/i;
  const MACRO = /federal reserve|(^|[^a-z])fed([^a-z]|$)|leitzins|fomc|inflation|(^|[^a-z])cpi([^a-z]|$)|arbeitsmarkt|nonfarm|zinsen|zinssenkung|zinserhöhung|rate cut|rate hike|us-zins|treasury|rezession|recession/i;
  function sentiment(text) {
    if (AMBIG.test(text)) return 0;
    const p = POSR.filter(r => r.test(text)).length, n = NEGR.filter(r => r.test(text)).length;
    return p > n ? 1 : n > p ? -1 : 0;
  }
  const severe = text => SEVERE.test(text) && !AMBIG.test(text);
  const hasKey = (text, keys) => keys.some(k => rx(k.length <= 4 ? k + '$' : k).test(text)); // kurze Kürzel nur als ganzes Wort
  function feat(it) {
    if (it.f) return it.f;
    const t = it.title;
    return (it.f = { c: CRYPTO.test(t), x: MACRO.test(t), m: Object.keys(KNOWN).filter(s => hasKey(t, KNOWN[s][1])), sev: severe(t) });
  }
  function newsFor(items, meta, now) {
    let w = 0, s = 0, pos = 0, neg = 0, n = 0, rel = 0, warn = null;
    const seen = new Set();
    for (const it of items) {
      const age = now - it.t;
      if (age > 48 * 3600e3 || age < -60e3) continue;
      const key = it.title.trim().toLowerCase();
      if (seen.has(key) || (it.link && seen.has(it.link))) continue;
      seen.add(key); if (it.link) seen.add(it.link);
      const t = it.title, f = feat(it), r = meta.sym && KNOWN[meta.sym] ? f.m.includes(meta.sym) : hasKey(t, meta.keys);
      const crypto = f.c, macro = f.x, other = f.m.some(x => x !== meta.sym);
      let sign = it.s;
      if (!r) {
        if (meta.crypto) { if (other || (!crypto && !macro)) continue; if (!crypto) sign = 0; }
        else { if (!macro) continue; sign = 0; }
      }
      const ww = (r ? 2 : 1) * (age < 6 * 3600e3 ? 2 : 1);
      n++; if (r) rel++; w += ww; s += ww * sign;
      if (sign > 0) pos++; if (sign < 0) neg++;
      if (!warn && age < 6 * 3600e3 && (r || crypto) && f.sev) warn = it;
    }
    return { sent: w ? s / w : 0, pos, neg, n, rel, warn };
  }

  // ---------- US-Wirtschaftskalender ----------
  function nthSunday(y, month, nth) { const f = new Date(Date.UTC(y, month - 1, 1)).getUTCDay(); return 1 + (7 - f) % 7 + 7 * (nth - 1); }
  function usDst(y, m, d) { const t = Date.UTC(y, m - 1, d); return t >= Date.UTC(y, 2, nthSunday(y, 3, 2)) && t < Date.UTC(y, 10, nthSunday(y, 11, 1)); }
  function et(ds, hh, mm) { const [y, m, d] = ds.split('-').map(Number); return Date.UTC(y, m - 1, d, hh + (usDst(y, m, d) ? 4 : 5), mm); }
  const CPI = ['2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'];
  const NFP = ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'];
  const FOMC = ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17'];
  // PCE-Inflation (Lieblingsmaß der Fed), oft zusammen mit dem BIP; Quelle: Terminplan des BEA
  const PCE = ['2026-12-23', '2027-01-28', '2027-02-25', '2027-03-31', '2027-04-29', '2027-05-27', '2027-06-25', '2027-07-29', '2027-08-25', '2027-09-30', '2027-10-28', '2027-11-24', '2027-12-22'];
  const EV_INFO = {
    pce: 'Inflationsmaß, auf das die Fed am meisten schaut, dazu oft Wirtschaftswachstum. Höher als erwartet ist kurzfristig oft schlecht für Krypto und Gold. Bewegt meist weniger als CPI oder Fed.',
    cpi: 'Verbraucherpreise. Höher als erwartet heißt meist länger hohe Zinsen und ist kurzfristig oft schlecht für Krypto und Gold.',
    nfp: 'Neue Jobs außerhalb der Landwirtschaft. In den Minuten nach der Veröffentlichung springen die Kurse oft stark.',
    fomc: 'Zinsentscheidung der US-Notenbank, eine halbe Stunde später Pressekonferenz. Der wichtigste Termin für alle Risiko-Anlagen.',
    fomcs: 'Sitzung zur langfristigen Geldpolitik-Strategie, laut Fed ohne Zinsentscheid. Kann trotzdem für Bewegung sorgen.'
  };
  function events() {
    return [
      ...CPI.map(d => ({ id: 'cpi' + d, type: 'cpi', name: 'US-Inflation (CPI)', t: et(d, 8, 30), impact: 'hoch' })),
      ...NFP.map(d => ({ id: 'nfp' + d, type: 'nfp', name: 'US-Arbeitsmarkt (NFP)', t: et(d, 8, 30), impact: 'hoch' })),
      ...PCE.map(d => ({ id: 'pce' + d, type: 'pce', name: 'US-Inflation (PCE)', t: et(d, 8, 30), impact: 'mittel' })),
      ...FOMC.map(d => ({ id: 'fomc' + d, type: 'fomc', name: 'Fed-Zinsentscheid', t: et(d, 14, 0), impact: 'hoch' })),
      { id: 'fomcs2027-10-27', type: 'fomcs', name: 'Fed-Strategiesitzung', t: et('2027-10-27', 14, 0), impact: 'mittel' }
    ].sort((a, b) => a.t - b.t);
  }
  function fmtIn(ms) {
    if (ms <= 0) { const m = Math.round(-ms / 60e3); return m < 1 ? 'gerade eben' : `vor ${m} Min.`; }
    const m = Math.round(ms / 60e3);
    if (m < 60) return `in ${m} Min.`;
    const h = Math.round(m / 60);
    if (h < 48) return `in ${h} Std.`;
    return `in ${Math.round(h / 24)} Tagen`;
  }
  function macro(evs, now) {
    let score = 100, block = false, blockEvent = null, soon = null;
    const up = evs.filter(e => e.t > now - 2 * 3600e3);
    for (const e of up) {
      if (e.impact !== 'hoch') continue;
      const h = (e.t - now) / 3600e3;
      if (h > -1 && h <= 2) { block = true; blockEvent = blockEvent || e; score = Math.min(score, 10); }
      else if (h > 2 && h <= 24) { score = Math.min(score, 40); soon = soon || e; }
      else if (h > 24 && h <= 48) { score = Math.min(score, 70); soon = soon || e; }
    }
    const next = up.find(e => e.impact === 'hoch' && e.t > now) || null;
    let why;
    if (block) why = `${blockEvent.name} ${fmtIn(blockEvent.t - now)}: in diesem Fenster springen die Kurse oft unberechenbar.`;
    else if (soon) why = `${soon.name} ${fmtIn(soon.t - now)}: erhöhte Vorsicht.`;
    else if (next) why = `Kein wichtiger US-Termin in den nächsten 48 Std. (nächster: ${next.name} ${fmtIn(next.t - now)}).`;
    else why = 'Keine Termine mehr hinterlegt: Kalender aktualisieren.';
    return { score, block, blockEvent, soon, next, up, why };
  }

  // ---------- Fear & Greed ----------
  function fgScore(v, dir) {
    if (v == null) return 50;
    if (dir === 1) return v >= 80 ? 25 : v >= 65 ? 45 : v >= 45 ? 65 : v >= 25 ? 70 : 55;
    if (dir === -1) return v <= 20 ? 25 : v <= 35 ? 45 : v <= 55 ? 65 : v <= 75 ? 70 : 60;
    return 50;
  }
  function fgWhy(v, dir) {
    if (v == null) return null;
    let s = `Wert ${v}. `;
    if (v <= 25) s += dir === 1 ? 'Panik: Erholungen sind möglich, aber Long gegen die Angst ist riskant.' : dir === -1 ? 'Panik ist schon groß: Short so spät birgt Gefahr eines Rückpralls.' : 'Panik im Markt.';
    else if (v >= 75) s += dir === 1 ? 'Gier ist hoch: Long-Einstieg spät, Rücksetzer-Gefahr.' : dir === -1 ? 'Überhitzter Markt: das stützt einen Short.' : 'Markt heiß gelaufen.';
    else s += 'Stimmung ohne Extrem: gute Basis.';
    return s;
  }

  // ---------- Strategie ----------
  // entry: 'score' = Einstieg, wenn der Score die Schwelle erreicht; 'pullback' = im Trend beim Rücksetzer zur EMA 20
  // stop: Abstand in ATR; exit: 'target' = festes Ziel, 'trail' = nachgezogener Stop
  // trend: nur mit dem übergeordneten Trend; adx: Mindest-Trendstärke; side: 'both' oder nur 'long'
  const DEF_STRAT = { entry: 'score', stop: 1.5, exit: 'target', trend: false, adx: 0, side: 'both' };
  function cleanStrat(st) {
    const o = { ...DEF_STRAT, ...(st || {}) };
    if (!['score', 'pullback'].includes(o.entry)) o.entry = 'score';
    o.stop = [1, 1.5, 2, 2.5, 3, 4].includes(+o.stop) ? +o.stop : 1.5;
    if (!['target', 'trail'].includes(o.exit)) o.exit = 'target';
    o.trend = !!o.trend; o.adx = [0, 15, 20, 25].includes(+o.adx) ? +o.adx : 0;
    if (!['both', 'long'].includes(o.side)) o.side = 'both';
    return o;
  }
  function stratText(st) {
    const o = cleanStrat(st);
    return [o.entry === 'pullback' ? 'Einstieg beim Rücksetzer' : 'Einstieg ab Score-Schwelle', `Stop ${de(o.stop, 1)}× ATR`, o.exit === 'trail' ? 'nachgezogener Stop' : 'festes Ziel',
      o.trend ? 'nur mit dem großen Trend' : null, o.adx ? `ADX ab ${o.adx}` : null, o.side === 'long' ? 'nur Long' : 'Long und Short'].filter(Boolean).join(' · ');
  }
  // Gemeinsame Einstiegsprüfung für App, Server und Backtest
  function entryCheck(an, total, st, thr, minCrv, pl) {
    const o = cleanStrat(st), dir = an.dir, i = an.ind;
    if (!dir) return { ok: false, why: 'trend' };
    if (o.side === 'long' && dir === -1) return { ok: false, why: 'side' };
    if (o.trend && an.htfTop != null && an.htfTop !== dir) return { ok: false, why: 'htf' };
    if (o.adx && !(i.adx >= o.adx)) return { ok: false, why: 'adx' };
    if (o.entry === 'pullback') { if (i.pb !== dir) return { ok: false, why: 'pb' }; if (total < 45) return { ok: false, why: 'low' }; }
    else if (total < thr) return { ok: false, why: 'score' };
    if (!pl.valid) return { ok: false, why: 'plan' };
    if (o.exit !== 'trail' && (pl.crv == null || pl.crv < minCrv)) return { ok: false, why: 'crv' };
    return { ok: true };
  }
  const px = v => v == null || !isFinite(v) ? '–' : de(v, v >= 1000 ? 0 : v >= 1 ? 2 : 4) + ' $';


  // ---------- Langfristig (Spot): Trendregel auf Monatsbasis ----------
  // Nur große Werte, keine Meme-Coins. Edelmetalle: Weltbank-Monatswerte, danach Binance (Gold = PAXG, Silber = XAGUSDT).
  const LT = [
    { sym: 'BTC', name: 'Bitcoin', pair: 'BTCUSDT', kind: 'Krypto' },
    { sym: 'ETH', name: 'Ethereum', pair: 'ETHUSDT', kind: 'Krypto' },
    { sym: 'SOL', name: 'Solana', pair: 'SOLUSDT', kind: 'Krypto' },
    { sym: 'XRP', name: 'XRP', pair: 'XRPUSDT', kind: 'Krypto' }
  ];
  // Weitere bekannte Werte (Portfolio, Trading), nicht im Spot-Plan
  const EXTRA = [
    { sym: 'BNB', name: 'BNB', pair: 'BNBUSDT', kind: 'Krypto' },
    { sym: 'GOLD', name: 'Gold', pair: 'PAXGUSDT', kind: 'Edelmetall', wb: 'gold', unit: 'Unzen' },
    { sym: 'SILVER', name: 'Silber', pair: 'XAGUSDT', fut: true, kind: 'Edelmetall', wb: 'silver', unit: 'Unzen' }
  ];
  const MEME = ['DOGE', 'SHIB', 'PEPE', 'BONK', 'WIF', 'FLOKI', 'BOME', 'MEME', 'TRUMP', 'MELANIA', 'PENGU', 'TURBO', 'NEIRO', 'BRETT', 'POPCAT', 'MOG', 'PNUT', 'ACT', 'DOGS', 'BABYDOGE', 'SPX', 'FARTCOIN', '1000SATS', 'PEOPLE', 'MEW', 'GOAT', 'BANANA', 'CHEEMS', 'BROCCOLI', 'TST', 'MUBARAK', 'LADYS', 'WOJAK', 'ELON', 'KISHU', 'SAMO', 'COQ', 'MYRO', 'SLERF', 'BOOK'];
  const isMeme = sym => MEME.includes(String(sym).toUpperCase().replace(/^1000+/, '').replace(/^1M/, '')) || MEME.includes(String(sym).toUpperCase());
  const mKey = t => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  // Binance-Monatskerzen (Rohformat) → [{t, p, h, done}]
  function ltMonths(raw, now) {
    return (raw || []).map(r => ({ t: +r[0], p: +r[4], h: +r[2], done: +r[6] < now }));
  }
  // Tageskerzen zu Monaten zusammenfassen (Server, Ersatzquelle)
  function ltFromDaily(k, now) {
    const out = [];
    for (const b of k) {
      const key = mKey(b.t), last = out[out.length - 1];
      if (last && last.key === key) { last.p = b.c; last.h = Math.max(last.h, b.h); }
      else out.push({ key, t: Date.UTC(Math.floor(key / 12), key % 12, 1), p: b.c, h: b.h });
    }
    out.forEach(m => { m.done = Date.UTC(Math.floor(m.key / 12), m.key % 12 + 1, 1) <= now; delete m.key; });
    return out;
  }
  // Weltbank-Monatswerte vor den ersten Binance-Monat setzen
  function ltMerge(wb, months) {
    if (!wb || !wb.start) return months;
    const [y, m] = wb.start.split('-').map(Number), first = months.length ? mKey(months[0].t) : Infinity, out = [];
    wb.p.forEach((p, i) => { const t = Date.UTC(y, m - 1 + i, 1); if (mKey(t) < first) out.push({ t, p, done: true, wb: true }); });
    return out.concat(months);
  }
  const avg10 = (p, i) => i >= 9 ? p.slice(i - 9, i + 1).reduce((a, b) => a + b, 0) / 10 : null;
  function ltState(series, live) {
    const done = series.filter(x => x.done), n = done.length;
    if (n < 11) return { error: 'Zu wenig Monatsdaten' };
    const p = done.map(x => x.p), up = i => p[i] > avg10(p, i) ? 1 : -1;
    const s10 = avg10(p, n - 1), trend = up(n - 1);
    let since = 1; for (let i = n - 2; i >= 9 && up(i) === trend; i--) since++;
    const cur = series[series.length - 1], price = live != null ? live : (cur && !cur.done ? cur.p : p[n - 1]);
    const ath = Math.max(price, ...series.map(x => x.h || x.p));
    let pk = 0, maxDD = 0; for (const v of p) { pk = Math.max(pk, v); maxDD = Math.max(maxDD, 1 - v / pk); }
    return { maxDD, trend, flip: up(n - 2) !== trend, since, sinceMax: since >= n - 10, s10, close: p[n - 1], closeT: done[n - 1].t, price,
      dist: price / s10 - 1, liveSide: price > s10 ? 1 : -1, ath, dd: price / ath - 1, mom12: n > 12 ? p[n - 1] / p[n - 13] - 1 : null, months: n };
  }
  function ltAdvice(st) {
    if (!st || st.error) return { code: 'nodata', label: 'Keine Daten', text: (st && st.error) || 'Kursdaten fehlen.' };
    const line = px(st.s10), mon = `${st.since}${st.sinceMax ? '+' : ''} Monat${st.since === 1 ? '' : 'en'}`;
    if (st.trend === 1) {
      if (st.liveSide === -1) return { code: 'warn', label: 'Trend wackelt', text: `Aufwärtstrend seit ${mon}, aber der Kurs liegt gerade unter der 10-Monats-Linie (${line}). Entscheidend ist der Monatsschluss.` };
      return { code: 'up', label: st.flip ? 'Neu: Aufwärtstrend' : 'Aufwärtstrend', text: st.flip ? `Der letzte Monat schloss über der 10-Monats-Linie (${line}). Trendregel: wieder kaufen.` : `Seit ${mon} über der 10-Monats-Linie (${line}). Trendregel: kaufen und halten.` };
    }
    if (st.liveSide === 1) return { code: 'turn', label: 'Dreht vielleicht', text: `Abwärtstrend seit ${mon}, aber der Kurs liegt gerade wieder über der 10-Monats-Linie (${line}). Monatsschluss abwarten.` };
    return { code: 'down', label: st.flip ? 'Neu: Abwärtstrend' : 'Abwärtstrend', text: st.flip ? `Der letzte Monat schloss unter der 10-Monats-Linie (${line}). Trendregel: verkaufen, Bargeld halten.` : `Seit ${mon} unter der 10-Monats-Linie (${line}). Trendregel: nicht kaufen, Bargeld halten.` };
  }
  // Sparplan, Mischung (halb/halb) oder Trendregel mit 100 pro Monat durchspielen.
  // Entscheidung und Kauf zum Monatsschluss, 0,1 % Gebühren je Kauf und Verkauf.
  function ltSim(series, method, from, fee = 0.001) {
    const P = series.filter(x => x.done), p = P.map(x => x.p);
    const parts = method === 'mix' ? [['dca', 50], ['trend', 50]] : [[method, 100]];
    const B = parts.map(([m, c]) => ({ m, c, units: 0, cash: 0 }));
    let inv = 0, shares = 0, peak = 0, dd = 0, trades = 0; const curve = [], flows = [];
    const value = i => B.reduce((a, b) => a + b.units * p[i] + b.cash, 0);
    for (let i = Math.max(from, 9); i < P.length; i++) {
      const v0 = value(i), nav = shares ? v0 / shares : 1;
      if (shares) { peak = Math.max(peak, nav); dd = Math.max(dd, 1 - nav / peak); }
      const upNow = p[i] > avg10(p, i);
      for (const b of B) {
        b.cash += b.c;
        if (b.m === 'dca') { b.units += b.cash * (1 - fee) / p[i]; b.cash = 0; trades++; }
        else if (upNow && b.cash > 0) { b.units += b.cash * (1 - fee) / p[i]; b.cash = 0; trades++; }
        else if (!upNow && b.units > 0) { b.cash += b.units * p[i] * (1 - fee); b.units = 0; trades++; }
      }
      inv += 100; shares += 100 / nav; flows.push([P[i].t, -100]);
      curve.push({ t: P[i].t, v: value(i), inv });
    }
    if (!curve.length) return null;
    const end = curve[curve.length - 1].v, nav1 = end / shares;
    peak = Math.max(peak, nav1); dd = Math.max(dd, 1 - nav1 / peak);
    flows.push([P[P.length - 1].t, end]);
    const t0 = flows[0][0], npv = r => flows.reduce((a, f) => a + f[1] / Math.pow(1 + r, (f[0] - t0) / 31557600000), 0);
    let lo = -0.99, hi = 20; for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; npv(mid) > 0 ? lo = mid : hi = mid; }
    return { inv, end, mult: end / inv, irr: curve.length >= 12 ? lo : null, dd, trades, curve, from: P[Math.max(from, 9)].t, to: P[P.length - 1].t, months: curve.length };
  }
  const LT_METHODS = { dca: 'Sparplan', mix: 'Mischung', trend: 'Trendregel', amp: 'Ampel', zone: 'Kaufzone' };
  function ltCompare(series) {
    const n = series.filter(x => x.done).length, rows = [];
    for (const [label, back] of [['Ganze Zeit', null], ['10 Jahre', 120], ['5 Jahre', 60], ['3 Jahre', 36]]) {
      const from = back == null ? 9 : n - back;
      if (from < 9 || (back && rows.length && rows[0].res.dca.months <= back)) continue;
      const res = {}; for (const m of ['dca', 'mix', 'trend']) res[m] = ltSim(series, m, from);
      if (res.dca) rows.push({ label, res });
    }
    return rows;
  }
  // amt = eigener Monatsbetrag. 0 heißt: keinen Betrag nennen, nur Ja oder Nein
  const DEF_SPOT = { on: false, amt: 0, method: 'zone', w: { BTC: 70, ETH: 10, SOL: 10, XRP: 10 }, pf: [], res: 0, v: 3 };
  const OLD_W = JSON.stringify({ BTC: 25, ETH: 25, SOL: 0, XRP: 0, BNB: 0, GOLD: 25, SILVER: 25 });
  const NAMES = { BITCOIN: 'BTC', ETHEREUM: 'ETH', ETHER: 'ETH', SOLANA: 'SOL', RIPPLE: 'XRP', BINANCECOIN: 'BNB', GOLD: 'GOLD', PAXG: 'GOLD', XAU: 'GOLD', XAUT: 'GOLD', XAUUSD: 'GOLD', SILBER: 'SILVER', SILVER: 'SILVER', XAG: 'SILVER', XAGUSD: 'SILVER', CARDANO: 'ADA', CHAINLINK: 'LINK', DOGECOIN: 'DOGE', AVALANCHE: 'AVAX', POLKADOT: 'DOT', LITECOIN: 'LTC', TRON: 'TRX', TONCOIN: 'TON', POLYGON: 'POL' };
  // Eingabe wie "Bitcoin (BTC)", "btc", "BTCUSDT", "Silber" → Kürzel
  function normSym(x) {
    const raw = String(x || '').toUpperCase(), m = raw.match(/\(([A-Z0-9]{2,12})\)/);
    let sym = (m ? m[1] : raw).replace(/[^A-Z0-9]/g, '');
    if (sym.length > 4 && /USDT$/.test(sym)) sym = sym.slice(0, -4);
    return NAMES[sym] || sym.slice(0, 12);
  }
  const ltAsset = sym => LT.find(a => a.sym === sym) || EXTRA.find(a => a.sym === sym) || { sym, name: meta(sym).name || sym, pair: sym + 'USDT', kind: 'Krypto', other: true };
  function cleanPf(list) {
    const pf = [];
    for (const e of Array.isArray(list) ? list : []) {
      const sym = normSym(e && e.sym), qty = +(e && e.qty), avg = +(e && e.avg) > 0 && isFinite(+e.avg) ? +e.avg : 0;
      if (!sym || !(qty > 0) || !isFinite(qty)) continue;
      const ex = pf.find(x => x.sym === sym);
      if (ex) { ex.avg = ex.avg && avg ? (ex.avg * ex.qty + avg * qty) / (ex.qty + qty) : 0; ex.qty += qty; }
      else if (pf.length < 40) pf.push({ sym, qty: Math.min(1e12, qty), avg });
    }
    return pf;
  }
  // Einmalige Umstellung älterer Pläne: Methode Kaufzone, Aufteilung nur noch Bitcoin, Ethereum, Solana, XRP.
  // Die alte, nie geänderte Beispiel-Aufteilung wird ersetzt, eigene Anteile bleiben (v = 2).
  // v = 3: Der Beispielbetrag von 200 $ im Monat fällt weg, auch was nach einem Kauf rechnerisch davon übrig blieb. Danach gilt, was eingestellt ist.
  function migrateSpot(x) {
    if (!x || typeof x !== 'object' || x.v === 3) return x;
    if (x.v !== 2) {
      const w = x.w || {}, untouched = JSON.stringify(Object.fromEntries(['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'GOLD', 'SILVER'].map(k => [k, +w[k] || 0]))) === OLD_W;
      const own = LT.reduce((a, l) => a + (+w[l.sym] || 0), 0); x = { ...x, method: 'zone', w: untouched || !own ? { ...DEF_SPOT.w } : w };
    }
    const rest = +x.amt === 200 && +x.doneT > 0 && !(+x.prevRes > 0) && +x.res < 200;
    return { ...x, v: 3, amt: 0, bk: +x.doneT > 0 || +x.done > 0 ? 1 : 0, ...(rest ? { res: 0 } : {}) };
  }
  function cleanSpot(x) {
    const src = x && typeof x === 'object' ? x : {}, o = { ...DEF_SPOT, ...src };
    o.on = !!o.on; o.amt = Math.min(1e7, Math.max(0, +o.amt || 0)); o.res = Math.min(1e9, Math.max(0, +o.res || 0)); o.crash = Math.min(1e9, Math.max(0, +o.crash || 0));
    if (!LT_METHODS[o.method]) o.method = 'mix';
    const w = {}; for (const a of LT) w[a.sym] = Math.min(100, Math.max(0, Math.round(+((o.w || {})[a.sym]) || 0)));
    o.w = w;
    // ältere Version: Bestand stand in qty
    o.pf = cleanPf(Array.isArray(src.pf) && src.pf.length ? src.pf : Object.entries(src.qty || {}).map(([sym, qty]) => ({ sym, qty })));
    o.qty = Object.fromEntries(o.pf.filter(e => LT.some(a => a.sym === e.sym)).map(e => [e.sym, e.qty]));
    o.done = Math.max(0, +o.done || 0); o.doneT = Math.max(0, +o.doneT || 0); o.bk = o.bk ? 1 : 0; // bk = der letzte Kauf steht mit Beträgen im Portfolio
    o.prevRes = Math.min(1e9, Math.max(0, +o.prevRes || 0)); o.prevPf = cleanPf(o.prevPf);
    o.accM = /^\d{4}-\d{2}$/.test(o.accM || '') ? o.accM : ''; o.prevAcc = /^\d{4}-\d{2}$/.test(o.prevAcc || '') ? o.prevAcc : '';
    o.hotT = Object.fromEntries(Object.entries(o.hotT && typeof o.hotT === 'object' ? o.hotT : {}).filter(([k, v]) => /^[A-Z0-9]{2,12}$/.test(k) && +v > 0).slice(0, 40).map(([k, v]) => [k, +v]));
    return o;
  }
  // Kasse für die Kaufzone: Reserve plus die Monatsbeträge seit dem letzten Eintrag (accM = letzter verbuchter Monat)
  const monthKey = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  function spotPot(cfg, now = Date.now()) {
    const amt = Math.max(0, +cfg.amt || 0), res = Math.max(0, +cfg.res || 0), k = monthKey(now);
    let m = 1;
    if (cfg.accM) { const [y, mo] = cfg.accM.split('-').map(Number), [y2, mo2] = k.split('-').map(Number); m = Math.min(24, Math.max(0, (y2 - y) * 12 + (mo2 - mo))); }
    return { pot: res + amt * m, months: m, res, amt, key: k };
  }
  const WEEK7 = 6.5 * 864e5; // „höchstens einmal pro Woche" beim Teilverkauf
  // Wochenziel: einmal pro Woche nachkaufen, solange es günstig ist. Die Woche beginnt am Montag (Wiener Zeit).
  // Montag ist dabei nur ein fester Tag: Seit 2017 war Bitcoin montags um 8 Uhr im Schnitt 0,1 % günstiger als an den Tagen rundherum (tests/research/montag.py)
  const wocheN = t => { const n = tagN(WIEN(t)); return n - (n + 3) % 7; };
  // h = heute (0 = Montag), k = Tag des Kaufs in dieser Woche oder null, neu = Beginn der nächsten Woche als Text
  function wochenziel(cfg, now = Date.now()) {
    const mo = wocheN(now), d = cfg && cfg.doneT > 0 && wocheN(cfg.doneT) === mo ? tagN(WIEN(cfg.doneT)) - mo : null, neu = tagD(mo + 7);
    return { h: tagN(WIEN(now)) - mo, k: d, neu: `Montag, ${+neu.slice(8)}. ${MON_DE[+neu.slice(5, 7) - 1]}` };
  }
  // Monatsplan: was diesen Monat kaufen, zurücklegen oder verkaufen?
  // cfg: { amt, method, w: {SYM: Anteil}, qty: {SYM: Menge}, res } · info: {SYM: {st, price}} (Preise in USD, Beträge in Kontowährung, rate = USD je Einheit)
  function spotPlan(cfg, info, rate = 1, now = Date.now()) {
    if (!(+cfg.amt > 0)) {
      const P = spotPlan({ ...cfg, amt: 1000, res: 0, accM: '' }, info, rate, now), res = Math.max(0, +cfg.res || 0);
      return { ...P, ohne: true, pot: 0, toRes: 0, resAfter: res, used: 0, rows: P.rows.map(r => ({ ...r, buyQty: null, toRes: 0 })) };
    }
    const method = LT_METHODS[cfg.method] ? cfg.method : 'mix', amt = Math.max(0, +cfg.amt || 0), res0 = Math.max(0, +cfg.res || 0);
    const act = LT.filter(a => (+(cfg.w || {})[a.sym] || 0) > 0), sumW = act.reduce((a, x) => a + +cfg.w[x.sym], 0);
    const ok = a => info[a.sym] && (method === 'amp' ? !!info[a.sym].amp : method === 'zone' ? !!info[a.sym].zone && !info[a.sym].zone.error : info[a.sym].st && !info[a.sym].st.error);
    // Kaufzone: Geld sammeln und nur an günstigen Tagen einsetzen. Je Wert höchstens einmal pro Woche
    // 25 % seines Anteils an der Kasse (sehr günstig: 50 %), mindestens sein Monatsanteil. Überhitzt: 10 % verkaufen.
    if (method === 'zone') {
      const K = spotPot(cfg, now); let spent = 0;
      const rows = act.map(a => {
        const w = +cfg.w[a.sym], share = sumW ? amt * w / sumW : 0, mine = sumW ? K.pot * w / sumW : 0, I = info[a.sym], q = Math.max(0, +(cfg.qty || {})[a.sym] || 0);
        const r = { sym: a.sym, name: a.name, w: sumW ? w / sumW : 0, share, pot: mine, buy: 0, toRes: 0, sell: 0, why: '' };
        r.value = I && I.price ? q * I.price / rate : null;
        if (!ok(a)) { r.why = 'Keine Kursdaten.'; return r; }
        const Z = I.zone;
        if (Z.zone === 'buy' || Z.zone === 'strong') { r.buy = Math.min(mine, Math.max(share, mine * (Z.zone === 'strong' ? 0.5 : 0.25))); spent += r.buy; r.why = `${Z.label} (${Z.buyN} von ${Z.buyMax} Boden-Signalen).`; }
        else if (Z.zone === 'hot') { r.sell = q * 0.1; r.why = `Überhitzt (${Z.hotN} von ${Z.hotMax} Hoch-Signalen): 10 % Teilgewinn mitnehmen.`; }
        else r.why = `Kein Nachkauf (${Z.buyN} von ${Z.buyMax} Boden-Signalen, nötig sind ${Z.need}).`;
        r.buyQty = r.buy && I.price ? r.buy * rate / I.price : null;
        return r;
      });
      const depot = rows.reduce((x, r) => x + (r.value || 0), 0);
      rows.forEach(r => { r.now = depot > 0 && r.value != null ? r.value / depot : null; });
      return { method, rows, buyTotal: spent, toRes: 0, used: spent, resAfter: K.pot - spent, depot, sumW, pot: K.pot, potMonths: K.months, potKey: K.key };
    }
    const isUp = I => method === 'amp' ? I.amp.state.state === 1 : I.st.trend === 1;
    const upW = method === 'dca' ? 0 : act.filter(a => ok(a) && isUp(info[a.sym])).reduce((a, x) => a + +cfg.w[x.sym], 0);
    let toRes = 0, used = 0;
    const rows = act.map(a => {
      const w = +cfg.w[a.sym], share = sumW ? amt * w / sumW : 0, I = info[a.sym], q = Math.max(0, +(cfg.qty || {})[a.sym] || 0);
      const r = { sym: a.sym, name: a.name, w: sumW ? w / sumW : 0, share, buy: 0, toRes: 0, sell: 0, why: '' };
      r.value = ok(a) || (I && I.price) ? q * I.price / rate : null;
      if (!ok(a)) { r.toRes = share; r.why = 'Keine Kursdaten: Betrag vorerst zurücklegen.'; toRes += share; return r; }
      const up = method === 'dca' ? true : isUp(I), st = I.st, fromRes = up && upW ? res0 * w / upW : 0;
      if (method === 'dca') { r.buy = share; r.why = 'Sparplan: jeden Monat kaufen.'; }
      else if (method === 'amp') {
        if (up) { r.buy = share + fromRes; used += fromRes; r.why = fromRes > 0.5 ? 'Ampel-Regel: investiert sein, auch mit Reserve.' : 'Ampel-Regel: investiert sein.'; }
        else { r.toRes = share; toRes += share; r.sell = q; r.why = q ? 'Ampel-Regel: Bargeld halten, Bestand verkaufen.' : 'Ampel-Regel: Bargeld halten, Betrag zurücklegen.'; }
      }
      else if (method === 'trend') {
        if (up) { r.buy = share + fromRes; used += fromRes; r.why = fromRes > 0.5 ? 'Aufwärtstrend: kaufen, auch mit Reserve.' : 'Aufwärtstrend: kaufen.'; }
        else { r.toRes = share; toRes += share; r.sell = q; r.why = q ? 'Abwärtstrend: nicht kaufen, Bestand nach der Trendregel verkaufen.' : 'Abwärtstrend: nicht kaufen, Betrag zurücklegen.'; }
      } else {
        if (up) { r.buy = share + fromRes; used += fromRes; r.why = fromRes > 0.5 ? 'Aufwärtstrend: voller Betrag plus Reserve.' : 'Aufwärtstrend: voller Betrag.'; }
        else { r.buy = share / 2; r.toRes = share / 2; toRes += share / 2; r.sell = st.flip ? q / 2 : 0; r.why = st.flip && q ? 'Trend gerade nach unten gedreht: halben Betrag kaufen, die Hälfte des Bestands verkaufen.' : 'Abwärtstrend: halben Betrag kaufen, Hälfte zurücklegen.'; }
      }
      r.buyQty = r.buy * rate / I.price;
      return r;
    });
    const resAfter = res0 - used + toRes;
    const depot = rows.reduce((a, r) => a + (r.value || 0), 0);
    rows.forEach(r => { r.now = depot > 0 && r.value != null ? r.value / depot : null; });
    return { method, rows, buyTotal: rows.reduce((a, r) => a + r.buy, 0), toRes, used, resAfter, depot, sumW };
  }


  // ---------- Indikator-Ampel ----------
  // Vorbild: Technische Bewertung von TradingView. Jede Kennzahl stimmt mit +1 (kaufen), 0 (neutral) oder −1 (verkaufen).
  // Gruppen werden gemittelt. Gesamt = 50 % Trend + 25 % Schwung + 25 % Bewertung & Stimmung (Trend zählt am meisten,
  // weil Trendfolge in unseren Tests am besten abgeschnitten hat). Über +0,1 = Kaufen, über +0,5 = Stark kaufen.
  const smaSparse = (v, n) => { const i0 = v.findIndex(x => x != null); return i0 < 0 ? v.map(() => null) : v.slice(0, i0).map(() => null).concat(sma(v.slice(i0), n)); };
  // Gleitendes Maximum bzw. Minimum über n Werte in einem Durchlauf
  function roll(v, n, max) {
    const out = new Array(v.length).fill(null), q = new Int32Array(v.length); let a = 0, b = 0;
    for (let i = 0; i < v.length; i++) {
      while (b > a && (max ? v[q[b - 1]] <= v[i] : v[q[b - 1]] >= v[i])) b--;
      q[b++] = i; if (q[a] <= i - n) a++;
      if (i >= n - 1) out[i] = v[q[a]];
    }
    return out;
  }
  function stoch(h, l, c, n = 14, sk = 3, sd = 3) {
    const H = roll(h, n, true), L = roll(l, n, false);
    const raw = c.map((x, i) => H[i] == null ? null : H[i] > L[i] ? (x - L[i]) / (H[i] - L[i]) * 100 : 50);
    const k = smaSparse(raw, sk); return { k, d: smaSparse(k, sd) };
  }
  function cci(h, l, c, n = 20) {
    const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), m = sma(tp, n);
    return tp.map((x, i) => { if (m[i] == null) return null; let md = 0; for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= n; return md ? (x - m[i]) / (0.015 * md) : 0; });
  }
  function willr(h, l, c, n = 14) { const H = roll(h, n, true), L = roll(l, n, false); return c.map((x, i) => H[i] == null ? null : H[i] > L[i] ? (H[i] - x) / (H[i] - L[i]) * -100 : -50); }
  function aoOsc(h, l) { const mid = h.map((x, i) => (x + l[i]) / 2), a = sma(mid, 5), b = sma(mid, 34); return mid.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null); }
  function ichimoku(h, l) {
    const len = h.length, mids = n => { const H = roll(h, n, true), L = roll(l, n, false); return H.map((x, i) => x == null ? null : (x + L[i]) / 2); };
    const tk = mids(9), kj = mids(26), m52 = mids(52), A = new Array(len).fill(null), Bv = new Array(len).fill(null);
    // Die Wolke von heute wurde vor 26 Kerzen berechnet
    for (let i = 26; i < len; i++) { const j = i - 26; A[i] = tk[j] != null && kj[j] != null ? (tk[j] + kj[j]) / 2 : null; Bv[i] = m52[j]; }
    return { A, B: Bv };
  }
  function supertrend(h, l, c, n = 10, m = 3) {
    const a = atr(h, l, c, n), dir = new Array(c.length).fill(null), line = new Array(c.length).fill(null);
    let fu = null, fl = null, d = 1;
    for (let i = 1; i < c.length; i++) {
      if (a[i] == null) continue;
      const md = (h[i] + l[i]) / 2, bu = md + m * a[i], bl = md - m * a[i], pc = c[i - 1];
      fu = fu == null || bu < fu || pc > fu ? bu : fu;
      fl = fl == null || bl > fl || pc < fl ? bl : fl;
      if (d === 1 && c[i] < fl) d = -1; else if (d === -1 && c[i] > fu) d = 1;
      dir[i] = d; line[i] = d === 1 ? fl : fu;
    }
    return { dir, line };
  }
  // Tageskerzen zu Wochen (Montag bis Sonntag)
  function toWeeks(k) {
    const out = [];
    for (let i = 0; i < k.length; i++) {
      const b = k[i], key = Math.floor((b.t / 864e5 + 3) / 7), last = out[out.length - 1];
      if (last && last.key === key) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.end = i; }
      else out.push({ key, t: (key * 7 - 3) * 864e5, o: b.o, h: b.h, l: b.l, c: b.c, end: i });
    }
    return out;
  }
  const pctRank = (hist, x) => hist.length ? hist.filter(v => v < x).length / hist.length : null;
  // Alles vorbereiten, was die Bewertung an Tag i braucht (Tageskerzen k, Monatsreihe, Fear & Greed je Tag)
  function ratePrep(k, o = {}) {
    const c = k.map(x => x.c), h = k.map(x => x.h), l = k.map(x => x.l), n = k.length;
    const P = { k, c, h, l, e20: ema(c, 20), s50: sma(c, 50), s200: sma(c, 200), s111: sma(c, 111), s350: sma(c, 350), ich: ichimoku(h, l), st: supertrend(h, l, c),
      r: rsi(c), m: macd(c), sto: stoch(h, l, c), cci: cci(h, l, c), wr: willr(h, l, c), ao: aoOsc(h, l), x: adx(h, l, c), fg: o.fg || null, crypto: o.crypto !== false, pi: !!o.pi, sym: o.sym };
    P.mom = c.map((x, i) => i >= 10 ? x - c[i - 10] : null);
    // Wochenwerte: nur abgeschlossene Wochen zählen
    const W = toWeeks(k), wc = W.map(w => w.c), wE21 = ema(wc, 21), wR = rsi(wc), wM = macd(wc);
    P.wk = new Array(n).fill(-1); let wi = -1;
    // Eine Woche zählt erst, wenn sie vorbei ist (ihr letzter Tag liegt vor Tag i)
    for (let i = 0; i < n; i++) { while (wi + 1 < W.length && W[wi + 1].end < i) wi++; P.wk[i] = wi; }
    P.W = { e21: wE21, r: wR, m: wM };
    // Mayer-Multiple (Kurs / 200-Tage-Linie) und sein Rang in der eigenen Vergangenheit
    P.mayer = c.map((x, i) => P.s200[i] ? x / P.s200[i] : null);
    P.mayPct = rankPct(P.mayer, 180, 730);
    // Monatsreihe: Trendregel und Abstand zur 4-Jahres-Linie (≈ 200 Wochen)
    const M = (o.months || []).filter(x => x.done), mp = M.map(x => x.p);
    P.mo = { t: M.map(x => x.t), p: mp, s10: mp.map((_, i) => avg10(mp, i)), s46: sma(mp, 46) };
    P.mo.r46 = mp.map((x, j) => P.mo.s46[j] ? x / P.mo.s46[j] - 1 : null);
    P.mi = new Array(n).fill(-1); let mi = -1;
    const mEnd = M.map(x => { const d = new Date(x.t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); });
    for (let i = 0; i < n; i++) { while (mi + 1 < M.length && mEnd[mi + 1] <= k[i].t) mi++; P.mi[i] = mi; }
    return P;
  }
  const VOTE = v => v > 0 ? 1 : v < 0 ? -1 : 0;
  // Rang eines Werts unter allen früheren Werten (0 = niedrigster, 1 = höchster), schnell per Fenwick-Baum
  // win: nur die letzten win Werte zählen (gleitendes Fenster), sonst alle früheren
  function rankPct(vals, minHist, win = 0) {
    const idx = []; vals.forEach((v, i) => { if (v != null) idx.push([v, i]); }); idx.sort((x, y) => x[0] - y[0]);
    const pos = new Array(vals.length); idx.forEach((x, r) => { pos[x[1]] = r; });
    const bit = new Float64Array(idx.length + 1), out = new Array(vals.length).fill(null), inWin = []; let cnt = 0, head = 0;
    const upd = (r, d) => { for (let j = r + 1; j <= idx.length; j += j & -j) bit[j] += d; };
    for (let i = 0; i < vals.length; i++) {
      if (vals[i] == null) continue;
      if (win) while (head < inWin.length && inWin[head] < i - win) { upd(pos[inWin[head++]], -1); cnt--; }
      const r = pos[i]; let sm = 0; for (let j = r; j > 0; j -= j & -j) sm += bit[j];
      out[i] = cnt >= minHist ? sm / cnt : null;
      upd(r, 1); cnt++; if (win) inWin.push(i);
    }
    return out;
  }
  // Bewertung an Tag i. fast = nur die Note (für Tests über viele Tage), ohne Texte
  function rateAt(P, i, live = {}, fast = false) {
    const { c } = P, px0 = c[i], f = (x, d = 2) => x == null || !isFinite(x) ? '–' : de(x, d), up = a => a[i] != null && a[i - 1] != null ? a[i] > a[i - 1] : null;
    const T = [], Mo = [], Bw = [];
    const add = (g, key, name, vote, val, info) => g.push(fast ? { vote: vote == null ? null : VOTE(vote) } : { key, name, vote: vote == null ? null : VOTE(vote), value: val(), info });
    const line = (a, key, name, info) => add(T, key, name, a[i] == null ? null : px0 > a[i] ? 1 : -1, () => a[i] == null ? '–' : `${px0 > a[i] ? 'darüber' : 'darunter'} (${px(a[i])})`, info);
    // Trend
    line(P.e20, 'e20', '20-Tage-Linie (EMA)', 'Kurzfristiger Trend. Kurs darüber = Käufer haben die Oberhand.');
    line(P.s50, 's50', '50-Tage-Linie', 'Mittelfristiger Trend.');
    line(P.s200, 's200', '200-Tage-Linie', 'Die bekannteste Trendlinie: darüber Bullenmarkt, darunter Bärenmarkt.');
    const s50 = P.s50[i], s200 = P.s200[i];
    add(T, 'cross', 'Golden Cross (50 über 200)', s50 == null || s200 == null ? null : s50 > s200 ? 1 : -1, () => s50 == null || s200 == null ? '–' : s50 > s200 ? 'Golden Cross' : 'Death Cross', 'Liegt die 50-Tage-Linie über der 200-Tage-Linie, gilt der große Trend als steigend.');
    const wi = P.wk[i], wE = wi >= 0 ? P.W.e21[wi] : null;
    add(T, 'w21', '21-Wochen-Linie', wE == null ? null : px0 > wE ? 1 : -1, () => wE == null ? '–' : `${px0 > wE ? 'darüber' : 'darunter'} (${px(wE)})`, 'Die „Bull-Market-Support-Linie“: In Krypto-Bullenmärkten hält der Kurs meist darüber.');
    const A = P.ich.A[i], Bc = P.ich.B[i], ich = A == null || Bc == null ? null : px0 > Math.max(A, Bc) ? 1 : px0 < Math.min(A, Bc) ? -1 : 0;
    add(T, 'ichi', 'Ichimoku-Wolke', ich, () => ich == null ? '–' : ich > 0 ? 'über der Wolke' : ich < 0 ? 'unter der Wolke' : 'in der Wolke', 'Japanisches Trendsystem. Über der Wolke steigend, darunter fallend, darin unentschieden.');
    add(T, 'super', 'Supertrend (10, 3)', P.st.dir[i], () => P.st.dir[i] == null ? '–' : `${P.st.dir[i] === 1 ? 'aufwärts' : 'abwärts'} (Linie ${px(P.st.line[i])})`, 'Trendfolger mit Schwankungspuffer. Wechselt erst bei deutlicher Gegenbewegung.');
    const mi = P.mi[i], mo = P.mo, ms10 = mi >= 0 ? mo.s10[mi] : null;
    add(T, 'm10', 'Trendregel (10 Monate)', ms10 == null ? null : mo.p[mi] > ms10 ? 1 : -1, () => ms10 == null ? '–' : `Monatsschluss ${mo.p[mi] > ms10 ? 'über' : 'unter'} ${px(ms10)}`, 'Die getestete Langfrist-Regel: Monatsschluss über dem Durchschnitt der letzten 10 Monate.');
    // Schwung (Regeln wie in der technischen Bewertung von TradingView)
    const r = P.r[i], rU = up(P.r);
    add(Mo, 'rsi', 'RSI (14)', r == null ? null : r < 30 && rU ? 1 : r > 70 && !rU ? -1 : 0, () => r == null ? '–' : f(r, 0) + (r < 30 ? ' · überverkauft' : r > 70 ? ' · überkauft' : ''), 'Unter 30 überverkauft (oft Erholung), über 70 überkauft (oft Rücksetzer).');
    const ml = P.m.line[i], ms = P.m.sig[i];
    add(Mo, 'macd', 'MACD (12, 26, 9)', ml == null || ms == null ? null : ml > ms ? 1 : -1, () => ml == null || ms == null ? '–' : ml > ms ? 'über Signallinie' : 'unter Signallinie', 'Misst, ob der Schwung zu- oder abnimmt.');
    const sk = P.sto.k[i], sd = P.sto.d[i];
    add(Mo, 'stoch', 'Stochastik (14, 3, 3)', sk == null || sd == null ? null : sk < 20 && sk > sd ? 1 : sk > 80 && sk < sd ? -1 : 0, () => sk == null ? '–' : f(sk, 0), 'Wo der Kurs in seiner Spanne der letzten 14 Tage steht. Unter 20 tief, über 80 hoch.');
    const cc = P.cci[i], cU = up(P.cci);
    add(Mo, 'cci', 'CCI (20)', cc == null ? null : cc < -100 && cU ? 1 : cc > 100 && !cU ? -1 : 0, () => cc == null ? '–' : f(cc, 0), 'Abweichung vom Durchschnitt. Unter −100 stark gefallen, über +100 stark gestiegen.');
    add(Mo, 'mom', 'Momentum (10)', P.mom[i] == null || P.mom[i - 1] == null ? null : P.mom[i] > P.mom[i - 1] ? 1 : -1, () => P.mom[i] == null ? '–' : (P.mom[i] >= 0 ? '+' : '') + f(P.mom[i] / (c[i - 10] || 1) * 100, 1) + ' % in 10 Tagen', 'Steigt der Schwung oder lässt er nach?');
    const w = P.wr[i], wU = up(P.wr);
    add(Mo, 'wr', 'Williams %R (14)', w == null ? null : w < -80 && wU ? 1 : w > -20 && !wU ? -1 : 0, () => w == null ? '–' : f(w, 0), 'Wie die Stochastik: unter −80 tief, über −20 hoch.');
    const ao = P.ao[i], aU = up(P.ao);
    add(Mo, 'ao', 'Awesome Oscillator', ao == null ? null : ao > 0 && aU ? 1 : ao < 0 && !aU ? -1 : 0, () => ao == null ? '–' : ao > 0 ? 'positiv' : 'negativ', 'Vergleicht kurzen und langen Schwung.');
    const ax = P.x.adx[i], pd = P.x.pdi[i], md = P.x.mdi[i];
    add(Mo, 'adx', 'ADX (14)', ax == null ? null : ax > 20 && pd > md ? 1 : ax > 20 && md > pd ? -1 : 0, () => ax == null ? '–' : `${f(ax, 0)} · ${ax < 20 ? 'kein klarer Trend' : pd > md ? 'Käufer stärker' : 'Verkäufer stärker'}`, 'Trendstärke. Über 20 gibt es einen Trend, +DI/−DI zeigen die Richtung.');
    const wml = wi >= 0 ? P.W.m.line[wi] : null, wms = wi >= 0 ? P.W.m.sig[wi] : null;
    add(Mo, 'wmacd', 'MACD (Woche)', wml == null || wms == null ? null : wml > wms ? 1 : -1, () => wml == null || wms == null ? '–' : wml > wms ? 'über Signallinie' : 'unter Signallinie', 'Mittelfristiger Schwung auf Wochenbasis.');
    // Bewertung & Stimmung (gegen die Masse: billig = kaufen, überhitzt = vorsichtig)
    const may = P.mayer[i], pr = P.mayPct[i];
    if (may != null) add(Bw, 'mayer', 'Mayer-Multiple', pr == null ? null : pr <= 0.2 ? 1 : pr >= 0.9 ? -1 : 0, () => `${f(may, 2)}${pr == null ? '' : ` · höher als an ${Math.round(pr * 100)} % der Tage`}`, 'Kurs geteilt durch die 200-Tage-Linie, verglichen mit den letzten 2 Jahren. Im untersten Fünftel günstig, im obersten Zehntel überhitzt.');
    const s46 = mi >= 0 ? mo.s46[mi] : null;
    if (s46 != null) {
      const d4 = px0 / s46 - 1, hist = mo.r46.slice(0, mi + 1).filter(x => x != null), p4 = hist.length >= 12 ? pctRank(hist, d4) : null;
      add(Bw, 'w200', '4-Jahres-Linie (≈ 200 Wochen)', p4 == null ? null : p4 <= 0.2 ? 1 : p4 >= 0.9 ? -1 : 0, () => `${d4 >= 0 ? '+' : ''}${f(d4 * 100, 0)} % Abstand`, 'Langfristiger Boden: Nah an dieser Linie war es historisch günstig, weit darüber überhitzt.');
    }
    const wr2 = wi >= 0 ? P.W.r[wi] : null;
    add(Bw, 'wrsi', 'RSI (Woche)', wr2 == null ? null : wr2 < 30 ? 1 : wr2 > 80 ? -1 : 0, () => wr2 == null ? '–' : f(wr2, 0) + (wr2 > 80 ? ' · überhitzt' : wr2 < 30 ? ' · ausverkauft' : ''), 'Über 80 auf Wochenbasis war oft nahe an Hochs, unter 30 nahe an Tiefs.');
    if (P.crypto) {
      const fg = live.fg != null ? live.fg : P.fg ? P.fg[Math.floor(P.k[i].t / 864e5)] : null;
      add(Bw, 'fg', 'Fear & Greed', fg == null ? null : fg <= 25 ? 1 : fg >= 75 ? -1 : 0, () => fg == null ? '–' : `${fg} · ${fg <= 25 ? 'extreme Angst' : fg >= 75 ? 'extreme Gier' : fg < 45 ? 'Angst' : fg > 55 ? 'Gier' : 'neutral'}`, 'Stimmung am Kryptomarkt. Extreme Angst war oft eine Kaufgelegenheit, extreme Gier eher ein Warnsignal.');
      if (live.funding != null) add(Bw, 'fund', 'Funding-Rate', live.funding > 0.0005 ? -1 : live.funding < -0.0001 ? 1 : 0, () => `${f(live.funding * 100, 3)} % je 8 Std.`, 'Was Hebel-Trader zahlen. Stark positiv = viele wetten auf steigende Kurse (überhitzt), negativ = Pessimismus.');
    }
    if (P.pi && P.s111[i] != null && P.s350[i] != null) { const q = P.s111[i] / (2 * P.s350[i]);
      add(Bw, 'pi', 'Pi-Cycle-Top', q >= 1 ? -1 : 0, () => `${Math.round(q * 100)} % bis zum Signal`, 'Bitcoin-Zyklus-Indikator: Kreuzt die 111-Tage-Linie die doppelte 350-Tage-Linie, war das bisher nahe an großen Hochs.'); }
    const groups = [{ key: 'trend', name: 'Trend', w: 0.5, items: T }, { key: 'mom', name: 'Schwung', w: 0.25, items: Mo }, { key: 'val', name: 'Bewertung & Stimmung', w: 0.25, items: Bw }];
    let total = 0, buy = 0, sell = 0, neu = 0;
    for (const g of groups) {
      let sm = 0, cnt = 0;
      for (const x of g.items) { if (x.vote == null) continue; sm += x.vote; cnt++; if (x.vote > 0) buy++; else if (x.vote < 0) sell++; else neu++; }
      g.score = cnt ? sm / cnt : 0; g.n = cnt; total += g.w * g.score; if (!fast) g.verdict = verdictOf(g.score);
    }
    if (fast) return { total, verdict: verdictOf(total), buy, sell, neutral: neu };
    return { total, verdict: verdictOf(total), groups, buy, sell, neutral: neu, price: px0, t: P.k[i].t };
  }
  // Seit wann gilt das aktuelle Signal der Ampel-Regel? (Neutral ändert nichts, nur ein Gegensignal)
  function rateState(P, end) {
    let state = 0, start = null, first = null;
    for (let i = end, n = 0; i >= 0 && n < 500; i--, n++) {
      const tot = rateAt(P, i, {}, true).total; if (first == null) first = tot;
      const s = tot > 0.1 ? 1 : tot < -0.1 ? -1 : 0;
      if (!state) { if (s) { state = s; start = i; } continue; }
      if (s === -state) break;
      if (s === state) start = i;
    }
    if (!state) { const R = rateAt(P, end); return { state: R.groups[0].score > 0 ? 1 : -1, since: null, total: R.total }; }
    return { state, since: P.k[start].t, total: first };
  }
  function verdictOf(x) {
    // w = der Trend in einem Wort. „Kaufen“ sagt in der App nur die Kaufzone, sonst widersprechen sich zwei Anzeigen
    return x > 0.5 ? { code: 'sbuy', label: 'Stark kaufen', w: 'stark aufwärts', c: 'green' } : x > 0.1 ? { code: 'buy', label: 'Kaufen', w: 'aufwärts', c: 'green' } : x >= -0.1 ? { code: 'neutral', label: 'Neutral', w: 'seitwärts', c: 'yellow' } : x >= -0.5 ? { code: 'sell', label: 'Verkaufen', w: 'abwärts', c: 'red' } : { code: 'ssell', label: 'Stark verkaufen', w: 'stark abwärts', c: 'red' };
  }
  // Ampel-Regel im Test: investiert bei Kaufen/Stark kaufen, Bargeld bei Verkaufen/Stark verkaufen, bei Neutral bleibt es, wie es ist.
  // 100 pro Monat (am ersten Tag des Monats), 0,1 % Gebühren je Kauf und Verkauf. Vergleich mit Sparplan und Trendregel auf denselben Tagen.
  function rateSim(P, from, fee = 0.001, lag = 0) {
    const k = P.k, res = {}, votes = [];
    // Gesamtnote je Tag einmal berechnen; mit lag wird erst Tage später gehandelt
    for (let i = 0; i < k.length; i++) votes[i] = i >= from - lag && i >= 0 ? rateAt(P, i, {}, true).total : null;
    for (const m of ['dca', 'trend', 'amp']) {
      let units = 0, cash = 0, inv = 0, shares = 0, peak = 0, dd = 0, trades = 0, inPos = false, lastMonth = -1; const curve = [], flows = [];
      for (let i = from; i < k.length; i++) {
        const p = k[i].c, d = new Date(k[i].t), mk = d.getUTCFullYear() * 12 + d.getUTCMonth(), val = units * p + cash;
        if (shares) { const nav = val / shares; peak = Math.max(peak, nav); dd = Math.max(dd, 1 - nav / peak); }
        let want = inPos;
        if (m === 'dca') want = true;
        else if (m === 'trend') { const mi = P.mi[Math.max(0, i - lag)]; if (mi >= 9) want = P.mo.p[mi] > P.mo.s10[mi]; }
        else { const v = votes[i - lag]; if (v != null) { if (v > 0.1) want = true; else if (v < -0.1) want = false; } }
        if (mk !== lastMonth) { lastMonth = mk; const nav = shares ? (units * p + cash) / shares : 1; cash += 100; inv += 100; shares += 100 / nav; flows.push([k[i].t, -100]); if (m === 'dca') { units += cash * (1 - fee) / p; cash = 0; trades++; } }
        if (m !== 'dca') {
          if (want && cash > 0) { units += cash * (1 - fee) / p; cash = 0; if (!inPos) trades++; inPos = true; }
          else if (!want && units > 0) { cash += units * p * (1 - fee); units = 0; trades++; inPos = false; }
          else inPos = want && units > 0 ? true : inPos && want;
        }
        if (i === k.length - 1 || new Date(k[i + 1].t).getUTCMonth() !== d.getUTCMonth()) curve.push({ t: k[i].t, v: units * p + cash, inv });
      }
      const end = units * k[k.length - 1].c + cash, nav1 = end / shares; peak = Math.max(peak, nav1); dd = Math.max(dd, 1 - nav1 / peak);
      flows.push([k[k.length - 1].t, end]);
      const t0 = flows[0][0], npv = r => flows.reduce((a, x) => a + x[1] / Math.pow(1 + r, (x[0] - t0) / 31557600000), 0);
      let lo = -0.99, hi = 20; for (let q = 0; q < 80; q++) { const mid = (lo + hi) / 2; npv(mid) > 0 ? lo = mid : hi = mid; }
      res[m] = { inv, end, mult: end / inv, irr: lo, dd, trades, curve, from: k[from].t, to: k[k.length - 1].t };
    }
    return res;
  }


  // ---------- Trend-Regel mit Tageskerzen: Gold und die 10 größten Coins (Grundlage für den Trading-Bot) ----------
  // Einstieg: Tagesschluss über dem höchsten Schluss der 55 Tage davor und über der 200-Tage-Linie. Bei Coins muss auch Bitcoin über seiner 200-Tage-Linie liegen.
  // Stop: 3× ATR unter dem Einstieg, wandert mit dem höchsten Schluss nach oben. Ausstieg: Schluss unter dem Stop oder unter dem tiefsten Schluss der 20 Tage davor.
  // Konto: 1 % Risiko je Trade, höchstens 25 % des Kontos in einem Wert, höchstens 5 Trades gleichzeitig, kein Hebel.
  // Test 2019 bis Dezember 2026 mit den jeweils 10 größten Coins von damals, auch abgestürzten, und 0,5 % Kosten je Seite: 17 % pro Jahr, tiefster Rückgang 13 % (tests/research/bot).
  // Der frühere Test mit der heutigen Coin-Liste und 0,2 % Kosten war mit 24 % pro Jahr zu gut.
  const TREND = { n: 55, m: 20, k: 3, max: 5, cap: 0.25 };
  // Die 10 größten Coins nach Marktwert und Umsatz (Rang = der schlechtere von beiden), ohne Dollar-Coins, Memes und anonyme Coins. Stand BOT.t, alle paar Monate erneuern
  const TRADE = ['PAXG', 'BTC', 'ETH', 'XRP', 'SOL', 'BNB', 'TRX', 'HYPE', 'ADA', 'LINK', 'LTC'];
  const dayN = t => Math.floor(t / 864e5);
  // Bitcoin über der 200-Tage-Linie, je Tag als Zeichenkette (1 = ja), damit es klein bleibt
  function btcRegime(k) { const c = k.map(x => x.c), s2 = sma(c, 200), d0 = dayN(k[0].t), s = new Array(dayN(k[k.length - 1].t) - d0 + 1).fill('-'); k.forEach((x, i) => { if (s2[i] != null) s[dayN(x.t) - d0] = x.c > s2[i] ? '1' : '0'; }); return { d0, s: s.join('') }; } // fehlt ein Tag, verschiebt sich nichts
  const regimeUp = (R, t) => { if (!R) return false; const v = R.s[dayN(t) - R.d0]; return v === '1'; };
  function trendTrade(k, o = {}) {
    const n = k.length, now = o.now || Date.now(); if (n < 215) return { code: 'nodata', error: 'Zu wenig Tageskurse' };
    const end = k[n - 1].t + 864e5 <= now ? n - 1 : n - 2, c = k.map(x => x.c), s200 = sma(c, 200), A = atr(k.map(x => x.h), k.map(x => x.l), c, 20), H = roll(c, TREND.n, true), L = roll(c, TREND.m, false);
    let pos = null, last = null;
    for (let i = 200; i <= end; i++) {
      if (pos) {
        pos.hi = Math.max(pos.hi, c[i]); pos.stop = Math.max(pos.stop, pos.hi - TREND.k * pos.atr);
        if (c[i] < pos.stop || c[i] < L[i - 1]) { last = { t: k[i].t, i, e: pos.e, x: c[i], r: (c[i] - pos.e) / (pos.e - pos.s0), t0: pos.t }; pos = null; }
      } else if (c[i] > H[i - 1] && c[i] > s200[i] && A[i] && (o.gold || regimeUp(o.btc, k[i].t))) pos = { i, t: k[i].t, e: c[i], atr: A[i], s0: c[i] - TREND.k * A[i], stop: c[i] - TREND.k * A[i], hi: c[i] };
    }
    const price = c[n - 1], out = { price, close: c[end], t: k[end].t, hi55: H[end], lo20: L[end], s200: s200[end], up200: c[end] > s200[end], btcUp: o.gold ? null : regimeUp(o.btc, k[end].t), dist: price / H[end] - 1, atr: A[end], strength: c[end] / s200[end],
      loP: L[end - 1], brk: c[end] > H[end - 1] && c[end] > s200[end] && !!A[end] && (!!o.gold || regimeUp(o.btc, k[end].t)) }; // für den Bot: Ausstieg unter loP, Einstieg bei brk
    if (pos) return { ...out, code: pos.i === end ? 'entry' : 'in', since: pos.t, e: pos.e, s0: pos.s0, stop: Math.max(pos.stop, L[end]), r: (price - pos.e) / (pos.e - pos.s0) };
    return { ...out, code: last && last.i === end ? 'exit' : 'out', last: last && { t: last.t, r: last.r, x: last.x, e: last.e, t0: last.t0 } };
  }
  // Größe nach Risiko: so viel, dass beim Stop nur risk % vom Konto weg sind, höchstens 25 % des Kontos
  function trendSize(e, stop, acct = {}) {
    const acc = Math.max(0, +acct.acc || 0), risk = Math.min(2, Math.max(0.1, +acct.risk || 1)); if (!(e > stop) || !acc) return null;
    const q = Math.min(acc * risk / 100 / (e - stop), acc * TREND.cap / e); return { qty: q, value: q * e, loss: q * (e - stop), risk };
  }
  // Übersicht: was heute eröffnen, schließen, halten? Höchstens 5 gleichzeitig, die stärksten zuerst
  function trendPlan(res) {
    const A = Object.entries(res || {}).filter(([, v]) => v && v.code && v.code !== 'nodata').map(([sym, v]) => ({ sym, name: sym === 'PAXG' ? 'Gold' : meta(sym).name, ...v }));
    const open = A.filter(x => x.code === 'in').sort((a, b) => a.since - b.since), fresh = A.filter(x => x.code === 'entry').sort((a, b) => b.strength - a.strength), free = Math.max(0, TREND.max - open.length);
    const coins = A.filter(x => x.sym !== 'PAXG'), btcUp = coins.length ? coins.some(x => x.btcUp) : null;
    return { entry: fresh.slice(0, free), skip: fresh.slice(free), exit: A.filter(x => x.code === 'exit'), open, near: A.filter(x => x.code === 'out' && x.dist > -0.05 && x.up200 && (x.sym === 'PAXG' || x.btcUp)).sort((a, b) => b.dist - a.dist), all: A, btcUp, n: A.length };
  }

  // ---------- Terminvorschau ----------
  // Handelskalender der NYSE: Feiertage und verkürzte Tage (Schluss 13 Uhr New York)
  const US_CLOSED = { '2026-12-25': 'Weihnachten', '2027-01-01': 'Neujahr', '2027-01-18': 'Martin-Luther-King-Tag', '2027-02-15': 'Presidents’ Day', '2027-03-26': 'Karfreitag', '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth', '2027-07-05': 'Unabhängigkeitstag', '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving', '2027-12-24': 'Weihnachten' };
  const US_EARLY = ['2026-12-24', '2027-11-26'];
  // Alles, was im Zeitraum ansteht: US-Daten, Börsenfeiertage und Optionsverfall (letzter Freitag im Monat, 8 Uhr UTC)
  function agenda(from, to) {
    const L = events().map(e => ({ ...e, text: EV_INFO[e.type] }));
    for (const d in US_CLOSED) L.push({ id: 'zu' + d, type: 'zu', name: `US-Börsen geschlossen (${US_CLOSED[d]})`, t: et(d, 9, 30), day: true, impact: 'info', text: 'Wenig Handel. Auch Krypto und Gold bewegen sich dann meist weniger, einzelne große Orders wirken aber stärker.' });
    for (const d of US_EARLY) L.push({ id: 'kurz' + d, type: 'kurz', name: 'US-Börsen schließen früher', t: et(d, 13, 0), impact: 'info', text: 'Danach dünner Handel.' });
    const d0 = new Date(from);
    for (let m = 0; m < 4; m++) {
      const z = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + m + 1, 0)), t = Date.UTC(z.getUTCFullYear(), z.getUTCMonth(), z.getUTCDate() - (z.getUTCDay() + 2) % 7, 8), q = z.getUTCMonth() % 3 === 2;
      L.push({ id: 'opt' + t, type: 'opt', name: q ? 'Großer Optionsverfall bei Bitcoin (Quartal)' : 'Optionsverfall bei Bitcoin (Monat)', t, impact: 'info', text: 'Bei der Börse Deribit laufen viele Optionen auf Bitcoin und Ethereum aus. Rund um die Uhrzeit kann es kurz unruhig werden.' });
    }
    return L.filter(e => e.t >= from && e.t < to).sort((a, b) => a.t - b.t);
  }

  // Üblicher Tagesverlauf bei Bitcoin, gemessen an 996 Werktagen und 40 US-Feiertagen (2023 bis Dez. 2026), Bewegung je Stunde gegen den Werktags-Schnitt:
  // 5 bis 14 Uhr 0,77-mal, 15 bis 18 Uhr 1,55-mal, danach 1,1-mal. Sind die US-Börsen zu, 15 bis 18 Uhr nur 0,94-mal. Wochenende rund 40 % weniger als unter der Woche
  function dayPlan(t) {
    const P = (x, o) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna', ...o }).format(new Date(x)), d = P(t, { year: 'numeric', month: '2-digit', day: '2-digit' }), wd = P(t, { weekday: 'short' }).slice(0, 2), h = x => +P(x, { hour: '2-digit', hour12: false }).replace(/\D/g, '') % 24;
    if (['Sa', 'Su'].includes(wd)) return { kind: 'we', text: 'Am Wochenende bewegt sich Bitcoin meist rund 40 % weniger als unter der Woche, am ehesten noch am Abend.' };
    const a = h(et(d, 9, 0)), b = h(et(d, 12, 0));
    if (US_CLOSED[d]) return { kind: 'zu', text: `Die US-Börsen sind zu. Der übliche Schub zwischen ${a} und ${b} Uhr fällt dann meist weg, der Tag verläuft ruhiger.` };
    return { kind: 'wt', text: `Bis ${a - 1} Uhr ist es meist ruhig. Am lebhaftesten wird es zwischen ${a} und ${b} Uhr, wenn die US-Börsen öffnen: Da bewegt sich Bitcoin im Schnitt doppelt so stark wie am Vormittag.` };
  }

  // ---------- Ausblick: Wie weit kann es bis morgen gehen? ----------
  // Stärke = Mischung der Tagesspannen (letzter Tag, 5, 22 und 90 Tage) mal Wochentag. Die Spanne kommt aus den eigenen letzten 700 Tagen:
  // Wie weit ging es am Tag danach nach unten und nach oben, gemessen an dieser Stärke?
  // Test mit Bitcoin (3.637 Abende, 2017 bis Dez. 2026): In 80 bis 81 % der Fälle blieb der Kurs volle 24 Stunden im 80-%-Bereich.
  // Chance, dass ein Stop erreicht wird: vorhergesagt 14 / 26 / 33 / 56 %, eingetreten 14 / 27 / 35 / 58 %.
  // Die Richtung des nächsten Tages ließ sich dagegen nicht vorhersagen: Ampel 2023 bis 2026 zu 50,0 % richtig.
  const qSorted = (a, p) => { const k = p * (a.length - 1), f = Math.floor(k); return a[f] + (a[Math.min(a.length - 1, f + 1)] - a[f]) * (k - f); };
  function outlook(k, o = {}) {
    const n = k.length; if (n < 200) return { error: 'Zu wenig Tageskurse' };
    const now = o.now || Date.now(), last = n - 1, price = o.price > 0 ? o.price : k[last].c, cum = new Float64Array(n + 1), TR = new Float64Array(n);
    for (let i = 0; i < n; i++) { const pc = i ? k[i - 1].c : k[i].o; TR[i] = Math.max(k[i].h - k[i].l, Math.abs(k[i].h - pc), Math.abs(k[i].l - pc)) / pc; cum[i + 1] = cum[i] + TR[i]; }
    const m = (i, w) => (cum[i + 1] - cum[i + 1 - w]) / w, str = i => 0.15 * TR[i] + 0.35 * m(i, 5) + 0.3 * m(i, 22) + 0.2 * m(i, 90);
    const full = k[last].t + 864e5 <= now ? last : last - 1, lo = [], hi = [], wk = [], W = Array.from({ length: 7 }, () => [0, 0]); let all = 0;
    for (let i = Math.max(90, full - 701); i < full; i++) {
      const s = str(i), c = k[i].c, r = TR[i + 1] / s, w = W[new Date(k[i + 1].t).getUTCDay()];
      lo.push((k[i + 1].l / c - 1) / s); hi.push((k[i + 1].h / c - 1) / s); w[0] += r; w[1]++; all += r;
      if (i + 7 <= full) wk.push((k[i + 7].c / c - 1) / s);
    }
    const cnt = lo.length, fac = d => W[d][1] >= 15 ? (W[d][0] / W[d][1]) / (all / cnt) : 1;
    // Der laufende Tag zählt erst mit, wenn er zu mindestens 60 % vorbei ist
    const j = full === last || (now - k[last].t) / 864e5 >= 0.6 ? last : last - 1, day = new Date(now).getUTCDay(), fr = (now % 864e5) / 864e5;
    const wdf = 0.25 + 0.75 * (fac(day) * (1 - fr) + fac((day + 1) % 7) * fr), S0 = str(j), S = S0 * wdf;
    // Selbsttest: Spanne nur aus den älteren Tagen bestimmen und an den letzten 180 Tagen prüfen
    const T = Math.min(180, Math.floor(cnt / 3)), srt = a => a.slice().sort((x, y) => x - y), oL = srt(lo.slice(0, cnt - T)), oH = srt(hi.slice(0, cnt - T)), a10 = qSorted(oL, 0.1), a90 = qSorted(oH, 0.9);
    let hit = 0; for (let i = cnt - T; i < cnt; i++) { const f = 0.25 + 0.75 * fac(new Date(k[full - cnt + i + 1].t).getUTCDay()); if (lo[i] >= a10 * f && hi[i] <= a90 * f) hit++; }
    const L = srt(lo), H = srt(hi), K = srt(wk), qs = a => Array.from({ length: 41 }, (_, i) => +qSorted(a, i / 40).toFixed(4)), rng = (f, a, b, key) => { let x = k[b][key]; for (let i = a; i < b; i++) x = f(x, k[i][key]); return x; };
    return { price, S, wdf, lo: price * (1 + qSorted(L, 0.1) * S), hi: price * (1 + qSorted(H, 0.9) * S), lo7: price * (1 + qSorted(K, 0.1) * S0), hi7: price * (1 + qSorted(K, 0.9) * S0),
      qLo: qs(L), qHi: qs(H), atr: m(j, 14) * price, lo3: rng(Math.min, last - 2, last, 'l'), hi3: rng(Math.max, last - 2, last, 'h'), hit: hit / T, hitN: T, days: cnt, t: now, bars: k.slice(-30).map(b => [b.t, b.l, b.h]) };
  }
  // Chance, dass ein bestimmter Kurs in den nächsten 24 Stunden erreicht wird
  function hitChance(O, level) {
    if (!O || O.error || !(level > 0)) return null;
    const z = (level / O.price - 1) / O.S, q = z < 0 ? O.qLo : O.qHi, n = q.length - 1;
    let c; if (z <= q[0]) c = 0; else if (z >= q[n]) c = 1; else { let i = 0; while (i < n - 1 && q[i + 1] < z) i++; c = (i + (z - q[i]) / ((q[i + 1] - q[i]) || 1)) / n; }
    return z < 0 ? c : 1 - c;
  }
  const chanceTxt = p => p == null ? '–' : p < 0.03 ? 'unter 3\u00a0%' : p > 0.9 ? 'über 90\u00a0%' : `etwa ${p < 0.1 ? Math.round(p * 100) : Math.round(p * 20) * 5}\u00a0%`;
  // Anteil der Tage, an denen Bitcoin 1 bzw. 7 Tage später höher stand, je Ampel-Stufe (2016 bis Dez. 2026)
  const UP_NEXT = { ssell: [49, 49], sell: [49, 49], neutral: [52, 54], buy: [53, 54], sbuy: [54, 62] };

  // ---------- Offene Trades ----------
  const TSYM = sym => sym === 'GOLD' ? 'PAXG' : sym, tName = sym => sym === 'PAXG' ? 'Gold' : meta(sym).name;
  function cleanTrades(list) {
    const out = [], num = v => +v > 0 && +v < 1e12 ? +v : null;
    for (const x of Array.isArray(list) ? list : []) {
      if (!x || typeof x !== 'object' || out.length >= 20) continue;
      const sym = TSYM(normSym(x.sym)), e = num(x.e), stop = num(x.stop); if (!sym || !e) continue;
      out.push({ id: String(x.id || `${sym}-${Math.round(+x.t || 0)}`).replace(/[^\w-]/g, '').slice(0, 40), sym, dir: +x.dir === -1 ? -1 : 1, e, stop, s0: num(x.s0) || stop, target: num(x.target), qty: num(x.qty), t: Math.max(0, +x.t || 0), ts: Math.max(0, +x.ts || +x.t || 0), src: ['trend', 'signal'].includes(x.src) ? x.src : 'own' });
    }
    return out;
  }
  // Runde Kurse für Prognosen (rund 0,2 % genau, mehr wäre Scheingenauigkeit). ref: Kurs, nach dem gerundet wird, damit ein Bereich einheitlich aussieht
  const kurz = (x, ref) => { if (!(x > 0)) return '–'; const s = Math.pow(10, Math.floor(Math.log10(ref > 0 ? ref : x) - 2.3)); return de(Math.round(x / s) * s, s < 1 ? Math.round(-Math.log10(s)) : 0); };
  // Preis so runden, wie man ihn als Order eingibt (vier gültige Stellen), und so anzeigen
  const tick = x => { const s = Math.pow(10, Math.floor(Math.log10(x)) - 3); return +(Math.round(x / s) * s).toPrecision(4); };
  const pxT = v => v == null || !isFinite(v) ? '–' : de(v, v >= 1000 ? 0 : v >= 10 ? 2 : v >= 1 ? 3 : 4) + '\u00a0$';
  // Tagesschluss der Kryptobörsen (0 Uhr UTC) in Wiener Zeit: im Winter 1 Uhr, im Sommer 2 Uhr
  const closeAt = now => `${+new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hour12: false }).format(new Date((Math.floor(now / 864e5) + 1) * 864e5)) % 24} Uhr`;
  // Reihenfolge der Trades: das Dringendste zuerst
  const ACT_ORD = ['stopped', 'close', 'touched', 'target', 'risk', 'set', 'wait', 'trail', 'wind', 'nodata', 'keep'], tradeSort = L => L.slice().sort((a, b) => ACT_ORD.indexOf(a.act) - ACT_ORD.indexOf(b.act));
  // Was tun mit einem offenen Trade? O = Ausblick des Werts, ctx: { amp: Ampel (total, verdict), t4: 4-Std.-Trend, rule: Trend-Regel, news, ev: nächste Termine, acc: Kontogröße, m: Betrag → Text }
  // Aus dem Test mit rund 5.000 Bitcoin-Trades (2018 bis Dez. 2026): Jeden Abend alles zu schließen kostete am meisten. Nachziehen, Einstand oder
  // Schließen bei Gegenwind änderten den Gewinn im Schnitt kaum. Deshalb: nur eingreifen, wenn es einen klaren Grund gibt, und den Stop nie lockern.
  function tradeCheck(t, O, ctx = {}) {
    const d = t.dir, side = d === 1 ? 'Long' : 'Short', B = { ...t, name: tName(t.sym), side, why: [] };
    if (!O || O.error || !(O.price > 0)) return { ...B, c: 'grey', act: 'nodata', label: 'Keine Kurse', text: 'Für diesen Wert fehlen gerade die Kurse. Bitte selbst prüfen.' };
    const p = O.price, A = O.atr, e = t.e, risk = t.s0 && d * (e - t.s0) > 0 ? Math.abs(e - t.s0) : null, r = e && risk ? d * (p - e) / risk : null, why = B.why, m$ = ctx.m || (x => de(x, 0) + ' $');
    Object.assign(B, { price: p, r, pl: e ? d * (p / e - 1) : null, plAbs: t.qty && e ? t.qty * d * (p - e) : null, pStop: t.stop && d * (p - t.stop) > 0 ? hitChance(O, t.stop) : null, pTarget: t.target && d * (t.target - p) > 0 ? hitChance(O, t.target) : null });
    const v = ctx.amp ? d * ctx.amp.total : null, warn = ctx.news && ctx.news.warn, trend = t.src === 'trend' && d === 1 && ctx.rule;
    if (v != null) why.push({ c: v > 0.1 ? 'green' : v < -0.1 ? 'red' : 'yellow', text: `Trend ${ctx.amp.verdict.w || ctx.amp.verdict.label} ${v > 0.1 ? 'stützt deinen Trade' : v < -0.1 ? 'spricht gegen deinen Trade' : 'gibt keine Richtung vor'}` });
    if (ctx.t4 != null) why.push({ c: ctx.t4 === d ? 'green' : ctx.t4 === -d ? 'red' : 'yellow', text: `4-Std.-Trend ${ctx.t4 === 1 ? 'aufwärts' : ctx.t4 === -1 ? 'abwärts' : 'seitwärts'}${ctx.t4 ? (ctx.t4 === d ? ': passt' : ': gegen dich') : ''}` });
    if (ctx.news && !warn && ctx.news.rel >= 2 && Math.abs(ctx.news.sent) > 0.15) { const g = Math.sign(ctx.news.sent) === d; why.push({ c: g ? 'green' : 'red', text: `Nachrichten zu ${B.name} eher ${ctx.news.sent > 0 ? 'positiv' : 'negativ'}` }); }
    for (const x of ctx.ev || []) if (x.impact === 'hoch') why.push({ c: 'yellow', text: `${x.when || ''} ${x.name}: Rund um den Termin springt der Kurs oft${{ cpi: ', bei Bitcoin im Schnitt 1,8-mal so stark wie sonst', fomc: ', bei Bitcoin im Schnitt 2,1-mal so stark wie sonst', nfp: ', bei Bitcoin im Schnitt 1,4-mal so stark wie sonst' }[x.type] || ''}`.trim() });
    const loss = t.qty && t.stop && e ? t.qty * Math.max(0, d * (e - t.stop)) : null;
    if (loss && ctx.acc > 0 && loss / ctx.acc > 0.03) why.push({ c: 'red', text: `Beim Stop verlierst du ${m$(loss)}, das sind ${de(loss / ctx.acc * 100, 0)} % von deinem Konto (${m$(ctx.acc)}). Üblich sind 1 bis 2 %` });
    // Neuer Stop: beim Trend-Trade laut Regel, sonst knapp hinter Hoch/Tief der letzten 3 Tage (mindestens eine übliche Tagesspanne Abstand).
    // Ist der Trade eine Tagesspanne im Plus, mindestens auf den Einstieg
    let cand = trend && ctx.rule.code === 'in' ? ctx.rule.stop : d === 1 ? Math.min(O.lo3 - 0.1 * A, p - A) : Math.max(O.hi3 + 0.1 * A, p + A);
    if (!trend && e && d * (p - e) >= A && d * (cand - e) < 0) cand = e;
    cand = tick(cand);
    const out = (c, act, label, text, x = {}) => ({ ...B, c, act, label, text, ...x }), au = t.sym === 'PAXG' ? ' Goldkurs vom Token PAXG, vergleich ihn kurz mit deinem Broker.' : '';
    // Seit der letzten Änderung berührt? Es zählen nur Kerzen, die danach begonnen haben
    let tl = p, th = p; if (t.ts) for (const [b, l, h] of O.bars || []) if (b >= t.ts) { if (l < tl) tl = l; if (h > th) th = h; }
    const bad = d === 1 ? tl : th, good = d === 1 ? th : tl, side2 = d === 1 ? 'unter' : 'über', rule = trend && ['in', 'entry'].includes(ctx.rule.code), done = 'Ist er schon zu, tippe in der App auf „Geschlossen“';
    if (t.target && d * (p - t.target) >= 0) return out('green', 'target', 'Ziel erreicht: Gewinn mitnehmen', `Der Kurs (${pxT(p)}) hat dein Ziel (${pxT(t.target)}) erreicht.${au}`);
    if (rule && t.stop && d * (bad - t.stop) <= 0) return out('yellow', 'wait', 'Unter dem Stop: Tagesschluss zählt', `Der Kurs war bei ${pxT(bad)}, dein Stop liegt bei ${pxT(t.stop)}. Mit fester Stop-Order ist der Trade schon zu. Ohne Order zählt nach der Trend-Regel der Tagesschluss um ${closeAt(ctx.now || Date.now())}: Liegt er unter dem Stop, am Morgen schließen.${au}`);
    if (t.stop && d * (p - t.stop) <= 0) return out('red', 'stopped', 'Stop erreicht: schließen', `Der Kurs (${pxT(p)}) liegt ${side2} deinem Stop (${pxT(t.stop)}). Ist der Trade noch offen, jetzt schließen. ${done}.${au}`);
    if (trend && ['exit', 'out'].includes(ctx.rule.code)) return out('red', 'close', 'Schließen: Trend gebrochen', `Nach der Trend-Regel ist der Trade vorbei: Der Tagesschluss lag unter dem Stop oder unter dem 20-Tage-Tief.`);
    if (t.stop && d * (bad - t.stop) <= 0) return out('red', 'touched', 'Stop wurde berührt. Noch offen?', `Der Kurs war kurz bei ${pxT(bad)}, also ${side2} deinem Stop (${pxT(t.stop)}). ${done}. Ist er noch offen, fehlt eine Stop-Order bei deiner Börse: Setz sie jetzt oder schließ den Trade.${au}`);
    if (t.target && d * (good - t.target) >= 0) return out('green', 'target', 'Ziel wurde erreicht. Noch offen?', `Der Kurs war bei ${pxT(good)}, dein Ziel ist ${pxT(t.target)}. ${done}. Ist er noch offen, nimm den Gewinn mit oder zieh den Stop nach.${au}`);
    if (warn) return out('red', 'risk', 'Risikomeldung: schließen prüfen', `„${warn.title}“ (${warn.src}). Prüfe, ob das deinen Trade betrifft. Im Zweifel verkleinern oder schließen.`);
    if (!e && !t.stop) return v != null && v < -0.1 ? out('yellow', 'wind', 'Gegenwind: Stop prüfen', 'Die Indikatoren zeigen gegen dich. Trag Einstieg und Stop in der App bei „Meine offenen Trades“ ein, dann rechnet das Update genauer.')
      : out('green', 'keep', 'Laufen lassen', 'Einstieg und Stop fehlen noch. Trag sie in der App bei „Meine offenen Trades“ ein, dann rechnet das Update genauer.');
    if (!t.stop) return out('red', 'set', `Stop setzen bei ${pxT(cand)}`, 'Ohne Stop kann ein einziger Trade sehr viel Geld kosten. Der Vorschlag liegt ' + (trend ? 'dort, wo ihn die Trend-Regel hat.' : `knapp ${d === 1 ? 'unter dem Tief' : 'über dem Hoch'} der letzten 3 Tage.`), { newStop: cand, pNew: hitChance(O, cand) });
    if ((trend || (r != null ? r >= 1 : d * (p - e) >= A)) && d * (cand - t.stop) > 0.2 * A && d * (p - cand) > 0) {
      const safe = e ? d * (cand - e) / e : 0;
      return out('yellow', 'trail', `Stop nachziehen: ${pxT(t.stop)} → ${pxT(cand)}`, safe > 0.001 ? `Damit sind mindestens ${de(safe * 100, 1)} % Gewinn gesichert.` : Math.abs(safe) <= 0.001 ? 'Damit steigst du im schlimmsten Fall ungefähr ohne Verlust aus.' : 'Damit wird der mögliche Verlust kleiner.', { newStop: cand, pNew: hitChance(O, cand) });
    }
    if (v != null && (v < -0.5 || (v < -0.1 && ctx.t4 === -d))) return out('yellow', 'wind', 'Gegenwind: Stop nicht lockern', 'Die Indikatoren zeigen gegen dich. Nicht nachkaufen und den Stop nie weiter weg setzen. Lieber aussteigen ist auch in Ordnung: Im Test war das hier im Schnitt weder besser noch schlechter.');
    return out('green', 'keep', 'Laufen lassen', rule ? `Der Stop bleibt, wo er ist. Nach der Trend-Regel zählt er erst zum Tagesschluss um ${closeAt(ctx.now || Date.now())}.` : 'Der Stop bleibt, wo er ist.');
  }

  // ---------- Flash Crash: Kaufkurse ----------
  // Geprüft an Bitcoin-Minutenkursen (2017 bis 22.12.2026). Bezug ist der Kurs vom Abend, neu gesetzt nur bei mehr als 5 % Abweichung:
  //   −15 %: 39-mal berührt, einen Tag später 32-mal höher (Mitte +6,5 %), nach 3 Tagen 31-mal (Mitte +9,5 %). −20 %: 9-mal, −25 %: 3-mal
  //   Von Hand gekauft, 10 Minuten nach dem Alarm: 31 von 39 (Mitte +5,6 %), nach 30 Minuten: 29 von 39 (Mitte +4,0 %)
  //   Außerhalb der Kaufzone nach 3 Tagen verkauft: Ø +8,8 %, 26 von 34 im Gewinn. In der Kaufzone gekauft und behalten: 5 von 5 im Plus
  //   Vorwarnung bei −10 %: 131-mal, in 31 % ging es bis zum nächsten Abend auf −15 %
  // Die Alts fallen im Crash stärker. Der Faktor macht ihre Kaufkurse etwa gleich selten wie bei Bitcoin (aus Tageskursen 2021 bis Mai 2026, nicht auf Minuten geprüft)
  const CRASH = { lv: [0.15, 0.2, 0.25], pre: 0.1, drift: 0.05, f: { BTC: 1, ETH: 1.3, SOL: 1.6, XRP: 1.4 }, days: 3, slip: 0.03, wide: 0.05 };
  const crashRef = (old, p) => !(p > 0) ? (old > 0 ? old : null) : !(old > 0) || Math.abs(p / old - 1) > CRASH.drift ? +p.toPrecision(6) : old;
  function crashLevels(sym, ref) {
    if (!(ref > 0)) return null; const f = CRASH.f[sym] || 1.5;
    return { ref, pre: tick(ref * (1 - CRASH.pre * f)), lv: CRASH.lv.map(x => tick(ref * (1 - x * f))), pct: CRASH.lv.map(x => Math.round(x * f * 100)) };
  }
  // Stufe: 0 = ruhig, 0.5 = Vorwarnung, 1 bis 3 = so viele Kaufkurse sind erreicht
  function crashStage(sym, ref, p) { const L = crashLevels(sym, ref); return !L || !(p > 0) ? 0 : p <= L.lv[2] ? 3 : p <= L.lv[1] ? 2 : p <= L.lv[0] ? 1 : p <= L.pre ? 0.5 : 0; }
  // Kaufzettel: Crash-Kasse in drei gleiche Teile, jeder Teil nach den Anteilen im Plan (Beträge in USD).
  // Unter 10 $ nimmt kaum eine Börse eine Order an: Solche Anteile gehen an den größten Wert
  function crashPlan(sp, R) {
    const w = (sp && sp.w) || {}, cash = Math.max(0, +(sp && sp.crash) || 0), part = cash / 3; let act = LT.filter(a => +w[a.sym] > 0); if (!act.length) act = [LT[0]];
    const W = a => +w[a.sym] > 0 ? +w[a.sym] : 1, list = act.slice().sort((a, b) => W(b) - W(a)), sum = () => list.reduce((x, a) => x + W(a), 0);
    if (cash > 0) while (list.length > 1 && part * W(list[list.length - 1]) / sum() < 10) list.pop();
    const total = sum();
    return { cash, part, rows: act.map(a => { const L = crashLevels(a.sym, R && R[a.sym]), amt = cash > 0 && list.includes(a) ? part * W(a) / total : 0; return { sym: a.sym, name: a.name, amt, L, parts: L ? L.lv.map((p, i) => ({ p, pct: L.pct[i], amt, qty: amt > 0 ? amt / p : null })) : [] }; }) };
  }
  // Fertige Kaufliste für erreichte Kaufkurse. fresh = [{ s, n: erreichte Stufe, was: schon gemeldete Stufe }], q = Kurse jetzt
  function crashBuys(P, fresh, q) {
    return fresh.map(f => {
      const r = P.rows.find(x => x.sym === f.s), k = f.n - f.was, name = ltAsset(f.s).name; if (!r || !r.L) return { s: f.s, name, none: true };
      return { s: f.s, name, k, part: `Teil ${k > 1 ? `${f.was + 1} bis ${f.n}` : f.n} von 3`, amt: r.amt * k, qty: r.amt > 0 && q[f.s] > 0 ? r.amt * k / q[f.s] : null, lim: tick(r.L.lv[f.n - 1] * (1 + CRASH.slip)), next: r.L.lv.slice(f.n) };
    });
  }
  // Was aus einem Crash-Kauf wird: in der Kaufzone behalten, sonst nach drei Tagen verkaufen. h = { lv: Kaufkurs, t: Zeit, z: Kaufzone beim Kauf }
  function crashFollow(h, price, zone, now) {
    const d = Math.floor((now - h.t) / 864e5), code = h.z || zone ? 'keep' : d >= CRASH.days ? 'sell' : 'hold';
    return { d, code, chg: price > 0 && h.lv > 0 ? price / h.lv - 1 : null, text: code === 'keep' ? 'Kaufzone, also behalten.' : code === 'sell' ? 'Drei Tage sind um, laut Plan verkaufen.' : `Tag ${d + 1} von ${CRASH.days}, laufen lassen.` };
  }
  // Lage jetzt: ruhig, Vorwarnung, Kaufkurs erreicht oder nur ein einzelner Altcoin gefallen
  function crashNow(R, q, syms) {
    if (!(R && R.BTC > 0) || !(q && q.BTC > 0)) return null;
    const drop = 1 - q.BTC / R.BTC, list = syms.filter(s => R[s] > 0 && q[s] > 0).map(s => ({ s, ref: R[s], p: q[s], chg: q[s] / R[s] - 1, n: crashStage(s, R[s], q[s]), wide: s === 'BTC' || drop >= CRASH.wide })), L = crashLevels('BTC', R.BTC);
    return { drop, list, gap: 1 - L.lv[0] / q.BTC, code: list.some(x => x.wide && x.n >= 1) ? 'buy' : list[0].n > 0 ? 'pre' : list.some(x => x.n >= 1) ? 'solo' : 'calm' };
  }
  // ---------- Geld-Rotation: Bitcoin, Gold, Aktien oder USDC ----------
  // Einmal pro Woche: Liegt ein Wert über seiner 200-Tage-Linie, bekommt er seinen Anteil, sonst wartet das Geld in USDC.
  // Bitcoin bekommt in der Kaufzone den halben Anteil. Je stärker ein Wert schwankt, desto kleiner ist sein Anteil.
  // t = Ziel für die Schwankung des ganzen Topfs pro Jahr, geprüft mit Tageskursen seit 2013 (tests/research/rotation)
  const ROT = {
    lv: { low: { t: 0.1, name: 'Vorsichtig' }, mid: { t: 0.2, name: 'Ausgewogen' }, high: { t: 0.5, name: 'Mutig' } }, step: 0.05, band: 0.0999,
    A: [{ k: 'B', name: 'Bitcoin', sym: 'BTC', cap: 0.5 }, { k: 'G', name: 'Gold', sym: 'PAXG', cap: 0.7 }, { k: 'A', name: 'Aktien', sym: 'SP500', cap: 0.7 }]
  };
  const rotWeek = now => { const d = Math.floor(now / 864e5); return (d - (d + 3) % 7) * 864e5; }; // Montag 0 Uhr UTC dieser Woche
  // Kurs, 200-Tage-Linie und Schwankung pro Jahr aus Tagesschlüssen vor asOf. wd: nur Montag bis Freitag zählen (Gold, Aktien)
  function rotStat(k, o = {}) {
    const x = (k || []).filter(r => r.c > 0 && r.t < (o.asOf || Infinity) && (!o.wd || ![0, 6].includes(new Date(r.t).getUTCDay()))), n = x.length, m = o.wd ? 60 : 87; if (n < 200) return null;
    let s = 0; for (let i = n - 200; i < n; i++) s += x[i].c;
    const r = []; for (let i = n - m; i < n; i++) r.push(Math.log(x[i].c / x[i - 1].c));
    const a = r.reduce((p, q) => p + q, 0) / m, vol = Math.sqrt(r.reduce((p, q) => p + (q - a) ** 2, 0) / (m - 1) * (o.wd ? 252 : 365));
    return { p: x[n - 1].c, sma: s / 200, vol, d: x[n - 1].t };
  }
  function cleanRot(x) {
    const s = x && typeof x === 'object' ? x : {}, n = v => Math.min(1e9, Math.max(0, +v || 0)), h = s.h && typeof s.h === 'object' && +s.h.t > 0 ? s.h : null, u = s.use || {};
    return { lv: ROT.lv[s.lv] ? s.lv : 'mid', use: { B: u.B !== false, G: u.G !== false, A: u.A !== false, X: u.X !== false }, amt: n(s.amt), inn: n(s.inn),
      h: h ? { t: +h.t, t0: +h.t0 > 0 ? +h.t0 : +h.t, C: n(h.C), ...altClean(h.X, n), ...Object.fromEntries(ROT.A.filter(a => h[a.k] && +h[a.k].u > 0 && +h[a.k].p > 0).map(a => [a.k, { u: n(h[a.k].u), p: +h[a.k].p }])) } : null };
  }
  // Zielaufteilung. st = { B, G, A: rotStat oder null }, zone = ist Bitcoin in der Kaufzone?
  function rotPlan(st, zone, cfg) {
    const r = cleanRot(cfg), act = ROT.A.filter(a => r.use[a.k]), t = ROT.lv[r.lv].t / Math.sqrt(act.length || 1);
    const rows = act.map(a => { const x = st && st[a.k]; if (!x) return { ...a, nodata: true, on: 0, base: 0 }; const up = x.p > x.sma, on = up ? 1 : a.k === 'B' && zone ? 0.5 : 0; return { ...a, ...x, up, on, zone: a.k === 'B' && !!zone, dist: x.p / x.sma - 1, base: Math.min(t / x.vol, a.cap) }; });
    const sum = Math.max(1, rows.reduce((p, x) => p + x.base, 0)), w = { B: 0, G: 0, A: 0 }, fine = {};
    for (const x of rows) { fine[x.k] = x.base / sum * x.on; w[x.k] = Math.round(fine[x.k] / ROT.step) * ROT.step; }
    while (w.B + w.G + w.A > 1 + 1e-9) { const k = Object.keys(fine).sort((a, b) => (w[b] - fine[b]) - (w[a] - fine[a]))[0]; w[k] -= ROT.step; }
    for (const x of rows) x.w = w[x.k] = +w[x.k].toFixed(2);
    w.C = +(1 - w.B - w.G - w.A).toFixed(2); return { w, rows, lv: r.lv };
  }
  // Begründung je Wert in einem Satz
  function rotWhy(x) {
    if (x.nodata) return { c: 'grey', text: 'Kurs fehlt gerade, dieser Anteil bleibt wie er ist.' };
    const d = de(Math.abs(x.dist) * 100, Math.abs(x.dist) < 0.1 ? 1 : 0) + ' %';
    return x.up ? { c: 'green', text: `${d} über der 200-Tage-Linie, der Trend zeigt nach oben.` } : x.on ? { c: 'yellow', text: `${d} unter der 200-Tage-Linie, aber in der Kaufzone: halber Anteil.` } : { c: 'red', text: `${d} unter der 200-Tage-Linie, das Geld wartet in USDC.` };
  }
  const ROTN = { B: 'Bitcoin', G: 'Gold', A: 'Aktien', X: 'Chancen', C: 'USDC' };
  const rotSplit = w => ['B', 'A', 'G', 'X', 'C'].filter(k => w[k] > 0.004).map(k => `${ROTN[k]} ${Math.round(w[k] * 100)} %`).join(', ');
  // Wert des Topfs heute: h = Beträge und Kurse beim letzten Umschichten, px = Kurse jetzt (px.X = Kurse der Altcoins)
  function rotValue(h, px) {
    const v = { B: 0, G: 0, A: 0, X: 0, C: h ? h.C : 0 }, x = {}; if (h) for (const a of ROT.A) { const q = h[a.k]; if (q) v[a.k] = q.u * (px && px[a.k] > 0 ? px[a.k] / q.p : 1); }
    if (h) for (const [s, q] of Object.entries(h.X || {})) { x[s] = q.u * (px && px.X && px.X[s] > 0 ? px.X[s] / q.p : 1); v.X += x[s]; }
    const total = v.B + v.G + v.A + v.X + v.C; return { total, v, x, w: Object.fromEntries(Object.entries(v).map(([k, y]) => [k, total > 0 ? y / total : 0])) };
  }
  // Was ist zu verschieben? Nur wenn ein Wert neu dazukommt, ganz rausfliegt oder sein Anteil um 10 Punkte daneben liegt. ap = altPlan (Chancen-Topf), falls schon berechnet
  // tgt = Aufteilung nach der Regel, to = Aufteilung nach diesen Schritten, X = Beträge der Altcoins danach
  function rotMoves(plan, cfg, px, ap) {
    const r = cleanRot(cfg), start = !r.h, V = start ? { total: r.amt, v: { B: 0, G: 0, A: 0, X: 0, C: r.amt }, x: {}, w: { B: 0, G: 0, A: 0, X: 0, C: 1 } } : rotValue(r.h, px), T = V.total, K = ['B', 'G', 'A'];
    const { X, moves: alt, xs } = altMoves(ap, r, V), tgt = { B: plan.w.B * (1 - xs), G: plan.w.G * (1 - xs), A: plan.w.A * (1 - xs), X: xs };
    for (const x of plan.rows) if (x.nodata) tgt[x.k] = V.w[x.k]; // ohne Kurs nichts verschieben
    tgt.C = Math.max(0, 1 - tgt.B - tgt.G - tgt.A - xs);
    const flip = K.filter(k => (tgt[k] > 0) !== (V.w[k] > 0.001)), dev = Math.max(...K.map(k => Math.abs(tgt[k] - V.w[k]))); let core = start ? r.amt > 0 : flip.length > 0 || dev > ROT.band;
    const mv = to => K.map(k => ({ k, name: ROT.A.find(a => a.k === k).name, d: (to[k] - V.w[k]) * T, all: to[k] === 0 })).filter(m => Math.abs(m.d) > Math.max(1, T * 0.005));
    let to = tgt, moves = core ? mv(tgt) : []; if (core && !start && !moves.length) core = false;
    if (!core && !start) { // Bitcoin, Gold und Aktien bleiben. Altcoins zahlt das USDC, reicht es nicht, der größte Anteil
      to = { ...V.w, X: xs }; to.C = 1 - to.B - to.G - to.A - xs; if (to.C < -1e-9 && alt.length) { const k = K.slice().sort((a, b) => to[b] - to[a])[0]; to[k] = Math.max(0, to[k] + to.C); moves = mv(to); } to.C = Math.max(0, 1 - to.B - to.G - to.A - xs);
    }
    moves = moves.concat(alt).sort((a, b) => (a.d > 0) - (b.d > 0) || Math.abs(b.d) - Math.abs(a.d)); return { act: core || alt.length > 0, start, core, V, tgt, to, X, moves, flip };
  }
  // „Erledigt“: neue Aufteilung zu den Kursen von jetzt merken. Bei Altcoins bleiben Kaufkurs (e) und Kauftag (t) stehen
  function rotDone(cfg, M, px, now) {
    const r = cleanRot(cfg), T = M.V.total, old = (r.h && r.h.X) || {}, h = { t: now, t0: r.h ? r.h.t0 : now, C: M.to.C * T, X: {} }; for (const a of ROT.A) if (M.to[a.k] > 0) { if (px[a.k] > 0) h[a.k] = { u: M.to[a.k] * T, p: px[a.k] }; else if (r.h && r.h[a.k]) h[a.k] = r.h[a.k]; }
    for (const [s, u] of Object.entries(M.X)) { const p = px.X && px.X[s] > 0 ? px.X[s] : null; if (p) h.X[s] = { u, p, e: old[s] ? old[s].e : p, t: old[s] ? old[s].t : now }; else if (old[s]) h.X[s] = old[s]; }
    return cleanRot({ ...r, h, inn: r.h ? r.inn : T });
  }

  // ---------- Chancen-Topf: kleine Beträge in starke Altcoins ----------
  // Teil der Rotation, geprüft einmal pro Woche mit dem Wochenschluss. Offen ist er nur, solange Bitcoin über seiner 100-Tage-Linie schließt.
  // Kauf: höchster Schluss seit 60 Tagen, über der eigenen 100-Tage-Linie und 90 Tage lang stärker als Bitcoin. Je Coin 1, 2 oder 3 % vom ganzen Topf, höchstens 5 Coins, höchstens 2 je Thema.
  // Verkauf: Coin oder Bitcoin schließt unter der 100-Tage-Linie. Wächst ein Coin auf mehr als das Dreifache des Startanteils, wird der Teil darüber verkauft.
  // Test 2018 bis Dezember 2026 (jede Woche die 40 größten Coins von damals, auch abgestürzte, 0,4 % Kosten je Seite): tests/research/alt
  // f = Fundament (2 stark, 1 mittel, 0 schwach), Stand ALT.t: Einnahmen, Nutzung und ob beim Coin etwas davon ankommt. Es dient nur der Auswahl und Information, gekauft wird nach dem Trend
  const ALT = {
    s: { low: 0.01, mid: 0.02, high: 0.03 }, max: 5, per: 2, cut: 3, n: 100, hi: 60, r: 90, t: Date.UTC(2026, 11, 23),
    T: [ // l = Lage des Themas, gleicher Stand
      { k: 'ki', name: 'KI', l: 'Die KI-Blase hat schon Luft verloren: Nvidia fiel von Oktober bis Dezember 2026 um 50 %, und KI-Coins sanken im November stärker als Bitcoin. Setzt das Thema wieder an, zeigt es der Trend.' },
      { k: 'rwa', name: 'Tokenisierung (RWA)', l: 'Aktien, Anleihen und Fonds auf der Blockchain sind 2026 bis November um 85 % auf 31 Mrd. $ gewachsen. Die Coins hatten bisher wenig davon, weil die Gebühren meist bei den Firmen bleiben.' },
      { k: 'l1', name: 'Blockchains', l: 'Viel Nutzung haben Ethereum, Solana, BNB und Tron. Bei Sui, Avalanche und XRP ist sie im Verhältnis zum Preis klein.' },
      { k: 'defi', name: 'Börsen und Kredite (DeFi)', l: 'Projekte mit echten Einnahmen, die eigene Coins zurückkaufen, liefen 2026 meist besser als Bitcoin.' }
    ],
    A: [
      { s: 'NEAR', n: 'Near', t: 'ki', f: 0, w: 'Blockchain für KI-Agenten, nach Marktwert der größte KI-Coin. In den Anwendungen liegen aber nur rund 100 Mio. $.', g: 'Die Nutzung ist klein für einen Marktwert von rund 3 Mrd. $.' },
      { s: 'TAO', n: 'Bittensor', t: 'ki', f: 1, w: 'Netzwerk, in dem KI-Modelle gegeneinander antreten und in TAO bezahlt werden. Einnahmen hochgerechnet rund 32 Mio. $ im Jahr.', g: 'Die Einnahmen sind zuletzt gesunken.' },
      { s: 'RENDER', n: 'Render', t: 'ki', f: 1, w: 'Vermietet Rechenleistung von Grafikkarten für 3D und KI. Seit 20. Dezember entstehen 23 % weniger neue Coins.', g: 'Einer der kleinsten Coins hier, schwankt stark.' },
      { s: 'VVV', n: 'Venice', t: 'ki', f: 1, kr: 1, w: 'KI-Chat mit Fokus auf Privatsphäre. Umsatz nach eigenen Angaben über 100 Mio. $ im Jahr, ein kleiner Teil kauft VVV zurück.', g: '2026 schon rund 1.500 % gestiegen, und es entstehen mehr neue Coins, als verschwinden.' },
      { s: 'LINK', n: 'Chainlink', t: 'rwa', f: 1, w: 'Liefert Kurse und Daten an Blockchains und Banken. Einnahmen werden in LINK getauscht und zurückgelegt, zuletzt rund 4,5 Mio. $ im Monat.', g: 'Gemessen am Marktwert ist das noch wenig.' },
      { s: 'ONDO', n: 'Ondo', t: 'rwa', f: 1, w: 'Größter Anbieter tokenisierter Anlagen mit rund 4 Mrd. $. Die Gebühren kommen bisher nicht beim Coin an.', g: 'Erst rund die Hälfte aller Coins ist im Umlauf, der Rest kann den Kurs drücken.' },
      { s: 'XLM', n: 'Stellar', t: 'rwa', f: 1, w: 'Zahlungsnetz, auf dem rund 13 % der tokenisierten Anlagen liegen.', g: 'Fast keine Gebühren: gut für Nutzer, aber der Coin hat wenig davon.' },
      { s: 'CC', n: 'Canton', t: 'rwa', f: 1, kr: 1, w: 'Blockchain für Banken und Fonds, auf der Anlagen vertraulich gehandelt werden können.', g: 'Noch jung, ich habe kaum unabhängige Zahlen gefunden.' },
      { s: 'ETH', n: 'Ethereum', t: 'l1', f: 2, w: 'Mit Abstand größte Blockchain für Anwendungen: 32,5 Mrd. $ liegen dort, dazu 37 % der tokenisierten Anlagen.', g: 'Die Gebühren sind niedrig, beim Coin kommt weniger an als früher.' },
      { s: 'SOL', n: 'Solana', t: 'l1', f: 2, w: 'Schnelle, günstige Blockchain. Anwendungen mit 4 Mrd. $ nehmen dort rund 2 Mio. $ am Tag ein.', g: 'Lebt stark vom Handel, in ruhigen Zeiten sinken die Einnahmen.' },
      { s: 'BNB', n: 'BNB', t: 'l1', f: 2, w: 'Blockchain rund um die Börse Binance: 3,5 Mrd. $ in Anwendungen und 19 % der tokenisierten Anlagen.', g: 'Hängt an Binance, auch bei Ärger mit Behörden.' },
      { s: 'TRX', n: 'Tron', t: 'l1', f: 2, w: 'Wichtiges Netz zum Verschicken von Dollar-Coins: rund 90 Mrd. $ liegen dort, die Gebühren machen etwa 0,7 Mio. $ am Tag aus.', g: 'Stark von einer Person geprägt, dem Gründer Justin Sun.' },
      { s: 'XRP', n: 'XRP', t: 'l1', f: 0, w: 'Zahlungsnetz rund um die Firma Ripple. In den Anwendungen liegen nur rund 25 Mio. $.', g: 'Gemessen am Marktwert von über 40 Mrd. $ ist die Nutzung winzig.' },
      { s: 'AVAX', n: 'Avalanche', t: 'l1', f: 0, w: 'Blockchain, auf der Firmen eigene Netze bauen. Rund 410 Mio. $ in Anwendungen.', g: 'Gebühren unter 8.000 $ am Tag, das ist sehr wenig.' },
      { s: 'SUI', n: 'Sui', t: 'l1', f: 0, w: 'Schnelle Blockchain und einer der großen Gewinner von 2024. Rund 350 Mio. $ in Anwendungen.', g: 'Gebühren unter 3.000 $ am Tag, der Kurs liegt 89 % unter dem Hoch vom Jänner 2025.' },
      { s: 'HYPE', n: 'Hyperliquid', t: 'defi', f: 2, kr: 1, w: 'Handelsbörse auf der Blockchain. Fast alle Einnahmen kaufen HYPE zurück, zuletzt 88,5 Mio. $ in 30 Tagen.', g: 'Laufend kommen gesperrte Coins frei, und die Konkurrenz wächst.' },
      { s: 'SKY', n: 'Sky (früher Maker)', t: 'defi', f: 2, w: 'Gibt den Dollar-Coin USDS aus. Rund 12 Mio. $ in 30 Tagen gehen in Rückkäufe und an die Halter.', g: 'Der Gewinn hängt an den Zinsen.' },
      { s: 'UNI', n: 'Uniswap', t: 'defi', f: 2, w: 'Große Tauschbörse auf Ethereum. Gebühren kaufen UNI zurück, 2026 bisher rund 73 Mio. $.', g: 'Der Kurs fiel 2026 trotzdem um 24 %.' },
      { s: 'JUP', n: 'Jupiter', t: 'defi', f: 2, w: 'Große Handels-App auf Solana. Die Hälfte der Einnahmen kauft JUP zurück, 2026 bisher rund 34 Mio. $.', g: 'Hängt am Handel auf Solana.' },
      { s: 'AAVE', n: 'Aave', t: 'defi', f: 1, w: 'Große Kreditplattform mit rund 19 Mio. $ Einnahmen in 30 Tagen. Bei den Haltern kommt bisher wenig davon an.', g: 'In einem Crash drohen Kreditausfälle.' }
    ]
  };
  const altOf = s => ALT.A.find(a => a.s === s) || { s, n: s, t: '?' };
  const altClean = (x, n) => { const X = Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([s, q]) => /^[A-Z0-9]{1,10}$/.test(s) && q && +q.u > 0 && +q.p > 0).slice(0, 10).map(([s, q]) => [s, { u: n(q.u), p: +q.p, e: +q.e > 0 ? +q.e : +q.p, t: +q.t > 0 ? +q.t : 0 }])); return Object.keys(X).length ? { X } : {}; };
  // Aus Tagesschlüssen vor asOf: letzter Schluss, 100-Tage-Linie, höchster Schluss der 60 Tage und Veränderung in 90 Tagen
  function altStat(k, asOf) {
    const x = (k || []).filter(r => r.c > 0 && r.t < (asOf || Infinity)), n = x.length; if (n <= ALT.n) return null;
    let s = 0, h = 0; for (let i = n - ALT.n; i < n; i++) s += x[i].c; for (let i = n - ALT.hi; i < n; i++) h = Math.max(h, x[i].c);
    const f = v => +v.toPrecision(6), p = x[n - 1].c; return { p: f(p), sma: f(s / ALT.n), hi: f(h), r: +(p / x[n - 1 - ALT.r].c - 1).toFixed(4), d: x[n - 1].t };
  }
  // c = { BTC: altStat, SUI: altStat, … } vom Wochenschluss
  function altPlan(c, cfg) {
    const r = cleanRot(cfg), b = c && c.BTC; if (!b) return null; const open = b.p > b.sma;
    const rows = ALT.A.map(a => { const x = c[a.s]; if (!x) return { ...a, nodata: true, buy: false }; const rel = (1 + x.r) / (1 + b.r) - 1, up = x.p > x.sma, top = x.p >= x.hi * 0.9999; return { ...a, ...x, rel, up, top, gap: x.hi / x.p - 1, buy: open && up && top && rel > 0 }; }), ok = rows.filter(x => !x.nodata);
    const T = ALT.T.map(t => { const L = ok.filter(x => x.t === t.k).sort((a, z) => z.rel - a.rel), m = L.length >> 1; return { ...t, n: L.length, best: L[0] || null, rel: L.length ? (L.length % 2 ? L[m].rel : (L[m - 1].rel + L[m].rel) / 2) : null }; }).map(x => ({ ...x, r: x.rel == null ? null : (1 + x.rel) * (1 + b.r) - 1 })).sort((a, z) => (z.rel == null ? -9 : z.rel) - (a.rel == null ? -9 : a.rel));
    return { open, btc: { p: b.p, sma: b.sma, dist: b.p / b.sma - 1, r: b.r, d: b.d }, rows, themes: T, cand: ok.filter(x => x.buy).sort((a, z) => z.rel - a.rel), n: ok.length, share: ALT.s[r.lv], cut: ALT.s[r.lv] * ALT.cut };
  }
  // Schritte für den Chancen-Topf: verkaufen, Gewinn mitnehmen, kaufen. Ohne Daten bleibt alles, wie es ist
  function altMoves(ap, r, V) {
    const T = V.total, U = T > 0 ? T : 1, X = { ...V.x }, moves = [], add = (s, d, why, all) => moves.push({ k: 'X', s, name: altOf(s).n, d, all: !!all, why });
    const off = !r.use.X; if (ap || off) for (const s of Object.keys(X)) {
      const y = ap && ap.rows.find(q => q.s === s), why = off ? 'aus' : !ap.open ? 'btc' : !y ? 'liste' : y.nodata ? null : !y.up ? 'linie' : null, over = ap ? X[s] - ap.cut * U : 0;
      if (why) { add(s, -X[s], why, true); delete X[s]; } else if (over > Math.max(1, U * 0.005)) { add(s, -over, 'gewinn'); X[s] -= over; }
    }
    if (ap && !off && ap.open) for (const c of ap.cand) { const L = Object.keys(X); if (X[c.s] || L.length >= ALT.max || L.filter(s => altOf(s).t === c.t).length >= ALT.per) continue; X[c.s] = ap.share * U; if (T > 0) add(c.s, X[c.s], 'neu'); }
    return { X, moves, xs: Object.values(X).reduce((a, x) => a + x, 0) / U };
  }
  const ALT_WHY = { aus: 'Chancen-Topf ausgeschaltet', btc: 'Bitcoin ist unter seiner 100-Tage-Linie', liste: 'nicht mehr auf der Liste', linie: 'unter seiner 100-Tage-Linie', gewinn: 'Gewinn mitnehmen', neu: 'neuer Ausbruch, stärker als Bitcoin' };
  // ---------- Trading-Bot (Spielgeld) ----------
  // Kauft und verkauft selbst, aber nur auf dem Papier, mit Gebühren. Nur Long, kein Hebel, drei Bausteine:
  // 1. Coins: die 10 größten. Kauf, wenn der Tag über dem höchsten Schluss der 55 Tage davor und über der 200-Tage-Linie schließt und Bitcoin über seiner 200-Tage-Linie liegt.
  //    Stop 3× ATR unter dem Kauf, wandert mit dem höchsten Schluss nach oben. Verkauf, wenn der Tag unter dem Stop oder unter dem tiefsten Schluss der 20 Tage davor schließt.
  // 2. Gold und 3. Aktien (S&P 500): einmal pro Woche. Schließt die Woche über der 200-Tage-Linie, wird gekauft, darunter verkauft.
  // r = Risiko je Coin-Trade, cap = höchster Anteil je Coin, b = Anteil für Gold und für Aktien, dd = üblicher größter Rückgang im Test. slip = Aufschlag für den Kursunterschied
  // Test 2019 bis Dezember 2026: tests/research/bot
  const BOT = {
    lv: { low: { r: 0.005, cap: 0.25, b: 0.15, dd: 0.1, name: 'Vorsichtig' }, mid: { r: 0.01, cap: 0.25, b: 0.25, dd: 0.18, name: 'Ausgewogen' }, high: { r: 0.02, cap: 0.33, b: 0.25, dd: 0.27, name: 'Mutig' } },
    max: 5, slip: 0.001, min: 5, t: Date.UTC(2026, 11, 23), A: TRADE.filter(s => s !== 'PAXG'), B: [{ k: 'G', s: 'PAXG' }, { k: 'A', s: 'SP500' }], need: { n: 10, days: 90 }
  };
  const botName = s => s === 'PAXG' ? 'Gold' : s === 'SP500' ? 'Aktien (S&P 500)' : meta(s).name;
  function cleanBot(x) {
    const s = x && typeof x === 'object' ? x : {}, a = +s.amt, f = +s.fee;
    return { on: s.on !== false, amt: a > 0 && isFinite(a) ? Math.min(1e7, Math.max(20, a)) : 1000, lv: BOT.lv[s.lv] ? s.lv : 'mid', fee: s.fee != null && s.fee !== '' && f >= 0 && f <= 3 ? f : 0.4, id: +s.id > 0 ? +s.id : 0 };
  }
  // Neues Spielgeld-Konto. wk = zuletzt geprüfte Woche für Gold und Aktien, day = letzter geprüfter Tag, eq = [Tag, Kontostand]
  function botNew(cfg, now) { const c = cleanBot(cfg); return { v: 1, id: c.id, t0: now, start: c.amt, cash: c.amt, pos: {}, log: [], ev: [], eq: [], fees: 0, n: 0, win: 0, hi: c.amt, dd: 0, day: 0, wk: {} }; }
  // Was der Bot für einen Schritt braucht: Trend-Ergebnisse (trendTrade je Wert), Wochenstand der Rotation (Gold, Aktien) und Kurse px = { G, A }
  function botData(res, rot, px) {
    const R = res || {}, ok = BOT.A.filter(s => R[s] && R[s].code && R[s].code !== 'nodata' && R[s].atr > 0), up = x => x && x.p > 0 && x.sma > 0 ? { up: x.p > x.sma, p: x.p, sma: x.sma } : null;
    return { day: R.BTC && R.BTC.t && ok.length >= 7 ? dayN(R.BTC.t) : 0, btcUp: R.BTC ? R.BTC.btcUp : null, coins: Object.fromEntries(ok.map(s => [s, { c: R[s].close, p: R[s].price, at: R[s].atr, lo: R[s].loP, brk: !!R[s].brk, str: R[s].strength }])), px: px || {}, week: rot ? { w: rot.w, G: up(rot.st && rot.st.G), A: up(rot.st && rot.st.A) } : null };
  }
  // Ein Schritt: Coins einmal je Tagesschluss, Gold und Aktien einmal je Woche. Beliebig oft aufrufbar, doppelt gehandelt wird nicht
  function botStep(old, cfg, D, now) {
    const c = cleanBot(cfg), L = BOT.lv[c.lv], f = c.fee / 100 + BOT.slip, z = JSON.parse(JSON.stringify(old)), ev = [], X = D.coins || {};
    const price = s => { const b = BOT.B.find(q => q.s === s), p = b ? D.px && D.px[b.k] : X[s] && X[s].p; return p > 0 ? p : null; };
    const total = () => z.cash + Object.entries(z.pos).reduce((a, [s, q]) => { const p = price(s); if (p) q.l = p; return a + q.q * q.l; }, 0);
    const sell = (s, why) => { const q = z.pos[s], p = price(s) || q.l, v = q.q * p, fee = v * f, got = v - fee; z.cash += got; z.fees += fee; z.n++; if (got > q.c) z.win++; const r = { s, t0: q.t, t1: now, e: q.e, x: p, c: q.c, g: got - q.c, r: got / q.c - 1, why }; z.log.unshift(r); delete z.pos[s]; ev.push({ t: now, k: 'sell', s, p, v, g: r.g, r: r.r, why }); };
    const buy = (s, amt, x) => { const p = price(s), v = Math.min(amt, z.cash / (1 + f)); if (!p || v < BOT.min) return false; const fee = v * f; z.cash -= v + fee; z.fees += fee; z.pos[s] = { q: v / p, e: p, c: v + fee, t: now, l: p, ...x }; ev.push({ t: now, k: 'buy', s, p, v, st: x && x.st || null }); return true; };
    const daily = D.day > (z.day || 0); let weekly = false;
    if (daily) for (const s of Object.keys(z.pos)) { // Coins: Stop nachziehen, dann prüfen
      const q = z.pos[s], x = X[s]; if (!q.at) continue; if (!BOT.A.includes(s)) { sell(s, 'liste'); continue; } if (!x) continue;
      q.hi = Math.max(q.hi, x.c); q.st = Math.max(q.st, q.hi - TREND.k * q.at); if (x.c < q.st) sell(s, 'stop'); else if (x.lo != null && x.c < x.lo) sell(s, 'tief');
    }
    const W = D.week; if (W) for (const pass of [0, 1]) for (const b of BOT.B) { // erst verkaufen, dann kaufen
      const x = W[b.k]; if (!x || z.wk[b.k] === W.w) continue; const has = !!z.pos[b.s];
      if (!pass) { if (has && !x.up) sell(b.s, 'linie'); } else { if (!has && x.up && c.on) { if (!price(b.s)) continue; buy(b.s, total() * L.b, { line: +x.sma.toPrecision(6) }); } else if (z.pos[b.s]) z.pos[b.s].line = +x.sma.toPrecision(6); z.wk[b.k] = W.w; weekly = true; }
    }
    if (daily) {
      if (c.on) for (const [s, x] of Object.entries(X).filter(([s, x]) => x.brk && !z.pos[s]).sort((a, b) => b[1].str - a[1].str)) { // neue Ausbrüche, stärkste zuerst
        if (Object.values(z.pos).filter(q => q.at).length >= BOT.max) break; const d = TREND.k * x.at; if (d >= x.p) continue; const V = total();
        buy(s, Math.min(V * L.r / d * x.p, V * L.cap), { at: x.at, s0: x.p - d, st: x.p - d, hi: x.p });
      }
      z.day = D.day;
    }
    const V = total(); if (daily || weekly || ev.length) { const d = D.day || z.day || dayN(now); if (z.eq.length && z.eq[z.eq.length - 1][0] === d) z.eq[z.eq.length - 1][1] = +V.toFixed(2); else z.eq.push([d, +V.toFixed(2)]); if (z.eq.length > 750) z.eq = z.eq.slice(-750); z.hi = Math.max(z.hi, V); z.dd = Math.max(z.dd, 1 - V / z.hi); z.t = now; }
    z.log = z.log.slice(0, 60); z.ev = ev.concat(z.ev || []).slice(0, 20); return { z, ev, changed: daily || weekly || ev.length > 0 };
  }
  // Kontostand mit Kursen von jetzt: px = { SYM: Kurs }
  function botView(z, px = {}) {
    const P = Object.entries(z.pos).map(([s, q]) => { const p = px[s] > 0 ? px[s] : q.l, v = q.q * p; return { s, name: botName(s), q: q.q, e: q.e, p, v, c: q.c, g: v - q.c, r: v / q.c - 1, st: q.st || null, line: q.line || null, t: q.t, coin: !!q.at }; }).sort((a, b) => b.v - a.v), total = z.cash + P.reduce((a, x) => a + x.v, 0);
    return { total, g: total - z.start, r: total / z.start - 1, pos: P, inv: total > 0 ? 1 - z.cash / total : 0, dd: Math.max(z.dd, 1 - total / Math.max(z.hi, total)), fees: z.fees, n: z.n, win: z.win };
  }
  const BOT_WHY = { stop: 'Stop erreicht', tief: 'tiefster Schluss seit 20 Tagen', linie: 'Woche unter der 200-Tage-Linie geschlossen', liste: 'nicht mehr unter den 10 größten Coins' };
  // Worauf der Bot gerade wartet, je Baustein: c = Farbe, text = ein Satz
  function botWait(z, res, rot, px = {}) {
    const R = res || {}, b = R.BTC, open = Object.entries((z && z.pos) || {}), out = [], pc = x => de(Math.abs(x) * 100, Math.abs(x) < 0.1 ? 1 : 0) + ' %';
    if (b && b.s200 > 0) {
      const p = b.price, n = open.filter(([, q]) => q.at).length, near = BOT.A.map(s => ({ s, x: R[s] })).filter(o => o.x && o.x.code !== 'nodata' && o.x.up200 && !(z && z.pos[o.s])).sort((x, y) => y.x.dist - x.x.dist)[0];
      if (b.btcUp === false) out.push({ k: 'C', c: 'red', name: 'Coins', text: `gesperrt, weil Bitcoin ${pc(p / b.s200 - 1)} unter seiner 200-Tage-Linie liegt (${kurz(b.s200)} $).` });
      else out.push({ k: 'C', c: n ? 'green' : 'yellow', name: 'Coins', text: `${n ? `${n} offen. ` : ''}${near ? `Am nächsten am Ausbruch: ${botName(near.s)}${near.x.dist < 0 ? `, es fehlen ${pc(near.x.dist)}` : ''}.` : 'Kein Coin liegt über seiner 200-Tage-Linie.'}` });
    } else out.push({ k: 'C', c: 'grey', name: 'Coins', text: 'Kurse fehlen gerade.' });
    for (const y of BOT.B) {
      const x = rot && rot.st && rot.st[y.k], has = !!(z && z.pos[y.s]), nm = y.k === 'G' ? 'Gold' : 'Aktien'; if (!x) { out.push({ k: y.k, c: 'grey', name: nm, text: 'Kurs fehlt gerade.' }); continue; }
      const up = x.p > x.sma, d = pc(x.p / x.sma - 1), ab = y.k === 'G' ? ` Kauf ab einem Wochenschluss über rund ${kurz(x.sma)} $.` : ' Kauf nach einem Wochenschluss darüber.';
      out.push({ k: y.k, c: has ? 'green' : up ? 'yellow' : 'red', name: nm, text: has ? `gekauft, liegt ${d} ${up ? 'über' : 'unter'} der 200-Tage-Linie.` : up ? `${d} über der 200-Tage-Linie, Kauf beim nächsten Wochen-Check.` : `${d} unter der 200-Tage-Linie.${ab}` });
    }
    return out;
  }
  // Läuft er wie im Test? Vier Punkte, erst dann lohnt sich der Gedanke an echtes Geld
  function botReady(z, V, now, lv) {
    const days = Math.floor((now - z.t0) / 864e5), max = (BOT.lv[lv] || BOT.lv.mid).dd, L = [
      { ok: days >= BOT.need.days, text: `Läuft seit ${BOT.need.days} Tagen (bisher ${days})` }, { ok: z.n >= BOT.need.n, text: `${BOT.need.n} abgeschlossene Trades (bisher ${z.n})` },
      { ok: z.n > 0 && V.g > 0, text: `Nach Gebühren im Plus (${V.g > 0 ? '+' : V.g < 0 ? '−' : '±'}${de(Math.abs(V.r) * 100, 1)} %)` }, { ok: V.dd <= max && days >= 14, text: `Größter Rückgang höchstens ${de(max * 100, 0)} % (bisher ${de(V.dd * 100, 0)} %)` }];
    return { ok: L.every(x => x.ok), n: L.filter(x => x.ok).length, L };
  }
  // Echtes Geld bleibt gesperrt, bis alle vier Punkte erfüllt sind. Hier gibt es keinen Befehl zum Kaufen oder Verkaufen. ab = frühester Tag, tage = bis dahin
  function botEcht(z, V, now, lv) { const R = botReady(z, V, now, lv), t = z.t0 + BOT.need.days * 864e5; return { ...R, of: R.L.length, ab: WIEN(t), tage: Math.max(0, Math.ceil((t - now) / 864e5)) }; }
  // ---------- Trade-Tagebuch ----------
  // Gebühr je Kauf und Verkauf in %. Vorgabe 0,2: OKX Europa, Spot, Markt-Order (Limit 0,1), Stand 24.12.2026. 0,4 war die alte Vorgabe und zählt nur, wenn es schon Einträge gibt
  const jfOf = (v, jr) => { const f = v == null || v === '' ? NaN : +v; return f >= 0 && f <= 5 && !(f === 0.4 && !(jr || []).length) ? f : 0.2; };
  // Ein Eintrag je beendetem Trade: s Wert, d Richtung, e Einstieg, x Ausstieg, q Menge, st Stop beim Start, t0/t1 Beginn und Ende, f Gebühr je Kauf und Verkauf in %, w warum beendet, n Notiz
  const JR_WHY = { ziel: 'Ziel erreicht', stop: 'Stop erreicht', plan: 'Von Hand, nach Plan', bauch: 'Von Hand, aus dem Bauch' };
  // Ergebnis nach Gebühren: p in Prozent (0,05 = 5 %), g in Dollar (nur mit Menge), fee in Dollar, r als Vielfaches des Risikos bis zum Stop
  function jrCalc(x) {
    const d = x.d === -1 ? -1 : 1, k = x.x / x.e, f = (x.f || 0) / 100, p = d * (k - 1) - f * (1 + k), risk = x.st > 0 && d * (x.e - x.st) > 0 ? Math.abs(1 - x.st / x.e) : null, v = x.q > 0 ? x.q * x.e : null;
    return { p, g: v != null ? v * p : null, fee: v != null ? v * f * (1 + k) : null, r: risk ? p / risk : null };
  }
  function cleanJr(list) {
    const num = v => +v > 0 && +v < 1e12 ? +v : null, out = [], ids = new Set();
    for (const x of Array.isArray(list) ? list : []) {
      if (!x || typeof x !== 'object') continue; const s = TSYM(normSym(x.s)), e = num(x.e), a = num(x.x); if (!s || !e || !a) continue;
      const id = String(x.id || `${s}-${Math.round(+x.t1 || 0)}`).replace(/[^\w-]/g, '').slice(0, 40); if (ids.has(id)) continue; ids.add(id);
      out.push({ id, s, d: +x.d === -1 ? -1 : 1, e, x: a, q: num(x.q), st: num(x.st), t0: Math.max(0, +x.t0 || 0), t1: Math.max(0, +x.t1 || 0), f: x.f != null && +x.f >= 0 && +x.f <= 5 ? +x.f : 0, w: JR_WHY[x.w] ? x.w : '', n: String(x.n || '').slice(0, 140), src: ['trend', 'signal'].includes(x.src) ? x.src : 'own' });
    }
    return out.sort((a, b) => b.t1 - a.t1).slice(0, 400);
  }
  // Auswertung. o: { from, to } in ms
  function jrStats(list, o = {}) {
    const L = cleanJr(list).filter(x => (!o.from || x.t1 >= o.from) && (!o.to || x.t1 < o.to)).map(x => ({ ...x, ...jrCalc(x) })), sum = (a, f) => a.reduce((p, x) => p + (f(x) || 0), 0), avg = (a, f) => a.length ? sum(a, f) / a.length : null;
    const box = a => { const W = a.filter(x => x.p > 0), V = a.filter(x => x.p <= 0), m = a.filter(x => x.g != null), gw = sum(W, x => x.g), gv = -sum(V, x => x.g); return { n: a.length, win: W.length, g: m.length ? sum(m, x => x.g) : null, fee: m.length ? sum(m, x => x.fee) : null, p: avg(a, x => x.p), pw: avg(W, x => x.p), pv: avg(V, x => x.p), r: avg(a.filter(x => x.r != null), x => x.r), rn: a.filter(x => x.r != null).length, pf: gv > 0 ? gw / gv : null, gross: m.length ? sum(m, x => x.g + x.fee) : null }; };
    const by = f => { const M = {}; for (const x of L) { const k = f(x); if (k == null) continue; (M[k] = M[k] || []).push(x); } return Object.entries(M).map(([k, a]) => ({ k, name: a[0].name || k, ...box(a) })).sort((a, b) => (b.g != null ? b.g : b.p * 1e-3) - (a.g != null ? a.g : a.p * 1e-3)); };
    const grp = by(x => `${tName(x.s)} ${x.d === 1 ? 'Long' : 'Short'}`), years = {}; for (const x of L) { const y = new Date(x.t1).getFullYear(), q = years[y] = years[y] || { y, n: 0, plus: 0, minus: 0, fee: 0 }; q.n++; if (x.g > 0) q.plus += x.g; else if (x.g < 0) q.minus += x.g; q.fee += x.fee || 0; }
    const best = L.slice().sort((a, b) => (b.g != null ? b.g : 0) - (a.g != null ? a.g : 0) || b.p - a.p); let c = 0; const curve = L.slice().reverse().map(x => [x.t1, c += x.g != null ? x.g : 0]);
    return { ...box(L), L, grp, why: by(x => x.w ? JR_WHY[x.w] : null), years: Object.values(years).sort((a, b) => b.y - a.y), best: best[0] || null, worst: L.length > 1 ? best[best.length - 1] : null, curve };
  }
  // Was fällt auf? Höchstens vier Sätze, erst ab 5 Trades. m = Betrag als Text
  function jrTips(S, m = v => de(v, 0) + ' $') {
    const T = [], q = v => (v > 0 ? '+' : '−') + m(Math.abs(v)), P = v => sg(v * 100, 1) + ' %'; if (S.n < 5) return S.n ? [{ c: 'grey', t: `Noch zu wenige Trades für ein Urteil (${S.n}). Ab 5 stehen hier die ersten Hinweise, wirklich verlässlich wird es ab etwa 20.` }] : [];
    const G = S.grp.filter(x => x.n >= 3 && x.g != null), hi = G[0], lo = G[G.length - 1];
    if (hi && hi.g > 0) T.push({ c: 'green', t: `${hi.name} bringt dir am meisten: ${hi.n} Trades, ${q(hi.g)}.` }); if (lo && lo.g < 0) T.push({ c: 'red', t: `${lo.name} kostet dich am meisten: ${lo.n} Trades, ${q(lo.g)}. Lass das eine Weile weg oder geh kleiner rein.` });
    const b = S.why.find(x => x.k === JR_WHY.bauch), rest = S.why.filter(x => x.k !== JR_WHY.bauch), rn = rest.reduce((a, x) => a + x.n, 0), rp = rn ? rest.reduce((a, x) => a + x.p * x.n, 0) / rn : null; if (b && b.n >= 3 && rn >= 3) T.push({ c: b.p < rp ? 'red' : 'yellow', t: `Aus dem Bauch beendet: im Schnitt ${P(b.p)} je Trade, nach Plan ${P(rp)}.` });
    if (S.pw != null && S.pv != null && S.pw < -S.pv && S.win / S.n < 0.65) T.push({ c: 'yellow', t: `Deine Gewinner sind kleiner als deine Verlierer (${P(S.pw)} gegen ${P(S.pv)}). Nimm Gewinne später mit oder setz den Stop enger.` });
    if (S.gross > 0 && S.fee / S.gross > 0.25) T.push({ c: 'yellow', t: `Gebühren fressen ${Math.min(100, Math.round(S.fee / S.gross * 100))} % deines Gewinns. Handle seltener oder mit Limit-Orders.` }); else if (S.gross != null && S.gross > 0 && S.g < 0) T.push({ c: 'red', t: 'Ohne Gebühren wärst du im Plus. Handle seltener oder mit Limit-Orders.' });
    if (S.n < 20) T.push({ c: 'grey', t: `Das sind erst ${S.n} Trades. Verlässlich wird das Bild ab etwa 20.` }); return T.slice(0, 5);
  }
  // Abgleich zwischen Geräten und Telegram: b = letzter gemeinsamer Stand, l = hier, r = Server. Einträge mit id werden einzeln verglichen, damit nichts verloren geht
  const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [c]) => a < c ? -1 : 1)) : v);
  const mergeKey = (b, l, r) => {
    const eq = (x, y) => canon(x) === canon(y); if (eq(l, b)) return r; if (eq(r, b) || r === undefined) return l;
    if (!(Array.isArray(l) && Array.isArray(r) && [...l, ...r].every(x => x && x.id))) return l;
    const M = a => new Map((Array.isArray(a) ? a : []).map(x => [x.id, x])), B = M(b), Lm = M(l), R = M(r), o = [];
    for (const id of new Set([...Lm.keys(), ...R.keys()])) { const x = Lm.get(id), y = R.get(id), z = B.get(id); if (x && y) o.push(eq(x, z) ? y : x); else if (x ? !z || !eq(x, z) : !z || !eq(y, z)) o.push(x || y); }
    return o;
  };
  const mergeSettings = (b, l, r) => { const o = { ...r }; for (const k of Object.keys(l)) if (k !== 'updated') o[k] = mergeKey(b ? b[k] : undefined, l[k], r[k]); return o; };
  // ---------- Fernbedienung: Eintragen per Telegram ----------
  // Kurze Prüfsumme, damit „Rückgängig“ merkt, ob sich inzwischen etwas geändert hat
  const hash = x => { const s = canon(x) || ''; let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  // Zahl aus deutschem Text. „3.750“ kann 3750 oder 3,75 heißen, dann entscheidet der aktuelle Kurs (ref). Ohne Kurs gilt der Punkt als Tausenderpunkt
  function numDe(x, ref) {
    let t = String(x == null ? '' : x).replace(/[\s\u00a0\u202f'’$€]/g, ''); if (!/^\d[\d.,]*k?$/i.test(t)) return null; const k = /k$/i.test(t) ? 1000 : 1; t = t.replace(/k$/i, '').replace(/[.,]+$/, '');
    const i = Math.max(t.lastIndexOf('.'), t.lastIndexOf(',')), c = []; if (i < 0) c.push(+t); else { const a = t.slice(0, i).replace(/[.,]/g, ''), b = t.slice(i + 1), viele = t.split(t[i]).length > 2, tsd = b.length === 3 && a !== '0' && +(a + b), dez = viele ? 0 : +(a + '.' + b); if (tsd && dez) c.push(...(t[i] === '.' ? [tsd, dez] : [dez, tsd])); else c.push(tsd || dez); }
    const L = c.map(v => v * k).filter(v => v > 0 && isFinite(v)); if (L.length > 1 && ref > 0) L.sort((p, q) => Math.abs(Math.log(p / ref)) - Math.abs(Math.log(q / ref))); return L[0] || null;
  }
  let WORT = null; const wort = w => { if (!WORT) { WORT = new Map(); const add = (n, s) => { n = n.toLowerCase().replace(/[^a-zäöü0-9]/g, ''); if (n && !WORT.has(n)) WORT.set(n, s); }; for (const [s, [n, k]] of Object.entries(KNOWN)) for (const q of [s, n, ...k]) add(q, s); for (const a of ALT.A) { add(a.s, a.s); add(a.n, a.s); } for (const [n, s] of Object.entries(NAMES)) add(n, TSYM(s)); } return WORT.get(w.replace(/[^a-zäöü0-9]/g, '')) || null; };
  const T_WORT = { stop: 'stop', stopp: 'stop', sl: 'stop', ziel: 'target', tp: 'target', target: 'target', gewinnziel: 'target', menge: 'qty', stück: 'qty', stk: 'qty', anzahl: 'qty', größe: 'qty', einstieg: 'e', entry: 'e' }, T_DIR = { long: 1, short: -1, shorte: -1, geshortet: -1 }, T_ZU = ['zu', 'geschlossen', 'schließen', 'schliessen', 'beendet', 'beenden', 'close', 'closed', 'raus'], T_KAUF = { gekauft: 1, nachgekauft: 1, kauf: 1, verkauft: -1, verkauf: -1 };
  // Satz zerlegen: „Gold short 3.750 Stop 3.850 Ziel 3.600 Menge 0,5“, „Gold zu 3.700“, „Stop Gold 3.800“, „Alarm Bitcoin unter 40.000“, „0,01 Bitcoin gekauft bei 38.500“, „Bitcoin gekauft für 50 €“
  function lies(text) {
    const W = String(text || '').toLowerCase().replace(/(\d)[ \u00a0\u202f'’](?=\d{3}(?![\d.,]*\d))/g, '$1').replace(/stop[\s-]*loss/g, 'stop').replace(/take[\s-]*profit/g, 'ziel').replace(/(\d)\s*(?:€|euros?\b|eur\b)/g, '$1 €').replace(/(\d)\s*(?:\$|dollar\b|us?d[ct]?\b)/g, '$1 $').replace(/€\s*(?=\d)|\$\s*(?=\d)/g, ' ').split(/[\s:;=!?()„“"/]+|,(?!\d)|\.(?!\d)/).filter(Boolean), o = { sym: null, dir: 0, kauf: 0, zu: false, alarm: false, ab: 0, cur: null, n: {}, rest: [] }; let key = null;
    for (let i = 0; i < W.length; i++) {
      const w = W[i], cur = /^[€$]$/.test(W[i + 1] || '') ? W[i + 1] : null, nx = W[i + (cur ? 2 : 1)] || '';
      if (/^[€$]$/.test(w)) continue;
      if (/^\d[\d.,]*k?$/.test(w)) { const vor = !key && /[a-zäöü]/.test(nx) && (wort(nx) || /^(stück|stk|unzen?|coins?)$/.test(nx)), k = key || (vor ? cur ? 'amt' : 'qty' : 'e'); if (k === 'amt' && cur) o.cur = cur; if (o.n[k] == null) o.n[k] = w; else o.rest.push(w); key = null; }
      else if (T_WORT[w]) key = T_WORT[w]; else if (/^(für|fuer)$/.test(w)) key = 'amt'; else if (/^(bei|kurs|@)$/.test(w)) key = key || 'e'; else if (T_KAUF[w]) o.kauf = T_KAUF[w]; else if (T_DIR[w]) o.dir = o.dir || T_DIR[w]; else if (/^alarme?$/.test(w)) o.alarm = true;
      else if (/^(über|ueber|oberhalb|ab)$/.test(w)) o.ab = 1; else if (/^(unter|unterhalb)$/.test(w)) o.ab = -1; else if (T_ZU.includes(w)) o.zu = true; else if (!o.sym && wort(w)) o.sym = wort(w); else o.rest.push(w);
    }
    return o;
  }
  // Neuen Trade prüfen, dieselben Regeln in App und Telegram. x: { sym, dir, e, stop, target, qty, src }, p0 = aktueller Kurs, old = geänderter Trade
  function tradeTry(x, p0, now, old, id) {
    const { sym, dir, e, stop, target } = x, err = m => ({ err: m }), odd = v => p0 && v && (v / p0 < 0.2 || v / p0 > 5);
    if (!sym) return err('Bitte zuerst den Wert eintragen, zum Beispiel Gold oder Bitcoin.'); if (!e) return err('Bitte den Einstieg eintragen: zu welchem Kurs hast du eröffnet?');
    for (const [v, n] of [[e, 'Einstieg'], [stop, 'Stop'], [target, 'Ziel']]) if (odd(v)) return err(`${n} ${pxT(v)} passt nicht zum aktuellen Kurs von ${pxT(p0)}. Gib die Zahl ohne Tausenderpunkt ein, zum Beispiel ${Math.round(p0) || p0}.`);
    if (p0 && stop && dir * (e - stop) <= 0 && dir * (p0 - stop) <= 0) return err(`Der Stop passt nicht zur Richtung: Bei ${dir === 1 ? 'Long liegt er unter' : 'Short über'} dem Einstieg.`);
    if (target && dir * (target - e) <= 0) return err(`Das Ziel passt nicht zur Richtung: Bei ${dir === 1 ? 'Long liegt es über' : 'Short unter'} dem Einstieg.`);
    const same = old && old.e === e && old.dir === dir; return { t: { id: old ? old.id : id || `${sym}-${now}`, sym, dir, e, stop: stop || null, s0: same && old.s0 ? old.s0 : stop || null, target: target || null, qty: x.qty || null, t: old ? old.t : now, ts: same && old.stop === (stop || null) && old.target === (target || null) ? old.ts : now, src: old ? old.src : x.src || 'own' } };
  }
  // Werte mit Kurs im Minutentakt (Paar bei Kraken)
  const KRAKEN = { BTC: 'XBTUSD', ETH: 'ETHUSD', SOL: 'SOLUSD', XRP: 'XRPUSD', DOGE: 'XDGUSD', ADA: 'ADAUSD', LINK: 'LINKUSD', PAXG: 'PAXGUSD', AVAX: 'AVAXUSD', DOT: 'DOTUSD', LTC: 'LTCUSD', TRX: 'TRXUSD', SUI: 'SUIUSD', TON: 'TONUSD', BNB: 'BNBUSD', BCH: 'BCHUSD', XLM: 'XLMUSD', HBAR: 'HBARUSD', UNI: 'UNIUSD', AAVE: 'AAVEUSD', NEAR: 'NEARUSD', ETC: 'ETCUSD', TAO: 'TAOUSD', RENDER: 'RENDERUSD', VVV: 'VVVUSD', ONDO: 'ONDOUSD', CC: 'CCUSD', HYPE: 'HYPEUSD', SKY: 'SKYUSD', JUP: 'JUPUSD' };
  // Kurs-Alarme: { id, s: Wert, p: Kurs, d: 1 = darüber, −1 = darunter, t, n: Notiz, r: 1 = noch einmal scharf, meldet erst, wenn der Kurs vorher wieder auf der anderen Seite war }
  function cleanAl(list) {
    const o = [], ids = new Set(); for (const x of Array.isArray(list) ? list : []) { if (!x || typeof x !== 'object' || o.length >= 20) continue; const s = TSYM(normSym(x.s)), p = +x.p, id = String(x.id || '').replace(/[^\w-]/g, '').slice(0, 24); if (!s || !(p > 0) || !isFinite(p) || !id || ids.has(id)) continue; ids.add(id); o.push({ id, s, p, d: +x.d === -1 ? -1 : 1, t: Math.max(0, +x.t || 0), n: String(x.n || '').slice(0, 80), ...(x.r ? { r: 1 } : {}) }); }
    return o;
  }
  const alText = a => `${tName(a.s)} ${a.d === 1 ? 'über' : 'unter'} ${pxT(a.p)}`;
  // Kauf ins Portfolio: Menge dazu, Durchschnittspreis neu
  function pfAdd(pf, sym, qty, price) { const L = (pf || []).map(e => ({ ...e })), ex = L.find(e => e.sym === sym); if (ex) { ex.avg = ex.avg ? (ex.avg * ex.qty + price * qty) / (ex.qty + qty) : 0; ex.qty += qty; } else L.push({ sym, qty, avg: price }); return L; }
  const jrOf = (t, x, f, w, now, n = '') => ({ id: t.id + '-z', s: t.sym, d: t.dir, e: t.e, x, q: t.qty, st: t.s0, t0: t.t, t1: now, f, w, n, src: t.src });
  // Ein Tipp auf einen Knopf. st = Einstellungen, a = { k: Art, … }, x = { now, px: aktuelle Kurse, rot: { M, px }, m: Betrag als Text, tag: Datum als Text }
  // Ergebnis: { set: geänderte Teile der Einstellungen, t: was eingetragen wurde } oder { err: warum nicht }
  function act(st, a, x) {
    const now = x.now, m = x.m || (v => de(v, 0) + ' $'), q = v => de(v, v >= 1000 ? 0 : v >= 1 ? 3 : 5), nm = s => tName(TSYM(s)), P = s => { const p = (x.px || {})[TSYM(s)]; return p > 0 ? p : null; }, err = t => ({ err: t }), kein = err('Die Kurse sind gerade nicht erreichbar. Tippe in einer Minute noch einmal.');
    const T = a.id && st.trades.find(t => t.id === a.id), weg = err('Dieser Trade ist schon aus der Liste.');
    if (a.k === 'spot') {
      const sp = cleanSpot(st.spot), W = wochenziel(sp, now); if (W.k != null) return err('Den Kauf für diese Woche hast du schon eingetragen.');
      if (!(sp.amt > 0) || !a.rows.length) return { set: { spot: cleanSpot({ ...sp, doneT: now, bk: 0 }) }, t: `Eingetragen, dein Wochenziel ist erreicht. Weiter geht es am ${W.neu}.` };
    }
    if (a.k === 'spot' || a.k === 'crash') {
      const sp = cleanSpot(st.spot), cr = a.k === 'crash', L = a.rows.map(([s, u]) => ({ s, u, p: P(s) })), sum = L.reduce((c, r) => c + r.u, 0); if (!L.length || L.some(r => !r.p)) return kein;
      let pf = sp.pf; for (const r of L) pf = pfAdd(pf, r.s, r.u / r.p, r.p); const K = spotPot(sp, now), was = joinDe(L.map(r => `${q(r.u / r.p)} ${r.s} für ${m(r.u)}`));
      if (cr) { const n = cleanSpot({ ...sp, pf, crash: Math.max(0, sp.crash - sum) }); return { set: { spot: n }, t: `Gekauft: ${was}. In der Crash-Kasse sind noch ${m(n.crash)}.` }; }
      const n = cleanSpot({ ...sp, prevRes: sp.res, prevPf: sp.pf, prevAcc: sp.accM, pf, res: Math.max(0, K.pot - sum), accM: K.key, doneT: now, bk: 1 }); return { set: { spot: n }, t: `Gekauft: ${was}. In der Nachkauf-Kasse sind noch ${m(n.res)}. Dein Wochenziel ist erreicht, weiter geht es am ${wochenziel(sp, now).neu}.` };
    }
    if (a.k === 'sell') {
      const sp = cleanSpot(st.spot), it = sp.pf.find(e => e.sym === a.s), p = P(a.s), f = Math.min(1, Math.max(0, a.f)); if (!it) return err(`${nm(a.s)} steht nicht mehr in deinem Portfolio.`); if (f < 0.5 && sp.hotT[a.s] && now - sp.hotT[a.s] < WEEK7) return err('Den Teilverkauf für diese Woche hast du schon eingetragen.'); if (!p) return kein;
      const v = it.qty * f, n = cleanSpot({ ...sp, pf: sp.pf.map(e => e.sym === a.s ? { ...e, qty: e.qty - v } : e).filter(e => e.qty > 1e-12), res: sp.res + v * p * 0.999, hotT: f < 0.5 ? { ...sp.hotT, [a.s]: now } : sp.hotT }); return { set: { spot: n }, t: `Verkauft: ${q(v)} ${a.s} für etwa ${m(v * p)}. Der Erlös liegt in der Nachkauf-Kasse, dort sind jetzt ${m(n.res)}.` };
    }
    if (a.k === 'rot') { const R = x.rot; if (!R || !R.M) return err('Die Rotation wird gerade berechnet. Versuch es später noch einmal.'); if (!R.M.act) return err('Die Rotation ist schon auf dem neuesten Stand.'); return { set: { rot: rotDone(st.rot, R.M, R.px, now) }, t: `Rotation gespeichert. Jetzt liegt dein Topf so: ${rotSplit(R.M.to)}.` }; }
    if (a.k === 'plan') {
      const by = k => a.steps[k] || 0, spot = cleanSpot({ ...st.spot, res: (+st.spot.res || 0) + by('S'), crash: (+st.spot.crash || 0) + by('K') }), r0 = cleanRot(st.rot), rot = cleanRot(r0.h ? { ...r0, h: { ...r0.h, C: r0.h.C + by('R') }, inn: r0.inn + by('R') } : { ...r0, amt: r0.amt + by('R') }), p0 = cleanPlan(st.plan), rest = by('S') + by('R') + by('T') + by('K');
      const plan = cleanPlan({ ...p0, T: p0.T + by('T'), C: Math.max(0, p0.C + by('C') - Math.max(0, rest - p0.neu)), neu: 0, on: true }); return { set: { spot, rot, plan, ...(plan.T > 0 ? { acct: { ...st.acct, acc: plan.T } } : {}) }, t: `Verteilt: ${PLAN.K.filter(k => by(k.k) > 0).map(k => `${k.name} ${m(by(k.k))}`).join(', ')}. Leg das Geld jetzt auch wirklich so zurecht.` };
    }
    if (a.k === 'geld') { const e = cleanHv([a.e])[0]; if (!e) return err('Der Betrag fehlt. Schreib zum Beispiel „12,50 Essen“.'); if ((st.hv || []).length >= 880) return err('Es sind zu viele Einträge. Lösch zuerst alte in der App.'); const hh = cleanHh(st.hh), set = { hv: cleanHv([e, ...(st.hv || [])]), ...(hh.t0 ? {} : { hh: { ...hh, t0: now } }) }; return { set, t: e.k === 1 ? `Einnahme eingetragen: ${euro(e.a)}${e.n ? ` (${e.n})` : ''}.` : `${euro(e.a)} bei ${e.c} eingetragen${e.n && e.n.toLowerCase() !== e.c.toLowerCase() ? ` (${e.n})` : ''}${e.d === WIEN(now) ? '' : `, am ${+e.d.slice(8)}.${+e.d.slice(5, 7)}.`}.` }; }
    if (a.k === 'todo') { const t = cleanTodo([a.t])[0]; if (!t) return err('Was ist zu tun? Schreib zum Beispiel „Aufgabe Müll rausbringen morgen“.'); if ((st.todo || []).filter(x => !x.x).length >= 150) return err('Es sind schon 150 Aufgaben offen. Hak zuerst ein paar ab.'); return { set: { todo: cleanTodo([...(st.todo || []), t]) }, t: `Aufgabe gemerkt: ${t.n}${t.d ? `, ${todoWann(t.d, now)}` : ''}${t.r ? ` (${T_WH[t.r]})` : ''}.` }; }
    if (a.k === 'done') { const q2 = todoDone(st.todo || [], a.id, now); if (!q2) return err('Diese Aufgabe ist schon erledigt.'); return { set: { todo: q2.L }, t: `Erledigt: ${q2.T.n}.${q2.d ? ` Kommt wieder: ${todoWann(q2.d, now)}.` : ''}` }; }
    if (a.k === 'bal') return { set: { plan: cleanPlan({ ...st.plan, t: now }) }, t: 'Ausgeglichen. Die nächste Erinnerung kommt in einem Jahr.' };
    // Von Hand gekauft oder verkauft: a = { s, q: Menge, p: Preis }
    if (a.k === 'buy') { const sp = cleanSpot(st.spot); if (!(a.q > 0) || !(a.p > 0)) return err('Menge oder Betrag fehlt.'); const c = a.q * a.p, n = cleanSpot({ ...sp, pf: pfAdd(sp.pf, a.s === 'PAXG' ? 'GOLD' : a.s, a.q, a.p), res: Math.max(0, sp.res - c) }); return { set: { spot: n }, t: `Im Portfolio eingetragen: ${q(a.q)} ${nm(a.s)} für ${m(c)} (Preis ${pxT(a.p)}).${sp.res > 0 ? ` In der Nachkauf-Kasse sind noch ${m(n.res)}.` : ''}` }; }
    if (a.k === 'sold') { const sp = cleanSpot(st.spot), S = a.s === 'PAXG' ? 'GOLD' : a.s, it = sp.pf.find(e => e.sym === S); if (!it) return err(`${nm(a.s)} steht nicht in deinem Portfolio.`); if (!(a.q > 0) || !(a.p > 0)) return err('Menge oder Betrag fehlt.'); if (a.q > it.qty * 1.001) return err(`Du hast nur ${q(it.qty)} ${nm(a.s)} eingetragen.`); const n = cleanSpot({ ...sp, pf: sp.pf.map(e => e === it ? { ...e, qty: e.qty - a.q } : e).filter(e => e.qty > it.qty * 1e-6), res: sp.res + a.q * a.p * 0.999 }); return { set: { spot: n }, t: `Verkauft: ${q(a.q)} ${nm(a.s)} für etwa ${m(a.q * a.p)}. Der Erlös liegt in der Nachkauf-Kasse, dort sind jetzt ${m(n.res)}.` }; }
    if (a.k === 'ziel') { if (!T) return weg; if (!(a.v > 0) || T.dir * (a.v - T.e) <= 0) return err(`Das Ziel passt nicht: Bei ${T.dir === 1 ? 'Long liegt es über' : 'Short unter'} dem Einstieg (${pxT(T.e)}).`); return { set: { trades: st.trades.map(t => t === T ? { ...t, target: a.v, ts: now } : t) }, t: `${nm(T.sym)}: Ziel auf ${pxT(a.v)} eingetragen.` }; }
    if (a.k === 'stop') { if (!T) return weg; if (!(a.v > 0)) return err('Der Stop fehlt.'); return { set: { trades: st.trades.map(t => t === T ? { ...t, stop: a.v, s0: t.s0 || a.v, ts: now } : t) }, t: `${nm(T.sym)}: Stop auf ${pxT(a.v)} eingetragen. Er muss auch bei deiner Börse so stehen.` }; }
    if (a.k === 'open') { if (!T) return weg; return { set: { trades: st.trades.map(t => t === T ? { ...t, ts: now } : t) }, t: `${nm(T.sym)}: weiter offen. Ab jetzt wird neu geprüft, ob Stop oder Ziel erreicht werden.` }; }
    if (a.k === 'trade') { if (st.trades.length >= 20) return err('Es sind schon 20 Trades eingetragen. Schließ zuerst einen.'); if (st.trades.some(t => t.id === a.t.id)) return err('Dieser Trade steht schon in der Liste.'); return { set: { trades: cleanTrades([...st.trades, a.t]) }, t: '' }; }
    if (a.k === 'close') {
      if (!T) return weg; const p = a.p > 0 ? a.p : P(T.sym); if (!p) return kein; if (p / T.e > 5 || p / T.e < 0.2) return err(`Der Kurs ${pxT(p)} passt nicht zum Einstieg ${pxT(T.e)}.`);
      const j = jrOf(T, p, st.jf, JR_WHY[a.w] ? a.w : 'plan', now), c = jrCalc(j), pl = cleanPlan(st.plan), set = { trades: st.trades.filter(t => t !== T), jr: cleanJr([j, ...st.jr.filter(y => y.id !== j.id)]) }; if (c.g != null && pl.T > 0) { set.plan = cleanPlan({ ...pl, T: Math.max(0, pl.T + c.g) }); if (set.plan.T > 0) set.acct = { ...st.acct, acc: set.plan.T }; }
      return { set, jid: j.id, t: `${nm(T.sym)} ${T.dir === 1 ? 'Long' : 'Short'} ist zu bei ${pxT(p)}: ${sg(c.p * 100, 1)} % nach Gebühren${c.g != null ? `, ${c.g >= 0 ? '+' : '−'}${m(Math.abs(c.g))}` : ''}${c.r != null ? `, ${sg(c.r, 1)} R` : ''}.` };
    }
    if (a.k === 'why') { const j = st.jr.find(y => y.id === a.id); if (!j || !JR_WHY[a.w]) return err('Dieser Eintrag steht nicht mehr im Tagebuch.'); return { set: { jr: st.jr.map(y => y === j ? { ...y, w: a.w } : y) }, t: `Notiert: ${JR_WHY[a.w]}.` }; }
    if (a.k === 'alarm') { if (st.al.length >= 20) return err('Es sind schon 20 Alarme gestellt. Lösch zuerst einen.'); return { set: { al: cleanAl([...st.al, a.a]) }, t: '' }; }
    if (a.k === 'alarmX') { const z = st.al.find(y => y.id === a.id); return z ? { set: { al: st.al.filter(y => y !== z) }, t: `Alarm gelöscht: ${alText(z)}.` } : err('Diesen Alarm gibt es nicht mehr.'); }
    if (a.k === 'alarmN') { const z = st.al.find(y => y.id === a.id); return z ? { set: { al: st.al.map(y => y === z ? { ...y, id: a.neu, t: now, r: 1 } : y) }, t: `Wieder scharf: ${alText(z)}. Ich melde mich, sobald der Kurs die Marke noch einmal überschreitet.` } : err('Diesen Alarm gibt es nicht mehr.'); }
    return err('Das kenne ich nicht.');
  }
  // Rückgängig: merkt sich die alten Teile. Beim Tagebuch nur den einen Eintrag, weil es groß werden kann
  function backOf(st, res) { const b = { old: {}, h: {} }; for (const [k, v] of Object.entries(res.set)) { if (k === 'jr') b.jid = res.jid || null; else { b.old[k] = st[k]; b.h[k] = hash(v); } } return b; }
  function undo(st, b) { for (const k of Object.keys(b.old)) if (hash(st[k]) !== b.h[k]) return { err: 'Inzwischen hat sich etwas geändert. Bitte korrigiere es in der App.' }; return { set: { ...b.old, ...(b.jid ? { jr: st.jr.filter(x => x.id !== b.jid) } : {}) }, t: 'Rückgängig gemacht.' }; }
  // ---------- Ein Plan für das ganze Geld ----------
  // Fünf Töpfe, damit derselbe Betrag nicht zweimal verplant wird. S langfristig (Spot), R Rotation, T Trading, K Crash-Kasse, C Bargeld.
  // r = Test 2019 bis 21.12.2026 mit Ausgleich einmal im Jahr: [% pro Jahr, größter Rückgang, % pro Jahr seit 2022, Rückgang seit 2022]. S = Bitcoin durchgehend gehalten, T = Regel des Bots, K und C = 2 % Zinsen (tests/research/plan)
  const PLAN = {
    K: [{ k: 'S', name: 'Langfristig', sub: 'Bitcoin und Co. für viele Jahre' }, { k: 'R', name: 'Rotation', sub: 'wechselt zwischen Bitcoin, Gold, Aktien und USDC' }, { k: 'T', name: 'Trading', sub: 'dein Konto für Trades' }, { k: 'K', name: 'Crash-Kasse', sub: 'nur für einen Flash Crash' }, { k: 'C', name: 'Bargeld', sub: 'bleibt liegen und bringt Zinsen' }],
    lv: { low: { name: 'Vorsichtig', w: { S: 10, R: 35, T: 15, K: 10, C: 30 }, r: [14, 16, 8, 9] }, mid: { name: 'Ausgewogen', w: { S: 25, R: 35, T: 15, K: 10, C: 15 }, r: [24, 32, 12, 20] }, high: { name: 'Mutig', w: { S: 45, R: 30, T: 15, K: 5, C: 5 }, r: [32, 47, 12, 34] } },
    dd: { R: { low: 0.17, mid: 0.24, high: 0.27 }, T: 0.2, K: 0.3, C: 0 }, over: 0.1
  };
  function cleanPlan(x) {
    const s = x && typeof x === 'object' ? x : {}, n = v => Math.min(1e9, Math.max(0, +v || 0)); let w = null;
    if (s.w && typeof s.w === 'object') { const q = Object.fromEntries(PLAN.K.map(a => [a.k, Math.min(100, n(s.w[a.k]))])), sum = Object.values(q).reduce((a, b) => a + b, 0); if (sum > 0) w = q; }
    return { on: !!s.on, lv: PLAN.lv[s.lv] ? s.lv : 'mid', neu: n(s.neu), w, T: n(s.T), C: n(s.C), t: +s.t > 0 && +s.t < 1e14 ? +s.t : 0, z: s.z == null ? 2 : Math.min(10, n(s.z)) };
  }
  // have = was jetzt in jedem Topf liegt (USD), cfg.neu = Geld, das noch in keinem Topf ist. o: { now, rot: Risiko der Rotation, worstS: schlimmster Fall der langfristigen Werte in USD, crypto: Betrag in Krypto über alle Töpfe }
  // steps = wohin neues oder freies Geld gehört, bal = einmal im Jahr (Jänner) ausgleichen
  function planView(cfg, have, o = {}) {
    const p = cleanPlan(cfg), W = p.w || PLAN.lv[p.lv].w, sumW = Object.values(W).reduce((a, b) => a + b, 0), H = Object.fromEntries(PLAN.K.map(a => [a.k, Math.max(0, +(have || {})[a.k] || 0)])), sum = Object.values(H).reduce((a, b) => a + b, 0), free = p.neu, total = sum + free, min = Math.max(5, total * 0.005);
    const rows = PLAN.K.map(a => { const w = W[a.k] / sumW, soll = w * total; return { ...a, w, soll, ist: H[a.k], diff: H[a.k] - soll, share: total ? H[a.k] / total : 0 }; }), R = k => rows.find(x => x.k === k);
    const steps = []; let pool = free + Math.max(0, R('C').diff); const need = rows.filter(x => x.k !== 'C' && -x.diff > min), D = need.reduce((a, x) => a - x.diff, 0);
    if (total > 0 && (free > 5 || pool > Math.max(10, total * 0.02))) { const use = Math.min(pool, D); for (const x of need) { const amt = -x.diff / D * use; if (amt > Math.min(min, 5)) steps.push({ k: x.k, name: x.name, amt }); } const rest = free - steps.reduce((a, x) => a + x.amt, 0); if (rest > min) steps.push({ k: 'C', name: 'Bargeld', amt: rest }); }
    const over = rows.filter(x => x.k !== 'C' && x.ist - x.soll > PLAN.over * total), d = new Date(o.now || Date.now()), y0 = Date.UTC(d.getUTCFullYear(), 0, 1), bal = p.on && over.length > 0 && d.getUTCMonth() === 0 && p.t < y0;
    const worst = (o.worstS != null ? o.worstS : H.S * 0.77) + H.R * PLAN.dd.R[PLAN.dd.R[o.rot] ? o.rot : 'mid'] + H.T * PLAN.dd.T + H.K * PLAN.dd.K, wait = H.C + (o.idle || 0), zins = wait * p.z / 100;
    return { on: p.on, lv: p.lv, own: !!p.w, name: p.w ? 'Eigene Aufteilung' : PLAN.lv[p.lv].name, total, sum, free, rows, steps, over, bal, worst, worstPct: sum ? worst / sum : 0, crypto: o.crypto != null && sum ? o.crypto / sum : null, wait, ready: H.K + H.T, z: p.z, zins, c: !p.on || !total ? 'grey' : bal || steps.length ? 'yellow' : 'green' };
  }
  // ---------- Portfolio automatisch ----------
  // Bestände von OKX (Server, nur Lesezugang) und Ledger (App, öffentliche Adressen) ins Portfolio. ex = was noch woanders liegt, s = schon abgeglichene Werte, o = OKX gehört dazu.
  // Coins der Rotation zählen nicht mit, sie haben ihren eigenen Topf. Dollar- und Euro-Coins sind Bargeld
  const BARC = new Set(['USD', 'USDC', 'USDT', 'USDG', 'EUR', 'EURC', 'DAI', 'PYUSD', 'FDUSD', 'USDE', 'USDS', 'RLUSD', 'TUSD', 'EURI', 'EURQ', 'EURR', 'USDQ', 'USDR']);
  const mengen = x => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([k, v]) => /^[A-Z0-9]{1,12}$/.test(k) && +v > 0 && isFinite(+v)).slice(0, 60).map(([k, v]) => [k, +v]));
  const cleanAuto = x => ({ on: !!(x && x.on), o: !!(x && x.o), ex: mengen(x && x.ex), s: (Array.isArray(x && x.s) ? x.s : []).filter(k => /^[A-Z0-9]{1,12}$/.test(k)).slice(0, 60), t: Math.max(0, +(x && x.t) || 0) });
  const cleanLed = x => ({ t: Math.max(0, +(x && x.t) || 0), b: mengen(x && x.b) });
  function rotQty(rot) { const h = (rot && rot.h) || {}, q = {}; for (const [k, s] of [['B', 'BTC'], ['G', 'GOLD']]) if (h[k] && h[k].p > 0) q[s] = h[k].u / h[k].p; for (const [s, y] of Object.entries(h.X || {})) if (y && y.p > 0) q[s] = (q[s] || 0) + y.u / y.p; return q; }
  // src = { okx: {Kürzel: Menge}, led: {…}, p: Kurse von OKX }, px = Kurse in USD. Ergebnis: rows zum Anzeigen, pf = neues Portfolio, ch = Änderungen, cash = Bargeld bei OKX
  function autoPf(st, src, px, now) {
    const A = cleanAuto(st.auto), sp = cleanSpot(st.spot), R = rotQty(st.rot), O = {}, cash = {}, pk = {}; for (const [c, v] of Object.entries((src && src.p) || {})) if (+v > 0) pk[normSym(c)] = +v;
    for (const k of ['okx', 'led']) for (const [c, v] of Object.entries((src && src[k]) || {})) { const q = +v; if (!(q > 0)) continue; if (BARC.has(c)) { cash[c] = (cash[c] || 0) + q; continue; } const s = c === 'BETH' ? 'ETH' : normSym(c); (O[s] = O[s] || { okx: 0, led: 0 })[k] += q; }
    const price = s => { const p = (px || {})[TSYM(s)] || pk[s]; return p > 0 ? p : null; }, rows = [], ch = []; let pf = sp.pf.map(e => ({ ...e }));
    for (const s of new Set([...Object.keys(O), ...A.s])) {
      const o = O[s] || { okx: 0, led: 0 }, h = pf.find(e => e.sym === s), alt = h ? h.qty : 0, p = price(s), rot = Math.min(o.okx, R[s] || 0), ex = A.ex[s] || 0, sum = Math.max(0, o.okx + o.led - rot + ex), klein = p ? sum * p < 1 : !KNOWN[s] && !h; if (klein && !h) continue;
      rows.push({ s, name: ltAsset(s).name, ...o, rot, ex, sum, have: alt, p }); const d = sum - alt; if (p ? Math.abs(d) * p < 1 : Math.abs(d) <= alt * 5e-4) continue;
      if (sum <= 0 || klein) pf = pf.filter(e => e !== h); else if (h) { if (d > 0) h.avg = h.avg && p ? (h.avg * h.qty + p * d) / sum : 0; h.qty = sum; } else pf.push({ sym: s, qty: sum, avg: A.on && p ? p : 0 }); ch.push({ s, name: ltAsset(s).name, from: alt, to: sum <= 0 || klein ? 0 : sum, d, v: p ? Math.abs(d) * p : null });
    }
    rows.sort((a, b) => (b.p || 0) * b.sum - (a.p || 0) * a.sum); return { rows, cash, pf: cleanPf(pf), ch, s: [...new Set([...A.s, ...rows.map(x => x.s)])] };
  }
  // ---------- Zinsen auf wartendes Geld ----------
  // Angebote für Österreich mit Stand. p = Aktionszins für neue Kunden bis Tag (bis) oder für Monate (mon), höchstens auf max Euro, z = Dauerzins, k = Steuer in %, auto = der Anbieter zieht die Steuer ab, s = wer haftet
  const ZINS = { t: Date.UTC(2026, 11, 23), ezb: 2.75, inf: 3.1, src: 'https://www.sparzinsen.at/tagesgeld/', L: [
    { n: 'Trade Republic', p: 4, bis: Date.UTC(2027, 2, 1), max: 20000, z: 2.75, k: 25, auto: true, s: 'Einlagensicherung der Partnerbank', u: 'https://traderepublic.com/de-at/zinsen' },
    { n: 'Scalable Capital', z: 2.85, k: 25, auto: true, s: 'Einlagensicherung der Partnerbank', h: 'Satz gilt ab 1.1.2027' },
    { n: 'Renault Bank direkt', p: 3.5, mon: 4, z: 2.3, k: 25, auto: true, s: 'Einlagensicherung Frankreich' },
    { n: 'Bundesschatz, 1 Monat', z: 2.7, k: 27.5, auto: true, s: 'Republik Österreich haftet', h: 'Geld liegt einen Monat, früher raus kostet einen kleinen Abzug' },
    { n: 'Porsche Bank Sparen Flex', z: 2.4, k: 25, auto: true, s: 'Einlagensicherung Österreich' },
    { n: 'DenizBank', p: 3.5, mon: 3, z: 1.8, k: 25, auto: true, s: 'Einlagensicherung Österreich' } ],
    okx: { p: 4.44, s: 3.6, u: 'https://www.okx.com/en-eu/earn' } };
  // Was bringt ein Betrag in Euro in den nächsten 12 Monaten, nach Steuer? Aktionszins nur, solange er läuft, und nur bis zur Obergrenze
  function zinsView(eur, now, L = ZINS.L) {
    const a = Math.max(0, +eur || 0), D = 864e5;
    return L.map(o => { const d = o.p ? Math.max(0, Math.min(365, o.bis ? (o.bis - now) / D : o.mon * 30.42)) : 0, pa = o.p ? Math.min(a, o.max || Infinity) : 0, g = pa * (o.p || 0) / 100 * d / 365 + pa * o.z / 100 * (365 - d) / 365 + (a - pa) * o.z / 100, net = g * (1 - o.k / 100), alt = a * o.z / 100 * (1 - o.k / 100); return { ...o, d, gross: g, net, alt, eff: a ? net / a : 0, promo: d > 0 }; }).sort((x, y) => y.net - x.net);
  }
  // ---------- „Das machst du heute“: eine Liste für alles ----------
  // App und Server füllen dieselbe Liste. Jeder Eintrag: k = Art, c = Farbe, t = was tun, s = warum, li = einzelne Schritte, id, info = nur zur Kenntnis (zählt nicht als Aufgabe)
  // x: { spot, zone, checks, rot, sell, plan, crash, tasks, ev, mo: heute ist Montag, m: Betrag als Text }
  const joinDe = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
  function todayList(x) {
    const L = [], m = x.m || (v => de(v, 0) + ' $'), T = x.spot, X = x.crash;
    if (X && X.code === 'buy') L.push({ k: 'crash', c: 'red', t: `Flash Crash: ${joinDe(X.list.filter(a => a.wide && a.n >= 1).map(a => ltAsset(a.s).name))} aus der Crash-Kasse kaufen`, s: 'Der Kaufkurs ist erreicht. Nur Spot, mit Limit-Order.' });
    else if (X && X.code === 'pre') L.push({ k: 'crash', c: 'yellow', t: 'Bitcoin fällt schnell: Limit-Orders prüfen', s: 'Noch nicht kaufen, nur vorbereiten.' });
    for (const c of tradeSort((x.checks || []).filter(c => !['keep', 'nodata'].includes(c.act)))) L.push({ k: 'trade', c: c.c === 'green' ? 'yellow' : c.c, t: `${c.name} ${c.side}: ${c.label}`, s: c.text, id: c.id, act: c.act, v: c.newStop || null, p: c.price, n: c.name });
    for (const a of x.sell || []) L.push({ k: 'sell', c: a.advice.c, t: a.advice.sell === 1 ? `${a.name}: Verkauf prüfen` : `${a.name}: ${Math.round((a.advice.sell || 0.1) * 100)} % verkaufen`, s: a.advice.text, id: a.sym, f: a.advice.sell || 0 });
    if (T && !T.done && T.c !== 'grey') {
      const b = T.rows.filter(r => r.now > 0.5), z = x.zone;
      const zo = T.method === 'zone', N = b.map(r => r.name), auch = b[0] && b[0].sym === 'BTC' ? N.slice(1) : [], wozu = zo ? `${x.mo ? 'Heute ist Montag, dein Kauftag. ' : ''}Einmal pro Woche reicht.` : `Laut deinem Plan (${LT_METHODS[T.method]}).`;
      if (b.length && T.ohne) L.push({ k: 'spot', c: 'green', t: `Ja, heute ${auch.length ? 'Bitcoin' : joinDe(N)} ${zo ? 'nachkaufen' : 'kaufen'}`, s: `${auch.length ? `Auch ${zo ? 'günstig' : 'dabei'}: ${joinDe(auch)}. ` : ''}${wozu}`, wer: N, auch });
      else if (b.length) L.push({ k: 'spot', c: 'green', t: `${joinDe(b.map(r => `${r.name} für ${m(r.now)}`))} nachkaufen`, s: `${zo && z && !z.error ? `${z.zone === 'strong' ? 'Sehr günstig' : 'Kaufzone'}: ${z.buyN} von ${z.buyMax} Boden-Signalen. ` : ''}${wozu}`, wer: N, amt: T.now, rows: b.map(r => [r.name, r.now]) });
      else if (/kein Geld/.test(T.title)) L.push({ k: 'cash', c: 'yellow', t: 'Kaufzone, aber deine Nachkauf-Kasse ist leer', s: 'Trag ein, wie viel Bargeld für Nachkäufe bereitliegt, dann rechnet die App den Betrag aus.' });
    }
    const M = x.rot; if (M && M.act) L.push({ k: 'rot', c: 'yellow', kauf: M.moves.some(a => a.d > 0), t: M.start ? `Rotation starten: ${m(M.V.total)} aufteilen` : 'Rotation: umschichten', s: '', li: [...M.moves.map(a => `${a.name}${a.s && a.s !== a.name ? ` (${a.s})` : ''} ${a.d < 0 && a.all ? `ganz verkaufen (${m(-a.d)})` : `für ${m(Math.abs(a.d))} ${a.d > 0 ? 'kaufen' : 'verkaufen'}`}${a.why ? `, ${ALT_WHY[a.why]}` : ''}`), ...(M.start ? [`Der Rest (${m(M.tgt.C * M.V.total)}) wartet in USDC`] : [])] });
    const P = x.plan; if (P && P.on) {
      if (P.bal) L.push({ k: 'bal', c: 'yellow', t: 'Einmal im Jahr: Töpfe ausgleichen', s: `Zu groß: ${joinDe(P.over.map(a => `${a.name} (${m(a.diff)} zu viel)`))}. Der Ausgleich hat im Test den größten Rückgang fast halbiert.` });
      else if (P.steps.length) L.push({ k: 'plan', c: 'yellow', t: `${m(P.steps.reduce((a, b) => a + b.amt, 0))} auf deine Töpfe verteilen`, s: '', li: P.steps.map(a => `${a.name}: ${m(a.amt)}`) });
    }
    for (const a of x.tasks || []) L.push({ k: 'task', c: 'yellow', t: a.t, s: a.s || '', id: a.id });
    const rank = { red: 0, green: 1, yellow: 1, grey: 2 }; L.sort((a, b) => rank[a.c] - rank[b.c]);
    for (const e of x.ev || []) L.push({ k: 'ev', c: 'grey', info: true, t: e.t, s: e.s });
    return L;
  }
  // Die eine Ampel der Startseite: Rot = zuerst etwas sichern, Grün = heute kaufen, Gelb = warten. w = das Wort neben der Lampe, s = ein Satz dazu
  // x: { zone: Kaufzone von Bitcoin, mo: heute ist Montag, next: ab wann es weitergeht (Text), wenn das Wochenziel erreicht ist, monat: Plan mit Monatskäufen }
  function ampelHeute(L, x = {}) {
    const n = L.filter(a => !a.info), rot = n.find(a => a.c === 'red'), kauf = n.find(a => a.k === 'spot' || a.k === 'cash') || n.find(a => a.k === 'rot' && a.kauf), z = x.zone && !x.zone.error ? x.zone : null, hot = !!z && z.zone === 'hot';
    if (rot) return { c: 'red', w: 'Achtung', x: rot, s: rot.k === 'crash' ? 'Die Kurse stürzen ab. Jetzt zählt nur dein Crash-Plan.' : rot.k === 'trade' ? 'Ein Trade braucht dich jetzt. Alles andere kann warten.' : hot ? `Bitcoin ist überhitzt: ${z.hotN} von ${z.hotMax} Hoch-Signalen. Jetzt Gewinn sichern.` : 'Ein Wert in deinem Portfolio steht auf Verkaufen.' };
    if (hot) return { c: 'red', w: 'Achtung', s: `Bitcoin ist überhitzt: ${z.hotN} von ${z.hotMax} Hoch-Signalen. Heute nichts kaufen.` };
    if (kauf) {
      const N = kauf.wer || [], b = !N.length || N.includes('Bitcoin'), an = z && z.zone !== 'normal';
      return { c: 'green', w: 'Kaufen', x: kauf, s: (x.mo && kauf.k === 'spot' && !x.monat ? 'Montag ist dein Kauftag. ' : '') + (kauf.k === 'rot' ? 'Deine Rotation ist heute dran.' : b && an ? `Bitcoin ist ${z.zone === 'strong' ? 'sehr günstig' : 'günstig'}. ${z.buyN} von ${z.buyMax} Signalen sprechen dafür.` : b ? 'Laut deinem Plan ist heute Kauftag.' : `${joinDe(N)} ${N.length > 1 ? 'sind' : 'ist'} gerade günstig.`) };
    }
    if (n.length) return { c: 'yellow', w: 'Warten', s: x.next && !x.monat ? `Wochenziel erreicht. ${n.length === 1 ? 'Eine Sache ist noch zu tun.' : `${n.length} Sachen sind noch zu tun.`}` : `Heute nichts nachkaufen. ${n.length === 1 ? 'Eine Sache ist aber zu tun.' : `${n.length} Sachen sind aber zu tun.`}` };
    if (x.next) return { c: 'yellow', w: 'Warten', s: x.monat ? `Für heute ist alles erledigt. Nachkaufen geht wieder ab ${x.next}.` : `Wochenziel erreicht. Weiter geht es am ${x.next}.`, fertig: true };
    return { c: 'yellow', w: 'Warten', s: z ? `Heute musst du nichts tun. Für Bitcoin ${z.buyN === 1 ? 'spricht' : 'sprechen'} ${z.buyN} von ${z.buyMax} Signalen, gekauft wird ab ${z.need}.` : 'Heute musst du nichts tun.', sig: z ? [z.buyN, z.buyMax, z.need] : null };
  }
  // ---------- Die drei Märkte: Krypto, Gold, Aktien ----------
  // App und Telegram füllen dieselbe Übersicht. Krypto zählt nach der Kaufzone von Bitcoin, Gold nach seiner 200-Tage-Linie von heute (dieselbe Regel wie in der
  // Geld-Rotation). Unter 1 % Abstand heißt es „auf der Kippe“. Bei den Aktien zählen nur die stärksten der großen, die über ihrer 200-Tage-Linie liegen
  const KIPPE = 0.01, AKTIEN = { NVDA: 'Nvidia', AAPL: 'Apple', GOOGL: 'Alphabet', MSFT: 'Microsoft', AMZN: 'Amazon', TSM: 'TSMC', AVGO: 'Broadcom', META: 'Meta', TSLA: 'Tesla' };
  // Stand einer Aktie aus Tagesschlüssen [{ t, c }]: Kurs, 200-Tage-Linie, Gewinn in 63 Handelstagen (3 Monate) und am letzten Tag. Sprünge über 35 % an einem Tag sind meist ein Aktiensplit, dann lieber weglassen
  function aktieStat(k, now) {
    const x = (k || []).filter(r => r.c > 0 && r.t + 864e5 <= now && ![0, 6].includes(new Date(r.t).getUTCDay())).slice(-200), n = x.length, a = x[n - 1];
    if (n < 200 || now - a.t > 6 * 864e5 || x.some((r, i) => i && Math.abs(r.c / x[i - 1].c - 1) > 0.35)) return null;
    return { p: a.c, d: new Date(a.t).toISOString().slice(0, 10), sma: +(x.reduce((q, r) => q + r.c, 0) / n).toPrecision(7), r: +(a.c / x[n - 64].c - 1).toFixed(4), ch: +(a.c / x[n - 2].c - 1).toFixed(4) };
  }
  const linie = d => `${de(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0)} % ${d < 0 ? 'unter' : 'über'} der 200-Tage-Linie`;
  // x: { zone: Kaufzone von Bitcoin, gold: Goldkurs, linie: 200-Tage-Linie von Gold, stk: { t, res } }. Antwort je Markt: c = Farbe, w = Wort, s = Grund
  function maerkte(x, now) {
    const z = x.zone && !x.zone.error ? x.zone : null, K = !z ? { c: 'grey', w: 'keine Einschätzung', s: 'Heute fehlen die Tageskurse.' } : z.zone === 'hot' ? { c: 'red', w: 'überhitzt', s: `${z.hotN} von ${z.hotMax} Hoch-Signalen` }
      : z.zone === 'normal' ? { c: 'yellow', w: 'abwarten', s: `${z.buyN} von ${z.buyMax} Boden-Signalen, günstig ab ${z.need}` } : { c: 'green', w: z.zone === 'strong' ? 'sehr günstig' : 'günstig', s: `${z.buyN} von ${z.buyMax} Boden-Signalen` };
    const d = x.gold > 0 && x.linie > 0 ? x.gold / x.linie - 1 : null, G = !(x.gold > 0) ? { c: 'grey', w: 'Kurs fehlt', s: '' } : d == null ? { c: 'grey', w: 'Trend fehlt', s: '' } : { c: Math.abs(d) < KIPPE ? 'yellow' : d > 0 ? 'green' : 'red', w: Math.abs(d) < KIPPE ? 'auf der Kippe' : d > 0 ? 'Trend nach oben' : 'Trend nach unten', s: linie(d), d };
    const S = x.stk && now - x.stk.t < 4 * 864e5 ? x.stk.res || {} : {}, A = Object.entries(S).map(([k, v]) => ({ k, n: AKTIEN[k] || k, ...v, up: v.p > v.sma })).sort((a, b) => b.r - a.r);
    return { K, G, A: { n: A.length, L: A, top: A.filter(a => a.up && a.r > 0).slice(0, 3) } };
  }
  // ---------- Ausblenden: Teile, die man nicht braucht, verschwinden aus App, Tagesliste und Telegram ----------
  const TEILE = [['rotation', 'Rotation', 'Geld wechselt zwischen Bitcoin, Gold und Aktien'], ['bot', 'Bot', 'handelt mit Spielgeld'], ['crash', 'Crash-Plan', 'Kaufkurse für einen plötzlichen Absturz'], ['plan', 'Aufteilung', 'wie viel Geld in welchen Topf gehört'], ['zins', 'Zinsen', 'Angebote für wartendes Geld'], ['haus', 'Haushalt', 'Einnahmen und Ausgaben'], ['todo', 'Aufgaben', 'Aufgabenliste in App und Telegram'], ['journal', 'Tagebuch', 'beendete Trades mit Ergebnis']];
  const cleanAus = x => TEILE.map(t => t[0]).filter(k => Array.isArray(x) && x.includes(k));
  // Überschrift dazu
  function todayHead(L) {
    const n = L.filter(a => !a.info), r = n.filter(a => a.c === 'red').length;
    return !n.length ? { c: 'green', t: 'Heute musst du nichts tun', n: 0 } : { c: r ? 'red' : 'yellow', t: r ? r === 1 ? 'Eine Sache ist dringend' : `${r} Sachen sind dringend` : n.length === 1 ? 'Heute gibt es eine Sache zu tun' : `Heute gibt es ${n.length} Sachen zu tun`, n: n.length, r };
  }
  // ---------- Nachrichten für den Ausblick ----------
  // Wichtigste Meldungen der letzten 24 Stunden: Risiko zuerst, dann eigene Werte, US-Wirtschaft, Bitcoin, Krypto allgemein (deutsche Titel leicht bevorzugt)
  function newsTop(items, now, syms = [], max = 3) {
    const seen = new Set(), L = []; let pos = 0, neg = 0, n = 0;
    for (const it of items || []) {
      const age = now - it.t; if (age > 864e5 || age < -60e3) continue;
      const f = feat(it), key = it.title.trim().toLowerCase().slice(0, 60); if (seen.has(key) || !(f.sev || f.m.length || f.x || f.c)) continue;
      seen.add(key); n++; if (it.s > 0) pos++; else if (it.s < 0) neg++;
      const w = (f.sev ? 4 : 0) + (f.m.some(s => syms.includes(s)) ? 2.5 : 0) + (f.x ? 2 : 0) + (f.m.includes('BTC') ? 1.5 : f.c ? 0.7 : 0) + (it.s ? 0.8 : 0) + 1 - age / 864e5 + (/[äöüß]|(^| )(der|die|das|und|für|auf)( |$)/i.test(it.title) ? 0.6 : 0);
      L.push([w, it]);
    }
    return { top: L.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]), pos, neg, n };
  }

  // ---------- Kaufzone: seltene, günstige Nachkäufe, und Überhitzung ----------
  // Boden-Signale (bekannte Schwellen): AHR999 < 0,45 · MVRV < 1 · Puell < 0,5 · Mayer < 0,8 · Kurs höchstens 10 % über der 200-Wochen-Linie · Wochen-RSI < 35.
  // Kaufzone, wenn mindestens die Hälfte der verfügbaren Signale an ist (6 → 3, 4 → 2, 3 → 2). Sehr günstig ab einem Signal mehr.
  // Altcoins haben nur drei Kurs-Signale: Mayer, 200-Wochen-Linie, Wochen-RSI.
  // Hoch-Signale: AHR999 > 4 · MVRV > 3,5 · Puell > 4 · Mayer > 2,4 · Wochen-RSI > 85. Überhitzt ab 2.
  // Test mit Bitcoin-Kursen 2013–2026: Nach Kaufzonen-Tagen (3 von 6) war Bitcoin ein Jahr später in 98–100 % der Fälle im Plus.
  const GENESIS = Date.UTC(2009, 0, 3);
  function zoneParts(k, i, o = {}) {
    const c = k.map(x => x.c), price = c[i], btc = !!o.btc;
    if (i < 199) return null;
    let s = 0, sl = 0; for (let j = i - 199; j <= i; j++) { s += c[j]; sl += Math.log(c[j]); }
    const s200 = s / 200, g200 = Math.exp(sl / 200);
    let s1400 = null; if (i >= 1399) { let t = 0; for (let j = i - 1399; j <= i; j++) t += c[j]; s1400 = t / 1400; }
    const age = (k[i].t - GENESIS) / 864e5, ahr = btc ? (price / g200) * (price / Math.pow(10, 5.84 * Math.log10(age) - 17.01)) : null;
    return { price, s200, mayer: price / s200, s1400, ahr };
  }
  function zoneCalc(k, o = {}) {
    const n = k.length; if (n < 210) return { error: 'Zu wenig Tageskurse' };
    const z = zoneParts(k, n - 1, o), W = toWeeks(k).slice(0, -1).map(w => w.c), wr = W.length > 15 ? rsi(W)[W.length - 1] : null;
    const mv = o.mvrv != null && isFinite(o.mvrv) ? +o.mvrv : null, pu = o.puell != null && isFinite(o.puell) ? +o.puell : null, f2 = x => de(x, 2);
    const B = [], H = [], it = (arr, key, name, value, on, thr, info) => arr.push({ key, name, value, on: !!on, thr, info });
    if (z.ahr != null) it(B, 'ahr', 'AHR999', f2(z.ahr), z.ahr < 0.45, 'unter 0,45', 'Kurs gegen 200-Tage-Durchschnittskosten und langfristige Wachstumskurve. Unter 0,45 war historisch eine Bodenzone.');
    if (mv != null) it(B, 'mvrv', 'MVRV', f2(mv), mv < 1, 'unter 1', 'Marktwert geteilt durch den Einkaufswert aller Coins. Unter 1 liegen die Halter im Schnitt im Verlust, das war selten und meist nahe am Boden.');
    if (pu != null) it(B, 'puell', 'Puell-Multiple', f2(pu), pu < 0.5, 'unter 0,5', 'Einnahmen der Miner gegen ihren Jahresdurchschnitt. Unter 0,5 stehen die Miner unter Druck, oft nahe am Boden.');
    it(B, 'mayer', 'Mayer-Multiple', f2(z.mayer), z.mayer < 0.8, 'unter 0,8', 'Kurs geteilt durch die 200-Tage-Linie. Unter 0,8 ist der Kurs weit unter seinem Durchschnitt.');
    const w200 = z.s1400 || (o.w200 > 0 ? o.w200 : null); // o.w200: Durchschnitt aus 200 Wochenkerzen, falls zu wenig Tageskerzen da sind
    if (w200) it(B, 'w200', '200-Wochen-Linie', `${sg((z.price / w200 - 1) * 100, 0)} % (${px(w200)})`, z.price < w200 * 1.1, 'höchstens 10 % darüber', 'Die langfristigste Durchschnittslinie. In der Nähe lagen historisch die großen Tiefs.');
    if (wr != null) it(B, 'wrsi', 'RSI (Woche)', de(wr, 0), wr < 35, 'unter 35', 'Schwung auf Wochenbasis. Unter 35 ist der Markt stark ausverkauft.');
    if (z.ahr != null) it(H, 'ahr', 'AHR999', f2(z.ahr), z.ahr > 4, 'über 4', '');
    if (mv != null) it(H, 'mvrv', 'MVRV', f2(mv), mv > 3.5, 'über 3,5', '');
    if (pu != null) it(H, 'puell', 'Puell-Multiple', f2(pu), pu > 4, 'über 4', '');
    it(H, 'mayer', 'Mayer-Multiple', f2(z.mayer), z.mayer > 2.4, 'über 2,4', '');
    if (wr != null) it(H, 'wrsi', 'RSI (Woche)', de(wr, 0), wr > 85, 'über 85', '');
    const buyN = B.filter(x => x.on).length, hotN = H.filter(x => x.on).length, need = Math.max(2, Math.ceil(B.length / 2)), strong = need + 1;
    const zone = hotN >= 2 ? 'hot' : buyN >= strong ? 'strong' : buyN >= need ? 'buy' : 'normal';
    const L = { strong: { c: 'green', label: 'Sehr günstig' }, buy: { c: 'green', label: 'Kaufzone' }, normal: { c: 'grey', label: 'Kein Nachkauf' }, hot: { c: 'red', label: 'Überhitzt' } }[zone];
    return { price: z.price, buy: B, hot: H, buyN, buyMax: B.length, hotN, hotMax: H.length, need, zone, ...L, ahr: z.ahr, mayer: z.mayer, mvrv: mv, puell: pu, wr, onchain: mv != null || pu != null };
  }
  // Wann war zuletzt Kaufzone (nur Kurs-Signale, damit es über die ganze Geschichte geht)?
  function zoneHist(k, o = {}) {
    const n = k.length, c = k.map(x => x.c), s200 = sma(c, 200), g200 = sma(c.map(Math.log), 200), s1400 = sma(c, 1400);
    const W = toWeeks(k), wR = rsi(W.map(w => w.c)), wAt = new Array(n).fill(null); let wi = -1;
    for (let i = 0; i < n; i++) { while (wi + 1 < W.length && W[wi + 1].end < i) wi++; wAt[i] = wi >= 0 ? wR[wi] : null; }
    let last = null, days = 0, ph = null; // ph: laufende Phase, Lücken bis 30 Tage zählen dazu
    for (let i = 199; i < n; i++) {
      const age = (k[i].t - GENESIS) / 864e5, ahr = o.btc ? (c[i] / Math.exp(g200[i])) * (c[i] / Math.pow(10, 5.84 * Math.log10(age) - 17.01)) : null;
      const sig = [ahr != null ? ahr < 0.45 : null, c[i] / s200[i] < 0.8, s1400[i] ? c[i] < s1400[i] * 1.1 : null, wAt[i] != null ? wAt[i] < 35 : null].filter(x => x != null);
      if (sig.filter(Boolean).length >= Math.max(2, Math.ceil(sig.length / 2))) { last = k[i].t; if (i >= n - 365) days++; ph = ph && i - ph.b <= 30 ? { ...ph, b: i } : { a: i, b: i }; }
    }
    const cur = ph && n - 1 - ph.b <= 1 ? { since: k[ph.a].t, price: c[ph.a], chg: c[n - 1] / c[ph.a] - 1 } : null;
    return { last, days365: days, cur };
  }
  // MVRV und Puell aus Coin-Metrics-Tagesdaten ([{CapMVRVCur, IssTotUSD}], ältester zuerst)
  function cmMetrics(rows) {
    const v = (rows || []).filter(r => r && r.CapMVRVCur != null), iss = (rows || []).map(r => r && r.IssTotUSD != null ? +r.IssTotUSD : null).filter(x => x != null && isFinite(x));
    const mvrv = v.length ? +v[v.length - 1].CapMVRVCur : null, puell = iss.length >= 300 ? iss[iss.length - 1] / avg(iss.slice(-365)) : null;
    return { mvrv: isFinite(mvrv) ? mvrv : null, puell: isFinite(puell) ? puell : null, t: rows && rows.length ? Date.parse(rows[rows.length - 1].time) : null };
  }

  // ---------- Ampel für Spot-Käufe ----------
  const dateDe = t => new Date(t).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  function ampLight(A, o = {}) {
    if (!A) return { c: 'grey', reason: 'nodata', label: 'Keine Daten', why: 'Tageskurse fehlen.' };
    const v = A.live.verdict, n = A.live.buy + A.live.neutral + A.live.sell, cnt = `${A.live.buy} von ${n} Indikatoren auf Kaufen, ${A.live.sell} auf Verkaufen.`;
    const since = A.state.since ? ` Signal seit ${dateDe(A.state.since)}.` : '';
    let L;
    if (A.state.state === 1 && v.c !== 'red') L = { c: v.c === 'green' ? 'green' : 'yellow', reason: 'up', label: v.c === 'green' ? v.label : 'Neutral, investiert bleiben', why: `${cnt} Ampel-Regel: investiert sein.${since}` };
    else if (A.state.state === 1) L = { c: 'yellow', reason: 'wobble', label: `${v.label} (zählt ab Tagesschluss)`, why: `${cnt} Heute kippt es Richtung Verkaufen. Das zählt erst, wenn der Tag so schließt.${since}` };
    else if (v.c === 'green') L = { c: 'yellow', reason: 'turn', label: `${v.label} (zählt ab Tagesschluss)`, why: `${cnt} Heute dreht es Richtung Kaufen. Das zählt erst, wenn der Tag so schließt.${since}` };
    else L = { c: 'red', reason: 'down', label: v.c === 'red' ? v.label : 'Neutral, Bargeld bleiben', why: `${cnt} Ampel-Regel: Bargeld halten.${since}` };
    if (L.reason === 'up' && L.c === 'green' && (o.block || o.warn)) L = { ...L, c: 'yellow', reason: 'block', label: 'Heute warten', why: o.block ? `${o.block.name} ${fmtIn(o.block.t - (o.now || Date.now()))}. Erst danach kaufen, am besten morgen.` : `Risikomeldung: „${o.warn}“. Heute lieber nicht kaufen.` };
    return L;
  }
  function zoneLight(Z) {
    if (!Z || Z.error) return { c: 'grey', reason: 'nodata', label: 'Keine Daten', why: (Z && Z.error) || 'Tageskurse fehlen.' };
    const why = `${Z.buyN} von ${Z.buyMax} Boden-Signalen${Z.hotN ? `, ${Z.hotN} von ${Z.hotMax} Hoch-Signalen` : ''}.`;
    if (Z.zone === 'strong' || Z.zone === 'buy') return { c: 'green', reason: 'up', label: Z.label, why: `${why} Historisch gute Nachkauf-Tage.` };
    if (Z.zone === 'hot') return { c: 'red', reason: 'down', label: Z.label, why: `${why} Teilgewinne mitnehmen, nicht nachkaufen.` };
    return { c: 'yellow', reason: 'wait', label: 'Kein Nachkauf', why: `${why} Nötig sind ${Z.need}. Geld liegen lassen.` };
  }
  function spotLight(st, o = {}) {
    if (o.zone !== undefined) return zoneLight(o.zone);
    if (o.amp !== undefined) return ampLight(o.amp, o);
    if (!st || st.error) return { c: 'grey', reason: 'nodata', label: 'Keine Daten', why: (st && st.error) || 'Kurse fehlen.' };
    const line = px(st.s10); let L;
    if (st.trend === 1 && st.liveSide === 1) L = { c: 'green', reason: 'up', label: 'Aufwärtstrend', why: `Über der 10-Monats-Linie (${line}).` };
    else if (st.trend === 1) L = { c: 'yellow', reason: 'wobble', label: 'Trend wackelt', why: `Der Monat schloss darüber, der Kurs ist gerade aber unter der Linie (${line}).` };
    else if (st.liveSide === 1) L = { c: 'yellow', reason: 'turn', label: 'Dreht vielleicht', why: `Abwärtstrend, aber der Kurs ist gerade wieder über der Linie (${line}). Der Monatsschluss entscheidet.` };
    else L = { c: 'red', reason: 'down', label: 'Abwärtstrend', why: `Unter der 10-Monats-Linie (${line}).` };
    if (L.c === 'green' && (o.block || o.warn)) L = { ...L, c: 'yellow', reason: 'block', label: 'Heute warten', why: o.block ? `${o.block.name} ${fmtIn(o.block.t - (o.now || Date.now()))}. Erst danach kaufen, am besten morgen.` : `Risikomeldung: „${o.warn}“. Heute lieber nicht kaufen.` };
    return L;
  }
  // Antwort auf „Spot kaufen heute?“: Monatsplan nach Methode, dazu Ampel und Tageshinweise
  function spotToday(cfg, info, ctx = {}) {
    const P = spotPlan(cfg, info, 1, ctx.now || Date.now()); let now = 0, wait = 0;
    // Kaufzone: höchstens ein Nachkauf pro Woche
    if (P.method === 'zone') ctx = { ...ctx, done: wochenziel(cfg, ctx.now || Date.now()).k != null };
    const rows = P.rows.map(r => {
      const I = info[r.sym], st = I && I.st, L = spotLight(st, { block: ctx.block, warn: (ctx.warn || {})[r.sym], now: ctx.now, ...(P.method === 'amp' ? { amp: (I && I.amp) || null } : P.method === 'zone' ? { zone: (I && I.zone) || null } : {}) });
      const x = { ...r, light: L, now: ctx.done ? 0 : r.buy, wait: 0, cond: '' };
      if (!ctx.done && r.buy > 0.5) {
        if (L.reason === 'block') { x.wait = r.buy; x.now = 0; x.cond = ctx.block ? `nach dem Termin (${ctx.block.name}), am besten morgen` : 'wenn die Risikomeldung geklärt ist'; }
        else if (L.reason === 'wobble' && P.method !== 'dca' && P.method !== 'amp') { const part = P.method === 'mix' ? Math.max(0, r.buy - r.share / 2) : r.buy; x.wait = part; x.now = r.buy - part; x.cond = `erst, wenn der Kurs wieder über ${px(st.s10)} liegt`; }
      }
      x.nowQty = !P.ohne && x.now > 0.5 && I && I.price ? x.now / I.price : null;
      now += x.now; wait += x.wait; return x;
    });
    let c, title;
    if (!P.sumW) { c = 'grey'; title = 'Noch kein Plan'; }
    else if (rows.every(r => r.light.reason === 'nodata')) { c = 'grey'; title = 'Kurse fehlen gerade'; }
    else if (ctx.done) { c = 'done'; title = P.method === 'zone' ? 'Wochenziel erreicht' : 'Diesen Monat erledigt'; }
    else if (P.method === 'zone') {
      const on = rows.filter(r => r.now > 0.5), hot = rows.filter(r => r.light.c === 'red'), names = x => x.map(r => r.name).join(', ').replace(/, ([^,]*)$/, ' und $1');
      if (on.length) { c = 'green'; title = `Ja, heute ${names(on)} nachkaufen`; }
      else if (rows.some(r => r.light.c === 'green')) { c = 'green'; title = 'Kaufzone, aber kein Geld in der Kasse'; }
      else if (hot.length) { c = 'red'; title = `${names(hot)} überhitzt: Teilgewinn mitnehmen`; }
      else { c = 'yellow'; title = 'Nein, heute nichts kaufen'; }
    }
    else if (now > 0.5 && wait < 0.5 && rows.filter(r => r.share > 0).every(r => r.light.c === 'green')) { c = 'green'; title = 'Ja, heute kaufen'; }
    else if (now > 0.5 && wait < 0.5) { c = 'yellow'; title = P.method === 'dca' ? 'Ja, Sparplan kaufen' : 'Nur einen Teil kaufen'; }
    else if (now > 0.5) { c = 'yellow'; title = 'Teilweise kaufen'; }
    else if (wait > 0.5) { c = 'yellow'; title = 'Heute noch warten'; }
    else { c = 'red'; title = 'Nein, heute nichts kaufen'; }
    const blocked = rows.some(r => r.light.reason === 'block' && r.wait > 0.5);
    return { ...P, rows, now, wait, c, title, blocked, done: !!ctx.done };
  }
  // Was sagt die Regel zu einem Wert, den ich schon habe?
  function pfAdvice(it, method) {
    const st = it.st;
    if (method === 'zone' && it.zone && !it.zone.error) {
      const Z = it.zone, cnt = `${Z.buyN} von ${Z.buyMax} Boden-Signalen, ${Z.hotN} von ${Z.hotMax} Hoch-Signalen.`;
      let a = Z.zone === 'hot' ? it.hotDone ? { c: 'yellow', label: 'Teilgewinn diese Woche erledigt', text: `Überhitzt: ${cnt} Nächste 10 % frühestens in einer Woche, falls es dann noch überhitzt ist.` }
        : { c: 'red', label: 'Teilgewinn mitnehmen (10 %)', sell: 0.1, text: `Überhitzt: ${cnt} Höchstens einmal pro Woche 10 % verkaufen und das Geld für die nächste Kaufzone zurücklegen.` }
        : Z.zone === 'normal' ? { c: 'green', label: 'Halten', text: `Normaler Bereich: ${cnt}` } : { c: 'green', label: 'Halten, Nachkauf möglich', text: `${Z.label}: ${cnt}` };
      if (it.amp && it.amp.state && it.amp.state.state === -1 && a.c === 'green') a = { ...a, text: `${a.text} Der Trend zeigt aber noch nach unten, also nur in kleinen Teilen nachkaufen.` };
      // Nur Bitcoin, Ethereum, Solana und XRP gehören zum Plan. Bei anderen Coins trug die Kaufzone in den Tests nicht (Cardano, Chainlink)
      if (!LT.some(x => x.sym === it.sym) && Z.zone !== 'hot') {
        const down = it.amp && it.amp.state && it.amp.state.state === -1, why = it.meme ? 'Meme-Coin: sehr hohes Risiko und nicht Teil deines Plans.' : 'Nicht Teil deines Plans. Bei solchen Coins hat die Kaufzone in den Tests nicht verlässlich funktioniert.';
        a = down ? { c: 'red', label: 'Verkauf prüfen', sell: 1, text: `${why} Dazu zeigt der Trend nach unten.` } : { c: 'yellow', label: 'Halten, nicht nachkaufen', text: `${why} Solange der Trend nach oben zeigt, kannst du halten.` };
      }
      return a;
    }
    if (method === 'amp') {
      const A = it.amp;
      if (!A) return { c: 'grey', label: 'Keine Daten', text: 'Für diesen Wert gibt es gerade keine Tageskurse.' };
      const pl = it.pl == null ? '' : it.pl >= 0 ? ` Du bist ${sg(it.pl * 100, 0)} % im Plus: Ein Verkauf würde den Gewinn sichern.` : ` Du bist ${sg(it.pl * 100, 0)} % im Minus: Ein Verkauf würde den Verlust begrenzen.`;
      const v = A.live.verdict, cnt = `Indikatoren: ${A.live.buy} Kaufen, ${A.live.neutral} Neutral, ${A.live.sell} Verkaufen.`;
      let a;
      if (A.state.state === 1 && v.c !== 'red') a = { c: 'green', label: 'Halten', text: `Ampel ${v.label}. ${cnt}` };
      else if (A.state.state === 1) a = { c: 'yellow', label: 'Halten, Warnsignal', text: `Heute ${v.label}. Schließt der Tag so, sieht die Ampel-Regel einen Verkauf vor. ${cnt}` };
      else a = { c: 'red', label: 'Verkauf prüfen', sell: 1, text: `Ampel ${v.label}${A.state.since ? ` seit ${dateDe(A.state.since)}` : ''}: Die Ampel-Regel hält in dieser Lage Bargeld. ${cnt}${pl}` };
      if (it.over && a.c === 'green') a = { ...a, c: 'yellow', label: 'Halten, nicht nachkaufen', text: `${a.text} Der Anteil ist mit ${Math.round(it.shareInv * 100)} % deutlich größer als dein Ziel (${Math.round(it.target * 100)} %).` };
      if (it.meme) a = { ...a, c: a.c === 'green' ? 'yellow' : a.c, text: `${a.text} Meme-Coin: sehr hohes Risiko und nicht Teil deiner Regeln.` };
      else if (!it.big) a = { ...a, text: `${a.text} Kein großer Wert: höheres Risiko als Bitcoin oder Gold.` };
      return a;
    }
    if (!st || st.error) return { c: 'grey', label: 'Keine Daten', text: 'Für diesen Wert gibt es gerade keine Monatskurse.' };
    const up = st.trend === 1, live = st.liveSide === 1, line = px(st.s10);
    const pl = it.pl == null ? '' : it.pl >= 0 ? ` Du bist ${sg(it.pl * 100, 0)} % im Plus: Ein Verkauf würde den Gewinn sichern.` : ` Du bist ${sg(it.pl * 100, 0)} % im Minus: Ein Verkauf würde den Verlust begrenzen.`;
    let a;
    if (up && live) a = { c: 'green', label: 'Halten', text: `Aufwärtstrend, über der 10-Monats-Linie (${line}).` };
    else if (up) a = { c: 'yellow', label: 'Halten, beobachten', text: `Der Kurs ist gerade unter der Linie (${line}). Schließt der Monat darunter, ${method === 'trend' ? 'sieht die Trendregel einen Verkauf vor' : method === 'mix' ? 'sieht die Mischung vor, die Hälfte zu verkaufen' : 'bleibt es beim Sparplan trotzdem beim Halten'}.` };
    else if (live) a = { c: 'yellow', label: 'Abwarten', text: `Abwärtstrend, aber der Kurs ist gerade wieder über der Linie (${line}). Der Monatsschluss entscheidet.` };
    else if (method === 'dca') a = { c: 'yellow', label: 'Halten (Sparplan)', text: `Abwärtstrend, unter der Linie (${line}). Beim Sparplan wird nicht verkauft.` };
    else a = { c: 'red', label: method === 'mix' ? 'Hälfte verkaufen prüfen' : 'Verkauf prüfen', sell: method === 'mix' ? 0.5 : 1,
      text: `Abwärtstrend, unter der Linie (${line}). ${method === 'mix' ? 'Die Mischung hält in dieser Lage nur die Hälfte. Hast du die Hälfte schon verkauft, einfach halten.' : 'Die Trendregel hält in dieser Lage Bargeld statt diesem Wert.'}${pl}` };
    if (it.over && a.c === 'green') a = { ...a, c: 'yellow', label: 'Halten, nicht nachkaufen', text: `${a.text} Der Anteil ist mit ${Math.round(it.shareInv * 100)} % deutlich größer als dein Ziel (${Math.round(it.target * 100)} %).` };
    if (it.meme) a = { ...a, c: a.c === 'green' ? 'yellow' : a.c, text: `${a.text} Meme-Coin: sehr hohes Risiko und nicht Teil deiner Regeln.` };
    else if (!it.big) a = { ...a, text: `${a.text} Kein großer Wert: höheres Risiko als Bitcoin oder Gold.` };
    return a;
  }
  function pfView(cfg, info, now = 0) {
    const method = LT_METHODS[cfg.method] ? cfg.method : 'mix', w = cfg.w || {}, sumW = Object.values(w).reduce((a, b) => a + (+b || 0), 0);
    const items = (cfg.pf || []).map(e => {
      const I = info[e.sym] || {}, st = I.st, price = I.price != null ? I.price : st && !st.error ? st.price : null;
      const value = price != null ? e.qty * price : null, cost = e.avg > 0 ? e.qty * e.avg : null;
      return { sym: e.sym, qty: e.qty, avg: e.avg, name: ltAsset(e.sym).name, price, value, cost, st, amp: I.amp, zone: I.zone,
        pl: value != null && cost ? value / cost - 1 : null, plAbs: value != null && cost ? value - cost : null,
        hotDone: !!(cfg.hotT && cfg.hotT[e.sym] && (now || Date.now()) - cfg.hotT[e.sym] < WEEK7),
        big: LT.some(a => a.sym === e.sym) || EXTRA.some(a => a.sym === e.sym), meme: isMeme(e.sym), target: sumW ? (+w[e.sym] || 0) / sumW : 0 };
    });
    const inv = items.reduce((a, x) => a + (x.value || 0), 0), cash = Math.max(0, +cfg.res || 0), total = inv + cash;
    items.forEach(x => { x.share = total && x.value != null ? x.value / total : null; x.shareInv = inv && x.value != null ? x.value / inv : null;
      x.over = x.target > 0 && x.shareInv != null && x.shareInv - x.target >= 0.1; x.advice = pfAdvice(x, method); });
    const known = items.filter(x => x.cost != null && x.value != null), cost = known.reduce((a, x) => a + x.cost, 0);
    const plAbs = known.length ? known.reduce((a, x) => a + x.plAbs, 0) : null;
    const worst = items.reduce((a, x) => a + (x.value || 0) * (x.st && !x.st.error && x.st.maxDD ? x.st.maxDD : 0.8), 0);
    const rank = { red: 0, yellow: 1, grey: 2, green: 3 }, todo = [];
    items.filter(x => x.advice.c !== 'green').sort((a, b) => rank[a.advice.c] - rank[b.advice.c]).forEach(x => todo.push({ c: x.advice.c, sym: x.sym, text: `${x.name}: ${x.advice.label}` }));
    const top = items.filter(x => x.share != null && x.share > 0.5).sort((a, b) => b.share - a.share)[0];
    if (top && !(method === 'zone' && top.sym === 'BTC')) todo.push({ c: 'yellow', text: `${top.name} macht ${Math.round(top.share * 100)} % von allem aus (mit Bargeld). Fällt ${top.name} um die Hälfte, verlierst du ${Math.round(top.share * 50)} % deines ganzen Portfolios.` });
    return { method, items, inv, cash, total, cost, plAbs, pl: known.length && cost ? plAbs / cost : null, plCount: known.length, worst, worstPct: total ? worst / total : null, todo };
  }

  // ---------- Gesamt-Entscheidung je Wert ----------
  const LABEL = { long: 'Long prüfen', short: 'Short prüfen', hold: 'Halten', exit: 'Ausstieg prüfen', wait: 'Abwarten', pause: 'Heute nicht traden', nodata: 'Keine Daten' };
  const LABEL_SPOT = { ...LABEL, long: 'Kauf prüfen', exit: 'Verkauf prüfen' };
  function decide(an, ctx) {
    if (!an || an.error) return { total: null, parts: [], action: { code: 'nodata', label: LABEL.nodata, text: (an && an.error) || 'Kursdaten fehlen.' } };
    const { dir, tech, bias, ind } = an, meta = ctx.meta, ns = ctx.news, m = ctx.macro;
    const newsS = ns.n ? Math.round(clamp(dir === 1 ? 50 + 50 * ns.sent : dir === -1 ? 50 - 50 * ns.sent : 50, 0, 100)) : 50;
    const fgS = meta.crypto ? fgScore(ctx.fg, dir) : 50;
    const dw = dir === 1 ? 'Long' : 'Short';
    const parts = [
      { key: 'tech', label: 'Technische Indikatoren', w: 60, score: tech,
        why: dir ? `Trend-Bias ${bias > 0 ? '+' : ''}${bias} zeigt Richtung ${dw}, Überzeugung ${tech}/100${an.adj.length ? ' (' + an.adj.join(', ') + ')' : ''}.` : `Kein klarer Trend (Bias ${bias > 0 ? '+' : ''}${bias}): die Indikatoren widersprechen sich${an.adj.length ? ' (' + an.adj.join(', ') + ')' : ''}.` },
      { key: 'news', label: 'Nachrichten', w: 15, score: newsS,
        why: ns.n ? `${ns.pos} positiv, ${ns.neg} negativ, ${ns.n - ns.pos - ns.neg} neutral (48 Std., ${ns.rel} direkt zu ${meta.name}).${dir ? (newsS >= 55 ? ' Passt zur Richtung.' : newsS <= 45 ? ' Spricht eher dagegen.' : '') : ''}` : (meta.crypto ? 'Keine aktuellen Meldungen: neutral gewertet.' : `Keine Meldungen zu ${meta.name}: neutral gewertet.`) },
      { key: 'macro', label: 'Wirtschaftsdaten (USA)', w: 15, score: m.score, why: m.why },
      { key: 'fg', label: 'Fear & Greed Index', w: 10, score: fgS,
        why: meta.crypto ? (fgWhy(ctx.fg, dir) || 'Nicht verfügbar: neutral gewertet.') : 'Gilt nur für Krypto: neutral gewertet.' }
    ];
    parts.forEach(p => { p.pts = p.score * p.w / 100; });
    const total = Math.round(parts.reduce((a, p) => a + p.pts, 0));
    const spot = !!ctx.spot, thr = ctx.thr, minCrv = ctx.minCrv || 1.5, st = cleanStrat(spot ? { ...(ctx.strat || {}), side: 'long' } : ctx.strat);
    const pos = spot && ctx.pos === 'short' ? 'none' : (ctx.pos || 'none'), L = spot ? LABEL_SPOT : LABEL;
    const pl = plan(an, dir || 1, { stopAtr: st.stop, trail: st.exit === 'trail' });
    const chk = entryCheck(an, total, st, thr, minCrv, pl);
    let code, text;
    const mNote = (m.block ? ` Achtung: ${m.blockEvent.name} ${fmtIn(m.blockEvent.t - ctx.now)}, Stop prüfen.` : '') + (ns.warn ? ` Risikomeldung: „${ns.warn.title}“.` : '');
    if (pos === 'long') {
      const what = spot ? 'deinen Bestand' : 'deine Long-Position';
      if (bias <= -25 || (ind.price < ind.ema50 && bias < 0)) { code = 'exit'; text = `Der Trend dreht gegen ${what} (Bias negativ, Kurs schwach). ${spot ? 'Verkauf oder Stop prüfen, Gewinne sichern.' : 'Stop prüfen oder Gewinne sichern.'}` + mNote; }
      else { code = 'hold'; text = `Der Trend stützt ${what} weiterhin.` + mNote; }
    } else if (pos === 'short') {
      if (bias >= 25 || (ind.price > ind.ema50 && bias > 0)) { code = 'exit'; text = 'Der Trend dreht gegen deine Short-Position (Bias positiv, Kurs stark). Stop prüfen oder Gewinne sichern.' + mNote; }
      else { code = 'hold'; text = 'Der Trend stützt deine Short-Position weiterhin.' + mNote; }
    } else if (ns.warn) {
      code = 'pause'; text = `Aktuelle Risikomeldung: „${ns.warn.title}“ (${ns.warn.src}). Erst prüfen, keine neuen Einstiege.`;
    } else if (m.block) {
      code = 'pause'; text = `${m.blockEvent.name} ${fmtIn(m.blockEvent.t - ctx.now)}. Kurz davor und danach nicht neu einsteigen.`;
    } else if (ind.atrRatio > 2.5) {
      code = 'pause'; text = `Extreme Schwankungen (${de(ind.atrRatio, 1)}× über normal). Stops werden hier leicht abgefischt.`;
    } else if (chk.ok) {
      code = dir === 1 ? 'long' : 'short';
      const how = st.entry === 'pullback' ? `Trend ${dw} mit Rücksetzer zur EMA 20 (Score ${total})` : `Score ${total} liegt über deiner Schwelle von ${thr}`;
      const exitTxt = st.exit === 'trail' ? `Stop bei ${px(pl.stop)}, danach mit dem Kurs nachziehen (Abstand ${de(st.stop, 1)}× ATR)` : `Chance-Risiko 1 : ${de(pl.crv, 1)}`;
      text = `${how}. ${dir === 1 ? 'Steigende' : 'Fallende'} Kurse sind technisch bestätigt, ${exitTxt}. ${spot ? 'Kauf ohne Hebel: Menge, Stop und Ziel im Trade-Planer prüfen.' : 'Einstieg, Stop und Ziel im Trade-Planer prüfen.'}`;
    } else if (total < 35 && st.entry !== 'pullback') {
      code = 'pause'; text = `Score ${total}: zu viel spricht dagegen. Heute lieber nicht traden.`;
    } else {
      code = 'wait';
      const W = {
        trend: `Kein klarer Trend (Score ${total}). Abwarten, bis sich eine Richtung zeigt.`,
        side: spot ? `Abwärtstrend (Score ${total}). Im Spot nicht kaufen. Wer schon hält: Stop prüfen.` : 'Deine Strategie handelt nur Long. Short-Signale werden ignoriert.',
        htf: `Gegen den übergeordneten Trend (${an.htfTopLabel || 'größerer Zeitrahmen'} ${ARROW[(an.htfTop || 0) + 1]}). Abwarten.`,
        adx: `Trend zu schwach (ADX ${ind.adx == null ? '–' : de(ind.adx, 0)} unter ${st.adx}). Abwarten.`,
        pb: `Trend ${dw} intakt. Einstieg erst beim Rücksetzer zur EMA 20 (bei etwa ${px(ind.pbLevel)}).`,
        low: `Score ${total} ist für einen Einstieg zu schwach. Abwarten.`,
        score: `Richtung ${dw} erkennbar, aber Score ${total} liegt unter ${thr}. Auf Bestätigung warten.`,
        plan: 'Stop und Einstieg passen nicht zusammen. Abwarten.',
        crv: `Richtung ${dw} mit Score ${total}, aber das Chance-Risiko-Verhältnis ist nur 1 : ${de(pl.crv || 0, 1)} (dein Minimum: 1 : ${de(minCrv, 1)}). ${dir === 1 ? 'Der nächste Widerstand' : 'Die nächste Unterstützung'} liegt zu nah. Auf Ausbruch oder Rücksetzer warten.`
      };
      text = W[chk.why] || W.trend;
    }
    return { total, parts, plan: pl, action: { code, label: L[code], text } };
  }

  // ---------- Marktlage gesamt ----------
  const ARROW = ['↓', '→', '↑'];
  const FG_DE = { 'Extreme Fear': 'Extreme Angst', 'Fear': 'Angst', 'Neutral': 'Neutral', 'Greed': 'Gier', 'Extreme Greed': 'Extreme Gier' };
  function market(list, ctx) {
    const ok = list.filter(x => x.dec && x.dec.total != null);
    if (!ok.length) return { score: null, verdict: 'Keine Daten', tone: 'nodata', line: 'Die Kursdaten konnten nicht geladen werden.', bullets: [] };
    let w = 0, s = 0;
    ok.forEach(x => { const ww = x.sym === 'BTC' ? 2 : 1; w += ww; s += ww * x.dec.total; });
    const score = Math.round(s / w);
    const crypto = ok.filter(x => x.meta.crypto);
    const up = crypto.filter(x => x.an.bias >= 25).length, down = crypto.filter(x => x.an.bias <= -25).length;
    const m = ctx.macro, now = ctx.now;
    let tone, verdict, line;
    if (m.block) { tone = 'pause'; verdict = 'Heute pausieren'; line = `${m.blockEvent.name} ${fmtIn(m.blockEvent.t - now)}. In diesem Fenster springen die Kurse oft unberechenbar.`; }
    else if (score >= ctx.thr) { tone = up >= down ? 'long' : 'short'; verdict = 'Gute Bedingungen'; line = `Klare Trends und wenig Gegenwind. ${up >= down ? 'Long' : 'Short'}-Setups genauer anschauen.`; }
    else if (score >= 55) { tone = 'wait'; verdict = 'Durchwachsen'; line = 'Einzelne Setups sind möglich, aber vor dem Einstieg auf Bestätigung warten.'; }
    else if (score >= 40) { tone = 'wait'; verdict = 'Eher abwarten'; line = 'Kein klares Bild. Heute eher beobachten als handeln.'; }
    else { tone = 'pause'; verdict = 'Füße hochlegen'; line = 'Die Bedingungen sprechen heute gegen neue Trades.'; }

    const B = [];
    const btc = ok.find(x => x.sym === 'BTC');
    if (btc) {
      const b = btc.an.bias, word = b >= 25 ? 'im Aufwärtstrend' : b <= -25 ? 'im Abwärtstrend' : 'in einer Seitwärtsphase';
      const s2 = btc.an.ind.sma200 == null ? '' : btc.an.ind.price > btc.an.ind.sma200 ? ', Kurs über der SMA 200' : ', Kurs unter der SMA 200';
      B.push({ tone: b >= 25 ? 'long' : b <= -25 ? 'short' : 'wait', text: `Bitcoin ${word} (Trend-Bias ${b > 0 ? '+' : ''}${b}${s2}).` });
      const mt = btc.an.mtfAll || [];
      if (mt.length > 1) {
        const ds = mt.map(t => t.dir), same = ds.every(d => d === ds[0]) && ds[0] !== 0;
        B.push({ tone: same ? (ds[0] === 1 ? 'long' : 'short') : 'wait', text: `Bitcoin über die Zeitrahmen: ${mt.map(t => `${t.label} ${ARROW[t.dir + 1]}`).join(', ')}${same ? ' – alle in eine Richtung.' : ' – nicht einig, Signale vorsichtig nehmen.'}` });
      }
      const ar = btc.an.ind.atrRatio;
      B.push({ tone: ar > 1.6 ? 'wait' : 'hold', text: `Volatilität bei Bitcoin ${ar > 2 ? 'stark erhöht' : ar > 1.6 ? 'erhöht' : ar < 0.6 ? 'sehr niedrig, kaum Bewegung' : 'normal'} (${de(ar, 1)}× vom Durchschnitt).` });
    }
    if (crypto.length > 1) B.push({ tone: up > down ? 'long' : down > up ? 'short' : 'wait', text: `${up} von ${crypto.length} Krypto-Werten im Aufwärtstrend, ${down} im Abwärtstrend.` });
    if (ctx.fg) {
      const v = ctx.fg.value;
      B.push({ tone: v <= 25 || v >= 75 ? 'wait' : 'hold', text: `Fear & Greed bei ${v} (${FG_DE[ctx.fg.cls] || ctx.fg.cls}). ${v <= 25 ? 'Panik im Markt: Erholungen sind möglich, Abwärtstrends können aber weiterlaufen.' : v >= 75 ? 'Der Markt ist heiß gelaufen, Rücksetzer-Gefahr.' : 'Stimmung ohne Extrem.'}` });
    }
    if (m.block) B.push({ tone: 'pause', text: `${m.blockEvent.name} ${fmtIn(m.blockEvent.t - now)}: keine neuen Trades.` });
    else if (m.next) B.push({ tone: (m.next.t - now) < 24 * 3600e3 ? 'wait' : 'hold', text: `Nächster wichtiger US-Termin: ${m.next.name} ${fmtIn(m.next.t - now)}.` });
    if (ctx.newsAll && ctx.newsAll.warn) B.push({ tone: 'pause', text: `Risikomeldung: „${ctx.newsAll.warn.title}“ (${ctx.newsAll.warn.src}).` });
    if (ctx.newsAll && ctx.newsAll.n) {
      const n = ctx.newsAll, word = n.sent > 0.15 ? 'eher positiv' : n.sent < -0.15 ? 'eher negativ' : 'gemischt';
      B.push({ tone: n.sent > 0.15 ? 'long' : n.sent < -0.15 ? 'short' : 'wait', text: `Nachrichtenlage ${word}: ${n.pos} positive und ${n.neg} negative von ${n.n} Meldungen (48 Std.).` });
    }
    const gold = ok.find(x => x.meta.gold);
    if (gold) {
      const b = gold.an.bias;
      B.push({ tone: b >= 25 ? 'long' : b <= -25 ? 'short' : 'wait', text: `Gold ${b >= 25 ? 'im Aufwärtstrend' : b <= -25 ? 'im Abwärtstrend' : 'seitwärts'}${gold.chg != null ? ` (${sg(gold.chg, 1)} % in 24 Std.)` : ''}.` });
    }
    const setups = ok.filter(x => ['long', 'short'].includes(x.dec.action.code)).sort((a, b) => b.dec.total - a.dec.total);
    if (setups.length) B.push({ tone: 'long', text: 'Setups über deiner Schwelle: ' + setups.slice(0, 4).map(x => `${x.meta.name} (${x.dec.action.label}, ${x.dec.total})`).join(', ') + '.' });
    const d = new Date(now), md = (d.getMonth() + 1) * 100 + d.getDate();
    if (d.getDay() === 0 || d.getDay() === 6) B.push({ tone: 'wait', text: 'Wochenende: weniger Handelsvolumen, Bewegungen können künstlich wirken.' });
    else if ([1224, 1225, 1226, 1231, 101].includes(md)) B.push({ tone: 'wait', text: 'Feiertage: dünner Handel, einzelne große Orders bewegen den Kurs stärker.' });
    return { score, verdict, tone, line, bullets: B, up, down };
  }

  // ---------- Backtest ----------
  // Fasst Kerzen zu einem höheren Zeitrahmen zusammen; end = Index der letzten Basiskerze je Gruppe
  function resample(k, m, baseMs) {
    const bars = [], end = [], size = m * baseMs;
    for (let i = 0; i < k.length; i++) {
      const b = k[i], t = Math.floor(b.t / size) * size, last = bars[bars.length - 1];
      if (!last || last.t !== t) { bars.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); end.push(i); }
      else { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.v += b.v; end[end.length - 1] = i; }
    }
    return { bars, end };
  }
  // Spielt die Strategie auf alten Kerzen durch: Signal am Kerzenschluss, Einstieg zur nächsten Eröffnung,
  // Ausstieg an Stop, Ziel oder nach maxHold Kerzen. Ergebnisse in R (1 R = Risiko bis zum Stop).
  // Nachrichten und US-Termine sind für die Vergangenheit nicht hinterlegt und zählen neutral.
  // Vorbereitung: Bewertung jeder Kerze einmal berechnen (unabhängig von der Strategie)
  function btPrepare(k, o) {
    const meta = o.meta, S = series(k);
    const H = (o.htf || []).map(h => { const r = resample(k, h.m, o.baseMs); return { label: h.label, end: r.end, S: series(r.bars), p: -1, cache: {} }; });
    const quiet = { score: 100, block: false, why: 'Im Backtest nicht hinterlegt: neutral.' };
    const noNews = { sent: 0, pos: 0, neg: 0, n: 0, rel: 0, warn: null };
    const start = Math.max(250, o.start || 0), rows = new Array(k.length).fill(null);
    for (let i = start; i < k.length - 1; i++) {
      const htf = H.map(h => {
        while (h.p + 1 < h.end.length && h.end[h.p + 1] <= i) h.p++;
        if (h.p < 59) return null;
        if (!(h.p in h.cache)) { const a = evalAt(h.S, h.p, { closed: true }); h.cache[h.p] = a.error ? null : a.dir; }
        return h.cache[h.p] == null ? null : { label: h.label, dir: h.cache[h.p] };
      }).filter(Boolean);
      const an = evalAt(S, i, { htf, closed: true });
      if (an.error || an.dir === 0) continue;
      const day = Math.floor(k[i].t / 864e5), fg = o.fg ? o.fg[day] : null;
      const dec = decide(an, { meta, news: noNews, macro: quiet, fg: fg == null ? null : fg, pos: 'none', thr: 101, minCrv: 0, now: k[i].t });
      rows[i] = { an, total: dec.total, pause: an.ind.atrRatio > 2.5 };
    }
    return { k, rows, start, meta };
  }
  // Simulation einer Strategie auf vorbereiteten Kerzen
  function btSim(P, strat, o) {
    const k = P.k, st = cleanStrat(strat), fee = o.fee == null ? 0.001 : o.fee, trail = st.exit === 'trail';
    const maxHold = trail ? o.maxHold * 3 : o.maxHold, trades = []; let open = null;
    for (let i = P.start; i < k.length - 1; i++) {
      if (open) {
        const b = k[i], d = open.dir; let exit = null, why = null;
        if (d === 1) {
          if (b.o <= open.stop) { exit = b.o; why = 'stop'; } else if (b.l <= open.stop) { exit = open.stop; why = 'stop'; }
          else if (!trail && b.o >= open.target) { exit = b.o; why = 'ziel'; } else if (!trail && b.h >= open.target) { exit = open.target; why = 'ziel'; }
        } else {
          if (b.o >= open.stop) { exit = b.o; why = 'stop'; } else if (b.h >= open.stop) { exit = open.stop; why = 'stop'; }
          else if (!trail && b.o <= open.target) { exit = b.o; why = 'ziel'; } else if (!trail && b.l <= open.target) { exit = open.target; why = 'ziel'; }
        }
        if (exit != null && why === 'stop' && trail && d * (open.stop - open.entry) > 0) why = 'trail';
        if (exit == null && i - open.e + 1 >= maxHold) { exit = b.c; why = 'zeit'; }
        if (exit == null && trail) open.stop = d === 1 ? Math.max(open.stop, b.h - st.stop * open.atr) : Math.min(open.stop, b.l + st.stop * open.atr);
        if (exit != null) {
          const r = d * (exit - open.entry) / open.risk - fee * (open.entry + exit) / open.risk;
          trades.push({ t: k[open.e].t, tOut: b.t, dir: d, entry: open.entry, exit, r, why, score: open.score, hold: i - open.e + 1 });
          open = null;
        }
        continue;
      }
      const row = P.rows[i];
      if (!row || row.pause) continue;
      const d = row.an.dir, entry = k[i + 1].o;
      const p = plan(row.an, d, { entry, stopAtr: st.stop, trail });
      if (!entryCheck(row.an, row.total, st, o.thr, o.minCrv, p).ok) continue;
      open = { dir: d, entry, stop: p.stop, target: p.target, risk: p.risk, atr: row.an.ind.atr, score: row.total, e: i + 1 };
    }
    return trades;
  }
  // Spielt die Strategie auf alten Kerzen durch: Signal am Kerzenschluss, Einstieg zur nächsten Eröffnung,
  // Ausstieg an Stop, Ziel oder nach maxHold Kerzen. Ergebnisse in R (1 R = Risiko bis zum Stop).
  // Nachrichten und US-Termine sind für die Vergangenheit nicht hinterlegt und zählen neutral.
  function backtest(k, o) {
    const P = btPrepare(k, o), trades = btSim(P, o.strat, o), start = P.start;
    return { trades, stats: btStats(trades, o.thr), from: k[start] ? k[start].t : null, to: k[k.length - 1].t,
      hold: k[start] ? (k[k.length - 1].c / k[start].c - 1) * 100 : null, candles: k.length - start };
  }
  // Strategie-Labor: alle Varianten durchrechnen, getrennt nach Suchzeitraum (vor tSplit) und Prüfzeitraum (danach)
  function labVariants(spot) {
    const out = [];
    for (const entry of ['score', 'pullback']) for (const stop of [1.5, 2, 3]) for (const exit of ['target', 'trail'])
      for (const trend of [false, true]) for (const adx of [0, 20]) for (const side of spot ? ['long'] : ['both', 'long']) out.push({ entry, stop, exit, trend, adx, side });
    return out;
  }
  function quick(trades) {
    const rs = trades.map(t => t.r), n = rs.length, sumR = rs.reduce((a, b) => a + b, 0);
    const gw = rs.filter(r => r > 0).reduce((a, b) => a + b, 0), gl = -rs.filter(r => r <= 0).reduce((a, b) => a + b, 0);
    let cum = 0, peak = 0, dd = 0; for (const r of rs) { cum += r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); }
    return { n, sumR, avgR: n ? sumR / n : null, win: n ? rs.filter(r => r > 0).length / n * 100 : null, pf: gl > 0 ? gw / gl : (gw > 0 ? 99 : null), maxDD: dd };
  }
  function labRun(preps, o) {
    return labVariants(o.spot).map(strat => {
      const per = preps.map(pp => {
        const tr = btSim(pp.P, strat, o);
        return { sym: pp.sym, is: quick(tr.filter(t => t.t < o.tSplit)), oos: quick(tr.filter(t => t.t >= o.tSplit)), trades: tr };
      });
      const all = per.flatMap(x => x.trades).sort((a, b) => a.tOut - b.tOut);
      return { strat, text: stratText(strat), is: quick(all.filter(t => t.t < o.tSplit)), oos: quick(all.filter(t => t.t >= o.tSplit)), all: quick(all), per: per.map(x => ({ sym: x.sym, is: x.is, oos: x.oos })) };
    });
  }
  // Rangfolge nach dem Suchzeitraum; die Gegenprobe entscheidet, ob eine Variante trägt
  const holds = r => r.oos.n >= 10 && r.oos.avgR > 0 && r.oos.pf >= 1.1;
  function labRank(res, minTrades = 20) {
    return res.filter(r => r.is.n >= minTrades).sort((a, b) => (b.is.avgR * Math.sqrt(b.is.n)) - (a.is.avgR * Math.sqrt(a.is.n)));
  }

  function btStats(trades, thr = 70) {
    const n = trades.length, rs = trades.map(t => t.r);
    const wins = rs.filter(r => r > 0), losses = rs.filter(r => r <= 0);
    const sumR = rs.reduce((a, b) => a + b, 0), gw = wins.reduce((a, b) => a + b, 0), gl = -losses.reduce((a, b) => a + b, 0);
    let cum = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0;
    const curve = trades.map(t => { cum += t.r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); return { t: t.tOut, v: cum }; });
    const why = w => trades.filter(t => t.why === w).length;
    for (const r of rs) { if (r <= 0) { streak++; maxStreak = Math.max(maxStreak, streak); } else streak = 0; }
    const group = list => { const x = list.map(t => t.r), s = x.reduce((a, b) => a + b, 0); return { n: x.length, win: x.length ? x.filter(r => r > 0).length / x.length * 100 : null, sumR: s, avgR: x.length ? s / x.length : null }; };
    return {
      n, win: n ? wins.length / n * 100 : null, sumR, avgR: n ? sumR / n : null, pf: gl > 0 ? gw / gl : (gw > 0 ? Infinity : null),
      maxDD: dd, maxStreak, curve, avgHold: n ? trades.reduce((a, t) => a + t.hold, 0) / n : null,
      long: group(trades.filter(t => t.dir === 1)), short: group(trades.filter(t => t.dir === -1)),
      byWhy: { ziel: why('ziel'), stop: why('stop'), zeit: why('zeit'), trail: why('trail') },
      buckets: [[thr, 79], [80, 89], [90, 100]].filter(b => b[1] >= thr).map(([a, b]) => ({ from: Math.max(a, thr), to: b, ...group(trades.filter(t => t.score >= Math.max(a, thr) && t.score <= b)) }))
    };
  }

  // Prüft ein protokolliertes Signal anhand der Kerzen danach: Ziel oder Stop zuerst, sonst Zeitablauf
  function signalCheck(e, ks, now, maxMs) {
    const out = {};
    const after = ks.filter(b => b.t >= e.t);
    const risk = Math.abs(e.entry - (e.stop0 != null ? e.stop0 : e.stop));
    if (e.status === 'offen' && risk > 0) {
      let stop = e.stop0 != null ? e.stop0 : e.stop;
      const trail = e.trail && e.atr ? e.trail * e.atr : 0;
      for (const b of after) {
        if (b.t + 1 > now) break;
        let exit = null, why = null;
        if (e.dir === 1) { if (b.l <= stop) { exit = Math.min(b.o, stop); why = 'stop'; } else if (!trail && b.h >= e.target) { exit = Math.max(b.o, e.target); why = 'ziel'; } }
        else { if (b.h >= stop) { exit = Math.max(b.o, stop); why = 'stop'; } else if (!trail && b.l <= e.target) { exit = Math.min(b.o, e.target); why = 'ziel'; } }
        if (exit != null) { if (trail && e.dir * (stop - e.entry) > 0) why = 'trail'; Object.assign(out, { status: why, exit, tOut: b.t, r: e.dir * (exit - e.entry) / risk }); break; }
        if (trail) stop = e.dir === 1 ? Math.max(stop, b.h - trail) : Math.min(stop, b.l + trail);
      }
      if (trail && !out.status && stop !== e.stop) out.stop = stop;
      if (!out.status && now - e.t > maxMs && after.length) {
        const last = after[after.length - 1];
        Object.assign(out, { status: 'zeit', exit: last.c, tOut: last.t, r: e.dir * (last.c - e.entry) / risk });
      }
    }
    if (e.m24 == null && now - e.t >= 24 * 3600e3) {
      const at = e.t + 24 * 3600e3, b = after.filter(x => x.t <= at).pop();
      if (b) out.m24 = e.dir * (b.c / e.entry - 1) * 100;
    }
    return out;
  }

  // ---------- Datum in Wiener Zeit ----------
  let WF = null; const WIEN = t => (WF || (WF = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit' }))).format(new Date(t)), tagN = d => Math.round(Date.parse(d + 'T00:00Z') / 864e5), tagD = n => new Date(n * 864e5).toISOString().slice(0, 10), okD = d => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && isFinite(Date.parse(d + 'T00:00Z')) && tagD(tagN(d)) === d;
  // k Monate weiter, am Tag anker (Monatsende, wenn es den Tag nicht gibt)
  const plusM = (d, k, anker) => { const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + k, end = new Date(Date.UTC(y, m + 1, 0)); return `${end.toISOString().slice(0, 8)}${String(Math.min(end.getUTCDate(), anker || +d.slice(8))).padStart(2, '0')}`; };
  const MON_DE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], WT_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], monName = d => `${MON_DE[+d.slice(5, 7) - 1]}${d.slice(0, 4) ? ' ' + d.slice(0, 4) : ''}`;
  const sauberId = x => String(x || '').replace(/[^\w-]/g, '').slice(0, 24), euro = v => { const r = Math.round((+v || 0) * 100) / 100, g = Math.abs(r) >= 1000 || r === Math.round(r); return `${r < 0 ? '−' : ''}${de(Math.abs(r), g ? 0 : 2)} €`; };

  // ---------- Haushalt: Einnahmen, Ausgaben, Sparziel, immer in Euro ----------
  // hf = regelmäßig [{ id, n, a: Betrag, k: 1 Einnahme | -1 Kosten, e: alle … Monate }], hv = einzeln [{ id, d: Tag, a, k, c: Bereich, n }],
  // hm = frühere Monate [{ id: '2026-11', fi, fo: regelmäßig, vi, vo, c: einzelne Beträge, die schon zusammengefasst sind }], hh = { t0, lim: Haushaltsgeld, sav: Sparen, inv: Monat, dessen freies Geld schon aufgeteilt ist, g: { n, a: Ziel, h: schon da, d: bis } }
  const HKAT = { Essen: 'essen spar interspar eurospar billa hofer lidl penny mpreis supermarkt einkauf einkaufen lebensmittel restaurant gasthaus wirt pizza kebap kebab mcdonalds burger bäcker bäckerei kaffee cafe café jause mittagessen abendessen frühstück lieferando foodora', Wohnen: 'wohnen miete strom gas heizung internet handy möbel ikea obi hornbach baumarkt haushalt wohnung versicherung reparatur', Unterwegs: 'unterwegs tanken sprit benzin diesel öbb zug bus bahn öffis taxi uber parken parkgebühr vignette auto werkstatt maut flug pickerl', Freizeit: 'freizeit kino bar fortgehen ausgehen bier spiel spiele konzert sport fitness fitnessstudio urlaub hotel hobby buch bücher party', Gesundheit: 'gesundheit arzt apotheke medikamente zahnarzt brille friseur dm bipa drogerie', Kleidung: 'kleidung gewand schuhe hose jacke shirt tshirt zalando zara', Abos: 'abo abos netflix spotify disney youtube prime icloud chatgpt claude', Geschenke: 'geschenk geschenke blumen spende spenden', Sonstiges: 'sonstiges' };
  let HWORT = null; const katOf = t => { if (!HWORT) { HWORT = new Map(); for (const [k, w] of Object.entries(HKAT)) for (const x of w.split(' ')) HWORT.set(x, k); } for (const w of String(t || '').toLowerCase().split(/[^a-zäöüßé0-9]+/)) if (HWORT.has(w)) return HWORT.get(w); return null; };
  const hzahl = v => { const x = Math.round(+v * 100) / 100; return x > 0 && x < 1e7 ? x : 0; };
  function mitId(L, max, fn) { const o = [], ids = new Set(); for (const x of Array.isArray(L) ? L : []) { if (!x || typeof x !== 'object' || o.length >= max) continue; const id = sauberId(x.id); if (!id || ids.has(id)) continue; const y = fn(x, id); if (y) { ids.add(id); o.push(y); } } return o; }
  const cleanHf = L => mitId(L, 60, (x, id) => { const a = hzahl(x.a), n = String(x.n || '').trim().slice(0, 40); return a && n ? { id, n, a, k: +x.k === 1 ? 1 : -1, e: [1, 2, 3, 6, 12].includes(+x.e) ? +x.e : 1 } : null; });
  const cleanHv = L => mitId(L, 900, (x, id) => { const a = hzahl(x.a); return a && okD(x.d) ? { id, d: x.d, a, k: +x.k === 1 ? 1 : -1, c: +x.k === 1 ? 'Einnahme' : HKAT[x.c] ? x.c : 'Sonstiges', n: String(x.n || '').trim().slice(0, 60) } : null; }).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : a.id < b.id ? 1 : -1);
  const cleanHm = L => mitId(L, 60, (x, id) => { if (!/^20\d\d-\d\d$/.test(id)) return null; const p = v => Math.max(0, Math.min(1e8, Math.round((+v || 0) * 100) / 100)); return { id, fi: p(x.fi), fo: p(x.fo), vi: p(x.vi), vo: p(x.vo), c: Object.fromEntries(Object.entries(x.c && typeof x.c === 'object' ? x.c : {}).filter(([k, v]) => HKAT[k] && +v > 0).map(([k, v]) => [k, p(v)])) }; }).sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 36);
  function cleanHh(h) { const x = h && typeof h === 'object' ? h : {}, g = x.g && typeof x.g === 'object' ? x.g : {}; return { t0: Math.max(0, +x.t0 || 0), lim: hzahl(x.lim), sav: hzahl(x.sav), inv: /^20\d\d-\d\d$/.test(x.inv) ? x.inv : '', g: { n: String(g.n || '').trim().slice(0, 40), a: hzahl(g.a), h: hzahl(g.h), d: okD(g.d) ? g.d : '' } }; }
  // Der laufende Monat: Was ist heute noch drin, was bleibt übrig, wann ist das Sparziel erreicht?
  function hhView(s, now) {
    const hh = cleanHh(s.hh), F = s.hf || [], V = s.hv || [], H = s.hm || [], D = WIEN(now), M = D.slice(0, 7), dim = +plusM(M + '-01', 0, 31).slice(8), day = +D.slice(8), left = dim - day + 1, r2 = v => Math.round(v * 100) / 100, S = (L, k) => r2(L.filter(x => x.k === k).reduce((a, x) => a + x.a / (x.e || 1), 0));
    const E = V.filter(x => x.d.slice(0, 7) === M), fi = S(F, 1), fo = S(F, -1), vi = S(E, 1), vo = S(E, -1), heute = S(E.filter(x => x.d === D), -1), kat = L => { const o = {}; for (const x of L) if (x.k === -1) o[x.c] = r2((o[x.c] || 0) + x.a); return o; }, liste = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
    // Erst mitten im Monat begonnen und nichts nachgetragen: Für diesen Monat zählt nur der Anteil
    const T0 = hh.t0 ? WIEN(hh.t0) : '', ant = T0.slice(0, 7) === M && +T0.slice(8) > 1 && !E.some(x => x.d < T0) ? +T0.slice(8) : 1, limM = r2(hh.lim * (dim - ant + 1) / dim), rest = r2(limM - vo), tag = hh.lim > 0 ? Math.max(0, rest + heute) / left : null, noch = tag == null ? null : r2(tag - heute), soll = limM * (day - ant + 1) / (dim - ant + 1), c = !(hh.lim > 0) ? 'grey' : rest < 0 ? 'red' : noch < 0 || (day > ant + 1 && vo > soll * 1.15 + 5) ? 'yellow' : 'green', G = hh.g, fehlt = G.a > 0 ? Math.max(0, r2(G.a - G.h)) : 0, n = G.a > 0 && fehlt > 0 && hh.sav > 0 ? Math.ceil(fehlt / hh.sav) : null;
    const bis = G.d ? Math.max(1, (+G.d.slice(0, 4) - +D.slice(0, 4)) * 12 + +G.d.slice(5, 7) - +D.slice(5, 7)) : null, ids = [...new Set([...H.map(x => x.id), ...V.map(x => x.d.slice(0, 7))])].filter(x => x < M).sort().reverse().slice(0, 12);
    const monate = ids.map(id => { const x = H.find(y => y.id === id), L = V.filter(y => y.d.slice(0, 7) === id), k = { ...(x ? x.c : {}) }; for (const [a, b] of Object.entries(kat(L))) k[a] = r2((k[a] || 0) + b); const i = r2((x ? x.fi + x.vi : 0) + S(L, 1)), o = r2((x ? x.fo + x.vo : 0) + S(L, -1)); return { id, i, o, r: r2(i - o), k: liste(k), voll: !!x }; });
    return { D, M, dim, day, left, fi, fo, vi, vo, E, kat: liste(kat(E)), heute, rest, tag, noch, soll, c, lim: hh.lim, limM, ant: hh.lim > 0 && ant > 1 ? ant : 0, sav: hh.sav, inv: hh.inv, frei: r2(fi - fo - hh.lim - hh.sav), not: Math.round(3 * (fo + hh.lim)), da: !!(F.length || V.length || H.length || hh.lim), g: G.a > 0 ? { ...G, p: Math.min(1, G.h / G.a), fehlt, mon: n, fertig: n ? plusM(M + '-01', n) : null, bis, noetig: bis && fehlt > 0 ? Math.ceil(fehlt / bis) : null } : null, monate };
  }
  // Einmal im Monat: feste Beträge des letzten Monats festhalten und Einzelnes, das älter als drei Monate ist, zusammenzählen. null = nichts zu tun
  function hhRoll(s, now) {
    const M = WIEN(now).slice(0, 7), alt = plusM(M + '-01', -3).slice(0, 7), vor = plusM(M + '-01', -1).slice(0, 7), t0 = cleanHh(s.hh).t0, V = cleanHv(s.hv), H = new Map(cleanHm(s.hm).map(x => [x.id, { ...x, c: { ...x.c } }])), v = hhView(s, now), r2 = x => Math.round(x * 100) / 100, bleibt = []; let ch = false;
    const rec = id => { if (!H.has(id)) { H.set(id, { id, fi: v.fi, fo: v.fo, vi: 0, vo: 0, c: {} }); ch = true; } return H.get(id); };
    if ((v.fi || v.fo || V.some(x => x.d.slice(0, 7) === vor)) && t0 && WIEN(t0).slice(0, 7) <= vor) rec(vor);
    for (const x of V) { const m = x.d.slice(0, 7); if (m >= alt) { bleibt.push(x); continue; } const y = rec(m); ch = true; if (x.k === 1) y.vi = r2(y.vi + x.a); else { y.vo = r2(y.vo + x.a); y.c[x.c] = r2((y.c[x.c] || 0) + x.a); } }
    return ch ? { hv: bleibt, hm: cleanHm([...H.values()]) } : null;
  }
  // „12,50 Essen“, „Ausgabe 45 € Tanken gestern“, „Einnahme 500 Verkauf“. sicher = eindeutig genug, um es ohne Nachfrage einzutragen
  function liesGeld(text, now) {
    const roh = String(text || '').trim(), pre = /^(ausgaben?|ausgegeben|bezahlt|gezahlt|einnahmen?|eingenommen|verdient|bekommen)(?=[\s:]|$)[\s:]*/i.exec(roh), q = liesDatum(pre ? roh.slice(pre[0].length) : roh, now, true), ein = /(^|\s)(gehalt|lohn|bonus|trinkgeld|pension|familienbeihilfe|erstattung|rückerstattung)(\s|$)/i.test(q.rest);
    const Z = [...q.rest.matchAll(/(^|[\s€])((?:\d{1,3}(?:[.'\u00a0 ]\d{3})+|\d+)(?:[.,]\d{1,2})?)(\s*(?:€|euro?s?(?![a-zäöü])))?(?=$|[\s,;!?])/gi)]; if (!Z.length) return null; const m = Z.find(x => x[3] || /€$/.test(x[1])) || Z.find(x => /,\d\d?$/.test(x[2])) || Z[0], a = hzahl(numDe(m[2])); if (!a) return null;
    const n = (q.rest.slice(0, m.index) + ' ' + q.rest.slice(m.index + m[0].length)).replace(/€/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(für|bei|beim|im|um|von|vom|an|auf)\s+/i, '').replace(/^[,;:.\s]+|[,;:\s]+$/g, ''), k = (pre && /^(ein|verd|bek)/i.test(pre[1])) || (!pre && ein) ? 1 : -1, c = k === 1 ? 'Einnahme' : katOf(n);
    return { a, k, d: q.d && q.d <= WIEN(now) ? q.d : WIEN(now), c: c || 'Sonstiges', n: n ? n[0].toUpperCase() + n.slice(1) : '', sicher: !!(pre || ((c || ein) && Z.length === 1) || (m[3] && Z.length === 1)), pre: !!pre };
  }

  // ---------- Aufgaben ----------
  // todo = [{ id, n: Text, d: Tag oder '', r: '' einmal | 't' täglich | 'w' wöchentlich | 'm' monatlich | 'j' jährlich, a: Tag im Monat, t: angelegt, x: erledigt am }]
  const T_WH = { t: 'täglich', w: 'jede Woche', m: 'jeden Monat', j: 'jedes Jahr' };
  function cleanTodo(L) {
    const o = mitId(L, 400, (x, id) => { const n = String(x.n || '').trim().slice(0, 120), d = okD(x.d) ? x.d : '', r = T_WH[x.r] && d ? x.r : '', a = +x.a; return n ? { id, n, d, r, ...(r === 'm' || r === 'j' ? { a: a >= 1 && a <= 31 ? Math.round(a) : +d.slice(8) } : {}), t: Math.max(0, +x.t || 0), x: Math.max(0, +x.x || 0) } : null; });
    return [...o.filter(x => !x.x).slice(0, 150), ...o.filter(x => x.x).sort((a, b) => b.x - a.x).slice(0, 40)];
  }
  const todoWeiter = (d, r, a) => r === 't' ? tagD(tagN(d) + 1) : r === 'w' ? tagD(tagN(d) + 7) : plusM(d, r === 'j' ? 12 : 1, a);
  // Abhaken. Wiederholt sich die Aufgabe, kommt sie am nächsten Termin wieder. Ergebnis: neue Liste und nächster Tag
  function todoDone(L, id, now) {
    const T = (L || []).find(x => x.id === id && !x.x), D = WIEN(now); if (!T) return null; if (!T.r) return { L: cleanTodo(L.map(x => x === T ? { ...T, x: now } : x)), T, d: null };
    let d = T.d; do d = todoWeiter(d, T.r, T.a); while (d <= D); return { L: cleanTodo([...L.map(x => x === T ? { ...T, d } : x), { id: `${T.id.slice(0, 14)}-${tagN(D).toString(36)}`, n: T.n, d: T.d, r: '', t: T.t, x: now }]), T, d };
  }
  // Wann: „heute“, „morgen“, „Freitag“, „15.1.“, „seit 3 Tagen überfällig“
  function todoWann(d, now) { if (!d) return ''; const n = tagN(d) - tagN(WIEN(now)); return n < -1 ? `seit ${-n} Tagen überfällig` : n === -1 ? 'seit gestern überfällig' : n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 7 ? WT_DE[new Date(d + 'T00:00Z').getUTCDay()] : `${+d.slice(8)}.${+d.slice(5, 7)}.${n > 300 ? d.slice(0, 4) : ''}`; }
  function todoView(L, now) {
    const D = WIEN(now), n = tagN(D), O = (L || []).filter(x => !x.x).sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : (a.d || '9') > (b.d || '9') ? 1 : a.t - b.t), F = (L || []).filter(x => x.x).sort((a, b) => b.x - a.x), mo = n - (new Date(D + 'T00:00Z').getUTCDay() + 6) % 7, days = new Set(F.map(x => tagN(WIEN(x.x)))); let serie = 0; for (let i = days.has(n) ? n : n - 1; days.has(i); i--) serie++;
    return { spaet: O.filter(x => x.d && x.d < D), heute: O.filter(x => x.d === D), bald: O.filter(x => x.d > D && tagN(x.d) - n <= 7), spaeter: O.filter(x => x.d && tagN(x.d) - n > 7), ohne: O.filter(x => !x.d), fertig: F, woche: F.filter(x => tagN(WIEN(x.x)) >= mo).length, serie, n: O.length };
  }
  // Fällige Aufgaben für „Das machst du heute“, höchstens max
  function todoHeute(L, now, max = 4) { const v = todoView(L, now), A = [...v.spaet, ...v.heute]; return { L: A.slice(0, max).map(x => ({ id: x.id, t: x.n, s: `${x.d < WIEN(now) ? `${todoWann(x.d, now)[0].toUpperCase()}${todoWann(x.d, now).slice(1)}.` : ''}${x.r ? `${x.d < WIEN(now) ? ' ' : ''}Wiederholt sich ${T_WH[x.r]}.` : ''}` })), mehr: Math.max(0, A.length - max), n: A.length }; }
  // Datum und Wiederholung aus einem Satz lösen. zurueck = bei Wochentagen und Daten den letzten Tag nehmen (für Ausgaben)
  function liesDatum(text, now, zurueck) {
    let s = ` ${String(text || '').replace(/\s+/g, ' ').trim()} `, d = '', r = '', zeit = ''; const D = WIEN(now), n = tagN(D), wd = new Date(D + 'T00:00Z').getUTCDay(), WD = WT_DE.map(x => x.toLowerCase()), WDR = WD.join('|'), MR_ = MON_DE.map(x => x.toLowerCase()).join('|') + '|januar|feber';
    const nimm = (re, fn) => { const m = new RegExp(`(^|[\\s,(])(?:${re})(?=[\\s,;:!?)]|\\.?\\s|$)`, 'i').exec(s); if (!m || fn(m.slice(2)) === false) return false; s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; return true; };
    const wt = w => { const k = (WD.indexOf(w.toLowerCase()) - wd + 7) % 7; return zurueck ? tagD(n - (7 - k) % 7) : tagD(n + (k || 7)); }, datum = (t, m, j) => { let y = j ? +j < 100 ? 2000 + +j : +j : +D.slice(0, 4), x = `${y}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`; if (!okD(x) && !(+t === 29 && +m === 2)) return false; if (!j) { if (zurueck && x > D) y--; else if (!zurueck && x < D) y++; x = `${y}-${x.slice(5)}`; } if (!okD(x)) return false; d = x; };
    const heuteOder = w => { const k = (WD.indexOf(w.toLowerCase()) - wd + 7) % 7; return tagD(n + k); }, zahl = w => ({ einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 }[w.toLowerCase()] || +w);
    if (!zurueck) nimm('täglich|jeden tag', () => { r = 't'; d = D; }) || nimm(`(?:jeden|jede|immer) (?:am )?(${WDR})|(${WDR})s`, ([a, b]) => { r = 'w'; d = heuteOder(a || b); }) || nimm('wöchentlich|jede woche', () => { r = 'w'; }) || nimm('(?:jeden|immer am|am) (\\d{1,2})\\. (?:des|im|jeden) monats?|(?:jeden|immer am) (\\d{1,2})\\.', ([a, b]) => { const t = +(a || b); if (!(t >= 1 && t <= 31)) return false; r = 'm'; d = plusM(D, 0, t); if (d < D) d = plusM(D, 1, t); }) || nimm('monatlich|jede[ns] monat', () => { r = 'm'; }) || nimm('jährlich|jedes jahr', () => { r = 'j'; });
    const v = '(?:(?:bis|am|ab|vom|spätestens|für) )?(?:(?:zum|den) )?'; if (!d || r === 'm' || r === 'j') nimm(`${v}(\\d{1,2})\\.\\s?(\\d{1,2})\\.(\\d{4}|\\d{2})?`, ([a, b, c]) => datum(a, b, c)) || (!zurueck && nimm(`${v}(\\d{1,2})\\.(\\d{1,2})`, ([a, b]) => datum(a, b))) || nimm(`${v}(\\d{1,2})\\.\\s?(${MR_})(?: (\\d{4}))?`, ([a, b, c]) => datum(a, { januar: 1, feber: 2 }[b.toLowerCase()] || MON_DE.findIndex(x => x.toLowerCase() === b.toLowerCase()) + 1, c));
    if (!d) nimm(`${v}(übermorgen|vorgestern|gestern|morgen|heute)(?: (früh|in der früh|vormittag|mittag|nachmittag|abend))?`, ([a, b]) => { d = tagD(n + { übermorgen: 2, vorgestern: -2, gestern: -1, morgen: 1, heute: 0 }[a.toLowerCase()]); zeit = b || ''; }) || nimm('in (\\d{1,3}|einem|einer|zwei|drei|vier|fünf|sechs) (tag|tagen|woche|wochen|monat|monaten)', ([a, b]) => { const k = zahl(a); d = /^m/i.test(b) ? plusM(D, k) : tagD(n + k * (/^w/i.test(b) ? 7 : 1)); }) || nimm('(?:am |dieses |nächstes )?wochenende', () => { d = tagD(n + ((6 - wd + 7) % 7)); }) || nimm('(?:in der )?nächsten? woche', () => { d = tagD(n + ((1 - wd + 7) % 7 || 7)); }) || nimm('(?:im )?nächste[ns] monat', () => { d = plusM(D.slice(0, 8) + '01', 1); }) || nimm(`(?:(?:bis|am|ab|spätestens) )?(?:(?:nächsten|kommenden|diesen|letzten|zum) )?(${WDR})(?: (früh|vormittag|mittag|nachmittag|abend))?`, ([a, b]) => { d = wt(a); zeit = b || ''; });
    if (r && !d) d = D; s = s.replace(/\s+/g, ' ').trim().replace(/^[,;:.\s]+|[,;:\s]+$/g, ''); return { d, r, rest: zeit && s ? `${s} (${/früh/i.test(zeit) ? 'in der Früh' : zeit[0].toUpperCase() + zeit.slice(1).toLowerCase()})` : s };
  }
  // „Aufgabe Müll rausbringen jeden Montag“, „Erinnere mich morgen an die Steuer“
  function liesAufgabe(text, now) {
    const m = /^(?:neue\s+)?(?:aufgabe|todo|to-do|erinnere? mich(?: bitte)?(?: daran)?|merk(?:e)? dir)(?=[\s:,]|$)[\s:,]*/i.exec(String(text || '').trim()), q = liesDatum(m ? String(text).trim().slice(m[0].length) : text, now), n = q.rest.replace(/^(?:daran,?|dass ich|zu)\s+/i, '').replace(/^an\s+(?:(?:den|die|das|dem|der)\s+)?/i, ''); return n ? { n: (n[0].toUpperCase() + n.slice(1)).slice(0, 120), d: q.d, r: q.r, pre: !!m } : null;
  }

  // ---------- Umfeld: Zinsen, Inflation, Dollar, Öl ----------
  // Einordnung für Gold und Bitcoin. Nur Hintergrund: Keine der Regeln zum Kaufen und Verkaufen rechnet damit.
  // m = Veränderung in rund einem Monat (Zinsen in Prozentpunkten, Dollar und Öl in %), chg = zum vorigen Wert
  function umfeld(items, now) {
    const I = id => (items || []).find(x => x && x.id === id && x.v != null && isFinite(x.v)), R = [], tag = d => { const x = /^(\d{4})-(\d\d)(?:-(\d\d))?/.exec(d || ''); return x ? x[3] ? `${+x[3]}.${+x[2]}.` : ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][+x[2] - 1] : ''; };
    const wahl = (x, g) => x == null || !isFinite(x) ? 'grey' : x >= g ? 'red' : x <= -g ? 'green' : 'yellow', pf = { red: '↗', green: '↘', yellow: '→', grey: '' };
    const add = (id, n, k, w, c, s, x) => R.push({ id, n, k, w, c, p: pf[c], s, ...x }), z = I('DGS10'), f = I('DFF'), c = I('CPIAUCSL'), d = I('DTWEXBGS'), o = I('DCOILWTICO');
    if (z) { const q = wahl(z.m, 0.15); add('DGS10', 'US-Zinsen (10 Jahre)', 'Zinsen', `${de(z.v, 2)} %`, q, { red: `Seit einem Monat gestiegen (${sg(z.m, 2)}). Das bremst meist Gold und Bitcoin.`, green: `Seit einem Monat gefallen (${sg(z.m, 2)}). Das hilft meist Gold und Bitcoin.`, yellow: 'Seit einem Monat kaum verändert.', grey: 'Höhere Zinsen bremsen meist Gold und Bitcoin.' }[q], { d: z.d }); }
    if (f) { const q = f.was == null || f.hi == null ? 'yellow' : f.hi < f.was ? 'green' : f.hi > f.was ? 'red' : 'yellow', nx = events().find(e => e.type === 'fomc' && e.t > now); add('DFF', 'US-Leitzins', 'Leitzins', f.hi != null ? `${de(f.lo, 2)} bis ${de(f.hi, 2)} %` : `${de(f.v, 2)} %`, q, `${q === 'yellow' ? 'Seit Monaten unverändert.' : `Zuletzt ${q === 'green' ? 'gesenkt' : 'erhöht'}, gilt seit ${tag(f.since)}`}${nx ? ` Nächster Entscheid am ${new Date(nx.t).toLocaleDateString('de-AT', { timeZone: 'Europe/Vienna', day: 'numeric', month: 'numeric' })}` : ''}`, { d: f.d }); }
    if (c) { const q = wahl(c.chg, 0.1); add('CPIAUCSL', 'US-Inflation', 'Inflation', `${de(c.v, 1)} %`, q, `${{ red: `Höher als beim letzten Mal (${sg(c.chg, 1)}). Zinssenkungen werden damit unwahrscheinlicher.`, green: `Niedriger als beim letzten Mal (${sg(c.chg, 1)}). Das macht Zinssenkungen leichter.`, yellow: 'Etwa gleich wie beim letzten Mal.', grey: '' }[q]} Ziel der Notenbank: 2 %.`.trim(), { d: c.d, mon: tag(String(c.d || '').slice(0, 7)) }); }
    if (d) { const q = wahl(d.m, 1.5); add('DTWEXBGS', 'US-Dollar', 'Dollar', de(d.v, 1), q, { red: `In einem Monat stärker geworden (${sg(d.m, 1)} %). Das drückt meist auf Gold und Bitcoin.`, green: `In einem Monat schwächer geworden (${sg(d.m, 1)} %). Das hilft meist Gold und Bitcoin.`, yellow: 'Seit einem Monat kaum verändert.', grey: 'Ein starker Dollar drückt meist auf Gold und Bitcoin.' }[q], { d: d.d }); }
    if (o) { const q = wahl(o.m, 10); add('DCOILWTICO', 'Öl (WTI)', 'Öl', `${de(o.v, o.v < 100 ? 1 : 0)} $`, q, { red: `In einem Monat deutlich teurer (${sg(o.m, 0)} %). Das treibt die Inflation.`, green: `In einem Monat deutlich billiger (${sg(o.m, 0)} %). Das dämpft die Inflation.`, yellow: `In einem Monat ${sg(o.m, 0)} %, nichts Auffälliges.`, grey: 'Teures Öl treibt die Inflation.' }[q], { d: o.d }); }
    const g = R.filter(x => x.c === 'green').length, r = R.filter(x => x.c === 'red').length; return { R, c: r - g >= 2 ? 'red' : g - r >= 2 ? 'green' : 'yellow', t: r - g >= 2 ? 'eher Gegenwind' : g - r >= 2 ? 'eher Rückenwind' : 'gemischt' };
  }

  // ---------- Sicherung ----------
  // Was steht in einer Sicherung (vom Server oder aus einer Datei)? null heißt: Das ist keine
  function bkInfo(b) {
    const s = b && typeof b === 'object' && b.app === 'market-radar' && b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) ? b.settings : null; if (!s) return null;
    const n = x => Array.isArray(x) ? x.length : 0; return { t: +b.t || 0, pf: n(s.spot && s.spot.pf), tr: n(s.trades), jr: n(s.jr), al: n(s.al), ta: Array.isArray(s.todo) ? s.todo.filter(x => x && !x.x).length : 0, hv: n(s.hv) + n(s.hf) };
  }
  const bkText = i => joinDe([[i.pf, 'Wert im Portfolio', 'Werte im Portfolio'], [i.tr, 'offener Trade', 'offene Trades'], [i.jr, 'Tagebuch-Eintrag', 'Tagebuch-Einträge'], [i.al, 'Kurs-Alarm', 'Kurs-Alarme'], [i.ta, 'Aufgabe', 'Aufgaben'], [i.hv, 'Eintrag im Haushalt', 'Einträge im Haushalt']].filter(x => x[0] > 0).map(x => `${x[0]} ${x[0] === 1 ? x[1] : x[2]}`)) || 'noch nichts eingetragen';

  // ---------- Bekannte Werte ----------
  const KNOWN = {
    BTC: ['Bitcoin', ['bitcoin', 'btc']], ETH: ['Ethereum', ['ethereum', 'ether', 'eth']], SOL: ['Solana', ['solana']],
    XRP: ['XRP', ['xrp', 'ripple']], BNB: ['BNB', ['bnb']], DOGE: ['Dogecoin', ['dogecoin', 'doge']], ADA: ['Cardano', ['cardano']],
    LINK: ['Chainlink', ['chainlink']], AVAX: ['Avalanche', ['avalanche', 'avax']], DOT: ['Polkadot', ['polkadot']],
    LTC: ['Litecoin', ['litecoin']], TRX: ['Tron', ['tron', 'trx']], SUI: ['Sui', ['sui']], TON: ['Toncoin', ['toncoin']],
    PAXG: ['Gold', ['gold', 'paxg', 'goldpreis']], BCH: ['Bitcoin Cash', ['bitcoin cash', 'bch']], XLM: ['Stellar', ['stellar', 'xlm']], HBAR: ['Hedera', ['hedera', 'hbar']], HYPE: ['Hyperliquid', ['hyperliquid']],
    UNI: ['Uniswap', ['uniswap']], AAVE: ['Aave', ['aave']], NEAR: ['Near', ['near protocol']], ETC: ['Ethereum Classic', ['ethereum classic']]
  };
  function meta(sym) {
    const k = KNOWN[sym];
    return { sym, name: k ? k[0] : sym, keys: k ? k[1] : [sym.toLowerCase()], crypto: sym !== 'PAXG', gold: sym === 'PAXG' };
  }

  return { AKTIEN, aktieStat, linie, maerkte, TEILE, cleanAus, WIEN, tagN, tagD, okD, plusM, monName, euro, HKAT, katOf, cleanHf, cleanHv, cleanHm, cleanHh, hhView, hhRoll, liesGeld, T_WH, cleanTodo, todoDone, todoWann, todoView, todoHeute, liesDatum, liesAufgabe, umfeld, bkInfo, bkText, BARC, cleanAuto, cleanLed, rotQty, autoPf, KRAKEN, hash, numDe, lies, wort, tradeTry, cleanAl, alText, pfAdd, jrOf, act, backOf, undo, ZINS, zinsView, ema, sma, rsi, macd, atr, adx, levels, plan, size, ARROW, series, evalAt, resample, backtest, btStats, signalCheck, severe, feat, DEF_STRAT, cleanStrat, stratText, entryCheck, btPrepare, btSim, labVariants, labRun, labRank, holds, quick, LT, MEME, isMeme, ltMonths, ltFromDaily, ltMerge, ltState, ltAdvice, ltSim, ltCompare, LT_METHODS, spotPlan, LABEL_SPOT, DEF_SPOT, cleanSpot, cleanPf, normSym, ltAsset, spotLight, spotToday, pfAdvice, pfView, EXTRA, zoneCalc, zoneHist, zoneParts, cmMetrics, zoneLight, spotPot, monthKey, migrateSpot, wochenziel, TREND, TRADE, btcRegime, trendTrade, trendSize, trendPlan, dayN, BOT, BOT_WHY, botName, cleanBot, botNew, botData, botStep, botView, botWait, botReady, botEcht, jfOf, JR_WHY, jrCalc, cleanJr, jrStats, jrTips, canon, mergeSettings, PLAN, cleanPlan, planView, joinDe, todayList, todayHead, ampelHeute, agenda, US_CLOSED, dayPlan, CRASH, crashRef, crashLevels, crashStage, crashPlan, crashBuys, crashFollow, crashNow, ROT, ALT, ALT_WHY, altOf, altStat, altPlan, altMoves, rotWeek, rotStat, cleanRot, rotPlan, rotWhy, rotSplit, ROTN, rotValue, rotMoves, rotDone, outlook, hitChance, chanceTxt, UP_NEXT, TSYM, tName, cleanTrades, tradeCheck, tradeSort, closeAt, pxT, tick, px, kurz, newsTop, stoch, cci, willr, aoOsc, ichimoku, supertrend, toWeeks, ratePrep, rateAt, rateSim, rateState, rankPct, verdictOf, analyze, sentiment, newsFor, events, macro, fmtIn, fgScore, decide, market, meta, usDst, et, LABEL, EV_INFO, FG_DE, de, sg };
})();
if (typeof globalThis !== 'undefined') globalThis.MR = MR;
