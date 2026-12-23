import { decodeRoute, encodeRoute, parseGpx, locate, pointAt, indexAt, toGpx, utm, distM } from './route.js';
import { planTimes, schedule, etaAt, openAt, oslo, toLocal, fromLocal, clock, dayClock, dateClock, duration, HOUR } from './plan.js';
import { CPS, SHOPS, HUTS, GEAR, BAGS, TIPS, TODO, DEFAULT_START, STAND } from '../data/race.js';
import { MapView, BASES } from './map.js';
import * as store from './offline.js';
import { encodePlan, decodePlan, mergePlan } from './share.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ---------- Zustand ---------- */
const BASE_H = CPS.reduce((n, c) => n + c.legH + c.stopH, 0); // Dauer des Standardplans
const EMPTY = { team: '', goal: BASE_H, trial: null, start: DEFAULT_START, log: {}, cp: {}, fix: null, checks: {}, extra: [], notes: {}, done: {} };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let state = { ...structuredClone(EMPTY), ...read('obt-state', {}) };
let prefs = { token: '', base: 'topo', eco: false, gps: false, welcome: false, ...read('obt-prefs', {}) }; // bleibt nur auf diesem Handy
let weather = read('obt-weather', {});
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Speichern hat nicht geklappt, der Speicher ist voll.'); } };
const save = () => write('obt-state', state);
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
  showBase(prefs.token && navigator.onLine && !prefs.eco ? prefs.base : 'topo', true).then(() => map.setDone(current()?.km ?? 0));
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
function poiHtml(p) {
  if (p.kind === 'cp') {
    const i = cps.findIndex(c => c.id === p.id), c = cps[i], r = rows[i];
    return `<h2>${esc(c.name)}</h2><p class="mut">km ${num(c.km)} · ${i ? `Ankunft ${dayClock(r.arr)}` : `Start ${dateClock(r.dep)}`}${c.sleepH ? ` · ${num(c.sleepH, 1)} h Schlaf` : ''}${c.bag ? ' · Dropbag' : ''}</p>
      ${c.stop ? `<p>${esc(c.stop)}</p>` : ''}${racing() && i && where().at == null && i >= where().next ? `<button class="btn" data-act="log" data-arg="${c.id}:arr">Einchecken</button>` : ''}<button class="btn alt" data-act="openCp" data-arg="${c.id}">Im Plan öffnen</button>`;
  }
  const t = eta(p.km);
  if (p.kind === 'hut') return `<h2>${esc(p.name)}</h2><p class="mut">Hütte · km ${num(p.km)} · ${offText(p.off)}</p><p>${esc(p.note)}</p><p class="mut">Ob offen ist, bitte vorher prüfen. Pausen nur in öffentlich zugänglichen Hütten.</p>`;
  return `<h2>${esc(p.name)}</h2><p class="mut">km ${num(p.km)} · ${offText(p.off)}</p><p>Ihr seid dort ca. <strong>${dayClock(t)}</strong> ${badge(openAt(p.hours, t))}</p><p>${esc(p.do)}</p>${hoursHtml(p.hours)}`;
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
  return `<h2>Karte wählen</h2><div class="list">${Object.entries(BASES).map(([k, b]) =>
    `<button class="row" data-act="base" data-arg="${k}" aria-pressed="${map.base === k}"><span><strong>${b.name}</strong><small>${b.info}</small></span>${map.base === k ? '<i>✓</i>' : ''}</button>`).join('')}</div>
    ${map.base !== 'topo' ? `<button class="btn alt" data-act="terrain">${map.terrain ? '3D-Gelände ausschalten' : '3D-Gelände einschalten'}</button>` : ''}
    <button class="btn alt" data-act="page" data-arg="offline">Karte fürs Rennen herunterladen</button>`;
}
const tokenHtml = () => `<h2>Mapbox verbinden</h2><p>Mapbox braucht einen persönlichen Schlüssel (Token). Er ist gratis und bleibt nur auf diesem Handy.</p>
  <ol><li>Auf <a href="https://account.mapbox.com/access-tokens/" target="_blank" rel="noopener">account.mapbox.com</a> anmelden oder registrieren.</li><li>Den «Default public token» kopieren. Er beginnt mit <code>pk.</code></li><li>Hier einfügen.</li></ol>
  <label>Token<input id="token" value="${esc(prefs.token)}" placeholder="pk.…" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
  <button class="btn" data-act="saveToken">Speichern und Mapbox zeigen</button>${prefs.token ? '<button class="btn alt" data-act="dropToken">Token entfernen</button>' : ''}`;

