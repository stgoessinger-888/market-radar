const M = require('./trend.js'); const { ALL, P, I, N, T0, day, hi, lo } = M;
const COINS = ALL.filter(s => s !== 'paxg');
const idx = y => Math.round((Date.UTC(y, 0, 1) - T0) / day);
const cache = {}; const H = (s, n) => cache[s + 'h' + n] || (cache[s + 'h' + n] = hi(P[s], n)), L = (s, n) => cache[s + 'l' + n] || (cache[s + 'l' + n] = lo(P[s], n));
const btcUp = i => I.btc.s200[i] != null && P.btc[i] > I.btc.s200[i];
const btcUp100 = i => I.btc.s100[i] != null && P.btc[i] > I.btc.s100[i];
// Portfolio-Test auf Tagesschluss: Signal an Tag i, Ausführung zum Schluss von Tag i+lag. Risiko je Trade r, Stop k×ATR, nachgezogen
function run(o, from, to) {
  let eq = 1, cash = 1, pk = 1, dd = 0; const pos = {}, trades = [], curve = []; const fee = o.fee == null ? 0.002 : o.fee, lag = o.lag || 0;
  for (let i = from; i < to; i++) {
    let v = cash; for (const s in pos) v += pos[s].q * (P[s][i] != null ? P[s][i] : pos[s].last) * 1; eq = v; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); curve.push(eq);
    // Ausstiege
    for (const s of Object.keys(pos)) {
      const x = pos[s], p = P[s][i]; if (p == null) continue; x.last = p; x.hi = Math.max(x.hi, p); x.stop = Math.max(x.stop, x.hi - o.k * x.atr); { const rr = (p - x.e) / (x.e - x.s0); if (o.be && rr >= o.be) x.stop = Math.max(x.stop, x.e); if (o.part && rr >= o.part && !x.half) { cash += x.q / 2 * p * (1 - fee); x.q /= 2; x.half = 1; } }
      const sig = P[s][i - lag];
      const out = p < x.stop || (o.exit === 'don' && L(s, o.m)[i] != null && p < L(s, o.m)[i]) || (o.exit === 'ma' && I[s].s50[i] != null && p < I[s].s50[i]);
      if (out) { cash += x.q * p * (1 - fee); trades.push({ s, r: (p * (1 - fee) - x.e) / (x.e - x.s0), ret: p * (1 - fee) / x.e - 1, d: i - x.i }); delete pos[s]; }
    }
    // Einstiege
    const c = [];
    for (const s of o.syms) {
      if (pos[s]) continue; const j = i - lag, p = P[s][j], q = P[s][i]; if (p == null || q == null || I[s].v[j] == null || I[s].s200[j] == null) continue;
      const h = H(s, o.n)[j]; if (h == null || !(p > h)) continue; if (o.own200 && !(p > I[s].s200[j])) continue;
      if (o.btc && s !== 'paxg' && s !== 'btc' && !(o.btc === 100 ? btcUp100(j) : btcUp(j))) continue;
      if (o.btc && s === 'btc' && !(o.btc === 100 ? btcUp100(j) : btcUp(j))) continue;
      c.push([s, p / I[s].s200[j]]);
    }
    c.sort((a, b) => b[1] - a[1]);
    for (const [s] of c) {
      if (Object.keys(pos).length >= (o.max || 5)) break; const p = P[s][i], atr = I[s].v[i], stop = p - o.k * atr; if (!(stop > 0)) continue;
      let q = eq * o.risk / (p - stop); q = Math.min(q, eq * (o.cap || 0.25) / p, cash / (p * (1 + fee))); if (q * p < eq * 0.01) continue;
      cash -= q * p * (1 + fee); pos[s] = { q, e: p * (1 + fee), stop, s0: stop, hi: p, atr, i, last: p };
    }
  }
  const yrs = (to - from) / 365.25, rs = curve.slice(1).map((x, i) => x / curve[i] - 1), mean = rs.reduce((a, b) => a + b, 0) / rs.length, sd = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length);
  const wins = trades.filter(t => t.r > 0), gp = wins.reduce((a, t) => a + t.r, 0), gl = -trades.filter(t => t.r <= 0).reduce((a, t) => a + t.r, 0);
  const yr = {}; for (let i = from; i < to; i++) { const y = new Date(T0 + i * day).getUTCFullYear(); yr[y] = yr[y] || [curve[i - from], 0]; yr[y][1] = curve[i - from]; }
  return { cagr: Math.pow(eq, 1 / yrs) - 1, dd, sh: mean / sd * Math.sqrt(365), n: trades.length / yrs, win: wins.length / (trades.length || 1), pf: gl ? gp / gl : 99, avgR: trades.reduce((a, t) => a + t.r, 0) / (trades.length || 1), years: Object.fromEntries(Object.entries(yr).map(([y, [a, b]]) => [y, b / a - 1])), eq };
}
const f = r => `${(r.cagr * 100).toFixed(0).padStart(4)} %/J, Rückgang ${(r.dd * 100).toFixed(0).padStart(3)} %, Sharpe ${r.sh.toFixed(2)}, ${r.n.toFixed(0).padStart(3)} Trades/J, Treffer ${(r.win * 100).toFixed(0)} %, PF ${r.pf.toFixed(2)}, Ø ${r.avgR.toFixed(2)} R`;
module.exports = { run, f, idx, COINS };
if (require.main === module) {
  const hold = (s, a, b) => { let pk = 0, dd = 0; for (let i = a; i < b; i++) { const p = P[s][i]; if (p == null) continue; pk = Math.max(pk, p); dd = Math.max(dd, 1 - p / pk); } return `${((Math.pow(P[s][b - 1] / P[s][a], 365.25 / (b - a)) - 1) * 100).toFixed(0)} %/J, Rückgang ${(dd * 100).toFixed(0)} %`; };
  const per = [['2018-2021', idx(2018), idx(2022)], ['2022-Mai 2026', idx(2022), N]];
  for (const [lab, a, b] of per) {
    console.log(`\n=== ${lab} · Bitcoin halten: ${hold('btc', a, b)} · Ethereum halten: ${hold('eth', a, b)}${P.paxg[a] ? ' · Gold halten: ' + hold('paxg', a, b) : ''}`);
    for (const [n, m] of [[20, 10], [55, 20], [100, 50]]) for (const k of [3, 5]) for (const btc of [0, 200]) {
      const o = { syms: ALL, n, m, exit: 'don', k, own200: true, btc, risk: 0.01, max: 5, cap: 0.25 };
      console.log(`Ausbruch ${n}/${m}, Stop ${k}×ATR, BTC-Filter ${btc ? 'an ' : 'aus'}: ${f(run(o, a, b))}`);
    }
  }
}
