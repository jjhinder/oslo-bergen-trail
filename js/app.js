import { decodeRoute, encodeRoute, parseGpx, locate, pointAt, indexAt, toGpx } from './route.js';
import { planTimes, schedule, etaAt, openAt, oslo, toLocal, fromLocal, clock, dayClock, dateClock, duration, HOUR } from './plan.js';
import { GEAR as ALL_GEAR, PINK } from '../data/race.js';
import { EV, EVENTS } from './events.js';
import { MapView, BASES } from './map.js';
import * as store from './offline.js';
import { encodePlan, decodePlan, mergePlan, cleanTraining, decodeTraining, weekAt, eventOf } from './share.js';

const { CPS, SHOPS, HUTS, BAGS, RULES, TODO, LEGS, DEFAULT_START, STAND } = EV, OBT = EV.id === 'obt';
const GEAR = OBT ? ALL_GEAR : ALL_GEAR.map(([t, l]) => [t, l.filter(g => !g[0].startsWith('GPS-Tracker'))]);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ---------- Zustand ---------- */
const BASE_H = CPS.reduce((n, c) => n + c.legH + c.stopH, 0); // Dauer des Standardplans
const EMPTY = { team: '', goal: BASE_H, trial: null, start: DEFAULT_START, log: {}, cp: {}, fix: null, checks: {}, extra: [], notes: {}, done: {}, training: null };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let state = { ...structuredClone(EMPTY), ...read(EV.stateKey, {}) };
let prefs = { token: '', base: 'topo', gps: false, welcome: false, ...read('obt-prefs', {}) }; // bleibt nur auf diesem Handy
let weather = read(EV.weatherKey, {});
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Speichern hat nicht geklappt, der Speicher ist voll.'); } };
const save = () => write(EV.stateKey, state);
const savePrefs = () => write('obt-prefs', prefs);

let route, customRoute = false, cps, shops, huts, rows, tab = 'map', page = null, win = [0, 1], cursorKm = null, watch = null, following = false, dl = null, tiles = null;

const placed = new Map(); // Suche auf 20000 Punkten nur einmal pro Ort
function place(p, hint) {
  const key = `${p.lat},${p.lon},${hint}`, l = placed.get(key) ?? locate(route, p.lat, p.lon, hint);
  placed.set(key, l);
  return { ...p, km: l.km, off: l.off }; }
function rebuild() {
  let prev = 0;
  cps = planTimes(CPS, state.cp, state.goal).map((c, i) => {
    const { name = c.name, lat = c.lat, lon = c.lon } = state.cp[c.id] || {}, o = state.cp[c.id] || {}, end = i === 0 ? 0 : i === CPS.length - 1 ? route.total : null;
    const m = { ...c, name, lat, lon };
    if (customRoute && end != null) { const q = pointAt(route, end); Object.assign(m, { lat: q.lat, lon: q.lon }); }
    const p = place(m, customRoute || o.lat != null ? null : c.km);
    prev = end ?? Math.max(prev, p.km); // Reihenfolge der Posten bleibt auch auf einer fremden Route erhalten
    return { ...p, km: prev };
  });
  const pois = list => list.map(s => s.lat ? s : { ...s, ...(({ lat, lon }) => ({ lat, lon }))(HUTS.find(h => h.name === s.hut)) })
    .map(s => place(s, customRoute ? null : s.km)).filter(s => s.off < 3000).sort((a, b) => a.km - b.km);
  shops = pois(SHOPS).map(s => ({ ...s, kind: 'shop' }));
  huts = pois(HUTS).map(h => ({ ...h, kind: 'hut', id: h.name }));
  refresh();
}
function refresh() {
  rows = schedule(route, cps, startMs(), state.log, state.fix, Date.now());
  store.setSaving(racing() && tiles?.size > EV.savedMap); // im Rennen reicht die gespeicherte Karte, das Netz bleibt still
}
const startMs = () => fromLocal(state.start) ?? fromLocal(DEFAULT_START);
const eta = km => etaAt(route, rows, km);

/** Aktueller Stand: die neueste Angabe aus Position und eingeloggten Posten. */
function current() {
  let best = state.fix ? { km: state.fix.km, t: state.fix.t, src: state.fix.manual ? 'von Hand gesetzt' : 'GPS' } : null;
  for (const c of cps) {
    const l = state.log[c.id] || {};
    for (const t of [l.arr, l.dep]) if (t != null && (!best || t >= best.t)) best = { km: c.km, t, src: `Posten ${c.name}` };
  }
  return best;
}
/** Nächster Posten, an dem ihr noch nicht seid, und der Posten, an dem ihr gerade steht. */
function where() {
  let li = 0;
  cps.forEach((c, i) => { if (state.log[c.id]?.arr != null || state.log[c.id]?.dep != null) li = i; });
  const cur = current(), km = cur?.km ?? 0;
  const l = state.log[cps[li].id] || {};
  const moved = state.fix && state.fix.t > (l.dep ?? l.arr ?? 0) && state.fix.km > cps[li].km + 0.3;
  const at = l.dep == null && !moved && (li === 0 || l.arr != null) ? li : null;
  let next = li + 1;
  while (next < cps.length - 1 && cps[next].km < km - 0.3) next++;
  return { cur, km, at, next: Math.min(next, cps.length - 1), finished: state.log[cps.at(-1).id]?.arr != null };
}

