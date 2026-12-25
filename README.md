# Oslo-Bergen-Trail App

Karte, Race-Plan, Verpflegung und Packliste für den Oslo-Bergen-Trail. Läuft als Web-App auf dem Handy, nach dem ersten Öffnen auch ohne Empfang.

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

## Für wen

Jedes Duo stellt Namen und Zielzeit beim ersten Öffnen selbst ein. Das bleibt auf dem Handy. **Keine Namen oder persönlichen Pläne in dieses Repository schreiben, es ist öffentlich.**

## Plan im Duo teilen

Unter **Mehr > Teilen** zeigt ein Handy einen QR-Code, das andere scannt ihn in der App. Das geht ohne Empfang. Alternativ den Link senden und in der App einfügen. Übernommen werden Zielzeit, Start, eigene Zeiten, Stand und Notizen, danach arbeitet jedes Handy für sich. Es gibt kein Konto und keinen Server.

## Trainingsplan

Unter **Mehr > Training** lässt sich ein Wochenplan per Link laden (`#w=…`, Format in `js/share.js`). Bis zum Start zeigt **Jetzt** die aktuelle Woche zum Abhaken. Der Plan liegt nur auf dem Handy.

## Zwei Strecken

`js/events.js` beschreibt Oslo–Bergen (`data/race.js`) und die Hauptprobe um den Zürichsee (`data/probe.js`, Strecke des [Lake Züri 100](https://www.lz100.ch/strecke)). Wechseln geht unter **Mehr**. Zeiten, Häkchen und Offline-Karte sind getrennt.

## Karten

| Karte | Offline | Bemerkung |
|---|---|---|
| Kartverket Topo | ja | Kacheln entlang der Route, gespeichert auf dem Handy |
| swisstopo Landeskarte | ja | nur für die Hauptprobe |
| Mapbox Outdoor, Satellit, 3D | nein | braucht Internet und einen eigenen Token |

Der Mapbox-Token liegt nur auf dem Handy. **Nie einen Token in dieses Repository schreiben.** Im Mapbox-Konto lässt er sich auf die Adresse der App beschränken.

## Daten ändern

- `data/race.js`: Posten, Zeiten, Läden, Hütten, Packliste, Farben der Etappen
- Neue Route: in der App unter **Mehr > Route und Daten**, oder fest mit `python3 tools/build_route.py route.gpx "Route 2027"`

Stand sind Route, Posten und Dropbags von 2025 und Cut-offs von 2023 (Noresund 2025). Regeln: Reglement vom 31. März 2026. Für 2027 ist als vierter Posten Fagerheim statt Krækkja ausgeschrieben, die Route dazu fehlt noch. Die App ersetzt weder Papierkarte noch Kompass.

## Strom sparen

Immer aktiv: schwarzer Hintergrund, keine Animationen, GPS nur bei offener App, Karte startet erst beim Öffnen. Im Rennen holt die App keine Kartendaten aus dem Netz, sobald die Offline-Karte geladen ist.

## Entwickeln

```
python3 -m http.server   # App lokal öffnen
npm test                 # Rechenkern testen
```

Kein Build-Schritt. Quellen: Route vom Veranstalter, Karten © Kartverket (CC BY 4.0), Läden und Hütten © OpenStreetMap-Mitwirkende (ODbL), Wetter MET Norway (CC BY 4.0), Schriften Anybody und Schibsted Grotesk (OFL), MapLibre GL JS (BSD-3-Clause), jsQR (Apache-2.0), qrcode-generator (MIT).
