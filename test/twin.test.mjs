// node test/twin.test.mjs: the Digital Twin: from the counts to what lies on the sand, and what the sea usually has there
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KINDS, MOST, HALF, BIN, STATION, litter, colors, buoy, satellite, scenery, places, shoreline, ground, lay, onSand } from '../src/shapes.js';
import { decades, through, usual, usualOn } from '../src/sea.js';

const file = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// Every kind that the visit form counts has its own thing on the beach, and "any" is for a count without kinds.
const [, keys] = file('src/app.js').match(/const ITEM_KEYS = \[([^\]]+)\]/);
assert.deepEqual([...KINDS].sort(), [...keys.matchAll(/'(\w+)'/g)].map(m => m[1]).concat('any').sort());

// The solids are whole: real numbers, surfaces that face outwards (else the inside would be seen), and corners in every triangle.
for (const [name, solid] of [...KINDS.map(k => [k, litter(k)]), ['buoy', buoy], ['satellite', satellite], ['scenery', scenery()]]) {
  const [low, high] = [Math.min, Math.max].map(f => solid.reduce((v, s) => f(v, ...s.at.map(p => p[2])), 0));
  let inside = 0;
  for (const { at: [a, b, c], dir, paint } of solid) {
    assert.ok([a, b, c, ...dir, paint].flat().every(Number.isFinite), `${name}: not a number`);
    assert.ok(dir.every(d => Math.abs(Math.hypot(...d) - 1) < 1e-6), `${name}: a direction is not one long`);
    const up = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    inside += (up[0] * c[0] + up[1] * c[1] + up[2] * c[2]) / 6;
  }
  assert.ok(inside > 0, `${name} is inside out`);
  if (KINDS.includes(name)) {
    assert.ok(low > -.8 && high < 5, `${name} neither flies nor sinks: from ${low} to ${high}`);
    assert.ok(colors(name).every(c => /^#[0-9a-f]{6}$/.test(c)), `${name}: its colours`);
  }
}

// The pieces lie on dry sand, inside the picture, not in a device and not on top of each other; and every time at the same place.
const spots = places(MOST, 'Alimos');
assert.equal(spots.length, MOST);
for (const [x, y] of spots) {
  assert.ok(Math.abs(x) < HALF[0] && Math.abs(y) < HALF[1] && y > shoreline(x) && ground(x, y) > .2, `in the sea or outside: ${x}, ${y}`);
  for (const [a, b] of [BIN, STATION]) assert.ok(Math.hypot(x - a, y - b) > 6, 'in a device');
}
const nearest = list => Math.min(...list.map((p, i) => Math.min(1e6, ...list.slice(0, i).map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
assert.ok(nearest(spots) > .2 && nearest(places(46, 'Alimos')) > 1.2, 'they lie on top of each other');
assert.deepEqual(places(20, 'Alimos'), spots.slice(0, 20), 'more litter must not move the rest');
assert.notDeepEqual(places(5, 'Volos'), spots.slice(0, 5));

// As many pieces as were counted, of the kinds that were counted.
const seen = (l, i) => l.pieces.filter((_, n) => l.there[i][n]), many = (l, i, kind) => seen(l, i).filter(p => p.kind === kind).length;
const before = { butts: 14, caps: 9, bottles: 7, wrappers: 6, bags: 4, straws: 3, cans: 3 };
const beach = lay([{ litter: null }, { litter: 24 }, { litter: 46, items: before }, { litter: null }, { litter: 7, items: { butts: 4, caps: 2, wrappers: 1 } }, { litter: 0 }]);
assert.equal(beach.per, 1);
assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => seen(beach, i).length), [0, 24, 46, 46, 7, 0], 'a visit without a count shows the one before it');
for (const [k, n] of Object.entries(before)) assert.equal(many(beach, 2, k), n, k);
// Cleaned: what was counted before is gone, and what is left only a new count says.
const visits = [['before', 46], ['action', null], ['monitor', null], ['monitor', null], ['monitor', 9], ['after', null], ['action', 30], ['after', null], ['after', 4], ['monitor', null]].map(([stage, litter]) => ({ stage, litter }));
assert.deepEqual(onSand(visits).map(v => v?.litter ?? null), [46, 46, null, null, 9, null, 30, null, 4, 4]);
assert.deepEqual(visits.map((_, i) => seen(lay(visits), i).length), [46, 46, 0, 0, 9, 0, 30, 0, 4, 4]);
assert.equal(many(beach, 1, 'any'), 24, 'counted without kinds');
assert.ok(seen(beach, 4).every(p => seen(beach, 2).includes(p)), 'what was left behind did not move');
assert.ok(beach.spots <= 46);
// Too many to draw: each stands for some, the sum is right, and one is still one.
const full = lay([{ litter: 1 }, { litter: 26780, items: { foam: 12320, butts: 3710, caps: 3010, pieces: 2445, other: 1935, straws: 935, sticks: 735, wrappers: 605, bags: 400, buds: 345, sheets: 235, packs: 65, bottles: 35, lighters: 5 } }]);
assert.equal(full.per, 100);
assert.equal(seen(full, 0).length, 1);
assert.equal(seen(full, 1).length, 268);
assert.equal(many(full, 1, 'foam'), 123);
assert.deepEqual(lay([{ litter: null }]), { per: 1, pieces: [], there: [[]], spots: 0 });

// The sea: a letter for every spot and month; warm in August, cool in February, and nothing far from Greece and Cyprus.
const sea = JSON.parse(file('src/preset/sea.json')), alimos = [37.905, 23.715];
for (const list of [sea.low, sea.high]) assert.ok(list.length === 12 && list.every(l => l.length === list[0].length && l.length % sea.cols === 0));
const [cold, hot] = [1, 7].map(month => usual(sea, ...alimos, month));
assert.ok(cold.from > 12 && cold.to < 18 && hot.from > 23 && hot.to < 30, JSON.stringify([cold, hot]));
for (let m = 0; m < 12; m++) { const { from, to } = usual(sea, ...alimos, m); assert.ok(from < to && to - from < 6, `month ${m + 1}: ${from} to ${to}`); }
assert.ok(usual(sea, 34.67, 33.04, 7).from > hot.from, 'off Cyprus it is warmer');
for (const [name, lat, lon] of [['London', 51.5, -.1], ['Rome', 41.9, 12.5], ['Ankara', 39.9, 32.8], ['Lake Plastira', 39.28, 21.74]]) assert.equal(usual(sea, lat, lon, 7), null, name);
assert.ok(usual(sea, 38.36, 23.65, 7), 'the coast that is furthest from the open sea, south of Chalkida');
// From day to day it changes slowly, also at the end of a month and of the year.
const days = Array.from({ length: 366 }, (_, i) => usualOn(...alimos, new Date(2027, 0, 1 + i, 12), sea));
days.slice(1).forEach((d, i) => assert.ok(Math.abs(d.from - days[i].from) < .35 && Math.abs(d.to - days[i].to) < .35, `a step on day ${i + 1}: ${JSON.stringify([days[i], d])}`));
assert.equal(usualOn(null, null, 0, sea), null);
// The reference beaches have the satellite's temperature of their day (NOAA): two sources that must agree.
const measured = JSON.parse(file('src/preset/beaches.json')).filter(b => b.temp != null).map(b => [b, usual(sea, b.lat, b.lon, new Date(b.visited_at).getMonth())]);
assert.ok(measured.length > 100 && measured.every(([b, u]) => u && b.temp > u.from - 2 && b.temp < u.to + 2), 'the two satellites disagree');
// Year by year since 1980: a letter for every spot. It got warmer at every beach, and what we say is what people work out from the two numbers.
const past = through(sea, ...alimos);
assert.ok(sea.years.length === 46 && sea.years.every(l => l.length === sea.mean.length && l.length === sea.low[0].length));
assert.deepEqual([past.since, past.years.length, past.then, past.now, past.more], [1980, 46, 18.8, 20.2, 1.4]);
for (const [b] of measured) { const { years, then, now, more } = through(sea, b.lat, b.lon); assert.ok(years.every(v => v > 14 && v < 26) && more > .5 && more < 2.5 && Math.abs(then + more - now) < 1e-9, `${b.site}: ${then} → ${now}`); }
const together = [...new Map(measured.map(([b]) => [b.site, through(sea, b.lat, b.lon)])).values()], { more } = decades(together[0].years.map((_, i) => together.reduce((sum, s) => sum + s.years[i], 0) / together.length));
assert.ok(file('src/quiz.js').includes(`a: [['Περίπου ${`${more}`.replace('.', ',')} °C', 'About ${more} °C']`) && file('src/quiz.js').includes(`για τις ${together.length} παραλίες`), `the quiz says something else than ${more} °C at ${together.length} beaches`);
assert.equal(through(sea, 51.5, -.1) ?? through(sea, null, null) ?? through(null, ...alimos), null);
// The year ahead: never more pieces than there is room for, and it does not make the counted ones fewer.
const counted = [{ litter: 24, items: { butts: 20, caps: 4 } }, { litter: 7, items: { butts: 7 } }], soon = n => ({ litter: n, items: { butts: 27, caps: 4 }, soon: true });
for (const n of [0, 12, 480, 9000]) {
  const all = lay([...counted, soon(n)]), there = i => all.there[i].filter(Boolean).length;
  assert.equal(all.per, 1);
  assert.deepEqual([there(0), there(1), there(2)], [24, 7, Math.min(n, MOST)]);
}
console.log('twin: ok');
