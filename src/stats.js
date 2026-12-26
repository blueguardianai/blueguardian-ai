// The maths behind Before / After. Pure functions, no browser needed (tested in test/stats.test.mjs).

// A beach can be cleaned more than once. Each round is one { before, action, after }: a new "before" opens the
// next round, so a clean-up is never compared with the "before" of another one.
// `visits`: one beach, oldest first.
export function rounds(visits) {
  const out = [];
  for (const o of visits) {
    let r = out.at(-1);
    if (o.stage === 'before') {
      if (r && !r.action && !r.after) r.before = o; // measured twice before acting: the later one is the baseline
      else out.push({ before: o });
    } else if (o.stage === 'action') {
      if (!r || r.after) out.push(r = {});
      r.action = o;
    } else if (o.stage === 'after') {
      if (!r) out.push(r = {});
      r.after = o; // several checks after one action: the latest shows whether it lasted
    }
  }
  return out;
}

// The visits that say how much litter lies on a beach, in the order in which they come. What an action picked up says so only if
// nothing else does.
export function surveys(visits) {
  const all = visits.filter(o => o.litter != null), lying = all.filter(o => o.stage !== 'action');
  return lying.length ? lying : all;
}

// Groups of a class bring a visit each. `visits`: the school's own, of any beach. Every list of the answer has one beach, one day and one
// stage, and at least two of its visits have a count.
export const together = visits => [...Map.groupBy(visits, o => JSON.stringify([o.site, o.date.slice(0, 10), o.stage])).values()]
  .filter(list => list.filter(o => o.litter != null).length > 1);

// They have shared the same 100 metres among them: one visit says what all of them found. The pieces are added up, a sensor's reading is
// the mean, written as exactly as `digits` says, and the place is the middle one. `parts`: the visits that it was made of.
export function united(visits, digits) {
  const list = [...visits].sort((a, b) => a.date.localeCompare(b.date)), { site, date, stage } = list[0], items = {}, sum = n => n.reduce((a, b) => a + b, 0);
  const all = k => list.map(o => o[k]).filter(n => n != null).sort((a, b) => a - b), to = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
  const middle = k => { const n = all(k), half = n.length / 2; return n.length ? to((n[Math.ceil(half) - 1] + n[Math.floor(half)]) / 2, 6) : null; };
  const add = (k, n) => { if (n > 0) items[k] = (items[k] ?? 0) + n; }, byKind = list.some(o => o.items);
  if (byKind) for (const o of list) {
    for (const [k, n] of Object.entries(o.items ?? {})) add(k, n);
    add('other', (o.litter ?? 0) - sum(Object.values(o.items ?? {}))); // only the total was noted: nobody knows the kinds
  }
  return {
    site, lat: middle('lat'), lon: middle('lon'), date, stage, temp: null, ph: null,
    ...Object.fromEntries(Object.entries(digits).filter(([k]) => all(k).length).map(([k, d]) => [k, to(sum(all(k)) / all(k).length, d)])),
    litter: sum(all('litter')), ...(byKind && { items }),
    notes: [...new Set(list.map(o => o.notes?.trim()).filter(Boolean))].join('\n'), photos: list.flatMap(o => o.photos),
    parts: list.flatMap(o => [...(o.parts ?? []), o.id]),
  };
}

export const complete = r => !!(r?.before && r?.after);
// The round worth showing first: the latest one with a result, otherwise the latest one.
export const latestRound = rs => rs.findLast(complete) ?? rs.at(-1);

// From a to b: the difference (rounded, so 8.1 - 8.05 is 0.05) and the change in percent of a.
// A percentage only means something on a scale that starts at nothing: use it for counts, not for °C or pH.
export function change(a, b) {
  if (a == null || b == null) return null;
  const diff = Math.round((b - a) * 100) / 100;
  return { diff, pct: a ? Math.round((diff / a) * 100) : null };
}
