// Sagt die Lage am Abend etwas über die RICHTUNG der nächsten Tage?
const F = require('./fc.js'); const { daily, N, c, q, MR, yr } = F;
const months = MR.ltFromDaily(daily, daily[N - 1].t + 1), P = MR.ratePrep(daily, { months, crypto: true, pi: true, sym: 'BTC' });
const tot = daily.map((_, i) => i >= 400 ? MR.rateAt(P, i, {}, true).total : null), s200 = MR.sma(c, 200), e20 = MR.ema(c, 20), e50 = MR.ema(c, 50), r14 = MR.rsi(c);
const mom = (i, n) => c[i] / c[i - n] - 1;
const FE = {
  'Immer „steigt“': i => 1,
  'Ampel-Note > 0,1 / < −0,1': i => tot[i] > 0.1 ? 1 : tot[i] < -0.1 ? -1 : 0,
  'Ampel-Note > 0,5 / < −0,5': i => tot[i] > 0.5 ? 1 : tot[i] < -0.5 ? -1 : 0,
  'Kurs über/unter EMA 20': i => c[i] > e20[i] ? 1 : -1,
  'Kurs über/unter 200-Tage-Linie': i => c[i] > s200[i] ? 1 : -1,
  'Gestern gestiegen/gefallen': i => Math.sign(mom(i, 1)),
  '7-Tage-Richtung': i => Math.sign(mom(i, 7)),
  '28-Tage-Richtung': i => Math.sign(mom(i, 28)),
  'RSI < 30 / > 70 (Gegenbewegung)': i => r14[i] < 30 ? 1 : r14[i] > 70 ? -1 : 0,
  'EMA20 und 200-Tage-Linie einig': i => c[i] > e20[i] && c[i] > s200[i] ? 1 : c[i] < e20[i] && c[i] < s200[i] ? -1 : 0
};
for (const H of [1, 3, 7]) {
  console.log(`\n=== Trefferquote für die Richtung nach ${H} Tag${H > 1 ? 'en' : ''} ===`);
  for (const [nm, f] of Object.entries(FE)) {
    const res = [[2016, 2020], [2020, 2023], [2023, 2027]].map(([a, b]) => { let n = 0, k = 0, ret = 0; for (let i = 450; i < N - H; i++) { const y = yr(daily[i].t); if (y < a || y >= b) continue; const d = f(i); if (!d) continue; const r = c[i + H] / c[i] - 1; n++; if (Math.sign(r) === d) k++; ret += d * r; } return `${a}–${b - 1}: ${(k / n * 100).toFixed(1)} % (Ø ${(ret / n * 100).toFixed(2)} %, n=${n})`; });
    console.log(nm.padEnd(36), res.join(' | '));
  }
}
// Anteil steigender Tage je Ampel-Stufe
console.log('\nAnteil steigender Folgetage je Ampel-Stufe (2016 bis Dez. 2026)');
for (const [nm, lo, hi] of [['Stark verkaufen', -9, -0.5], ['Verkaufen', -0.5, -0.1], ['Neutral', -0.1, 0.1], ['Kaufen', 0.1, 0.5], ['Stark kaufen', 0.5, 9]]) { const S = H => { const r = []; for (let i = 450; i < N - H; i++) if (yr(daily[i].t) >= 2016 && tot[i] > lo && tot[i] <= hi) r.push(c[i + H] / c[i] - 1); return `${H}T: ${(r.filter(x => x > 0).length / r.length * 100).toFixed(0)} % (Median ${(q(r, 0.5) * 100).toFixed(2)} %, n=${r.length})`; }; console.log(' ', nm.padEnd(16), S(1), '|', S(7), '|', S(30)); }
