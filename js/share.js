// Plan und Stand als kurzer Code: für Link, QR und Einfügen. Kein Server, kein Konto.
const VERSION = 1, MIN = 60e3;
const toB64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

/** Packliste, Mapbox-Token und Testlauf bleiben auf dem eigenen Handy. */
export function encodePlan(state, ids, withNotes = true) {
  const real = state.trial ? { ...state, ...state.trial } : state, m = t => t == null ? 0 : Math.round(t / MIN);
  const log = {}, cp = {}, notes = {};
  ids.forEach((id, i) => {
    const l = real.log[id];
    if (l) log[i] = [m(l.arr), m(l.dep)];
    if (real.cp[id]) cp[i] = real.cp[id];
    if (withNotes && real.notes[id]) notes[i] = real.notes[id];
  });
  if (withNotes && real.notes.org) notes.org = real.notes.org;
  const f = real.fix;
  return toB64(JSON.stringify([VERSION, real.team, real.goal, real.start, log, cp, notes, f ? [+f.km.toFixed(2), m(f.t)] : 0]));
}

/** Liest Code oder Link. Liefert ungeprüfte Felder im Format der Sicherung oder null. */
export function decodePlan(text, ids) {
  const code = String(text).match(/#t=([\w-]+)/)?.[1] ?? String(text).trim().match(/^[\w-]{20,}$/)?.[0];
  if (!code) return null;
  try {
    const [v, team, goal, start, log, cp, notes, fix] = JSON.parse(fromB64(code));
    if (v !== VERSION) return null;
    const named = (o, fn = x => x) => Object.fromEntries(Object.entries(o).filter(([k]) => k === 'org' || ids[k]).map(([k, x]) => [ids[k] ?? k, fn(x)]));
    return { team, goal, start, cp: named(cp), notes: named(notes), fix: fix ? { km: fix[0], t: fix[1] * MIN } : null,
      log: named(log, ([a, d]) => ({ ...(a ? { arr: a * MIN } : {}), ...(d ? { dep: d * MIN } : {}) })) };
  } catch { return null; }
}

/** Plan vom anderen Handy übernehmen, eingecheckte Zeiten beider Handys zusammenführen. */
export function mergePlan(state, inc) {
  const out = { ...state, ...(state.trial || {}), trial: null, team: inc.team, goal: inc.goal, start: inc.start, cp: inc.cp, notes: { ...state.notes, ...inc.notes } };
  out.log = { ...out.log };
  for (const [id, l] of Object.entries(inc.log)) out.log[id] = { ...out.log[id], ...l };
  if (inc.fix && (!out.fix || inc.fix.t > out.fix.t)) out.fix = inc.fix;
  return out;
}