/* ---------- Höhenprofil ---------- */
function legChips() {
  const all = win[0] === 0 && win[1] === route.total;
  $('#legs').innerHTML = `<button data-act="leg" data-arg="0" aria-pressed="${all}">Alles</button>` + cps.slice(1).map((c, i) =>
    `<button data-act="leg" data-arg="${i + 1}" aria-pressed="${!all && win[0] === cps[i].km && win[1] === c.km}">${esc(cps[i].short)}–${esc(c.short)}</button>`).join('');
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
  g.beginPath(); g.moveTo(0, H);
  for (let px = 0; px <= W; px++) g.lineTo(px, y(pointAt(route, a + px / W * (b - a)).ele));
  g.lineTo(W, H); g.closePath(); g.fillStyle = col('--hill'); g.fill();
  const cur = current();
  if (cur && cur.km > a) { g.save(); g.clip(); g.fillStyle = col('--hill-done'); g.fillRect(0, 0, x(cur.km), H); g.restore(); }
  g.font = '600 11px system-ui'; g.fillStyle = col('--mut'); g.strokeStyle = col('--rule'); g.lineWidth = 1;
  let lastLabel = -99;
  for (const c of cps) if (c.km >= a - 0.01 && c.km <= b + 0.01) {
    const px = Math.max(0.5, Math.min(W - 0.5, x(c.km)));
    g.beginPath(); g.moveTo(px, top); g.lineTo(px, H); g.stroke();
    const w = g.measureText(c.short).width, tx = Math.max(0, Math.min(W - w, px - w / 2));
    if (tx > lastLabel + 4) { g.fillText(c.short, tx, 11); lastLabel = tx + w; }
  }
  g.fillStyle = col('--water');
  for (const s of shops) if (s.plan && s.km > a && s.km < b) { g.beginPath(); g.arc(x(s.km), y(pointAt(route, s.km).ele) - 5, 3, 0, 7); g.fill(); }
  const mark = (km, c) => { const p = pointAt(route, km); g.strokeStyle = g.fillStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(x(km), top); g.lineTo(x(km), H); g.stroke(); g.beginPath(); g.arc(x(km), y(p.ele), 4, 0, 7); g.fill(); };
  if (cursorKm != null && cursorKm >= a && cursorKm <= b) mark(cursorKm, col('--red'));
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
const card = (title, body, cls = '') => `<div class="card ${cls}">${title ? `<h2>${title}</h2>` : ''}${body}</div>`;
const facts = list => `<dl class="facts">${list.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
function deltaText(ms) {
  if (Math.abs(ms) < 5 * 60e3) return '<b class="tag open">nach Plan</b>';
  return ms > 0 ? `<b class="tag soon">${duration(ms)} später</b>` : `<b class="tag open">${duration(ms)} früher</b>`;
}
const cutoff = r => r.cutH == null ? null : startMs() + r.cutH * HOUR;

function strip(km) {
  return `<div class="strip" aria-hidden="true"><i style="width:${km / route.total * 100}%"></i>${cps.map(c => `<u style="left:${c.km / route.total * 100}%"></u>`).join('')}</div>`;
}
const PAGES = {
  now() {
    const w = where(), now = Date.now(), start = startMs(), cur = w.cur, next = rows[w.next];
    const trial = state.trial ? card('', '<p><strong>Testlauf.</strong> Probiert alles aus, eure echten Zeiten bleiben unberührt.</p><button class="btn alt" data-act="endTrial">Testlauf beenden</button>', 'trial') : '';
    if (w.finished) return trial + card('Im Ziel', `<p class="big">${duration(state.log.bergen.arr - (state.log.start?.dep ?? start))}</p><p>Oslo–Bergen, ${num(route.total)} km. Gratulation${state.team ? `, ${esc(state.team)}` : ' euch beiden'}!</p>${undo()}`);
    if (!racing()) {
      const gear = GEAR.flatMap(([, l]) => l).filter(g => g[1]), ready = gear.filter(g => state.checks[gearKey(g)]).length;
      return card(state.team ? esc(state.team) : 'Bis zum Start', `<p class="big">${Math.ceil((start - now) / 864e5)} Tage</p><p class="mut">Start ${dateClock(start)}, Ziel ${dateClock(rows.at(-1).pArr)}. Norwegische Zeit.</p><div class="btns"><button class="btn alt" data-act="page" data-arg="team">Duo und Zielzeit</button><button class="btn alt" data-act="page" data-arg="share">Im Duo teilen</button></div>`) +
        card('Vor dem Rennen', TODO.map(([k, t, d]) => `<label class="check"><input type="checkbox" data-change="check" data-arg="todo:${k}" ${state.checks['todo:' + k] ? 'checked' : ''}><span>${t}<small>${d}</small></span></label>`).join('')) +
        card('Vorbereiten', `<div class="list"><button class="row" data-act="page" data-arg="gear"><span><strong>Packliste</strong><small>${ready} von ${gear.length} Pflichtteilen gepackt</small></span><i>›</i></button>
          <button class="row" data-act="page" data-arg="offline"><span><strong>Offline-Karte</strong><small>${tiles?.size ? `${num(tiles.size)} Kacheln gespeichert` : 'noch nicht geladen'}</small></span><i>›</i></button></div>`) +
        card('Schon mal ausprobieren', '<p>Im Testlauf startet das Rennen jetzt. So seht ihr, wie Ein- und Auschecken funktioniert.</p><button class="btn" data-act="trial">Testlauf starten</button>');
    }
    const p = pointAt(route, w.km), q = pointAt(route, next.km), cut = cutoff(next), at = w.at != null ? rows[w.at] : null;
    let html = trial;
    if (at && w.at > 0) html += card(`Am Posten ${esc(at.name)}`,
      facts([['Eingecheckt', dayClock(at.arr)], ['Weiter nach Plan', dayClock(Math.max(at.arr + at.stopH * HOUR, at.arr))], ['Geplanter Schlaf', at.sleepH ? duration(at.sleepH * HOUR) : 'keiner'], at.cutH && ['Cut-off 2023/25', dayClock(cutoff(at))]]) +
      `<button class="btn wide" data-act="log" data-arg="${at.id}:dep">Auschecken und weiter</button>${undo()}
      <details class="more"><summary>Ablauf und Essen</summary><ol>${TIPS.station.map(t => `<li>${t}</li>`).join('')}</ol><p><strong>Mitnehmen pro Person:</strong> ${esc(at.carry)}</p></details>`, 'main');
    else if (at) html += card('Bereit', `<p>Tippt, sobald ihr unterwegs seid. Gezählt wird ab ${clock(start)}, der offiziellen Startzeit.</p><button class="btn wide" data-act="log" data-arg="start:dep">Start!</button>`, 'main');
    html += card(`${at ? 'Danach' : 'Nächster Posten'}: ${esc(next.name)}`,
      `<p class="big">${num(Math.max(0, next.km - w.km), 1)} km</p>` + facts([['Ankunft', dayClock(next.arr)], ['Gegenüber Plan', deltaText(next.arr - next.pArr)], ['Aufstieg', `${num(q.up - p.up)} m`], ['Abstieg', `${num(q.down - p.down)} m`],
        cut && ['Puffer zum Cut-off 2023/25', cut - next.arr > 0 ? duration(cut - next.arr) : `<b class="tag closed">${duration(cut - next.arr)} zu spät</b>`]]) +
      (at ? '' : `<button class="btn wide" data-act="log" data-arg="${next.id}:arr">${next.id === 'bergen' ? 'Im Ziel!' : `Einchecken in ${esc(next.name)}`}</button>${undo()}`) +
      (next.leg ? `<details class="more"><summary>So ist der Abschnitt</summary><p>${esc(next.leg)}</p></details>` : ''), at ? '' : 'main');
    const shop = shops.find(s => s.plan && s.km > w.km + 0.2), hut = huts.find(h => h.km > w.km + 0.1), back = huts.filter(h => h.km <= w.km + 0.1).at(-1);
    const near = (label, s, extra = '') => s ? `<button class="row" data-act="poi" data-arg="${esc(s.id)}"><span><strong>${label}: ${esc(s.name)}</strong><small>${s.km >= w.km ? `in ${num(s.km - w.km, 1)} km, ca. ${dayClock(eta(s.km))}` : `${num(w.km - s.km, 1)} km zurück`}</small></span>${extra}</button>` : '';
    html += card('Wo ihr seid', `<p><strong>km ${num(w.km, 1)}</strong> von ${num(route.total)}</p>${strip(w.km)}<p class="mut">${cur ? `${cur.src}, ${dayClock(cur.t)}` : 'Noch keine Position'}</p>
      <div class="btns"><button class="btn alt" data-act="gps">Position bestimmen</button><button class="btn alt" data-act="manual">km eingeben</button><button class="btn alt" data-act="page" data-arg="share">Im Duo teilen</button></div>`);
    return html + card('In der Nähe', `<div class="list">${near('Essen', shop, shop && badge(openAt(shop.hours, eta(shop.km))))}${near('Hütte voraus', hut)}${near('Hütte zurück', back)}</div>`);
  },

  plan() {
    return card('', `<p>Ziel in Bergen: <strong>${dateClock(rows.at(-1).arr)}</strong>, nach ${duration(rows.at(-1).arr - rows[0].dep)}</p>${lateHtml()}<button class="btn alt" data-act="page" data-arg="team">Zielzeit und Start ändern</button>`) +
      rows.map((r, i) => {
        const l = state.log[r.id] || {}, prev = rows[i - 1], last = i === rows.length - 1;
        const up = i ? pointAt(route, r.km).up - pointAt(route, prev.km).up : 0, stay = r.dep - r.arr;
        return `<details class="card cprow ${l.arr || l.dep ? 'past' : ''}" id="cp-${r.id}"><summary><span class="sign">${esc(r.short)}</span>
          <span class="grow"><strong>${esc(r.name)}</strong><small>km ${num(r.km)}${i ? `<br>+${num(r.km - prev.km)} km, ↑ ${num(up)} m` : ''}</small></span>
          <span class="times"><strong>${dayClock(i ? r.arr : r.dep)}</strong><small>${i && !last ? `weiter ${dayClock(r.dep)}` : i ? 'Ziel' : 'Start'}</small></span></summary>
          ${i ? `<p>${esc(r.leg)}</p>` : ''}${r.stop && !last ? `<p><strong>Am Posten:</strong> ${esc(r.stop)}</p>` : ''}
          ${facts([i && ['Nach Plan', dayClock(r.pArr)], i && ['Unterwegs', duration(r.legH * HOUR)], i && !last && ['Stopp', duration(stay)], r.sleepH && ['Schlaf', `${num(r.sleepH, 1)} h`],
            r.cutH && ['Cut-off 2023/25', dayClock(cutoff(r))], !last && ['Dropbag 2025', r.bag ? 'ja' : 'nein']])}
          ${r.carry ? `<p><strong>Mitnehmen pro Person:</strong> ${esc(r.carry)}</p>` : ''}
          ${customRoute && r.off > 1000 && i && !last ? `<p class="warn">Der Posten liegt ${offText(r.off)}. Koordinaten anpassen.</p>` : ''}
          <details class="more"><summary>Zeiten und Notizen ändern</summary><div class="grid">${i ? `<label>Eingecheckt<input type="datetime-local" data-change="log" data-arg="${r.id}:arr" value="${l.arr ? toLocal(l.arr) : ''}"></label>` : ''}
          ${last ? '' : `<label>Ausgecheckt<input type="datetime-local" data-change="log" data-arg="${r.id}:dep" value="${l.dep ? toLocal(l.dep) : ''}"></label>`}
          ${i ? `<label>Stunden unterwegs<input type="number" inputmode="decimal" min="0.5" max="60" step="any" data-change="cp" data-arg="${r.id}:legH" value="${+r.legH.toFixed(2)}"></label>` : ''}
          ${i && !last ? `<label>Stunden Stopp<input type="number" inputmode="decimal" min="0" max="24" step="any" data-change="cp" data-arg="${r.id}:stopH" value="${+r.stopH.toFixed(2)}"></label>
` : ''}</div>
          <label>Notizen<textarea rows="2" data-change="note" data-arg="${r.id}">${esc(state.notes[r.id])}</textarea></label></details>
          <div class="btns">${i ? `<button class="btn alt" data-act="legMap" data-arg="${i}">Abschnitt auf der Karte</button>` : ''}${i && !last ? `<button class="btn alt" data-act="editCp" data-arg="${r.id}">Posten ändern</button>` : ''}</div></details>`;
      }).join('') + card('Wenn etwas schiefläuft', `<ul>${TIPS.planB.map(t => `<li>${t}</li>`).join('')}</ul>`);
  },

  food() {
    const w = where(), item = s => { const t = eta(s.km), gone = s.km < w.km - 0.5; return `<button class="row ${gone ? 'gone' : ''}" data-act="poi" data-arg="${s.id}"><span><strong>${esc(s.name)}</strong><small>km ${num(s.km)} · ${gone ? 'vorbei' : `ca. ${dayClock(t)}`} · ${offText(s.off).replace(' neben der Route', '')}</small></span>${gone ? '' : badge(openAt(s.hours, t))}</button>`; };
    return card('Geplante Stopps', `<p class="mut">Offen oder zu gilt für eure voraussichtliche Ankunft.</p><div class="list">${shops.filter(s => s.plan).map(item).join('')}</div>`) +
      card('Mitnehmen pro Person', `<p class="mut">Gerechnet mit 250–300 kcal pro Stunde.</p><div class="list">${cps.filter(c => c.carry).map(c => `<div class="row"><span><strong>Ab ${esc(c.name)}${c.bag ? '' : ' (kein Dropbag)'}</strong><small>${esc(c.carry)}</small></span></div>`).join('')}</div>`) +
      card('Weitere Läden', `<div class="list">${shops.filter(s => !s.plan).map(item).join('')}</div>`) +
      card('Regeln', `<ul class="rules">${TIPS.rules.map(([k, t]) => `<li class="${k}"><b>${{ ok: 'Ja', nein: 'Nein', frage: 'Offen' }[k]}</b>${t}</li>`).join('')}</ul><ul>${TIPS.must.map(t => `<li>${t}</li>`).join('')}</ul><p class="mut">Reglement Stand 31. März 2026. <a href="https://oslobergentrail.com/en/event_en/terms_en" target="_blank" rel="noopener">Original lesen</a></p>`) +
      card('', `<p class="mut">Öffnungszeiten: Stand Dezember 2026. Bitte im Juni 2027 nochmals prüfen.</p>`);
  },

  more() {
    const go = (k, t, s) => `<button class="row" data-act="page" data-arg="${k}"><span><strong>${t}</strong><small>${s}</small></span><i>›</i></button>`;
    return card('', `<div class="list">${go('sos', 'Notfall', 'Nummern, Koordinaten, nächste Hütte')}${go('gear', 'Packliste', 'Ausrüstung und Dropbags zum Abhaken')}${go('weather', 'Wetter', 'Vorhersage pro Posten zur Ankunftszeit')}${go('offline', 'Offline-Karte', tiles?.size ? `${num(tiles.size)} Kacheln gespeichert` : 'Vor dem Rennen im WLAN laden')}${go('team', 'Duo und Zielzeit', state.team ? esc(state.team) : 'Namen, Zielzeit, Start')}${go('share', 'Im Duo teilen', 'Plan per QR-Code oder Link übernehmen')}${go('power', 'Akku sparen', prefs.eco ? 'Stromsparmodus ist an' : 'Stromsparmodus und Tipps')}${go('files', 'Route und Daten', 'GPX für die Garmin, neue Route, Sicherung')}
      <button class="row" data-act="token"><span><strong>Mapbox</strong><small>${prefs.token ? 'verbunden' : 'Token eintragen'}</small></span><i>›</i></button></div>`) +
      card('Links', `<div class="list"><a class="row" href="https://langtoglengelive.com/" target="_blank" rel="noopener"><span><strong>Live-Seite des Veranstalters</strong><small>Tracking, Neuigkeiten, Resultate</small></span><i>›</i></a>
      <a class="row" href="https://oslobergentrail.com/en/event_en/" target="_blank" rel="noopener"><span><strong>Oslo Bergen Trail</strong><small>Ausschreibung und Reglement</small></span><i>›</i></a></div>`) +
      card('', `<p class="mut">Route: ${esc(route.name)}, ${num(route.total)} km, ${num(route.up.at(-1))} Hm. Renndaten Stand ${STAND}. Die Route 2027 ist noch nicht veröffentlicht. Diese App ersetzt weder Papierkarte noch Kompass.</p>
      <p class="mut">Karten © Kartverket (CC BY 4.0) und Mapbox. Läden und Hütten © OpenStreetMap-Mitwirkende (ODbL). Wetter: MET Norway (CC BY 4.0).</p>`);
  },

  team() {
    return card('Euer Duo', `<label>Namen<input data-change="team" value="${esc(state.team)}" placeholder="z. B. Kari & Ola" autocomplete="off"></label><p class="mut">Bleibt auf diesem Handy, ausser ihr teilt den Plan.</p>`) +
      card('Zielzeit', goalHtml()) +
      card('Schlaf pro Posten', `<p class="mut">Höchstens 4 h Bett pro Posten sind erlaubt.</p>${cps.slice(1, -1).map(c => `<label class="pick"><span>${esc(c.name)}</span><select data-change="sleep" data-arg="${c.id}">${Array.from({ length: 9 }, (_, k) => k / 2).map(h => `<option value="${h}" ${h === Math.round(c.sleepH * 2) / 2 ? 'selected' : ''}>${h ? `${num(h, h % 1 ? 1 : 0)} h` : 'kein'}</option>`).join('')}</select></label>`).join('')}`) +
      card('Start', `<label>Norwegische Zeit<input type="datetime-local" data-change="start" value="${esc(state.start)}"></label><p class="mut">2023 und 2025 war der Start am Donnerstag um 08:00. Für 2027 ist er noch nicht bestätigt.</p>`);
  },

  share() {
    const link = shareLink();
    return card('Vom anderen Handy übernehmen', `<p>Übernimmt Zielzeit, Start, eigene Zeiten und Notizen. Danach arbeitet jedes Handy für sich.</p><button class="btn wide" data-act="scan">QR-Code scannen</button>
        <details class="more"><summary>Link oder Code einfügen</summary><label>Aus der Nachricht kopieren<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://… oder Code"></label><button class="btn" data-act="paste">Übernehmen</button></details>`) +
      card('Dieses Handy zeigen', `<p>In der App des anderen Handys <strong>QR-Code scannen</strong> antippen. Das geht ohne Empfang.</p><div id="qr"></div>
        <button class="btn alt" data-act="sendLink">Link senden</button><p class="mut">Einchecken tut jeder auf dem eigenen Handy. Wollt ihr den Stand abgleichen, scannt einfach nochmals. Wer den Link hat, sieht Plan, Stand und Notizen.</p>`) +
      (link.short ? '<p class="mut">Die Notizen sind zu lang für den QR-Code, sie gehen nur über den Link mit.</p>' : '');
  },

  power() {
    return card('Stromsparmodus', `<label class="check plain"><input type="checkbox" data-change="eco" ${prefs.eco ? 'checked' : ''}><span>Einschalten<small>Schwarzer Hintergrund, nur Topokarte, einfachere Darstellung. Ist die Offline-Karte geladen, holt die App keine Kartendaten mehr aus dem Netz.</small></span></label>
      <p>GPS läuft nur, solange die App offen ist. Im Hintergrund braucht die App keinen Strom.</p>`) +
      card('Akku im Rennen', `<ul>${TIPS.power.map(t => `<li>${t}</li>`).join('')}</ul>`);
  },

  sos() {
    const p = lastPos || (state.fix && { ...pointAt(route, state.fix.km), t: state.fix.t, onRoute: true });
    const km = lastPos?.off < 5000 ? lastPos.km : where().km;
    let pos = '<p>Noch keine Position. Tippt auf «Position bestimmen», am besten draussen.</p>';
    if (p) {
      const u = utm(p.lat, p.lon);
      pos = `<p class="coord">${p.lat.toFixed(5)}° N<br>${p.lon.toFixed(5)}° E</p><p>UTM ${u.zone} ${u.e} ${u.n}</p><p class="mut">${p.onRoute ? 'Aus dem letzten Kilometerstand' : `Genauigkeit ${Math.round(p.accuracy)} m`}, ${dateClock(p.t)}</p>
        <div class="btns"><button class="btn alt" data-act="copyPos">Kopieren</button><button class="btn alt" data-act="sharePos">Senden</button></div>`;
    }
    const spots = [...huts.map(h => ({ ...h, what: 'Hütte' })), ...cps.map(c => ({ ...c, what: 'Posten' })), ...shops.filter(s => s.km && !s.hut).map(s => ({ ...s, what: 'Laden' }))]
      .map(s => ({ ...s, d: Math.abs(s.km - km) })).sort((a, b) => a.d - b.d).filter((s, i, l) => l.findIndex(o => o.name === s.name) === i).slice(0, 5);
    return card('Anrufen', `<div class="calls"><a href="tel:113"><b>113</b>Sanität</a><a href="tel:112"><b>112</b>Polizei, Bergrettung</a><a href="tel:116117"><b>116 117</b>Arzt, nicht dringend</a></div>
      <p>Ohne Netz des eigenen Anbieters geht 112 über jedes erreichbare Netz. Ganz ohne Empfang: <strong>inReach-SOS</strong> oder Notruf SOS über Satellit auf dem iPhone (in Norwegen ab iOS 26.4). Dafür 112 wählen und den Anweisungen folgen.</p>
      <p>Danach den Veranstalter informieren. Die Nummer steht in den Rennunterlagen:</p><label>Notfallnummer Veranstalter<input type="tel" data-change="note" data-arg="org" value="${esc(state.notes.org)}"></label>
      ${state.notes.org ? `<a class="btn" href="tel:${esc(state.notes.org.replace(/[^+\d]/g, ''))}">Veranstalter anrufen</a>` : ''}`, 'alarm') +
      card('Eure Position', pos + '<button class="btn" data-act="gps">Position bestimmen</button>') +
      card('Am nächsten entlang der Route', `<div class="list">${spots.map(s => `<div class="row"><span><strong>${esc(s.name)}</strong><small>${s.what} · ${num(s.d, 1)} km ${s.km >= km ? 'voraus' : 'zurück'}</small></span></div>`).join('')}</div>`) +
      card('Bis Hilfe kommt', '<ol><li>Aus dem Wind, Zelt oder Windsack aufstellen.</li><li>Alles Warme anziehen, in den Schlafsack, Rettungsdecke darum.</li><li>Zusammenbleiben, etwas essen und trinken.</li><li>Handy warm halten, Akku sparen, Lampe bereit.</li></ol>');
  },

  gear() {
    const box = (key, text, extra = '') => `<label class="check"><input type="checkbox" data-change="check" data-arg="${esc(key)}" ${state.checks[key] ? 'checked' : ''}><span>${esc(text)}</span>${extra}</label>`;
    const all = GEAR.flatMap(([, l]) => l), must = all.filter(g => g[1]), done = must.filter(g => state.checks[gearKey(g)]).length;
    return card('', `<p class="big">${done} / ${must.length}</p><p class="mut">Pflichtteile gepackt. Der Veranstalter überarbeitet die Liste für 2027 noch.</p>`) +
      GEAR.map(([t, l]) => card(t, l.map(g => box(gearKey(g), g[0], g[1] ? '<b class="tag must">Pflicht</b>' : '')).join(''))).join('') +
      card('Eigene Dinge', state.extra.map(n => box('x:' + n, n, `<button class="x" data-act="dropExtra" data-arg="${esc(n)}" aria-label="${esc(n)} löschen">×</button>`)).join('') + '<div class="add"><input id="extra" placeholder="Etwas hinzufügen" aria-label="Etwas hinzufügen"><button class="btn" data-act="addExtra">Hinzufügen</button></div>') +
      BAGS.map(([t, l]) => card(`Dropbag ${t}`, l.map(n => box(`${t}:${n}`, n)).join(''))).join('');
  },

  weather() {
    const now = Date.now();
    return card('', `<p>Vorhersage für die Zeit, zu der ihr am Posten ankommt. MET Norway rechnet etwa 9 Tage voraus.</p><p class="mut">${weather.t ? `Geladen ${dateClock(weather.t)}` : 'Noch nicht geladen'}</p><button class="btn" data-act="loadWeather">Wetter laden</button>`) +
      card('', `<div class="list">${rows.map(r => {
        const past = r.arr < now - 3 * HOUR, f = forecast(r.id, past ? now : r.arr);
        return `<div class="row"><span><strong>${esc(r.name)}</strong><small>${past ? 'jetzt' : dateClock(r.arr)}</small></span>${f ? `<span class="wx"><strong>${num(f[1])} °C</strong><small>${esc(f[4])}, ${num(f[3], 1)} mm</small><small>Wind ${num(f[2] * 3.6)} km/h</small></span>` : `<small>${weather.t ? 'zu weit voraus' : '–'}</small>`}</div>`;
      }).join('')}</div><p class="mut">Daten: MET Norway, CC BY 4.0</p>`);
  },

  offline() {
    const std = plan(14), det = plan(15), have = k => tiles ? k.reduce((n, x) => n + tiles.has(x), 0) : 0;
    const opt = (z, t, s, k) => { const h = have(k); return `<div class="opt"><strong>${t}</strong><p class="mut">${s} ${num(k.length)} Kacheln (ca. ${num(Math.round(k.length * 0.0075) * 10)} MB), davon ${num(h)} gespeichert.</p>${h === k.length ? '<b class="tag open">vollständig auf dem Handy</b>' : `<button class="btn" data-act="download" data-arg="${z}" ${dl ? 'disabled' : ''}>${h > k.length * 0.05 ? 'Fortsetzen' : 'Herunterladen'}</button>`}</div>`; };
    return card('Karte ohne Empfang', `<p>Lädt die norwegische Topokarte entlang der ganzen Route. Macht das zu Hause im WLAN und lasst die App dabei offen. Route, Plan und Listen sind ohnehin immer offline da.</p>
      <div id="dl">${dl ? progress() : ''}</div>${opt(14, 'Standard', 'Reicht zum Wandern.', std)}${opt(15, 'Detail', 'Mehr Wege, Bäche und Höhenlinien. Empfohlen fürs Rennen.', det)}`) +
      card('', `<p class="mut">Mapbox-Karten lassen sich hier nicht herunterladen, sie brauchen Internet. Testet vor der Abreise im Flugmodus, ob alles da ist.</p>${tiles?.size ? '<button class="btn alt" data-act="clearTiles">Gespeicherte Karte löschen</button>' : ''}`);
  },

  files() {
    return card('GPX für die Garmin', `<p>Datei teilen und in Garmin Connect öffnen, dann die Strecke an die Forerunner senden. Einzelne Abschnitte laden auf der Uhr schneller.</p>
      <label>Abschnitt<select id="gpxleg"><option value="0">Ganze Route</option>${cps.slice(1).map((c, i) => `<option value="${i + 1}">${esc(cps[i].name)} – ${esc(c.name)}</option>`).join('')}</select></label><button class="btn" data-act="gpx">GPX teilen</button>`) +
      card('Neue Route laden', `<p>Aktuell: <strong>${esc(route.name)}</strong>. Sobald die Route 2027 da ist, hier die GPX-Datei wählen. Kilometer, Profil und Zeiten rechnet die App neu.</p>
      <label class="btn alt file">GPX-Datei wählen<input type="file" data-change="route" accept=".gpx,application/gpx+xml,text/xml,application/xml"></label>${customRoute ? '<button class="btn alt" data-act="resetRoute">Zurück zur Route 2025</button>' : ''}`) +
      card('Sicherung', `<p>Die Datei enthält Zeiten, Häkchen und Notizen, aber nicht den Mapbox-Token. Für dasselbe auf beiden Handys nehmt besser «Im Duo teilen».</p>
      <div class="btns"><button class="btn" data-act="backup">Sicherung teilen</button><label class="btn alt file">Sicherung laden<input type="file" data-change="restore" accept=".json,application/json"></label></div>`) +
      card('Zurücksetzen', '<p>Löscht eingeloggte Zeiten und Position, zum Beispiel nach einem Test. Plan, Packliste und Notizen bleiben.</p><button class="btn alt" data-act="resetLog">Zeiten und Position löschen</button>');
  },
};
const gearKey = g => g[2] || g[0];
const goalText = () => `<p class="big">${num(state.goal / 24, 1)} Tage</p><p class="mut">${duration(Math.round(state.goal * 2) / 2 * HOUR)}, also ${dateClock(rows.at(-1).pArr)} in Bergen. Im Schnitt ${num(route.total / (state.goal / 24))} km pro Tag und ${num(route.total / cps.reduce((n, c) => n + c.legH, 0), 1)} km/h unterwegs, Schlaf insgesamt ca. ${num(cps.reduce((n, c) => n + c.sleepH, 0))} h.</p>${lateHtml(true)}`;
const goalHtml = () => `<div id="goaltext">${goalText()}</div><input type="range" data-input="goal" min="120" max="216" step="0.5" value="${state.goal}" aria-label="Zielzeit in Stunden"><p class="mut">Die App verteilt die Gehzeit nach Distanz und Aufstieg auf die Abschnitte.</p>`;
/** Warnt, wenn ein Posten nach Plan oder Prognose zu spät verlassen wird. */
function lateHtml(plan) {
  const late = rows.filter(r => r.cutH && (plan ? r.pDep : r.dep) > cutoff(r));
  return late.length ? `<p class="warn">Zu spät für den Cut-off von 2023/25: ${late.map(r => esc(r.name)).join(', ')}.</p>` : '';
}
function welcome(inBrowser) {
  if (isIos && !installed && !inBrowser) return sheet(`<h2>Zuerst auf den Home-Bildschirm</h2><p>So läuft die App ohne Empfang und behält eure Daten:</p><ol><li>In Safari unten auf <strong>Teilen</strong> tippen.</li><li><strong>Zum Home-Bildschirm</strong> und <strong>Hinzufügen</strong> wählen.</li><li>Die App über das neue Symbol öffnen und dort einrichten.</li></ol><button class="btn alt" data-act="webWelcome">Nur kurz im Browser ansehen</button>`);
  sheet(`<h2>Willkommen auf dem Weg nach Bergen</h2><label>Wer läuft?<input id="wteam" value="${esc(state.team)}" placeholder="z. B. Kari & Ola" autocomplete="off"></label>
    <h3>Eure Zielzeit</h3>${goalHtml()}<button class="btn wide" data-act="welcomeDone">Los geht’s</button><button class="btn alt" data-act="page" data-arg="share">Plan vom anderen Handy übernehmen</button><p class="mut">Alles lässt sich später unter Mehr ändern.</p>`);
}
const TITLES = { map: 'Oslo-Bergen', now: 'Jetzt', plan: 'Race-Plan', food: 'Essen', more: 'Mehr', sos: 'Notfall', share: 'Im Duo teilen', gear: 'Packliste', team: 'Duo und Zielzeit', power: 'Akku sparen', weather: 'Wetter', offline: 'Offline-Karte', files: 'Route und Daten' };
const undo = () => undoStack ? '<button class="link" data-act="undo">Letzten Eintrag rückgängig machen</button>' : '';
let undoStack = null;
const planCache = {};
const plan = z => planCache[z] ??= store.corridor(route, z);

