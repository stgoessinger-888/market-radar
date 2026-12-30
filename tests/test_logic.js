// Testet die reine Logik aus index.html mit erfundenen Kursreihen.
const fs = require('fs');
const dir = process.argv[2];
const html = fs.readFileSync(dir + '/index.html', 'utf8');
const logic = fs.readFileSync(dir + '/logic.js', 'utf8');
const MR = new Function(logic + '; return MR;')();
const app = html.match(/<script>\s*\{([\s\S]*?)\}\s*<\/script>/)[1];
new Function('return function(){' + app + '}'); // Syntaxprüfung der App
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

function series(n, drift, noise, seed = 1, start = 100) {
  let x = seed; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647 - 0.5;
  const out = []; let p = start;
  for (let i = 0; i < n; i++) {
    const o = p; p = p * (1 + drift + noise * rnd());
    const h = Math.max(o, p) * (1 + Math.abs(rnd()) * noise), l = Math.min(o, p) * (1 - Math.abs(rnd()) * noise);
    out.push({ t: Date.UTC(2026, 11, 1) + i * 3600e3, o, h, l, c: p, v: 1000 * (1 + rnd() * 0.3) });
  }
  return out;
}

// Indikatoren gegen bekannte Werte
const e = MR.ema([1, 2, 3, 4, 5, 6], 3);
ok(e[2] === 2 && Math.abs(e[3] - 3) < 1e-9 && Math.abs(e[5] - 5) < 1e-9, 'EMA auf linearer Reihe');
ok(MR.sma([1, 2, 3, 4], 2)[3] === 3.5, 'SMA');
const rUp = MR.rsi(Array.from({ length: 30 }, (_, i) => i));
ok(rUp[29] === 100, 'RSI = 100 bei nur steigenden Kursen');

const now = Date.UTC(2026, 11, 21, 16, 30);
const evs = MR.events();
const quiet = MR.macro(evs, now);
ok(quiet.score === 100 && !quiet.block, 'Kein US-Termin am 21.12. → Makro 100');
ok(quiet.next && quiet.next.type === 'nfp' && new Date(quiet.next.t).toISOString() === '2027-01-08T13:30:00.000Z', 'Nächster Termin NFP 8.1. 13:30 UTC (14:30 Wien)');
const cpiMay = evs.find(x => x.id === 'cpi2027-05-12');
ok(new Date(cpiMay.t).toISOString() === '2027-05-12T12:30:00.000Z', 'CPI im Mai mit US-Sommerzeit 12:30 UTC');
const fomcNov = evs.find(x => x.id === 'fomc2027-11-17');
ok(new Date(fomcNov.t).toISOString() === '2027-11-17T19:00:00.000Z', 'Fed November nach Zeitumstellung 19:00 UTC');
const nearCpi = MR.macro(evs, Date.UTC(2027, 0, 13, 12, 30));
ok(nearCpi.block && nearCpi.score === 10, '1 Std. vor CPI → Sperre');
const dayBefore = MR.macro(evs, Date.UTC(2027, 0, 12, 18, 0));
ok(!dayBefore.block && dayBefore.score === 40, '19 Std. vor CPI → 40');

const news0 = { sent: 0, pos: 0, neg: 0, n: 0, rel: 0 };
const btc = MR.meta('BTC');
const up = MR.analyze(series(500, 0.002, 0.01, 7));
const dn = MR.analyze(series(500, -0.002, 0.01, 7));
const flat = MR.analyze(series(500, 0, 0.01, 3));
console.log('  Bias auf/ab/seitwärts:', up.bias, dn.bias, flat.bias, '| Technik:', up.tech, dn.tech, flat.tech);
ok(up.dir === 1 && up.bias >= 50, 'Aufwärtstrend erkannt');
ok(dn.dir === -1 && dn.bias <= -50, 'Abwärtstrend erkannt');

const ctx = (an, extra = {}) => MR.decide(an, { meta: btc, news: news0, macro: quiet, fg: 50, pos: 'none', thr: 70, now, ...extra });
const dUp = ctx(up), dDn = ctx(dn), dFlat = ctx(flat);
console.log('  Score auf/ab/seitwärts:', dUp.total, dDn.total, dFlat.total, '|', dUp.action.code, dDn.action.code, dFlat.action.code);
ok(['long', 'wait'].includes(dUp.action.code), 'Aufwärts → Long prüfen oder Abwarten');
ok(['short', 'wait'].includes(dDn.action.code), 'Abwärts → Short prüfen oder Abwarten');
ok(['wait', 'pause'].includes(dFlat.action.code), 'Seitwärts → kein Einstieg');
ok(ctx(up, { macro: nearCpi }).action.code === 'pause', 'Vor CPI → Heute nicht traden');
ok(ctx(up, { pos: 'long' }).action.code === 'hold', 'Long-Position im Aufwärtstrend → Halten');
ok(ctx(dn, { pos: 'long' }).action.code === 'exit', 'Long-Position im Abwärtstrend → Ausstieg prüfen');
ok(ctx(dn, { pos: 'short' }).action.code === 'hold', 'Short-Position im Abwärtstrend → Halten');
ok(Math.abs(dUp.parts.reduce((a, p) => a + p.pts, 0) - dUp.total) < 0.51, 'Teilpunkte ergeben Gesamt-Score');
ok(MR.decide({ error: 'x' }, {}).action.code === 'nodata', 'Fehlende Daten → Keine Daten');
ok(MR.analyze(series(30, 0, 0.01)).error, 'Zu kurze Reihe → Fehlermeldung');

// Stimmung
ok(MR.sentiment('Bitcoin slips below $46k after $900M in weekly ETF outflows') === -1, 'Negativ-Meldung erkannt');
ok(MR.sentiment('Strategy triples Bitcoin buying as ETF inflows surge') === 1, 'Positiv-Meldung erkannt');
ok(MR.sentiment('Bitcoin-Kurs steigt auf neues Allzeithoch') === 1, 'Deutsche Positiv-Meldung erkannt');
ok(MR.sentiment('Coinbase partners again against the odds') === 0, 'Kein Fehltreffer bei "again/against"');
const items = [{ title: 'Bitcoin rally', desc: '', t: now - 3600e3, s: 1 }, { title: 'Solana hack', desc: '', t: now - 3600e3, s: -1 }];
const nb = MR.newsFor(items, btc, now);
ok(nb.n === 1 && nb.rel === 1 && nb.sent > 0, 'Bitcoin-Meldung zählt, Solana-Meldung betrifft Bitcoin nicht');
ok(MR.newsFor(items, MR.meta('PAXG'), now).n === 0, 'Gold ignoriert reine Krypto-Meldungen');

// ADX
const kUp = series(300, 0.003, 0.004, 5), kFlat = series(300, 0, 0.01, 9);
const adxUp = MR.adx(kUp.map(x => x.h), kUp.map(x => x.l), kUp.map(x => x.c)), adxFlat = MR.adx(kFlat.map(x => x.h), kFlat.map(x => x.l), kFlat.map(x => x.c));
console.log('  ADX Trend/seitwärts:', adxUp.adx.at(-1).toFixed(1), adxFlat.adx.at(-1).toFixed(1));
ok(adxUp.adx.at(-1) > 25 && adxUp.pdi.at(-1) > adxUp.mdi.at(-1), 'ADX erkennt starken Aufwärtstrend');
ok(adxFlat.adx.at(-1) < adxUp.adx.at(-1), 'ADX seitwärts niedriger als im Trend');

// Mehrere Zeitrahmen
const upAgree = MR.analyze(series(500, 0.002, 0.01, 7), { htf: [{ label: '4 Std.', dir: 1, bias: 60 }, { label: 'Tag', dir: 1, bias: 50 }], label: '1 Std.' });
const upAgainst = MR.analyze(series(500, 0.002, 0.01, 7), { htf: [{ label: '4 Std.', dir: -1, bias: -60 }, { label: 'Tag', dir: -1, bias: -50 }], label: '1 Std.' });
console.log('  Technik bestätigt/dagegen:', upAgree.tech, upAgainst.tech, '|', upAgainst.adj.join(', '));
ok(upAgree.tech - upAgainst.tech === 40, 'Höhere Zeitrahmen: +5 je Bestätigung, −15 je Gegenrichtung');
ok(upAgree.mtfAll.length === 3 && upAgree.mtfAll[0].label === '1 Std.', 'Trendübersicht hat alle Zeitrahmen');

// Trade-Planer
const fake = { ind: { price: 100, atr: 2, res: [100.2, 104, 110], sup: [99.9, 96, 90] } };
const pL = MR.plan(fake, 1);
ok(pL.stop === 97 && pL.target === 104 && Math.abs(pL.crv - 4 / 3) < 1e-9, 'Long: Stop 1,5×ATR, Ziel nächster Widerstand (zu nahe Marke übersprungen)');
const pS = MR.plan(fake, -1);
ok(pS.stop === 103 && pS.target === 96, 'Short: Stop darüber, Ziel nächste Unterstützung');
const pNo = MR.plan({ ind: { price: 100, atr: 2, res: [], sup: [] } }, 1);
ok(pNo.target === 106 && pNo.auto === 'r2' && pNo.crv === 2, 'Kein Widerstand → Ziel 2× Risiko');
ok(!MR.plan(fake, 1, { stop: 101 }).valid, 'Stop über Einstieg bei Long → ungültig');
const z1 = MR.size(pL, { account: 1000, riskPct: 1, lev: 1 });
ok(Math.abs(z1.qty - 10 / 3) < 1e-9 && Math.abs(z1.riskAmt - 10) < 1e-9 && z1.liq === null && !z1.tooBig, 'Positionsgröße: 10 € Risiko / 3 Abstand');
const z2 = MR.size(MR.plan(fake, 1, { stop: 99.5 }), { account: 1000, riskPct: 2, lev: 1 });
ok(z2.tooBig, 'Zu enger Stop ohne Hebel → größer als Konto');
const z3 = MR.size(MR.plan(fake, 1, { stop: 80 }), { account: 1000, riskPct: 1, lev: 10 });
ok(Math.abs(z3.liq - 90.5) < 1e-9 && z3.stopBeyondLiq, 'Hebel 10×: Liquidation ~90,5, Stop 80 dahinter erkannt');

// CRV im Signal
const longCtx = { meta: btc, news: news0, macro: quiet, fg: 50, pos: 'none', thr: 50, now };
const anTight = Object.assign({}, up, { ind: Object.assign({}, up.ind, { res: [up.ind.price + up.ind.atr * 0.5] }) });
ok(MR.decide(anTight, { ...longCtx, minCrv: 1.5 }).action.code === 'wait', 'Widerstand zu nah → Abwarten statt Long');
ok(MR.decide(up, { ...longCtx, minCrv: 1.5 }).action.code === 'long', 'Genug Platz → Long prüfen');

// Stichwort-Fehltreffer
ok(MR.sentiment('Bank of America opens bitcoin desk for clients') === 0, '"ban" trifft nicht "Bank"');
ok(MR.sentiment('India bans crypto exchanges') === -1, '"bans" wird erkannt');
ok(MR.sentiment('Fed bulletin on payments') === 0, '"bull" trifft nicht "bulletin"');
ok(MR.sentiment('Haltung der EZB bleibt unverändert') === 0, '"halt" trifft nicht "Haltung"');
const eth = MR.meta('ETH');
ok(MR.newsFor([{ title: 'AI ethics debate continues', desc: '', t: now, s: 0 }], eth, now).rel === 0, '"eth" trifft nicht "ethics"');
ok(MR.newsFor([{ title: 'ETH ETF inflows rise', desc: '', t: now, s: 1 }], eth, now).rel === 1, '"ETH" als Wort erkannt');
ok(MR.newsFor([{ title: 'Goldman Sachs report', desc: '', t: now, s: 0 }], MR.meta('PAXG'), now).n === 0, '"gold" trifft nicht "Goldman"');

// Nachrichten wie in der ChatGPT-Version
ok(MR.sentiment('Will Bitcoin rally to $60k?') === 0, 'Frage zählt neutral');
ok(MR.sentiment('Bitcoin steigt nicht über 50.000') === 0, 'Verneinung zählt neutral');
ok(MR.severe('Exchange XY hacked, withdrawals suspended'), 'Hack erkannt');
ok(!MR.severe('Could exchange XY be hacked?'), 'Hack als Frage keine Warnung');
const nItems = [
  { title: 'Bitcoin rally continues', desc: '', t: now - 3600e3, s: 1, link: 'a', src: 'X' },
  { title: 'Bitcoin rally continues', desc: '', t: now - 3500e3, s: 1, link: 'b', src: 'Y' },
  { title: 'Lufthansa-Streik legt Flughäfen lahm', desc: '', t: now - 3600e3, s: -1, link: 'c', src: 'Z' },
  { title: 'Solana network outage, prices drop', desc: '', t: now - 3600e3, s: -1, link: 'd', src: 'Z' },
  { title: 'Fed signals rate cut in January', desc: '', t: now - 3600e3, s: 1, link: 'e', src: 'Z' }
];
const nb2 = MR.newsFor(nItems, btc, now);
ok(nb2.n === 2 && nb2.rel === 1 && nb2.pos === 1, 'Doppelte, fremde Coins und Themenfremdes werden aussortiert; Fed-Meldung zählt neutral');
const hackItems = [{ title: 'Major crypto exchange hacked, withdrawals suspended', desc: '', t: now - 3600e3, s: -1, link: 'h', src: 'X' }];
const hackNews = MR.newsFor(hackItems, btc, now);
ok(hackNews.warn && MR.decide(up, { ...{ meta: btc, macro: quiet, fg: 50, pos: 'none', thr: 50, minCrv: 1, now }, news: hackNews }).action.code === 'pause', 'Risikomeldung → Heute nicht traden');

// evalAt entspricht analyze
const kk = series(400, 0.001, 0.01, 11);
const viaSeries = MR.evalAt(MR.series(kk), 299), direct = MR.analyze(kk.slice(0, 300));
ok(viaSeries.bias === direct.bias && viaSeries.tech === direct.tech && Math.abs(viaSeries.ind.rsi - direct.ind.rsi) < 1e-9, 'Bewertung an Kerze i ist identisch mit Analyse der Kerzen bis i');

// Backtest
const fgMap = {};
const kb = series(3000, 0.0004, 0.012, 21).map((x, i) => ({ ...x, t: Date.UTC(2025, 0, 1) + i * 3600e3 }));
const bo = { meta: btc, baseMs: 3600e3, htf: [{ m: 4, label: '4 Std.' }, { m: 24, label: 'Tag' }], fg: fgMap, thr: 60, minCrv: 1.5, maxHold: 72 };
const t0 = Date.now(); const bt = MR.backtest(kb, bo); const ms = Date.now() - t0;
console.log('  Backtest:', bt.stats.n, 'Trades,', bt.stats.win && bt.stats.win.toFixed(0) + ' % Treffer,', bt.stats.sumR.toFixed(1), 'R,', ms, 'ms für', kb.length, 'Kerzen');
ok(bt.stats.n > 0 && bt.trades.every(t => isFinite(t.r) && t.hold >= 1), 'Backtest liefert Trades mit Ergebnis');
ok(bt.trades.every((t, i) => i === 0 || t.t >= bt.trades[i - 1].tOut), 'Nie zwei Trades gleichzeitig');
ok(bt.trades.every(t => t.why !== 'stop' || t.r < 0.05), 'Stop-Ausstiege sind Verluste');
const cut = 2000, early = MR.backtest(kb.slice(0, cut), bo).trades.filter(t => t.tOut < kb[cut - 80].t);
const full = bt.trades.filter(t => t.tOut < kb[cut - 80].t);
ok(early.length === full.length && early.every((t, i) => t.t === full[i].t && Math.abs(t.r - full[i].r) < 1e-9), 'Kein Blick in die Zukunft: spätere Kerzen ändern frühere Trades nicht');
const rs = MR.resample(kb.slice(0, 48), 24, 3600e3);
ok(rs.bars.length === 2 && rs.end[0] === 23 && rs.bars[0].h === Math.max(...kb.slice(0, 24).map(x => x.h)), 'Zusammenfassen zu Tageskerzen');
ok(ms < 8000, 'Backtest schnell genug');