/* ---------- Meldungen ---------- */
let toastTimer;
function toast(text, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button data-act="${action[0]}">${esc(action[1])}</button>` : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  if (!action) toastTimer = setTimeout(() => t.hidden = true, 5000);
}
function sheet(html) {
  const d = $('#sheet');
  d.innerHTML = `<button class="close" data-act="close" aria-label="Schliessen">×</button>${html}`;
  if (!d.open) d.showModal();
  d.tabIndex = -1; d.focus();
}
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#sheet').addEventListener('close', () => {
  stopScan(); if (!prefs.welcome && (!isIos || installed)) { prefs.welcome = true; savePrefs(); } });

/* ---------- Karte ---------- */
const map = new MapView($('#map'), {
  onPoi: p => sheet(poiHtml(p)),
  onMapClick: (lat, lon) => { const l = locate(route, lat, lon, cursorKm); if (l.off < 1500) setCursor(l.km); else setCursor(null); },
  onUserMove: () => { following = false; followState(); },
});
const racing = () => Boolean(state.log.start?.dep) || Date.now() > startMs() - 12 * HOUR;
/** Die Karte braucht am meisten Strom, darum startet sie erst beim ersten Öffnen. */
let mapStarted = false;
function startMap() {
  if (mapStarted) return;
  mapStarted = true;
  showBase(prefs.token && navigator.onLine && !racing() ? prefs.base : 'topo', true).then(() => map.setDone(current()?.km ?? 0));
}
async function showBase(base, quiet) {
  if (base !== 'topo' && !prefs.token) { sheet(tokenHtml()); return; }
  try {
    if (base !== 'topo' && !navigator.onLine) throw new Error('Mapbox braucht Internet.');
    await map.show(base, prefs.token);
    if (!quiet) { prefs.base = base; savePrefs(); }
  } catch (e) {
    toast(`${e.message} Ich zeige die Topokarte.`);
    if (map.base !== 'topo' || !map.ready) await map.show('topo');
  }
}
const badge = o => `<b class="tag ${o.state}">${esc(o.text)}</b>`;
const offText = m => m < 1000 ? `${Math.round(m / 5) * 5} m neben der Route` : `${num(m / 1000, 1)} km neben der Route`;
const offShort = m => m < 20 ? 'am Weg' : offText(m).replace(' neben der Route', ' abseits');
function poiHtml(p) {
  if (p.kind === 'cp') {
    const i = cps.findIndex(c => c.id === p.id), c = cps[i], r = rows[i];
    return `<h2>${esc(c.name)}</h2>${facts([['Strecke', `km ${num(c.km)}`], [i ? 'Ankunft' : 'Start', i ? dayClock(r.arr) : dateClock(r.dep)], c.sleepH && ['Schlaf', `${num(c.sleepH, 1)} h`], OBT && ['Dropbag', c.bag ? 'ja' : 'nein']])}
      ${racing() && i && where().at == null && i >= where().next ? `<button class="btn wide" data-act="log" data-arg="${c.id}:arr">Einchecken</button>` : ''}<button class="btn alt" data-act="openCp" data-arg="${c.id}">Im Plan öffnen</button>`;
  }
  const t = eta(p.km);
  if (p.kind === 'hut') return `<h2>${esc(p.name)}</h2><p class="mut">Hütte, km ${num(p.km)}, ${offShort(p.off)}</p><p>${esc(p.note)}</p>`;
  return `<h2>${esc(p.name)}</h2><p class="mut">km ${num(p.km)}, ${offShort(p.off)}</p>${facts([['Ihr seid dort', dayClock(t)], ['Dann', badge(openAt(p.hours, t))]])}<p>${esc(p.do)}</p>${hoursHtml(p.hours)}`;
}
const hhmm = x => `${Math.floor(x)}${x % 1 ? ':' + String(Math.round(x % 1 * 60)).padStart(2, '0') : ''}`;
function hoursHtml(h) {
  if (h === '24') return '<p class="mut">Immer offen</p>';
  if (!h) return '';
  const f = d => d ? `${hhmm(d[0])}–${hhmm(d[1])}` : 'zu', same = h.slice(1, 6).every(d => f(d) === f(h[1]));
  const wk = same ? `Mo–Fr ${f(h[1])}` : ['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((n, i) => `${n} ${f(h[i + 1])}`).join(', ');
  return `<p class="mut">${wk}, Sa ${f(h[6])}, So ${f(h[0])}</p>`;
}
function layersHtml() {
  return `<h2>Karte</h2><div class="list">${Object.entries(BASES).map(([k, b]) =>
    `<button class="row" data-act="base" data-arg="${k}" aria-pressed="${map.base === k}"><span><strong>${b.name}</strong><small>${b.info}</small></span>${map.base === k ? '<i>✓</i>' : ''}</button>`).join('')}</div>
    ${map.base !== 'topo' ? `<button class="btn alt" data-act="terrain">${map.terrain ? '3D aus' : '3D ein'}</button>` : ''}
    <button class="btn alt" data-act="page" data-arg="offline">Offline-Karte laden</button>`;
}
const tokenHtml = () => `<h2>Mapbox</h2><p>Den «Default public token» von <a href="https://account.mapbox.com/access-tokens/" target="_blank" rel="noopener">account.mapbox.com</a> kopieren und hier einfügen. Er bleibt auf diesem Handy.</p>
  <label>Token<input id="token" value="${esc(prefs.token)}" placeholder="pk.…" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
  <button class="btn wide" data-act="saveToken">Speichern</button>${prefs.token ? '<button class="btn alt" data-act="dropToken">Token entfernen</button>' : ''}`;

/* ---------- Höhenprofil ---------- */
/** Das echte Höhenprofil als Bergkette. Jede Etappe hat ihre Farbe, Zurückgelegtes ist gedämpft. */
const ranges = new Map();
function range(a, b, done = 0) {
  const key = [a, b, done.toFixed(1), cps.map(c => c.km)].join();
  if (ranges.has(key)) return ranges.get(key);
  const W = 400, H = 100, span = b - a, step = span / 220, pts = [];
  for (let km = a; km < b; km += step) pts.push([km, pointAt(route, km).ele]);
  pts.push([b, pointAt(route, b).ele]);
  const lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]), lo + 250);
  const x = km => ((km - a) / span * W).toFixed(1), y = e => H - 16 - (e - lo) / (hi - lo) * (H - 18);
  let out = '';
  for (let i = 1; i < cps.length; i++) for (const [f, t, past] of [[cps[i - 1].km, Math.min(cps[i].km, done), 1], [Math.max(cps[i - 1].km, done), cps[i].km, 0]]) {
    const from = Math.max(a, f), to = Math.min(b, t);
    if (to - from < 0.05) continue;
    const seg = [[from, pointAt(route, from).ele], ...pts.filter(p => p[0] > from && p[0] < to), [to, pointAt(route, to).ele]];
    const shape = drop => `M${x(from)} ${H}` + seg.map(([k, e]) => `L${x(k)} ${Math.min(H, y(e) + drop * (0.6 + 0.4 * Math.sin(k * 19 / span))).toFixed(1)}`).join('') + `L${x(to)} ${H}Z`;
    out += `<g fill="${LEGS[i - 1]}"${past ? ' opacity=".32"' : ''}><path d="${shape(0)}"/><path d="${shape(26)}" fill="#000" opacity=".22"/><path d="${shape(56)}" fill="#000" opacity=".28"/></g>`;
  }
  const at = done > a && done < b ? `<i style="left:${(done - a) / span * 100}%"></i>` : '';
  const svg = `<div class="range" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${out}</svg>${at}</div>`;
  if (ranges.size > 40) ranges.clear();
  ranges.set(key, svg);
  return svg;
}
function legChips() {
  const all = win[0] === 0 && win[1] === route.total;
  $('#legs').innerHTML = `<button data-act="leg" data-arg="0" aria-pressed="${all}">Alles</button>` + cps.slice(1).map((c, i) =>
    `<button style="--c:${LEGS[i]}" data-act="leg" data-arg="${i + 1}" aria-pressed="${!all && win[0] === cps[i].km && win[1] === c.km}">${esc(cps[i].short)}–${esc(c.short)}</button>`).join('');
}
function draw() {
  const cv = $('#chart'), W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
  if (!W) return;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'), css = getComputedStyle(document.body), col = n => css.getPropertyValue(n).trim();
  g.scale(dpr, dpr);
  const [a, b] = win, top = 16, x = km => (km - a) / (b - a) * W;
  const i0 = indexAt(route, a), i1 = Math.min(route.km.length - 1, indexAt(route, b) + 1);
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i <= i1; i++) { lo = Math.min(lo, route.ele[i]); hi = Math.max(hi, route.ele[i]); }
  const span = Math.max(hi - lo, 100), y = e => H - 4 - (e - lo) / span * (H - top - 6);
  const cur = current(), done = cur?.km ?? 0;
  for (let i = 1; i < cps.length; i++) {
    const x0 = Math.max(0, x(cps[i - 1].km)), x1 = Math.min(W, x(cps[i].km));
    if (x1 <= x0) continue;
    g.beginPath(); g.moveTo(x0, H);
    for (let px = x0; px < x1; px++) g.lineTo(px, y(pointAt(route, a + px / W * (b - a)).ele));
    g.lineTo(x1, y(pointAt(route, a + x1 / W * (b - a)).ele)); g.lineTo(x1, H); g.closePath();
    g.fillStyle = LEGS[i - 1]; g.fill();
  }
  if (done > a) { g.fillStyle = '#000a'; g.fillRect(0, 0, x(done), H); }
  g.font = '600 12px "Schibsted Grotesk", system-ui'; g.fillStyle = col('--mut'); g.strokeStyle = col('--rule'); g.lineWidth = 1;
  let lastLabel = -99;
  for (const c of cps) if (c.km >= a - 0.01 && c.km <= b + 0.01) {
    const px = Math.max(0.5, Math.min(W - 0.5, x(c.km)));
    g.beginPath(); g.moveTo(px, top); g.lineTo(px, H); g.stroke();
    const w = g.measureText(c.short).width, tx = Math.max(0, Math.min(W - w, px - w / 2));
    if (tx > lastLabel + 4) { g.fillText(c.short, tx, 11); lastLabel = tx + w; }
  }
  g.fillStyle = '#fff';
  for (const s of shops) if (s.plan && s.km > a && s.km < b) { g.beginPath(); g.arc(x(s.km), y(pointAt(route, s.km).ele) - 5, 3, 0, 7); g.fill(); }
  const mark = (km, c) => { const p = pointAt(route, km); g.strokeStyle = g.fillStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(x(km), top); g.lineTo(x(km), H); g.stroke(); g.beginPath(); g.arc(x(km), y(p.ele), 4, 0, 7); g.fill(); };
  if (cursorKm != null && cursorKm >= a && cursorKm <= b) mark(cursorKm, '#fff');
  readout();
}
function readout() {
  const [a, b] = win;
  if (cursorKm == null) {
    const p = pointAt(route, a), q = pointAt(route, b);
    $('#readout').innerHTML = `<strong>${num(b - a, 1)} km</strong><span>↑ ${num(q.up - p.up)} m</span><span>↓ ${num(q.down - p.down)} m</span>`;
    return;
  }
  const p = pointAt(route, cursorKm), n = cps.find(c => c.km > cursorKm + 0.05) || cps.at(-1), q = pointAt(route, n.km);
  $('#readout').innerHTML = `<strong>km ${num(p.km, 1)}</strong><span>${num(p.ele)} m ü. M.</span><span>${dayClock(eta(p.km))}</span><span>bis ${esc(n.short)}: ${num(n.km - p.km, 1)} km, ↑ ${num(q.up - p.up)} m</span>`;
}
function setCursor(km) { cursorKm = km; map.setCursor(km == null ? null : pointAt(route, km)); draw(); }
{
  const cv = $('#chart');
  const move = e => { const r = cv.getBoundingClientRect(); setCursor(win[0] + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (win[1] - win[0])); };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); move(e); });
  cv.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') move(e); });
}

/* ---------- Position ---------- */
const GEO = { enableHighAccuracy: true, timeout: 30000, maximumAge: 5000 };
const GEOERR = { 1: 'Der Standort ist nicht erlaubt. Einstellungen > Datenschutz > Ortungsdienste > Safari-Websites.', 2: 'Kein GPS-Signal. Freie Sicht zum Himmel hilft.', 3: 'GPS braucht zu lange. Bitte nochmals versuchen.' };
let lastPos = null;
let drawnAt = 0;
function onPosition(p, silent) {
  const { latitude: lat, longitude: lon, accuracy } = p.coords;
  lastPos = { lat, lon, accuracy, alt: p.coords.altitude, t: Date.now() };
  map.setMe(lastPos);
  const cur = current();
  const l = locate(route, lat, lon, cur && Date.now() - cur.t < 12 * HOUR ? cur.km : racing() ? expectedKm() : null);
  lastPos.off = l.off; lastPos.km = l.km;
  const far = l.off > 5000, warn = $('#offroute');
  warn.hidden = far || l.off <= Math.max(100, accuracy * 1.5);
  warn.textContent = `Ihr seid ${offText(l.off)}. Karte prüfen.`;
  if (!racing() || accuracy > 500) return; // vor dem Rennen nur anzeigen, ungenaue Punkte nicht werten
  if (far) { if (!silent) toast(`Ihr seid ${num(l.off / 1000)} km von der Route entfernt. Euer Stand im Rennen bleibt unverändert.`); return; }
  state.fix = { km: l.km, t: Date.now(), off: l.off, acc: accuracy };
  save(); refresh(); map.setDone(l.km);
  if (tab === 'map' && !page) draw();
  else if (silent && tab === 'now' && !page && !$('#sheet').open && Date.now() - drawnAt > 20000) { drawnAt = Date.now(); render(true); }
}
function expectedKm() {
  const now = Date.now(), i = rows.findIndex(r => r.arr > now);
  if (i < 1) return i === 0 ? 0 : route.total;
  let lo = cps[i - 1].km, hi = cps[i].km;
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (eta(m) < now) lo = m; else hi = m; }
  return lo;
}
const locateOnce = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => { onPosition(p); ok(lastPos); }, e => { toast(GEOERR[e.code] || 'Standort nicht verfügbar.'); no(e); }, GEO));
function followState() { $('#followbtn').setAttribute('aria-pressed', String(watch != null)); $('#followbtn').classList.toggle('centered', following); }
/** GPS läuft nur, solange die App sichtbar ist. Im Hintergrund ist es immer aus. */
function stopGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; $('#offroute').hidden = true; followState(); }
function startGps(silent) {
  if (watch == null && navigator.geolocation) {
    let first = !silent;
    watch = navigator.geolocation.watchPosition(p => {
      onPosition(p, !first); first = false;
      if (following && tab === 'map') { map.fly(lastPos.lat, lastPos.lon, 13); }
    }, e => { if (!silent || e.code === 1) toast(GEOERR[e.code] || 'Standort nicht verfügbar.'); if (e.code === 1) { prefs.gps = false; savePrefs(); following = false; stopGps(); } }, GEO);
  }
  followState();
}
function follow() {
  if (watch != null && following) { following = false; prefs.gps = false; savePrefs(); stopGps(); toast('GPS ist aus.'); return; }
  following = true;
  if (watch != null && lastPos) map.fly(lastPos.lat, lastPos.lon, 13);
  else toast('GPS läuft, solange die App offen ist. Nochmals tippen schaltet es aus.');
  prefs.gps = true; savePrefs();
  startGps();
}
/** Im Rennen beim Öffnen der App von selbst orten, sobald GPS einmal eingeschaltet wurde. */
const autoGps = () => { if (prefs.gps && racing() && !document.hidden) startGps(true); };

/* ---------- Seiten ---------- */
const sect = (title, body, cls = '') => `<section class="${cls}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
const facts = list => `<dl class="facts">${list.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const huge = (n, unit) => `<p class="huge">${n}<small>${unit}</small></p>`;
const line = (act, arg, title, info, right = '') => `<button class="row" data-act="${act}" data-arg="${esc(arg)}"><span><strong>${title}</strong>${info ? `<small>${info}</small>` : ''}</span>${right}</button>`;
const box = (key, text, small = '', extra = '') => `<label class="check"><input type="checkbox" data-change="check" data-arg="${esc(key)}" ${state.checks[key] ? 'checked' : ''}><span>${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}</span>${extra}</label>`;
function deltaText(ms) {
  if (Math.abs(ms) < 5 * 60e3) return '<b class="tag open">im Plan</b>';
  return ms > 0 ? `<b class="tag soon">+${duration(ms)}</b>` : `<b class="tag open">−${duration(ms)}</b>`;
}
const cutoff = r => r.cutH == null ? null : startMs() + r.cutH * HOUR;
const packed = () => { const must = GEAR.flatMap(([, l]) => l).filter(g => g[1]); return [must.filter(g => state.checks[gearKey(g)]).length, must.length]; };

const dayText = (day, add = 0) => { const d = new Date(Date.parse(day) + add * 864e5); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.`; };
const thisWeek = () => state.training ? weekAt(state.training, toLocal(Date.now()).slice(0, 10)) : -1;
const weekFacts = w => facts([w[2] && ['Zeit', `${num(w[2], w[2] % 1 ? 1 : 0)} h`], w[3] && ['Laufen', `${num(w[3])} km`], w[4] && ['Aufstieg', `${num(w[4])} m`]]);
const weekUnits = w => w[5].map((u, i) => box(`tr:${w[0]}:${i}`, u)).join('');
const phaseColor = w => LEGS[[...new Set(state.training.map(x => x[1]))].indexOf(w[1]) % LEGS.length];
function weekHtml() {
  const w = state.training?.[thisWeek()];
  return w ? sect('Diese Woche', `<p class="phase" style="--c:${phaseColor(w)}">${esc(w[1])}</p>${weekFacts(w)}${weekUnits(w)}<button class="link" data-act="page" data-arg="training">Alle Wochen</button>`, 'week') : '';
}

