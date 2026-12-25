// Die App kennt zwei Strecken. Jede hat eigene Zeiten, Häkchen, Karte und Route. Wechseln lädt die App neu.
import * as OBT from '../data/race.js';
import * as PROBE from '../data/probe.js';

export const EVENTS = {
  obt: { ...OBT, id: 'obt', name: 'Oslo–Bergen', label: 'Oslo–Bergen', finish: 'Bergen', file: 'data/route.json', goal: [120, 216, 0.5], days: true, savedMap: 2000,
    startNote: 'norwegische Zeit (2027 noch nicht bestätigt)', stateKey: 'obt-state', weatherKey: 'obt-weather', routeKey: 'route', tilePrefix: '',
    map: { name: 'Topokarte Norwegen', info: 'Kartverket, auch offline', credit: '© <a href="https://www.kartverket.no">Kartverket</a>', url: (z, y, x) => `https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/${z}/${y}/${x}.png` },
    links: [['Live-Tracking', 'https://langtoglengelive.com/'], ['Veranstalter', 'https://oslobergentrail.com/en/event_en/']], credits: '© Kartverket (CC BY 4.0), Mapbox, OpenStreetMap-Mitwirkende (ODbL), MET Norway (CC BY 4.0)' },
  probe: { ...PROBE, id: 'probe', name: 'Zürichsee', label: 'Hauptprobe', finish: 'Ziel', file: 'data/route-probe.json', goal: [12, 24, 0.25], days: false, savedMap: 300,
    startNote: 'Datum noch provisorisch', stateKey: 'obt-state-probe', weatherKey: 'obt-weather-probe', routeKey: 'route-probe', tilePrefix: 'ch:',
    map: { name: 'Landeskarte Schweiz', info: 'swisstopo, auch offline', credit: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>', url: (z, y, x) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/${z}/${x}/${y}.jpeg` },
    links: [['Lake Züri 100', 'https://www.lz100.ch/']], credits: '© swisstopo, Mapbox, MET Norway (CC BY 4.0). Strecke: Lake Züri 100' },
};
let id;
try { id = JSON.parse(localStorage.getItem('obt-prefs'))?.event; } catch { /* Standard */ }
export const EV = EVENTS[id] || EVENTS.obt;