// Signal-Protokoll
const T0 = Date.UTC(2026, 11, 1), bar = (i, o, h, l, c) => ({ t: T0 + i * 3600e3, o, h, l, c, v: 1 });
const sigE = { t: T0, dir: 1, entry: 100, stop: 97, target: 106, status: 'offen', m24: null };
const hitT = MR.signalCheck(sigE, [bar(0, 100, 101, 99, 100), bar(1, 100, 104, 99, 103), bar(2, 103, 107, 102, 106)], T0 + 5 * 3600e3, 72 * 3600e3);
ok(hitT.status === 'ziel' && hitT.r === 2, 'Protokoll: Ziel erreicht = +2 R');
const hitS = MR.signalCheck(sigE, [bar(0, 100, 101, 96, 98)], T0 + 2 * 3600e3, 72 * 3600e3);
ok(hitS.status === 'stop' && hitS.r === -1, 'Protokoll: Stop erreicht = −1 R');
const both = MR.signalCheck(sigE, [bar(0, 100, 107, 96, 100)], T0 + 2 * 3600e3, 72 * 3600e3);
ok(both.status === 'stop', 'Protokoll: Stop und Ziel in einer Kerze → vorsichtig als Stop');
const ks24 = Array.from({ length: 30 }, (_, i) => bar(i, 100, 101, 99.5, 100 + i * 0.1));
const late = MR.signalCheck(sigE, ks24, T0 + 80 * 3600e3, 72 * 3600e3);
ok(late.status === 'zeit' && Math.abs(late.m24 - 2.4) < 1e-9, 'Protokoll: Zeitablauf und Ergebnis nach 24 Std.');

// Strategie-Regeln
const okCtx = { meta: btc, news: news0, macro: quiet, fg: 50, pos: 'none', thr: 50, minCrv: 1, now };
ok(MR.decide(dn, { ...okCtx, strat: { side: 'long' } }).action.code === 'wait' && /nur Long/.test(MR.decide(dn, { ...okCtx, strat: { side: 'long' } }).action.text), 'Nur-Long: Short-Signal wird zu Abwarten');
const upNoPb = { ...up, ind: { ...up.ind, pb: 0 } }, upPb = { ...up, ind: { ...up.ind, pb: 1 } };
ok(MR.decide(upNoPb, { ...okCtx, strat: { entry: 'pullback' } }).action.code === 'wait', 'Rücksetzer-Einstieg: ohne Rücksetzer abwarten');
ok(MR.decide(upPb, { ...okCtx, strat: { entry: 'pullback', exit: 'trail' } }).action.code === 'long', 'Rücksetzer-Einstieg: mit Rücksetzer Long prüfen');
const trailPlan = MR.decide(upPb, { ...okCtx, strat: { entry: 'pullback', exit: 'trail', stop: 3 } }).plan;
ok(trailPlan.target === null && trailPlan.trail === 3 && Math.abs(trailPlan.risk - 3 * up.ind.atr) < 1e-9, 'Nachgezogener Stop: kein festes Ziel, Stop 3× ATR');
ok(MR.decide({ ...up, htfTop: -1, htfTopLabel: 'Tag' }, { ...okCtx, strat: { trend: true } }).action.code === 'wait', 'Trendfilter: gegen den Tagestrend abwarten');
ok(MR.decide({ ...up, ind: { ...up.ind, adx: 12 } }, { ...okCtx, strat: { adx: 20 } }).action.code === 'wait', 'ADX-Filter: schwacher Trend abwarten');
const sigT = { t: T0, dir: 1, entry: 100, stop: 97, stop0: 97, trail: 1.5, atr: 2, target: null, status: 'offen', m24: null };
const tr1 = MR.signalCheck(sigT, [bar(0, 100, 104, 99.5, 103), bar(1, 103, 108, 102, 107), bar(2, 107, 107.5, 104.5, 105)], T0 + 5 * 3600e3, 72 * 3600e3);
ok(tr1.status === 'trail' && Math.abs(tr1.r - (105 - 100) / 3) < 1e-9, 'Protokoll: nachgezogener Stop sichert Gewinn (+1,67 R)');

// Labor
const kL = series(2400, 0.0003, 0.012, 31).map((x, i) => ({ ...x, t: Date.UTC(2025, 0, 1) + i * 144e5 }));
const lo = { meta: btc, baseMs: 144e5, htf: [{ m: 6, label: 'Tag' }, { m: 42, label: 'Woche' }], fg: {}, thr: 60, minCrv: 1.5, maxHold: 42, start: 300 };
let t1 = Date.now(); const P = MR.btPrepare(kL, lo); const tPrep = Date.now() - t1;
t1 = Date.now(); const lab = MR.labRun([{ sym: 'BTC', P }, { sym: 'ETH', P }], { ...lo, tSplit: kL[1350].t }); const tLab = Date.now() - t1;
console.log('  Labor: Vorbereitung', tPrep, 'ms, 96 Varianten × 2 Werte', tLab, 'ms');
ok(lab.length === 96 && lab.every(v => v.is && v.oos && v.per.length === 2), 'Labor rechnet 96 Varianten mit Such- und Prüfzeitraum');
const std = lab.find(v => v.strat.entry === 'score' && v.strat.stop === 1.5 && v.strat.exit === 'target' && !v.strat.trend && !v.strat.adx && v.strat.side === 'both');
const direct2 = MR.backtest(kL, { ...lo });
ok(std.all.n === 2 * direct2.stats.n, 'Standard-Variante im Labor = normaler Backtest');
ok(MR.labRank(lab, 1).length > 0, 'Rangliste nach Suchzeitraum');

// Spot-Modus
const spotCtx = { ...okCtx, spot: true };
ok(MR.decide(up, spotCtx).action.label === 'Kauf prüfen', 'Spot: Kaufsignal heißt „Kauf prüfen“');
ok(MR.decide(dn, spotCtx).action.code === 'wait' && /Im Spot nicht kaufen/.test(MR.decide(dn, spotCtx).action.text), 'Spot: Abwärtstrend wird zu „nicht kaufen“');
ok(MR.decide(dn, { ...spotCtx, pos: 'short' }).action.code !== 'hold', 'Spot: Short-Position wird ignoriert');
ok(MR.decide(dn, { ...spotCtx, pos: 'long' }).action.label === 'Verkauf prüfen', 'Spot: gekaufter Wert im Abwärtstrend → „Verkauf prüfen“');
ok(MR.labVariants(true).length === 48 && MR.labVariants(true).every(v => v.side === 'long') && MR.labVariants().length === 96, 'Labor im Spot-Modus: nur 48 Kauf-Varianten');
ok(MR.isMeme('DOGE') && MR.isMeme('1000PEPE') && MR.isMeme('shib') && !MR.isMeme('BTC') && !MR.isMeme('LINK'), 'Meme-Coins werden erkannt');

// Langfristig: Trendregel auf Monatsbasis
const mon = (vals, y = 2020) => vals.map((p, i) => ({ t: Date.UTC(y, i, 1), p, done: true }));
const rising = mon(Array.from({ length: 30 }, (_, i) => 100 + i * 5));
let ls = MR.ltState(rising);
ok(ls.trend === 1 && !ls.flip && ls.since >= 19 && Math.abs(ls.s10 - (100 + 24.5 * 5)) < 1e-9, 'Trendregel: Aufwärtstrend und 10-Monats-Linie richtig');
const turned = mon([...Array.from({ length: 20 }, (_, i) => 100 + i * 5), 150]);
ls = MR.ltState(turned);
ok(ls.trend === -1 && ls.flip && ls.since === 1 && MR.ltAdvice(ls).label === 'Neu: Abwärtstrend', 'Trendregel: Monatsschluss unter der Linie → neu Abwärtstrend');
ok(MR.ltAdvice(MR.ltState(turned, 200)).code === 'turn', 'Kurs jetzt wieder über der Linie → „Dreht vielleicht“');
ok(MR.ltState(mon([1, 2, 3])).error, 'Zu wenig Monate → keine Aussage');
const partial = [...rising, { t: Date.UTC(2022, 6, 1), p: 50, h: 300, done: false }];
ls = MR.ltState(partial);
ok(ls.close === rising[29].p && ls.price === 50 && ls.liveSide === -1 && ls.ath === 300 && MR.ltAdvice(ls).code === 'warn', 'Laufender Monat zählt nur als „Trend wackelt“, nicht als Entscheidung');
// Zusammenfassung von Tageskerzen und Weltbank-Anschluss
const dk = []; for (let d = 0; d < 70; d++) dk.push({ t: Date.UTC(2026, 0, 1) + d * 864e5, o: 1, h: 2 + d, l: 0.5, c: 1 + d });
const fm = MR.ltFromDaily(dk, Date.UTC(2026, 2, 12));
ok(fm.length === 3 && fm[0].p === 31 && fm[0].h === 32 && fm[0].done && !fm[2].done, 'Tageskerzen zu Monaten (Schlusskurs und Hoch)');
const mg = MR.ltMerge({ start: '2025-10', p: [1, 2, 3, 4] }, [{ t: Date.UTC(2025, 11, 1), p: 9, done: true }]);
ok(mg.length === 3 && mg[1].p === 2 && mg[2].p === 9, 'Weltbank-Monate nur vor dem ersten Binance-Monat');
// Simulation: Sparplan zahlt jeden Monat ein, Trendregel steigt bei Abwärtstrend aus
const crash = mon([...Array.from({ length: 24 }, (_, i) => 100 + i * 4), ...Array.from({ length: 12 }, (_, i) => 190 - i * 10), ...Array.from({ length: 12 }, (_, i) => 80 + i * 8)]);
const sd = MR.ltSim(crash, 'dca', 9), stt = MR.ltSim(crash, 'trend', 9), sm = MR.ltSim(crash, 'mix', 9);
ok(sd.inv === 100 * (crash.length - 9) && sd.trades === crash.length - 9, 'Sparplan: jeden Monat 100 eingezahlt und gekauft');
ok(stt.dd < sd.dd && sm.dd < sd.dd && sm.dd > stt.dd, `Trendregel dämpft den Absturz (Rückgang ${Math.round(stt.dd * 100)} % statt ${Math.round(sd.dd * 100)} %), Mischung dazwischen`);
ok(Math.abs(sm.end - (MR.ltSim(crash, 'dca', 9).end + stt.end) / 2) < 1e-6, 'Mischung = halber Sparplan + halbe Trendregel');
const flatM = mon(Array.from({ length: 40 }, () => 100)), sf = MR.ltSim(flatM, 'dca', 9);
ok(Math.abs(sf.mult - 0.999) < 1e-9 && Math.abs(sf.irr) < 0.01, 'Gleichbleibender Kurs: nur Gebühren weg, Rendite etwa 0');
ok(MR.ltCompare(crash).map(r => r.label).join() === 'Ganze Zeit,3 Jahre', 'Vergleichszeiträume nur, wenn genug Monate da sind');
// Monatsplan
const upI = { st: { trend: 1, flip: false }, price: 100 }, dnI = { st: { trend: -1, flip: true }, price: 50 };
let sp = MR.spotPlan({ amt: 300, method: 'dca', w: { BTC: 2, SOL: 1 }, res: 0 }, { BTC: upI, SOL: dnI });
ok(Math.abs(sp.rows[0].buy - 200) < 1e-9 && Math.abs(sp.rows[1].buy - 100) < 1e-9 && sp.resAfter === 0, 'Sparplan: Betrag nach Anteilen aufgeteilt');
sp = MR.spotPlan({ amt: 300, method: 'trend', w: { BTC: 2, SOL: 1 }, qty: { SOL: 3 }, res: 90 }, { BTC: upI, SOL: dnI });
ok(Math.abs(sp.rows[0].buy - 290) < 1e-9 && sp.rows[1].buy === 0 && sp.rows[1].sell === 3 && Math.abs(sp.resAfter - 100) < 1e-9 && Math.abs(sp.rows[0].buyQty - 2.9) < 1e-9, 'Trendregel: nur Aufwärtstrend kaufen (mit Reserve), sonst zurücklegen und verkaufen');
sp = MR.spotPlan({ amt: 300, method: 'mix', w: { BTC: 2, SOL: 1 }, qty: { SOL: 4 }, res: 0 }, { BTC: upI, SOL: dnI });
ok(sp.rows[1].buy === 50 && sp.rows[1].toRes === 50 && sp.rows[1].sell === 2 && Math.abs(sp.depot - 200) < 1e-9, 'Mischung: halb kaufen, halb zurücklegen; beim Trendwechsel halben Bestand verkaufen');
sp = MR.spotPlan({ amt: 100, method: 'trend', w: { BTC: 1 }, res: 0 }, {});
ok(sp.rows[0].toRes === 100 && /Keine Kursdaten/.test(sp.rows[0].why), 'Ohne Kursdaten wird nichts gekauft');
const cs = MR.cleanSpot({ on: 1, amt: -5, method: 'x', w: { BTC: 150, DOGE: 50 }, qty: { ETH: 'abc', GOLD: 2 } });
ok(cs.on === true && cs.amt === 0 && cs.method === 'mix' && cs.w.BTC === 100 && !('DOGE' in cs.w) && cs.pf.some(e => e.sym === 'GOLD' && e.qty === 2) && !('GOLD' in cs.qty) && !('ETH' in cs.qty), 'Spot-Einstellungen werden bereinigt (Gold bleibt im Portfolio)');

// Ampel, „Heute“ und Portfolio
const stUp = { trend: 1, liveSide: 1, flip: false, s10: 100, price: 120, maxDD: 0.7 }, stWob = { ...stUp, liveSide: -1, price: 95 }, stDn = { trend: -1, liveSide: -1, flip: false, s10: 100, price: 80, maxDD: 0.5 }, stTurn = { ...stDn, liveSide: 1, price: 105 };
ok(MR.spotLight(stUp).c === 'green' && MR.spotLight(stWob).c === 'yellow' && MR.spotLight(stTurn).c === 'yellow' && MR.spotLight(stDn).c === 'red' && MR.spotLight(null).c === 'grey', 'Ampel: grün, gelb, gelb, rot, grau');
const ev = { name: 'US-Inflation (CPI)', t: now + 2 * 3600e3 };
ok(MR.spotLight(stUp, { block: ev, now }).reason === 'block' && MR.spotLight(stDn, { block: ev, now }).c === 'red', 'Termin heute: Grün wird Gelb, Rot bleibt Rot');
const inf = { BTC: { st: stUp, price: 120 }, ETH: { st: stDn, price: 80 }, SOL: { st: stWob, price: 95 } };
const cfgT = { amt: 300, method: 'trend', w: { BTC: 1, ETH: 1, SOL: 1 }, res: 0 };
let T = MR.spotToday(cfgT, inf, { now });
ok(T.c === 'yellow' && T.title === 'Teilweise kaufen' && T.rows[0].now === 100 && T.rows[1].now === 0 && T.rows[1].toRes === 100 && T.rows[2].now === 0 && T.rows[2].wait === 100, 'Heute (Trendregel): grün kaufen, rot zurücklegen, wackelnd warten');
T = MR.spotToday({ ...cfgT, w: { ETH: 1 } }, inf, { now });
ok(T.c === 'red' && T.title === 'Nein, heute nichts kaufen', 'Heute: nur Abwärtstrend → Nein');
T = MR.spotToday({ ...cfgT, w: { BTC: 1 } }, inf, { now });
ok(T.c === 'green' && T.title === 'Ja, heute kaufen' && Math.abs(T.rows[0].nowQty - 2.5) < 1e-9, 'Heute: nur Aufwärtstrend → Ja, mit Menge');
T = MR.spotToday({ ...cfgT, w: { BTC: 1 } }, inf, { now, block: ev });
ok(T.c === 'yellow' && T.title === 'Heute noch warten' && T.blocked && /CPI/.test(T.rows[0].cond), 'Heute: wichtiger Termin → warten');
T = MR.spotToday({ ...cfgT, method: 'mix', w: { ETH: 1 } }, inf, { now });
ok(T.c === 'yellow' && T.title === 'Nur einen Teil kaufen' && T.rows[0].now === 150, 'Mischung im Abwärtstrend: nur die Hälfte, Ampel Gelb statt Grün');
T = MR.spotToday({ ...cfgT, method: 'dca', w: { ETH: 1 } }, inf, { now });
ok(T.c === 'yellow' && T.title === 'Ja, Sparplan kaufen' && T.rows[0].now === 300, 'Sparplan im Abwärtstrend: kauft trotzdem, Ampel Gelb');
T = MR.spotToday({ ...cfgT, w: { BTC: 1 } }, inf, { now, done: true });
ok(T.c === 'done' && T.now === 0, 'Erledigt: diesen Monat nichts mehr');
ok(MR.normSym('Bitcoin (BTC)') === 'BTC' && MR.normSym('eth') === 'ETH' && MR.normSym('Silber') === 'SILVER' && MR.normSym('paxg') === 'GOLD' && MR.normSym('SOLUSDT') === 'SOL' && MR.normSym('Chainlink') === 'LINK', 'Eingaben werden erkannt (Name, Kürzel, Paar)');
const pfc = MR.cleanPf([{ sym: 'btc', qty: 1, avg: 100 }, { sym: 'BTC', qty: 1, avg: 200 }, { sym: 'eth', qty: 0 }, { sym: 'Gold', qty: 2 }]);
ok(pfc.length === 2 && pfc[0].qty === 2 && pfc[0].avg === 150 && pfc[1].sym === 'GOLD', 'Portfolio: gleiche Werte zusammengefasst, Durchschnittspreis');
const pv = MR.pfView({ method: 'trend', w: { BTC: 1, ETH: 1 }, pf: [{ sym: 'BTC', qty: 1, avg: 100 }, { sym: 'ETH', qty: 5, avg: 100 }, { sym: 'DOGE', qty: 100, avg: 0 }], res: 100 }, { ...inf, DOGE: { st: stUp, price: 1 } });
const byP = Object.fromEntries(pv.items.map(x => [x.sym, x]));
ok(pv.inv === 620 && pv.total === 720 && Math.abs(pv.plAbs - (20 - 100)) < 1e-9 && pv.pl === -80 / 600, 'Portfolio: Wert, Gewinn und Verlust richtig');
ok(byP.BTC.advice.c === 'green' && byP.ETH.advice.c === 'red' && byP.ETH.advice.sell === 1 && /Minus/.test(byP.ETH.advice.text) && byP.DOGE.advice.c === 'yellow' && /Meme/.test(byP.DOGE.advice.text), 'Portfolio-Ampel: halten, verkaufen prüfen, Meme-Coin gelb');
ok(pv.todo[0].c === 'red' && /Ethereum/.test(pv.todo[0].text), 'To-do: Rot zuerst');
ok(Math.abs(pv.worst - (120 * 0.7 + 400 * 0.5 + 100 * 0.7)) < 1e-9, 'Schlimmster Fall aus den bisherigen Abstürzen');
ok(MR.pfView({ method: 'mix', w: {}, pf: [{ sym: 'ETH', qty: 1 }] }, inf).items[0].advice.sell === 0.5 && MR.pfView({ method: 'dca', w: {}, pf: [{ sym: 'ETH', qty: 1 }] }, inf).items[0].advice.c === 'yellow', 'Mischung: Hälfte verkaufen; Sparplan: halten');

