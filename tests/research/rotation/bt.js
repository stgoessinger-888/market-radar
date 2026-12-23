// Rückrechnung der Geld-Rotation mit den echten Funktionen der App
// Daten: ../data/rotation.json mit { B, G, A } als [Zeit in ms, Tagesschluss] für Bitcoin, Gold (Future GC) und S&P-500-ETF inklusive Dividenden,
// dazu mvrv und puell als { 'JJJJ-MM-TT': Wert } von Coin Metrics. Aufruf: node bt.js, node robust.js, node chart.js
const fs = require('fs'), path = require('path'); require(path.join(__dirname, '../../../logic.js')); const MR = globalThis.MR;
const D = JSON.parse(fs.readFileSync(process.env.SERIES || path.join(__dirname, '../data/rotation.json'))), day = 864e5, stock = process.env.STOCK || 'A';
const bars = { B: D.B.map(r => ({ t: r[0], o: r[1], h: r[1], l: r[1], c: r[1] })), G: D.G.map(r => ({ t: r[0], c: r[1] })), A: D[stock].map(r => ({ t: r[0], c: r[1] })) };
const MV = D.mvrv, PU = D.puell, iso = t => new Date(t).toISOString().slice(0, 10);
const at = (arr) => { let i = -1; return t => { while (i + 1 < arr.length && arr[i + 1].t <= t) i++; return i < 0 ? null : arr[i].c; }; };
const cal = bars.A.map(b => b.t).filter(t => t >= Date.UTC(2013, 0, 1)); const pB = at(bars.B), pG = at(bars.G); const PX = cal.map((t, i) => ({ t, B: pB(t), G: pG(t), A: bars.A.find(b => b.t === t).c }));
// Wochenprüfung vorbereiten: Montag 0 Uhr, Kurse bis Sonntag (Bitcoin) und Freitag (Gold, Aktien)
const cache = new Map(); function week(asOf, off = 0) {
  const key = asOf; if (cache.has(key)) return cache.get(key); const cut = (k, n) => { const e = bars[k].findIndex(b => b.t >= asOf); const to = e < 0 ? bars[k].length : e; return bars[k].slice(Math.max(0, to - n), to); };
  const k = cut('B', 1600), d = iso(asOf - 2 * day), Z = MR.zoneCalc(k, { btc: true, mvrv: MV[d], puell: PU[d] }), out = { st: { B: MR.rotStat(cut('B', 420), { asOf }), G: MR.rotStat(cut('G', 420), { asOf, wd: true }), A: MR.rotStat(cut('A', 420), { asOf, wd: true }) }, zone: !Z.error && (Z.zone === 'buy' || Z.zone === 'strong'), buyN: Z.buyN, buyMax: Z.buyMax }; cache.set(key, out); return out; }
