// Trading-Bot mit denselben Funktionen wie in App und Server (trendTrade, rotStat, botStep).
// Daten: bot.json aus export_js.py. Je Woche die 10 größten Coins von damals, auch später abgestürzte. Aufruf: node bt.js /pfad/bot.json
const fs = require('fs'), path = require('path'); require(path.join(__dirname, '../../../logic.js')); const MR = globalThis.MR, DAY = 864e5;
const J = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, 'bot.json'))), T0 = J.d0 * DAY, N = J.n;
const K = {}, OK = {}, END = {}; for (const [s, x] of Object.entries(J.coins)) { K[s] = new Array(N).fill(null); x.k.forEach((r, i) => { K[s][x.a + i] = { t: T0 + (x.a + i) * DAY, o: r[0], h: r[1], l: r[2], c: r[3] }; }); OK[s] = i => x.ok[i - x.a] === '1'; END[s] = x.a + x.k.length - 1; }
const REG = MR.btcRegime(J.btcAll.map((c, i) => ({ t: T0 + (i - 600) * DAY, c })).filter(r => r.c > 0)); // Bitcoin auch vor August 2017, für die 200-Tage-Linie
const side = n => J[n].k.map((r, i) => ({ t: (J[n].d0 + i) * DAY, o: r[0], c: r[1] })), G = side('GOLD'), A = side('SPY'), at = (S, t) => S[(t - S[0].t) / DAY];
MR.BOT.A = Object.keys(K);
const SIG = {}; // Trend-Ergebnis je Coin und Tag, nur einmal rechnen
function sig(s, i) { const key = s + i; if (key in SIG) return SIG[key]; const a = J.coins[s].a, k = K[s].slice(Math.max(a, i - 419), i + 1); let x = null; if (k.length >= 215 && k[k.length - 1]) { const r = MR.trendTrade(k, { now: T0 + (i + 1) * DAY + 6e5, btc: REG }); if (r.code !== 'nodata') x = { close: r.close, price: r.price, atr: r.atr, loP: r.loP, brk: r.brk && OK[s](i), strength: r.strength, code: r.code, t: r.t, btcUp: r.btcUp }; } return SIG[key] = x; }
const WK = {}; function week(w) { return WK[w] || (WK[w] = { w, st: { G: MR.rotStat(G, { asOf: w, wd: true }), A: MR.rotStat(A, { asOf: w, wd: true }) } }); }
function run(cfg, from, to, o = {}) {
  const i0 = Math.round((Date.parse(from) - T0) / DAY), i1 = to ? Math.round((Date.parse(to) - T0) / DAY) : N - 2; let z = MR.botNew(cfg, T0 + i0 * DAY); const eq = [], log = [], cash = []; // o.zins = Zinsen pro Jahr auf freies Geld, z. B. 0.02
  for (let i = i0; i <= i1; i++) {
    const now = T0 + (i + 1) * DAY + 6e5, res = {}; for (const s of MR.BOT.A) { let x = i <= END[s] ? sig(s, i) : null; const nx = K[s][i + 1]; if (x) x = { ...x, price: nx ? nx.o : x.close }; else if (z.pos[s] && i > END[s]) x = { close: 1e-12, price: z.pos[s].l, atr: 1, loP: 1, brk: false, strength: 0, code: 'out' }; if (x) res[s] = x; }
    if (res.BTC) res.BTC.t = T0 + i * DAY; const D = MR.botData(res, week(MR.rotWeek(now)), { G: at(G, T0 + (i + 1) * DAY).o, A: at(A, T0 + (i + 1) * DAY).o }); if (!D.day && res.BTC) D.day = MR.dayN(res.BTC.t);
    if (o.no) for (const b of o.no) if (b === 'C') for (const s in D.coins) D.coins[s].brk = false; else if (D.week) D.week[b] = null;
    const r = MR.botStep(z, cfg, D, now); z = r.z; if (o.zins) z.cash *= 1 + o.zins / 365.25; cash.push(z.cash); for (const e of r.ev) log.push(e);
    const c = {}; for (const s in z.pos) c[s] = s === 'PAXG' ? at(G, T0 + i * DAY).c : s === 'SP500' ? at(A, T0 + i * DAY).c : K[s][i] ? K[s][i].c : null; eq.push(MR.botView(z, c).total);
  }
  return { z, eq, log, i0, cash };
}
function stat(r) { const e = r.eq, y = e.length / 365.25; let hi = 0, dd = 0; for (const v of e) { hi = Math.max(hi, v); dd = Math.max(dd, 1 - v / hi); } const q = e.slice(1).map((v, i) => v / e[i] - 1), m = q.reduce((a, b) => a + b, 0) / q.length, sd = Math.sqrt(q.reduce((a, b) => a + (b - m) ** 2, 0) / q.length); return { eq: e, end: e[e.length - 1], cagr: Math.pow(e[e.length - 1] / r.z.start, 1 / y) - 1, dd, sh: m / sd * Math.sqrt(365.25), n: r.z.n / y, win: r.z.win / (r.z.n || 1), fees: r.z.fees }; }
const fmt = s => `1000 -> ${s.end.toFixed(0).padStart(6)} | ${(s.cagr * 100).toFixed(1).padStart(5)} %/J, Rückgang ${(s.dd * 100).toFixed(0).padStart(2)} %, Sharpe ${s.sh.toFixed(2)}, ${s.n.toFixed(0)} Trades/J, Treffer ${(s.win * 100).toFixed(0)} %, Gebühren ${s.fees.toFixed(0)}`;
module.exports = { run, stat, fmt, J, K, G, A, T0, N, DAY, MR };
if (require.main === module) {
  const P = [['2019-01-01'], ['2019-01-01', '2021-12-31'], ['2022-01-01']];
  for (const lv of ['low', 'mid', 'high']) for (const p of P) console.log(MR.BOT.lv[lv].name.padEnd(11), p.join(' bis ').padEnd(26), fmt(stat(run({ amt: 1000, lv, fee: 0.4 }, ...p))));
  for (const fee of [0, 0.1, 0.25, 0.4, 0.8, 1.5]) console.log(`Gebühr ${fee} %`.padEnd(38), fmt(stat(run({ amt: 1000, lv: 'mid', fee }, '2019-01-01'))));
  for (const [n, no] of [['nur Coins', ['G', 'A']], ['nur Gold', ['C', 'A']], ['nur Aktien', ['C', 'G']], ['ohne Aktien', ['A']], ['ohne Gold', ['G']]]) for (const p of [P[0], P[2]]) console.log(`${n}, ab ${p[0].slice(0, 4)}`.padEnd(38), fmt(stat(run({ amt: 1000, lv: 'mid', fee: 0.4 }, p[0], p[1], { no }))));
  for (const amt of [100, 250, 500, 5000]) { const s = stat(run({ amt, lv: 'mid', fee: 0.4 }, '2019-01-01')); console.log(`Start ${amt} $`.padEnd(38), `x${(s.end / amt).toFixed(2)}, Rückgang ${(s.dd * 100).toFixed(0)} %`); }
}
