const load = require('./load.js'); globalThis.window = {}; require('../../logic.js'); const MR = globalThis.MR;
for (const s of ['eth', 'xrp', 'bnb', 'ltc', 'ada', 'link', 'btc']) {
  const D = load(s), n = D.length, k = D.map(d => ({ t: d.t, o: d.c, h: d.c, l: d.c, c: d.c, v: 1 })), p = D.map(d => d.c), W = MR.toWeeks(k), wR = MR.rsi(W.map(w => w.c)); let wi = -1; const s200 = MR.sma(p, 200), s14 = MR.sma(p, 1400), Z = new Array(n).fill(null), H = new Array(n).fill(0);
  for (let i = 0; i < n; i++) { while (wi + 1 < W.length && W[wi + 1].end < i) wi++; if (!s200[i]) continue; const r = wi >= 0 ? wR[wi] : null, sig = [p[i] / s200[i] < 0.8, s14[i] ? p[i] < s14[i] * 1.1 : null, r != null ? r < 35 : null].filter(x => x != null); Z[i] = [sig.filter(Boolean).length, Math.max(2, Math.ceil(sig.length / 2))]; H[i] = (p[i] / s200[i] > 2.4 ? 1 : 0) + (r != null && r > 85 ? 1 : 0); }
  const hr = []; let hd = 0, tot = 0; for (let i = 200; i < n; i++) { tot++; if (H[i] >= 2) { hd++; if (i + 365 < n) hr.push(p[i + 365] / p[i] - 1); } } hr.sort((a, b) => a - b);
  console.log(`\n${s.toUpperCase()} · überhitzt (2 von 2) an ${(hd / tot * 100).toFixed(1)} % der Tage, 1 Jahr später Median ${hr.length ? (hr[hr.length >> 1] * 100).toFixed(0) + ' %' : '–'}, positiv ${hr.length ? (hr.filter(x => x > 0).length / hr.length * 100).toFixed(0) + ' %' : '–'}`);
  function sim(from, o) {
    let c = 0, cash = 0, inv = 0, lm = -1, lb = -99, ls = -99, sh = 0, pk = 0, dd = 0, b = 0, sl = 0;
    for (let i = from; i < n; i++) { const d = new Date(D[i].t), mk = d.getUTCFullYear() * 12 + d.getUTCMonth(), v = c * p[i] + cash; if (sh) { const nav = v / sh; pk = Math.max(pk, nav); dd = Math.max(dd, 1 - nav / pk); }
      if (mk !== lm) { lm = mk; const nav = sh ? v / sh : 1; sh += 100 / nav; inv += 100; if (o.dca) c += 100 * .999 / p[i]; else cash += 100; }
      if (!o.dca && Z[i] && Z[i][0] >= Z[i][1] && i - lb >= 7 && cash > 1) { const a = Math.min(cash, Math.max(100, cash * (Z[i][0] > Z[i][1] ? .5 : .25))); c += a * .999 / p[i]; cash -= a; lb = i; b++; }
      if (o.hot && H[i] >= 2 && i - ls >= 7 && c > 0) { const q = c * .1; cash += q * p[i] * .999; c -= q; ls = i; sl++; } }
    return { m: (c * p[n - 1] + cash) / inv, dd, b, sl };
  }
  for (const y of [2018, 2020, 2021, 2022, 2023]) { const f = D.findIndex(d => d.t >= Date.UTC(y, 0, 1)); if (f < 210) continue; const a = sim(f, { dca: 1 }), z = sim(f, {}), zh = sim(f, { hot: 1 }); console.log(`  ab ${y}: Sparplan x${a.m.toFixed(2)} (${Math.round(a.dd * 100)} %) · Kaufzone x${z.m.toFixed(2)} (${Math.round(z.dd * 100)} %) · Kaufzone+Gewinn x${zh.m.toFixed(2)} (${Math.round(zh.dd * 100)} %), ${zh.b} Käufe, ${zh.sl} Verkäufe`); }
}
