// Was bringt ein Abend-Check für offene Trades? Einstiege aus der App-Strategie (Score ab 70, Stop 1,5 ATR, Ziel) auf Bitcoin 2018 bis Dez. 2026,
// danach einmal am Tag (20 Uhr UTC) verschiedene Regeln für Stop und Schließen. Ergebnis in R (nach 0,1 % Kosten je Seite).
const F = require('./fc.js'), fs = require('fs'); const { MR, daily, N, c, h, l } = F;
const H1 = fs.readFileSync('./data/btc_1h.csv', 'utf8').trim().split('\n').map(x => x.split(',').map(Number)).filter(r => r[0] >= Date.UTC(2017, 3, 1) / 1000).map(r => ({ t: r[0] * 1000, o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
const atrD = MR.atr(h, l, c, 14), months = MR.ltFromDaily(daily, daily[N - 1].t + 1), P = MR.ratePrep(daily, { months, crypto: true, pi: true, sym: 'BTC' }), rate = daily.map((_, i) => i >= 400 ? MR.rateAt(P, i, {}, true).total : null), e20 = MR.ema(c, 20);
const dIdx = new Map(daily.map((x, i) => [x.t, i])), idxH = new Map(H1.map((b, i) => [b.t, i]));
function entries(tfH, tsmul) {
  const k = tfH === 1 ? H1 : MR.resample(H1, tfH, 36e5).bars, meta = MR.meta('BTC');
  const pr = MR.btPrepare(k, { meta, baseMs: tfH * 36e5, htf: tfH === 1 ? [{ label: '4 Std.', m: 4 }, { label: 'Tag', m: 24 }] : [{ label: 'Tag', m: 6 }, { label: 'Woche', m: 42 }], start: 1000 });
  const out = []; for (const st of [{ entry: 'score', stop: 1.5, exit: 'target' }, { entry: 'score', stop: 3, exit: 'trail' }]) { const S = MR.cleanStrat(st); for (let i = pr.start; i < k.length - 1; i++) { const r = pr.rows[i]; if (!r || r.pause) continue; const e = k[i + 1].o, p = MR.plan(r.an, r.an.dir, { entry: e, stopAtr: S.stop, trail: S.exit === 'trail' }); if (!MR.entryCheck(r.an, r.total, S, 70, 1.5, p).ok) continue; out.push({ st: S.exit, dir: r.an.dir, t: k[i + 1].t, e, stop: p.stop, target: p.target, risk: p.risk, trail: S.exit === 'trail' ? 3 * r.an.ind.atr : 0 }); } }
  return out;
}
function sim(E, rule, o = {}) { // ein Trade nach dem anderen je Strategie
  const R = []; let busy = 0;
  for (const x of E) {
    if (x.t < busy) continue; let i = idxH.get(x.t); if (i == null) continue; let stop = x.stop, best = x.e, size = 1, r = 0, exit = null; const cost = 0.001 * 2 * x.e / x.risk;
    for (let j = i; j < H1.length; j++) {
      const b = H1[j], d = x.dir; let px = null;
      if (d === 1 ? b.l <= stop : b.h >= stop) px = d === 1 ? Math.min(b.o, stop) : Math.max(b.o, stop);
      else if (x.target != null && (d === 1 ? b.h >= x.target : b.l <= x.target)) px = x.target;
      if (px == null && j - i > 24 * 45) px = b.c;
      best = d === 1 ? Math.max(best, b.h) : Math.min(best, b.l);
      if (px == null && x.trail) stop = d === 1 ? Math.max(stop, b.h - x.trail) : Math.min(stop, b.l + x.trail);
      const hour = new Date(b.t).getUTCHours();
      if (px == null && hour === 19 && rule) { // Abend-Check zum Schluss der Kerze 19–20 Uhr UTC
        const dt = Math.floor(b.t / 864e5) * 864e5, di = dIdx.get(dt); if (di > 30) { const a = atrD[di - 1], rr = d * (b.c - x.e) / x.risk, act = rule({ d, p: b.c, e: x.e, risk: x.risk, r: rr, a, best, stop, di, rate: rate[di - 1], ema: e20[di - 1], hrs: j - i, c, h, l }) || {};
          if (act.stop != null) stop = d === 1 ? Math.max(stop, Math.min(act.stop, b.c * 0.9995)) : Math.min(stop, Math.max(act.stop, b.c * 1.0005));
          if (act.part && size === 1) { r += act.part * rr; size -= act.part; }
          if (act.close) px = b.c; }
      }
      if (px != null) { exit = px; r += size * d * (px - x.e) / x.risk; busy = b.t + 1; break; }
    }
    if (exit == null) break; R.push({ t: x.t, r: r - cost, dir: x.dir });
  }
  return R;
}
const stat = R => { const n = R.length, s = R.reduce((a, x) => a + x.r, 0); let cum = 0, pk = 0, dd = 0; for (const x of R) { cum += x.r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); } const gw = R.filter(x => x.r > 0).reduce((a, x) => a + x.r, 0), gl = -R.filter(x => x.r <= 0).reduce((a, x) => a + x.r, 0); return `${String(n).padStart(5)} Trades, Ø ${(s / n).toFixed(3)} R, Summe ${s.toFixed(0).padStart(5)} R, PF ${(gw / gl).toFixed(2)}, Treffer ${(R.filter(x => x.r > 0).length / n * 100).toFixed(0)} %, tiefste Serie −${dd.toFixed(0)} R`; };
const RULES = {
  'nichts tun': null,
  'Einstand ab +1 R': z => z.r >= 1 ? { stop: z.e } : null,
  'Einstand ab +2 R': z => z.r >= 2 ? { stop: z.e } : null,
  'Stop nachziehen: Bestkurs − 2 Tages-ATR': z => ({ stop: z.best - z.d * 2 * z.a }),
  'Stop nachziehen: Bestkurs − 3 Tages-ATR': z => ({ stop: z.best - z.d * 3 * z.a }),
  'Stop unter 2-Tages-Tief/-Hoch': z => ({ stop: z.d === 1 ? Math.min(z.l[z.di - 1], z.l[z.di - 2]) : Math.max(z.h[z.di - 1], z.h[z.di - 2]) }),
  'Halbe Position bei +1 R': z => z.r >= 1 ? { part: 0.5 } : null,
  'Schließen: Ampel dagegen': z => z.d * z.rate < -0.1 ? { close: true } : null,
  'Schließen: im Minus und Ampel dagegen': z => z.r < 0 && z.d * z.rate < -0.1 ? { close: true } : null,
  'Schließen: im Minus und EMA 20 dagegen': z => z.r < 0 && z.d * (z.p - z.ema) < 0 ? { close: true } : null,
  'Schließen: nach 3 Tagen unter +0,5 R': z => z.hrs > 72 && z.r < 0.5 ? { close: true } : null,
  'Jeden Abend alles schließen': z => ({ close: true })
};
for (const tfH of [1, 4]) for (const kind of ['target', 'trail']) {
  const E = entries(tfH).filter(x => x.st === kind); console.log(`\n=== ${tfH}-Std.-Signale, Ausstieg ${kind === 'target' ? 'festes Ziel' : 'nachgezogener Stop (3 ATR)'} · ${E.length} mögliche Einstiege`);
  for (const [nm, r] of Object.entries(RULES)) { const R = sim(E, r); const a = R.filter(x => x.t < Date.UTC(2022, 0, 1)), b = R.filter(x => x.t >= Date.UTC(2022, 0, 1)); console.log(nm.padEnd(40), stat(R), `| bis 2021 Ø ${(a.reduce((q, x) => q + x.r, 0) / a.length).toFixed(3)} · ab 2022 Ø ${(b.reduce((q, x) => q + x.r, 0) / b.length).toFixed(3)}`); }
}
