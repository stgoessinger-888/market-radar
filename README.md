# Market Radar

Persönliche Marktübersicht für Krypto und Gold. Ansicht „Einfach“: Bitcoin-Kaufzone („heute nachkaufen?“), offene Trades mit Stop-Vorschlägen, Geld-Rotation zwischen Bitcoin, Gold, Aktien und USDC, Ausblick bis morgen, Kaufkurse für einen Flash Crash, Trend-Trades für Gold und 20 große Coins, Signale mit rund 20 Indikatoren je Wert, Portfolio und Plan.
Ansicht „Profi“: Trading-Score, Indikatoren über mehrere Zeitrahmen, Fear & Greed, US-Wirtschaftskalender, Nachrichten, Trade-Planer, Backtest und Strategie-Labor.

Kein Trading-Bot und keine Anlageberatung – die App hilft bei der Entscheidung, die du selbst triffst.

- Läuft komplett im Browser, ohne API-Schlüssel und ohne Konto bei einer Börse.
- Datenquellen: Binance (öffentliche Marktdaten), Kraken (Ersatz auf dem Server), Coin Metrics Community API (MVRV, Miner-Einnahmen), FRED (S&P 500 und Wirtschaftsdaten, über den Server), alternative.me, CoinGecko, RSS-Feeds über rss2json.
- Persönliche Einstellungen (Watchlist, offene Trades, Konto) bleiben im Browser des jeweiligen Geräts und, falls verbunden, auf dem eigenen Server.

## Regeln
- **Kaufzone (Spot):** sechs Boden-Signale für Bitcoin (AHR999 < 0,45, MVRV < 1, Puell < 0,5, Mayer < 0,8, höchstens 10 % über der 200-Wochen-Linie, Wochen-RSI < 35), gekauft wird ab drei, höchstens einmal pro Woche. Altcoins: drei Kurs-Signale, ab zwei. Überhitzt ab zwei Hoch-Signalen: 10 % Teilgewinn, höchstens einmal pro Woche.
- **Trend-Trades (Trading):** Tagesschluss über dem 55-Tage-Hoch und der 200-Tage-Linie, bei Coins nur, wenn Bitcoin über seiner 200-Tage-Linie liegt. Stop 3× ATR, nachgezogen, Ausstieg am 20-Tage-Tief. 1 % Risiko je Trade, höchstens 5 gleichzeitig, kein Hebel.
- **Daily Update:** jeden Tag (Standard 7 Uhr Wien) per Telegram.
- **Abend-Update:** jeden Tag (Standard 21 Uhr Wien) per Telegram: Check der offenen Trades, Ausblick bis zum nächsten Abend, Termine, Regeln, Nachrichten und die Kontrolle der letzten Prognose. Mit `/ausblick` kommt es sofort.
- **Ausblick:** Bereich, in dem der Kurs mit rund 80 % Wahrscheinlichkeit bleibt (nächste 24 Stunden und 7 Tage), aus den Tagesspannen der letzten 1, 5, 22 und 90 Tage und dem Wochentag. Kein Kursziel, weil sich die Richtung des nächsten Tages nicht vorhersagen ließ.
- **Trade-Check:** Stop oder Ziel erreicht, Stop fehlt, Stop nachziehen (ab +1 R knapp hinter Hoch oder Tief der letzten 3 Tage, nie lockerer), Trend gebrochen, Risikomeldung, Gegenwind bei den Indikatoren. Sonst: laufen lassen. Erreicht der Kurs zwischendurch Stop oder Ziel, kommt innerhalb von 15 Minuten eine Telegram-Nachricht.
- **Flash-Crash-Wache:** Der Server prüft jede Minute. Bezug ist der Kurs vom Abend (21 Uhr Wien), neu gesetzt nur bei mehr als 5 % Abstand. Vorwarnung bei −10 %, Kaufkurse bei −15, −20 und −25 % für je ein Drittel der Crash-Kasse, bei Ethereum, Solana und XRP entsprechend tiefer (Faktor 1,3 / 1,6 / 1,4). Eine zweite Börse muss den Absturz bestätigen. Fällt nur ein Altcoin, kommt eine Warnung statt eines Kaufs. In der Kaufzone behalten, sonst nach 3 Tagen verkaufen. Mit `/crash` kommen die Kaufkurse sofort.
- **Geld-Rotation:** eigener Topf für Bitcoin, Gold, Aktien (S&P 500) und USDC. Einmal pro Woche (Montag, mit den Kursen vom Wochenschluss): Liegt ein Wert über seiner 200-Tage-Linie, bekommt er seinen Anteil, sonst wartet das Geld in USDC. Bitcoin bekommt in der Kaufzone den halben Anteil. Die Anteile richten sich nach der Schwankung (Ziel 10, 20 oder 50 % pro Jahr für den ganzen Topf, höchstens 50 % Bitcoin und je 70 % Gold und Aktien, auf 5 % gerundet). Umgeschichtet wird nur, wenn ein Wert dazukommt, rausfliegt oder um 10 Punkte daneben liegt. Mit `/rotation` kommt die Aufteilung sofort.

