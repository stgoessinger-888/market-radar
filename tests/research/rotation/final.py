from rules import *
S = sig('sma200', F, cal)
# Kaufzone für den Bitcoin-Teil: zwei der drei Kurs-Signale
dc = F['B']; ma200 = dc.rolling(200).mean(); w200 = dc.rolling(1400, min_periods=700).mean(); gma = np.exp(np.log(dc).rolling(200).mean()); age = (dc.index - pd.Timestamp('2009-01-03')).days.values; growth = 10 ** (5.84 * np.log10(age) - 17.01)
ahr = (dc / gma) * (dc / growth); zone = (((dc / ma200) < .8).astype(int) + (dc <= 1.1 * w200).astype(int) + (ahr < .45).astype(int)) >= 2
z = zone.astype(float).reindex(cal).fillna(0); S2 = S.copy(); S2['B'] = np.maximum(S.B, z); X = S.copy(); X['B'] = np.maximum(S.B, .5 * zone.astype(float).reindex(cal).fillna(0))
CAP = np.array((.5, .7, .7)); LV = {'Vorsichtig': .10, 'Ausgewogen': .20, 'Mutig': .50}
# Zielanteile: je Wert Ziel/Wurzel(3)/Schwankung, höchstens 50/70/70 %, zusammen höchstens 100 %, mal Signal, auf 5 % gerundet
def target(X, t, V=V, use=(1, 1, 1)):
    u = np.array(use); w = np.minimum(t / np.sqrt(u.sum()) / V.values, CAP) * u; s = w.sum(axis=1, keepdims=True); w = w / np.maximum(s, 1); w = np.nan_to_num(w * X.values); r = np.round(w * 20) / 20
    for i in np.where(r.sum(axis=1) > 1 + 1e-9)[0]: r[i, np.argmax(r[i] - w[i])] -= .05
    return pd.DataFrame(r, X.index, X.columns)
def sim(P, W, X, wd=4, band=.0999, cost=.002, tax=0.0, detail=False):
    cal_ = P.index; R = P.pct_change().fillna(0).values; T = W.values; Sg = X.values; n = len(cal_); w = T[0].copy(); on = Sg[0].copy(); e = 1.0; eq = np.ones(n); dw = cal_.dayofweek.values; tr = 0; log = []; basis = w * 1.0; realized = 0.0; yr = cal_.year.values; WW = np.zeros((n, 3))
    for i in range(1, n):
        g = 1 + (w * R[i]).sum(); w = w * (1 + R[i]) / g; e *= g; j = i - 1
        if (dw[j] == wd) or (dw[j] < wd and dw[i] <= dw[j]):
            t = T[j]; s = Sg[j]; d = np.abs(t - w)
            if d.max() > band or (((s == 0) != (on == 0)) & ((t > 0) | (w > .001))).any():
                x = d.sum(); val = w * e
                if tax:  # Verkäufe versteuern (Durchschnittskosten, Verluste im selben Jahr gegenrechnen; Bitcoin → USDC steuerfrei gerechnet, Basis wandert mit)
                    for a in range(3):
                        dv = t[a] * e - val[a]
                        if dv < 0: f = -dv / val[a] if val[a] > 0 else 0; realized += -dv - basis[a] * f; basis[a] *= 1 - f
                        else: basis[a] += dv
                e *= 1 - cost * x; w = t.copy(); on = s.copy(); tr += 1; log.append((cal_[i], t.copy(), s.copy()))
        if tax and (i == n - 1 or yr[i + 1] != yr[i]): 
            if realized > 0: e -= tax * realized
            realized = 0.0
        eq[i] = e; WW[i] = w
    return (pd.Series(eq, cal_), tr, log, pd.DataFrame(WW, cal_, columns=list('BGA')))
