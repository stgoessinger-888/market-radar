// Rückrechnung der Rotation mit Chancen-Topf, gerechnet mit den echten Funktionen der App.
// Jeden Montag: Stand vom Wochenschluss, Auswahl aus den 40 größten Coins von damals (nach Marktwert, ohne Memes, Stablecoins und Fan-Token), Kauf zum Schlusskurs am Montag.
const fs = require('fs'), path = require('path'), DATA = process.env.ALTDATA || path.join(__dirname, '../data/alt.json');
const R = require(process.env.ROTBT || '../rotation/bt.js'), MR = R.MR, day = 864e5, D = JSON.parse(fs.readFileSync(DATA)), d0 = Date.parse(D.d0), LIST = MR.ALT.A;
const bars = Object.fromEntries(Object.entries(D.c).map(([s, [a, v]]) => [s, { a, v }])), btc = D.btc_pre.concat(D.btc[1]);
const slice = (s, t, n) => { const i = (t - d0) / day, b = bars[s]; if (!b) return null; const e = i - b.a, v = b.v; if (e <= 0 || e > v.length) return null; const from = Math.max(0, e - n), out = []; for (let j = from; j < e; j++) out.push({ t: d0 + (b.a + j) * day, c: v[j] }); return out; };
const px = (s, t) => { const b = bars[s], j = (t - d0) / day - (b ? b.a : 0); return b && j >= 0 && j < b.v.length ? b.v[j] : null; };
const btcBars = t => { const e = (t - d0) / day + 600, out = []; for (let j = Math.max(0, e - 130); j < e; j++) if (btc[j] != null) out.push({ t: d0 + (j - 600) * day, c: btc[j] }); return out; };
const lastPx = {}; const name = s => ({ s, n: s, t: D.th[s] || s, f: 1 });
function sim(cfg, from, to, o = {}) {
  const cost = 0.002, costX = o.costX == null ? 0.004 : o.costX, P = R.PX.filter(p => p.t >= from && p.t <= (to || Infinity)); let r = MR.cleanRot({ amt: 1000, ...cfg }), eq = [], log = [], last = null;
  for (let i = 0; i < P.length; i++) {
    const p = { ...P[i], X: {} }, w = MR.rotWeek(p.t), held = Object.keys((r.h && r.h.X) || {}); for (const s of held) { const q = px(s, p.t); if (q) { lastPx[s] = q; p.X[s] = q; } else p.X[s] = lastPx[s]; }
    if (w !== last) {
      last = w; const W = R.week(w), top = (D.top[new Date(w).toISOString().slice(0, 10)] || []), syms = [...new Set([...top, ...held])]; MR.ALT.A = syms.map(name);
      const c = { BTC: MR.altStat(btcBars(w), w) }; for (const s of syms) { const k = slice(s, w, 130), x = k && MR.altStat(k, w); if (x && x.d === w - day && (top.includes(s) || held.includes(s))) { c[s] = x; if (!top.includes(s)) c[s] = { ...x, hi: Infinity }; } else if (held.includes(s) && !px(s, p.t)) c[s] = { p: 1, sma: 2, hi: 9, r: 0 }; }
      for (const s of syms) if (!p.X[s]) { const q = px(s, p.t); if (q) p.X[s] = q; else if (c[s] && !held.includes(s)) delete c[s]; }
      const ap = o.off ? null : MR.altPlan(c, r), M = MR.rotMoves(MR.rotPlan(W.st, W.zone, r), r, p, ap);
      if (M.act) {
        const T = M.V.total, old = (r.h && r.h.X) || {}; r = MR.rotDone(r, M, p, p.t); const vK = M.moves.filter(m => m.k !== 'X').reduce((a, m) => a + Math.abs(m.d), 0), vX = M.moves.filter(m => m.k === 'X').reduce((a, m) => a + Math.abs(m.d), 0);
        for (const m of M.moves) if (m.k === 'X') log.push({ t: p.t, s: m.s, d: m.d / T, why: m.why, g: m.d < 0 && old[m.s] ? p.X[m.s] / old[m.s].e - 1 : null });
        const f = 1 - (cost * vK + costX * vX) / T; for (const k of ['B', 'G', 'A']) if (r.h[k]) r.h[k].u *= f; r.h.C *= f; for (const s of Object.keys(r.h.X || {})) r.h.X[s].u *= f;
      }
    }
    const V = MR.rotValue(r.h, p); eq.push([p.t, V.total / 1000, V.w.X]);
  }
  MR.ALT.A = LIST; return { eq, log, r };
}
module.exports = { sim, D, bars };
if (require.main === module) for (const lv of ['low', 'mid', 'high']) for (const off of [true, false]) {
  const x = sim({ lv }, Date.UTC(2018, 0, 1), undefined, { off }), s = R.stats(x.eq), s2 = R.stats(x.eq.filter(e => e[0] >= Date.UTC(2022, 0, 1))), out = x.log.filter(l => l.g != null && l.why !== 'gewinn');
  console.log(MR.ROT.lv[lv].name.padEnd(11), off ? 'ohne' : 'mit ', `1000 → ${Math.round(s.mult * 1000)}  ${s.cagr.toFixed(1)} %/J  Rückgang ${s.dd.toFixed(0)} %  seit 2022 ${s2.cagr.toFixed(1)} %/J ${s2.dd.toFixed(0)} %`, off ? '' : `Topf Ø ${(x.eq.reduce((a, e) => a + e[2], 0) / x.eq.length * 100).toFixed(1)} % max ${(Math.max(...x.eq.map(e => e[2])) * 100).toFixed(0)} % | Käufe ${x.log.filter(l => l.why === 'neu').length}, Treffer ${(out.filter(l => l.g > 0).length / out.length * 100).toFixed(0)} %, Gewinn mitgenommen ${x.log.filter(l => l.why === 'gewinn').length}×`, JSON.stringify(s.Y));
  if (!off && lv === 'mid') console.log('  ', out.filter(l => l.t > Date.UTC(2023, 5, 1)).map(l => `${l.s} ${R.iso(l.t)} ${(l.g * 100).toFixed(0)} %`).join(' | '));
}
