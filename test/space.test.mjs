// node test/space.test.mjs: the shore from space: each beach gets the photo that shows it best, and all the photos are there
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.localStorage = {};
globalThis.document = { documentElement: {} };
globalThis.matchMedia = () => ({ matches: false });
const { photoAt, spot, files, yearsOf } = await import('../src/space.js');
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

console.log('space: ok');
