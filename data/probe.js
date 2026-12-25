// Hauptprobe auf der Strecke des Lake Züri 100. Route und Posten: lz100.ch, Fassung 2027.
export const DEFAULT_START = '2027-03-26T06:00';
export const STAND = '25. Dezember 2026';
export const LEGS = ['#3fb56b', '#f5c518', '#f7862b', '#ee3e2f', '#a77bf0', '#4f8cf7'];

// 17 h Standardplan: Gehzeit nach Distanz und Aufstieg verteilt, 15 Minuten Pause pro Posten. sleepH ist hier immer 0.
const cp = (id, name, short, lat, lon, km, legH, leg, stopH = 0.25) => ({ id, name, short, lat, lon, km, legH, stopH, sleepH: 0, cutH: null, bag: false, leg });
export const CPS = [
  cp('start', 'Sonnenberg', 'Start', 47.368803, 8.571861, 0, 0, '', 0),
  cp('albishorn', 'Albishorn', 'P1', 47.2505507, 8.5445231, 27.2, 4.22, 'Hinunter in die Stadt, dann über den Uetliberg auf den Albisgrat'),
  cp('sihlmatt', 'Sihlmatt', 'P2', 47.1939394, 8.6155335, 38.9, 1.51, 'Hinunter ins Sihltal'),
  cp('etzel', 'Etzel', 'P3', 47.1775825, 8.767715, 59, 3.6, 'Zwei Gipfel, die meisten Höhenmeter der Strecke'),
  cp('rapperswil', 'Rapperswil', 'P4', 47.2246448, 8.8420372, 71.5, 1.48, 'Steil hinunter an den See, dann flach'),
  cp('pfannenstiel', 'Pfannenstiel', 'P5', 47.2900286, 8.6757628, 90.6, 2.8, 'Langer Anstieg zurück auf die Höhe'),
  cp('ziel', 'Sonnenberg', 'Ziel', 47.368809, 8.5724861, 106.8, 2.14, 'Über den Zürichberg zurück', 0),
];

// Beizen an den Rennposten. An diesem Tag steht dort kein Verpflegungsposten.
const beiz = (id, name, at, does) => { const { lat, lon, km } = CPS.find(c => c.id === at); return { id, name, lat, lon, km, plan: true, hours: null, do: does }; };
export const SHOPS = [
  beiz('r-albishorn', 'Restaurant Albishorn', 'albishorn', ''),
  beiz('r-sihlmatt', 'Restaurant Sihlmatt', 'sihlmatt', ''),
  beiz('r-etzel', 'Etzel Kulm', 'etzel', ''),
  beiz('r-quergang', 'Bistro Boulderhalle Quergang', 'rapperswil', ''),
  beiz('r-hochwacht', 'Restaurant Hochwacht', 'pfannenstiel', ''),
];
export const HUTS = [];
export const BAGS = [];
export const RULES = [];
export const TODO = [
  ['karfreitag', 'Öffnungszeiten der Beizen prüfen', 'der 26. März ist Karfreitag'],
  ['offline', 'Offline-Karte laden', ''],
  ['ruck', 'Rucksack wie im Rennen packen', ''],
];
