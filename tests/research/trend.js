const load = require('./load.js');
const ALL = ['btc', 'eth', 'xrp', 'bnb', 'ada', 'link', 'trx', 'ltc', 'bch', 'dot', 'xlm', 'uni', 'aave', 'icp', 'etc', 'algo', 'paxg'];
const day = 864e5, DATA = {};
for (const s of ALL) { const d = load(s); DATA[s] = d; }
const T0 = Date.UTC(2016, 0, 1), T1 = DATA.btc[DATA.btc.length - 1].t, N = Math.round((T1 - T0) / day) + 1;
// auf gemeinsame Tage legen
const P = {}; for (const s of ALL) { const a = new Array(N).fill(null); let last = null; for (const x of DATA[s]) { const i = Math.round((x.t - T0) / day); if (i >= 0 && i < N) a[i] = x.c; } P[s] = a; }
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { if (a[i] == null) { s = 0; c = 0; continue; } s += a[i]; c++; if (c > n) { s -= a[i - n]; c = n; } if (c === n) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Array(a.length).fill(null), k = 2 / (n + 1); let e = null, c = 0; for (let i = 0; i < a.length; i++) { if (a[i] == null) { e = null; c = 0; continue; } e = e == null ? a[i] : a[i] * k + e * (1 - k); c++; if (c >= n) o[i] = e; } return o; };
const hi = (a, n) => a.map((x, i) => { if (i < n) return null; let m = -1; for (let j = i - n; j < i; j++) { if (a[j] == null) return null; m = Math.max(m, a[j]); } return m; });
const lo = (a, n) => a.map((x, i) => { if (i < n) return null; let m = 1e18; for (let j = i - n; j < i; j++) { if (a[j] == null) return null; m = Math.min(m, a[j]); } return m; });
const vol = (a, n = 20) => { const r = a.map((x, i) => i && x != null && a[i - 1] != null ? Math.abs(x - a[i - 1]) : null), o = new Array(a.length).fill(null); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { if (r[i] == null) { s = 0; c = 0; continue; } s += r[i]; c++; if (c > n) { s -= r[i - n]; c = n; } if (c === n) o[i] = s / n * 1.6; } return o; }; // ATR aus Schlusskursen genähert
const I = {}; for (const s of ALL) I[s] = { p: P[s], s200: sma(P[s], 200), s100: sma(P[s], 100), s50: sma(P[s], 50), e20: ema(P[s], 20), e50: ema(P[s], 50), v: vol(P[s]) };
module.exports = { ALL, P, I, N, T0, T1, day, sma, ema, hi, lo, vol };
if (require.main === module) for (const s of ALL) { const f = P[s].findIndex(x => x != null); console.log(s, new Date(T0 + f * day).toISOString().slice(0, 10), P[s].filter(x => x != null).length); }