## Was die Tests ergeben haben (Bitcoin, Stand 22.12.2026)
- Bereich für 24 Stunden: an 3.637 Abenden seit 2017 zu 81 % eingehalten, in jedem Jahr zwischen 77 und 84 % (`check_out.js`).
- Chance, dass ein Stop erreicht wird: vorhergesagt 15 / 35 / 55 %, eingetreten 15 / 37 / 59 % (`touch.js`).
- Richtung des nächsten Tages: Ampel 2023 bis 2026 zu 50 % richtig (`dir.js`).
- Rund 5.000 Trades abends angepasst (`manage.js`): Alles schließen war am schlechtesten, Nachziehen und Einstand ungefähr neutral, halbe Position früh verkaufen kostete Gewinn. 1-Std.-Signale nach Kosten im Minus, 4-Std.-Signale leicht im Plus.
- Trend-Trades: Stop zum Tagesschluss 1,35 R je Trade, feste Stop-Order 0,81 R (`trstop.js`).
- Tagesverlauf: Werktags zwischen 15 und 18 Uhr (Wien) doppelt so viel Bewegung wie zwischen 5 und 14 Uhr, an US-Feiertagen fällt dieser Schub weg (`tagesverlauf.js`).
- US-Termine: In den zwei Stunden um CPI 1,8-mal, Fed 2,1-mal, NFP 1,4-mal, PCE 1,2-mal so viel Bewegung wie sonst (`ev7.js`).
- Flash Crash (Minutenkurse seit 2017, `crash/react.py` und `crash/pre.py`): Der erste Kaufkurs wurde 39-mal erreicht, seit 2022 noch 5-mal. Einen Tag nach dem Kauf stand Bitcoin 32-mal höher (Median +6,5 %), nach drei Tagen 31-mal (+9,5 %). 15 Minuten zu spät gekauft: 30-mal höher (+4,7 %). Außerhalb der Kaufzone nach drei Tagen verkauft: 26 von 34 im Plus, im Schnitt +8,8 %, schlechtester Fall −18 %. Tiefster Stand in den 30 Tagen nach dem Kauf: Median −13 %, schlimmster Fall −58 %. Aus der Vorwarnung wurde in 31 % der 131 Fälle ein Kaufkurs. Altcoins nur mit Tageskursen geprüft. Als Kaufzone gelten in diesem Test zwei der drei Kurs-Signale, weil es MVRV und Puell nicht für den ganzen Zeitraum gibt.
- Geld-Rotation (`rotation/bt.js`, `rotation/final.py`), 2018 bis Dezember 2026 mit 0,2 % Kosten: „Ausgewogen“ 14 % pro Jahr bei höchstens 14 % Rückgang, je nach Prüftag 12 bis 15 % und 14 bis 24 %. Bitcoin halten: 13 % pro Jahr mit 81 % Rückgang, S&P 500 halten: 14 % mit 34 %. Also nicht mehr Gewinn, aber viel kleinere Rückgänge. Seit 2013 brachte Bitcoin halten ein Vielfaches. Nur Gold und Aktien seit 2001: 7 % pro Jahr mit 14 % Rückgang, halb und halb gehalten 11 % mit 33 %. Alles in den gerade stärksten Wert zu stecken brachte kaum mehr, aber Rückgänge bis 56 %. Trendlinien zwischen 50 und 250 Tagen lieferten ähnliche Ergebnisse.

Die Tests dazu liegen in `tests/research` (Tageskurse von Coin Metrics, github.com/coinmetrics/data, als CSV nach `tests/research/data` legen und in `tests/research` mit `node` starten; für die Tests zu Ausblick und Trades `btc_1h.csv` und `btc_1d.csv` mit Zeit, Eröffnung, Hoch, Tief, Schluss, Volumen aus den Minutendaten von github.com/ff137/bitstamp-btcusd-minute-data). Vergangene Ergebnisse sind keine Garantie.

## Aufbau
- `index.html` – Oberfläche der App
- `logic.js` – Rechenlogik: Indikatoren, Score, Strategie-Regeln, Entscheidungen, Signal-Protokoll, Backtest, Strategie-Labor sowie Spot & Langfristig (Trendregel mit 10-Monats-Linie, Monatsplan, Langfrist-Test)
- `metals.js` – Monatswerte von Gold und Silber seit 1960 (Weltbank, Commodity Price Data „Pink Sheet“, CC BY 4.0)
- `worker/` – Server bei Cloudflare: prüft alle 15 Minuten den Markt und jede Minute auf einen Flash Crash, führt das Signal-Protokoll, sendet Telegram-Hinweise und gleicht Einstellungen zwischen Geräten ab
- `tests/` – Tests der Rechenlogik (`node tests/test_logic.js .`) und des Servers (`node --import ./tests/register.mjs tests/test_worker.mjs "$PWD"`)

## Geheimnisse
Schlüssel gehören nie in dieses (öffentliche) Projekt. `SYNC_KEY` und `TELEGRAM_TOKEN` werden nur bei Cloudflare unter „Variablen und Geheimnisse“ des Workers eingetragen.
