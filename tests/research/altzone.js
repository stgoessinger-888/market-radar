const load = require('./load.js'); globalThis.window = {}; require('../../logic.js'); const MR = globalThis.MR;
const q = a => [...a].sort((x, y) => x - y);
for (const H of [90, 180, 365]) {
  console.log(`\nHorizont ${H} Tage, mind. 2 von 3 (Mayer<0,8, 200W-Linie ×1,1, Wochen-RSI<35)`);
  for (const s of ['eth', 'xrp', 'sol', 'bnb', 'ada', 'link', 'ltc', 'btc']) {
    const D = load(s), n = D.length, k = D.map(d => ({ t: d.t, o: d.c, h: d.c, l: d.c, c: d.c, v: 1 })), c = D.map(d => d.c), W = MR.toWeeks(k), wR = MR.rsi(W.map(w => w.c)); let wi = -1; const s200 = MR.sma(c, 200), s14 = MR.sma(c, 1400), by = [[], [], [], []]; let days = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { while (wi + 1 < W.length && W[wi + 1].end < i) wi++; if (!s200[i] || !s14[i]) continue; const r = wi >= 0 ? wR[wi] : null, sc = (c[i] / s200[i] < 0.8 ? 1 : 0) + (c[i] < s14[i] * 1.1 ? 1 : 0) + (r != null && r < 35 ? 1 : 0); days[sc]++; if (i + H < n) by[sc].push(c[i + H] / c[i] - 1); }
    const tot = days.reduce((a, b) => a + b, 0), f = a => { const x = q(a); return x.length > 20 ? `Med ${(x[x.length >> 1] * 100).toFixed(0)} %, min ${(x[0] * 100).toFixed(0)} %, pos ${(x.filter(v => v > 0).length / x.length * 100).toFixed(0)} % (${x.length})` : '–'; };
    console.log(s.padEnd(5), new Date(D[0].t).toISOString().slice(0, 7), `Zone-Tage ${((days[2] + days[3]) / tot * 100).toFixed(0)} %`.padEnd(16), '| 0:', f(by[0]).padEnd(44), '| >=2:', f(by[2].concat(by[3])));
  }
}
