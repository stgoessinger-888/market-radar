// Gleiche Frage im 17-Werte-Portfolio (Schlusskurse, wie im bisherigen Test)
const fs = require('fs'); let src = fs.readFileSync('./trend2.js', 'utf8');
src = src.replace("x.stop = Math.max(x.stop, x.hi - o.k * x.atr);", "x.stop = Math.max(x.stop, x.hi - o.k * x.atr); { const rr = (p - x.e) / (x.e - x.s0); if (o.be && rr >= o.be) x.stop = Math.max(x.stop, x.e); if (o.part && rr >= o.part && !x.half) { cash += x.q / 2 * p * (1 - fee); x.q /= 2; x.half = 1; } }");
fs.writeFileSync('./trend2be.js', src);
const { run, f, idx } = require('./trend2be.js'), { ALL, N } = require('./trend.js');
const base = { syms: ALL, n: 55, m: 20, exit: 'don', k: 3, own200: true, btc: 200, risk: 0.01, max: 5, cap: 0.25 };
for (const [n, o] of [['Basis', {}], ['Einstand ab +1 R', { be: 1 }], ['Einstand ab +2 R', { be: 2 }], ['Halbe Position bei +1 R', { part: 1 }], ['Halbe Position bei +2 R', { part: 2 }], ['Halbe Position bei +3 R', { part: 3 }]]) console.log(n.padEnd(28), '2018–21:', f(run({ ...base, ...o }, idx(2018), idx(2022))), '\n'.padEnd(29), '2022–26:', f(run({ ...base, ...o }, idx(2022), N)));
