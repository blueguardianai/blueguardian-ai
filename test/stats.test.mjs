// node test/stats.test.mjs
import assert from 'node:assert/strict';
import { rounds, complete, latestRound, change, surveys } from '../src/stats.js';

const visits = (...list) => list.map(([stage, litter], i) => ({ stage, litter, date: `2026-0${i + 1}-01T10:00` }));
const shape = rs => rs.map(r => ['before', 'action', 'after'].map(s => r[s]?.litter ?? '-').join(' ')).join(' | ');

// A finished clean-up, then a new "before": the result stays 100 -> 20, not 300 -> 20.
let rs = rounds(visits(['before', 100], ['action', 0], ['after', 20], ['before', 300]));
assert.equal(shape(rs), '100 0 20 | 300 - -');
assert.equal(latestRound(rs).after.litter, 20);

// Two clean-ups: each "after" goes with its own "before", and the latest one is shown first.
rs = rounds(visits(['before', 100], ['after', 20], ['before', 60], ['after', 5]));
assert.equal(shape(rs), '100 - 20 | 60 - 5');
assert.equal(latestRound(rs).before.litter, 60);

// Measured twice before acting and checked twice after it: the latest of each. Routine visits do not count.
rs = rounds(visits(['before', 90], ['monitor', 80], ['before', 100], ['after', 20], ['monitor', 30], ['after', 25]));
assert.equal(shape(rs), '100 - 25');

// An "after" from before the "before" is not its result.
rs = rounds(visits(['after', 20], ['before', 100]));
assert.equal(shape(rs), '- - 20 | 100 - -');
assert.ok(!rs.some(complete));
assert.equal(latestRound(rs).before.litter, 100);

// A clean-up day right after a finished round opens a new one. No stages, no rounds.
assert.equal(shape(rounds(visits(['before', 9], ['after', 1], ['action', 0]))), '9 - 1 | - 0 -');
assert.deepEqual(rounds(visits(['monitor', 5])), []);
assert.equal(latestRound([]), undefined);

// What an action picked up does not lie there any more. It counts only where there is nothing else.
const litter = vs => surveys(vs).map(o => o.litter);
assert.deepEqual(litter(visits(['before', 46], ['action', 39], ['after', 7], ['monitor', null])), [46, 7]);
assert.deepEqual(litter(visits(['action', 39], ['action', null])), [39]);
assert.deepEqual(litter([]), []);

assert.deepEqual(change(46, 7), { diff: -39, pct: -85 });
assert.deepEqual(change(8.05, 8.1), { diff: 0.05, pct: 1 });
assert.deepEqual(change(0, 4), { diff: 4, pct: null }); // no percentage of nothing
assert.equal(change(null, 4), null);
assert.equal(change(4, undefined), null);
console.log('stats: ok');
