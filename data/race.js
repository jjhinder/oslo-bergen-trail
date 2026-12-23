// Alle Renndaten an einem Ort. Zeiten in norwegischer Zeit, Mengen pro Person.
export const DEFAULT_START = '2027-07-01T08:00';
export const STAND = '23. Dezember 2026';

// km = Kilometer auf der offiziellen Route 2025. legH/stopH/sleepH stammen aus dem Race-Plan,
// cutH ist der letzte Abgang 2023 in Stunden ab Start.
export const CPS = [
  { id: 'start', name: 'Soria Moria', short: 'Start', lat: 59.9759, lon: 10.6566, km: 0, legH: 0, stopH: 0, sleepH: 0, cutH: null, bag: true,
    carry: '2500 kcal ab Start, unterwegs ca. 2200 kcal bei Esso Sundvollen' },
  { id: 'noresund', name: 'Noresund', short: 'P1', lat: 60.175888, lon: 9.631274, km: 101, legH: 19, stopH: 3, sleepH: 1.5, cutH: 30, bag: true,
    leg: 'Nordmarka-Wald, breite Wege, gut laufbar. Bewusst langsamer gehen, als ihr könnt (ca. 5,5 km/h inkl. Pausen), laufen nur flach und bergab. In Sundvollen etwas Warmes kaufen.',
    stop: 'Kurz schlafen, Füsse versorgen, Socken wechseln.', carry: '1500 kcal aus dem Dropbag, dann Joker Norefjell (~3300) und Joker Tunhovd (~3300)' },
  { id: 'flatvollen', name: 'Flatvollen', short: 'P2', lat: 60.372932, lon: 9.18244, km: 145, legH: 11.75, stopH: 1.25, sleepH: 0, cutH: 58, bag: false,
    leg: 'Erster richtiger Bergabschnitt: 1200 Hm hoch auf den Høgevarde (1459 m), danach Moor.',
    stop: 'Essen und Füsse versorgen, kein Schlaf.', carry: 'Vorräte aus Joker Norefjell, Nachschub in Tunhovd' },
  { id: 'vasstulan', name: 'Vasstulan', short: 'P3', lat: 60.338921, lon: 8.495154, km: 198, legH: 15.25, stopH: 4.5, sleepH: 3, cutH: 72, bag: true,
    leg: 'Zugewachsene Pfade, Moore, nachts Wind und Kälte. Erste Nacht ohne Bett: 1–2 Powernaps von 20 Minuten im Windschutz oder im Zelt. Tunhovd ist der letzte Laden vor Voss.',
    stop: 'Essen, dann 3 h schlafen.', carry: '6500 kcal aus dem Dropbag bis Vatnahalsen (1,3–1,5 kg). Krækkja hatte 2025 keinen Dropbag.' },
  { id: 'kraekkja', name: 'Krækkja', short: 'P4', lat: 60.4513, lon: 7.7133, km: 256, legH: 16.25, stopH: 5, sleepH: 3.5, cutH: 95, bag: false,
    leg: 'Hardangervidda, sehr nass mit Schmelzwasser, Sumpf bis zum Knie und Schneefelder. Nasse Füsse werden ab hier zum Hauptthema.',
    stop: 'Essen, 3½ h schlafen. Für 2027 ist Fagerheim statt Krækkja angekündigt.', carry: 'Rest aus Vasstulan, dazu Finse (~2200)' },
  { id: 'vatnahalsen', name: 'Vatnahalsen', short: 'P5', lat: 60.7434, lon: 7.1315, km: 315, legH: 17.25, stopH: 5, sleepH: 3.5, cutH: 117, bag: true,
    leg: 'Kaum Weg, Zwergkiefern, Moor und Blockfelder. Der langsamste Abschnitt vor Voss. In Finse vor 20:30 (Hotel) oder 22:00 (Finsehytta) ankommen.',
    stop: 'Essen, 3½ h schlafen, frisch in den nächsten Abschnitt.', carry: '3800 kcal aus dem Turnbeutel' },
  { id: 'voss', name: 'Voss', short: 'P6', lat: 60.646562, lon: 6.492382, km: 374, legH: 13.75, stopH: 5, sleepH: 4, cutH: 152, bag: true,
    leg: 'Technischer Grat mit Seilen und Ketten, Schneebrücken bei Mjølfjell. 2025 gab es hier zeitweise eine Ausweichroute auf Asphalt.',
    stop: 'Grosser Dropbag und längster Schlaf (4 h, das Maximum). Schuhe wechseln.', carry: '6000 kcal aus dem Dropbag bis Gullbotn (1,2–1,4 kg)' },
  { id: 'kvitingen', name: 'Kvitingen', short: 'P7', lat: 60.457725, lon: 5.887084, km: 435, legH: 17.25, stopH: 4, sleepH: 2.5, cutH: 187, bag: false,
    leg: 'Schlüsselstelle: direkt hinter Voss 1250 Hm auf 9 km hinauf, danach Moor und schwierige Navigation.',
    stop: 'Essen, 2½ h schlafen. 2025 kein Handynetz.', carry: 'Rest aus Voss plus Verpflegung vor Ort' },
  { id: 'gullbotn', name: 'Gullbotn', short: 'P8', lat: 60.407, lon: 5.6405, km: 463, legH: 11.25, stopH: 2.5, sleepH: 1, cutH: 204, bag: true,
    leg: 'Grösstenteils weglos, steiler Start, sehr langsam (2–3 km/h). Lieber 1 h länger schlafen, als nachts falsch navigieren.',
    stop: 'Essen, 1 h schlafen. 2025 kein Handynetz.', carry: '2500 kcal aus dem Dropbag' },
  { id: 'bergen', name: 'Bergen', short: 'Ziel', lat: 60.4039, lon: 5.328, km: 500, legH: 10.5, stopH: 0, sleepH: 0, cutH: 224, bag: false,
    leg: 'Noch ein steiler Anstieg über das Gullfjellet, nasse Grasabfahrten mit Sturzgefahr, am Ende Treppen hinunter nach Bergen.', stop: 'Geschafft.' },
];

