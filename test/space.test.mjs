// node test/space.test.mjs: the shore from space: each beach gets the photo that shows it best, and all the photos are there
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.localStorage = {};
globalThis.document = { documentElement: {} };
globalThis.matchMedia = () => ({ matches: false });
const { photoAt, spot, files, yearsOf, rings } = await import('../src/space.js');
const file = name => new URL('../src/' + name, import.meta.url), json = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));

// Where a place is on a photo, from the left and from the top.
const box = (name, west, south) => ({ name, west, south, east: west + 1, north: south + 1 }), two = [box('a', 10, 20), box('b', 10.5, 20)];
assert.deepEqual(spot(two[0], { lon: 10.25, lat: 20.875 }), [.25, .125]);

// The photo that has it furthest from its edges. None if it is on no photo, or so near to an edge that the shore is cut off, or if nobody knows where it is.
assert.equal(photoAt({ lon: 10.7, lat: 20.5 }, two).name, 'a');
assert.equal(photoAt({ lon: 10.8, lat: 20.5 }, two).name, 'b');
for (const [lon, lat] of [[9, 20.5], [10.5, 22], [10.01, 20.5], [10.7, 20.98], [null, null], [undefined, undefined]]) assert.equal(photoAt({ lon, lat }, two), null, `${lon}, ${lat}`);
assert.equal(photoAt({ lon: 10.5, lat: 20.5 }, []), null); // without the list

// Every photo of the list is there, from both years, and the folder has no others: people download all of them.
const photos = json('preset/space.json');
for (const p of photos) {
  assert.ok(p.west < p.east && p.south < p.north, p.name);
  assert.ok(p.days.length === 2 && yearsOf(p)[0] < yearsOf(p)[1] && p.days.every(d => new Date(d).toISOString().startsWith(d)), `${p.name}: ${p.days}`);
  for (const f of files(p)) assert.equal(fs.readFileSync(file(f)).subarray(4, 12).toString(), 'ftypavif', f);
}
assert.deepEqual(fs.readdirSync(file('space')).sort(), photos.flatMap(files).map(f => f.replace('space/', '')).sort());

// The example's beach has one, on the photo of the coast around the school that the website shows, and so do the common map's
// beaches: all but one, whose place on the map is a village and not the shore.
const [, lat, lon] = fs.readFileSync(file('app.js'), 'utf8').match(/DEMO_AT = { lat: ([\d.]+), lon: ([\d.]+) }/), site = fs.readFileSync(file('../site/index.html'), 'utf8');
const coast = photoAt({ lat: +lat, lon: +lon }, photos);
for (const f of files(coast)) assert.ok(site.includes(`app/${f}`), `the website does not show ${f}`);
assert.deepEqual([...new Set(json('preset/beaches.json').filter(b => !photoAt(b, photos)).map(b => b.site))], ['Varnavas (Βαρνάβας), Evoikos Gulf']);

// The outline of Greece. The islands that maps of this size often leave out are on it, Kastellorizo first of all, and what
// belongs to the countries around is not. The common map's beaches lie on its coast.
const greece = json('preset/greece.json'), land = rings(greece, 'land'), near = rings(greece, 'near');
const on = (pieces, y, x) => pieces.some(r => r.filter((a, i) => { const b = r.at(i - 1); return a[0] > y !== b[0] > y && x < (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]) + a[1]; }).length % 2);
const HERE = { Kastellorizo: [36.145, 29.585], Agathonisi: [37.462, 26.97], Farmakonisi: [37.293, 27.09], Arkoi: [37.385, 26.735], Lipsi: [37.3, 26.75], Fournoi: [37.59, 26.505], Pserimos: [36.94, 27.145], Oinousses: [38.525, 26.23],
  Gavdos: [34.84, 24.085], Othonoi: [39.855, 19.4], Ereikoussa: [39.888, 19.585], Antipaxoi: [39.15, 20.232], Antikythera: [35.865, 23.305], Elafonisos: [36.485, 22.96], Koufonisi: [36.94, 25.607], Schinoussa: [36.872, 25.523], Thirasia: [36.435, 25.343],
  Delos: [37.395, 25.27], Samothraki: [40.45, 25.6], Lesvos: [39.27, 26.15], Rhodes: [36.2, 28], Crete: [35.2, 24.9], Athens: [37.98, 23.73], Orestiada: [41.5, 26.5] };
const THERE = { Kas: [36.25, 29.65], Bodrum: [37.05, 27.43], Gokceada: [40.17, 25.85], Cunda: [39.36, 26.64], Saranda: [39.9, 20.05], Bitola: [41.03, 21.33], Edirne: [41.67, 26.6], Lecce: [40.35, 18.17], Nicosia: [35.17, 33.36] };
for (const [name, at] of Object.entries(HERE)) assert.ok(on(land, ...at) && !on(near, ...at), `${name} is not on the outline of Greece`);
for (const [name, at] of Object.entries(THERE)) assert.ok(!on(land, ...at) && on(near, ...at), `${name} should be on the outline, but not as a part of Greece`);
const off = b => Math.min(...land.flatMap(r => r.map(([y, x], i) => { // kilometres to the coast
  const [v, u] = r.at(i - 1), k = [110.9, 111.32 * Math.cos(b.lat * Math.PI / 180)], a = [(y - b.lat) * k[0], (x - b.lon) * k[1]], d = [(v - y) * k[0], (u - x) * k[1]];
  const s = within(-(a[0] * d[0] + a[1] * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1));
  return Math.hypot(a[0] + s * d[0], a[1] + s * d[1]);
})));
const within = v => Math.min(1, Math.max(0, v)), away = [...new Map(json('preset/beaches.json').map(b => [b.site, b])).values()].filter(b => off(b) > 1.05).map(b => b.site.split(' (')[0]);
assert.deepEqual(away.sort(), ['Arkos, south beach', 'Varnavas'], 'beaches away from the coast'); // their places are only roughly known

console.log('space: ok');
