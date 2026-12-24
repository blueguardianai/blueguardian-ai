// node test/store.test.mjs
import assert from 'node:assert/strict';
import { snapshot, mergeVisits, unsaved, recover } from '../src/store.js';

const visit = (id, o = {}) => ({ id, site: 'Bay', litter: 10, notes: '', photos: [], ...o });
const photo = (file, o = {}) => ({ file, emb: null, label: null, ...o });
const copy = structuredClone;
const ids = visits => visits.map(o => o.id).join();

// Two tabs start from the same visits and each adds one: both stay.
const start = [visit('a'), visit('b')];
const base = snapshot(start);
assert.equal(ids(mergeVisits(base, [...copy(start), visit('mine')], [...copy(start), visit('theirs')])), 'a,b,theirs,mine');

// Each tab edits another visit, or another field of the same one: both edits stay.
let mine = copy(start), theirs = copy(start);
mine[0].litter = 50; theirs[1].litter = 7; theirs[0].notes = 'windy';
let out = mergeVisits(base, mine, theirs);
assert.deepEqual([out[0].litter, out[0].notes, out[1].litter], [50, 'windy', 7]);

// The same field in both: this tab is the one being saved, so its value counts.
mine = copy(start); theirs = copy(start);
mine[0].litter = 1; theirs[0].litter = 2;
assert.equal(mergeVisits(base, mine, theirs)[0].litter, 1);

// A field that this tab removed is gone; one that the other tab added is there.
const shared = [visit('a', { shared: { id: 'x' } })], was = snapshot(shared);
mine = copy(shared); delete mine[0].shared; theirs = copy(shared); theirs[0].items = { butts: 3 };
out = mergeVisits(was, mine, theirs);
assert.ok(!('shared' in out[0]));
assert.deepEqual(out[0].items, { butts: 3 });

// Deleted here or there, and not touched on the other side: it stays deleted.
assert.equal(ids(mergeVisits(base, [copy(start)[1]], copy(start))), 'b');
assert.equal(ids(mergeVisits(base, copy(start), [copy(start)[0]])), 'a');
// Edited here after the other tab deleted it: the edit is the newer wish, so it stays.
mine = copy(start); mine[1].notes = 'still here';
assert.equal(ids(mergeVisits(base, mine, [copy(start)[0]])), 'a,b');

// One tab labels a photo while the other finishes analysing it: the label and the embedding both stay.
const pics = [visit('a', { photos: [photo('1.jpg'), photo('2.jpg')] })], pbase = snapshot(pics);
mine = copy(pics); theirs = copy(pics);
mine[0].photos[0].emb = new Float32Array([1, 0]);
theirs[0].photos[0].label = 'plastic';
theirs[0].photos.push(photo('3.jpg'));
mine[0].photos = mine[0].photos.filter(p => p.file !== '2.jpg');
out = mergeVisits(pbase, mine, theirs);
assert.deepEqual(out[0].photos.map(p => p.file), ['1.jpg', '3.jpg']); // 2.jpg removed here, 3.jpg added there
assert.equal(out[0].photos[0].label, 'plastic');
assert.deepEqual([...out[0].photos[0].emb], [1, 0]);

// Nothing changed anywhere: this tab keeps its own objects, which the page still points at.
mine = copy(start);
out = mergeVisits(base, mine, copy(start));
assert.ok(out[0] === mine[0] && out[1] === mine[1]);

// A page closes before its changes are saved: the next start finds them, together with what another tab saved.
mine = copy(start); mine[0].notes = 'last words'; mine.splice(1, 1); mine.push(visit('new', { photos: [photo('9.jpg', { emb: new Float32Array(3) })] }));
const kept = unsaved(base, mine);
assert.ok(!kept.includes('"emb":{'));
theirs = copy(start); theirs[0].litter = 77;
out = recover(theirs, kept);
assert.equal(ids(out), 'a,new');
assert.deepEqual([out[0].notes, out[0].litter, out[1].photos[0].emb], ['last words', 77, null]);
// Had they been saved after all, nothing changes; later edits elsewhere are not undone.
const saved = copy(mine); saved[0].litter = 5;
out = recover(saved, kept);
assert.equal(ids(out), 'a,new');
assert.deepEqual([out[0].notes, out[0].litter], ['last words', 5]);
assert.equal(JSON.parse(unsaved(base, copy(start))).changed.length, 0);
console.log('store: ok');