const PAGES = {
  now() {
    const w = where(), now = Date.now(), start = startMs(), next = rows[w.next];
    const trial = (OBT ? '' : '<div class="trial"><strong>Hauptprobe</strong><button data-act="event" data-arg="obt">Zu Oslo–Bergen</button></div>') + (state.trial ? '<div class="trial"><strong>Testlauf</strong><button data-act="endTrial">Beenden</button></div>' : '');
    if (w.finished) return trial + `<section class="hero"><p class="top"><span>${state.team ? `Gratulation, ${esc(state.team)}` : 'Gratulation'}</span></p><h1>${esc(rows.at(-1).name)}</h1>${huge(duration(state.log[rows.at(-1).id].arr - (state.log.start?.dep ?? start)), '')}${range(0, route.total)}${undo()}</section>`;
    if (!racing()) {
      const other = OBT ? probeInfo() : null;
      return trial + `<section class="hero"><p class="top"><span>${state.team ? esc(state.team) : `${num(route.total)} km`}</span><span>${dateClock(start)}</span></p><h1>${EV.name}</h1>${huge(Math.ceil((start - now) / 864e5), 'Tage')}${range(0, route.total)}
        ${facts([['Zielzeit', goalShort(state.goal)], [EV.finish, dayClock(rows.at(-1).pArr)], ['Aufstieg', `${num(route.up.at(-1))} m`]])}</section>
        <div class="duo"><button data-act="page" data-arg="team">Zielzeit</button><button data-act="page" data-arg="share">Teilen</button><button data-act="trial">Testlauf</button></div>` +
        weekHtml() + (other && other.start > now - 48 * HOUR ? sect('Hauptprobe', line('event', 'probe', EVENTS.probe.name, `${dateClock(other.start)}, ${num(EVENTS.probe.CPS.at(-1).km)} km`, `<strong>${Math.max(0, Math.ceil((other.start - now) / 864e5))} Tage</strong>`)) : '') + sect('Bis zum Start', TODO.map(([k, t, d]) => box('todo:' + k, t, d)).join(''));
    }
    const p = pointAt(route, w.km), q = pointAt(route, next.km), cut = cutoff(next), at = w.at != null ? rows[w.at] : null, from = cps[w.next - 1].km;
    const top = `<p class="top"><span>km ${num(w.km, 1)} von ${num(route.total)}</span><span>${EV.finish} ${dayClock(rows.at(-1).arr)}</span></p>`;
    const ahead = facts([['Ankunft', dayClock(next.arr)], ['Plan', deltaText(next.arr - next.pArr)], ['Aufstieg', `${num(q.up - p.up)} m`],
      cut && ['Bis Cut-off 2023/25', cut > next.arr ? duration(cut - next.arr) : `<b class="tag closed">${duration(cut - next.arr)} zu spät</b>`]]);
    const dist = num(Math.max(0, next.km - w.km), 1).split('.');
    let html = trial;
    if (at && w.at > 0) html += `<section class="hero post main"><p class="top"><span>Am Posten</span><span>km ${num(at.km)}</span></p><h1>${esc(at.name)}</h1>
      ${facts([['Eingecheckt', dayClock(at.arr)], ['Weiter um', dayClock(at.arr + at.stopH * HOUR)], ['Schlaf', at.sleepH ? duration(at.sleepH * HOUR) : 'keiner'], at.carry && ['Mitnehmen', at.carry[0] ? `${num(at.carry[0])} kcal` : 'Rest'], at.cutH && ['Cut-off 2023/25', dayClock(cutoff(at))]])}
      <button class="btn wide" data-act="log" data-arg="${at.id}:dep">Auschecken</button>${undo()}</section>`;
    html += `<section class="hero ${at && w.at > 0 ? 'then' : 'main'}">${at && w.at > 0 ? '' : top}<h1>${esc(next.name)}</h1>${huge(dist[0], (dist[1] ? '.' + dist[1] : '') + ' km')}${range(from, next.km, w.km)}${ahead}
      ${at && w.at > 0 ? '' : at ? '<button class="btn wide" data-act="log" data-arg="start:dep">Start!</button>' : `<button class="btn wide" data-act="log" data-arg="${next.id}:arr">${w.next === rows.length - 1 ? 'Im Ziel!' : `Einchecken in ${esc(next.name)}`}</button>${undo()}`}</section>
      <div class="duo"><button data-act="gps">GPS</button><button data-act="manual">km eingeben</button><button data-act="page" data-arg="share">Teilen</button></div>`;
    const shop = shops.find(s => s.plan && s.km > w.km + 0.2), hut = huts.find(h => h.km > w.km + 0.1);
    const near = (s, extra = '') => s ? line('poi', s.id, esc(s.name), `in ${num(s.km - w.km, 1)} km, ${dayClock(eta(s.km))}`, extra) : '';
    return html + (shop || hut ? sect('Voraus', near(shop, shop && badge(openAt(shop.hours, eta(shop.km)))) + near(hut, '<small>Hütte</small>')) : '');
  },

  plan() {
    const done = current()?.km ?? 0;
    return lateHtml() + rows.map((r, i) => {
      const l = state.log[r.id] || {}, prev = rows[i - 1], last = i === rows.length - 1;
      const up = i ? pointAt(route, r.km).up - pointAt(route, prev.km).up : 0;
      return `<details class="cp ${l.arr || l.dep ? 'past' : ''}" id="cp-${r.id}"><summary>${i ? range(prev.km, r.km, done) : ''}
        <span class="line"><strong>${esc(r.name)}</strong><b>${dayClock(i ? r.arr : r.dep)}</b></span>
        <span class="line"><small>km ${num(r.km)}${i ? `, +${num(r.km - prev.km)} km, ↑ ${num(up)} m` : ''}</small><small>${i && !last ? `weiter ${dayClock(r.dep)}` : ''}</small></span></summary>
        <div class="in">${facts([i && ['Nach Plan', dayClock(r.pArr)], i && ['Unterwegs', duration(r.legH * HOUR)], i && !last && ['Stopp', duration(r.dep - r.arr)], r.sleepH && ['Schlaf', `${num(r.sleepH, 1)} h`],
          r.cutH && ['Cut-off 2023/25', dayClock(cutoff(r))], !last && OBT && ['Dropbag 2025', r.bag ? 'ja' : 'nein'], r.carry && ['Mitnehmen', r.carry[0] ? `${num(r.carry[0])} kcal` : 'Rest']])}
        ${r.leg ? `<p>${esc(r.leg)}</p>` : ''}${r.stop ? `<p>${esc(r.stop)}</p>` : ''}
        ${customRoute && r.off > 1000 && i && !last ? `<p class="warn">Posten liegt ${offText(r.off)}.</p>` : ''}
        <details class="more"><summary>Ändern</summary><div class="grid">${i ? `<label>Eingecheckt<input type="datetime-local" data-change="log" data-arg="${r.id}:arr" value="${l.arr ? toLocal(l.arr) : ''}"></label>` : ''}
        ${last ? '' : `<label>Ausgecheckt<input type="datetime-local" data-change="log" data-arg="${r.id}:dep" value="${l.dep ? toLocal(l.dep) : ''}"></label>`}
        ${i ? `<label>Stunden unterwegs<input type="number" inputmode="decimal" min="0.5" max="60" step="any" data-change="cp" data-arg="${r.id}:legH" value="${+r.legH.toFixed(2)}"></label>` : ''}
        ${i && !last ? `<label>Stunden Stopp<input type="number" inputmode="decimal" min="0" max="24" step="any" data-change="cp" data-arg="${r.id}:stopH" value="${+r.stopH.toFixed(2)}"></label>` : ''}</div>
        <label>Notizen<textarea rows="2" data-change="note" data-arg="${r.id}">${esc(state.notes[r.id])}</textarea></label>
        ${i && !last ? `<button class="btn alt" data-act="editCp" data-arg="${r.id}">Posten verschieben</button>` : ''}</details>
        ${i ? `<button class="btn alt" data-act="legMap" data-arg="${i}">Auf der Karte</button>` : ''}</div></details>`;
    }).join('') + `<section><button class="btn alt" data-act="page" data-arg="team">${OBT ? 'Zielzeit, Schlaf und Start' : 'Zielzeit und Start'}</button></section>`;
  },

  food() {
    const w = where(), item = s => { const t = eta(s.km), gone = s.km < w.km - 0.5; return `<div class="${gone ? 'gone' : ''}">${line('poi', s.id, esc(s.name), `km ${num(s.km)}, ${offShort(s.off)}`, `<span class="right"><strong>${gone ? 'vorbei' : dayClock(t)}</strong>${gone ? '' : badge(openAt(s.hours, t))}</span>`)}</div>`; };
    return sect('Stopps', shops.filter(s => s.plan).map(item).join('')) +
      (!OBT ? '' : sect('Rucksack pro Person', cps.map((c, i) => c.carry?.[0] ? `<div class="kcal" style="--c:${LEGS[i]}"><b>${num(c.carry[0])}</b><span><strong>ab ${esc(c.name)}</strong><small>${esc(c.carry[1])}</small></span></div>` : '').join('')) +
      sect('Weitere Läden', shops.filter(s => !s.plan).map(item).join('') + '<p class="mut">Öffnungszeiten Stand Dezember 2026</p>'));
  },

  more() {
    const go = (k, t, s) => `<button class="row big" data-act="page" data-arg="${k}"><strong>${t}</strong><small>${s}</small></button>`, [n, all] = packed();
    const swap = OBT ? 'probe' : 'obt';
    return `<section><button class="row big" data-act="event" data-arg="${swap}"><strong>${EVENTS[swap].label}</strong><small>wechseln</small></button>${go('gear', 'Packliste', `${n} / ${all}`)}${!OBT ? '' : go('training', 'Training', state.training ? (state.training[thisWeek()] ? `Woche ${thisWeek() + 1} / ${state.training.length}` : 'geladen') : 'kein Plan')}${go('weather', 'Wetter', weather.t ? dayClock(weather.t) : '')}${go('offline', 'Offline-Karte', tiles?.size ? 'geladen' : 'fehlt')}${go('team', 'Team und Zielzeit', goalShort(state.goal))}${go('share', 'Teilen', 'QR, Link')}${go('files', 'Route und Daten', 'GPX')}${OBT ? go('rules', 'Regeln', '') : ''}
      <button class="row big" data-act="token"><strong>Mapbox</strong><small>${prefs.token ? 'verbunden' : 'Token'}</small></button></section>
      <section class="foot"><p>${EV.links.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' ')}</p>
      <p>${esc(route.name)}, ${num(route.total)} km. Daten Stand ${STAND}. Kein Ersatz für Papierkarte und Kompass.</p><p>${EV.credits}</p></section>`;
  },

  training() {
    const paste = `<label>Link oder Code<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="btn" data-act="paste">Übernehmen</button>`;
    if (!state.training) return sect('', `<p>Trainingsplan per Link laden.</p>${paste}`);
    const now = thisWeek(), max = Math.max(...state.training.map(w => w[2]), 1);
    return `<section><div class="bars" aria-hidden="true">${state.training.map((w, i) => `<i class="${i < now ? 'old' : i === now ? 'now' : ''}" style="height:${Math.max(3, w[2] / max * 100)}%;background:${phaseColor(w)}"></i>`).join('')}</div></section>` +
      state.training.map((w, i) => `<details class="wk ${i < now ? 'gone' : ''}" ${i === now ? 'open' : ''}><summary><span><strong>${dayText(w[0])} – ${dayText(w[0], 6)}</strong><small class="phase" style="--c:${phaseColor(w)}">${esc(w[1])}</small></span><b>${num(w[2], w[2] % 1 ? 1 : 0)} h</b></summary>${weekFacts(w)}${weekUnits(w)}</details>`).join('') +
      sect('', `<details class="more"><summary>Anderen Plan laden</summary>${paste}</details><button class="btn alt" data-act="dropTraining">Plan entfernen</button>`);
  },

  rules() {
    return sect('', RULES.map(([k, t]) => `<div class="rule"><b class="tag ${k ? 'open' : k === false ? 'closed' : 'soon'}">${k ? 'Ja' : k === false ? 'Nein' : 'Offen'}</b><span>${t}</span></div>`).join('') +
      '<p class="mut">Stand 31. März 2026. <a href="https://oslobergentrail.com/en/event_en/terms_en" target="_blank" rel="noopener">Ganzes Reglement</a></p>');
  },

  team() {
    return sect('', goalHtml()) +
      (!OBT ? '' : sect('Schlaf', cps.slice(1, -1).map(c => `<label class="pick"><span>${esc(c.name)}</span><select data-change="sleep" data-arg="${c.id}">${Array.from({ length: 9 }, (_, k) => k / 2).map(h => `<option value="${h}" ${h === Math.round(c.sleepH * 2) / 2 ? 'selected' : ''}>${h ? `${num(h, h % 1 ? 1 : 0)} h` : 'kein'}</option>`).join('')}</select></label>`).join(''))) +
      sect('Team', `<label>Namen<input data-change="team" value="${esc(state.team)}" placeholder="Kari & Ola" autocomplete="off"></label>
        <label>Start, ${EV.startNote}<input type="datetime-local" data-change="start" value="${esc(state.start)}"></label>`);
  },

  share() {
    return sect('', `<div id="qr"></div><button class="btn wide" data-act="scan">QR-Code scannen</button><button class="btn alt" data-act="sendLink">Link senden</button>
      <p class="mut">Überträgt Zielzeit, Zeiten und Notizen auf das andere Handy.${shareLink().short ? ' Die Notizen sind zu lang für den QR-Code und gehen nur über den Link mit.' : ''}</p>
      <details class="more"><summary>Link einfügen</summary><label>Link oder Code<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="btn" data-act="paste">Übernehmen</button></details>`);
  },

  gear() {
    const [n, all] = packed();
    return `<section class="hero">${huge(n, `von ${all} Pflichtteilen`)}<progress max="${all}" value="${n}"></progress></section>` +
      GEAR.map(([t, l]) => sect(t, l.map(g => box(gearKey(g), g[0], '', g[1] ? '' : '<small>freiwillig</small>')).join(''))).join('') +
      sect('Eigenes', state.extra.map(n => box('x:' + n, n, '', `<button class="x" data-act="dropExtra" data-arg="${esc(n)}" aria-label="${esc(n)} löschen">×</button>`)).join('') + '<div class="add"><input id="extra" aria-label="Etwas hinzufügen"><button class="btn" data-act="addExtra">Dazu</button></div>') +
      BAGS.map(([t, l]) => sect(`Dropbag ${t}`, l.map(n => box(`${t}:${n}`, n)).join(''))).join('');
  },

  weather() {
    const now = Date.now();
    return sect('', rows.map(r => {
      const past = r.arr < now - 3 * HOUR, f = forecast(r.id, past ? now : r.arr);
      return `<div class="row wx"><span><strong>${esc(r.name)}</strong><small>${past ? 'jetzt' : dateClock(r.arr)}${f ? `<br>${esc(f[4])}, ${num(f[3], 1)} mm, Wind ${num(f[2] * 3.6)} km/h` : ''}</small></span>${f ? `<b>${num(f[1])}°</b>` : `<small>${weather.t ? 'noch zu früh' : '–'}</small>`}</div>`;
    }).join('') + `<p class="mut">MET Norway${weather.t ? `, geladen ${dateClock(weather.t)}` : ''}. Vorhersage 9 Tage voraus.</p>`);
  },

  offline() {
    const have = k => tiles ? k.reduce((n, x) => n + tiles.has(x), 0) : 0;
    const opt = (z, t, s) => { const k = plan(z), h = have(k); return `<div class="opt"><h2>${t}</h2><p class="mut">${s}, ca. ${num(Math.round(k.length * 0.0075) * 10)} MB</p>${h === k.length ? '<b class="tag open">vollständig auf dem Handy</b>' : `${h ? `<progress max="${k.length}" value="${h}"></progress>` : ''}<button class="btn wide" data-act="download" data-arg="${z}" ${dl ? 'disabled' : ''}>${h > k.length * 0.05 ? 'Fortsetzen' : 'Herunterladen'}</button>`}</div>`; };
    return sect('', `<div id="dl">${dl ? progress() : ''}</div>${opt(15, 'Detail', 'Alle Wege und Bäche, fürs Rennen')}${opt(14, 'Standard', 'Weniger Details')}<p class="mut">Im WLAN laden, App offen lassen.</p>${tiles?.size ? '<button class="btn alt" data-act="clearTiles">Karte löschen</button>' : ''}`);
  },

  files() {
    return sect('GPX für die Uhr', `<label>Abschnitt<select id="gpxleg"><option value="0">Ganze Route</option>${cps.slice(1).map((c, i) => `<option value="${i + 1}">${esc(cps[i].name)} – ${esc(c.name)}</option>`).join('')}</select></label><button class="btn wide" data-act="gpx">GPX teilen</button>`) +
      sect('Neue Route', `<p>Aktuell: ${esc(route.name)}</p><label class="btn alt file">GPX wählen<input type="file" data-change="route" accept=".gpx,application/gpx+xml,text/xml,application/xml"></label>${customRoute ? '<button class="btn alt" data-act="resetRoute">Zurück zur Originalroute</button>' : ''}`) +
      sect('Sicherung', '<button class="btn alt" data-act="backup">Sichern</button><label class="btn alt file">Laden<input type="file" data-change="restore" accept=".json,application/json"></label>') +
      sect('Zurücksetzen', '<button class="btn alt" data-act="resetLog">Zeiten und Position löschen</button>');
  },
};
const gearKey = g => g[2] || g[0];
const goalShort = h => EV.days ? `${num(h / 24, 1)} Tage` : duration(h * HOUR);
/** Start der Hauptprobe, auch wenn dort ein anderes Datum eingestellt ist. */
const probeInfo = () => ({ start: fromLocal(read(EVENTS.probe.stateKey, {}).start || EVENTS.probe.DEFAULT_START) });
const goalText = () => `<p class="huge">${EV.days ? num(state.goal / 24, 1) : num(state.goal, state.goal % 1 ? 2 : 0)}<small>${EV.days ? 'Tage' : 'h'}</small></p>${facts([[EV.finish, dateClock(rows.at(-1).pArr)], EV.days && ['Pro Tag', `${num(route.total / (state.goal / 24))} km`], ['Tempo', `${num(route.total / cps.reduce((n, c) => n + c.legH, 0), 1)} km/h`], EV.days && ['Schlaf', `${num(cps.reduce((n, c) => n + c.sleepH, 0), 1)} h`]])}${lateHtml(true)}`;
const goalHtml = () => `<div id="goaltext">${goalText()}</div><input type="range" data-input="goal" min="${EV.goal[0]}" max="${EV.goal[1]}" step="${EV.goal[2]}" value="${state.goal}" aria-label="Zielzeit in Stunden">`;
/** Warnt, wenn ein Posten nach Plan oder Prognose zu spät verlassen wird. */
function lateHtml(plan) {
  const late = rows.filter(r => r.cutH && (plan ? r.pDep : r.dep) > cutoff(r));
  return late.length ? `<p class="warn">Zu spät für den Cut-off 2023/25: ${late.map(r => esc(r.name)).join(', ')}.</p>` : '';
}
function welcome(inBrowser) {
  if (isIos && !installed && !inBrowser) return sheet(`<h2>Zuerst auf den Home-Bildschirm</h2><ol><li>In Safari unten auf <strong>Teilen</strong> tippen.</li><li><strong>Zum Home-Bildschirm</strong> und <strong>Hinzufügen</strong> wählen.</li><li>Die App über das neue Symbol öffnen und dort einrichten.</li></ol><button class="btn alt" data-act="webWelcome">Nur kurz im Browser ansehen</button>`);
  sheet(`${range(0, route.total)}<h2>${EV.name}</h2><label>Wer läuft?<input id="wteam" value="${esc(state.team)}" placeholder="Kari & Ola" autocomplete="off"></label>
    ${goalHtml()}<button class="btn wide" data-act="welcomeDone">Los geht’s</button><button class="btn alt" data-act="page" data-arg="share">Plan übernehmen</button>`);
}
const TITLES = { plan: 'Plan', food: 'Essen', more: 'Mehr', share: 'Teilen', gear: 'Packliste', team: 'Team und Zielzeit', weather: 'Wetter', offline: 'Offline-Karte', files: 'Route und Daten', rules: 'Regeln', training: 'Training' };
const undo = () => undoStack ? '<button class="link" data-act="undo">Rückgängig</button>' : '';
let undoStack = null;
const planCache = {};
const plan = z => planCache[z] ??= store.corridor(route, z);

