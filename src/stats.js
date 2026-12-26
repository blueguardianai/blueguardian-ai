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
