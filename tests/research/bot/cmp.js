process.argv[2] = '/tmp/bot/out/bot.json'; const { run, T0, DAY } = require('/home/claude/mr-repo/tests/research/bot/bt.js');
const r = run({ amt: 1000, lv: 'mid', fee: 0.4 }, '2019-01-01'); const d = t => new Date(t).toISOString().slice(0, 10);
const open = {}; for (const e of r.log) { if (e.k === 'buy') open[e.s] = e; else { const b = open[e.s]; console.log([e.s, d(b.t), d(e.t), b.p.toPrecision(5), e.p.toPrecision(5), (e.r * 100).toFixed(1), b.v.toFixed(0), e.why].join(' ')); } }