function render(keep = false) {
  refresh();
  const key = page || tab, isMap = key === 'map', v = $('#view-page');
  const w = where(), own = isMap || key === 'now'; // Karte und Jetzt haben keinen Seitentitel
  document.documentElement.style.setProperty('--leg', racing() && !w.finished ? LEGS[w.next - 1] : PINK);
  $('header').hidden = own;
  if (!own) { $('#title').textContent = TITLES[key]; $('#back').hidden = !page; $('#subtitle').textContent = w.cur ? `km ${num(w.km)}` : ''; }
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', String(b.dataset.arg === tab)));
  $('#view-map').hidden = !isMap; v.hidden = isMap;
  if (isMap) { startMap(); legChips(); map.map?.resize(); draw(); return; }
  const open = [...v.querySelectorAll('details')].map(d => d.open), y = v.scrollTop;
  v.innerHTML = PAGES[key]();
  if (keep) { const now = v.querySelectorAll('details'); if (now.length === open.length) now.forEach((d, i) => { d.open = open[i]; }); v.scrollTop = y; } else v.scrollTop = 0;
  if (page === 'share') drawQr();
}

/* ---------- Wetter ---------- */
const SYMBOL = [['thunder', 'Gewitter'], ['heavysnow', 'starker Schnee'], ['snow', 'Schnee'], ['sleet', 'Schneeregen'], ['heavyrain', 'starker Regen'], ['lightrain', 'leichter Regen'], ['rain', 'Regen'], ['fog', 'Nebel'], ['partlycloudy', 'teils bewölkt'], ['cloudy', 'bewölkt'], ['fair', 'meist klar'], ['clearsky', 'klar']];
function forecast(id, t) {
  const s = weather.cp?.[id];
  if (!s?.length || t > s.at(-1)[0] + 3 * HOUR) return null;
  return s.reduce((b, x) => Math.abs(x[0] - t) < Math.abs(b[0] - t) ? x : b);
}
async function loadWeather() {
  if (!navigator.onLine || (weather.t && Date.now() - weather.t < 30 * 60e3)) return;
  try {
    const cp = {};
    for (const c of cps) {
      const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${c.lat.toFixed(4)}&lon=${c.lon.toFixed(4)}&altitude=${Math.round(pointAt(route, c.km).ele)}`);
      if (!r.ok) throw new Error(r.status);
      cp[c.id] = (await r.json()).properties.timeseries.map(({ time, data }) => {
        const n = data.next_1_hours || data.next_6_hours, code = n?.summary?.symbol_code || '';
        return [Date.parse(time), data.instant.details.air_temperature, data.instant.details.wind_speed, n?.details?.precipitation_amount ?? 0, SYMBOL.find(([k]) => code.includes(k))?.[1] || '–'];
      });
    }
    weather = { t: Date.now(), cp };
    write(EV.weatherKey, weather);
  } catch { toast('Wetter nicht erreichbar.'); }
  if (page === 'weather') render(true);
}

/* ---------- Offline-Karte ---------- */
const progress = () => `<progress max="${dl.total || 1}" value="${dl.done || 0}"></progress><p>${num(dl.done || 0)} von ${num(dl.total || 0)} Kacheln, ${num((dl.bytes || 0) / 1e6)} MB geladen${dl.failed ? `, ${num(dl.failed)} fehlgeschlagen` : ''}</p><button class="btn alt" data-act="stopDownload">Anhalten</button>`;
async function startDownload(z) {
  if (!navigator.onLine) return toast('Zum Herunterladen braucht es Internet.');
  dl = { ctl: new AbortController() };
  navigator.storage?.persist?.().catch(() => {});
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  render(true);
  try {
    let last = 0;
    const res = await store.download(plan(z), p => { Object.assign(dl, p); if (Date.now() - last > 300) { last = Date.now(); if ($('#dl')) $('#dl').innerHTML = progress(); } }, dl.ctl.signal);
    toast(dl.ctl.signal.aborted ? 'Angehalten. Ihr könnt später fortsetzen.' : res.failed ? `${num(res.failed)} Kacheln fehlen noch. Bitte «Fortsetzen» tippen.` : 'Karte ist auf dem Handy. Testet sie im Flugmodus.');
  } catch (e) { toast(e.message); }
  dl = null; lock?.release();
  tiles = await store.tileKeys().catch(() => null);
  if (page === 'offline') render(true);
}

/* ---------- Im Duo teilen ---------- */
const IDS = CPS.map(c => c.id);
function shareLink() {
  const url = location.origin + location.pathname + '#t=';
  const full = url + encodePlan(state, IDS, true, EV.id), short = full.length > 1500;
  return { full, qr: short ? url + encodePlan(state, IDS, false, EV.id) : full, short };
}
const libs = {};
const lib = (name, global) => libs[name] ??= new Promise((ok, no) => {
  const el = Object.assign(document.createElement('script'), { src: `vendor/${name}.js`, onload: () => ok(window[global]) });
  el.onerror = () => { delete libs[name]; no(new Error('Der QR-Teil lädt nicht.')); };
  document.head.append(el);
});
async function drawQr() {
  try {
    const q = (await lib('qrcode', 'qrcode'))(0, 'L');
    q.addData(shareLink().qr); q.make();
    if ($('#qr')) $('#qr').innerHTML = q.createSvgTag({ scalable: true, margin: 3, title: 'QR-Code mit Plan und Stand' });
  } catch { if ($('#qr')) $('#qr').textContent = 'QR-Code nicht möglich. Bitte den Link senden.'; }
}
let scanner = null;
function stopScan() { scanner?.getTracks().forEach(t => t.stop()); scanner = null; }
async function scan() {
  sheet('<h2>QR-Code scannen</h2><video id="cam" playsinline muted></video>');
  try {
    const [read, stream] = await Promise.all([lib('jsQR', 'jsQR'), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })]);
    if (!$('#cam') || !$('#sheet').open) { stream.getTracks().forEach(t => t.stop()); return; }
    scanner = stream;
    const v = $('#cam'), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    v.srcObject = stream; await v.play();
    while (scanner === stream) {
      if (v.videoWidth) {
        const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
        c.width = v.videoWidth * k; c.height = v.videoHeight * k;
        g.drawImage(v, 0, 0, c.width, c.height);
        const hit = read(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (hit && decodePlan(hit.data, IDS)) { stopScan(); return offerPlan(hit.data); }
      }
      await new Promise(ok => setTimeout(ok, 200));
    }
  } catch (e) { stopScan(); $('#sheet').close(); toast(e.name === 'NotAllowedError' ? 'Die Kamera ist nicht erlaubt. Bitte in den Einstellungen freigeben oder den Link benutzen.' : 'Die Kamera startet nicht. Bitte den Link benutzen.'); }
}
let incoming = null;
function readPlan(text) {
  const raw = decodePlan(text, IDS);
  if (!raw) return null;
  try { const p = cleanBackup({ app: 'obt', event: EV.id, state: raw }); return p; } catch { return null; }
}
function offerPlan(text) {
  const weeks = decodeTraining(text), event = weeks ? 'obt' : eventOf(text);
  if (event !== EV.id && EVENTS[event]) { // gehört zur anderen Strecke: dorthin wechseln und dort nochmals fragen
    history.replaceState(null, '', location.pathname + (/#[tw]=/.test(text) ? text.slice(text.search(/#[tw]=/)) : '#t=' + text.trim()));
    return ACT.event(event);
  }
  if (weeks) {
    incoming = weeks;
    return sheet(`<h2>Trainingsplan laden?</h2>${facts([['Von', dayText(weeks[0][0])], ['Bis', dayText(weeks.at(-1)[0], 6)], ['Wochen', weeks.length]])}<button class="btn wide" data-act="takeTraining">Übernehmen</button>`);
  }
  incoming = readPlan(text);
  if (!incoming) return toast('Darin ist kein Plan dieser App.');
  const last = IDS.filter(id => incoming.log[id]).at(-1), name = last && (incoming.cp[last]?.name || CPS.find(c => c.id === last).name);
  sheet(`<h2>Plan ${incoming.team ? `von ${esc(incoming.team)} ` : ''}übernehmen?</h2>${facts([['Zielzeit', goalShort(incoming.goal)], ['Start', dateClock(fromLocal(incoming.start))], last && ['Zuletzt', `${incoming.log[last].dep ? 'weiter ab' : 'eingecheckt in'} ${esc(name)}`]])}
    <p>Ersetzt den Plan auf diesem Handy. Eingecheckte Zeiten und Packliste bleiben.</p><button class="btn wide" data-act="takePlan">Übernehmen</button>`);
}
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Links öffnen auf dem iPhone immer in Safari. Dort hat die installierte App keinen Zugriff. */
function openLink() {
  const text = location.hash;
  if (!/^#[tw]=/.test(text)) return false;
  history.replaceState(null, '', location.pathname);
  const weeks = decodeTraining(text);
  if (!weeks && !readPlan(text)) { toast('Der Link ist unvollständig. Bitte nochmals senden lassen.'); return false; }
  if (!isIos || installed) { offerPlan(text); return true; }
  incoming = text;
  sheet(`<h2>Plan in die App holen</h2><ol><li>Code kopieren.</li><li>App über das Symbol öffnen.</li><li>Mehr > ${weeks ? 'Training' : 'Teilen > Link einfügen'}.</li></ol>
    <button class="btn wide" data-act="copyCode">Code kopieren</button><button class="btn alt" data-act="useHere">Hier in Safari öffnen</button>${installHint}`);
  return true;
}
const installHint = '<details class="more"><summary>App noch nicht auf dem Handy?</summary><p>In Safari unten auf Teilen tippen, dann «Zum Home-Bildschirm» und «Hinzufügen». Danach die App über das neue Symbol öffnen.</p></details>';

/* ---------- Dateien ---------- */
async function share(name, type, text) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function cleanBackup(j) {
  if (!j || j.app !== 'obt' || (j.event ?? 'obt') !== EV.id || typeof j.state !== 'object' || !j.state) throw new Error();
  const s = j.state, out = structuredClone(EMPTY), obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, ids = CPS.map(c => c.id);
  if (typeof s.start === 'string' && fromLocal(s.start) != null) out.start = s.start.slice(0, 16);
  for (const id of ids) {
    for (const k of ['arr', 'dep']) if (Number.isFinite(obj(s.log)[id]?.[k])) (out.log[id] ??= {})[k] = s.log[id][k];
    const c = obj(obj(s.cp)[id]);
    for (const k of ['lat', 'lon', 'legH', 'stopH', 'sleepH']) if (Number.isFinite(c[k])) (out.cp[id] ??= {})[k] = c[k];
    if (typeof c.name === 'string') (out.cp[id] ??= {}).name = c.name;
  }
  if (typeof s.team === 'string') out.team = s.team;
  if (s.goal >= EV.goal[0] && s.goal <= EV.goal[1] + 8) out.goal = s.goal;
  for (const [k, v] of Object.entries(obj(s.checks))) if (v === true) out.checks[k] = true;
  for (const [k, v] of Object.entries(obj(s.notes))) if (typeof v === 'string') out.notes[k] = v;
  out.training = cleanTraining(s.training);
  if (Array.isArray(s.extra)) out.extra = s.extra.filter(x => typeof x === 'string');
  if (Number.isFinite(s.fix?.km) && Number.isFinite(s.fix?.t)) out.fix = { km: s.fix.km, t: s.fix.t, manual: true };
  return out;
}
function routeChanged() { placed.clear(); ranges.clear(); for (const k in planCache) delete planCache[k]; rebuild(); win = [0, route.total]; cursorKm = null; map.setData(route, cps, [...shops, ...huts.filter(h => !shops.some(s => s.hut === h.name))]); map.setDone(current()?.km ?? 0); map.fit(0, route.total); }
function cpsChanged() { rebuild(); map.setData(route, cps, map.pois); }

/* ---------- Aktionen ---------- */
const ACT = {
  tab(a) { tab = a; page = null; $('#sheet').close(); render(); },
  page(a) { page = a; if (tab === 'map') tab = 'more'; $('#sheet').close(); render(); if (a === 'weather') loadWeather(); },
  back() { page = null; render(); },
  event(id) { prefs.event = id; savePrefs(); location.reload(); },
  close() { $('#sheet').close(); },
  layers() { sheet(layersHtml()); },
  token() { sheet(tokenHtml()); },
  async base(a) { $('#sheet').close(); await showBase(a); },
  terrain() { map.terrain = !map.terrain; map.applyTerrain(); $('#sheet').close(); },
  async saveToken() {
    const t = $('#token').value.trim();
    if (t.startsWith('sk.')) return toast('Das ist ein geheimer Token (sk.). Bitte den öffentlichen nehmen, er beginnt mit pk.');
    if (!/^pk\.[\w-]+\.[\w-]+$/.test(t)) return toast('Der Token muss mit pk. beginnen. Bitte ganz kopieren.');
    prefs.token = t; savePrefs(); ACT.tab('map');
    await showBase('outdoors');
  },
  async dropToken() { prefs.token = ''; prefs.base = 'topo'; savePrefs(); $('#sheet').close(); if (map.base !== 'topo') await map.show('topo'); render(true); },
  fit() { ACT.leg(0); },
  follow,
  leg(a) { a = +a; win = a ? [cps[a - 1].km, cps[a].km] : [0, route.total]; following = false; followState(); setCursor(null); legChips(); map.fit(...win); document.querySelector('#legs [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); },
  legMap(a) { ACT.tab('map'); ACT.leg(a); },
  openCp(id) { ACT.tab('plan'); const d = document.getElementById('cp-' + id); d.open = true; d.scrollIntoView(); },
  poi(id) { const s = shops.find(x => x.id === id) || huts.find(x => x.id === id); sheet(poiHtml(s) + `<button class="btn" data-act="showPoi" data-arg="${esc(id)}">Auf der Karte zeigen</button>`); },
  showPoi(id) { const s = shops.find(x => x.id === id) || huts.find(x => x.id === id); ACT.tab('map'); map.fly(s.lat, s.lon, 14); },
  async gps() { prefs.gps = true; savePrefs(); toast('Suche GPS …'); try { const p = await locateOnce(); if (p.off <= 5000) toast(`Position gefunden, km ${num(p.km, 1)}.`); } catch { /* Meldung kommt aus locateOnce */ } render(true); },
  manual() { sheet(`<h2>Wo seid ihr?</h2><label>Kilometer auf der Route<input id="km" type="number" inputmode="decimal" min="0" max="${Math.floor(route.total)}" step="0.1" value="${where().km.toFixed(1)}"></label><button class="btn" data-act="saveKm">Übernehmen</button>`); },
  scan,
  paste() { offerPlan($('#code').value); },
  sendLink() { const url = shareLink().full; if (navigator.share) navigator.share({ title: `${EV.name}: unser Plan`, url }).catch(() => {}); else navigator.clipboard.writeText(url).then(() => toast('Link kopiert.'), () => toast('Kopieren geht hier nicht.')); },
  async copyCode() { try { await navigator.clipboard.writeText(incoming.replace(/^#t=/, '')); toast('Kopiert. Jetzt die App öffnen und dort einfügen.'); } catch { toast('Kopieren geht nicht. Bitte den Link in der Nachricht gedrückt halten und kopieren.'); } },
  useHere() { offerPlan(incoming); },
  takePlan() {
    const before = structuredClone(state);
    state = mergePlan(state, incoming); incoming = null; undoStack = before;
    prefs.welcome = true; savePrefs(); save(); cpsChanged(); map.setDone(current()?.km ?? 0);
    $('#sheet').close(); tab = 'now'; page = null; render(); toast('Plan übernommen.');
  },
  takeTraining() {
    state.training = incoming; incoming = null; prefs.welcome = true; savePrefs(); save();
    $('#sheet').close(); tab = racing() ? 'more' : 'now'; page = racing() ? 'training' : null; render(); toast('Trainingsplan geladen.');
  },
  dropTraining() { state.training = null; for (const k in state.checks) if (k.startsWith('tr:')) delete state.checks[k]; save(); render(); },
  webWelcome() { welcome(true); },
  welcomeDone() { state.team = $('#wteam').value.trim(); prefs.welcome = true; savePrefs(); save(); $('#sheet').close(); render(true); },
  trial() { state.trial = { start: state.start, log: state.log, fix: state.fix }; Object.assign(state, { start: toLocal(Date.now()), log: {}, fix: null }); undoStack = null; save(); map.setDone(0); render(); },
  endTrial() { Object.assign(state, state.trial, { trial: null }); undoStack = null; save(); refresh(); map.setDone(current()?.km ?? 0); $('#toast').hidden = true; render(); },
  saveKm() {
    const km = parseFloat($('#km').value);
    if (!(km >= 0 && km <= route.total)) return toast(`Bitte eine Zahl zwischen 0 und ${num(route.total)} eingeben.`);
    undoStack = structuredClone(state); state.fix = { km, t: Date.now(), manual: true }; save(); map.setDone(km); $('#sheet').close(); render(true);
  },
  log(a) { const [id, k] = a.split(':'); undoStack = structuredClone(state); (state.log[id] ??= {})[k] = id === 'start' ? startMs() : Date.now(); if (id === 'start') state.fix = null; save(); refresh(); map.setDone(current().km); $('#sheet').close(); tab = 'now'; page = null; render(); toast(`${id === 'start' ? 'Gestartet' : k === 'arr' ? 'Eingecheckt' : 'Ausgecheckt'} um ${clock(state.log[id][k])}.`); },
  undo() { if (!undoStack) return; $('#toast').hidden = true; state = undoStack; undoStack = null; save(); cpsChanged(); map.setDone(current()?.km ?? 0); render(true); },
  editCp(id) { const c = cps.find(x => x.id === id); sheet(`<h2>Posten ändern</h2><label>Name<input id="cpname" value="${esc(c.name)}"></label><label>Koordinaten (Breite, Länge)<input id="cppos" inputmode="text" value="${c.lat}, ${c.lon}"></label><button class="btn" data-act="saveCp" data-arg="${id}">Speichern</button><button class="btn alt" data-act="resetCp" data-arg="${id}">Zurücksetzen</button>`); },
  saveCp(id) {
    const name = $('#cpname').value.trim(), [lat, lon] = $('#cppos').value.split(/[,;\s]+/).map(Number), l = locate(route, lat, lon);
    if (!name || !Number.isFinite(l.km)) return toast('Bitte Name und Koordinaten wie 60.4513, 7.7133 eingeben.');
    if (l.off > 10000) return toast('Der Punkt ist mehr als 10 km von der Route entfernt.');
    const i = cps.findIndex(c => c.id === id);
    if (l.km <= cps[i - 1].km || l.km >= cps[i + 1].km) return toast(`Der Punkt muss zwischen ${cps[i - 1].name} und ${cps[i + 1].name} liegen.`);
    const old = CPS.find(c => c.id === id), o = state.cp[id] ??= {};
    o.name = name;
    if (lat !== old.lat || lon !== old.lon) Object.assign(o, { lat, lon });
    save(); cpsChanged(); $('#sheet').close(); render(true);
  },
  resetCp(id) { delete state.cp[id]; save(); cpsChanged(); $('#sheet').close(); render(true); },
  addExtra() { const v = $('#extra').value.trim(); if (v && !state.extra.includes(v)) { state.extra.push(v); save(); render(true); } },
  dropExtra(n) { state.extra = state.extra.filter(x => x !== n); delete state.checks['x:' + n]; save(); render(true); },
  download(z) { startDownload(+z); },
  stopDownload() { dl?.ctl.abort(); },
  clearTiles() { sheet('<h2>Gespeicherte Karte löschen?</h2><button class="btn danger" data-act="clearTilesYes">Löschen</button>'); },
  async clearTilesYes() { await store.clearTiles(); tiles = new Set(); $('#sheet').close(); render(true); },
  gpx() {
    const i = +$('#gpxleg').value, from = i ? cps[i - 1] : cps[0], to = i ? cps[i] : cps.at(-1), name = i ? `${OBT ? 'OBT' : 'Probe'} ${i} ${from.name}-${to.name}` : OBT ? 'Oslo-Bergen-Trail' : 'Hauptprobe';
    const wp = [...cps, ...shops.filter(s => s.plan)].filter(c => c.km >= from.km - 0.01 && c.km <= to.km + 0.01).map(c => ({ name: c.name, lat: c.lat, lon: c.lon }));
    share(name.replace(/[^\w-]+/g, '-') + '.gpx', 'application/gpx+xml', toGpx(route, from.km, to.km, name, wp));
  },
  backup() { share(`${EV.id === 'obt' ? 'oslo-bergen' : 'hauptprobe'}-sicherung.json`, 'application/json', JSON.stringify({ app: 'obt', event: EV.id, state })); },
  async resetRoute() { await store.kvDel(EV.routeKey); route = await builtin(); customRoute = false; routeChanged(); render(true); },
  resetLog() { sheet('<h2>Zeiten und Position löschen?</h2><button class="btn danger" data-act="resetLogYes">Löschen</button>'); },
  resetLogYes() { state.log = {}; state.fix = null; undoStack = null; save(); map.setDone(0); $('#sheet').close(); render(true); toast('Gelöscht.'); },
  update() { navigator.serviceWorker.getRegistration().then(r => r?.waiting?.postMessage('skip')); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { if (b.closest('label')) e.preventDefault(); ACT[b.dataset.act](b.dataset.arg); }
});

document.addEventListener('input', e => {
  if (e.target.dataset?.input !== 'goal') return;
  state.goal = +e.target.value; save(); rebuild(); $('#goaltext').innerHTML = goalText();
});
// Erst nach dem Verlassen des Felds neu zeichnen: sonst schliesst iOS die Zeitauswahl, und ein Tipp ins Leere geht verloren.
let stale = false;
const later = () => { stale = true; if (!document.activeElement?.matches('#view-page input, #view-page textarea')) flush(); };
const flush = () => setTimeout(() => { if (stale && !document.activeElement?.matches('#view-page input[type=datetime-local]')) { stale = false; render(true); } }, 250);
document.addEventListener('focusout', () => stale && flush());
/** Zeiten müssen der Reihe nach steigen, sonst stimmt keine Prognose. */
function checkOrder() {
  let last = 0;
  for (const c of cps) for (const t of [state.log[c.id]?.arr, state.log[c.id]?.dep]) {
    if (t == null) continue;
    if (t < last) return toast(`Die Zeiten bei ${c.name} liegen vor einer früheren. Bitte prüfen.`);
    if (t > Date.now() + 6e4) return toast(`Die Zeit bei ${c.name} liegt in der Zukunft. Bitte prüfen.`);
    last = t;
  }
}
const CHANGE = {
  sleep(v, a) { (state.cp[a] ??= {}).sleepH = +v; delete state.cp[a].stopH; save(); rebuild(); $('#goaltext').innerHTML = goalText(); },
  team(v) { state.team = v.trim(); save(); },
  start(v) { if (fromLocal(v) != null && v) { state.start = v; save(); if ($('#goaltext')) { refresh(); $('#goaltext').innerHTML = goalText(); } later(); } },
  log(v, a) { const [id, k] = a.split(':'); const l = state.log[id] ??= {}; if (v) l[k] = fromLocal(v); else delete l[k]; if (l.arr == null && l.dep == null) delete state.log[id]; save(); refresh(); map.setDone(current()?.km ?? 0); checkOrder(); later(); },
  cp(v, a, el) { const [id, k] = a.split(':'), n = parseFloat(v); if (!(n >= +el.min && n <= +el.max)) { toast(`Bitte eine Zahl zwischen ${el.min} und ${el.max}.`); return render(true); } (state.cp[id] ??= {})[k] = n; save(); rebuild(); later(); },
  note(v, a) { if (v) state.notes[a] = v; else delete state.notes[a]; save(); },
  check(v, a, el) { if (el.checked) state.checks[a] = true; else delete state.checks[a]; save(); render(true); },
  async route(v, a, el) {
    const f = el.files[0]; if (!f) return;
    try {
      const r = parseGpx(await f.text(), f.name.replace(/\.gpx$/i, ''));
      if (r.total < 50) throw new Error('Diese Route ist kürzer als 50 km.');
      await store.kvSet(EV.routeKey, encodeRoute(r));
      route = r; customRoute = true; routeChanged(); render(true); toast(`Route geladen: ${num(r.total)} km. Prüft die Posten im Plan und ladet die Offline-Karte neu.`);
    } catch (e) { toast(e.message || 'Die Datei lässt sich nicht lesen.'); }
  },
  async restore(v, a, el) {
    try { const s = cleanBackup(JSON.parse(await el.files[0].text())); state = s; undoStack = null; save(); cpsChanged(); map.setDone(current()?.km ?? 0); render(true); toast('Sicherung geladen.'); }
    catch { toast('Das ist keine Sicherung dieser App.'); }
  },
};
document.addEventListener('change', e => { const c = e.target.dataset?.change; if (c) CHANGE[c](e.target.value, e.target.dataset.arg, e.target); });

/* ---------- Start ---------- */
const builtin = async () => decodeRoute(await (await fetch(EV.file)).json());
async function boot() {
  const own = await store.kvGet(EV.routeKey).catch(() => null);
  if (own) { route = decodeRoute(own); customRoute = true; } else route = await builtin();
  rebuild();
  win = [0, route.total];
  if (racing() || !OBT) tab = 'now';
  map.setData(route, cps, [...shops, ...huts.filter(h => !shops.some(s => s.hut === h.name))]);
  render();
  store.tileKeys().then(k => { tiles = k; refresh(); if (tab !== 'map') render(true); }).catch(() => {});
  if (!openLink() && !prefs.welcome) welcome();
  autoGps();
}
addEventListener('hashchange', () => route && openLink());
addEventListener('resize', () => tab === 'map' && !page && route && draw());
addEventListener('offline', () => { if (tab === 'map' && map.base && map.base !== 'topo') { toast('Kein Internet. Ich wechsle auf die Topokarte.'); map.show('topo'); } });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && route && !page && ['now', 'food'].includes(tab)) render(true);
  if (document.hidden) stopGps(); else if (route) { autoGps(); if (following && watch == null) startGps(true); }
});
setInterval(() => { if (!document.hidden && route && !page && tab === 'now' && !$('#sheet').open) render(true); }, 60000);

if ('serviceWorker' in navigator) {
  const had = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => had && location.reload());
  navigator.serviceWorker.register('sw.js').then(r => {
    const ask = () => r.waiting && navigator.serviceWorker.controller && toast('Eine neue Version ist da.', ['update', 'Neu laden']);
    ask();
    r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', ask));
  }).catch(() => {});
}
document.fonts?.ready.then(() => tab === 'map' && !page && route && draw());
boot().catch(e => toast(`Start fehlgeschlagen: ${e.message}`));
