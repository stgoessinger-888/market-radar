// Fällt der Schub ab 15 Uhr weg, wenn die US-Börsen zu haben? (Bitcoin, Werktage 2023 bis Dez. 2026, Wiener Zeit)
const fs = require('fs');
const H = fs.readFileSync('./data/btc_1h.csv', 'utf8').trim().split('\n').map(l => l.split(',').map(Number)).filter(r => r[0] >= Date.UTC(2023, 0, 1) / 1000);
const Z = new Set('2023-01-02 2023-01-16 2023-02-20 2023-04-07 2023-05-29 2023-06-19 2023-07-04 2023-09-04 2023-11-23 2023-12-25 2024-01-01 2024-01-15 2024-02-19 2024-03-29 2024-05-27 2024-06-19 2024-07-04 2024-09-02 2024-11-28 2024-12-25 2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25 2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26'.split(' '));
const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' });
const G = { Werktag: [], Feiertag: [] }, bl = [[0, 5], [5, 14], [14, 15], [15, 18], [18, 24]];
const acc = {}; for (const k of Object.keys(G)) acc[k] = Array.from({ length: 24 }, () => []);
const days = {}; // Tageshoch/-tief: in welcher Stunde?
for (const [t, o, h, l, c] of H) { const p = Object.fromEntries(f.formatToParts(new Date(t * 1000)).map(x => [x.type, x.value])), hr = +p.hour % 24, d = `${p.year}-${p.month}-${p.day}`; if (['Sat', 'Sun'].includes(p.weekday)) continue; const g = Z.has(d) ? 'Feiertag' : 'Werktag'; acc[g][hr].push((h - l) / o); const D = days[d] = days[d] || { g, h: -1, l: 1e18, hh: 0, lh: 0, n: 0 }; D.n++; if (h > D.h) { D.h = h; D.hh = hr; } if (l < D.l) { D.l = l; D.lh = hr; } }
const mean = a => a.reduce((x, y) => x + y, 0) / a.length; const base = mean(acc.Werktag.map(mean));
for (const g of ['Werktag', 'Feiertag']) console.log(g, 'n Tage', acc[g][12].length, '|', bl.map(([a, b]) => `${a}–${b} Uhr ${(mean(acc[g].slice(a, b).map(mean)) / base).toFixed(2)}`).join(' · '));
const W = Object.values(days).filter(d => d.g === 'Werktag' && d.n >= 23); console.log('Tageshoch oder -tief fällt in 15–18 Uhr:', (W.filter(d => (d.hh >= 15 && d.hh < 18) || (d.lh >= 15 && d.lh < 18)).length / W.length * 100).toFixed(0) + ' % der Werktage (Zufall: etwa', ((1 - Math.pow(21 / 24, 2)) * 100).toFixed(0) + ' %)');
