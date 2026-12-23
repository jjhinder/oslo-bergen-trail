// Alle Renndaten an einem Ort. Zeiten in norwegischer Zeit, Mengen pro Person.
// Das Repository ist öffentlich: Namen, Zielzeit und Notizen gehören auf das Handy, nicht hierher.
export const DEFAULT_START = '2027-07-01T08:00';
export const STAND = '23. Dezember 2026';

// km = Kilometer auf der offiziellen Route 2025. legH/stopH/sleepH ergeben den Standardplan
// mit 162,5 h, den die App auf die eigene Zielzeit umrechnet;
// cutH ist der letzte Abgang 2023 in Stunden ab Start (Noresund: 2025).
export const CPS = [
  { id: 'start', name: 'Soria Moria', short: 'Start', lat: 59.9759, lon: 10.6566, km: 0, legH: 0, stopH: 0, sleepH: 0, cutH: null, bag: true,
    carry: '2500 kcal ab Start, unterwegs ca. 2200 kcal bei Esso Sundvollen' },
  { id: 'noresund', name: 'Noresund', short: 'P1', lat: 60.175888, lon: 9.631274, km: 101, legH: 19, stopH: 3, sleepH: 1.5, cutH: 32, bag: true,
    leg: 'Nordmarka-Wald, breite Wege, gut laufbar. Bewusst langsamer gehen, als ihr könnt (ca. 5,5 km/h inkl. Pausen), laufen nur flach und bergab. In Sundvollen etwas Warmes kaufen.',
    stop: 'Kurz schlafen, Füsse versorgen, Socken wechseln.', carry: '1500 kcal aus dem Dropbag, dann Joker Norefjell (~3300) und Joker Tunhovd (~3300)' },
  { id: 'flatvollen', name: 'Flatvollen', short: 'P2', lat: 60.372932, lon: 9.18244, km: 145, legH: 11.75, stopH: 1.25, sleepH: 0, cutH: 58, bag: false,
    leg: 'Erster richtiger Bergabschnitt: 1200 Hm hoch auf den Høgevarde (1459 m), danach Moor.',
    stop: 'Essen und Füsse versorgen, kein Schlaf.', carry: 'Vorräte aus Joker Norefjell, Nachschub in Tunhovd' },
  { id: 'vasstulan', name: 'Vasstulan', short: 'P3', lat: 60.338921, lon: 8.495154, km: 198, legH: 15.25, stopH: 4.5, sleepH: 3, cutH: 72, bag: true,
    leg: 'Zugewachsene Pfade, Moore, nachts Wind und Kälte. Erste Nacht ohne Bett: 1–2 Powernaps von 20 Minuten im Windschutz oder im Zelt. Tunhovd ist der letzte Laden vor Voss.',
    stop: 'Essen, dann 3 h schlafen.', carry: '6500 kcal aus dem Dropbag bis Vatnahalsen (1,3–1,5 kg). Krækkja hatte 2025 keinen Dropbag.' },
  { id: 'kraekkja', name: 'Krækkja/Fagerheim', short: 'P4', lat: 60.4513, lon: 7.7133, km: 256, legH: 16.25, stopH: 5, sleepH: 3.5, cutH: 95, bag: false,
    leg: 'Hardangervidda, sehr nass mit Schmelzwasser, Sumpf bis zum Knie und Schneefelder. Nasse Füsse werden ab hier zum Hauptthema.',
    stop: 'Essen, 3½ h schlafen. Für 2027 ist Fagerheim statt Krækkja ausgeschrieben, 2,3 km neben der Route 2025. Sobald die neue Route da ist, unten den Posten verschieben.', carry: 'Rest aus Vasstulan, dazu Finse (~2200)' },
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
  { name: "Hovinkoia", lat: 60.131961, lon: 10.015588, km: 67, note: 'DNT-Hütte, abgeschlossen. 2025 war hier jemand vom Veranstalter vor Ort.' },
  { name: "Grønknutkoia", lat: 60.175928, lon: 9.882754, km: 78, note: 'DNT-Hütte, abgeschlossen (DNT-Schlüssel)' },
  { name: "Sandumseter", lat: 60.211446, lon: 9.572657, km: 110.4, note: 'Berggasthaus oder Hütte' },
  { name: "Gamle Høgevarde", lat: 60.293140, lon: 9.460187, km: 122.4, note: 'DNT-Hütte unter dem Høgevarde, abgeschlossen (DNT-Schlüssel)' },
  { name: "Toveseter", lat: 60.338940, lon: 9.321392, km: 134.5, note: 'DNT-Hütte, abgeschlossen (DNT-Schlüssel)' },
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

// Quelle: gotrail.run (Bewerbung) und Reglement vom 31. März 2026, Ablauf wie 2025.
export const TODO = [
  ['bewerbung', 'Bewerbung 500K Team', 'bis 1. Mai 2027, mit Nachweis über einen Ultra ab 75 km'],
  ['arzt', 'Arztzeugnis', 'höchstens 6 Monate alt beim Start, also ab Januar 2027'],
  ['nummer', 'Nummer des Veranstalters speichern', 'ist Pflicht, das Handy bleibt an und laut'],
  ['offline', 'Offline-Karte laden', 'im WLAN, danach im Flugmodus testen'],
  ['route', 'Route 2027 laden', 'sobald sie veröffentlicht ist, 2025 war das im Frühling'],
  ['checkin', 'Check-in und Briefing', '2025 am Vortag: Material und Dropbags bis 17:00, Briefing 17:30 ist Pflicht'],
];

export const TIPS = {
  station: ['Zuerst warm essen (1 Mahlzeit pro Person und Posten)', 'Füsse trocknen, eincremen, Hotspots tapen', 'Handy, Uhr, Lampe und Powerbank laden', 'Schlafen, Wecker ab dem Hinlegen', 'Nochmals essen, Essen für den nächsten Abschnitt einpacken', 'Wasser auffüllen, frische Socken, Karte und Wetter prüfen'],
  rules: [
    ['ok', 'In Läden und Tankstellen an der Route selbst einkaufen'],
    ['ok', 'Drinnen rasten in Läden, Hotels, Touristenhütten und offenen Schutzhütten, draussen überall'],
    ['frage', 'Essen in Restaurants oder aus DNT-Proviantlagern kaufen: wahrscheinlich ja, beim Veranstalter nachfragen'],
    ['nein', 'Team mehr als 50 m auseinander'],
    ['nein', 'Hilfe, Essen oder Begleitung (Pacing) von aussen'],
    ['nein', 'Handy aus, lautlos oder im Flugmodus'],
    ['nein', 'Depots an der Route oder vorausgeschickte Pakete'],
    ['nein', 'Pause in Privathaus, Privathütte, Auto oder Wohnmobil'],
    ['nein', 'Mehr als 4 h Bett pro Posten'],
    ['nein', 'Essen vom Posten mitnehmen (2025)'],
    ['nein', 'Ausserhalb eines Postens aufgeben, ausser im Notfall'],
  ],
  must: ['Startnummer immer sichtbar tragen.', 'Tracker aussen am Rucksack, freie Sicht zum Himmel, nicht selbst bedienen. 2025 musste er beim Verlassen eines Postens mindestens 80 % haben.', 'In einem Notfall anderen helfen und den Veranstalter informieren.', 'Wird ein Team zu einer Person, scheidet es aus. Ein Wechsel zu 500K Einzel ist möglich, wenn kein Cut-off überschritten ist.'],
  power: ['iPhone-Stromsparmodus einschalten, Helligkeit senken.', 'Mobilfunk auf 4G stellen: Einstellungen > Mobilfunk > Sprache & Daten.', 'Navigation läuft auf der Uhr, das Handy bleibt in der Tasche. In der App reicht ein Tipp auf die Position.', 'Flugmodus spart am meisten, ist im Rennen laut Reglement aber verboten.', 'Nachts das Handy warm halten, Kälte leert den Akku.'],
  planB: ['Mehr als 6 h hinter dem Plan: Schlaf bleibt gleich, kürzer werden nur Pausen ohne Schlaf.', 'Aufgeben nie in der Nacht entscheiden, erst nach Essen und Schlaf am nächsten Posten.', 'Nickt jemand beim Gehen ein oder navigiert ihr zweimal falsch: sofort 20 Minuten schlafen, bei Regen im Zelt.', 'Isst jemand nichts mehr oder wird gereizt, spricht der andere es an.', 'Jede Stunde 250–300 kcal, auch ohne Hunger. 800 kcal Reserve bleiben für den Notfall.', 'Öffnet der Veranstalter eine Ausweichroute, nehmt sie.'],
};

// [Text, Pflicht, Schlüssel]. Der Schlüssel hält Häkchen aus älteren Versionen am Leben.
export const GEAR = [
  ['Navigation und Licht', [
    ['GPS-Uhr oder GPS-Gerät mit Route', 1, 'GPS: Forerunner 965 mit Route und Karten'], ['Papierkarten, mindestens für den aktuellen Abschnitt', 1, 'Papierkarten entlang der Route, wasserfest'], ['Kompass', 1, 'Kompass (Suunto A-30 oder MC-2)'],
    ['Stirnlampe', 1, 'Hauptlampe: Petzl Swift RL'], ['Zweite Stirnlampe', 1, 'Zweitlampe: Nitecore NU25'], ['Ersatzakku oder Batterien', 1, 'Ersatzakku für die Hauptlampe'], ['GPS-Tracker (gibt der Veranstalter)', 1]]],
  ['Rucksack und Schlafen', [
    ['Rucksack mit Reflektoren', 1, 'Laufrucksack 20–24 l mit Reflektoren'], ['Drybag oder Liner', 0], ['Zelt oder Windsack fürs ganze Team', 1, 'X-Mid 2 Pro, Zelt und Heringe aufgeteilt'],
    ['Schlafsack (kein Halbsack)', 1], ['Schlafsack-Inlett', 1, 'Seideninlett'], ['Isomatte', 0]]],
  ['Kleidung', [
    ['Regenjacke mit Kapuze, getapte Nähte', 1, 'Regenjacke mit Kapuze, 10’000 mm, getapt'], ['Lange Regenhose, getapte Nähte', 1, 'Lange Regenhose, 10’000 mm, getapt'], ['Mütze, Buff, Wollsocken', 1],
    ['Handschuhe, wind- und wasserdicht', 1, 'Handschuhe wind- und wasserdicht (Mitts)'], ['Isolationsjacke', 1, 'Montbell-Daunenjacke'], ['Langarm-Midlayer, mind. 180 g/m² Wolle', 1],
    ['Beine ganz bedeckt (lange Unterhose)', 1, 'Long Johns, Beine ganz bedeckt'], ['Trailschuhe, ½ Nummer grösser', 0], ['Cap und Sonnenbrille', 0], ['Stöcke', 0, 'Stöcke BD Distance Carbon']]],
  ['Elektronik und Geld', [
    ['Handy mit dieser App und Offline-Karte', 1, 'iPhone mit dieser App, Offline-Karte geladen'], ['Powerbank mind. 10’000 mAh', 1], ['USB-C-Kabel, auch für den Tracker', 1, 'USB-C-Kabel'], ['Eigenes Satellitengerät', 0, 'inReach (eines fürs Duo)'],
    ['Zahlungskarte mit PIN', 1], ['200 NOK bar, Münzen', 0], ['DNT-App mit Zahlungsmittel, DNT-Schlüssel', 0, 'DNT-App mit Zahlungsmittel']]],
  ['Wasser und Essen', [
    ['Flaschen für mind. 1 l', 1, '2 Softflasks 500 ml (mind. 1 l)'], ['Wasserfilter', 0], ['Becher mind. 2 dl', 1], ['Löffel', 1], ['Notreserve 800 kcal', 0]]],
  ['Erste Hilfe und Pflege', [
    ['Elastische Binde', 1], ['Pflaster', 1], ['Hydrocortison-Creme', 1], ['Wundsalbe', 1], ['Messer oder Schere', 1], ['Rettungsdecke mind. 1,40 × 2 m', 1],
    ['Blasenpflaster, Leukotape, Nadel', 0], ['Fusscreme und Anti-Scheuer-Creme', 0], ['Mückenmittel und Kopfnetz', 0], ['Sonnencreme', 0], ['Zahnbürste', 0], ['WC-Kit', 0], ['Ohrstöpsel und Schlafmaske', 0]]],
];

export const BAGS = [
  ['Noresund', ['1500 kcal', '2 Trockenmahlzeiten', 'Socken', 'Fusscreme und Tape', 'Volle Powerbank']],
  ['Vasstulan', ['6500 kcal, dicht (Nüsse, Schokolade, Trockenfleisch, Riegel)', '2 Trockenmahlzeiten als Reserve für Finse', 'Ersatzschuhe', 'Socken und Unterwäsche', 'Fusscreme und Tape', 'Volle Powerbank', 'Lampenakku']],
  ['Vatnahalsen (nur Turnbeutel)', ['3800 kcal', 'Socken', 'Volle Powerbank']],
  ['Voss', ['6000 kcal, dicht', '2 Trockenmahlzeiten', 'Ersatzschuhe', 'Socken und Unterwäsche', 'Fusscreme und Tape', 'Volle Powerbank', 'Lampenakku']],
  ['Gullbotn', ['2500 kcal', '1 Trockenmahlzeit', 'Socken', 'Volle Powerbank']],
];