// Indikator-Ampel
const dayBars = (n, f) => Array.from({ length: n }, (_, i) => { const c = f(i), o = f(i - 1); return { t: Date.UTC(2023, 0, 1) + i * 864e5, o, h: Math.max(o, c) * 1.01, l: Math.min(o, c) * 0.99, c, v: 1 }; });
const upK = dayBars(900, i => 100 * Math.exp(i * 0.002) * (1 + 0.03 * Math.sin(i / 9))), dnK = dayBars(900, i => 100 * Math.exp(-i * 0.002) * (1 + 0.03 * Math.sin(i / 9)));
const Pu = MR.ratePrep(upK, { months: MR.ltFromDaily(upK, upK[899].t), crypto: false }), Pd = MR.ratePrep(dnK, { months: MR.ltFromDaily(dnK, dnK[899].t), crypto: false });
const Ru = MR.rateAt(Pu, 899), Rd = MR.rateAt(Pd, 899);
console.log('  Ampel steigend:', Ru.verdict.label, MR.de(Ru.total, 2), '| fallend:', Rd.verdict.label, MR.de(Rd.total, 2));
ok(Ru.total > 0.1 && Rd.total < -0.1 && Ru.groups[0].score > 0.5 && Rd.groups[0].score < -0.5, 'Ampel: steigender Markt Kaufen, fallender Verkaufen');
ok(Ru.buy + Ru.neutral + Ru.sell === Ru.groups.reduce((a, g) => a + g.n, 0) && Ru.groups[0].items.length === 8 && Ru.groups[1].items.length === 9, 'Ampel: alle Indikatoren gezählt (8 Trend, 9 Schwung)');
const fastU = MR.rateAt(Pu, 899, {}, true);
ok(Math.abs(fastU.total - Ru.total) < 1e-12 && fastU.buy === Ru.buy && fastU.verdict.code === Ru.verdict.code, 'Schnelle Bewertung = volle Bewertung');
ok(['sbuy', 'buy', 'neutral', 'sell', 'ssell'].join() === [0.6, 0.2, 0, -0.2, -0.6].map(x => MR.verdictOf(x).code).join(), 'Stufen wie bei TradingView (±0,1 und ±0,5)');
// gleitendes Maximum und Rang
const rk = MR.rankPct([5, 1, 4, 2, 3, 6, 0], 1, 2);
ok(JSON.stringify(rk) === JSON.stringify([null, 0, 0.5, 0.5, 0.5, 1, 0]), 'Rang im gleitenden Fenster');
const st0 = MR.stoch([1, 3, 2, 5, 4, 1, 0, 2].map(x => x + 1), [1, 3, 2, 5, 4, 1, 0, 2].map(x => x), [1, 3, 2, 5, 4, 1, 0, 2].map(x => x + 0.5), 3, 1, 1);
ok(Math.abs(st0.k[2] - (2.5 - 1) / (4 - 1) * 100) < 1e-9, 'Stochastik mit gleitendem Hoch/Tief');
// Zustand der Regel: Neutral ändert nichts
const flip = dayBars(900, i => i < 600 ? 100 * Math.exp(i * 0.002) : 100 * Math.exp(600 * 0.002) * Math.exp(-(i - 600) * 0.004));
const Pf = MR.ratePrep(flip, { months: MR.ltFromDaily(flip, flip[899].t), crypto: false }), sfl = MR.rateState(Pf, 898), su = MR.rateState(Pu, 898);
ok(su.state === 1 && sfl.state === -1 && sfl.since > flip[600].t && sfl.since < flip[898].t, 'Ampel-Regel: Signal und Beginn erkannt');
// Test über alle Tage
const sim = MR.rateSim(Pf, 400, 0.001, 1);
ok(sim.dca.inv === sim.amp.inv && sim.amp.dd < sim.dca.dd && sim.amp.trades >= 2, `Tages-Test: Ampel verkauft im Abwärtstrend (Rückgang ${Math.round(sim.amp.dd * 100)} % statt ${Math.round(sim.dca.dd * 100)} %)`);
// Plan und Portfolio mit der Ampel-Methode
const ampI = { BTC: { st: stUp, price: 120, amp: { live: { verdict: MR.verdictOf(0.3), buy: 12, neutral: 4, sell: 3, total: 0.3 }, state: { state: 1, since: now - 5 * 864e5 } } }, ETH: { st: stUp, price: 80, amp: { live: { verdict: MR.verdictOf(-0.3), buy: 3, neutral: 4, sell: 12, total: -0.3 }, state: { state: -1, since: now - 9 * 864e5 } } } };
const TA = MR.spotToday({ amt: 200, method: 'amp', w: { BTC: 1, ETH: 1 }, res: 50 }, ampI, { now });
ok(TA.rows[0].now === 150 && TA.rows[1].now === 0 && TA.rows[1].toRes === 100 && TA.c === 'yellow' && TA.rows[0].light.c === 'green' && TA.rows[1].light.c === 'red', 'Ampel-Methode: Kaufen bei investiert (mit Reserve), Zurücklegen bei Bargeld');
const PA = MR.pfView({ method: 'amp', w: {}, pf: [{ sym: 'BTC', qty: 1 }, { sym: 'ETH', qty: 1, avg: 100 }] }, ampI);
ok(PA.items[0].advice.c === 'green' && PA.items[1].advice.c === 'red' && PA.items[1].advice.sell === 1 && /Minus/.test(PA.items[1].advice.text), 'Portfolio mit Ampel: halten bzw. Verkauf prüfen');

// Gesamtmarkt
const list = [{ sym: 'BTC', meta: btc, an: up, dec: dUp }, { sym: 'ETH', meta: MR.meta('ETH'), an: dn, dec: dDn }];
const mk = MR.market(list, { macro: quiet, fg: { value: 14, cls: 'Extreme Fear' }, thr: 70, now, newsAll: nb });
console.log('  Markt:', mk.score, mk.verdict);
mk.bullets.forEach(b => console.log('   -', b.tone, b.text));
ok(mk.score === Math.round((2 * dUp.total + dDn.total) / 3), 'Markt-Score: BTC doppelt gewichtet');

