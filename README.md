# Wetterwebsite

Statische Website ohne Build-Schritt: `index.html` öffnen oder den Ordner auf einen Webspace legen.

- `js/app.js` Seiten, Einstellungen und Navigation
- `js/api.js` Abrufe bei Open-Meteo und GeoSphere Austria (kein Schlüssel nötig)
- `js/icons.js` eigene Icons
- `js/theme.js` Farbschema

## Änderungen veröffentlichen

Nach jeder Änderung an CSS oder JavaScript in allen drei HTML-Dateien `?v=` um eins erhöhen. Sonst mischt der Browser bis zu zehn Minuten lang alte und neue Dateien, und die Seite bleibt leer.

## Vor der Veröffentlichung

In `impressum.html` und `datenschutz.html` die gelb markierten Stellen ausfüllen (Name, Wohnort, E-Mail, Hosting-Anbieter).

## Lizenzen

Wetterwarnungen: GeoSphere Austria, CC BY 4.0. Wetterdaten: Open-Meteo.com, CC BY 4.0, kostenlos nur für nicht kommerzielle Nutzung (keine Werbung, keine Abos). Schrift: Inter, SIL OFL 1.1 (`fonts/INTER-LICENSE.txt`).