// Öffnungszeiten: '24' = immer, null = unbekannt, sonst [So, Mo, Di, Mi, Do, Fr, Sa] als [von, bis].
const W = (mf, sa, so) => [so, mf, mf, mf, mf, mf, sa];
export const SHOPS = [
  { id: 'esso-sundvollen', name: 'Esso Sundvollen', lat: 60.062666, lon: 10.308255, km: 38.5, plan: true, hours: W([6, 23], [8, 23], [8, 23]), do: 'Burger, Pommes und Cola essen (~1200 kcal), ~1000 kcal mitnehmen.' },
  { id: 'joker-norefjell', name: 'Joker Norefjell', lat: 60.212708, lon: 9.568181, km: 110.4, plan: true, hours: '24', do: 'Frühstück (~800 kcal), dann ~2500 kcal mitnehmen. Tür öffnet mit Bankkarte.' },
  { id: 'joker-tunhovd', name: 'Joker Tunhovd', lat: 60.461433, lon: 8.759181, km: 173.7, plan: true, hours: '24', do: 'Sofort ~800 kcal essen, ~2500 kcal bis Vasstulan. Letzter Laden vor Voss. Schlafen im Laden war 2025 verboten.' },
  { id: 'finse-hotel', name: 'Hotel Finse 1222', lat: 60.601907, lon: 7.50398, km: 280, plan: true, hours: W([18, 20.5], [18, 20.5], [18, 20.5]), do: 'Warmes Abendessen (~1200 kcal), letzter Einlass 20:30.' },
  { id: 'finsehytta', name: 'Finsehytta (DNT)', lat: 60.597916, lon: 7.507039, km: 279.6, plan: true, hours: W([8, 22], [8, 22], [8, 22]), do: 'Alternative zum Hotel, Essen um 19 und 21 Uhr. Kleiner Shop: ~1000 kcal nachkaufen. Offen ab 25. Juni 2027.' },
  { id: 'spar-sundvollen', name: 'Spar Sundvollen', lat: 60.061388, lon: 10.309371, km: 38.4, hours: W([7, 23], [8, 20], null), do: 'Direkt neben dem Esso.' },
  { id: 'lovlia', name: 'Løvlia', km: 24.3, hut: 'Løvlia', hours: '24', do: 'Nur Snacks in Selbstbedienung, Zahlung mit Münzen oder Vipps.' },
  { id: 'kiwi-vik', name: 'Kiwi Vik', lat: 60.077668, lon: 10.280756, km: 41.5, hours: W([7, 23], [7, 23], null), do: 'Ersatz, falls Esso und Spar nicht klappen.' },
  { id: 'kiwi-noresund', name: 'Kiwi Noresund', lat: 60.179896, lon: 9.625728, km: 101.2, hours: W([7, 23], [7, 21], [9, 21]), do: 'Nach Plan nachts zu. Nützlich bei Ankunft vor 23 oder Abgang ab 7 Uhr.' },
  { id: 'cafe-vasstulan', name: 'Café Vasstulan 1100', lat: 60.3382, lon: 8.49655, km: 197.7, hours: [[12, 18], null, null, null, null, [12, 18], [12, 18]], do: 'Warmes Mittagessen als Bonus, nicht einrechnen.' },
  { id: 'tuva', name: 'Tuva Turisthytte', lat: 60.441083, lon: 8.032694, km: 236.8, hours: W([8, 23], [8, 23], [8, 23]), do: 'Hüttenzeiten von 2026 (27. Juni bis 6. September). Nach Plan nachts zu.' },
  { id: 'extra-voss', name: 'Extra Voss', lat: 60.6291, lon: 6.424368, km: 378.2, hours: W([7, 23], [7, 23], null), do: 'Beste Wahl in Voss, wenn ihr mindestens 1 h später seid als geplant.' },
  { id: 'kiwi-voss', name: 'Kiwi Vangen, Voss', lat: 60.628097, lon: 6.419543, km: 378.3, hours: W([7, 23], [7, 23], null), do: 'Wie Extra, aber weiter weg.' },
  { id: 'esso-voss', name: 'Esso Vossevangen', lat: 60.628638, lon: 6.411703, km: 378.2, hours: W([7, 23], [7, 23], [7, 23]), do: 'Warmes Essen, auch am Sonntag.' },
  { id: 'vending-shop', name: 'Vending (Proviantlager)', km: 420, hut: 'Vending', hours: '24', do: 'Zahlung per DNT-App. Ob der Kauf erlaubt ist, vorher beim Veranstalter klären.' },
  { id: 'floistuen', name: 'Café Fløistuen', lat: 60.394848, lon: 5.343469, km: 497.6, hours: W([10, 18], [10, 18], [10, 18]), do: 'Kurz vor dem Ziel.' },
];

