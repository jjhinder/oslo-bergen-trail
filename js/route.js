// Route: Dekodieren, GPX lesen, Position auf der Strecke bestimmen. Keine Browser-Abhängigkeiten.
const R = 6371008.8, rad = Math.PI / 180;

export function distM(aLat, aLon, bLat, bLon) {
  const s = Math.sin((bLat - aLat) * rad / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin((bLon - aLon) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Kumulierte Höhenmeter mit 10-m-Schwelle, damit GPS-Rauschen nicht mitzählt. */
function climbs(ele, threshold = 10) {
  const up = [0], down = [0];
  let ref = ele[0], u = 0, d = 0;
  for (let i = 1; i < ele.length; i++) {
    const diff = ele[i] - ref;
    if (diff > threshold) { u += diff; ref = ele[i]; } else if (diff < -threshold) { d -= diff; ref = ele[i]; }
    up.push(u); down.push(d);
  }
  return { up, down };
}

export function buildRoute(name, lat, lon, ele) {
  if (lat.length < 2) throw new Error('Die Route hat zu wenige Punkte.');
  const km = [0];
  for (let i = 1; i < lat.length; i++) km.push(km[i - 1] + distM(lat[i - 1], lon[i - 1], lat[i], lon[i]) / 1000);
  return { name, lat, lon, ele, km, ...climbs(ele), total: km.at(-1) };
}

export function decodeRoute({ name, d }) {
  const lat = [], lon = [], ele = [];
  let a = 0, o = 0, e = 0;
  for (let i = 0; i < d.length; i += 3) {
    a += d[i]; o += d[i + 1]; e += d[i + 2];
    lat.push(a / 1e5); lon.push(o / 1e5); ele.push(e);
  }
  return buildRoute(name, lat, lon, ele);
}

export function encodeRoute(r) {
  const d = [];
  let p = [0, 0, 0];
  for (let i = 0; i < r.lat.length; i++) {
    const c = [Math.round(r.lat[i] * 1e5), Math.round(r.lon[i] * 1e5), Math.round(r.ele[i])];
    d.push(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
    p = c;
  }
  return { name: r.name, d };
}

export function parseGpx(text, name) {
  const lat = [], lon = [], ele = [];
  const read = tag => {
    const re = new RegExp(`<${tag}\\b([^>]*?)(/>|>([\\s\\S]*?)</${tag}>)`, 'g');
    for (const m of text.matchAll(re)) {
      const la = parseFloat(m[1].match(/\blat=["']([^"']+)/)?.[1]);
      const lo = parseFloat(m[1].match(/\blon=["']([^"']+)/)?.[1]);
      if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) continue;
      const h = parseFloat((m[3] || '').match(/<ele>\s*([-\d.]+)/)?.[1]);
      lat.push(la); lon.push(lo); ele.push(Number.isFinite(h) ? h : (ele.at(-1) ?? 0));
    }
  };
  read('trkpt');
  if (!lat.length) read('rtept');
  if (lat.length < 2) throw new Error('In der Datei ist keine Route (keine Trackpunkte).');
  return buildRoute(name, lat, lon, ele);
}

export function indexAt(r, km) {
  let lo = 0, hi = r.km.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.km[m] <= km) lo = m; else hi = m; }
  return lo;
}

export function pointAt(r, km) {
  km = Math.max(0, Math.min(r.total, km));
  const i = indexAt(r, km), len = r.km[i + 1] - r.km[i];
  const f = len ? (km - r.km[i]) / len : 0;
  const mix = a => a[i] + (a[i + 1] - a[i]) * f;
  return { km, lat: mix(r.lat), lon: mix(r.lon), ele: mix(r.ele), up: mix(r.up), down: mix(r.down) };
}

/** Nächster Punkt auf der Route. Kreuzt sie sich selbst, gewinnt bei ähnlichem Abstand die Stelle nahe hintKm. */
export function locate(r, lat, lon, hintKm = null) {
  const cos = Math.cos(lat * rad), k = R * rad;
  const n = r.lat.length - 1, dist = new Float64Array(n), pos = new Float64Array(n);
  let min = Infinity, best = 0;
  for (let i = 0; i < n; i++) {
    const ax = (r.lon[i] - lon) * cos * k, ay = (r.lat[i] - lat) * k;
    const bx = (r.lon[i + 1] - lon) * cos * k, by = (r.lat[i + 1] - lat) * k;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    dist[i] = Math.hypot(ax + t * dx, ay + t * dy);
    pos[i] = r.km[i] + t * (r.km[i + 1] - r.km[i]);
    if (dist[i] < min) { min = dist[i]; best = i; }
  }
  if (hintKm != null) {
    // Erst die passende Gegend wählen, dann darin den genauesten Punkt.
    let near = best;
    for (let i = 0; i < n; i++)
      if (dist[i] <= min + 60 && Math.abs(pos[i] - hintKm) < Math.abs(pos[near] - hintKm)) near = i;
    best = near;
    for (let i = 0; i < n; i++)
      if (Math.abs(pos[i] - pos[near]) < 0.5 && dist[i] < dist[best]) best = i;
  }
  return { km: pos[best], off: dist[best] };
}

export function segment(r, from, to) {
  const c = [], a = pointAt(r, from), b = pointAt(r, to);
  c.push([a.lon, a.lat]);
  for (let i = indexAt(r, from) + 1; i < r.km.length && r.km[i] < to; i++) c.push([r.lon[i], r.lat[i]]);
  c.push([b.lon, b.lat]);
  return c;
}

const xml = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function toGpx(r, from, to, name, waypoints = []) {
  const pts = [];
  const add = p => pts.push(`<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><ele>${p.ele.toFixed(1)}</ele></trkpt>`);
  add(pointAt(r, from));
  for (let i = indexAt(r, from) + 1; i < r.km.length && r.km[i] < to; i++) add({ lat: r.lat[i], lon: r.lon[i], ele: r.ele[i] });
  add(pointAt(r, to));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Oslo-Bergen-Trail App">\n` +
    waypoints.map(w => `<wpt lat="${w.lat}" lon="${w.lon}"><name>${xml(w.name)}</name></wpt>\n`).join('') +
    `<trk><name>${xml(name)}</name><trkseg>\n${pts.join('\n')}\n</trkseg></trk>\n</gpx>\n`;
}

/** WGS84 -> UTM. Westnorwegen nutzt bis 12° Ost Zone 32 (Sonderregel für Band V). */
export function utm(lat, lon) {
  let zone = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) zone = 32;
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const p = lat * rad, dl = (lon - (zone * 6 - 183)) * rad;
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep2 * Math.cos(p) ** 2, A = dl * Math.cos(p);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) +
    (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const No = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  const band = 'CDEFGHJKLMNPQRSTUVWX'[Math.min(19, Math.floor((lat + 80) / 8))];
  return { zone: `${zone}${band}`, e: Math.round(E), n: Math.round(No) };
}
