// Karte: MapLibre mit norwegischer Topokarte (offline) oder Mapbox GL JS (online, mit Token).
import { segment, pointAt } from './route.js';
import { topoProtocol } from './offline.js';
import { LEGS } from '../data/race.js';

const MAPBOX = 'https://api.mapbox.com/mapbox-gl-js/v3.37.1/mapbox-gl';
export const BASES = {
  topo: { name: 'Topokarte Norwegen', info: 'Kartverket, auch offline' },
  outdoors: { name: 'Mapbox Outdoor', info: 'nur online', style: 'mapbox://styles/mapbox/outdoors-v12' },
  satellite: { name: 'Mapbox Satellit', info: 'nur online', style: 'mapbox://styles/mapbox/satellite-streets-v12' },
};
const TOPO_STYLE = {
  version: 8,
  sources: { topo: { type: 'raster', tiles: ['topo://{z}/{y}/{x}'], tileSize: 256, minzoom: 3, maxzoom: 17, attribution: '© <a href="https://www.kartverket.no">Kartverket</a>' } },
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe6dc' } }, { id: 'topo', type: 'raster', source: 'topo', paint: { 'raster-saturation': -0.4 } }],
};
maplibregl.addProtocol('topo', topoProtocol);

let mapboxLoad;
function loadMapbox() {
  return mapboxLoad ??= new Promise((ok, no) => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: MAPBOX + '.css' }));
    const s = Object.assign(document.createElement('script'), { src: MAPBOX + '.js', onload: () => ok(window.mapboxgl) });
    s.onerror = () => { mapboxLoad = null; s.remove(); no(new Error('Mapbox ist gerade nicht erreichbar.')); };
    document.head.append(s);
    setTimeout(() => s.onerror && !window.mapboxgl && s.onerror(), 12000);
  });
}

/** Der Schuh zeigt, wo ihr seid. */
export const SHOE = '<svg class="shoe" viewBox="0 0 34 23" aria-hidden="true"><path d="M3 2.5 11.5 1.5C13 6 16 8 20 9l8 2c3 .8 4.5 2.6 4.5 5H2C1 11 1.5 6.5 3 2.5zM2 18h30.5v1.5c0 1.3-.8 2-2 2H4c-1.3 0-2-.7-2-2z"/><path class="lace" d="m14 8 3-2.5M17.5 9.6l3-2.5M21.5 10.8l2.5-2.3"/></svg>';
const line = coordinates => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });

export class MapView {
  constructor(el, { onPoi, onMapClick, onUserMove }) {
    Object.assign(this, { el, onPoi, onMapClick, onUserMove, markers: [], run: 0, terrain: false });
  }

  setData(route, cps, pois) {
    Object.assign(this, { route, cps, pois });
    if (this.ready) { this.overlays(); this.drawMarkers(); }
  }

