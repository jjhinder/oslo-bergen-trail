// Zeitplan, Prognose und Öffnungszeiten. Keine Browser-Abhängigkeiten.
import { pointAt } from './route.js';

export const HOUR = 3600e3;
const TZ = 'Europe/Oslo';
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function oslo(ms) {
  const p = Object.fromEntries(fmt.formatToParts(ms).map(x => [x.type, x.value]));
  const [y, mo, d, h, mi] = [+p.year, +p.month, +p.day, +p.hour, +p.minute];
  return { y, mo, d, h, mi, dow: new Date(Date.UTC(y, mo - 1, d)).getUTCDay() };
}
const z = n => String(n).padStart(2, '0');
/** Wert für <input type="datetime-local">, immer in norwegischer Zeit. */
export const toLocal = ms => { const o = oslo(ms); return `${o.y}-${z(o.mo)}-${z(o.d)}T${z(o.h)}:${z(o.mi)}`; };
export function fromLocal(s) {
  const guess = Date.parse(s + ':00Z');
  if (Number.isNaN(guess)) return null;
  let ms = guess;
  for (let i = 0; i < 2; i++) { ms += guess - Date.parse(toLocal(ms) + ':00Z'); }
  return ms;
}
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const near = ms => Math.round(ms / 60e3) * 60e3;
export const clock = ms => { const o = oslo(near(ms)); return `${z(o.h)}:${z(o.mi)}`; };
export const dayClock = ms => `${DAYS[oslo(near(ms)).dow]} ${clock(ms)}`;
export const dateClock = ms => { const o = oslo(near(ms)); return `${DAYS[o.dow]} ${o.d}.${o.mo}. ${clock(ms)}`; };
export function duration(ms) {
  const m = Math.round(Math.abs(ms) / 60e3);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + z(m % 60) : ''}`;
}

/** Aufwand in Leistungskilometern: 100 Hm Aufstieg zählen wie 1 km. */
const effort = (route, km) => { const p = pointAt(route, km); return p.km + p.up / 100; };
function share(route, from, to, km) {
  const a = effort(route, from), b = effort(route, to);
  return b > a ? Math.max(0, Math.min(1, (effort(route, km) - a) / (b - a))) : 0;
}

/**
 * Rechnet den Standardplan auf die Zielzeit um. own: {id: {legH, stopH, sleepH}} eigene Werte.
 * Schlaf plus die übrige Zeit am Posten ergibt den Stopp, der Rest der Zielzeit ist Gehzeit.
 */
export function planTimes(base, own, goal) {
  const out = base.map(c => {
    const o = own[c.id] || {}, sleepH = o.sleepH ?? c.sleepH;
    return { ...c, sleepH, stopH: o.stopH ?? c.stopH - c.sleepH + sleepH, fixed: o.legH };
  });
  const sum = f => out.reduce((n, c) => n + f(c), 0);
  const left = goal - sum(c => c.stopH) - sum(c => c.fixed ?? 0), free = sum(c => c.fixed == null ? c.legH : 0);
  const f = Math.max(0.3, free ? left / free : 1);
  return out.map(({ fixed, ...c }) => ({ ...c, legH: fixed ?? c.legH * f }));
}

/**
 * cps: [{id, km, legH, stopH, cutH}], Start zuerst, Ziel zuletzt.
 * log: {id: {arr, dep}} echte Zeiten; fix: {km, t} letzte Position.
 * Liefert pro Posten Plan (pArr, pDep) und Prognose (arr, dep).
 */
export function schedule(route, cps, start, log = {}, fix = null, now = null) {
  const rows = [];
  // Erster Posten, der noch vor euch liegt. Seine Ankunft kann nicht in der Vergangenheit sein.
  const lastLog = cps.reduce((n, c, i) => log[c.id]?.arr != null || log[c.id]?.dep != null ? i : n, 0);
  let ahead = lastLog + 1;
  while (fix && ahead < cps.length - 1 && fix.km > cps[ahead].km + 0.3) ahead++;
  let pDep = start, dep = start;
  cps.forEach((cp, i) => {
    const last = i === cps.length - 1, l = log[cp.id] || {};
    const row = { ...cp, logged: l };
    if (i === 0) {
      row.pArr = row.pDep = start;
      row.arr = row.dep = l.dep ?? start;
    } else {
      const prev = cps[i - 1];
      row.pArr = pDep + cp.legH * HOUR;
      row.pDep = row.pArr + (last ? 0 : cp.stopH * HOUR);
      row.arr = l.arr ?? dep + cp.legH * HOUR;
      if (l.arr == null && l.dep != null) row.arr = Math.min(row.arr, l.dep);
      const live = l.arr == null && l.dep == null && fix && fix.t > dep - 6 * HOUR &&
        fix.km > prev.km + 0.3 && fix.km <= cp.km + 0.3 && !cps.slice(i).some(c => log[c.id]?.arr ?? log[c.id]?.dep);
      if (live) row.arr = fix.t + (1 - share(route, prev.km, cp.km, fix.km)) * cp.legH * HOUR;
      if (i === ahead && now != null && now > start && l.arr == null && l.dep == null) row.arr = Math.max(row.arr, now);
      row.dep = l.dep ?? row.arr + (last ? 0 : cp.stopH * HOUR);
      if (l.arr != null && l.dep == null && !last && now != null && !fixBeyond(fix, cp, l.arr)) row.dep = Math.max(row.dep, now);
    }
    pDep = row.pDep; dep = row.dep;
    rows.push(row);
  });
  return rows;
}
const fixBeyond = (fix, cp, after) => fix && fix.t > after && fix.km > cp.km + 0.3;

/** Voraussichtliche Zeit an einem beliebigen Kilometer. */
export function etaAt(route, rows, km, plan = false) {
  let i = rows.findIndex(r => r.km >= km);
  if (i < 0) i = rows.length - 1;
  if (i === 0) return rows[0][plan ? 'pDep' : 'dep'];
  const a = rows[i - 1], b = rows[i];
  const from = plan ? a.pDep : a.dep, to = plan ? b.pArr : b.arr;
  return from + share(route, a.km, b.km, km) * (to - from);
}

/** hours: '24' | null (unbekannt) | 7 Einträge ab Sonntag, je [von, bis] in Stunden oder null (zu). */
export function openAt(hours, ms) {
  if (hours === '24') return { state: 'open', text: 'immer offen' };
  if (!hours) return { state: 'unknown', text: 'Zeiten unbekannt' };
  const o = oslo(ms), h = o.h + o.mi / 60, today = hours[o.dow];
  const t = x => `${z(Math.floor(x))}:${z(Math.round(x % 1 * 60))}`;
  if (today && h >= today[0] && h < today[1])
    return today[1] - h < 1 ? { state: 'soon', text: `offen, schliesst ${t(today[1])}` } : { state: 'open', text: `offen bis ${t(today[1])}` };
  if (today && h < today[0]) return { state: 'closed', text: `zu, öffnet ${t(today[0])}` };
  for (let k = 1; k <= 7; k++) {
    const n = hours[(o.dow + k) % 7];
    if (n) return { state: 'closed', text: `zu, öffnet ${DAYS[(o.dow + k) % 7]} ${t(n[0])}` };
  }
  return { state: 'closed', text: 'zu' };
}
