# Brühbuch

Bohnen, Bezüge und Rezepte festhalten und guten Kaffee wiederholen.
Installierbare Web-App fürs Handy, auch offline nutzbar. Alle Daten bleiben auf dem Gerät.

**App öffnen:** https://triangeltom.github.io/Bruehbuch/

## Installieren (iPhone)

1. Die Adresse in Safari öffnen.
2. Auf Teilen tippen, dann auf „Zum Home-Bildschirm".
3. Die App ab jetzt immer über das Icon öffnen. Sie hat einen eigenen Speicher, getrennt von Safari.

## Backup

Unter Einstellungen, Backup entsteht eine JSON-Datei mit allen Daten und Fotos.
Beim Import gibt es zwei Wege: „Zusammenführen" behält die eigenen Daten und übernimmt
Neues und Neueres, „Alles ersetzen" stellt genau den Stand der Datei her.

## Entwickeln

```sh
npm install
npm run dev     # App lokal starten
npm test        # automatische Tests
npm run build   # fertige App in dist/
```

## Aufbau

- `src/db`: Datenmodell und lokale Datenbank (IndexedDB über Dexie)
- `src/lib`: Berechnungen und Regeln ohne Oberfläche, dadurch gut testbar
- `src/components`: wiederverwendbare Bausteine
- `src/pages`: ein Screen pro Datei

Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht.