  /** Wechselt die Karte. Wirft einen Fehler, wenn Mapbox nicht lädt. */
  async show(base, token) {
    const run = ++this.run, lib = base === 'topo' ? maplibregl : await loadMapbox();
    if (run !== this.run) return;
    const old = this.map, cam = old && { center: old.getCenter().toArray(), zoom: old.getZoom(), bearing: old.getBearing(), pitch: old.getPitch() };
    this.ready = false;
    this.clearMarkers();
    old?.remove();
    this.el.replaceChildren();
    if (base !== 'topo') lib.accessToken = token;
    const map = new lib.Map({
      container: this.el, style: base === 'topo' ? TOPO_STYLE : BASES[base].style, maxZoom: 18, maxPitch: 70, attributionControl: false,
      // Weniger Pixel und kein Einblenden der Kacheln sparen Akku.
      fadeDuration: 0, ...(base === 'topo' ? { pixelRatio: Math.min(devicePixelRatio || 1, 1.5) } : {}),
      ...(cam || { bounds: this.bounds(0, this.route.total), fitBoundsOptions: { padding: 30 } }),
      ...(base === 'topo' ? {} : { projection: 'mercator' }),
    });
    Object.assign(this, { map, lib, base });
    window.__map = map;
    map.addControl(new lib.AttributionControl({ compact: true }), 'top-left');
    map.addControl(new lib.NavigationControl({ showZoom: false, visualizePitch: true }), 'top-right');
    map.addControl(new lib.ScaleControl({ maxWidth: 90 }), 'top-left');
    map.on('dragstart', () => this.onUserMove());
    map.on('click', e => this.onMapClick(e.lngLat.lat, e.lngLat.lng));
    map.on('zoom', () => this.zoomClass());
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('Die Karte lädt nicht.')), 20000);
      map.on('error', e => {
        if (base !== 'topo' && !this.ready && [401, 403].includes(e.error?.status)) { clearTimeout(timer); no(new Error('Mapbox lehnt den Token ab.')); }
      });
      map.on('style.load', () => {
        clearTimeout(timer);
        if (run !== this.run) return ok();
        this.ready = true;
        this.overlays(); this.drawMarkers(); this.zoomClass(); this.applyTerrain();
        if (this.me) this.setMe(this.me);
        ok();
      });
    });
  }

  applyTerrain() {
    if (!this.ready || this.base === 'topo') return;
    if (this.terrain) {
      if (!this.map.getSource('dem')) this.map.addSource('dem', { type: 'raster-dem', url: 'mapbox://mapbox.mapbox-terrain-dem-v1', tileSize: 512, maxzoom: 14 });
      this.map.setTerrain({ source: 'dem', exaggeration: 1.3 });
      if (this.map.getPitch() < 30) this.map.easeTo({ pitch: 60 });
    } else { this.map.setTerrain(null); this.map.easeTo({ pitch: 0 }); }
  }

  zoomClass() { this.el.dataset.zoom = this.map.getZoom() < 7.5 ? 'far' : this.map.getZoom() < 10.5 ? 'mid' : 'near'; }

  overlays() {
    const { map, route, cps } = this;
    const legs = { type: 'FeatureCollection', features: cps.slice(1).map((c, i) => ({ ...line(segment(route, cps[i].km, c.km)), properties: { color: LEGS[i] } })).filter((f, i) => cps[i + 1].km > cps[i].km) };
    const set = (id, data) => map.getSource(id) ? map.getSource(id).setData(data) : map.addSource(id, { type: 'geojson', data });
    set('route', legs);
    set('done', line(this.doneKm > 0 ? segment(route, 0, this.doneKm) : []));
    if (map.getLayer('route-line')) return;
    const width = k => ['interpolate', ['linear'], ['zoom'], 5, 2 * k, 10, 3.5 * k, 15, 6 * k], layout = { 'line-join': 'round', 'line-cap': 'round' };
    map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout, paint: { 'line-color': '#000', 'line-width': width(1.9) } });
    map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout, paint: { 'line-color': ['get', 'color'], 'line-width': width(1) } });
    map.addLayer({ id: 'done-line', type: 'line', source: 'done', layout, paint: { 'line-color': '#777', 'line-width': width(1) } });
  }

  setDone(km) {
    this.doneKm = km;
    if (this.ready) this.map.getSource('done').setData(line(km > 0 ? segment(this.route, 0, km) : []));
  }

  clearMarkers() { this.markers.forEach(m => m.remove()); this.markers = []; this.meMarker = this.cursor = null; }
  add(cls, html, lat, lon, onClick, label) {
    const el = document.createElement(onClick ? 'button' : 'div');
    el.className = 'mk ' + cls; el.innerHTML = `<span>${html}</span>`;
    if (label) el.setAttribute('aria-label', label);
    if (onClick) el.addEventListener('click', e => { e.stopPropagation(); onClick(); });
    const m = new this.lib.Marker({ element: el }).setLngLat([lon, lat]).addTo(this.map);
    this.markers.push(m);
    return m;
  }
  drawMarkers() {
    this.clearMarkers();
    for (let km = 10; km < this.route.total; km += 10) { const p = pointAt(this.route, km); this.add('km' + (km % 50 ? '' : ' km50'), km, p.lat, p.lon); }
    for (const p of this.pois) this.add('poi ' + p.kind, p.kind === 'shop' ? '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/></svg>' : '<svg viewBox="0 0 24 24"><path d="m3 12 9-8 9 8M6 10v10h12V10"/></svg>', p.lat, p.lon, () => this.onPoi(p), p.name);
    this.cps.forEach((c, i) => this.add('cp', c.short.replace(/[<&]/g, ''), c.lat, c.lon, () => this.onPoi({ kind: 'cp', id: c.id }), c.name).getElement().style.setProperty('--c', LEGS[Math.max(0, i - 1)]));
    if (this.me) this.setMe(this.me);
  }

  setMe(p) {
    this.me = p;
    if (!this.ready) return;
    if (this.meMarker) this.meMarker.setLngLat([p.lon, p.lat]); else this.meMarker = this.add('me', SHOE, p.lat, p.lon);
  }
  setCursor(p) {
    if (!this.ready) return;
    if (!p) { this.cursor?.remove(); this.cursor = null; return; }
    if (this.cursor) this.cursor.setLngLat([p.lon, p.lat]); else this.cursor = this.add('cursor', '', p.lat, p.lon);
  }

  bounds(from, to) {
    let w = 180, s = 90, e = -180, n = -90;
    for (const [o, a] of segment(this.route, from, to)) { w = Math.min(w, o); e = Math.max(e, o); s = Math.min(s, a); n = Math.max(n, a); }
    return [[w, s], [e, n]];
  }
  fit(from, to) { this.map?.fitBounds(this.bounds(from, to), { padding: 34, duration: 0 }); }
  fly(lat, lon, zoom = 14) { this.map?.easeTo({ center: [lon, lat], zoom: Math.max(zoom, this.map.getZoom()), duration: 0 }); }
}