function render(keep = false) {
  refresh();
  const key = page || tab, isMap = key === 'map', v = $('#view-page');
  $('#title').textContent = TITLES[key];
  const w = where();
  $('#subtitle').textContent = w.cur ? `km ${num(w.km)} von ${num(route.total)} · Ziel ${dayClock(rows.at(-1).arr)}` : `${num(route.total)} km · ${num(Math.round(route.up.at(-1) / 100) * 100)} Hm`;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', String(b.dataset.arg === tab)));
  $('#view-map').hidden = !isMap; v.hidden = isMap;
  if (isMap) { startMap(); legChips(); map.map?.resize(); draw(); return; }
  const open = [...v.querySelectorAll('details')].map(d => d.open), y = v.scrollTop;
  v.innerHTML = (page ? `<button class="back" data-act="back">‹ ${TITLES[tab]}</button>` : '') + PAGES[key]();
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
  if (weather.t && Date.now() - weather.t < 30 * 60e3) return toast('Das Wetter ist weniger als 30 Minuten alt.');
  toast('Wetter wird geladen …');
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
    write('obt-weather', weather);
    $('#toast').hidden = true;
  } catch { toast('Wetter nicht erreichbar. Die letzte Vorhersage bleibt gespeichert.'); }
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
  setEco();
  if (page === 'offline') render(true);
}