// ---------- Kaufzone ----------
{
  const day = 864e5, T0 = Date.UTC(2020, 0, 1), mk = f => Array.from({ length: 1800 }, (_, i) => { const p = f(i); return { t: T0 + i * day, o: p, h: p * 1.01, l: p * 0.99, c: p, v: 1 }; });
  const bear = mk(i => i < 1500 ? 60000 + 5000 * Math.sin(i / 20) : 60000 * Math.pow(0.9975, i - 1500)), bull = mk(i => 20000 * Math.exp(i * 0.0006) * (1 + 0.06 * Math.sin(i / 9))), hot = mk(i => i < 1750 ? 20000 * Math.exp(i * 0.0008) : 20000 * Math.exp(1.4 + (i - 1750) * 0.035));
  const zb = MR.zoneCalc(bear, { btc: true, mvrv: 0.9, puell: 0.45 }), zn = MR.zoneCalc(bull, { btc: true, mvrv: 2, puell: 1.1 }), zh = MR.zoneCalc(hot, { btc: true, mvrv: 4, puell: 3 });
  ok(zb.zone === 'strong' && zb.buyMax === 6 && zb.need === 3 && zb.buyN >= 5, 'Kaufzone: Bärenmarkt mit On-Chain-Daten = sehr günstig');
  ok(zn.zone === 'normal' && zh.zone === 'hot', 'Kaufzone: Bullenmarkt = kein Nachkauf, Überhitzung = Teilgewinn');
  const za = MR.zoneCalc(bear, { btc: false }), zs = MR.zoneCalc(bear.slice(-1000), { btc: false });
  ok(za.buyMax === 3 && za.need === 2 && zs.buyMax === 2 && zs.need === 2, 'Altcoins: nur Kurs-Signale, mindestens 2 nötig');
  ok(MR.zoneCalc(bear.slice(0, 50), {}).error, 'Kaufzone: zu wenig Tage wird ehrlich gemeldet');
  const now = Date.UTC(2026, 11, 22), I = { BTC: { zone: zb, price: 30000, st: {} }, ETH: { zone: zn, price: 1500, st: {} } }, base = { method: 'zone', amt: 200, w: { BTC: 80, ETH: 20 }, res: 4000, accM: '2026-12', qty: {} };
  ok(MR.spotPot({ amt: 100, res: 50, accM: '2026-10' }, now).pot === 250 && MR.spotPot({ amt: 100, res: 0 }, now).pot === 100, 'Kasse: Monatsbeträge laufen seit dem letzten Eintrag auf');
  let t = MR.spotToday(MR.cleanSpot(base), I, { now });
  ok(t.c === 'green' && /Bitcoin nachkaufen/.test(t.title) && Math.abs(t.now - 1600) < 1e-6 && t.rows.find(r => r.sym === 'ETH').now === 0, 'Kaufzone: sehr günstig = die Hälfte vom Bitcoin-Anteil der Kasse, Ethereum nicht');
  t = MR.spotToday(MR.cleanSpot({ ...base, doneT: now - day }), I, { now });
  ok(t.c === 'done' && t.now === 0 && t.done && t.title === 'Wochenziel erreicht' && MR.spotToday(MR.cleanSpot({ ...base, doneT: now - 3 * day }), I, { now }).c === 'green', 'Kaufzone: einmal pro Kalenderwoche, ab Montag geht es weiter');
  // Ohne eigenen Betrag: Ja oder Nein, nirgends eine Summe
  t = MR.spotToday(MR.cleanSpot({ w: { BTC: 80, ETH: 20 } }), { ...I, ETH: { zone: zb, price: 1500, st: {} } }, { now });
  ok(t.ohne && t.c === 'green' && t.title === 'Ja, heute Bitcoin und Ethereum nachkaufen' && t.now > 0.5 && t.pot === 0 && t.rows.every(r => r.nowQty == null && r.buyQty == null) && !MR.spotToday(MR.cleanSpot(base), I, { now }).ohne, 'Ohne Betrag: nur Ja, keine Summen');
  t = MR.spotToday(MR.cleanSpot({ w: { BTC: 80, ETH: 20 }, res: 500 }), I, { now }); ok(t.ohne && t.c === 'green' && t.resAfter === 500 && MR.spotToday(MR.cleanSpot({}), { BTC: { zone: zn, price: 3e4, st: {} } }, { now }).c === 'yellow' && MR.spotToday(MR.cleanSpot({ doneT: now }), I, { now }).c === 'done', 'Ohne Betrag: Kasse allein nennt keine Summe, Warten und Erledigt wie gehabt');
  t = MR.spotToday(MR.cleanSpot({ method: 'dca', w: { BTC: 50, ETH: 50 } }), { BTC: { price: 3e4, st: { trend: 1, liveSide: 1, s10: 1 } }, ETH: { price: 1500, st: { trend: -1, liveSide: -1, s10: 1 } } }, { now }); ok(t.ohne && t.now > 0.5 && t.toRes === 0 && t.rows.every(r => r.nowQty == null), 'Ohne Betrag: auch beim Sparplan keine Summen');
  // Wochenziel in Wiener Zeit: Woche von Montag bis Sonntag, auch über Neujahr und die Zeitumstellung
  const wz = (k, t) => { const w = MR.wochenziel({ doneT: k ? Date.parse(k) : 0 }, Date.parse(t)); return `${w.h} ${w.k} ${w.neu}`; };
  ok(wz('', '2026-12-24T22:30Z') === '3 null Montag, 28. Dezember' && wz('2026-12-24T10:00Z', '2026-12-27T22:59Z') === '6 3 Montag, 28. Dezember' && wz('2026-12-24T10:00Z', '2026-12-27T23:01Z') === '0 null Montag, 4. Jänner' && wz('2026-12-31T06:00Z', '2027-01-01T06:00Z') === '4 3 Montag, 4. Jänner' && wz('2027-03-28T00:30Z', '2027-03-28T22:30Z') === '0 null Montag, 5. April', 'Wochenziel: Montag bis Sonntag');
  t = MR.spotToday(MR.cleanSpot(base), { BTC: { zone: zn, price: 30000, st: {} }, ETH: { zone: zn, price: 1, st: {} } }, { now });
  ok(t.c === 'yellow' && /nichts kaufen/.test(t.title), 'Kein Boden-Signal: nichts kaufen');
  const pv = MR.pfView(MR.cleanSpot({ ...base, pf: [{ sym: 'BTC', qty: 1, avg: 20000 }] }), { BTC: { zone: zh, price: 90000 } }, now);
  ok(pv.items[0].advice.sell === 0.1 && pv.items[0].advice.c === 'red', 'Überhitzt: 10 % Teilgewinn im Portfolio');
  const pv2 = MR.pfView(MR.cleanSpot({ ...base, hotT: { BTC: now - day }, pf: [{ sym: 'BTC', qty: 1, avg: 20000 }] }), { BTC: { zone: zh, price: 90000 } }, now);
  ok(!pv2.items[0].advice.sell && pv2.items[0].advice.c === 'yellow', 'Teilgewinn höchstens einmal pro Woche');
  const pv3 = MR.pfView(MR.cleanSpot({ ...base, pf: [{ sym: 'ADA', qty: 100, avg: 1 }, { sym: 'LINK', qty: 5 }] }), { ADA: { zone: zb, price: 0.4, amp: { state: { state: -1 }, live: {} } }, LINK: { zone: zb, price: 12, amp: { state: { state: 1 }, live: {} } } }, now);
  ok(pv3.items[0].advice.c === 'red' && pv3.items[0].advice.sell === 1 && pv3.items[1].advice.c === 'yellow' && !/Nachkauf möglich/.test(pv3.items[1].advice.label), 'Coins außerhalb des Plans: nie „Nachkauf", bei schwachem Trend Verkauf prüfen');
  const rows = Array.from({ length: 400 }, (_, i) => ({ time: new Date(T0 + i * day).toISOString(), CapMVRVCur: '1.5', IssTotUSD: String(i > 380 ? 10 : 30) })), cm = MR.cmMetrics(rows);
  ok(cm.mvrv === 1.5 && cm.puell < 0.4 && MR.cmMetrics([]).mvrv === null, 'Coin Metrics: MVRV und Puell aus Tagesdaten');
  const old = MR.cleanSpot(MR.migrateSpot({ method: 'amp', amt: 200, w: { BTC: 25, ETH: 25, SOL: 0, XRP: 0, BNB: 0, GOLD: 25, SILVER: 25 } }));
  ok(old.method === 'zone' && old.w.BTC === 70 && !('GOLD' in old.w), 'Unveränderte alte Beispiel-Aufteilung wird durch die neue ersetzt');
  const own = MR.cleanSpot(MR.migrateSpot({ method: 'trend', amt: 200, w: { BTC: 60, ETH: 20, SOL: 0, XRP: 0, BNB: 0, GOLD: 20, SILVER: 0 } }));
  const m3 = x => MR.cleanSpot(MR.migrateSpot({ v: 2, method: 'zone', w: { BTC: 100 }, ...x })), a3 = m3({ amt: 200, res: 90, doneT: 5, accM: '2026-12' }), b3 = m3({ amt: 150, res: 700, prevRes: 900, doneT: 5 }), c3 = m3({ amt: 200, res: 80 });
  ok(a3.v === 3 && a3.amt === 0 && a3.res === 0 && a3.bk === 1 && a3.doneT === 5 && b3.amt === 0 && b3.res === 700 && c3.res === 80 && c3.bk === 0 && MR.cleanSpot(MR.migrateSpot({ ...a3, amt: 50 })).amt === 50 && MR.DEF_SPOT.amt === 0, 'Beispielbetrag fällt einmal weg, eigenes Geld in der Kasse bleibt');
  ok(own.method === 'zone' && own.w.BTC === 60 && own.w.ETH === 20 && MR.cleanSpot(MR.migrateSpot({ ...own, method: 'trend' })).method === 'trend', 'Eigene Aufteilung bleibt, Umstellung auf Kaufzone nur einmal');
  const zhist = MR.zoneHist(bear, { btc: true }); ok(zhist.last === bear[1799].t && zhist.days365 > 100 && zhist.cur && zhist.cur.since > bear[1500].t && zhist.cur.chg < 0 && !MR.zoneHist(bull, { btc: true }).cur, 'Laufende Kaufzone: Beginn und Kursänderung seither');
}
// ---------- Trend-Trades ----------
{
  const day = 864e5, T0 = Date.UTC(2025, 0, 1), now = T0 + 400 * day, bars = f => Array.from({ length: 401 }, (_, i) => { const p = f(i); return { t: T0 + i * day, o: p, h: p * 1.01, l: p * 0.99, c: p, v: 1 }; });
  const up = bars(i => i < 340 ? 100 + Math.sin(i / 5) : 100 + (i - 339) * 1.5), flat = bars(i => 100 + 3 * Math.sin(i / 8)), brk = bars(i => i < 399 ? 100 + Math.sin(i / 5) : 104), end = bars(i => i < 340 ? 100 + Math.sin(i / 5) : i < 399 ? 100 + (i - 339) * 1.5 : 120);
  const R = MR.btcRegime(up), a = MR.trendTrade(up, { btc: R, now });
  ok(R.s.endsWith('1') && a.code === 'in' && a.e < 104 && a.stop > a.s0 && a.r > 5, 'Trend-Trade: Ausbruch gekauft, Stop wandert mit');
  ok(MR.trendTrade(brk, { gold: true, now }).code === 'entry' && MR.trendTrade(brk, { btc: MR.btcRegime(bars(i => 200 - i * 0.2)), now }).code === 'out', 'Neuer Ausbruch heute; Coins nur, wenn Bitcoin über der 200-Tage-Linie ist');
  ok(MR.trendTrade(end, { gold: true, now }).code === 'exit' && MR.trendTrade(flat, { gold: true, now }).code !== 'entry', 'Trendbruch = schließen');
  const live = bars(i => i < 400 ? 100 + Math.sin(i / 5) : 130); ok(MR.trendTrade(live, { gold: true, now }).code === 'out', 'Laufender Tag zählt noch nicht');
  const z = MR.trendSize(100, 90, { acc: 1000, risk: 1 }), z2 = MR.trendSize(100, 99, { acc: 1000, risk: 1 });
  ok(Math.abs(z.loss - 10) < 1e-9 && Math.abs(z.value - 100) < 1e-9 && z2.value === 250, 'Größe: 1 % Risiko, höchstens 25 % des Kontos');
  const res = Object.fromEntries(['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'LINK'].map((x, i) => [x, { code: i < 4 ? 'in' : 'entry', since: i, strength: i, btcUp: true, up200: true, dist: 0 }])), P = MR.trendPlan(res);
  ok(P.open.length === 4 && P.entry.length === 1 && P.entry[0].sym === 'LINK' && P.skip.length === 1, 'Höchstens 5 Trend-Trades gleichzeitig, der stärkste zuerst');
}
// ---------- Trading-Bot mit Spielgeld ----------
{
  const T0b = Date.UTC(2025, 0, 1);
  const D1 = 864e5, T = Date.UTC(2026, 0, 5), C = (p, o = {}) => ({ c: p, p, at: p * 0.04, lo: p * 0.8, brk: false, str: 0, ...o }), near = (a, b, e = 1e-6) => Math.abs(a - b) < e, day0 = MR.dayN(T);
  const D = (day, coins, o = {}) => ({ day: day0 + day, btcUp: true, coins, px: {}, week: null, ...o }), cfg = { amt: 1000, lv: 'mid', fee: 0.4 }, F = 0.005;
  let c = MR.cleanBot({ amt: '5', lv: 'x', fee: 'abc' }); ok(c.amt === 20 && c.lv === 'mid' && c.fee === 0.4 && c.on && MR.cleanBot(null).amt === 1000 && MR.cleanBot({ fee: 0 }).fee === 0 && MR.cleanBot({ on: false }).on === false && MR.cleanBot({ amt: 1e12 }).amt === 1e7, 'Bot: Einstellungen werden bereinigt');
  let z = MR.botNew(cfg, T), r = MR.botStep(z, cfg, D(0, { SOL: C(100, { brk: true, str: 2 }), ETH: C(50) }), T); z = r.z;
  // Risiko 1 % = 10 $, Stop 3 × 4 $ = 12 $ unter dem Kauf → 83,33 $
  ok(r.ev.length === 1 && r.ev[0].k === 'buy' && near(r.ev[0].v, 10 / 12 * 100) && near(z.pos.SOL.st, 88) && near(z.cash, 1000 - r.ev[0].v * (1 + F)) && near(z.fees, r.ev[0].v * F), 'Bot: Kaufgröße nach Risiko, Gebühr wird abgezogen');
  ok(MR.botStep(z, cfg, D(0, { SOL: C(70) }), T + 36e5).ev.length === 0, 'Bot: je Tag nur eine Prüfung');
  r = MR.botStep(z, cfg, D(1, { SOL: C(130) }), T + D1); ok(!r.ev.length && near(r.z.pos.SOL.st, 118) && near(r.z.pos.SOL.hi, 130), 'Bot: Stop wandert mit dem höchsten Schluss nach oben');
  r = MR.botStep(r.z, cfg, D(2, { SOL: C(120) }), T + 2 * D1); ok(!r.ev.length && near(r.z.pos.SOL.st, 118), 'Bot: Stop wandert nie nach unten');
  const win = MR.botStep(r.z, cfg, D(3, { SOL: C(117) }), T + 3 * D1), cost = 10 / 12 * 100 * (1 + F), got = 10 / 12 * 117 * (1 - F);
  ok(win.ev[0].why === 'stop' && near(win.ev[0].g, got - cost) && win.z.n === 1 && win.z.win === 1 && !win.z.pos.SOL && near(win.z.cash, 1000 - cost + got), 'Bot: Verkauf am Stop, Gewinn nach beiden Gebühren');
  r = MR.botStep(z, cfg, D(1, { SOL: C(95, { lo: 96 }) }), T + D1); ok(r.ev[0].why === 'tief' && r.z.win === 0 && r.z.log[0].g < 0, 'Bot: Verkauf unter dem tiefsten Schluss der 20 Tage');
  const many = Object.fromEntries(MR.BOT.A.slice(0, 8).map((s, i) => [s, C(100, { brk: true, str: i })])); r = MR.botStep(MR.botNew(cfg, T), cfg, D(0, many), T);
  ok(Object.keys(r.z.pos).length === 5 && r.ev[0].s === MR.BOT.A[7] && !r.z.pos[MR.BOT.A[2]] && r.z.cash > 0, 'Bot: höchstens 5 Coins, der stärkste zuerst');
  r = MR.botStep(MR.botNew(cfg, T), cfg, D(0, { BTC: C(100, { brk: true, at: 0.5 }) }), T); ok(near(r.ev[0].v, 250), 'Bot: höchstens 25 % des Kontos je Coin');
  r = MR.botStep(MR.botNew({ ...cfg, amt: 20 }, T), { ...cfg, amt: 20 }, D(0, { SOL: C(100, { brk: true }) }), T); ok(!r.ev.length && r.z.cash === 20, 'Bot: zu kleine Käufe lässt er weg');
  r = MR.botStep(z, { ...cfg, on: false }, D(1, { SOL: C(80), ETH: C(60, { brk: true }) }), T + D1); ok(r.ev.length === 1 && r.ev[0].k === 'sell', 'Bot in Pause: kauft nicht, verkauft am Stop trotzdem');
  r = MR.botStep(z, cfg, D(1, { ETH: C(50) }), T + D1); ok(!r.ev.length && r.z.pos.SOL && near(r.z.eq[r.z.eq.length - 1][1], z.cash + z.pos.SOL.q * 100, 0.01), 'Bot: fehlt ein Kurs, wird nicht verkauft und der letzte Kurs zählt');
  // Gold und Aktien: einmal je Woche
  const W = (w, g, a) => ({ w, G: { up: g > 100, p: g, sma: 100 }, A: { up: a > 100, p: a, sma: 100 } }); let y = MR.botNew(cfg, T);
  r = MR.botStep(y, cfg, D(0, {}, { px: { G: 110, A: 95 }, week: W(1, 110, 95) }), T); y = r.z; ok(r.ev.length === 1 && r.ev[0].s === 'PAXG' && near(r.ev[0].v, 250) && !y.pos.SP500, 'Bot: Gold über der 200-Tage-Linie gekauft, Aktien darunter nicht');
  ok(!MR.botStep(y, cfg, D(3, {}, { px: { G: 80, A: 120 }, week: W(1, 110, 95) }), T + 3 * D1).ev.length, 'Bot: Gold und Aktien unter der Woche nicht angefasst');
  r = MR.botStep(y, cfg, D(7, {}, { px: { G: 90, A: 105 }, week: W(2, 90, 105) }), T + 7 * D1); ok(r.ev.map(e => e.k + e.s).join() === 'sellPAXG,buySP500' && r.ev[0].why === 'linie' && r.ev[0].g < 0, 'Bot: nächste Woche Gold verkauft, Aktien gekauft');
  r = MR.botStep(MR.botNew(cfg, T), cfg, D(0, {}, { px: { G: null, A: null }, week: W(1, 110, 110) }), T); ok(!r.ev.length && MR.botStep(r.z, cfg, D(0, {}, { px: { G: 110, A: 110 }, week: W(1, 110, 110) }), T + 9e5).ev.length === 2, 'Bot: fehlt der Kurs, holt er den Wochen-Kauf später nach');
  // Rechnung geht auf: Geld + Werte = Start + Gewinne − Gebühren
  { let q = 7, z = MR.botNew(cfg, T), P = { BTC: 100, ETH: 100, SOL: 100 }, sum = 0; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647 - 0.5);
    for (let i = 0; i < 400; i++) { for (const s in P) P[s] *= 1 + 0.12 * rnd() + 0.002; const X = Object.fromEntries(Object.entries(P).map(([s, p]) => [s, C(p, { brk: rnd() > 0.4, str: rnd() })])), o = MR.botStep(z, cfg, D(i, X), T + i * D1); z = o.z; sum += o.ev.filter(e => e.k === 'sell').reduce((a, e) => a + e.g, 0); }
    const V = MR.botView(z, P), open = V.pos.reduce((a, x) => a + x.g, 0); ok(z.n > 30 && near(V.total, 1000 + sum + open, 1e-6) && z.cash >= -1e-9 && z.log.length <= 60 && z.dd > 0 && z.dd < 1, `Bot: Kasse stimmt nach ${z.n} Trades auf den Cent`); }
  // Daten aus der Trend-Regel, Wartegründe, vier Punkte
  const day = 864e5, now = T0b + 400 * day, bars = f => Array.from({ length: 401 }, (_, i) => { const p = f(i); return { t: T0b + i * day, o: p, h: p * 1.01, l: p * 0.99, c: p, v: 1 }; }), upB = bars(i => 100 + i * 0.2), brk = bars(i => i < 399 ? 100 + Math.sin(i / 5) : 104), R = {}; for (const s of MR.BOT.A) R[s] = MR.trendTrade(s === 'BTC' ? upB : brk, { btc: MR.btcRegime(upB), now });
  let B = MR.botData(R, null, {}); ok(B.day === MR.dayN(R.BTC.t) && B.btcUp === true && B.coins.ETH.brk && B.coins.ETH.at > 0 && B.coins.ETH.lo < 100 && MR.botData({ ETH: R.ETH }, null, {}).day === 0, 'Bot: Daten aus der Trend-Regel, ohne genug Kurse kein Handel');
  const dn = bars(i => 200 - i * 0.2), R2 = {}; for (const s of MR.BOT.A) R2[s] = MR.trendTrade(s === 'BTC' ? dn : brk, { btc: MR.btcRegime(dn), now }); B = MR.botData(R2, null, {}); ok(!B.coins.ETH.brk && B.btcUp === false, 'Bot: Bitcoin unter der 200-Tage-Linie, keine Coin-Käufe');
  const w1 = MR.botWait(null, R2, { st: { G: { p: 88, sma: 100 }, A: { p: 110, sma: 100 } } }), w2 = MR.botWait(null, {}, null); ok(w1[0].c === 'red' && /gesperrt, weil Bitcoin/.test(w1[0].text) && w1[1].c === 'red' && /12 % unter/.test(w1[1].text) && w1[2].c === 'yellow' && w2.every(x => x.c === 'grey'), 'Bot: sagt, worauf er wartet');
  // Eine Lücke in den Bitcoin-Tagen darf den Filter nicht verschieben (sonst schaut er in die Zukunft)
  const cross = bars(i => i < 300 ? 150 - i * 0.1 : 120 + (i - 300) * 2), full = MR.btcRegime(cross), gap = MR.btcRegime(cross.filter((_, i) => i < 250 || i > 265)), at = (r, i) => r.s[MR.dayN(T0b + i * day) - r.d0]; ok([290, 300, 330, 399].every(i => at(gap, i) === at(full, i)), 'Bitcoin-Filter: fehlende Tage verschieben nichts');
  const zz = { ...MR.botNew(cfg, T), n: 12, win: 6, dd: 0.1 }, rd = MR.botReady(zz, { g: 50, r: 0.05, dd: 0.1 }, T + 100 * D1, 'mid'); ok(rd.ok && rd.n === 4 && MR.botReady(zz, { g: -1, r: -0.001, dd: 0.3 }, T + 100 * D1, 'mid').n === 2, 'Bot: vier Punkte, bevor echtes Geld ein Thema ist'); const ec = MR.botEcht({ ...MR.botNew(cfg, Date.UTC(2026, 11, 23, 20, 45)) }, { g: 0, r: 0, dd: 0 }, Date.UTC(2026, 11, 24, 8), 'mid'); ok(MR.jfOf(null, []) === 0.2 && MR.jfOf(0.4, []) === 0.2 && MR.jfOf(0.4, [{}]) === 0.4 && MR.jfOf(0, []) === 0 && MR.jfOf('x', []) === 0.2 && MR.jfOf(0.1, []) === 0.1, 'Tagebuch: Gebühr von OKX als Vorgabe, eigene Werte bleiben'); ok(!ec.ok && ec.of === 4 && ec.ab === '2027-03-23' && ec.tage === 90, 'Bot: echtes Geld gesperrt, frühestens am 23. März → ' + ec.ab + ', ' + ec.tage + ' Tage');
}
{ const f = [...html.matchAll(/^(?:async )?function ([A-Za-z0-9_]+)/gm)].map(x => x[1]), d = f.filter((x, i) => f.indexOf(x) !== i); ok(f.length > 60 && !d.length, 'App: kein Funktionsname kommt doppelt vor' + (d.length ? ': ' + d : '')); }
// ---------- Zinsen auf wartendes Geld ----------
{ const t = Date.UTC(2026, 11, 23), L = MR.zinsView(10000, t), g = n => L.find(x => x.n === n), near = (a, b, e = 0.6) => Math.abs(a - b) < e;
  ok(near(g('Scalable Capital').net, 285 * 0.75) && near(g('Trade Republic').gross, 10000 * (0.04 * 68 + 0.0275 * 297) / 365) && near(g('Bundesschatz, 1 Monat').net, 270 * 0.725) && near(g('DenizBank').gross, 10000 * (0.035 * 91.26 + 0.018 * 273.74) / 365), 'Zinsen: Aktion, Dauerzins und Steuer');
  ok(L.every((x, i) => !i || L[i - 1].net >= x.net) && L[0].n === 'Trade Republic', 'Zinsen: bestes Angebot steht oben'); const B = MR.zinsView(50000, t).find(x => x.n === 'Trade Republic'); ok(near(B.gross, 20000 * (0.04 * 68 + 0.0275 * 297) / 365 + 30000 * 0.0275, 1), 'Zinsen: Aktion nur bis zur Obergrenze');
  ok(MR.zinsView(10000, Date.UTC(2027, 5, 1)).find(x => x.n === 'Trade Republic').promo === false && MR.zinsView(0, t).every(x => x.net === 0 && x.eff === 0), 'Zinsen: abgelaufene Aktion zählt nicht mehr');
  const P = MR.planView({ on: true, z: 2.5, C: 1000, T: 300 }, { S: 0, R: 0, T: 300, K: 200, C: 1000 }, { now: t, idle: 500 }); ok(P.wait === 1500 && P.ready === 500 && near(P.zins, 37.5, 1e-9), 'Zinsen: nur auf Geld, das warten kann'); }
// ---------- Portfolio automatisch (OKX und Ledger) ----------
{ const near = (a, b) => Math.abs(a - b) < 1e-9, spot = MR.cleanSpot({ v: 2, pf: [{ sym: 'BTC', qty: 0.3, avg: 40000 }, { sym: 'SILVER', qty: 10, avg: 30 }], res: 100 }), st = { spot, rot: MR.cleanRot({ amt: 0, h: { t: 1, t0: 1, C: 100, B: { u: 500, p: 50000 } } }), auto: MR.cleanAuto(null) }, px = { BTC: 50000, ETH: 2000, PAXG: 4000 };
  const src = { okx: { BTC: 0.06, ETH: 0.5, USDC: 340, EUR: 12, PAXG: 0.2, SHIBX: 5, XRP: 0.1 }, led: { BTC: 0.2, SOL: 3 }, p: { SOL: 100, XRP: 1 } }; let r = MR.autoPf(st, src, px, 9), g = s => r.pf.find(e => e.sym === s), z = s => r.rows.find(x => x.s === s);
  ok(near(z('BTC').sum, 0.25) && near(z('BTC').rot, 0.01) && near(g('BTC').qty, 0.25) && g('BTC').avg === 40000 && near(g('ETH').qty, 0.5) && g('ETH').avg === 0 && near(g('GOLD').qty, 0.2) && g('SOL').qty === 3 && g('SILVER').qty === 10 && r.cash.USDC === 340 && r.cash.EUR === 12 && !g('XRP') && !g('SHIBX') && r.rows[0].s === 'BTC', 'Abgleich: OKX plus Ledger, ohne Rotation, Bargeld und Kleinkram');
  const on = { ...st, spot: { ...spot, pf: r.pf }, auto: MR.cleanAuto({ on: true, ex: { BTC: 0.05 }, s: r.s }) }; r = MR.autoPf(on, src, px, 9); ok(near(g('BTC').qty, 0.3) && r.ch.length === 1 && near(g('BTC').avg, (40000 * 0.25 + 50000 * 0.05) / 0.3), 'Abgleich: was woanders liegt, zählt dazu'); const st3 = { ...on, spot: { ...spot, pf: r.pf } }; ok(!MR.autoPf(st3, src, px, 9).ch.length, 'Abgleich: ohne Änderung passiert nichts');
  r = MR.autoPf(st3, { ...src, okx: { ...src.okx, BTC: 0.0601, ETH: 0, LTC: 2 } }, { ...px, LTC: 80 }, 9); ok(near(g('BTC').qty, 0.3001) && !g('ETH') && r.ch.find(x => x.s === 'ETH').to === 0 && near(r.ch.find(x => x.s === 'ETH').from, 0.5) && g('LTC').avg === 80 && g('SILVER').qty === 10, 'Abgleich: Kauf und Verkauf bei der Börse, neuer Coin mit Kaufpreis'); ok(near(MR.autoPf(st3, { okx: null, led: null }, px, 9).pf.find(e => e.sym === 'BTC').qty, 0.05), 'Abgleich: nur noch, was woanders liegt'); }
// ---------- Fernbedienung per Telegram ----------
{ const n = MR.numDe, near = (a, b) => Math.abs(a - b) < 1e-9; ok([['3.750', 3700, 3750], ['3.750', 0, 3750], ['3,750', 4, 3.75], ['0,135', 0.13, 0.135], ['0.135', 0, 0.135], ['1.250', 1.2, 1.25], ['1.250', 1300, 1250], ['40k', 0, 40000], ['3.750,50', 0, 3750.5], ['3,750.5', 0, 3750.5], ['1.234.567', 0, 1234567], ['3 750', 0, 3750], ['abc', 0, null], ['', 0, null]].every(([x, r, y]) => n(x, r) === y), 'Zahlen aus deutschem Text');
  const L = MR.lies, z = (t, x) => { const o = L(t); return Object.entries(x).every(([k, v]) => (k in o.n ? o.n[k] : o[k]) === v); };
  ok(z('Gold short 3.750, Stop 3.850 Ziel 3.600 Menge 0,5', { sym: 'PAXG', dir: -1, e: '3.750', stop: '3.850', target: '3.600', qty: '0,5' }) && z('0,5 gold long bei 3750$ mit stop-loss 3 700', { sym: 'PAXG', dir: 1, qty: '0,5', e: '3750', stop: '3700' }) && z('Gold geschlossen bei 3.700', { sym: 'PAXG', zu: true, dir: 0, e: '3.700' }) && z('Alarm Bitcoin unter 40.000', { alarm: true, ab: -1, sym: 'BTC', e: '40.000' }), 'Sätze zu Trades und Alarmen');
  ok(z('Bitcoin gekauft für 50 €', { sym: 'BTC', kauf: 1, amt: '50', cur: '€' }) && z('0,01 BTC gekauft bei 38.500 $', { kauf: 1, qty: '0,01', e: '38.500' }) && z('verkauft: 0,5 Solana bei 120', { kauf: -1, sym: 'SOL', qty: '0,5', e: '120' }) && L('Soll ich morgen zum Arzt').sym === null && L('soll ich gold kaufen').kauf === 0, 'Sätze zu Käufen, Fragen bleiben Fragen');
  const now = Date.UTC(2027, 0, 13, 12), base = { spot: MR.cleanSpot({ v: 2, method: 'zone', amt: 100, res: 300, accM: '2027-01', crash: 300, w: { BTC: 100 }, pf: [{ sym: 'BTC', qty: 0.1, avg: 40000 }, { sym: 'GOLD', qty: 1, avg: 3000 }] }), rot: MR.cleanRot({ amt: 500 }), plan: MR.cleanPlan({ on: true, T: 1000, C: 50, neu: 1000 }), trades: MR.cleanTrades([{ id: 'PAXG-1', sym: 'PAXG', dir: -1, e: 3750, stop: 3850, qty: 0.5, t: 5 }]), jr: [], jf: 0.4, al: MR.cleanAl([{ id: 'a1', s: 'gold', p: 4000, d: 1 }]), acct: { acc: 1000, risk: 1, lev: 1 } }, X = { now, px: { BTC: 50000, PAXG: 3700 } }, A = (a, x) => MR.act(base, a, { ...X, ...x });
  let r = A({ k: 'spot', rows: [['BTC', 100]] }); ok(near(r.set.spot.pf[0].qty, 0.102) && near(r.set.spot.pf[0].avg, (4000 + 100) / 0.102) && r.set.spot.res === 200 && r.set.spot.doneT === now && base.spot.pf[0].qty === 0.1 && MR.act({ ...base, ...r.set }, { k: 'spot', rows: [['BTC', 100]] }, X).err && A({ k: 'spot', rows: [['BTC', 100]] }, { px: {} }).err, 'Knopf Nachgekauft: einmal pro Woche, nur mit Kurs');
  { const ob = { ...base, spot: MR.cleanSpot({ ...base.spot, amt: 0 }) }, q = MR.act(ob, { k: 'spot', rows: [] }, { now }), q2 = MR.act(ob, { k: 'spot', rows: [['BTC', 100]] }, { now }); ok(q.set.spot.doneT === now && q.set.spot.res === 300 && q.set.spot.pf[0].qty === 0.1 && !q.set.spot.bk && q.t === 'Eingetragen, dein Wochenziel ist erreicht. Weiter geht es am Montag, 18. Jänner.' && q2.set.spot.pf[0].qty === 0.1 && MR.act({ ...ob, ...q.set }, { k: 'spot', rows: [] }, { now: now + 4 * 864e5 }).err && !MR.act({ ...ob, ...q.set }, { k: 'spot', rows: [] }, { now: now + 5 * 864e5 }).err && r.set.spot.bk === 1, 'Knopf Nachgekauft ohne Betrag: nur das Wochenziel, Portfolio und Kasse bleiben'); const u0 = MR.undo({ ...ob, ...q.set }, MR.backOf(ob, q)); ok(u0.set.spot.doneT === 0, 'Wochenziel: rückgängig'); }
  r = A({ k: 'crash', rows: [['BTC', 100]] }); ok(r.set.spot.crash === 200 && near(r.set.spot.pf[0].qty, 0.102) && r.set.spot.res === 300, 'Knopf Gekauft nach einem Crash: aus der Crash-Kasse'); r = A({ k: 'sell', s: 'GOLD', f: 0.1 }); ok(near(r.set.spot.pf[1].qty, 0.9) && near(r.set.spot.res, 300 + 370 * 0.999) && MR.act({ ...base, ...r.set }, { k: 'sell', s: 'GOLD', f: 0.1 }, X).err && !A({ k: 'sell', s: 'BTC', f: 1 }).set.spot.pf.some(e => e.sym === 'BTC'), 'Knopf Verkauft: Teil und alles');
  r = A({ k: 'plan', steps: { S: 200, R: 400, T: 100, K: 100, C: 200 } }); ok(r.set.spot.res === 500 && r.set.spot.crash === 400 && r.set.rot.amt === 900 && r.set.plan.T === 1100 && r.set.plan.C === 250 && r.set.plan.neu === 0 && r.set.acct.acc === 1100, 'Knopf Verteilt: jeder Topf bekommt seinen Teil'); ok(MR.act({ ...base, plan: MR.cleanPlan({ on: true, C: 300, neu: 0 }) }, { k: 'plan', steps: { R: 200 } }, X).set.plan.C === 100, 'Knopf Verteilt: freies Bargeld wandert');
  r = A({ k: 'close', id: 'PAXG-1', p: 3700, w: 'ziel' }); const g = MR.jrCalc(r.set.jr[0]).g; ok(!r.set.trades.length && r.set.jr[0].id === 'PAXG-1-z' && r.set.jr[0].w === 'ziel' && near(r.set.plan.T, 1000 + g) && g > 0 && A({ k: 'close', id: 'weg' }).err && A({ k: 'close', id: 'PAXG-1', p: 37 }).err, 'Trade schließen: Tagebuch und Trading-Topf');
  const st2 = { ...base, ...r.set }, back = MR.backOf(base, r), u = MR.undo(st2, back); ok(u.set.trades[0].id === 'PAXG-1' && !u.set.jr.length && u.set.plan.T === 1000 && u.set.acct.acc === 1000 && MR.undo({ ...st2, plan: MR.cleanPlan({ T: 5 }) }, back).err, 'Rückgängig, aber nicht nach späteren Änderungen');
  ok(A({ k: 'stop', id: 'PAXG-1', v: 3750 }).set.trades[0].s0 === 3850 && A({ k: 'ziel', id: 'PAXG-1', v: 3800 }).err && A({ k: 'ziel', id: 'PAXG-1', v: 3500 }).set.trades[0].target === 3500, 'Stop und Ziel ändern'); r = A({ k: 'buy', s: 'PAXG', q: 0.1, p: 3700 }); ok(near(r.set.spot.pf[1].qty, 1.1) && r.set.spot.res === 0 && A({ k: 'sold', s: 'BTC', q: 5, p: 1 }).err && near(A({ k: 'sold', s: 'BTC', q: 0.1, p: 50000 }).set.spot.res, 300 + 4995), 'Kauf und Verkauf von Hand');
  ok(MR.cleanAl([{ id: 'a', s: 'btc', p: 5 }, { id: 'a', s: 'eth', p: 5 }, { id: 'b', s: 'gold', p: -1 }, { s: 'sol', p: 1 }, null]).length === 1 && A({ k: 'alarmX', id: 'a1' }).set.al.length === 0 && A({ k: 'alarmN', id: 'a1', neu: 'a2' }).set.al[0].r === 1 && MR.alText({ s: 'PAXG', p: 4000, d: 1 }).startsWith('Gold über'), 'Kurs-Alarme');
  const ff = MR.tradeTry; ok(ff({ sym: 'BTC', dir: 1, e: 50000, stop: 48000 }, 50000, 9).t.id === 'BTC-9' && /passt nicht zum aktuellen/.test(ff({ sym: 'BTC', dir: 1, e: 50 }, 50000, 9).err) && /Stop passt/.test(ff({ sym: 'BTC', dir: 1, e: 50000, stop: 51000 }, 50000, 9).err) && ff({ sym: 'BTC', dir: 1, e: 40000, stop: 41000 }, 50000, 9).t.stop === 41000 && /Ziel passt/.test(ff({ sym: 'BTC', dir: -1, e: 50000, target: 51000 }, 50000, 9).err), 'Neuer Trade: gleiche Prüfung in App und Telegram'); }
// ---------- Trade-Tagebuch und Abgleich ----------
{
  const near = (a, b) => Math.abs(a - b) < 1e-9; let c = MR.jrCalc({ d: 1, e: 100, x: 110, q: 2, st: 95, f: 0.4 }); ok(near(c.p, 0.1 - 0.004 * 2.1) && near(c.g, 200 * c.p) && near(c.fee, 200 * 0.004 * 2.1) && near(c.r, c.p / 0.05), 'Tagebuch: Gewinn, Gebühren und R');
  c = MR.jrCalc({ d: -1, e: 100, x: 90, f: 0 }); ok(near(c.p, 0.1) && c.g === null && c.r === null, 'Tagebuch: Short ohne Menge nur in Prozent');
  const J = MR.cleanJr([{ s: 'gold', e: 1, x: 2, t1: 5, n: 'x'.repeat(300), w: 'quatsch', f: 99 }, { s: 'BTC', e: 0, x: 2 }, null, { s: 'BTC', e: 1, x: 2, id: 'a<b', t1: 9 }, { s: 'BTC', e: 1, x: 2, id: 'ab', t1: 1 }]); ok(J.length === 2 && J[0].id === 'ab' && J[1].s === 'PAXG' && J[1].n.length === 140 && J[1].w === '' && J[1].f === 0, 'Tagebuch: Einträge werden bereinigt, doppelte fallen weg');
  const t = (s, d, g, w, i) => ({ id: 'i' + i, s, d, e: 100, x: 100 + d * g, q: 1, f: 0, w, t1: Date.UTC(2026, 5, i + 1) }), L = [t('PAXG', -1, 10, 'ziel', 1), t('PAXG', -1, 8, 'ziel', 2), t('PAXG', -1, 9, 'plan', 3), t('BTC', 1, -20, 'bauch', 4), t('BTC', 1, -12, 'bauch', 5), t('BTC', 1, 2, 'bauch', 6)], S = MR.jrStats(L), T = MR.jrTips(S);
  ok(S.n === 6 && S.win === 4 && near(S.g, -3) && S.grp[0].k === 'Gold Short' && S.grp[1].k === 'Bitcoin Long' && near(S.grp[1].g, -30) && S.curve.length === 6 && near(S.curve[5][1], -3) && S.years[0].y === 2026, 'Tagebuch: Auswertung je Wert und Richtung'); ok(/Gold Short bringt dir am meisten/.test(T[0].t) && /Bitcoin Long kostet dich/.test(T[1].t) && /Aus dem Bauch/.test(T[2].t) && MR.jrTips(MR.jrStats(L.slice(0, 3)))[0].c === 'grey' && !MR.jrTips(MR.jrStats([])).length, 'Tagebuch: Hinweise erst ab 5 Trades');
  ok(MR.jrStats(L, { from: Date.UTC(2026, 5, 6) }).n === 2, 'Tagebuch: nur ein Zeitraum');
  const b = { updated: 1, a: 1, k: { x: 1, y: 2 }, l: [{ id: 1, v: 1 }, { id: 2, v: 1 }, { id: 3, v: 1 }] }, l = { a: 1, k: { y: 2, x: 5 }, l: [{ id: 1, v: 9 }, { id: 3, v: 1 }, { id: 7, v: 7 }] }, s = { updated: 5, a: 4, k: { x: 1, y: 3 }, l: [{ id: 1, v: 1 }, { id: 2, v: 1 }, { id: 3, v: 3 }, { id: 8, v: 8 }] }, M = MR.mergeSettings(b, l, s);
  ok(M.a === 4 && M.k.x === 5 && MR.canon(M.l.sort((p, q) => p.id - q.id)) === MR.canon([{ id: 1, v: 9 }, { id: 3, v: 3 }, { id: 7, v: 7 }, { id: 8, v: 8 }]) && MR.canon({ b: 1, a: [2, { d: 1, c: 2 }] }) === '{"a":[2,{"c":2,"d":1}],"b":1}', 'Abgleich: beide Seiten bleiben, Gelöschtes bleibt gelöscht');
}
// ---------- Ein Plan für das ganze Geld, eine Liste für heute ----------
{
  const st = P => P.steps.map(x => x.k + Math.round(x.amt)).join(), J = Date.UTC(2027, 0, 5);
  ok(['low', 'mid', 'high'].every(l => Object.values(MR.PLAN.lv[l].w).reduce((a, b) => a + b, 0) === 100), 'Plan: jede Aufteilung ergibt 100 %');
  let P = MR.planView({ on: true, neu: 5000, lv: 'mid' }, {}); ok(st(P) === 'S1250,R1750,T750,K500,C750' && P.c === 'yellow' && P.total === 5000, 'Plan: 5.000 $ zum Start aufgeteilt');
  P = MR.planView({ on: true, lv: 'mid' }, { S: 1250, R: 1750, T: 750, K: 500, C: 750 }); ok(!P.steps.length && P.c === 'green' && !P.bal, 'Plan: passt so');
  P = MR.planView({ on: true, lv: 'mid' }, { S: 900, R: 1700, T: 700, K: 500, C: 700 }); ok(P.free === 0 && !P.steps.length, 'Plan: ein Verlust ist kein freies Geld');
  P = MR.planView({ on: true, neu: 1000, lv: 'mid' }, { S: 3000, R: 1000, T: 700, K: 500, C: 800 }); ok(!/S/.test(st(P)) && /R/.test(st(P)) && Math.abs(P.steps.reduce((a, x) => a + x.amt, 0) - 1000) < 1, 'Plan: neues Geld geht dorthin, wo etwas fehlt → ' + st(P));
  P = MR.planView({ on: true, lv: 'mid' }, { S: 3000, R: 1000, T: 700, K: 500, C: 0 }, { now: J }); const P2 = MR.planView({ on: true, lv: 'mid', t: J }, { S: 3000, R: 1000, T: 700, K: 500, C: 0 }, { now: J + 864e5 }), P3 = MR.planView({ on: true, lv: 'mid' }, { S: 3000, R: 1000, T: 700, K: 500, C: 0 }, { now: Date.UTC(2027, 5, 1) });
  ok(P.bal && P.over[0].k === 'S' && !P2.bal && !P3.bal, 'Plan: Ausgleich nur im Jänner und nur einmal'); ok(Math.abs(MR.planView({ on: true }, { S: 1000 }, { worstS: 770 }).worstPct - 0.77) < 1e-9, 'Plan: schlimmster Fall');
  const c = MR.cleanPlan({ on: 1, lv: 'x', neu: -5, w: { S: 50, R: 'a', T: 200 }, T: 'abc', z: 99 }); ok(c.lv === 'mid' && c.neu === 0 && c.w.S === 50 && c.w.R === 0 && c.w.T === 100 && c.T === 0 && c.z === 10 && MR.cleanPlan({ w: { S: 0 } }).w === null, 'Plan: Einstellungen werden bereinigt');
  const own = MR.planView({ on: true, neu: 100, w: { S: 1, R: 1 } }, {}); ok(own.own && own.rows[0].soll === 50 && own.rows[2].soll === 0, 'Plan: eigene Anteile auf 100 % umgerechnet');
  // eine Liste
  const T = { c: 'green', title: 'x', method: 'zone', done: false, now: 140, rows: [{ name: 'Bitcoin', sym: 'BTC', now: 100 }, { name: 'Ethereum', sym: 'ETH', now: 40 }] }, zone = { zone: 'strong', buyN: 5, buyMax: 6 }, tr = (act, c) => ({ id: act, name: 'Gold', side: 'Long', label: act, text: 't', act, c });
  let L = MR.todayList({ spot: T, zone, checks: [tr('keep', 'green'), tr('trail', 'yellow'), tr('stopped', 'red')], ev: [{ t: '14:30 Uhr: US-Inflation', s: 'x' }] }), H = MR.todayHead(L);
  ok(L.map(x => x.k + ':' + x.c).join() === 'trade:red,trade:yellow,spot:green,ev:grey' && H.n === 3 && H.c === 'red' && H.t === 'Eine Sache ist dringend', 'Heute: Dringendes zuerst, Termine nur als Hinweis'); ok(/Bitcoin für 100\D\$ und Ethereum für 40\D\$ nachkaufen/.test(L[2].t) && /5 von 6/.test(L[2].s), 'Heute: Nachkauf in einem Satz');
  { // Ohne Betrag: „Ja, heute …“, dazu der Kauftag und die Ampel der Startseite
    const O = { ...T, ohne: true }, eins = q => MR.todayList({ zone, ...q })[0], j = eins({ spot: O }), alt = eins({ spot: { ...O, rows: O.rows.slice(1) } }), A = (L, q) => { const a = MR.ampelHeute(L, { zone, ...q }); return `${a.c}|${a.w}|${a.s}`; };
    ok(j.t === 'Ja, heute Bitcoin nachkaufen' && j.s === 'Auch günstig: Ethereum. Einmal pro Woche reicht.' && !j.rows && j.wer.length === 2 && alt.t === 'Ja, heute Ethereum nachkaufen' && !alt.auch.length && !/\d/.test(JSON.stringify([j.t, j.s, alt.t, alt.s])), 'Heute: Ja ohne Beträge');
    ok(eins({ spot: O, mo: true }).s === 'Auch günstig: Ethereum. Heute ist Montag, dein Kauftag. Einmal pro Woche reicht.' && /^Laut deinem Plan \(Sparplan\)/.test(eins({ spot: { ...O, method: 'dca', rows: O.rows.slice(0, 1) } }).s), 'Heute: Montag ist Kauftag');
    ok(A([j]) === 'green|Kaufen|Bitcoin ist sehr günstig. 5 von 6 Signalen sprechen dafür.' && /^green\|Kaufen\|Montag ist dein Kauftag\. Bitcoin ist/.test(A([j], { mo: true })) && A([alt]) === 'green|Kaufen|Ethereum ist gerade günstig.', 'Ampel: Grün heißt kaufen');
    ok(A([], { next: 'Montag, 28. Dezember' }) === 'yellow|Warten|Wochenziel erreicht. Weiter geht es am Montag, 28. Dezember.' && /wieder ab Anfang Jänner/.test(A([], { next: 'Anfang Jänner', monat: true })) && /^yellow\|Warten\|Heute musst du nichts tun\. Für Bitcoin spricht 1 von 6/.test(A([], { zone: { zone: 'normal', buyN: 1, buyMax: 6, need: 3 } })), 'Ampel: Gelb heißt warten');
    ok(/^red\|Achtung\|Ein Trade braucht dich jetzt/.test(A([{ k: 'trade', c: 'red' }, j])) && /^red\|Achtung\|Bitcoin ist überhitzt: 3 von 4/.test(A([], { zone: { zone: 'hot', hotN: 3, hotMax: 4 } })) && /^yellow\|Warten\|Heute nichts nachkaufen\. Eine Sache/.test(A([{ k: 'task', c: 'yellow' }])) && A([{ k: 'task', c: 'yellow' }, { k: 'task', c: 'yellow' }], { next: 'Montag, 28. Dezember' }) === 'yellow|Warten|Wochenziel erreicht. 2 Sachen sind noch zu tun.', 'Ampel: Rot heißt zuerst etwas sichern'); }
  ok(MR.todayHead(MR.todayList({ spot: { ...T, done: true }, checks: [tr('keep', 'green')] })).t === 'Heute musst du nichts tun', 'Heute: nichts zu tun'); ok(MR.todayList({ spot: { ...T, now: 0, rows: [], title: 'Kaufzone, aber kein Geld in der Kasse' } })[0].k === 'cash', 'Heute: Kaufzone ohne Geld in der Kasse');
  L = MR.todayList({ plan: MR.planView({ on: true, neu: 500 }, {}), crash: { code: 'buy', list: [{ s: 'BTC', n: 1, wide: true }] } }); ok(L[0].k === 'crash' && L[0].c === 'red' && L[1].k === 'plan' && L[1].li.length === 5, 'Heute: Crash vor Aufteilung'); ok(MR.joinDe(['a', 'b', 'c']) === 'a, b und c' && MR.joinDe(['a']) === 'a' && MR.joinDe([]) === '', 'Aufzählung auf Deutsch');
}
// ---------- Ausblick, Termine, offene Trades, Nachrichten ----------
{
  const day = 864e5, T0 = Date.UTC(2025, 0, 1); let q = 11; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647 - 0.5);
  const K = []; let p = 50000; for (let i = 0; i < 720; i++) { const o = p, v = [0, 6].includes(new Date(T0 + i * day).getUTCDay()) ? 0.015 : 0.04; p *= 1 + v * rnd(); K.push({ t: T0 + i * day, o, h: Math.max(o, p) * (1 + v * 0.3 * Math.abs(rnd())), l: Math.min(o, p) * (1 - v * 0.3 * Math.abs(rnd())), c: p, v: 1 }); }
  const now = T0 + 719 * day + 20 * 36e5, O = MR.outlook(K, { now });
  ok(!O.error && O.lo < O.price && O.hi > O.price && O.lo7 < O.lo && O.hi7 > O.hi && O.qLo.length === 41 && O.hit > 0.6 && O.hit <= 1, 'Ausblick: Bereich für morgen, breiter für 7 Tage, mit Selbsttest');
  ok(Math.abs(MR.hitChance(O, O.lo) - 0.1) < 0.02 && Math.abs(MR.hitChance(O, O.hi) - 0.1) < 0.02 && MR.hitChance(O, O.price * 0.7) === 0 && MR.hitChance(O, O.price * 0.9995) > 0.8, 'Chance je Kursziel: Rand des Bereichs 10 %, weit weg 0 %, ganz nah hoch');
  const sat = Date.UTC(2026, 11, 18, 20), wed = Date.UTC(2026, 11, 15, 20), kTo = t => K.filter(b => b.t <= t), w = o => (o.hi - o.lo) / o.price; ok(w(MR.outlook(kTo(sat), { now: sat })) < w(MR.outlook(kTo(wed), { now: wed })) * 0.85, 'Ausblick: vor dem Wochenende kleinere Spanne');
  ok(MR.outlook(K.slice(0, 100), { now }).error, 'Ausblick: zu wenig Tage wird gemeldet');
  // Termine
  const A = MR.agenda(Date.UTC(2026, 11, 23), Date.UTC(2027, 0, 9)), nm = A.map(e => e.type).join(' ');
  ok(nm === 'pce kurz opt zu zu nfp' && A[1].t === Date.UTC(2026, 11, 24, 18) && A[2].t === Date.UTC(2026, 11, 25, 8), 'Terminvorschau: PCE, früher Börsenschluss, Optionsverfall am letzten Freitag, Feiertage, Arbeitsmarkt');
  ok(MR.agenda(Date.UTC(2027, 1, 20), Date.UTC(2027, 1, 28)).some(e => e.type === 'opt' && e.t === Date.UTC(2027, 1, 26, 8)) && MR.agenda(Date.UTC(2027, 11, 28), Date.UTC(2028, 0, 1)).some(e => e.type === 'opt' && e.t === Date.UTC(2027, 11, 31, 8)), 'Optionsverfall: letzter Freitag, auch am Monatsletzten');
  const dp = (y, m, d) => MR.dayPlan(Date.UTC(y, m - 1, d, 11));
  ok(dp(2026, 12, 23).kind === 'wt' && /zwischen 15 und 18 Uhr/.test(dp(2026, 12, 23).text) && /zwischen 14 und 17 Uhr/.test(dp(2027, 3, 16).text) && dp(2026, 12, 25).kind === 'zu' && dp(2026, 12, 26).kind === 'we', 'Üblicher Tagesverlauf: Werktag, US-Feiertag, Wochenende, Zeitumstellung');
  // Offene Trades
  const T = MR.cleanTrades([{ sym: 'gold', dir: 1, e: 100, stop: 95, t: 5 }, { sym: 'BTCUSDT', dir: '-1', e: '200', stop: 'x', target: -3 }, { sym: 'ETH' }, null, { sym: 'SOL', e: 50, dir: 1, stop: 48, s0: 45, src: 'trend', id: 'a<b>' }]);
  ok(T.length === 3 && T[0].sym === 'PAXG' && T[0].s0 === 95 && T[1].dir === -1 && T[1].stop === null && T[1].target === null && T[2].s0 === 45 && T[2].id === 'ab', 'Offene Trades werden bereinigt (Gold = PAXG, falsche Werte raus)');
  const o = { price: 110, S: 0.03, atr: 3, lo3: 106, hi3: 112, qLo: O.qLo, qHi: O.qHi }, tr = (x, c) => MR.tradeCheck({ id: 'x', sym: 'BTC', dir: 1, e: 100, stop: 95, s0: 95, target: null, qty: null, t: 0, src: 'own', ...x }, o, c), up = { total: 0.4, verdict: { label: 'Kaufen' } }, dn = { total: -0.4, verdict: { label: 'Verkaufen' } };
  let c = tr({}, { amp: up }); ok(c.act === 'trail' && c.newStop === 105.7 && Math.abs(c.r - 2) < 1e-9 && /5,7 % Gewinn/.test(c.text), 'Trade im Plus: Stop unter das Tief der letzten 3 Tage nachziehen');
  c = tr({ stop: 106 }, { amp: up }); ok(c.act === 'keep' && c.c === 'green' && c.pStop > 0 && c.pStop < 1, 'Stop schon eng genug: laufen lassen');
  c = tr({ e: 109, stop: 104, s0: 104 }, { amp: up }); ok(c.act === 'keep', 'Unter +1 R bleibt der Stop, wo er ist');
  c = tr({ stop: 111 }, {}); ok(c.act === 'stopped' && c.c === 'red', 'Stop erreicht: schließen');
  c = tr({ target: 109 }, {}); ok(c.act === 'target' && c.c === 'green', 'Ziel erreicht: Gewinn mitnehmen');
  c = tr({ e: 109, stop: null, s0: null }, {}); ok(c.act === 'set' && c.newStop === 105.7 && /unter dem Tief/.test(c.text), 'Ohne Stop: Vorschlag knapp unter dem 3-Tage-Tief');
  c = tr({ e: 109, stop: 104, s0: 104 }, { amp: dn, t4: -1 }); ok(c.act === 'wind' && c.c === 'yellow' && c.why.filter(w => w.c === 'red').length === 2, 'Indikatoren dagegen: Gegenwind, Stop nicht lockern');
  c = tr({ e: 109, stop: 104, s0: 104 }, { news: { warn: { title: 'Börse gehackt', src: 'X' } } }); ok(c.act === 'risk' && c.c === 'red', 'Risikomeldung zum Wert: schließen prüfen');
  c = tr({ src: 'trend' }, { rule: { code: 'exit' } }); ok(c.act === 'close', 'Trend-Trade: Trend gebrochen, schließen');
  c = tr({ src: 'trend' }, { rule: { code: 'in', stop: 103 } }); ok(c.act === 'trail' && c.newStop === 103, 'Trend-Trade: Stop laut Trend-Regel');
  c = MR.tradeCheck({ sym: 'BTC', dir: -1, e: 120, stop: 126, s0: 126, src: 'own' }, o, {}); ok(c.act === 'trail' && c.newStop === 113 && Math.abs(c.pl - 1 / 12) < 1e-9, 'Short: Stop nach unten nachziehen, Gewinn richtig gerechnet');
  c = tr({ e: 109, stop: 100, s0: 100, qty: 20 }, { acc: 1000 }); ok(c.why.some(w => /18 % von deinem Konto \(1.000 \$\)/.test(w.text)), 'Zu großes Risiko wird gemeldet');
  ok(MR.tradeCheck({ sym: 'QQQ', dir: 1, e: 1 }, null).act === 'nodata' && MR.tradeCheck({ sym: 'BTC', dir: 1, e: null, stop: null, src: 'own' }, o, { amp: dn }).act === 'wind', 'Fehlende Kurse und unvollständige Positionen brechen nichts');
  c = tr({ e: 109, stop: 104, s0: 104 }, { ev: [{ type: 'cpi', name: 'US-Inflation (CPI)', impact: 'hoch', when: 'Morgen 14:30 Uhr' }] }); ok(c.why.some(w => /Morgen 14:30 Uhr US-Inflation .*1,8-mal/.test(w.text)), 'Wichtiger Termin steht beim Trade');
  // Zwischendurch berührt: Es zählen nur Kerzen nach dem Eintrag
  const bars = [[1000, 90, 111], [2000, 99, 118], [3000, 108, 111]], tb = (x, c) => MR.tradeCheck({ id: 'x', sym: 'BTC', dir: 1, e: 109, stop: 104, s0: 104, target: null, qty: null, t: 1500, ts: 1500, src: 'own', ...x }, { ...o, bars }, { now: Date.UTC(2026, 11, 23, 20), ...c });
  c = tb({}); ok(c.act === 'touched' && c.c === 'red' && /99,00\s\$/.test(c.text), 'Stop zwischendurch berührt: nachfragen, ob der Trade noch offen ist');
  ok(tb({ ts: 2500 }).act === 'keep' && tb({ ts: 0 }).act === 'keep', 'Ältere Kerzen zählen nicht, ohne Zeitpunkt keine Meldung');
  c = tb({ target: 117, stop: 95, s0: 95 }); ok(c.act === 'target' && /118,00/.test(c.text), 'Ziel zwischendurch erreicht: nachfragen');
  c = tb({ src: 'trend' }, { rule: { code: 'in', stop: 104 } }); ok(c.act === 'wait' && c.c === 'yellow' && /Tagesschluss um 1 Uhr/.test(c.text), 'Trend-Trade unter dem Stop: Der Tagesschluss zählt');
  c = MR.tradeCheck({ sym: 'BTC', dir: -1, e: 109, stop: 115, s0: 115, src: 'own', ts: 1500 }, { ...o, bars }, {}); ok(c.act === 'touched' && /über deinem Stop/.test(c.text), 'Short: Stop oben berührt');
  ok(MR.closeAt(Date.UTC(2026, 11, 23, 20)) === '1 Uhr' && MR.closeAt(Date.UTC(2026, 6, 23, 20)) === '2 Uhr', 'Tagesschluss: im Winter 1 Uhr, im Sommer 2 Uhr');
  ok(MR.tradeSort([{ act: 'keep' }, { act: 'trail' }, { act: 'stopped' }]).map(x => x.act).join() === 'stopped,trail,keep', 'Das Dringendste zuerst');
  ok(O.bars.length === 30 && O.bars[29][0] === K[719].t, 'Ausblick liefert die letzten 30 Tage mit');
  // Flash Crash
  const cl = MR.crashLevels('BTC', 47300); ok(cl.pre === 42570 && cl.lv.join() === '40210,37840,35480' && MR.crashLevels('SOL', 60).pct.join() === '24,32,40' && MR.crashLevels('BTC', 0) === null, 'Crash-Kaufkurse: 15, 20 und 25 % unter dem Abendkurs, Alts tiefer');
  ok([47000, 42500, 40200, 37000, 30000].map(p => MR.crashStage('BTC', 47300, p)).join() === '0,0.5,1,2,3' && MR.crashStage('BTC', null, 5) === 0, 'Crash-Stufen');
  ok(MR.crashRef(null, 47312.44) === 47312.4 && MR.crashRef(47000, 49000) === 47000 && MR.crashRef(47000, 49500) === 49500 && MR.crashRef(47000, 44000) === 44000 && MR.crashRef(47000, 0) === 47000, 'Bezugskurs ändert sich erst ab 5 % Abweichung');
  let cp = MR.crashPlan({ w: { BTC: 70, ETH: 10, SOL: 10, XRP: 10 }, crash: 900 }, { BTC: 47300, ETH: 1525, SOL: 58.9, XRP: 0.767 }); ok(cp.rows.length === 4 && Math.abs(cp.rows[0].amt - 210) < 1e-9 && Math.abs(cp.rows[3].amt - 30) < 1e-9 && Math.abs(cp.rows[0].parts[0].qty - 210 / 40210) < 1e-12, 'Kaufzettel: drei gleiche Teile nach Plan-Anteilen');
  cp = MR.crashPlan({ w: { BTC: 70, ETH: 10, SOL: 10, XRP: 10 }, crash: 150 }, { BTC: 47300, ETH: 1525 }); ok(Math.abs(cp.rows[0].amt - 50) < 1e-9 && cp.rows.slice(1).every(r => r.amt === 0) && cp.rows[2].parts.length === 0, 'Kleine Crash-Kasse: Beträge unter 10 $ gehen an Bitcoin');
  ok(MR.crashPlan({ w: {}, crash: 0 }, { BTC: 100 }).rows[0].sym === 'BTC' && MR.cleanSpot({ crash: '250' }).crash === 250 && MR.cleanSpot({ crash: -5 }).crash === 0, 'Crash-Kasse wird geprüft, ohne Plan zählt Bitcoin');
  // Nachrichten
  const N = [{ title: 'Bitcoin crash deepens as outflows grow', t: now - 36e5, src: 'A', link: 'https://a', s: -1 }, { title: 'Crypto exchange hacked, funds stolen', t: now - 2 * 36e5, src: 'B', link: 'https://b', s: -1 }, { title: 'Neue Bäckerei eröffnet', t: now - 36e5, src: 'C', link: 'https://c', s: 0 }, { title: 'Goldpreis steigt weiter', t: now - 3 * 36e5, src: 'D', link: 'https://d', s: 1 }, { title: 'Bitcoin alt', t: now - 40 * 36e5, src: 'E', link: 'https://e', s: 1 }], nt = MR.newsTop(N, now, ['PAXG'], 2);
  ok(nt.n === 3 && nt.pos === 1 && nt.neg === 2 && /hacked/.test(nt.top[0].title) && /Goldpreis/.test(nt.top[1].title), 'Nachrichten: Risiko zuerst, dann eigene Werte, Unwichtiges raus');
  ok(MR.tick(1.68732) === 1.687 && MR.tick(28765.4) === 28770 && MR.tick(0.16234) === 0.1623 && MR.tick(3946.2) === 3946 && MR.pxT(1.687) === '1,687\u00a0$' && MR.kurz(199.5, 220) === '200', 'Orderpreise mit vier Stellen, Bereiche einheitlich gerundet');
  ok(MR.kurz(44989) === (45000).toLocaleString('de-AT') && MR.kurz(0.74163) === '0,742' && MR.chanceTxt(0.01) === 'unter 3\u00a0%' && MR.chanceTxt(0.137) === 'etwa 15\u00a0%' && MR.chanceTxt(0.95) === 'über 90\u00a0%', 'Runde Kurse und Chancen');
}
// Geld-Rotation
{ const D = 864e5, Mo = Date.UTC(2026, 11, 21); ok(MR.rotWeek(Mo) === Mo && MR.rotWeek(Mo + 6.9 * D) === Mo && MR.rotWeek(Mo - 1) === Mo - 7 * D, 'Rotation: Woche beginnt am Montag');
  const bars = (n, f, end = Mo + 3 * D) => Array.from({ length: n }, (_, i) => ({ t: end - (n - 1 - i) * D, c: f(n - 1 - i) })), up = bars(420, i => 100 * (1 - i * 0.001) * (1 + (i % 2) * 0.01)), dn = bars(420, i => 100 * (1 + i * 0.002) * (1 + (i % 2) * 0.02));
  const a = MR.rotStat(up, { asOf: Mo }), g = MR.rotStat(up, { asOf: Mo, wd: true }); ok(a.d === Mo - D && a.p > a.sma && g.d === Mo - 3 * D && Math.abs(a.vol - 0.01 * Math.sqrt(365)) < 0.02 && MR.rotStat(up.slice(-150), {}) === null, 'Rotation: Stand vor Montag, Gold und Aktien nur Werktage, zu wenig Tage ergibt nichts');
  const S = (p, s, v) => ({ p, sma: s, vol: v, d: Mo - D }), P = (st, z, c) => MR.rotPlan(st, z, c).w;
  ok(JSON.stringify(P({ B: S(110, 100, 0.6), G: S(110, 100, 0.15), A: S(110, 100, 0.18) }, false, { lv: 'mid' })) === '{"B":0.15,"G":0.45,"A":0.4,"C":0}', 'Rotation: alle im Aufwärtstrend, Anteile nach Schwankung, zusammen 100 %');
  ok(JSON.stringify(P({ B: S(66, 100, 0.58), G: S(84, 100, 0.27), A: S(99, 100, 0.23) }, true, {})) === '{"B":0.1,"G":0,"A":0,"C":0.9}' && P({ B: S(66, 100, 0.58), G: S(84, 100, 0.27), A: S(99, 100, 0.23) }, false, {}).C === 1, 'Rotation: Abwärtstrend in USDC, Bitcoin in der Kaufzone halb');
  ok(P({ B: S(110, 100, 0.1), G: S(90, 100, 0.2), A: S(90, 100, 0.2) }, false, { lv: 'high' }).B === 0.25 && ['low', 'mid', 'high'].every(lv => { for (let k = 0; k < 300; k++) { const r = () => 0.05 + Math.abs(Math.sin(k * 7.3 + lv.length)) * 0.9, w = P({ B: S(110, 100, r()), G: S(110, 100, r() * 0.4 + 0.03), A: S(110, 100, r() * 0.3 + 0.04) }, false, { lv }); const sum = w.B + w.G + w.A + w.C; if (Math.abs(sum - 1) > 1e-6 || w.C < 0) return false; } return true; }), 'Rotation: nie mehr als 100 %');
  const st = { B: S(110, 100, 0.6), G: S(90, 100, 0.15), A: S(110, 100, 0.18) }, px = { B: 110, G: 90, A: 110 }; let c = MR.cleanRot({ amt: 1000 }), pl = MR.rotPlan(st, false, c), M = MR.rotMoves(pl, c, px); ok(M.start && M.act && M.moves.length === 2 && Math.abs(M.moves.reduce((x, m) => x + m.d, 0) + M.tgt.C * 1000 - 1000) < 1e-6, 'Rotation: Start mit Beträgen');
  c = MR.rotDone(c, M, px, Mo); ok(c.inn === 1000 && c.h.t0 === Mo && !MR.rotMoves(pl, c, px).act, 'Rotation: nach „Erledigt“ ist nichts zu tun'); ok(Math.abs(MR.rotValue(c.h, { B: 121, G: 90, A: 110 }).total - 1000 - c.h.B.u * 0.1) < 1e-6, 'Rotation: Topf wächst mit den Kursen');
  M = MR.rotMoves(MR.rotPlan({ ...st, A: S(90, 100, 0.18) }, false, c), c, px); ok(M.act && M.moves[0].k === 'A' && M.moves[0].all && M.moves[0].d < 0, 'Rotation: Trend dreht, ganz verkaufen'); M = MR.rotMoves(MR.rotPlan({ ...st, A: null }, false, c), c, px); ok(!M.moves.some(m => m.k === 'A') && Math.abs(M.tgt.A - M.V.w.A) < 1e-9, 'Rotation: ohne Kurs nichts verschieben');
  ok(MR.rotMoves(pl, { ...c, h: { ...c.h, A: { u: c.h.A.u * 0.6, p: 110 }, C: c.h.C + c.h.A.u * 0.4 } }, px).act, 'Rotation: ab 10 Punkten Abweichung nachstellen'); const x = MR.cleanRot({ lv: 'x', use: { B: false }, amt: -5, h: { t: 1, B: { u: 'a', p: 2 }, G: { u: 5, p: 3 } } }); ok(x.lv === 'mid' && x.use.B === false && x.use.A === true && x.amt === 0 && !x.h.B && x.h.G.u === 5 && MR.cleanRot(null).h === null, 'Rotation: Einstellungen werden bereinigt'); }