// Quelle: OpenStreetMap. Hütten als Orientierung und Schutz im Notfall.
export const HUTS = [
  { name: "Løvlia", lat: 60.090493, lon: 10.426822, km: 24.3, note: 'Skiforeningen, Café nur am Wochenende' },
  { name: "Sandumseter", lat: 60.211446, lon: 9.572657, km: 110.4, note: 'Berggasthaus oder Hütte' },
  { name: "Gamle Høgevarde", lat: 60.293140, lon: 9.460187, km: 122.4, note: 'DNT-Hütte unter dem Høgevarde' },
  { name: "Toveseter", lat: 60.338940, lon: 9.321392, km: 134.5, note: 'DNT-Hütte' },
  { name: "Langedrag", lat: 60.447425, lon: 8.880596, km: 166.2, note: 'Berggasthaus oder Hütte' },
  { name: "Tuva Turisthytte", lat: 60.441083, lon: 8.032694, km: 236.8, note: 'Bewirtet in der Saison' },
  { name: "Krækkja", lat: 60.451363, lon: 7.713155, km: 256.3, note: 'DNT, Posten 2025' },
  { name: "Finsehytta", lat: 60.597916, lon: 7.507039, km: 279.6, note: 'DNT, bewirtet' },
  { name: "Steinboligen", lat: 60.603113, lon: 7.499470, km: 280.3, note: 'Berggasthaus oder Hütte' },
  { name: "Myrdal Fjellstove", lat: 60.733739, lon: 7.120685, km: 315.9, note: 'Berggasthaus oder Hütte' },
  { name: "Upsete fjellstove", lat: 60.726869, lon: 7.019156, km: 324.1, note: 'Berggasthaus oder Hütte' },
  { name: "Torfinnsheim", lat: 60.562137, lon: 6.242371, km: 399.4, note: 'Selbstbedienung ohne Proviant' },
  { name: "Kiellandbu", lat: 60.514591, lon: 6.201277, km: 406.3, note: 'Ab 2027 abgeschlossen' },
  { name: "Vending", lat: 60.474069, lon: 6.075216, km: 420.0, note: 'Unbewirtet, Proviantlager, Defibrillator' },
];

