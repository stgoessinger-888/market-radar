const fs = require('fs');
module.exports = sym => {
  const L = fs.readFileSync(`./data/${sym}.csv`, 'utf8').trim().split('\n'), h = L[0].split(','), t = h.indexOf('time');
  let c = h.indexOf('PriceUSD'); if (c < 0) c = h.indexOf('ReferenceRateUSD');
  const c2 = h.indexOf('ReferenceRateUSD'), out = [];
  for (const r of L.slice(1)) { const f = r.split(','), v = +(f[c] || (c2 >= 0 ? f[c2] : '')); if (v > 0) out.push({ t: Date.parse(f[t]), c: v }); }
  return out;
};