// Chancen-Topf
{ const D = 864e5, Mo = Date.UTC(2026, 11, 21), S = (p, s, v) => ({ p, sma: s, vol: v, d: Mo - D }), st = { B: S(110, 100, 0.6), G: S(90, 100, 0.15), A: S(110, 100, 0.18) }, core = c => MR.rotPlan(st, false, c), X = (p, sma, hi, r) => ({ p, sma, hi, r, d: Mo - D });
  const A = MR.ALT.A, per = Object.groupBy ? Object.groupBy(A, a => a.t) : A.reduce((o, a) => ((o[a.t] = o[a.t] || []).push(a), o), {}); ok(A.length === 20 && new Set(A.map(a => a.s)).size === 20 && A.every(a => a.w && a.g && [0, 1, 2].includes(a.f) && MR.ALT.T.some(t => t.k === a.t) && !MR.isMeme(a.s)) && Object.keys(per).length === 4, 'Chancen-Topf: 20 Projekte in 4 Themen, keine Memes');
  const k = Array.from({ length: 140 }, (_, i) => ({ t: Mo - (138 - i) * D, c: 50 + i })), x = MR.altStat(k, Mo); ok(x.d === Mo - D && x.p === 187 && x.hi === 187 && Math.abs(x.sma - 137.5) < 1e-9 && Math.abs(x.r - (187 / 97 - 1)) < 1e-4 && MR.altStat(k.slice(-90), Mo) === null, 'Chancen-Topf: Stand vor Montag, 100-Tage-Linie, 60-Tage-Hoch, 90 Tage');
  const c0 = { BTC: X(110, 100, 120, 0.1), SUI: X(2, 1.5, 2, 0.5), SOL: X(90, 80, 90, 0.4), ETH: X(3000, 2500, 3000, 0.3), TAO: X(400, 300, 400, 0.6), VVV: X(30, 20, 30, 0.9), RENDER: X(5, 3, 5, 0.8), HYPE: X(70, 60, 80, 0.5), LINK: X(20, 25, 20, 0.2), AAVE: X(200, 150, 200, 0.05) }; let cfg = MR.cleanRot({ amt: 1000 }), ap = MR.altPlan(c0, cfg);
  ok(ap.open && ap.cand.map(a => a.s).join() === 'VVV,RENDER,TAO,SUI,SOL,ETH' && ap.n === 9 && ap.themes[0].k === 'ki' && ap.themes[0].best.s === 'VVV' && !ap.rows.find(a => a.s === 'HYPE').buy && !ap.rows.find(a => a.s === 'AAVE').buy, 'Chancen-Topf: nur Ausbrüche über der Linie, stärker als Bitcoin');
  const px = { B: 110, G: 90, A: 110, X: Object.fromEntries(Object.entries(c0).map(([s, v]) => [s, v.p])) }; let M = MR.rotMoves(core(cfg), cfg, px, ap), alt = M.moves.filter(m => m.k === 'X'), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  ok(alt.map(m => m.s).sort().join() === 'RENDER,SOL,SUI,VVV' && alt.every(m => Math.abs(m.d - 20) < 1e-9) && Math.abs(M.tgt.X - 0.08) < 1e-9 && Math.abs(sum(M.tgt) - 1) < 1e-9 && Math.abs(M.moves.reduce((a, m) => a + m.d, 0) + M.to.C * 1000 - 1000) < 1e-6, 'Chancen-Topf: höchstens 2 je Thema, je Coin 2 %, zusammen 100 %');
  cfg = MR.rotDone(cfg, M, px, Mo); ok(cfg.h.X.SUI.u === 20 && cfg.h.X.SUI.e === 2 && cfg.h.X.SUI.t === Mo && Math.abs(MR.rotValue(cfg.h, px).total - 1000) < 1e-6 && !MR.rotMoves(core(cfg), cfg, px, ap).act, 'Chancen-Topf: nach „Erledigt“ ist nichts zu tun');
  let px2 = { ...px, X: { ...px.X, SUI: 8 } }; M = MR.rotMoves(core(cfg), cfg, px2, MR.altPlan({ ...c0, SUI: X(8, 3, 8, 2) }, cfg)); const cut = M.moves.find(m => m.s === 'SUI'); ok(cut && cut.why === 'gewinn' && !cut.all && Math.abs(M.X.SUI / M.V.total - 0.06) < 1e-9 && !M.core && M.moves.length === 1, 'Chancen-Topf: über dem Dreifachen Gewinn mitnehmen, der Rest bleibt unberührt');
  let c2 = MR.rotDone(cfg, M, px2, Mo + 7 * D); ok(c2.h.X.SUI.e === 2 && c2.h.X.SUI.t === Mo && c2.h.X.SUI.p === 8 && Math.abs(MR.rotValue(c2.h, px2).total - M.V.total) < 1e-6 && Math.abs(c2.h.B.u - cfg.h.B.u) < 1e-9, 'Chancen-Topf: Kaufkurs bleibt gemerkt, Geld geht nicht verloren');
  M = MR.rotMoves(core(cfg), cfg, px, MR.altPlan({ ...c0, SUI: X(1.4, 1.5, 2, 0.2) }, cfg)); ok(M.moves.length === 2 && M.moves[0].s === 'SUI' && M.moves[0].all && M.moves[0].why === 'linie' && M.moves[1].s === 'ETH' && M.moves[1].why === 'neu', 'Chancen-Topf: unter der Linie raus, der Nächste rückt nach');
  M = MR.rotMoves(core(cfg), cfg, px, MR.altPlan({ ...c0, BTC: X(90, 100, 120, -0.1) }, cfg)); ok(M.moves.filter(m => m.k === 'X').length === 4 && M.moves.every(m => m.k !== 'X' || (m.all && m.why === 'btc')) && M.to.X === 0, 'Chancen-Topf: Bitcoin unter der Linie, alles raus');
  M = MR.rotMoves(core(cfg), { ...cfg, use: { ...cfg.use, X: false } }, px, ap); ok(M.moves.length === 4 && M.moves.every(m => m.why === 'aus'), 'Chancen-Topf: ausgeschaltet, alles raus'); M = MR.rotMoves(core(cfg), cfg, px, null); ok(!M.act && Math.abs(M.tgt.X - 0.08) < 1e-9, 'Chancen-Topf: ohne Daten bleibt alles, wie es ist');
  { const { SUI, ...r1 } = c0; M = MR.rotMoves(core(cfg), cfg, px, MR.altPlan(r1, cfg)); ok(!M.moves.some(m => m.s === 'SUI') && M.X.SUI === 20, 'Chancen-Topf: fehlt ein Kurs, bleibt der Coin'); }
  const full = MR.cleanRot({ amt: 0, inn: 1000, use: { G: false }, h: { t: 1, C: 5, B: { u: 300, p: 110 }, G: { u: 0, p: 1 }, A: { u: 695, p: 110 } } }), pf = MR.rotPlan({ B: S(110, 100, 0.4714), G: null, A: S(110, 100, 0.2) }, false, full); M = MR.rotMoves(pf, full, px, ap); ok(M.act && !M.core && M.moves[0].k === 'A' && Math.abs(M.moves[0].d + 75) < 1e-6 && Math.abs(M.moves.reduce((a, m) => a + m.d, 0) - 5) < 1e-6 && M.to.C < 1e-9, 'Chancen-Topf: ohne USDC zahlt der größte Anteil');
  const low = MR.altPlan(c0, { lv: 'low' }), high = MR.altPlan(c0, { lv: 'high' }); ok(low.share === 0.01 && high.share === 0.03 && Math.abs(high.cut - 0.09) < 1e-9 && MR.altPlan({}, {}) === null, 'Chancen-Topf: Anteil nach Risiko');
  const cl = MR.cleanRot({ h: { t: 1, C: 1, X: { SUI: { u: 5, p: 2 }, 'x<b>': { u: 1, p: 1 }, BAD: { u: -1, p: 1 } } } }); ok(JSON.stringify(cl.h.X) === '{"SUI":{"u":5,"p":2,"e":2,"t":0}}' && cl.use.X === true && MR.cleanRot({ h: { t: 1 } }).h.X === undefined, 'Chancen-Topf: Einstellungen werden bereinigt');
  ok(MR.rotSplit({ B: 0.1, A: 0.4, G: 0, X: 0.04, C: 0.46 }) === 'Bitcoin 10 %, Aktien 40 %, Chancen 4 %, USDC 46 %', 'Chancen-Topf: Aufteilung in Worten'); }
