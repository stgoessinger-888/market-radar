# Market Radar

Persönliche Marktübersicht für Krypto und Gold. Ansicht „Einfach“: Ampel „Spot kaufen heute?“, Signale mit rund 20 Indikatoren je Wert (nach dem Vorbild der technischen Bewertung von TradingView), Portfolio mit Ampel pro Wert und Monatsplan.
Ansicht „Profi“: Trading-Score, Indikatoren über mehrere Zeitrahmen, Fear & Greed, US-Wirtschaftskalender, Nachrichten, Trade-Planer, Backtest und Strategie-Labor.

Kein Trading-Bot und keine Anlageberatung – die App hilft bei der Entscheidung, die du selbst triffst.

- Läuft komplett im Browser, ohne API-Schlüssel und ohne Konto bei einer Börse.
- Datenquellen: Binance (öffentliche Marktdaten), alternative.me, CoinGecko, RSS-Feeds über rss2json.
- Persönliche Einstellungen (Watchlist, Positionen, Konto im Trade-Planer) bleiben im Browser des jeweiligen Geräts.
- 

## Aufbau
- `index.html` – Oberfläche der App
- `logic.js` – Rechenlogik: Indikatoren, Score, Strategie-Regeln, Entscheidungen, Signal-Protokoll, Backtest, Strategie-Labor sowie Spot & Langfristig (Trendregel mit 10-Monats-Linie, Monatsplan, Langfrist-Test)
- `metals.js` – Monatswerte von Gold und Silber seit 1960 (Weltbank, Commodity Price Data „Pink Sheet“, CC BY 4.0)
- `worker/` – Server bei Cloudflare: prüft alle 15 Minuten den Markt, führt das Signal-Protokoll, sendet Telegram-Hinweise und gleicht Einstellungen zwischen Geräten ab
- `tests/` – Tests der Rechenlogik (`node tests/test_logic.js .`) und des Servers (`node --import ./tests/register.mjs tests/test_worker.mjs "$PWD"`)

## Geheimnisse
Schlüssel gehören nie in dieses (öffentliche) Projekt. `SYNC_KEY` und `TELEGRAM_TOKEN` werden nur bei Cloudflare unter „Variablen und Geheimnisse“ des Workers eingetragen.