function sim(cfg, from, to, o = {}) {
  const cost = o.cost == null ? 0.002 : o.cost, P = PX.filter(p => p.t >= from && p.t <= (to || Infinity)); let r = MR.cleanRot({ amt: 1000, ...cfg }), eq = [], log = [], last = null, mult = 1;
  const first = week(MR.rotWeek(P[0].t)); let M = MR.rotMoves(MR.rotPlan(first.st, first.zone, r), r, P[0]); r = MR.rotDone(r, M, P[0], P[0].t);
  for (let i = 0; i < P.length; i++) {
    const p = P[i], w = MR.rotWeek(p.t); let V = MR.rotValue(r.h, p);
    if (i && w !== last && (o.lag ? new Date(p.t).getUTCDay() >= o.lag || i + 1 >= P.length || MR.rotWeek(P[i + 1].t) !== w : true)) { // erster Handelstag der Woche
      last = w; const W = week(w), plan = MR.rotPlan(W.st, W.zone, r); M = MR.rotMoves(plan, r, p);
      if (M.act) { const vol = M.moves.reduce((a, m) => a + Math.abs(m.d), 0); r = MR.rotDone(r, M, p, p.t); const f = 1 - cost * vol / V.total; for (const k of ['B', 'G', 'A']) if (r.h[k]) r.h[k].u *= f; r.h.C *= f; log.push({ t: p.t, w: M.tgt, vol: vol / V.total }); V = MR.rotValue(r.h, p); }
    }
    eq.push([p.t, V.total / 1000]);
  }
  return { eq, log };
}
function stats(eq) {
  const n = eq.length, y = (eq[n - 1][0] - eq[0][0]) / (365.25 * day), r = eq[n - 1][1] / eq[0][1]; let pk = 0, dd = 0, a = null; const Y = {}; let pv = eq[0][1];
  const yr = {}; for (const [t, v] of eq) { if (v > pk) pk = v; if (v / pk - 1 < dd) { dd = v / pk - 1; a = t; } yr[new Date(t).getUTCFullYear()] = v; } let p = eq[0][1]; for (const k of Object.keys(yr)) { Y[k] = Math.round((yr[k] / p - 1) * 100); p = yr[k]; }
  const m = {}; for (const [t, v] of eq) m[iso(t).slice(0, 7)] = v; const mv = Object.values(m), mr = mv.map((v, i) => v / (i ? mv[i - 1] : eq[0][1]) - 1); return { cagr: (Math.pow(r, 1 / y) - 1) * 100, dd: dd * 100, ddT: iso(a), mult: r, Y, pos: mr.filter(x => x > 0).length / mr.length * 100, worst: Math.min(...Object.values(Y)), mMed: mr.slice().sort((x, z) => x - z)[mr.length >> 1] * 100, mMin: Math.min(...mr) * 100 };
}
module.exports = { sim, stats, week, PX, MR, iso, day };
if (require.main === module) {
  const S = { 'seit 2013': Date.UTC(2013, 0, 1), 'seit 2018': Date.UTC(2018, 0, 1), 'seit 2022': Date.UTC(2022, 0, 1) }, f = x => (x > 0 ? '+' : '') + x.toFixed(1);
  for (const lv of ['low', 'mid', 'high']) { let o = MR.ROT.lv[lv].name.padEnd(11); for (const [n, t] of Object.entries(S)) { const r = sim({ lv }, t), s = stats(r.eq), y = (r.eq[r.eq.length - 1][0] - t) / (365.25 * day); o += ` | ${n}: ${f(s.cagr)} % p.a., Rückgang ${s.dd.toFixed(0)} % (${s.ddT}), schl. Jahr ${s.worst} %, Monate+ ${s.pos.toFixed(0)} %, ×${s.mult.toFixed(2)}, ${(r.log.length / y).toFixed(1)}/J`; } console.log(o); }
  console.log('Jahre:'); for (const lv of ['low', 'mid', 'high']) console.log(MR.ROT.lv[lv].name.padEnd(11), JSON.stringify(stats(sim({ lv }, S['seit 2013']).eq).Y)); for (const [k, n] of [['B', 'Bitcoin'], ['G', 'Gold'], ['A', 'S&P 500']]) { const e = PX.map(p => [p.t, p[k] / PX[0][k]]), s = stats(e), s2 = stats(PX.filter(p => p.t >= S['seit 2018']).map(p => [p.t, p[k]])), s3 = stats(PX.filter(p => p.t >= S['seit 2022']).map(p => [p.t, p[k]])); console.log(n.padEnd(11), JSON.stringify(s.Y), `seit 2013 ${f(s.cagr)} % p.a. ${s.dd.toFixed(0)} % | seit 2018 ${f(s2.cagr)} % p.a. ${s2.dd.toFixed(0)} % ×${s2.mult.toFixed(2)} | seit 2022 ${f(s3.cagr)} % p.a. ${s3.dd.toFixed(0)} % ×${s3.mult.toFixed(2)}`); }
  console.log('Letzte Umschichtungen (Ausgewogen):'); for (const l of sim({ lv: 'mid' }, S['seit 2018']).log.slice(-14)) console.log('  ', iso(l.t), Object.entries(l.w).map(([k, v]) => k + ' ' + Math.round(v * 100)).join('  ')); const L = week(MR.rotWeek(Date.UTC(2026, 11, 23))); console.log('Diese Woche:', JSON.stringify(Object.fromEntries(Object.entries(L.st).map(([k, x]) => [k, { p: +x.p.toFixed(1), sma: +x.sma.toFixed(1), vol: +(x.vol * 100).toFixed(0), d: iso(x.d) }]))), 'Zone', L.zone, L.buyN + '/' + L.buyMax, ['low', 'mid', 'high'].map(lv => JSON.stringify(MR.rotPlan(L.st, L.zone, { lv }).w)).join(' '));
}
