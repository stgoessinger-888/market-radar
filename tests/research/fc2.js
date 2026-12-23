const F = require('./fc.js'); const { daily, TR, mean, q, HR, agg, N, c, h, l, D0, day, yr } = F;
const E = 20, f = F.EST['HAR + 90 Tage'];
const s = daily.map((_, i) => i >= 90 ? f(i) : null);
const loZ = daily.map((_, i) => i + 1 < N && s[i] ? (l[i + 1] / c[i] - 1) / s[i] : null), hiZ = daily.map((_, i) => i + 1 < N && s[i] ? (h[i + 1] / c[i] - 1) / s[i] : null), clZ = daily.map((_, i) => i + 1 < N && s[i] ? (c[i + 1] / c[i] - 1) / s[i] : null);
// Wochentagsfaktor: Spanne an diesem Wochentag gegen alle Tage (letzte 700 Tage)
const wd = t => new Date(t).getUTCDay();
const cpi = '2023-01-12 2023-02-14 2023-03-14 2023-04-12 2023-05-10 2023-06-13 2023-07-12 2023-08-10 2023-09-13 2023-10-12 2023-11-14 2023-12-12 2024-01-11 2024-02-13 2024-03-12 2024-04-10 2024-05-15 2024-06-12 2024-07-11 2024-08-14 2024-09-11 2024-10-10 2024-11-13 2024-12-11 2025-01-15 2025-02-12 2025-03-12 2025-04-10 2025-05-13 2025-06-11 2025-07-15 2025-08-12 2025-09-11'.split(' ');
const fomc = '2023-02-01 2023-03-22 2023-05-03 2023-06-14 2023-07-26 2023-09-20 2023-11-01 2023-12-13 2024-01-31 2024-03-20 2024-05-01 2024-06-12 2024-07-31 2024-09-18 2024-11-07 2024-12-18 2025-01-29 2025-03-19 2025-05-07 2025-06-18 2025-07-30 2025-09-17 2025-10-29 2025-12-10'.split(' ');
const nfp = '2023-01-06 2023-02-03 2023-03-10 2023-04-07 2023-05-05 2023-06-02 2023-07-07 2023-08-04 2023-09-01 2023-10-06 2023-11-03 2023-12-08 2024-01-05 2024-02-02 2024-03-08 2024-04-05 2024-05-03 2024-06-07 2024-07-05 2024-08-02 2024-09-06 2024-10-04 2024-11-01 2024-12-06 2025-01-10 2025-02-07 2025-03-07 2025-04-04 2025-05-02 2025-06-06 2025-07-03 2025-08-01 2025-09-05'.split(' ');
const pce = '2023-01-27 2023-02-24 2023-03-31 2023-04-28 2023-05-26 2023-06-30 2023-07-28 2023-08-31 2023-09-29 2023-10-27 2023-11-30 2023-12-22 2024-01-26 2024-02-29 2024-03-29 2024-04-26 2024-05-31 2024-06-28 2024-07-26 2024-08-30 2024-09-27 2024-10-31 2024-11-27 2024-12-20 2025-01-31 2025-02-28 2025-03-28 2025-04-30 2025-05-30 2025-06-27 2025-07-31 2025-08-29 2025-09-26'.split(' ');
const med = a => q(a, 0.5), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
// Verhältnis tatsächliche Spanne / vorhergesagte Stärke
const ratio = daily.map((x, i) => i && s[i - 1] ? TR[i] / s[i - 1] : null);
{
  const from = daily.findIndex(x => x.t >= Date.UTC(2021, 0, 1)), names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const all = avg(ratio.slice(from).filter(x => x)); console.log('Wochentage seit 2021:', names.map((n, d) => `${n} ${(avg(ratio.filter((x, i) => i >= from && x && wd(daily[i].t) === d)) / all).toFixed(2)}`).join(' · '));
  for (const y of [2017, 2019, 2021, 2023, 2025]) { const a = daily.findIndex(x => x.t >= Date.UTC(y, 0, 1)), b = daily.findIndex(x => x.t >= Date.UTC(y + 2, 0, 1)), B = b < 0 ? N : b, al = avg(ratio.slice(a, B).filter(x => x)); console.log(' ', y + '/' + (y + 1), names.map((n, d) => `${n} ${(avg(ratio.filter((x, i) => i >= a && i < B && x && wd(daily[i].t) === d)) / al).toFixed(2)}`).join(' · ')); }
  const wk = i => wd(daily[i].t) > 0 && wd(daily[i].t) < 6, set = new Set([...cpi, ...fomc, ...nfp, ...pce]), dayS = i => new Date(daily[i].t).toISOString().slice(0, 10);
  const a = daily.findIndex(x => x.t >= Date.UTC(2023, 0, 1)), z = daily.findIndex(x => x.t >= Date.UTC(2025, 9, 1)), base = avg(ratio.filter((x, i) => i >= a && i < z && wk(i) && !set.has(dayS(i))));
  for (const [n, L] of [['CPI', cpi], ['Fed', fomc], ['Arbeitsmarkt', nfp], ['PCE', pce]]) { const S = new Set(L), r = ratio.filter((x, i) => i >= a && i < z && S.has(dayS(i))); console.log(`Tag mit ${n}: Spanne ${(avg(r) / base).toFixed(2)}× eines normalen Werktags (n=${r.length}), Median ${(med(r) / med(ratio.filter((x, i) => i >= a && i < z && wk(i) && !set.has(dayS(i))))).toFixed(2)}×`); }
  // Feiertage 24.–26.12., 31.12.–1.1.
  const hol = ratio.filter((x, i) => { const d = new Date(daily[i].t), m = (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); return x && i > 1000 && [1224, 1225, 1226, 1231, 101].includes(m); }); console.log('Feiertage (24.–26.12., 31.12., 1.1.) seit 2017:', (avg(hol) / avg(ratio.slice(1000).filter(x => x))).toFixed(2) + '×', 'n=' + hol.length);
}
// 2) Abendprognose um E Uhr UTC für die nächsten 24 Stunden, mit laufender Tageskerze, Wochentagsfaktor
const evalEve = (useWd, from, to) => {
  let n = 0, inn = 0, below = 0, above = 0, wid = 0, pl = 0; const byY = {};
  for (let i = 1100; i < N - 1; i++) {
    const t = daily[i].t; if (t < from || t >= to) continue;
    const part = agg(t / 1000, E); if (!part) continue; const P = part.c;
    const tr = Math.max(part.h - part.l, Math.abs(part.h - c[i - 1]), Math.abs(part.l - c[i - 1])) / c[i - 1];
    const S = 0.15 * tr + 0.35 * (tr + TR[i - 1] + TR[i - 2] + TR[i - 3] + TR[i - 4]) / 5 + 0.3 * (tr + mean(TR, i - 1, 21) * 21) / 22 + 0.2 * (tr + mean(TR, i - 1, 89) * 89) / 90;
    const nx = agg(t / 1000 + E * 3600, 24); if (!nx) continue;
    const a = [], b = []; for (let j = i - 701; j < i - 1; j++) { if (loZ[j] != null) { a.push(loZ[j]); b.push(hiZ[j]); } }
    let w = 1; if (useWd) { // die nächsten 24 Stunden gehören zu 20/24 zum Folgetag
      const d1 = wd(t + day * 1000); const fac = d => { let x = 0, m = 0, y = 0, k = 0; for (let j = i - 701; j < i; j++) { if (ratio[j]) { y += ratio[j]; k++; if (wd(daily[j].t) === d) { x += ratio[j]; m++; } } } return (x / m) / (y / k); }; w = 0.5 + 0.5 * fac(d1); }
    const ql = q(a, 0.1) * S * w, qh = q(b, 0.9) * S * w, L = nx.l / P - 1, H = nx.h / P - 1; n++; const ok = L >= ql && H <= qh; if (ok) inn++; if (L < ql) below++; if (H > qh) above++; wid += qh - ql; pl += F.q ? (L >= ql ? 0.1 * (L - ql) : 0.9 * (ql - L)) + (H >= qh ? 0.9 * (H - qh) : 0.1 * (qh - H)) : 0;
    const y = yr(t); byY[y] = byY[y] || [0, 0, 0]; byY[y][0]++; if (ok) byY[y][1]++; byY[y][2] += qh - ql;
  }
  return { n, inn: inn / n, below: below / n, above: above / n, wid: wid / n, pl: pl / n, byY };
};
for (const u of [0, 1]) { const r = evalEve(u, Date.UTC(2017, 0, 1), 9e15); console.log(`Abendprognose${u ? ' mit Wochentag (halb)' : ''}: im Bereich ${(r.inn * 100).toFixed(1)} %, darunter ${(r.below * 100).toFixed(1)} %, darüber ${(r.above * 100).toFixed(1)} %, Breite ${(r.wid * 100).toFixed(2)} %, Verlust ${(r.pl * 1e4).toFixed(2)} (n=${r.n})`); console.log('  ', Object.entries(r.byY).map(([y, [n, k, w]]) => `${y}: ${(k / n * 100).toFixed(0)} % (±${(w / n * 50).toFixed(1)})`).join(' · ')); }
