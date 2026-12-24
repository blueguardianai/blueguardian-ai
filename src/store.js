// Merging what two open tabs saved. Pure functions, no browser needed (tested in test/store.test.mjs).
//
// Every tab holds the whole database in memory. Before a tab writes, it reads what is stored: if another tab
// saved in the meantime, the two are merged visit by visit against `base`, what this tab last read or wrote.
// Whoever changed something wins; when both changed the same visit, they are merged field by field.

// A visit as text, to notice changes. Embeddings (512 numbers per photo) count only as "there" or "not there".
const text = o => JSON.stringify(o, (k, v) => (k === 'emb' ? !!v : v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// What the visits look like now: visit id -> text.
export const snapshot = visits => new Map(visits.map(o => [o.id, text(o)]));

export function mergeVisits(base, mine, theirs) {
  const here = new Map(mine.map(o => [o.id, o])), there = new Set(theirs.map(o => o.id));
  const out = [];
  for (const th of theirs) {
    const my = here.get(th.id), was = base.get(th.id);
    if (!my) { if (was === undefined) out.push(th); continue; } // new in the other tab, or deleted here
    const m = text(my), t = text(th);
    if (m === t || t === was) out.push(my); // the other tab did not touch it
    else if (m === was) out.push(th);
    else out.push(mergeVisit(was ? JSON.parse(was) : {}, my, th));
  }
  for (const my of mine)
    if (!there.has(my.id) && text(my) !== base.get(my.id)) out.push(my); // new or edited here; untouched here means it was deleted there
  return out;
}

// The changes that are not in the database yet, small enough for localStorage (no embeddings: they are computed again).
// For a page that is closing: localStorage is written on the spot, the database needs a moment it may not get.
export function unsaved(base, visits) {
  const changed = visits.filter(o => text(o) !== base.get(o.id)), ids = new Set(visits.map(o => o.id));
  return JSON.stringify({ was: changed.filter(o => base.has(o.id)).map(o => [o.id, base.get(o.id)]), changed, gone: [...base.keys()].filter(id => !ids.has(id)) },
    (k, v) => (k === 'emb' ? null : v));
}
// Adds them on the next start. Harmless if they had been saved after all.
export function recover(stored, json) {
  const { was, changed, gone } = JSON.parse(json), base = new Map([...snapshot(stored), ...was]);
  const mine = new Map(stored.map(o => [o.id, o])), emb = new Map(stored.flatMap(o => o.photos.map(p => [p.file, p.emb])));
  for (const o of changed) {
    for (const p of o.photos) p.emb = emb.get(p.file) ?? null;
    mine.set(o.id, o);
  }
  for (const id of gone) mine.delete(id);
  return mergeVisits(base, [...mine.values()], stored);
}

function mergeVisit(was, my, th) {
  const out = { ...th };
  for (const k of new Set([...Object.keys(was), ...Object.keys(my)])) {
    if (k === 'photos' || same(my[k], was[k])) continue;
    if (k in my) out[k] = my[k]; else delete out[k];
  }
  out.photos = mergePhotos(was.photos ?? [], my.photos ?? [], th.photos ?? []);
  return out;
}

function mergePhotos(was, mine, theirs) {
  const old = new Map(was.map(p => [p.file, p])), here = new Map(mine.map(p => [p.file, p])), there = new Set(theirs.map(p => p.file));
  const out = [];
  for (const th of theirs) {
    const my = here.get(th.file), before = old.get(th.file);
    if (my) out.push({ ...th, ...my, emb: my.emb ?? th.emb, label: my.label !== before?.label ? my.label : th.label });
    else if (!before) out.push(th);
  }
  return [...out, ...mine.filter(p => !there.has(p.file) && !old.has(p.file))];
}
