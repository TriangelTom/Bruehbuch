# Brühbuch

Bohnen, Bezüge und Rezepte festhalten und guten Kaffee wiederholen.
Installierbare Web-App fürs Handy. Alle Daten bleiben auf dem Gerät.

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