export const TIPS = {
  station: ['Zuerst warm essen (1 Mahlzeit pro Person und Posten)', 'Füsse trocknen, eincremen, Hotspots tapen', 'Handy, Uhr, Lampe und Powerbank laden', 'Schlafen, Wecker ab dem Hinlegen', 'Nochmals essen, Essen für den nächsten Abschnitt einpacken', 'Wasser auffüllen, frische Socken, Karte und Wetter prüfen'],
  rules: [
    ['ok', 'In Läden und Tankstellen an der Route selbst einkaufen'],
    ['ok', 'Drinnen rasten, wo es öffentlich zugänglich ist, auch in DNT-Hütten'],
    ['frage', 'Essen in Restaurants oder aus DNT-Proviantlagern kaufen: wahrscheinlich ja, beim Veranstalter nachfragen'],
    ['nein', 'Essen vom Posten einpacken und mitnehmen'],
    ['nein', 'Hilfe oder Essen von Freunden, Familie oder Zuschauern'],
    ['nein', 'Depots an der Route oder vorausgeschickte Pakete'],
    ['nein', 'Pause in Privathaus, Privathütte oder Auto'],
    ['nein', 'Getrennt gehen: das Team bleibt innerhalb von 50 m'],
    ['nein', 'Mehr als 4 h Bett pro Posten (Regel 2025)'],
  ],
  planB: ['Mehr als 6 h hinter dem Plan: Schlaf bleibt gleich, kürzer werden nur Pausen ohne Schlaf.', 'Aufgeben nie in der Nacht entscheiden, erst nach Essen und Schlaf am nächsten Posten.', 'Nickt jemand beim Gehen ein oder navigiert ihr zweimal falsch: sofort 20 Minuten schlafen, bei Regen im Zelt.', 'Isst jemand nichts mehr oder wird gereizt, spricht der andere es an.', 'Jede Stunde 250–300 kcal, auch ohne Hunger. 800 kcal Reserve bleiben für den Notfall.', 'Öffnet der Veranstalter eine Ausweichroute, nehmt sie.'],
};

