// Wie verlässlich ist „Chance, dass der Stop bis morgen Abend erreicht wird“? Zuverlässigkeitstest + Vergleich der Wochentagsgewichte
const F = require('./fc.js'); const { daily, TR, mean, q, agg, N, c, h, l, day, yr } = F; const E = 20, wd = t => new Date(t).getUTCDay();
const f = F.EST['HAR + 90 Tage'], s = daily.map((_, i) => i >= 90 ? f(i) : null), ratio = daily.map((x, i) => i && s[i - 1] ? TR[i] / s[i - 1] : null);
const loZ = daily.map((_, i) => i + 1 < N && s[i] ? (l[i + 1] / c[i] - 1) / s[i] : null), hiZ = daily.map((_, i) => i + 1 < N && s[i] ? (h[i + 1] / c[i] - 1) / s[i] : null);
const cum = {}; // Wochentagsfaktor je Tag
const fac = (i, d) => { let x = 0, m = 0, y = 0, k = 0; for (let j = Math.max(100, i - 700); j < i; j++) if (ratio[j]) { y += ratio[j]; k++; if (wd(daily[j].t) === d) { x += ratio[j]; m++; } } return (x / m) / (y / k); };
for (const g of [0, 0.5, 0.75, 1]) {
  let n = 0, inn = 0, pl = 0; const bins = Array.from({ length: 10 }, () => [0, 0, 0]); let brier = 0, bn = 0;
  for (let i = 1100; i < N - 1; i++) {
    const t = daily[i].t, part = agg(t / 1000, E), nx = agg(t / 1000 + E * 3600, 24); if (!part || !nx) continue; const P = part.c;
    const tr = Math.max(part.h - part.l, Math.abs(part.h - c[i - 1]), Math.abs(part.l - c[i - 1])) / c[i - 1];
    const S0 = 0.15 * tr + 0.35 * (tr + TR[i - 1] + TR[i - 2] + TR[i - 3] + TR[i - 4]) / 5 + 0.3 * (tr + mean(TR, i - 1, 21) * 21) / 22 + 0.2 * (tr + mean(TR, i - 1, 89) * 89) / 90;
    const S = S0 * (1 - g + g * fac(i, wd(t + day * 1000)));
    const a = [], b = []; for (let j = i - 701; j < i - 1; j++) if (loZ[j] != null) { a.push(loZ[j]); b.push(hiZ[j]); }
    const ql = q(a, 0.1) * S, qh = q(b, 0.9) * S, L = nx.l / P - 1, H = nx.h / P - 1; n++; if (L >= ql && H <= qh) inn++; pl += (L >= ql ? 0.1 * (L - ql) : 0.9 * (ql - L)) + (H >= qh ? 0.9 * (H - qh) : 0.1 * (qh - H));
    // Stops in verschiedenen Abständen (0,3 bis 2,5 übliche Tagesspannen), Long und Short
    for (const k of [0.3, 0.6, 1, 1.5, 2.5]) for (const d of [1, -1]) { const dist = k * S0, p = d === 1 ? a.filter(z => z * S <= -dist).length / a.length : b.filter(z => z * S >= dist).length / b.length, hit = d === 1 ? L <= -dist : H >= dist; const B = bins[Math.min(9, Math.floor(p * 10))]; B[0]++; B[1] += p; B[2] += hit ? 1 : 0; brier += (p - (hit ? 1 : 0)) ** 2; bn++; }
  }
  console.log(`Wochentag-Gewicht ${g}: im Bereich ${(inn / n * 100).toFixed(1)} %, Verlust ${(pl / n * 1e4).toFixed(2)}, Brier ${(brier / bn).toFixed(4)}`);
  if (g === 0.75) console.log('  Vorhergesagt → eingetreten: ' + bins.filter(b => b[0] > 30).map(b => `${(b[1] / b[0] * 100).toFixed(0)} % → ${(b[2] / b[0] * 100).toFixed(0)} % (${b[0]})`).join(' · '));
}
