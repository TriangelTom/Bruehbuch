# Brühbuch

Bohnen, Bezüge und Rezepte (auch für Sirups) festhalten und guten Kaffee wiederholen.
Installierbare Web-App fürs Handy, auch offline nutzbar. Alle Daten bleiben auf dem Gerät,
auf Wunsch gleicht die App sie über das eigene Home Assistant mit anderen Handys ab.

**App öffnen:** https://triangeltom.github.io/Bruehbuch/

## Installieren (iPhone)

1. Die Adresse in Safari öffnen.
2. Auf Teilen tippen, dann auf „Zum Home-Bildschirm".
3. Die App ab jetzt immer über das Icon öffnen. Sie hat einen eigenen Speicher, getrennt von Safari.

## Backup

Unter Einstellungen, Backup entsteht eine JSON-Datei mit allen Daten und Fotos.
Beim Import gibt es zwei Wege: „Zusammenführen" behält die eigenen Daten und übernimmt
Neues und Neueres, „Alles ersetzen" stellt genau den Stand der Datei her.

## Abgleich über Home Assistant

Voraussetzung ist eine https-Adresse für Home Assistant, zum Beispiel über Tailscale oder Nabu Casa.

1. Im Terminal von Home Assistant die Integration laden. Derselbe Befehl aktualisiert sie auch:

   ```sh
   mkdir -p /config/custom_components && cd /tmp && rm -rf Bruehbuch-main && curl -fsSL https://github.com/TriangelTom/Bruehbuch/archive/refs/heads/main.tar.gz | tar xz && rm -rf /config/custom_components/bruehbuch && cp -r Bruehbuch-main/custom_components/bruehbuch /config/custom_components/ && echo Fertig
   ```

2. Home Assistant neu starten.
3. Einstellungen, Geräte & Dienste, Integration hinzufügen, „Brühbuch". Der Dialog zeigt den Schlüssel.
4. In der App unter Einstellungen, Abgleich Adresse und Schlüssel eintragen.
5. Weitere Handys über „Zweites Handy einladen" verbinden.

Abgeglichen werden Bohnen, Fotos, Bezüge, bestes Setup, Mühle und Rezepte. Zielwerte und Darstellung
bleiben auf dem Gerät. Haben zwei Handys denselben Eintrag geändert, gewinnt die neuere Fassung.
Die Daten liegen in `/config/bruehbuch.db`.

## Einzelne Bohnen oder Bezüge teilen

„Bezug teilen" und „Bohne teilen" erzeugen einen Link, der die Werte selbst enthält. Es liegt nichts auf einem
Server. Name der Person, Datum, Fotos und die Notizen zur Bohne sind nicht dabei,
Notizen zum Bezug werden nach 200 Zeichen gekürzt. Beim Empfänger kommt alles
zusätzlich dazu, eigene Einträge werden nie überschrieben. In der installierten App öffnet man den Link über
Bohnen, „Geteiltes einfügen".

## Entwickeln

```sh
npm install
npm run dev     # App lokal starten
npm test        # automatische Tests (braucht auch Python 3)
npm run build   # fertige App in dist/
```

## Aufbau

- `src/db`: Datenmodell und lokale Datenbank (IndexedDB über Dexie)
- `src/lib`: Berechnungen und Regeln ohne Oberfläche, dadurch gut testbar
- `src/components`: wiederverwendbare Bausteine
- `src/pages`: ein Screen pro Datei
- `src/sync`: Abgleich mit Home Assistant
- `custom_components/bruehbuch`: Integration für Home Assistant

Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht.
