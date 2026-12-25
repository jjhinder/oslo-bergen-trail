import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeRoute, encodeRoute, locate, pointAt, toGpx, parseGpx, segment } from '../js/route.js';
import { planTimes, schedule, etaAt, openAt, fromLocal, toLocal, dayClock, HOUR } from '../js/plan.js';
import { encodePlan, decodePlan, mergePlan, encodeTraining, decodeTraining, weekAt, eventOf } from '../js/share.js';
import * as PROBE from '../data/probe.js';
import { CPS, SHOPS, HUTS, DEFAULT_START } from '../data/race.js';

const route = decodeRoute(JSON.parse(readFileSync(new URL('../data/route.json', import.meta.url))));
const cps = CPS.map((c, i) => ({ ...c, km: i === 0 ? 0 : i === CPS.length - 1 ? route.total : locate(route, c.lat, c.lon, c.km).km }));
const start = fromLocal(DEFAULT_START);
const shop = id => SHOPS.find(s => s.id === id);
const eta = id => { const s = shop(id); return etaAt(route, schedule(route, cps, start), locate(route, s.lat, s.lon, s.km).km); };

test('Route ist 500 km lang mit gut 15000 Hm', () => {
  assert.ok(Math.abs(route.total - 500) < 1);
  assert.ok(route.up.at(-1) > 15000 && route.up.at(-1) < 15600, route.up.at(-1));
});
test('Posten, Läden und Hütten liegen an der erwarteten Stelle', () => {
  for (const p of [...CPS.slice(1, -1), ...SHOPS.filter(s => s.lat), ...HUTS]) {
    const l = locate(route, p.lat, p.lon, p.km);
    assert.ok(Math.abs(l.km - p.km) < 1.5, `${p.name}: ${l.km} statt ${p.km}`);
    assert.ok(l.off < 1000, `${p.name}: ${l.off} m`);
  }
});
test('Zeitplan entspricht dem Race-Plan', () => {
  const r = schedule(route, cps, start), at = id => dayClock(r.find(x => x.id === id).pArr);
  assert.equal(at('noresund'), 'Fr 03:00'); assert.equal(at('vasstulan'), 'Sa 10:15'); assert.equal(at('voss'), 'Di 00:00');
  assert.equal(at('bergen'), 'Do 02:30');
});
test('Ankunft an den Läden passt zum Verpflegungsplan', () => {
  const within = (id, a, b) => { const t = eta(id); assert.ok(t >= fromLocal(a) && t <= fromLocal(b), `${id}: ${dayClock(t)}`); };
  within('esso-sundvollen', '2027-07-01T14:00', '2027-07-01T16:30');
  within('joker-norefjell', '2027-07-02T07:30', '2027-07-02T09:30');
  within('joker-tunhovd', '2027-07-03T01:30', '2027-07-03T04:00');
  within('finse-hotel', '2027-07-04T18:00', '2027-07-04T20:30');
});
test('Echte Ankunft verschiebt alles danach', () => {
  const p = schedule(route, cps, start), late = p[1].pArr + 2 * HOUR;
  const r = schedule(route, cps, start, { noresund: { arr: late } });
  assert.equal(r[9].arr - r[9].pArr, 2 * HOUR);
});
test('Position unterwegs ergibt eine Prognose für den nächsten Posten', () => {
  const p = schedule(route, cps, start), km = 60, t = etaAt(route, p, km) + HOUR;
  const r = schedule(route, cps, start, {}, { km, t });
  assert.ok(Math.abs(r[1].arr - r[1].pArr - HOUR) < 1000);
  assert.ok(Math.abs(etaAt(route, r, 110) - etaAt(route, r, 110, true) - HOUR) < 1000);
});
test('Alte Position zählt nach dem Einloggen nicht mehr', () => {
  const p = schedule(route, cps, start);
  const r = schedule(route, cps, start, { noresund: { arr: p[1].pArr } }, { km: 90, t: p[1].pArr - HOUR });
  assert.equal(r[2].arr, r[2].pArr);
});
test('Wer länger am Posten bleibt, kommt später weiter', () => {
  const p = schedule(route, cps, start), now = p[1].pDep + HOUR;
  assert.equal(schedule(route, cps, start, { noresund: { arr: p[1].pArr } }, null, now)[1].dep, now);
});
test('Öffnungszeiten', () => {
  const at = (id, t) => openAt(shop(id).hours, fromLocal(t)).state;
  assert.equal(at('esso-sundvollen', '2027-07-01T15:00'), 'open');
  assert.equal(at('esso-sundvollen', '2027-07-01T22:30'), 'soon');
  assert.equal(at('extra-voss', '2027-07-04T12:00'), 'closed');
  assert.equal(at('extra-voss', '2027-07-06T06:00'), 'closed');
  assert.equal(at('joker-tunhovd', '2027-07-03T02:00'), 'open');
});
test('Norwegische Zeit unabhängig vom Gerät', () => {
  assert.equal(new Date(fromLocal('2027-07-01T08:00')).toISOString(), '2027-07-01T06:00:00.000Z');
  assert.equal(toLocal(fromLocal('2027-01-05T23:59')), '2027-01-05T23:59');
});
test('GPX und Speicherformat überleben Hin und Zurück', () => {
  const g = parseGpx(toGpx(route, 0, route.total, 'A & <B>'), 'x');
  assert.ok(Math.abs(g.total - route.total) < 0.5);
  assert.ok(Math.abs(decodeRoute(encodeRoute(route)).total - route.total) < 0.01);
  assert.throws(() => parseGpx('<gpx></gpx>', 'x'));
  assert.equal(parseGpx("<rtept lon='7' lat='60'/><rtept lon='7.1' lat='60'/>", 'x').lat.length, 2);
});
test('Abschnitt und Punkt', () => {
  const s = segment(route, 101, 145);
  assert.ok(s.length > 100);
  assert.equal(pointAt(route, 9999).km, route.total);
});
test('Plan teilen: hin, zurück und zusammenführen', () => {
  const ids = CPS.map(c => c.id), T = 1814000000000 - 1814000000000 % 60000;
  const a = { team: 'Åse & Ødegård', goal: 180, start: '2027-07-01T08:00', trial: null, log: { start: { dep: T }, noresund: { arr: T + HOUR } }, cp: { voss: { stopH: 6 } }, notes: { voss: 'Schuhe', org: '+47 1' }, fix: { km: 101.234, t: T }, checks: { a: true }, extra: ['x'] };
  const link = 'Hallo https://x.y/#t=' + encodePlan(a, ids), p = decodePlan(link, ids);
  assert.equal(p.team, a.team); assert.deepEqual(p.log, a.log); assert.deepEqual(p.cp, a.cp); assert.deepEqual(p.notes, a.notes);
  const b = mergePlan({ ...a, team: 'alt', log: { noresund: { dep: T + 2 * HOUR } }, checks: { b: true }, fix: { km: 105, t: T + 3 * HOUR }, notes: { bergen: 'z' } }, p);
  assert.deepEqual(b.log.noresund, { arr: T + HOUR, dep: T + 2 * HOUR }); assert.deepEqual(b.checks, { b: true }); assert.equal(b.fix.km, 105); assert.equal(b.notes.bergen, 'z');
  const trial = { ...a, trial: { start: a.start, log: {}, fix: null }, start: '2026-01-01T00:00' };
  assert.deepEqual(decodePlan(encodePlan(trial, ids), ids).log, {}); assert.equal(decodePlan(encodePlan(trial, ids), ids).start, a.start);
  for (const bad of ['', 'hallo', '#t=abc', '#t=' + 'A'.repeat(50)]) assert.equal(decodePlan(bad, ids), null);
});
test('Zielzeit und Schlaf ergeben immer genau die Zielzeit', () => {
  const total = l => l.reduce((n, c) => n + c.legH + c.stopH, 0), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} statt ${b}`);
  assert.deepEqual(planTimes(CPS, {}, 162.5).map(c => c.legH), CPS.map(c => c.legH));
  for (const g of [120, 162.5, 192, 216]) near(total(planTimes(CPS, {}, g)), g);
  const own = planTimes(CPS, { voss: { sleepH: 2 }, bergen: { legH: 12 }, flatvollen: { stopH: 3 } }, 180);
  near(total(own), 180); near(own[6].stopH, 3); assert.equal(own[9].legH, 12); assert.equal(own[2].stopH, 3);
});
test('Verspätung ohne GPS: Ankunft liegt nie in der Vergangenheit', () => {
  const p = schedule(route, cps, start), now = p[2].pArr + 3 * HOUR;
  const r = schedule(route, cps, start, { noresund: { arr: p[1].pArr, dep: p[1].pDep } }, null, now);
  assert.equal(r[2].arr, now); assert.equal(r[3].arr - r[3].pArr, 3 * HOUR);
});
test('Vergessenes Einchecken: Zeiten am nächsten Posten zählen trotzdem', () => {
  const p = schedule(route, cps, start), late = p[3].pArr + HOUR;
  const r = schedule(route, cps, start, { noresund: { arr: p[1].pArr }, vasstulan: { arr: late } }, null, late);
  assert.equal(r[3].arr, late); assert.equal(r[4].arr - r[4].pArr, HOUR);
});
test('Trainingsplan: Link hin und zurück, Woche finden', () => {
  const w = [['2027-01-04', 'Grundlage', 7, 45, 1200, ['Longrun 2 h', '2× Kraft']], ['2027-01-11', 'Grundlage', 7.5, 50, 1400, []]];
  assert.deepEqual(decodeTraining('https://x.y/#w=' + encodeTraining(w)), w);
  assert.equal(decodePlan('https://x.y/#w=' + encodeTraining(w), ['a']), null);
  assert.deepEqual(['2027-01-03', '2027-01-04', '2027-01-10', '2027-01-11', '2027-01-17', '2027-01-18'].map(d => weekAt(w, d)), [-1, 0, 0, 1, 1, 2]);
  assert.equal(decodeTraining('#w=' + encodeTraining([['quatsch', 1], 5])), null);
  for (const bad of ['', '#w=abc', '#t=abc']) assert.equal(decodeTraining(bad), null);
});
test('Hauptprobe: Route, Posten und Standardplan passen', () => {
  const r = decodeRoute(JSON.parse(readFileSync(new URL('../data/route-probe.json', import.meta.url))));
  assert.ok(r.total > 105 && r.total < 108);
  let last = 0;
  for (const c of PROBE.CPS.slice(1, -1)) { const l = locate(r, c.lat, c.lon, c.km); assert.ok(l.off < 50 && Math.abs(l.km - c.km) < 0.5 && l.km > last, c.id); last = l.km; }
  assert.ok(Math.abs(PROBE.CPS.reduce((n, c) => n + c.legH + c.stopH, 0) - 17) < 0.01);
  assert.equal(PROBE.LEGS.length, PROBE.CPS.length - 1);
  const ids = PROBE.CPS.map(c => c.id), s = { team: 'A', goal: 17, start: PROBE.DEFAULT_START, log: {}, cp: {}, notes: {}, fix: null };
  assert.equal(eventOf('#t=' + encodePlan(s, ids, true, 'probe')), 'probe'); assert.equal(eventOf(encodePlan(s, ids)), 'obt'); assert.equal(eventOf('hallo'), null);
});
