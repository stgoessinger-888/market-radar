// Forschung: Bitcoin-Kaufzone (seltene, günstige Nachkäufe) gegen Sparplan
const fs = require('fs');
const rows = fs.readFileSync('./data/btc.csv', 'utf8').trim().split('\n'), hd = rows[0].split(',');
const col = n => hd.indexOf(n), iT = col('time'), iP = col('PriceUSD'), iM = col('CapMVRVCur'), iI = col('IssTotUSD');
const D = rows.slice(1).map(r => r.split(',')).filter(r => r[iP]).map(r => ({ t: Date.parse(r[iT] + 'T00:00:00Z'), p: +r[iP], mvrv: r[iM] ? +r[iM] : null, iss: r[iI] ? +r[iI] : null }));
const n = D.length, p = D.map(d => d.p);
const sma = (a, w) => { const o = new Array(a.length).fill(null); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v != null) { s += v; c++; } if (i >= w) { const u = a[i - w]; if (u != null) { s -= u; c--; } } if (i >= w - 1 && c === w) o[i] = s / w; } return o; };
const s200 = sma(p, 200), s1400 = sma(p, 1400), issA = sma(D.map(d => d.iss), 365);
const lp = p.map(Math.log), g200 = sma(lp, 200).map(x => x == null ? null : Math.exp(x));
const GEN = Date.UTC(2009, 0, 3);
const ahr = D.map((d, i) => { if (g200[i] == null) return null; const age = (d.t - GEN) / 864e5, est = Math.pow(10, 5.84 * Math.log10(age) - 17.01); return (d.p / g200[i]) * (d.p / est); });
const puell = D.map((d, i) => d.iss != null && issA[i] ? d.iss / issA[i] : null);
// Wochen-RSI (Schlusskurs je 7 Tage, Wilder 14)
const wrsi = new Array(n).fill(null); { const wk = []; for (let i = 6; i < n; i += 7) wk.push([i, p[i]]); let g = 0, l = 0; for (let j = 1; j < wk.length; j++) { const d = wk[j][1] - wk[j - 1][1]; if (j <= 14) { if (d > 0) g += d; else l -= d; if (j === 14) { g /= 14; l /= 14; } } else { g = (g * 13 + Math.max(d, 0)) / 14; l = (l * 13 + Math.max(-d, 0)) / 14; } if (j >= 14) { const v = l === 0 ? 100 : 100 - 100 / (1 + g / l); for (let k = wk[j][0]; k < (wk[j + 1] ? wk[j + 1][0] : n); k++) wrsi[k] = v; } } }
let ath = 0; const dd = p.map(v => { ath = Math.max(ath, v); return v / ath - 1; });
const SIG = {
  ahr: i => ahr[i] != null && ahr[i] < 0.45, mvrv: i => D[i].mvrv != null && D[i].mvrv < 1, puell: i => puell[i] != null && puell[i] < 0.5,
  mayer: i => s200[i] && p[i] / s200[i] < 0.8, w200: i => s1400[i] && p[i] < s1400[i] * 1.1, wrsi: i => wrsi[i] != null && wrsi[i] < 35
};
const HOT = { ahr: i => ahr[i] != null && ahr[i] > 4, mvrv: i => D[i].mvrv != null && D[i].mvrv > 3.5, puell: i => puell[i] != null && puell[i] > 4, mayer: i => s200[i] && p[i] / s200[i] > 2.4, wrsi: i => wrsi[i] != null && wrsi[i] > 85 };
const score = (S, i) => Object.values(S).reduce((a, f) => a + (f(i) ? 1 : 0), 0);
const start = D.findIndex(d => d.t >= Date.UTC(2013, 0, 1));
// Wie oft ist die Zone aktiv?
for (const K of [1, 2, 3, 4]) { let c = 0, tot = 0; for (let i = start; i < n; i++) { tot++; if (score(SIG, i) >= K) c++; } console.log(`Kaufzone >= ${K} von 6: ${(c / tot * 100).toFixed(1)} % der Tage`); }
// Durchschnittliche Rendite 1 Jahr nach einem Tag mit Score K
for (const K of [0, 1, 2, 3, 4]) { const r = []; for (let i = start; i < n - 365; i++) if (score(SIG, i) === K || (K === 4 && score(SIG, i) >= 4)) r.push(p[i + 365] / p[i] - 1); r.sort((a, b) => a - b); if (r.length) console.log(`Score ${K}${K === 4 ? '+' : ''}: ${r.length} Tage, Rendite nach 1 Jahr Median ${(r[r.length >> 1] * 100).toFixed(0)} %, schlechtester ${(r[0] * 100).toFixed(0)} %, Anteil positiv ${(r.filter(x => x > 0).length / r.length * 100).toFixed(0)} %`); }
module.exports = { D, p, n, start, SIG, HOT, score, ahr, puell, s200, wrsi, dd };
