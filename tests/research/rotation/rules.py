# Regelvergleich für die Geld-Rotation: Trendregeln, Gewichte, Umverteilung, Prüftage, Kosten, Steuern
# Daten: ../data/BTC.csv, GOLD.csv, SPY.csv, QQQ.csv, BIL.csv mit Datum und Tagesschluss (Spalten d,c), z. B. aus github.com/pong0401/dual-momentum-dashboard und den Bitstamp-Kursen
import os, warnings; warnings.filterwarnings('ignore')
import numpy as np, pandas as pd
def _s(n): x = pd.read_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', n + '.csv'), parse_dates=['d']); return pd.Series(x.c.values.astype(float), index=x.d)
BTCd, GC, SPY, QQQ, BIL = (_s(n) for n in ('BTC', 'GOLD', 'SPY', 'QQQ', 'BIL'))
def frame(stock=SPY, start='2000-08-30'):
    cal = stock.index[stock.index >= start]; cal = cal[cal <= '2026-12-21']
    P = pd.DataFrame({'B': BTCd.reindex(pd.date_range(BTCd.index[0], BTCd.index[-1])).ffill().reindex(cal), 'G': GC.reindex(cal.union(GC.index)).ffill().reindex(cal), 'A': stock.reindex(cal)}, index=cal)
    return P
# Signale: nur Kurse bis zum Tag selbst. Bitcoin auf Kalendertagen, Gold und Aktien auf Handelstagen
def full(stock=SPY): return {'B': BTCd.reindex(pd.date_range(BTCd.index[0], BTCd.index[-1])).ffill(), 'G': GC, 'A': stock}
def sig(kind, F, cal):
    out = {}
    for a, s in F.items():
        k = 365 / 252 if a == 'B' else 1; n = lambda d: int(round(d * k)) if kind.startswith(('mom', 'mix')) else d
        if kind == 'sma200': x = (s > s.rolling(200).mean()).astype(float)
        elif kind.startswith('sma') and kind[3:].isdigit(): x = (s > s.rolling(int(kind[3:])).mean()).astype(float)
        elif kind.startswith('band'):  # Wechsel erst bei x % über oder unter der 200-Tage-Linie
            b = float(kind[4:]) / 100; r = (s / s.rolling(200).mean()).values; o = np.zeros(len(r)); on = 0
            for i in range(len(r)):
                if r[i] > 1 + b: on = 1
                elif r[i] < 1 - b: on = 0
                o[i] = on
            x = pd.Series(o, s.index)
        elif kind == 'smas': x = sum((s > s.rolling(d).mean()).astype(float) for d in (50, 100, 200)) / 3
        elif kind == 'mom3612': x = sum((s > s.shift(n(d))).astype(float) for d in (63, 126, 252)) / 3
        elif kind == 'mom12': x = (s > s.shift(n(252))).astype(float)
        elif kind == 'mom6': x = (s > s.shift(n(126))).astype(float)
        elif kind == 'mom3': x = (s > s.shift(n(63))).astype(float)
        elif kind == 'mix':  # 200-Tage-Linie, 100-Tage-Linie, 3 und 12 Monate
            x = ((s > s.rolling(200).mean()).astype(float) + (s > s.rolling(100).mean()).astype(float) + (s > s.shift(n(63))).astype(float) + (s > s.shift(n(252))).astype(float)) / 4
        elif kind == 'hold': x = pd.Series(1.0, s.index)
        out[a] = x.reindex(cal.union(s.index)).ffill().reindex(cal)
    return pd.DataFrame(out).fillna(0)
def vol(F, cal, d=60):
    return pd.DataFrame({a: (np.log(s).diff().rolling(int(d * (365 / 252 if a == 'B' else 1))).std() * np.sqrt(365 if a == 'B' else 252)).reindex(cal.union(s.index)).ffill().reindex(cal) for a, s in F.items()})
# Rückrechnung: Entscheidung mit Schlusskursen, Ausführung zum nächsten Schlusskurs, Kosten auf den umgeschichteten Betrag
def run(P, W, every='W', band=.05, cost=.002, cash=None, lag=1):
    cal = P.index; R = P.pct_change().fillna(0).values; T = W.values; n = len(cal); w = T[0].copy(); eq = np.ones(n); tr = 0; to = 0.0; log = []
    wk = cal.isocalendar().week.values; mo = cal.month.values; cr = cash.reindex(cal).ffill().pct_change().fillna(0).values if cash is not None else np.zeros(n); e = 1.0; WW = np.zeros((n, 3))
    for i in range(1, n):
        g = 1 + (w * R[i]).sum() + (1 - w.sum()) * cr[i]; w = w * (1 + R[i]) / g; e *= g
        j = i - lag  # Signal von gestern, Umschichtung heute zum Schluss
        dec = j >= 1 and (every == 'D' or (every == 'W' and wk[j] != wk[j + 1] if j + 1 < n else False) or (every == 'M' and j + 1 < n and mo[j] != mo[j + 1]))
        if dec:
            t = T[j]; d = np.abs(t - w)
            if d.max() > band or (t == 0).any() and (w[(t == 0)] > .001).any():
                x = d.sum(); e *= 1 - cost * x; w = t.copy(); tr += 1; to += x; log.append((cal[i], t.copy()))
        eq[i] = e; WW[i] = w
    return pd.Series(eq, cal), tr, to, pd.DataFrame(WW, cal, columns=['B', 'G', 'A']), log