// Haushalt
{ const now = Date.UTC(2026, 11, 24, 8, 0), g = t => MR.liesGeld(t, now), kurz = t => { const x = g(t); return x && [x.a, x.k, x.d.slice(5), x.c, x.sicher ? 1 : 0].join(' '); };
  ok(kurz('12,50 Essen') === '12.5 -1 12-24 Essen 1' && kurz('Ausgabe 45 € Tanken gestern') === '45 -1 12-23 Unterwegs 1' && kurz('Spar 23,80') === '23.8 -1 12-24 Essen 1' && kurz('am 20.12. 1.200 € Miete') === '1200 -1 12-20 Wohnen 1' && kurz('9.99 Netflix') === '9.99 -1 12-24 Abos 1' && kurz('Bezahlt 30 für Friseur am Montag') === '30 -1 12-21 Gesundheit 1', 'Haushalt: Ausgaben aus einem Satz');
  ok(kurz('Einnahme 500 Verkauf Kleinanzeigen') === '500 1 12-24 Einnahme 1' && kurz('Gehalt 2.150,40') === '2150.4 1 12-24 Einnahme 1' && kurz('100') === '100 -1 12-24 Sonstiges 0' && kurz('3 x 4 Dinge').endsWith('0') && g('hallo') === null && g('15 € Döner').n === 'Döner' && g('ausgabe 12 essen am 30.12.').d === '2025-12-30', 'Haushalt: Einnahmen, Unklares, Tage in der Vergangenheit');
  const id = i => 'h' + i, S = { hh: { t0: Date.UTC(2026, 9, 5), lim: 500, sav: 200, g: { n: 'Notgroschen', a: 3000, h: 1200, d: '2027-06-30' } }, hf: [{ id: 'a', n: 'Gehalt', a: 2100, k: 1 }, { id: 'b', n: 'Miete', a: 700, k: -1 }, { id: 'c', n: 'Versicherung', a: 600, k: -1, e: 12 }, { id: 'd', n: 'GIS', a: 45, k: -1, e: 3 }, { id: 'x', n: '', a: 5 }], hv: [{ id: 'e1', d: '2026-12-24', a: 20, k: -1, c: 'Essen', n: 'Billa' }, { id: 'e2', d: '2026-12-03', a: 280, k: -1, c: 'Essen' }, { id: 'e3', d: '2026-12-10', a: 60, k: 1 }, { id: 'e4', d: '2026-11-10', a: 90, k: -1, c: 'Freizeit' }, { id: 'e5', d: '2026-08-10', a: 33, k: -1, c: 'Essen' }, { id: 'e6', d: '2026-13-10', a: 33 }, { id: 'e1', d: '2026-12-01', a: 1 }], hm: [] }, c = { ...S, hh: MR.cleanHh(S.hh), hf: MR.cleanHf(S.hf), hv: MR.cleanHv(S.hv), hm: MR.cleanHm(S.hm) }, v = MR.hhView(c, now);
  ok(c.hf.length === 4 && c.hv.length === 5 && c.hv[0].id === 'e1' && v.fi === 2100 && v.fo === 765 && v.vo === 300 && v.vi === 60 && v.left === 8 && v.rest === 200 && Math.abs(v.tag - 27.5) < 1e-9 && v.noch === 7.5 && v.c === 'green' && v.frei === 635 && v.not === 3795, 'Haushalt: Was heute noch drin ist und was übrig bleibt');
  ok(v.g.fehlt === 1800 && v.g.mon === 9 && v.g.n === 'Notgroschen' && v.g.fertig === '2027-09-01' && v.g.bis === 6 && v.g.noetig === 300 && Math.abs(v.g.p - 0.4) < 1e-9, 'Haushalt: Sparziel mit Datum'); ok(MR.hhView({ ...c, hv: [...c.hv, { id: 'z', d: '2026-12-20', a: 250, k: -1, c: 'Freizeit', n: '' }] }, now).c === 'red' && MR.hhView({ ...c, hv: [...c.hv, { id: 'z', d: '2026-12-20', a: 190, k: -1, c: 'Freizeit', n: '' }] }, now).c === 'yellow' && MR.hhView({}, now).c === 'grey' && MR.hhView({}, now).da === false, 'Haushalt: Ampel');
  { const n = { hh: MR.cleanHh({ t0: Date.UTC(2026, 11, 24, 7), lim: 620 }), hf: [], hm: [], hv: MR.cleanHv([{ id: 'a', d: '2026-12-24', a: 10, k: -1, c: 'Essen' }]) }, a = MR.hhView(n, now), b = MR.hhView({ ...n, hv: MR.cleanHv([...n.hv, { id: 'b', d: '2026-12-02', a: 100, k: -1 }]) }, now); ok(a.limM === 160 && a.ant === 24 && a.noch === 10 && a.lim === 620 && b.limM === 620 && b.ant === 0 && MR.hhView(n, Date.UTC(2027, 0, 5)).limM === 620, 'Haushalt: Start mitten im Monat zählt anteilig'); }
  const J = Date.UTC(2027, 0, 2, 3, 0), r = MR.hhRoll(c, J); ok(r.hv.length === 4 && r.hm.find(x => x.id === '2026-12').fo === 765 && r.hm.find(x => x.id === '2026-08').vo === 33 && r.hm.find(x => x.id === '2026-08').c.Essen === 33 && MR.hhRoll({ ...c, ...r }, J) === null, 'Haushalt: Monatswechsel, Altes zusammengefasst, nur einmal'); const m = MR.hhView({ ...c, ...r }, J).monate; ok(m[0].id === '2026-12' && m[0].i === 2160 && m[0].o === 1065 && m[0].r === 1095 && m.find(x => x.id === '2026-08').k[0][1] === 33, 'Haushalt: frühere Monate'); ok(MR.hhRoll({ ...c, hh: MR.cleanHh({ t0: J }), hv: [] }, J) === null, 'Haushalt: Monate vor dem Start entstehen nicht');
  const st = { hv: [], hh: MR.cleanHh(null), todo: [], trades: [] }; let a = MR.act(st, { k: 'geld', e: { id: 'q', ...g('12,50 Billa') } }, { now }); ok(a.set.hv[0].c === 'Essen' && a.set.hh.t0 === now && a.t === '12,50 € bei Essen eingetragen (Billa).' && MR.act(st, { k: 'geld', e: { id: 'q', a: 0 } }, { now }).err, 'Haushalt: eintragen'); }
