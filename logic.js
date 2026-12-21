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
    const i = an.ind, d = dir === -1 ? -1 : 1;
    const entry = o.entry != null ? o.entry : i.price;
    const stop = o.stop != null ? o.stop : entry - d * 1.5 * i.atr;
    const risk = Math.abs(entry - stop);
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
    const { k, c, v, e20, e50, s200, r, m, a, x } = S, n = i + 1, price = c[i];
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

    return { bias, dir, tech, adj, sig, ind, mtfAll, series: { e20, e50, s200, rsi: r } };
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
  const EV_INFO = {
    cpi: 'Verbraucherpreise. Höher als erwartet heißt meist länger hohe Zinsen und ist kurzfristig oft schlecht für Krypto und Gold.',
    nfp: 'Neue Jobs außerhalb der Landwirtschaft. In den Minuten nach der Veröffentlichung springen die Kurse oft stark.',
    fomc: 'Zinsentscheidung der US-Notenbank, eine halbe Stunde später Pressekonferenz. Der wichtigste Termin für alle Risiko-Anlagen.',
    fomcs: 'Sitzung zur langfristigen Geldpolitik-Strategie, laut Fed ohne Zinsentscheid. Kann trotzdem für Bewegung sorgen.'
  };
  function events() {
    return [
      ...CPI.map(d => ({ id: 'cpi' + d, type: 'cpi', name: 'US-Inflation (CPI)', t: et(d, 8, 30), impact: 'hoch' })),
      ...NFP.map(d => ({ id: 'nfp' + d, type: 'nfp', name: 'US-Arbeitsmarkt (NFP)', t: et(d, 8, 30), impact: 'hoch' })),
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

  // ---------- Gesamt-Entscheidung je Wert ----------
  const LABEL = { long: 'Long prüfen', short: 'Short prüfen', hold: 'Halten', exit: 'Ausstieg prüfen', wait: 'Abwarten', pause: 'Heute nicht traden', nodata: 'Keine Daten' };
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
    const thr = ctx.thr, pos = ctx.pos || 'none', minCrv = ctx.minCrv || 1.5;
    const pl = plan(an, dir || 1);
    let code, text;
    const mNote = (m.block ? ` Achtung: ${m.blockEvent.name} ${fmtIn(m.blockEvent.t - ctx.now)}, Stop prüfen.` : '') + (ns.warn ? ` Risikomeldung: „${ns.warn.title}“.` : '');
    if (pos === 'long') {
      if (bias <= -25 || (ind.price < ind.ema50 && bias < 0)) { code = 'exit'; text = 'Der Trend dreht gegen deine Long-Position (Bias negativ, Kurs schwach). Stop prüfen oder Gewinne sichern.' + mNote; }
      else { code = 'hold'; text = 'Der Trend stützt deine Long-Position weiterhin.' + mNote; }
    } else if (pos === 'short') {
      if (bias >= 25 || (ind.price > ind.ema50 && bias > 0)) { code = 'exit'; text = 'Der Trend dreht gegen deine Short-Position (Bias positiv, Kurs stark). Stop prüfen oder Gewinne sichern.' + mNote; }
      else { code = 'hold'; text = 'Der Trend stützt deine Short-Position weiterhin.' + mNote; }
    } else if (ns.warn) {
      code = 'pause'; text = `Aktuelle Risikomeldung: „${ns.warn.title}“ (${ns.warn.src}). Erst prüfen, keine neuen Einstiege.`;
    } else if (m.block) {
      code = 'pause'; text = `${m.blockEvent.name} ${fmtIn(m.blockEvent.t - ctx.now)}. Kurz davor und danach nicht neu einsteigen.`;
    } else if (ind.atrRatio > 2.5) {
      code = 'pause'; text = `Extreme Schwankungen (${de(ind.atrRatio, 1)}× über normal). Stops werden hier leicht abgefischt.`;
    } else if (dir !== 0 && total >= thr && pl.crv != null && pl.crv < minCrv) {
      code = 'wait';
      text = `Richtung ${dw} mit Score ${total}, aber das Chance-Risiko-Verhältnis ist nur 1 : ${de(pl.crv, 1)} (dein Minimum: 1 : ${de(minCrv, 1)}). ${dir === 1 ? 'Der nächste Widerstand' : 'Die nächste Unterstützung'} liegt zu nah. Auf Ausbruch oder Rücksetzer warten.`;
    } else if (dir !== 0 && total >= thr) {
      code = dir === 1 ? 'long' : 'short';
      text = `Score ${total} liegt über deiner Schwelle von ${thr}. ${dir === 1 ? 'Steigende' : 'Fallende'} Kurse sind technisch bestätigt${pl.crv != null ? `, Chance-Risiko 1 : ${de(pl.crv, 1)}` : ''}. Einstieg, Stop und Ziel im Trade-Planer prüfen.`;
    } else if (total < 35) {
      code = 'pause'; text = `Score ${total}: zu viel spricht dagegen. Heute lieber nicht traden.`;
    } else {
      code = 'wait';
      text = dir ? `Richtung ${dw} erkennbar, aber Score ${total} liegt unter ${thr}. Auf Bestätigung warten.` : `Kein klarer Trend (Score ${total}). Abwarten, bis sich eine Richtung zeigt.`;
    }
    return { total, parts, plan: pl, action: { code, label: LABEL[code], text } };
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
  function backtest(k, o) {
    const meta = o.meta, S = series(k), fee = o.fee == null ? 0.001 : o.fee;
    const H = (o.htf || []).map(h => { const r = resample(k, h.m, o.baseMs); return { label: h.label, end: r.end, S: series(r.bars), p: -1, cache: {} }; });
    const quiet = { score: 100, block: false, why: 'Im Backtest nicht hinterlegt: neutral.' };
    const noNews = { sent: 0, pos: 0, neg: 0, n: 0, rel: 0, warn: null };
    const trades = []; let open = null;
    const start = Math.max(250, o.start || 0);
    for (let i = start; i < k.length - 1; i++) {
      if (open) {
        const b = k[i], d = open.dir; let exit = null, why = null;
        if (d === 1) {
          if (b.o <= open.stop) { exit = b.o; why = 'stop'; } else if (b.l <= open.stop) { exit = open.stop; why = 'stop'; }
          else if (b.o >= open.target) { exit = b.o; why = 'ziel'; } else if (b.h >= open.target) { exit = open.target; why = 'ziel'; }
        } else {
          if (b.o >= open.stop) { exit = b.o; why = 'stop'; } else if (b.h >= open.stop) { exit = open.stop; why = 'stop'; }
          else if (b.o <= open.target) { exit = b.o; why = 'ziel'; } else if (b.l <= open.target) { exit = open.target; why = 'ziel'; }
        }
        if (exit == null && i - open.e + 1 >= o.maxHold) { exit = b.c; why = 'zeit'; }
        if (exit != null) {
          const r = d * (exit - open.entry) / open.risk - fee * (open.entry + exit) / open.risk;
          trades.push({ t: k[open.e].t, tOut: b.t, dir: d, entry: open.entry, exit, r, why, score: open.score, hold: i - open.e + 1 });
          open = null;
        }
        continue;
      }
      const htf = H.map(h => {
        while (h.p + 1 < h.end.length && h.end[h.p + 1] <= i) h.p++;
        if (h.p < 59) return null;
        if (!(h.p in h.cache)) { const a = evalAt(h.S, h.p); h.cache[h.p] = a.error ? null : a.dir; }
        return h.cache[h.p] == null ? null : { label: h.label, dir: h.cache[h.p] };
      }).filter(Boolean);
      const an = evalAt(S, i, { htf });
      if (an.error || an.dir === 0) continue;
      const day = Math.floor(k[i].t / 864e5), fg = o.fg ? o.fg[day] : null;
      const dec = decide(an, { meta, news: noNews, macro: quiet, fg: fg == null ? null : fg, pos: 'none', thr: o.thr, minCrv: o.minCrv, now: k[i].t });
      if (dec.action.code !== 'long' && dec.action.code !== 'short') continue;
      const d = dec.action.code === 'long' ? 1 : -1, entry = k[i + 1].o;
      const p = plan(an, d, { entry });
      if (!p.valid || p.crv == null || p.crv < o.minCrv) continue;
      open = { dir: d, entry, stop: p.stop, target: p.target, risk: p.risk, score: dec.total, e: i + 1 };
    }
    return { trades, stats: btStats(trades, o.thr), from: k[start] ? k[start].t : null, to: k[k.length - 1].t,
      hold: k[start] ? (k[k.length - 1].c / k[start].c - 1) * 100 : null, candles: k.length - start };
  }
  function btStats(trades, thr = 70) {
    const n = trades.length, rs = trades.map(t => t.r);
    const wins = rs.filter(r => r > 0), losses = rs.filter(r => r <= 0);
    const sumR = rs.reduce((a, b) => a + b, 0), gw = wins.reduce((a, b) => a + b, 0), gl = -losses.reduce((a, b) => a + b, 0);
    let cum = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0;
    const curve = trades.map(t => { cum += t.r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); return { t: t.tOut, v: cum }; });
    for (const r of rs) { if (r <= 0) { streak++; maxStreak = Math.max(maxStreak, streak); } else streak = 0; }
    const group = list => { const x = list.map(t => t.r), s = x.reduce((a, b) => a + b, 0); return { n: x.length, win: x.length ? x.filter(r => r > 0).length / x.length * 100 : null, sumR: s, avgR: x.length ? s / x.length : null }; };
    return {
      n, win: n ? wins.length / n * 100 : null, sumR, avgR: n ? sumR / n : null, pf: gl > 0 ? gw / gl : (gw > 0 ? Infinity : null),
      maxDD: dd, maxStreak, curve, avgHold: n ? trades.reduce((a, t) => a + t.hold, 0) / n : null,
      long: group(trades.filter(t => t.dir === 1)), short: group(trades.filter(t => t.dir === -1)),
      byWhy: { ziel: trades.filter(t => t.why === 'ziel').length, stop: trades.filter(t => t.why === 'stop').length, zeit: trades.filter(t => t.why === 'zeit').length },
      buckets: [[thr, 79], [80, 89], [90, 100]].filter(b => b[1] >= thr).map(([a, b]) => ({ from: Math.max(a, thr), to: b, ...group(trades.filter(t => t.score >= Math.max(a, thr) && t.score <= b)) }))
    };
  }

  // Prüft ein protokolliertes Signal anhand der Kerzen danach: Ziel oder Stop zuerst, sonst Zeitablauf
  function signalCheck(e, ks, now, maxMs) {
    const out = {};
    const after = ks.filter(b => b.t >= e.t);
    const risk = Math.abs(e.entry - e.stop);
    if (e.status === 'offen' && risk > 0) {
      for (const b of after) {
        if (b.t + 1 > now) break;
        let exit = null, why = null;
        if (e.dir === 1) { if (b.l <= e.stop) { exit = Math.min(b.o, e.stop); why = 'stop'; } else if (b.h >= e.target) { exit = Math.max(b.o, e.target); why = 'ziel'; } }
        else { if (b.h >= e.stop) { exit = Math.max(b.o, e.stop); why = 'stop'; } else if (b.l <= e.target) { exit = Math.min(b.o, e.target); why = 'ziel'; } }
        if (exit != null) { Object.assign(out, { status: why, exit, tOut: b.t, r: e.dir * (exit - e.entry) / risk }); break; }
      }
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

  // ---------- Bekannte Werte ----------
  const KNOWN = {
    BTC: ['Bitcoin', ['bitcoin', 'btc']], ETH: ['Ethereum', ['ethereum', 'ether', 'eth']], SOL: ['Solana', ['solana']],
    XRP: ['XRP', ['xrp', 'ripple']], BNB: ['BNB', ['bnb']], DOGE: ['Dogecoin', ['dogecoin', 'doge']], ADA: ['Cardano', ['cardano']],
    LINK: ['Chainlink', ['chainlink']], AVAX: ['Avalanche', ['avalanche', 'avax']], DOT: ['Polkadot', ['polkadot']],
    LTC: ['Litecoin', ['litecoin']], TRX: ['Tron', ['tron', 'trx']], SUI: ['Sui', ['sui']], TON: ['Toncoin', ['toncoin']],
    PAXG: ['Gold', ['gold', 'paxg', 'goldpreis']]
  };
  function meta(sym) {
    const k = KNOWN[sym];
    return { sym, name: k ? k[0] : sym, keys: k ? k[1] : [sym.toLowerCase()], crypto: sym !== 'PAXG', gold: sym === 'PAXG' };
  }

  return { ema, sma, rsi, macd, atr, adx, levels, plan, size, ARROW, series, evalAt, resample, backtest, btStats, signalCheck, severe, feat, analyze, sentiment, newsFor, events, macro, fmtIn, fgScore, decide, market, meta, usDst, et, LABEL, EV_INFO, FG_DE, de, sg };
})();
if (typeof globalThis !== 'undefined') globalThis.MR = MR;
