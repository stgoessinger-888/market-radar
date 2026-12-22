# Market Radar

Persönliche Marktübersicht für Krypto und Gold. Ansicht „Einfach“: Bitcoin-Kaufzone („heute nachkaufen?“), Trend-Trades für Gold und 20 große Coins, Signale mit rund 20 Indikatoren je Wert, Portfolio und Plan.
Ansicht „Profi“: Trading-Score, Indikatoren über mehrere Zeitrahmen, Fear & Greed, US-Wirtschaftskalender, Nachrichten, Trade-Planer, Backtest und Strategie-Labor.

Kein Trading-Bot und keine Anlageberatung – die App hilft bei der Entscheidung, die du selbst triffst.

- Läuft komplett im Browser, ohne API-Schlüssel und ohne Konto bei einer Börse.
- Datenquellen: Binance (öffentliche Marktdaten), Kraken (Ersatz auf dem Server), Coin Metrics Community API (MVRV, Miner-Einnahmen), alternative.me, CoinGecko, RSS-Feeds über rss2json.
- Persönliche Einstellungen (Watchlist, Positionen, Konto im Trade-Planer) bleiben im Browser des jeweiligen Geräts.
- 

## Regeln
- **Kaufzone (Spot):** sechs Boden-Signale für Bitcoin (AHR999 < 0,45, MVRV < 1, Puell < 0,5, Mayer < 0,8, höchstens 10 % über der 200-Wochen-Linie, Wochen-RSI < 35), gekauft wird ab drei, höchstens einmal pro Woche. Altcoins: drei Kurs-Signale, ab zwei. Überhitzt ab zwei Hoch-Signalen: 10 % Teilgewinn, höchstens einmal pro Woche.
- **Trend-Trades (Trading):** Tagesschluss über dem 55-Tage-Hoch und der 200-Tage-Linie, bei Coins nur, wenn Bitcoin über seiner 200-Tage-Linie liegt. Stop 3× ATR, nachgezogen, Ausstieg am 20-Tage-Tief. 1 % Risiko je Trade, höchstens 5 gleichzeitig, kein Hebel.
- **Daily Update:** jeden Tag (Standard 7 Uhr Wien) per Telegram.

Die Tests dazu liegen in `tests/research` (Tageskurse von Coin Metrics, github.com/coinmetrics/data, als CSV nach `tests/research/data` legen und dort mit `node` starten). Vergangene Ergebnisse sind keine Garantie.

## Aufbau
- `index.html` – Oberfläche der App
- `logic.js` – Rechenlogik: Indikatoren, Score, Strategie-Regeln, Entscheidungen, Signal-Protokoll, Backtest, Strategie-Labor sowie Spot & Langfristig (Trendregel mit 10-Monats-Linie, Monatsplan, Langfrist-Test)
- `metals.js` – Monatswerte von Gold und Silber seit 1960 (Weltbank, Commodity Price Data „Pink Sheet“, CC BY 4.0)
- `worker/` – Server bei Cloudflare: prüft alle 15 Minuten den Markt, führt das Signal-Protokoll, sendet Telegram-Hinweise und gleicht Einstellungen zwischen Geräten ab
- `tests/` – Tests der Rechenlogik (`node tests/test_logic.js .`) und des Servers (`node --import ./tests/register.mjs tests/test_worker.mjs "$PWD"`)

## Geheimnisse
Schlüssel gehören nie in dieses (öffentliche) Projekt. `SYNC_KEY` und `TELEGRAM_TOKEN` werden nur bei Cloudflare unter „Variablen und Geheimnisse“ des Workers eingetragen.