def m2(P, W, X, a, b=None, **k): q = P.loc[a:b]; e, tr, *_ = sim(q, W.loc[q.index], X.loc[q.index], **k); return stats(e), tr / ((q.index[-1] - q.index[0]).days / 365.25), e
if __name__ == '__main__':
    print('\n===== ENDGÜLTIGE REGEL =====')
    for n, t in LV.items():
        W = target(X, t); o = f'{n:12s}'
        for a, b in PER: s, tr, _ = m2(P, W, X, a, b); o += f" | {s['cagr']:+5.1f}% / {s['dd']:4.0f}% ({s['worst']:+3.0f}, Monate+ {s['pos']:.0f}%, max {s['uw']:.0f} Mon unter Hoch)"
        print(o, f'Wechsel/J {tr:.1f}')
        rg = [m2(P, W, X, '2018-01-01', wd=d)[0] for d in range(5)]; print('   seit 2018 je Prüftag: Rendite', [round(r['cagr'], 1) for r in rg], 'Rückgang', [round(r['dd']) for r in rg], '| seit 2013 Rückgang', [round(m2(P, W, X, '2013-01-02', wd=d)[0]['dd']) for d in range(5)])
        print('   mit KESt 27,5 %:', [f"{m2(P, W, X, a, tax=.275)[0]['cagr']:+.1f}%" for a in ('2013-01-02', '2018-01-01', '2022-01-01')], '| Kosten 1 % je Umschichtung:', f"{m2(P, W, X, '2018-01-01', cost=.01)[0]['cagr']:+.1f}%", '| Kosten 0,5 %:', f"{m2(P, W, X, '2018-01-01', cost=.005)[0]['cagr']:+.1f}%")
    J = {}
    for n, t in LV.items(): e = sim(P, target(X, t), X)[0]; y = e.resample('YE').last(); J[n] = pd.concat([e.iloc[:1], y]).pct_change().iloc[1:] * 100
    for n, c in (('Bitcoin', 'B'), ('Gold', 'G'), ('S&P 500', 'A')): y = P[c].resample('YE').last(); J[n] = pd.concat([P[c].iloc[:1], y]).pct_change().iloc[1:] * 100
    J = pd.DataFrame(J); J.index = J.index.year; print(J.round(0).astype(int).T.to_string())
    W = target(X, .20); e, tr, log, WW = sim(P, W, X); print('Letzte Umschichtungen (Ausgewogen):'); [print('  ', d.date(), 'BTC %2.0f%% Gold %2.0f%% Aktien %2.0f%% USDC %2.0f%%' % (*[x * 100 for x in w], (1 - w.sum()) * 100)) for d, w, s in log[-16:]]
    print('Heute nach der Regel:', {n: (target(X, t).iloc[-1] * 100).round().astype(int).to_dict() for n, t in LV.items()})
    print('1.000 seit 2018:', {n: round(m2(P, target(X, t), X, '2018-01-01')[2].iloc[-1] * 1000) for n, t in LV.items()}, 'BTC', round(P.B.iloc[-1] / P.B['2018-01-02'] * 1000), 'S&P', round(P.A.iloc[-1] / P.A['2018-01-02'] * 1000), 'Gold', round(P.G.iloc[-1] / P.G['2018-01-02'] * 1000))
    print('1.000 seit 2022:', {n: round(m2(P, target(X, t), X, '2022-01-01')[2].iloc[-1] * 1000) for n, t in LV.items()}, 'BTC', round(P.B.iloc[-1] / P.B['2022-01-03'] * 1000), 'S&P', round(P.A.iloc[-1] / P.A['2022-01-03'] * 1000), 'Gold', round(P.G.iloc[-1] / P.G['2022-01-03'] * 1000))
    for n, t in LV.items():
        e = sim(P, target(X, t), X)[0]; m = e.loc['2017-12-31':].resample('ME').last().pct_change().dropna(); r12 = (e / e.shift(252) - 1).loc['2018':].dropna(); print(n, 'Monate seit 2018: Mitte %+.1f%%, bester %+.1f%%, schlechtester %+.1f%%, im Plus %d%%; schlechteste 12 Monate %+.0f%%' % (m.median() * 100, m.max() * 100, m.min() * 100, (m > 0).mean() * 100, r12.min() * 100))
    # Zusammenhang: tiefster Rückgang wann?
    for n, t in LV.items(): e = sim(P, target(X, t), X)[0].loc['2018':]; dd = e / e.cummax() - 1; k = dd.idxmin(); pk = e.loc[:k].idxmax(); print(n, 'größter Rückgang', round(dd.min() * 100), '% von', pk.date(), 'bis', k.date())
    print('Ohne Aktien:', {n: tuple(round(m2(P, target(X.assign(A=0.0), t, use=(1, 1, 0)), X.assign(A=0.0), '2018-01-01')[0][k]) for k in ('cagr', 'dd')) for n, t in LV.items()}); print('Ohne Gold:', {n: tuple(round(m2(P, target(X.assign(G=0.0), t, use=(1, 0, 1)), X.assign(G=0.0), '2018-01-01')[0][k]) for k in ('cagr', 'dd')) for n, t in LV.items()}); print('Ohne Bitcoin:', {n: tuple(round(m2(P, target(X.assign(B=0.0), t, use=(0, 1, 1)), X.assign(B=0.0), '2018-01-01')[0][k]) for k in ('cagr', 'dd')) for n, t in LV.items()})