/* ---------- Im Duo teilen ---------- */
const IDS = CPS.map(c => c.id);
function shareLink() {
  const url = location.origin + location.pathname + '#t=';
  const full = url + encodePlan(state, IDS), short = full.length > 1500;
  return { full, qr: short ? url + encodePlan(state, IDS, false) : full, short };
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
  sheet('<h2>QR-Code scannen</h2><video id="cam" playsinline muted></video><p class="mut">Haltet die Kamera auf den Code unter «Im Duo teilen» des anderen Handys.</p>');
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
  try { const p = cleanBackup({ app: 'obt', state: raw }); return p; } catch { return null; }
}
function offerPlan(text) {
  incoming = readPlan(text);
  if (!incoming) return toast('Darin ist kein Plan dieser App.');
  const last = IDS.filter(id => incoming.log[id]).at(-1), name = last && (incoming.cp[last]?.name || CPS.find(c => c.id === last).name);
  sheet(`<h2>Plan ${incoming.team ? `von ${esc(incoming.team)} ` : ''}übernehmen?</h2>${facts([['Zielzeit', `${num(incoming.goal / 24, 1)} Tage`], ['Start', dateClock(fromLocal(incoming.start))], last && ['Zuletzt', `${incoming.log[last].dep ? 'weiter ab' : 'eingecheckt in'} ${esc(name)}`]])}
    <p>Ersetzt euren Plan auf diesem Handy. Eingecheckte Zeiten beider Handys werden zusammengeführt, die Packliste bleibt.</p><button class="btn wide" data-act="takePlan">Übernehmen</button>`);
}
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Links öffnen auf dem iPhone immer in Safari. Dort hat die installierte App keinen Zugriff. */
function openLink() {
  const text = location.hash;
  if (!text.startsWith('#t=')) return false;
  history.replaceState(null, '', location.pathname);
  if (!readPlan(text)) { toast('Der Link ist unvollständig. Bitte nochmals senden lassen.'); return false; }
  if (!isIos || installed) { offerPlan(text); return true; }
  incoming = text;
  sheet(`<h2>Plan für die App</h2><p>Safari und die App auf dem Home-Bildschirm speichern getrennt. So kommt der Plan in die App:</p><ol><li>Code kopieren.</li><li>App über das Symbol öffnen.</li><li>Mehr > Im Duo teilen > Link oder Code einfügen.</li></ol>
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
  if (!j || j.app !== 'obt' || typeof j.state !== 'object' || !j.state) throw new Error();
  const s = j.state, out = structuredClone(EMPTY), obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, ids = CPS.map(c => c.id);
  if (typeof s.start === 'string' && fromLocal(s.start) != null) out.start = s.start.slice(0, 16);
  for (const id of ids) {
    for (const k of ['arr', 'dep']) if (Number.isFinite(obj(s.log)[id]?.[k])) (out.log[id] ??= {})[k] = s.log[id][k];
    const c = obj(obj(s.cp)[id]);
    for (const k of ['lat', 'lon', 'legH', 'stopH', 'sleepH']) if (Number.isFinite(c[k])) (out.cp[id] ??= {})[k] = c[k];
    if (typeof c.name === 'string') (out.cp[id] ??= {}).name = c.name;
  }
  if (typeof s.team === 'string') out.team = s.team;
  if (s.goal >= 120 && s.goal <= 224) out.goal = s.goal;
  for (const [k, v] of Object.entries(obj(s.checks))) if (v === true) out.checks[k] = true;
  for (const [k, v] of Object.entries(obj(s.notes))) if (typeof v === 'string') out.notes[k] = v;
  if (Array.isArray(s.extra)) out.extra = s.extra.filter(x => typeof x === 'string');
  if (Number.isFinite(s.fix?.km) && Number.isFinite(s.fix?.t)) out.fix = { km: s.fix.km, t: s.fix.t, manual: true };
  return out;
}
const posText = () => { const p = lastPos || pointAt(route, state.fix.km), u = utm(p.lat, p.lon); return `Position: ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} (UTM ${u.zone} ${u.e} ${u.n}), ${dateClock(p.t || state.fix.t)} norwegische Zeit`; };
function routeChanged() { placed.clear(); for (const k in planCache) delete planCache[k]; rebuild(); win = [0, route.total]; cursorKm = null; map.setData(route, cps, [...shops, ...huts.filter(h => !shops.some(s => s.hut === h.name))]); map.setDone(current()?.km ?? 0); map.fit(0, route.total); }
function cpsChanged() { rebuild(); map.setData(route, cps, map.pois); }

/* ---------- Aktionen ---------- */
const ACT = {
  tab(a) { tab = a; page = null; $('#sheet').close(); render(); },
  page(a) { page = a; if (tab === 'map') tab = a === 'sos' ? 'map' : 'more'; $('#sheet').close(); render(); },
  back() { page = null; render(); },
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
  sendLink() { const url = shareLink().full; if (navigator.share) navigator.share({ title: 'Oslo-Bergen-Trail: unser Plan', url }).catch(() => {}); else navigator.clipboard.writeText(url).then(() => toast('Link kopiert.'), () => toast('Kopieren geht hier nicht.')); },
  async copyCode() { try { await navigator.clipboard.writeText(incoming.slice(3)); toast('Kopiert. Jetzt die App öffnen und dort einfügen.'); } catch { toast('Kopieren geht nicht. Bitte den Link in der Nachricht gedrückt halten und kopieren.'); } },
  useHere() { offerPlan(incoming); },
  takePlan() {
    const before = structuredClone(state);
    state = mergePlan(state, incoming); incoming = null; undoStack = before;
    prefs.welcome = true; savePrefs(); save(); cpsChanged(); map.setDone(current()?.km ?? 0);
    $('#sheet').close(); tab = 'now'; page = null; render(); toast('Plan übernommen.');
  },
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
  editCp(id) { const c = cps.find(x => x.id === id); sheet(`<h2>Posten ändern</h2><label>Name<input id="cpname" value="${esc(c.name)}"></label><label>Koordinaten (Breite, Länge)<input id="cppos" inputmode="text" value="${c.lat}, ${c.lon}"></label><p class="mut">Zum Beispiel, wenn 2027 Fagerheim statt Krækkja dran ist.</p><button class="btn" data-act="saveCp" data-arg="${id}">Speichern</button><button class="btn alt" data-act="resetCp" data-arg="${id}">Zurück auf 2025</button>`); },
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
  loadWeather,
  download(z) { startDownload(+z); },
  stopDownload() { dl?.ctl.abort(); },
  clearTiles() { sheet('<h2>Gespeicherte Karte löschen?</h2><p>Ihr müsst sie vor dem Rennen neu laden.</p><button class="btn danger" data-act="clearTilesYes">Löschen</button>'); },
  async clearTilesYes() { await store.clearTiles(); tiles = new Set(); $('#sheet').close(); render(true); },
  gpx() {
    const i = +$('#gpxleg').value, from = i ? cps[i - 1] : cps[0], to = i ? cps[i] : cps.at(-1), name = i ? `OBT ${i} ${from.name}-${to.name}` : 'Oslo-Bergen-Trail';
    const wp = [...cps, ...shops.filter(s => s.plan)].filter(c => c.km >= from.km - 0.01 && c.km <= to.km + 0.01).map(c => ({ name: c.name, lat: c.lat, lon: c.lon }));
    share(name.replace(/[^\w-]+/g, '-') + '.gpx', 'application/gpx+xml', toGpx(route, from.km, to.km, name, wp));
  },
  backup() { share('oslo-bergen-sicherung.json', 'application/json', JSON.stringify({ app: 'obt', state })); },
  async resetRoute() { await store.kvDel('route'); route = await builtin(); customRoute = false; routeChanged(); render(true); },
  resetLog() { sheet('<h2>Zeiten und Position löschen?</h2><p>Danach rechnet die App wieder ganz nach Plan.</p><button class="btn danger" data-act="resetLogYes">Löschen</button>'); },
  resetLogYes() { state.log = {}; state.fix = null; undoStack = null; save(); map.setDone(0); $('#sheet').close(); render(true); toast('Gelöscht.'); },
  async copyPos() { try { await navigator.clipboard.writeText(posText()); toast('Kopiert.'); } catch { toast(posText()); } },
  async sharePos() { if (navigator.share) navigator.share({ text: posText() }).catch(() => {}); else ACT.copyPos(); },
  update() { navigator.serviceWorker.getRegistration().then(r => r?.waiting?.postMessage('skip')); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { if (b.closest('label')) e.preventDefault(); ACT[b.dataset.act](b.dataset.arg); }
});

function setEco() { document.documentElement.classList.toggle('eco', prefs.eco); map.eco = prefs.eco; store.setSaving(prefs.eco && tiles?.size > 2000); theme(); }
const dark = matchMedia('(prefers-color-scheme: dark)');
function theme() { document.documentElement.classList.toggle('dark', prefs.eco || dark.matches); if (route && tab === 'map' && !page) draw(); }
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
  async eco(v, a, el) { prefs.eco = el.checked; savePrefs(); setEco(); if (mapStarted) { map.terrain = false; await map.show('topo'); } render(true); },
  start(v) { if (fromLocal(v) != null && v) { state.start = v; save(); if ($('#goaltext')) { refresh(); $('#goaltext').innerHTML = goalText(); } later(); } },
  log(v, a) { const [id, k] = a.split(':'); const l = state.log[id] ??= {}; if (v) l[k] = fromLocal(v); else delete l[k]; if (l.arr == null && l.dep == null) delete state.log[id]; save(); refresh(); map.setDone(current()?.km ?? 0); checkOrder(); later(); },
  cp(v, a, el) { const [id, k] = a.split(':'), n = parseFloat(v); if (!(n >= +el.min && n <= +el.max)) { toast(`Bitte eine Zahl zwischen ${el.min} und ${el.max}.`); return render(true); } (state.cp[id] ??= {})[k] = n; save(); rebuild(); later(); },
  note(v, a) { if (v) state.notes[a] = v; else delete state.notes[a]; save(); if (a === 'org') later(); },
  check(v, a, el) { if (el.checked) state.checks[a] = true; else delete state.checks[a]; save(); render(true); },
  async route(v, a, el) {
    const f = el.files[0]; if (!f) return;
    try {
      const r = parseGpx(await f.text(), f.name.replace(/\.gpx$/i, ''));
      if (r.total < 50) throw new Error('Diese Route ist kürzer als 50 km.');
      await store.kvSet('route', encodeRoute(r));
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
const builtin = async () => decodeRoute(await (await fetch('data/route.json')).json());
async function boot() {
  const own = await store.kvGet('route').catch(() => null);
  if (own) { route = decodeRoute(own); customRoute = true; } else route = await builtin();
  rebuild();
  win = [0, route.total];
  if (racing()) tab = 'now';
  map.setData(route, cps, [...shops, ...huts.filter(h => !shops.some(s => s.hut === h.name))]);
  render();
  store.tileKeys().then(k => { tiles = k; setEco(); if (tab !== 'map') render(true); }).catch(() => {});
  if (!openLink() && !prefs.welcome) welcome();
  autoGps();
}
addEventListener('hashchange', () => route && openLink());
addEventListener('resize', () => tab === 'map' && !page && route && draw());
dark.addEventListener('change', theme);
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
setEco();
boot().catch(e => toast(`Start fehlgeschlagen: ${e.message}`));
