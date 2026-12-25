// Speicher auf dem Gerät (IndexedDB) und Offline-Karte von Kartverket.
import { distM } from './route.js';
import { EV } from './events.js';

let dbp;
const db = () => dbp ??= new Promise((ok, no) => {
  const q = indexedDB.open('obt', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('tiles'); q.result.createObjectStore('kv'); };
  q.onsuccess = () => ok(q.result);
  q.onerror = () => { dbp = null; no(q.error); };
});
async function run(store, mode, fn) {
  const t = (await db()).transaction(store, mode), q = fn(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
}
export const kvGet = k => run('kv', 'readonly', s => s.get(k));
export const kvSet = (k, v) => run('kv', 'readwrite', s => s.put(v, k));
export const kvDel = k => run('kv', 'readwrite', s => s.delete(k));
let saving = false; // Stromsparen: bei geladener Offline-Karte kein Netz benutzen
export const setSaving = v => { saving = Boolean(v); };
const getTile = k => run('tiles', 'readonly', s => s.get(EV.tilePrefix + k));
const putTile = (k, v) => run('tiles', 'readwrite', s => s.put(v, EV.tilePrefix + k));
// Beide Karten liegen im selben Speicher, die Schweizer Kacheln mit Vorsilbe.
const mine = keys => keys.filter(k => EV.tilePrefix ? k.startsWith(EV.tilePrefix) : !k.includes(':'));
export const tileKeys = async () => new Set(mine(await run('tiles', 'readonly', s => s.getAllKeys())).map(k => k.slice(EV.tilePrefix.length)));
export async function clearTiles() {
  const keys = mine(await run('tiles', 'readonly', s => s.getAllKeys()));
  return run('tiles', 'readwrite', s => { keys.forEach(k => s.delete(k)); });
}

async function fetchTile(key, signal) {
  const r = await fetch(EV.map.url(...key.split('/')), { signal });
  if (!r.ok) throw Object.assign(new Error(`Kachel ${key}: ${r.status}`), { status: r.status });
  return r.arrayBuffer();
}

/** Fehlt eine Kachel offline, wird der Ausschnitt aus einer gröberen Stufe vergrössert. */
async function fromParent(z, y, x) {
  for (let up = 1; up <= 5 && z - up >= 0; up++) {
    const n = 2 ** up, buf = await getTile(`${z - up}/${Math.floor(y / n)}/${Math.floor(x / n)}`);
    if (!buf) continue;
    const img = await createImageBitmap(new Blob([buf]));
    const c = document.createElement('canvas'), s = img.width / n;
    c.width = c.height = 256;
    c.getContext('2d').drawImage(img, (x % n) * s, (y % n) * s, s, s, 0, 0, 256, 256);
    return (await new Promise(ok => c.toBlob(ok))).arrayBuffer();
  }
  return null;
}

/** MapLibre-Protokoll topo://z/y/x: zuerst Speicher, dann Netz, dann gröbere Stufe. */
export async function topoProtocol({ url }, abort) {
  const key = url.replace('topo://', ''), [z, y, x] = key.split('/').map(Number);
  const saved = await getTile(key).catch(() => null);
  if (saved) return { data: saved };
  let failure;
  if (navigator.onLine && !saving) {
    // Bei schwachem Netz nicht ewig warten.
    const wait = new AbortController(), timer = setTimeout(() => wait.abort(), 8000);
    abort.signal.addEventListener('abort', () => wait.abort());
    try {
      const data = await fetchTile(key, wait.signal);
      if (z <= 15) putTile(key, data).catch(() => {});
      return { data };
    } catch (e) { failure = e; } finally { clearTimeout(timer); }
    if (abort.signal.aborted) throw failure;
  }
  const data = await fromParent(z, y, x).catch(() => null);
  if (data) return { data };
  throw failure || new Error('Kachel offline nicht vorhanden');
}

const RADIUS = { 5: 40, 6: 30, 7: 20, 8: 12, 9: 8, 10: 6, 11: 4, 12: 3, 13: 2, 14: 1.5, 15: 0.8 }; // km neben der Route

/** Kacheln im Korridor um die Route, grobe Stufen zuerst. */
export function corridor(route, maxZoom) {
  const keys = [];
  for (let z = 5; z <= maxZoom; z++) {
    const n = 2 ** z, set = new Set(), rk = RADIUS[z];
    let li = -1;
    for (let i = 0; i < route.lat.length; i++) {
      if (li >= 0 && i < route.lat.length - 1 && distM(route.lat[li], route.lon[li], route.lat[i], route.lon[i]) < rk * 250) continue;
      li = i;
      const la = route.lat[i], lo = route.lon[i], dLat = rk / 111.2, dLon = rk / (111.2 * Math.cos(la * Math.PI / 180));
      const X = o => Math.floor((o + 180) / 360 * n);
      const Y = a => Math.floor((1 - Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI) / 2 * n);
      for (let x = X(lo - dLon); x <= X(lo + dLon); x++) for (let y = Y(la + dLat); y <= Y(la - dLat); y++) set.add(`${z}/${y}/${x}`);
    }
    keys.push(...set);
  }
  return keys;
}

/** Lädt fehlende Kacheln, bis zu 6 gleichzeitig. Abbrechen und später fortsetzen ist möglich. */
export async function download(keys, onProgress, signal) {
  const have = await tileKeys(), todo = keys.filter(k => !have.has(k));
  let done = keys.length - todo.length, bytes = 0, failed = 0, next = 0, streak = 0, fatal = null;
  onProgress({ done, total: keys.length, bytes, failed });
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < todo.length && !signal.aborted && !fatal) {
      const key = todo[next++];
      for (let attempt = 0; ; attempt++) {
        try {
          const buf = await fetchTile(key, AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : signal);
          try { await putTile(key, buf); } catch (e) { fatal = new Error('Der Speicher auf dem Handy ist voll oder gesperrt.'); break; }
          done++; bytes += buf.byteLength; streak = 0;
          break;
        } catch (e) {
          if (signal.aborted || fatal) break;
          if (e.status === 404 || attempt >= 2) {
            failed++;
            if (++streak >= 12) fatal = new Error('Der Kartenserver antwortet nicht. Bitte später fortsetzen.');
            break;
          }
          await new Promise(r => setTimeout(r, 800 * 2 ** attempt));
        }
      }
      onProgress({ done, total: keys.length, bytes, failed });
    }
  }));
  if (fatal) throw fatal;
  return { done, total: keys.length, bytes, failed };
}
