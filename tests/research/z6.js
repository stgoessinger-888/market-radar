const Z = require('./zone.js'); const { D, p, n, SIG, HOT, score } = Z;
const s0 = D.findIndex(d => d.t >= Date.UTC(2013, 0, 1));
const st = f => { const r = []; let c = 0; for (let i = s0; i < n; i++) if (f(i)) { c++; if (i + 365 < n) r.push(p[i + 365] / p[i] - 1); } r.sort((a, b) => a - b); return { days: c, share: c / (n - s0), n: r.length, med: r[r.length >> 1], min: r[0], pos: r.filter(x => x > 0).length / r.length }; };
console.log('>=3', st(i => score(SIG, i) >= 3)); console.log('0', st(i => score(SIG, i) === 0)); console.log('alle', st(() => true)); console.log('hot>=2', st(i => score(HOT, i) >= 2));
// Phasen der Kaufzone seit 2013 (zusammenhängend, Lücken bis 30 Tage)
const ph = []; for (let i = s0; i < n; i++) if (score(SIG, i) >= 3) { const l = ph[ph.length - 1]; if (l && i - l.b <= 30) l.b = i; else ph.push({ a: i, b: i }); }
for (const x of ph) { const f = d => new Date(D[d].t).toISOString().slice(0, 10); let lo = 1e18; for (let i = x.a; i <= x.b; i++) lo = Math.min(lo, p[i]); console.log(f(x.a), 'bis', f(x.b), 'Kurs', Math.round(p[x.a]), '→ tief', Math.round(lo), '| 1 Jahr nach Beginn', x.a + 365 < n ? Math.round((p[x.a + 365] / p[x.a] - 1) * 100) + ' %' : '–'); }
