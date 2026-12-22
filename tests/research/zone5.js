const Z = require('./zone.js'); const { D, p, n, SIG, HOT, score } = Z;
// Endgültige Regel: jeden Monat 100 zur Seite; in der Kaufzone höchstens einmal pro Woche frac der Reserve (mind. 100) kaufen, "sehr günstig" (K+1) fracS; Überhitzt: 10 % verkaufen, höchstens einmal pro Woche
function sim(from, o) {
  let btc = 0, cash = o.start || 0, inv = o.start || 0, lastMonth = -1, lastBuy = -99, lastSell = -99, shares = o.start ? o.start / 1 : 0, peak = 0, mdd = 0, sells = 0, buys = 0, spent = 0, bought = 0;
  for (let i = from; i < n; i++) {
    const d = new Date(D[i].t), mk = d.getUTCFullYear() * 12 + d.getUTCMonth(), v = btc * p[i] + cash;
    if (shares) { const nav = v / shares; peak = Math.max(peak, nav); mdd = Math.max(mdd, 1 - nav / peak); }
    if (mk !== lastMonth) { lastMonth = mk; const m = o.monthly == null ? 100 : o.monthly; if (m) { const nav = shares ? v / shares : 1; shares += m / nav; inv += m; const b = m * (o.base || 0); if (b) { btc += b * 0.999 / p[i]; spent += b; bought += b / p[i]; } cash += m - b; } }
    const s = score(SIG, i);
    if (o.K && s >= o.K && i - lastBuy >= 7 && cash > 1) { const f = s > o.K ? (o.fS || o.f) : o.f, amt = Math.min(cash, Math.max(cash * f, 100)); btc += amt * 0.999 / p[i]; spent += amt; bought += amt / p[i]; cash -= amt; lastBuy = i; buys++; }
    if (o.H && score(HOT, i) >= o.H && i - lastSell >= 7 && btc > 0) { const q = btc * 0.1; cash += q * p[i] * 0.999; btc -= q; lastSell = i; sells++; }
  }
  const end = btc * p[n - 1] + cash, nav1 = end / shares; peak = Math.max(peak, nav1); mdd = Math.max(mdd, 1 - nav1 / peak);
  return { mult: end / inv, mdd, sells, buys, cashEnd: cash / end, avg: spent / bought };
}
const V = [['Sparplan', { base: 1 }], ['Zone alles auf einmal', { K: 3, f: 1 }], ['Zone 25 %/Woche', { K: 3, f: 0.25 }], ['Zone 25 % / 50 % sehr günstig', { K: 3, f: 0.25, fS: 0.5 }], ['Zone 50 %', { K: 3, f: 0.5 }],
  ['Zone 25/50 + Gewinn', { K: 3, f: 0.25, fS: 0.5, H: 2 }], ['Zone 50 + Gewinn', { K: 3, f: 0.5, H: 2 }], ['Zone alles + Gewinn', { K: 3, f: 1, H: 2 }], ['Halb Sparplan + Zone 25/50 + Gewinn', { base: 0.5, K: 3, f: 0.25, fS: 0.5, H: 2 }], ['Halb + Zone 50 + Gewinn', { base: 0.5, K: 3, f: 0.5, H: 2 }], ['Sparplan + Gewinn, Rückkauf 25/50', { base: 1, K: 3, f: 0.25, fS: 0.5, H: 2 }], ['Sparplan + Gewinn, Rückkauf 50', { base: 1, K: 3, f: 0.5, H: 2 }]];
const yrs = [2013, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022];
console.log(''.padEnd(38) + yrs.map(y => String(y).padStart(13)).join(''));
for (const [nm, o] of V) console.log(nm.padEnd(38) + yrs.map(y => { const r = sim(D.findIndex(d => d.t >= Date.UTC(y, 0, 1)), o); return `${r.mult.toFixed(1)} (${Math.round(r.mdd * 100)}%)`.padStart(13); }).join(''));
console.log('\nKäufe/Verkäufe seit 2018:'); for (const [nm, o] of V) { const r = sim(D.findIndex(d => d.t >= Date.UTC(2018, 0, 1)), o); console.log('  ' + nm.padEnd(38), r.buys, 'Zone-Käufe,', r.sells, 'Verkäufe, Bargeld am Ende', Math.round(r.cashEnd * 100) + ' %, Ø Kaufpreis', Math.round(r.avg)); }
// Einmaliger Betrag, der gewartet hat (10.000 Startgeld, keine Raten)
console.log('\nEinmal 10.000, nur in der Kaufzone kaufen (25/50) + Gewinn vs. sofort alles kaufen');
for (const y of yrs) { const f = D.findIndex(d => d.t >= Date.UTC(y, 0, 1)); const a = sim(f, { monthly: 0, start: 10000, K: 3, f: 0.25, fS: 0.5, H: 2 }), hold = p[n - 1] / p[f]; let pk = 0, dd = 0; for (let i = f; i < n; i++) { pk = Math.max(pk, p[i]); dd = Math.max(dd, 1 - p[i] / pk); } console.log(`  ${y}: Zone x${a.mult.toFixed(2)} (${Math.round(a.mdd * 100)} %) · Kaufen & Halten x${hold.toFixed(2)} (${Math.round(dd * 100)} %)`); }
