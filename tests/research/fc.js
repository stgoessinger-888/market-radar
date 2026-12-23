// Vorhersage der Spanne für die nächsten 24 Stunden (Bitcoin, Bitstamp-Minutendaten zu Stunden verdichtet)
const fs = require('fs'); globalThis.window = {}; require('../../logic.js'); const MR = globalThis.MR;
const rows = fs.readFileSync('./data/btc_1h.csv', 'utf8').trim().split('\n').map(l => l.split(',').map(Number)).filter(r => r[0] >= Date.UTC(2014, 0, 1) / 1000);
const HR = new Map(rows.map(r => [r[0], r]));
const day = 86400, D0 = Date.UTC(2014, 0, 1) / 1000, END = rows[rows.length - 1][0];
// Tageskerzen, die um Stunde E (UTC) enden: agg(start, stunden)
const agg = (from, h) => { let o = null, H = -1, L = 1e18, c = null; for (let i = 0; i < h; i++) { const r = HR.get(from + i * 3600); if (!r) continue; if (o == null) o = r[1]; if (r[2] > H) H = r[2]; if (r[3] < L) L = r[3]; c = r[4]; } return o == null ? null : { t: from * 1000, o, h: H, l: L, c }; };
const daily = []; for (let t = D0; t + day <= END + 3600; t += day) { const b = agg(t, 24); if (b) daily.push(b); }
const E = +(process.argv[2] || 20); // Stunde UTC der Abendnachricht
const N = daily.length, c = daily.map(x => x.c), h = daily.map(x => x.h), l = daily.map(x => x.l);
const TR = daily.map((x, i) => i ? Math.max(x.h - x.l, Math.abs(x.h - c[i - 1]), Math.abs(x.l - c[i - 1])) / c[i - 1] : (x.h - x.l) / x.o);
const mean = (a, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; };
const EST = {
  'ATR 14': i => mean(TR, i, 14), 'ATR 5': i => mean(TR, i, 5), 'ATR 20': i => mean(TR, i, 20),
  'HAR 0,2/0,4/0,4 (1/5/22)': i => 0.2 * TR[i] + 0.4 * mean(TR, i, 5) + 0.4 * mean(TR, i, 22),
  'HAR 0,1/0,4/0,5': i => 0.1 * TR[i] + 0.4 * mean(TR, i, 5) + 0.5 * mean(TR, i, 22),
  'HAR + 90 Tage': i => 0.15 * TR[i] + 0.35 * mean(TR, i, 5) + 0.3 * mean(TR, i, 22) + 0.2 * mean(TR, i, 90)
};
const q = (a, p) => { const x = Float64Array.from(a).sort(), k = p * (x.length - 1), f = Math.floor(k); return x[f] + (x[Math.min(x.length - 1, f + 1)] - x[f]) * (k - f); };
const pin = (y, qv, p) => y >= qv ? p * (y - qv) : (1 - p) * (qv - y);
const yr = t => new Date(t).getUTCFullYear();
if (require.main === module) {
  // 1) Vergleich der Schätzer auf UTC-Tagen: Pinball-Verlust für das 10-%-Tief und das 90-%-Hoch, Trefferquote der Spanne
  console.log('Schätzer (Kalibrierung auf den letzten 700 Tagen, Test 2017 bis Dez. 2026)');
  for (const [nm, f] of Object.entries(EST)) {
    const s = daily.map((_, i) => i >= 90 ? f(i) : null), lo = daily.map((_, i) => i + 1 < N && s[i] ? (l[i + 1] / c[i] - 1) / s[i] : null), hi = daily.map((_, i) => i + 1 < N && s[i] ? (h[i + 1] / c[i] - 1) / s[i] : null);
    let pl = 0, ph = 0, n = 0, inn = 0, wid = 0;
    for (let i = 1100; i < N - 1; i++) { const a = lo.slice(i - 700, i).filter(x => x != null), b = hi.slice(i - 700, i).filter(x => x != null); const ql = q(a, 0.1) * s[i], qh = q(b, 0.9) * s[i], L = l[i + 1] / c[i] - 1, Hh = h[i + 1] / c[i] - 1; pl += pin(L, ql, 0.1); ph += pin(Hh, qh, 0.9); n++; if (L >= ql && Hh <= qh) inn++; wid += qh - ql; }
    console.log(nm.padEnd(28), `Verlust ${(pl / n * 1e4).toFixed(2)} / ${(ph / n * 1e4).toFixed(2)}  Summe ${((pl + ph) / n * 1e4).toFixed(2)} · im Bereich ${(inn / n * 100).toFixed(1)} % · mittlere Breite ${(wid / n * 100).toFixed(2)} %`);
  }
}
module.exports = { daily, TR, mean, q, HR, agg, N, c, h, l, D0, day, END, EST, yr, MR };