def stats(eq, tr=0, y0=None, y1=None):
    s = eq[y0:y1]; s = s / s.iloc[0]; y = (s.index[-1] - s.index[0]).days / 365.25; r = s.pct_change().dropna(); dd = s / s.cummax() - 1; Y = s.resample('YE').last(); yr = pd.concat([pd.Series([1.0], [s.index[0]]), Y]).pct_change().dropna(); m = s.resample('ME').last().pct_change().dropna()
    uw = 0; last = s.index[0]; pk = s.iloc[0]
    for t, v in s.items():
        if v >= pk: uw = max(uw, (t - last).days); pk = v; last = t
    uw = max(uw, (s.index[-1] - last).days)
    return dict(cagr=(s.iloc[-1] ** (1 / y) - 1) * 100, dd=dd.min() * 100, vol=r.std() * np.sqrt(252) * 100, sharpe=r.mean() / r.std() * np.sqrt(252) if r.std() > 0 else 0, worst=yr.min() * 100, pos=(m > 0).mean() * 100, uw=uw / 30.4, mult=s.iloc[-1])
def line(n, eq, tr, y0, y1=None):
    a = stats(eq, tr, y0, y1); yrs = (eq[y0:y1].index[-1] - eq[y0:y1].index[0]).days / 365.25
    return f"{n:46s} {a['cagr']:+6.1f}% p.a.  Rückgang {a['dd']:5.0f}%  Schw. {a['vol']:4.0f}%  Sharpe {a['sharpe']:.2f}  schl. Jahr {a['worst']:+5.0f}%  Monate+ {a['pos']:3.0f}%  unter Hoch {a['uw']:3.0f} Mon  ×{a['mult']:.2f}"

P0 = frame(); F = full(); cal = P0.index[P0.index >= '2013-01-02']; P = P0.loc[cal]; V = vol(F, cal)
def redis(S, x, cap=(.5, .8, .8), k=1.0):  # frei gewordenes Geld (Anteil k) auf die Werte im Aufwärtstrend verteilen, mit Obergrenze
    b = np.array(x); W = S * b; free = (b.sum() - W.sum(axis=1)).clip(lower=0) * k; act = S.values * b; t = act.sum(axis=1, keepdims=True); add = np.where(t > 0, act / np.where(t > 0, t, 1), 0) * free.values[:, None]; return pd.DataFrame(np.minimum(W.values + add, np.array(cap)), S.index, S.columns)
def ivol(S, tgt, cap=(.5, .7, .7), V=V):  # jeder Wert trägt gleich viel Schwankung, Summe höchstens 100 %
    w = np.minimum(tgt / 3 ** .5 / V, np.array(cap)); w = w.div(w.sum(axis=1).clip(lower=1), axis=0); return (w * S).fillna(0)
def ivol_full(S, tgt, cap=(.5, .7, .7), V=V):  # wie oben, aber der Risikorahmen wird auf die aktiven Werte verteilt
    n = (S > 0).sum(axis=1).clip(lower=1); w = np.minimum((tgt / np.sqrt(n.values))[:, None] / V.values, np.array(cap)); w = pd.DataFrame(w, S.index, S.columns) * S; return w.div(w.sum(axis=1).clip(lower=1), axis=0).fillna(0)
PER = (('2013-01-02', None), ('2013-01-02', '2017-12-31'), ('2018-01-01', '2021-12-31'), ('2022-01-01', None), ('2018-01-01', None))
def show(n, W, every='W', band=.05, cost=.002, cash=None, lag=1, P=P):
    o = f'{n:40s}'
    for a, b in PER:
        q = P.loc[a:b]; e, tr, to, _, _ = run(q, W.loc[q.index], every, band, cost, cash, lag); m = stats(e); yrs = (q.index[-1] - q.index[0]).days / 365.25; o += f" | {m['cagr']:+5.1f}% / {m['dd']:4.0f}% ({m['worst']:+3.0f})"
    print(o + f'  Wechsel/J {tr/yrs:.0f}')
if __name__ == '__main__':
    print(' ' * 40, '| 2013–2026         | 2013–2017         | 2018–2021         | 2022–2026         | 2018–2026   (Rendite p.a. / größter Rückgang (schlechtestes Jahr))')
    one = lambda x: pd.DataFrame([x] * len(cal), cal, columns=['B', 'G', 'A'], dtype=float)
    for n, x in (('Bitcoin halten', (1, 0, 0)), ('Gold halten', (0, 1, 0)), ('S&P 500 halten', (0, 0, 1)), ('Drittel halten', (1/3, 1/3, 1/3)), ('25/35/40 halten', (.25, .35, .40))): show(n, one(x), 'M')
    for k in ('sma200', 'mix', 'mom12', 'mom3612', 'smas'):
        S = sig(k, F, cal); print('---', k)
        for nb, x in (('10/45/45', (.1, .45, .45)), ('25/35/40', (.25, .35, .40)), ('50/20/30', (.5, .2, .3)), ('Drittel', (1/3, 1/3, 1/3))): show(f'fest {nb}', S * np.array(x)); show(f'umverteilt {nb}', redis(S, x)); show(f'umverteilt ohne Grenze {nb}', redis(S, x, (1, 1, 1)))
        for t in (.08, .12, .16, .20, .25): show(f'gleiches Risiko Ziel {t:.0%}', ivol(S, t)); show(f'gleiches Risiko, aktive {t:.0%}', ivol_full(S, t))