// Aufgaben
{ const now = Date.UTC(2026, 11, 24, 8, 0), k = t => { const x = MR.liesAufgabe(t, now); return x && `${x.n}|${x.d}|${x.r}|${x.pre ? 1 : 0}`; };
  for (const [t, e] of [['Aufgabe Müll rausbringen jeden Montag', 'Müll rausbringen|2026-12-28|w|1'], ['Erinnere mich morgen an die Steuer', 'Steuer|2026-12-25||1'], ['Erinnere mich morgen an den Zahnarzt', 'Zahnarzt|2026-12-25||1'], ['Aufgabe Anna anrufen', 'Anna anrufen|||1'], ['Aufgabe Steuer bis 15.1.', 'Steuer|2027-01-15||1'], ['Aufgabe Miete überweisen jeden 1.', 'Miete überweisen|2027-01-01|m|1'], ['Aufgabe Training täglich', 'Training|2026-12-24|t|1'], ['Aufgabe Zahnarzt am Dienstag um 15 Uhr', 'Zahnarzt um 15 Uhr|2026-12-29||1'], ['Aufgabe Oma anrufen heute Abend', 'Oma anrufen (Abend)|2026-12-24||1'], ['todo Reifen wechseln in 2 Wochen', 'Reifen wechseln|2027-01-07||1'], ['Aufgabe Auto putzen', 'Auto putzen|||1'], ['Aufgabe Donnerstag Einkaufen', 'Einkaufen|2026-12-31||1'], ['Aufgabe Pickerl am 3. März', 'Pickerl|2027-03-03||1'], ['Aufgabe Morgenroutine planen', 'Morgenroutine planen|||1'], ['Aufgabe Geburtstag Papa jedes Jahr am 5.4.', 'Geburtstag Papa|2027-04-05|j|1'], ['Aufgabe 3 Äpfel kaufen am Wochenende', '3 Äpfel kaufen|2026-12-26||1'], ['Milch kaufen', 'Milch kaufen|||0']]) ok(k(t) === e, `Aufgabe: „${t}“ → ${k(t)}`); ok(k('Aufgabe') === null, 'Aufgabe: ohne Text nichts');
  let L = MR.cleanTodo([{ id: 'a', n: 'Müll', d: '2026-12-21', r: 'w', t: 1 }, { id: 'b', n: 'Steuer', d: '2026-12-24', t: 2 }, { id: 'c', n: 'Miete', d: '2026-12-31', r: 'm', t: 3 }, { id: 'd', n: 'Irgendwann', r: 'w', t: 4 }, { id: 'e', n: 'Alt', x: now - 864e5 }, { id: 'f', n: 'Älter', x: now - 2 * 864e5 }, { id: 'g', n: '', t: 1 }, { id: 'h', n: 'Später', d: '2027-03-01' }]); const v = MR.todoView(L, now); ok(L.length === 7 && L.find(x => x.id === 'd').r === '' && L.find(x => x.id === 'c').a === 31 && v.spaet[0].id === 'a' && v.heute[0].id === 'b' && v.bald[0].id === 'c' && v.ohne.length === 1 && v.spaeter.length === 1 && v.woche === 2 && v.serie === 2 && v.n === 5, 'Aufgaben: überfällig, heute, bald, ohne Datum, Serie');
  let d = MR.todoDone(L, 'a', now); ok(d.d === '2026-12-28' && d.L.find(x => x.id === 'a').d === '2026-12-28' && d.L.filter(x => x.x).length === 3, 'Aufgaben: Wiederholung kommt am nächsten Termin wieder'); let c = MR.todoDone(L, 'c', Date.UTC(2026, 11, 31, 9)); ok(c.d === '2027-01-31' && MR.todoDone(c.L, 'c', Date.UTC(2027, 0, 31, 9)).d === '2027-02-28' && MR.todoDone(MR.todoDone(c.L, 'c', Date.UTC(2027, 0, 31, 9)).L, 'c', Date.UTC(2027, 1, 28, 9)).d === '2027-03-31', 'Aufgaben: Monatsende bleibt Monatsende'); ok(MR.todoDone(L, 'b', now).L.find(x => x.id === 'b').x === now && MR.todoDone(L, 'e', now) === null, 'Aufgaben: einmalig abgehakt, nicht zweimal');
  ok(['2026-12-21', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28', '2027-01-15', '2028-01-15', ''].map(x => MR.todoWann(x, now)).join('|') === 'seit 3 Tagen überfällig|seit gestern überfällig|heute|morgen|Montag|15.1.|15.1.2028|', 'Aufgaben: Tage in Worten'); const h = MR.todoHeute(L, now, 1); ok(h.n === 2 && h.mehr === 1 && h.L[0].s === 'Seit 3 Tagen überfällig. Wiederholt sich jede Woche.', 'Aufgaben für heute'); const tl = MR.todayList({ tasks: h.L, ev: [] }); ok(tl[0].k === 'task' && MR.todayHead(tl).c === 'yellow', 'Aufgaben stehen in „Das machst du heute“, ohne Alarm-Rot');
  ok(MR.act({ todo: L, trades: [] }, { k: 'done', id: 'a' }, { now }).t === 'Erledigt: Müll. Kommt wieder: Montag.' && MR.act({ todo: L, trades: [] }, { k: 'done', id: 'zz' }, { now }).err && MR.act({ todo: [], trades: [] }, { k: 'todo', t: { id: 'n', ...MR.liesAufgabe('Aufgabe Müll morgen', now), t: now } }, { now }).t === 'Aufgabe gemerkt: Müll, morgen.', 'Aufgaben: eintragen und abhaken'); const u = { todo: L, trades: [], updated: 1 }, q = MR.act(u, { k: 'done', id: 'b' }, { now }), b0 = MR.backOf(u, q), n2 = { ...u, ...q.set }; ok(MR.canon(MR.undo(n2, b0).set.todo) === MR.canon(L), 'Aufgaben: rückgängig'); }
// Märkte, Aktien und Ausblenden
{ const D = 864e5, now = Date.UTC(2026, 11, 31, 6), L = Math.floor(now / D), K = (n, f) => Array.from({ length: n }, (_, i) => ({ t: (L - n + 1 + i) * D, c: f(i) })), a = MR.aktieStat(K(400, i => 100 + i * 0.1), now);
  ok(a && a.d === '2026-12-30' && a.p > a.sma && a.r > 0.05 && a.r < 0.08 && a.ch > 0, 'Aktie: Schluss von gestern, Linie, 3 Monate und letzter Tag');
  ok(!MR.aktieStat(K(200, () => 1), now) && !MR.aktieStat(K(400, i => i > 380 ? 25 : 100), now) && !MR.aktieStat([], now) && !MR.aktieStat(K(400, () => 5).slice(0, 380), now), 'Aktie: zu kurz, Aktiensplit, leer und veraltet fallen weg');
  const z = (zone, buyN, hotN = 0) => ({ zone, buyN, buyMax: 6, need: 3, hotN, hotMax: 5 }), M = (x, t = now) => MR.maerkte(x, t);
  ok(M({ zone: z('strong', 5) }).K.w === 'sehr günstig' && M({ zone: z('buy', 3) }).K.c === 'green' && M({ zone: z('normal', 1) }).K.c === 'yellow' && M({ zone: z('hot', 0, 2) }).K.w === 'überhitzt' && M({}).K.c === 'grey' && M({ zone: { error: 'x' } }).K.c === 'grey', 'Krypto nach der Kaufzone');
  ok(M({ gold: 3515, linie: 4116 }).G.s === '15 % unter der 200-Tage-Linie' && M({ gold: 3515, linie: 4116 }).G.c === 'red' && M({ gold: 4120, linie: 4116 }).G.w === 'auf der Kippe' && M({ gold: 4300, linie: 4116 }).G.s === '4,5 % über der 200-Tage-Linie' && M({ gold: 1 }).G.w === 'Trend fehlt' && M({}).G.w === 'Kurs fehlt', 'Gold nach der 200-Tage-Linie');
  const res = { NVDA: { p: 9, sma: 10, r: 0.5 }, AAPL: { p: 11, sma: 10, r: 0.1 }, AVGO: { p: 12, sma: 10, r: 0.2 }, META: { p: 12, sma: 10, r: -0.1 }, TSLA: { p: 11, sma: 10, r: 0.05 }, MSFT: { p: 11, sma: 10, r: 0.01 } }, A = M({ stk: { t: now, res } }).A;
  ok(A.n === 6 && A.top.map(x => x.n).join() === 'Broadcom,Apple,Tesla' && A.L[0].k === 'NVDA' && !A.L[0].up && M({ stk: { t: now - 5 * D, res } }).A.n === 0, 'Aktien: die drei stärksten im Aufwärtstrend, Altes zählt nicht');
  ok(MR.cleanAus(['bot', 'x', 'rotation', 'bot']).join() === 'rotation,bot' && !MR.cleanAus(null).length && !MR.cleanAus('bot').length, 'Ausblenden: nur bekannte Teile'); }
console.log(fails ? `\n${fails} Tests fehlgeschlagen` : '\nAlle Tests bestanden');
process.exit(fails ? 1 : 0);
