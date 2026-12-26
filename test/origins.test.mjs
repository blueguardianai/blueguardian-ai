// node test/origins.test.mjs
// Where the litter comes from (SOURCES in src/ideas-data.js): every kind has one way to the sea, and the shares are right.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROTOTYPES, SOURCES, origins, pictures } from '../src/ideas-data.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const kinds = [...read('../src/app.js').match(/const ITEM_KEYS = \[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
assert.deepEqual(SOURCES.flatMap(s => s.kinds).concat('other').sort(), [...kinds].sort(), 'every kind the app counts has exactly one way');
// Their pictures: a row for each, in this order (scripts/litter.mjs), and the styles know how many there are.
const rows = kinds.length - 1, sheet = fs.readFileSync(new URL('../src/img/litter.webp', import.meta.url));
assert.equal(sheet.readUIntLE(27, 3) + 1, 192 * rows, 'src/img/litter.webp has a row for every kind: run scripts/litter.mjs');
assert.ok(read('../src/style.css').includes(`calc(var(--row) / ${rows - 1} * 100%) / 500% ${rows}00%`), 'the rows of .way-sand in src/style.css');
for (const s of SOURCES) {
  for (const id of s.models) assert.ok(PROTOTYPES.some(p => p.id === id && p.kind === 'litter'), `${s.id}: the Lab has no ${id} against litter`);
  for (const what of ['name', 'from', 'way', 'today']) assert.ok(s[what].length === 2 && s[what].every(Boolean), `${s.id}: ${what} in both languages`);
}

// One beach: 10 pieces, half of them from smoking.
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const one = origins([{ butts: 4, packs: 1, caps: 2, buds: 1, other: 2 }]);
assert.deepEqual(one.ways.map(s => s.id), ['smoke', 'food', 'toilet']);
[.5, .2, .1].forEach((v, i) => near(one.ways[i].share, v));
near(one.other, .2);
assert.equal(one.n, 10);
assert.deepEqual(one.ways[0].kinds.map(([k]) => k), ['butts', 'packs']);

// Several: a very dirty beach counts as much as a clean one, and one where nothing was counted by kind not at all.
const two = origins([{ butts: 1, caps: 1 }, { caps: 9000 }, {}]);
assert.equal(two.beaches, 2);
assert.equal(two.n, null);
near(two.ways.find(s => s.id === 'food').share, .75);
assert.deepEqual(origins([{}, {}]), { ways: [], other: 1, beaches: 0, n: null }, 'nothing counted: no ways, no NaN');

// The pictures: exactly as many as asked for, the largest part first, none for what is too little.
assert.deepEqual(pictures(one.ways[0], 5), ['butts', 'butts', 'butts', 'butts', 'packs']);
assert.deepEqual(pictures(one.ways[0], 1), ['butts']);
for (let n = 1; n < 40; n++) assert.equal(pictures({ share: .6, kinds: [['caps', .21], ['straws', .2], ['cups', .19]] }, n).length, n);

// The Greek beaches of the map: what the presentation says about them.
const beaches = Map.groupBy(JSON.parse(read('../src/preset/beaches.json')), b => b.site), items = [...beaches.values()].map(all => {
  const out = {};
  for (const o of all) for (const [k, n] of Object.entries(o.items ?? {})) out[k] = (out[k] ?? 0) + n;
  return out;
});
const greece = origins(items);
assert.ok(greece.beaches > 50, `${greece.beaches} beaches`);
near(greece.ways.reduce((a, s) => a + s.share, greece.other), 1);
console.log(`origins: ok (${greece.beaches} Greek beaches: ${greece.ways.map(s => `${s.id} ${Math.round(s.share * 100)}%`).join(', ')}, other ${Math.round(greece.other * 100)}%)`);