// p: Pflicht. s: 'da' vorhanden, 'pruefen', 'fehlt' (Stand Packliste 19.10.2026)
export const GEAR = [
  ['Navigation und Licht', [
    ['GPS: Forerunner 965 mit Route und Karten', 1, 'da'], ['Papierkarten entlang der Route, wasserfest', 1, 'fehlt'], ['Kompass (Suunto A-30 oder MC-2)', 1, 'fehlt'],
    ['Hauptlampe: Petzl Swift RL', 1, 'fehlt'], ['Ersatzakku für die Hauptlampe', 1, 'fehlt'], ['Zweitlampe: Nitecore NU25', 1, 'da'], ['GPS-Tracker (gibt der Veranstalter)', 1, 'da']]],
  ['Rucksack und Schlafen', [
    ['Laufrucksack 20–24 l mit Reflektoren', 1, 'fehlt'], ['Drybag oder Liner', 0, ''], ['X-Mid 2 Pro, Zelt und Heringe aufgeteilt', 1, 'da'],
    ['Schlafsack (kein Halbsack)', 1, 'pruefen'], ['Seideninlett', 1, 'da']]],
  ['Kleidung', [
    ['Regenjacke mit Kapuze, 10’000 mm, getapt', 1, 'da'], ['Lange Regenhose, 10’000 mm, getapt', 1, 'da'], ['Mütze, Buff, Wollsocken', 1, 'da'],
    ['Handschuhe wind- und wasserdicht (Mitts)', 1, 'fehlt'], ['Montbell-Daunenjacke', 1, 'da'], ['Langarm-Midlayer, mind. 180 g/m² Wolle', 1, 'pruefen'],
    ['Long Johns, Beine ganz bedeckt', 1, 'da'], ['Trailschuhe, ½ Nummer grösser', 0, ''], ['Cap und Sonnenbrille', 0, ''], ['Stöcke BD Distance Carbon', 0, 'da']]],
  ['Elektronik und Geld', [
    ['iPhone mit dieser App, Offline-Karte geladen', 1, 'pruefen'], ['Powerbank mind. 10’000 mAh', 1, 'da'], ['USB-C-Kabel', 1, 'da'], ['inReach (eines fürs Duo)', 0, 'da'],
    ['Zahlungskarte mit PIN', 1, 'da'], ['200 NOK bar, Münzen', 0, ''], ['DNT-App mit Zahlungsmittel', 0, '']]],
  ['Wasser und Essen', [
    ['2 Softflasks 500 ml (mind. 1 l)', 1, 'pruefen'], ['Wasserfilter', 0, 'da'], ['Becher mind. 2 dl', 1, 'fehlt'], ['Löffel', 1, 'da'], ['Notreserve 800 kcal', 0, '']]],
  ['Erste Hilfe und Pflege', [
    ['Elastische Binde', 1, 'pruefen'], ['Pflaster', 1, 'pruefen'], ['Hydrocortison-Creme', 1, 'pruefen'], ['Wundsalbe', 1, 'pruefen'], ['Messer oder Schere', 1, 'da'],
    ['Rettungsdecke mind. 1,40 × 2 m', 1, 'pruefen'], ['Blasenpflaster, Leukotape, Nadel', 0, ''], ['Fusscreme und Anti-Scheuer-Creme', 0, ''], ['Mückenmittel und Kopfnetz', 0, ''],
    ['Sonnencreme', 0, ''], ['Zahnbürste', 0, ''], ['WC-Kit', 0, ''], ['Ohrstöpsel und Schlafmaske', 0, '']]],
];

export const BAGS = [
  ['Noresund', ['1500 kcal', '2 Trockenmahlzeiten', 'Socken', 'Fusscreme und Tape', 'Volle Powerbank']],
  ['Vasstulan', ['6500 kcal, dicht (Nüsse, Schokolade, Trockenfleisch, Riegel)', '2 Trockenmahlzeiten als Reserve für Finse', 'Ersatzschuhe', 'Socken und Unterwäsche', 'Fusscreme und Tape', 'Volle Powerbank', 'Lampenakku']],
  ['Vatnahalsen (nur Turnbeutel)', ['3800 kcal', 'Socken', 'Volle Powerbank']],
  ['Voss', ['6000 kcal, dicht', '2 Trockenmahlzeiten', 'Ersatzschuhe', 'Socken und Unterwäsche', 'Fusscreme und Tape', 'Volle Powerbank', 'Lampenakku']],
  ['Gullbotn', ['2500 kcal', '1 Trockenmahlzeit', 'Socken', 'Volle Powerbank']],
];
