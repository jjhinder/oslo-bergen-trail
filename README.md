# Oslo-Bergen-Trail App

Karte, Race-Plan, Verpflegung, Packliste und Notfallseite für den Oslo-Bergen-Trail. Läuft als Web-App auf dem Handy, nach dem ersten Öffnen auch ohne Empfang.

## Aufs iPhone bringen

1. App-Adresse in **Safari** öffnen: `https://<github-name>.github.io/oslo-bergen-trail/`
2. **Teilen** antippen, dann **Zum Home-Bildschirm** und **Hinzufügen**.
3. App über das neue Symbol öffnen. Erst dort alles einrichten, denn die App und Safari speichern getrennt.
4. **Mehr > Offline-Karte > Detail** im WLAN herunterladen und die App dabei offen lassen.
5. Optional **Mehr > Mapbox**: öffentlichen Token (`pk.…`) von [account.mapbox.com](https://account.mapbox.com/access-tokens/) einfügen.
6. Im Flugmodus testen.

## Veröffentlichen

GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**. Mit einem Gratis-Konto muss das Repository dafür öffentlich sein.

Nach jeder Änderung in `sw.js` die `VERSION` erhöhen, sonst zeigt das Handy die alte Fassung.

## Karten

| Karte | Offline | Bemerkung |
|---|---|---|
| Kartverket Topo | ja | Kacheln entlang der Route, gespeichert auf dem Handy |
| Mapbox Outdoor, Satellit, 3D | nein | braucht Internet und einen eigenen Token |

Der Mapbox-Token liegt nur auf dem Handy. **Nie einen Token in dieses Repository schreiben.** Im Mapbox-Konto lässt er sich auf die Adresse der App beschränken.

## Daten ändern

- `data/race.js`: Posten, Zeiten, Läden, Hütten, Packliste
- Neue Route: in der App unter **Mehr > Route und Daten**, oder fest mit `python3 tools/build_route.py route.gpx "Route 2027"`

Stand sind Route, Posten und Dropbags von 2025 und Cut-offs von 2023. Die App ersetzt weder Papierkarte noch Kompass.

## Entwickeln

```
python3 -m http.server   # App lokal öffnen
npm test                 # Rechenkern testen
```

Kein Build-Schritt. Quellen: Route vom Veranstalter, Karten © Kartverket (CC BY 4.0), Läden und Hütten © OpenStreetMap-Mitwirkende (ODbL), Wetter MET Norway (CC BY 4.0), MapLibre GL JS (BSD-3-Clause).
