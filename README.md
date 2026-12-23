# Wetterwebsite

Statische Website ohne Build-Schritt: `index.html` öffnen oder den Ordner auf einen Webspace legen.

- `js/app.js` Seiten, Einstellungen und Navigation
- `js/api.js` Abrufe bei Open-Meteo und GeoSphere Austria (kein Schlüssel nötig)
- `js/radar.js` Radarkarte, `js/map.js` Grenzen und Seen dafür
- `vendor/jsfive.js` liest das Datenformat der Radarkarte (Lizenzen in `vendor/LICENSES.txt`)
- `js/info.js` kleine Fenster mit Infos zu den Symbolen
- `js/icons.js` eigene Icons
- `js/theme.js` Farbschema

Die Seite läuft über GitHub Pages aus dem Branch `main`.

## Änderungen veröffentlichen

Nach jeder Änderung an CSS oder JavaScript in allen drei HTML-Dateien `?v=` um eins erhöhen. Sonst mischt der Browser bis zu zehn Minuten lang alte und neue Dateien, und die Seite bleibt leer.

## Lizenzen

Wetterwarnungen und Radar: GeoSphere Austria, CC BY 4.0. Karte: Natural Earth, gemeinfrei. Wetterdaten: Open-Meteo.com, CC BY 4.0, kostenlos nur für nicht kommerzielle Nutzung (keine Werbung, keine Abos). Schrift: Inter, SIL OFL 1.1 (`fonts/INTER-LICENSE.txt`).
