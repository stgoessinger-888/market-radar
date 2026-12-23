// Trend-Trades: Stop als feste Order (tagsüber) oder erst zum Tagesschluss? Und: hilft Einstand/Teilgewinn? Bitcoin mit Hoch/Tief 2015 bis Dez. 2026
const F = require('./fc.js'); const { daily, N, c, h, l, MR } = F;
const s200 = MR.sma(c, 200), A = MR.atr(h, l, c, 20), mx = (a, i, n) => { let m = -1; for (let j = i - n; j < i; j++) m = Math.max(m, a[j]); return m; }, mn = (a, i, n) => { let m = 1e18; for (let j = i - n; j < i; j++) m = Math.min(m, a[j]); return m; };
function run(o) {
  const T = []; let p = null; const fee = 0.002;
  for (let i = 260; i < N; i++) {
    if (p) {
      let x = null; const st = o.emerg ? Math.min(p.stop, p.e0 - 99) : p.stop;
      if (o.intraday && l[i] < p.stop) x = Math.min(daily[i].o, p.stop);
      if (x == null && (c[i] < p.stop || c[i] < mn(c, i, 20))) x = c[i];
      if (x != null) { p.r += p.size * (x - p.e) / p.risk; T.push({ t: daily[p.i].t, r: p.r - 2 * fee * p.e / p.risk, d: i - p.i }); p = null; continue; }
      p.hi = Math.max(p.hi, c[i]); p.stop = Math.max(p.stop, p.hi - (o.k2 || 3) * p.atr); const r = (c[i] - p.e) / p.risk;
      if (o.be && r >= o.be) p.stop = Math.max(p.stop, p.e); if (o.part && r >= o.part && p.size === 1) { p.r += 0.5 * r; p.size = 0.5; }
      if (o.low20) p.stop = Math.max(p.stop, mn(c, i + 1, 20));
    } else if (c[i] > mx(c, i, 55) && c[i] > s200[i]) p = { i, e: c[i], atr: A[i], risk: 3 * A[i], stop: c[i] - 3 * A[i], hi: c[i], size: 1, r: 0 };
  }
  const f = a => { const s = a.reduce((x, y) => x + y.r, 0), gw = a.filter(x => x.r > 0).reduce((x, y) => x + y.r, 0), gl = -a.filter(x => x.r <= 0).reduce((x, y) => x + y.r, 0); let cu = 0, pk = 0, dd = 0; for (const x of a) { cu += x.r; pk = Math.max(pk, cu); dd = Math.max(dd, pk - cu); } return `${a.length} Trades, Ø ${(s / a.length).toFixed(2)} R, Summe ${s.toFixed(1)} R, PF ${(gw / gl).toFixed(2)}, Treffer ${(a.filter(x => x.r > 0).length / a.length * 100).toFixed(0)} %, tiefste Serie −${dd.toFixed(1)} R`; };
  return f(T);
}
for (const [n, o] of [['Stop zum Tagesschluss (bisherige Regel)', {}], ['Stop als feste Order, tagsüber', { intraday: true }], ['feste Order + 20-Tage-Tief als Stop', { intraday: true, low20: true }], ['Tagesschluss, Einstand ab +1 R', { be: 1 }], ['Tagesschluss, Einstand ab +2 R', { be: 2 }], ['Tagesschluss, halbe Position bei +2 R', { part: 2 }], ['Tagesschluss, engerer Stop 2 ATR nach Einstieg', { k2: 2 }], ['Tagesschluss, weiterer Stop 4 ATR nach Einstieg', { k2: 4 }]]) console.log(n.padEnd(50), run(o));
