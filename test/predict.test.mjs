// node test/predict.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { predict, reasons, Scorer } from '../src/ai/predict.js';

const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
const basis = k => Array.from({ length: 12 }, (_, i) => (i === k ? 1 : 0));
const W = [0, 1, 2, 3].map(k => [basis(k), basis(k + 4)]); // four categories, two descriptions each
const mix = o => unit(Array.from({ length: 12 }, (_, i) => o[i] ?? 0));

// Photo a bit closer to category 0 than to 1: without any corrections the AI says 0. Either description may fit.
const photo = mix({ 0: 0.32, 1: 0.3, 2: 0.1, 8: 0.9 });
assert.equal(predict(photo, W).k, 0);
assert.equal(predict(mix({ 5: 0.4, 0: 0.2, 8: 0.9 }), W).k, 1);
const { probs } = predict(photo, W);
assert.ok(Math.abs(probs.reduce((a, b) => a + b) - 1) < 1e-9);

// A student labels this same photo as category 1: it now says 1, and which photo it learned from.
const taught = predict(photo, W, [{ key: 'a', emb: photo, k: 1 }]);
assert.equal(taught.k, 1);
assert.equal(taught.near.key, 'a');
// An unrelated photo that is clearly category 3 is not dragged along.
const other = mix({ 3: 0.35, 9: 0.9 });
assert.equal(predict(other, W, [{ emb: photo, k: 1 }]).k, 3);

// Many checked photos of one category that look only a little alike do not add up to a wrong answer.
const vague = Array.from({ length: 60 }, (_, i) => ({ key: i, k: 1, emb: mix({ 8: 0.9, 9: 0.5, 10: i / 60, 11: 1 - i / 60 }) }));
assert.equal(predict(mix({ 0: 0.4, 1: 0.3, 8: 0.8, 9: 0.4 }), W, vague).k, 0);

// The reasons: the best descriptions first. Without corrections a category's share is the sum of its descriptions' shares.
const why = reasons(photo, W, 8);
assert.deepEqual([why[0].k, why[0].i], [0, 0]);
probs.forEach((p, k) => assert.ok(Math.abs(p - why.filter(r => r.k === k).reduce((s, r) => s + r.share, 0)) < 1e-9));

// The Scorer remembers the most similar photos; whatever is added, relabelled or removed, it must answer exactly like predict().
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const photos = Array.from({ length: 40 }, (_, i) => ({ key: `p${i}`, emb: unit(Array.from({ length: 12 }, rnd)), k: null }));
const scorer = new Scorer(W);
const agrees = step => {
  const known = photos.filter(p => p.k !== null);
  scorer.sync(known.map(p => [p.key, p.emb, p.k]));
  for (const p of photos) {
    const want = predict(p.emb, W, known.filter(x => x !== p)), got = scorer.score(p.emb, p.key);
    assert.deepEqual(got, want, step);
  }
};
agrees('no labels');
photos.forEach((p, i) => { if (i % 2) p.k = i % 4; });
agrees('half labelled');
photos[1].k = 3; photos[3].k = null; photos[4].k = 0;
agrees('relabelled, removed, added');
photos[5].emb = unit([1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3]);
agrees('analysed again');
photos.forEach(p => { p.k = null; });
agrees('all removed');
// Without a key (a photo that is not stored) every example counts.
photos[1].k = 2;
agrees('one label');
assert.equal(scorer.score(photos[1].emb).near.key, 'p1');

// The numbers the website ships belong to the descriptions as they are now, and every description has both languages.
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const classes = JSON.parse(read('../src/ai/classes.json')), nothing = JSON.parse(read('../src/ai/nothing.json')), TEXT = JSON.parse(read('../src/ai/text-embeds-web.json')), prepare = read('../scripts/prepare-model.mjs');
const lists = prepare.slice(prepare.indexOf('const photo ='), prepare.indexOf('const file ='));
const texts = new Function('classes', 'other', lists + 'return texts;')(classes, nothing);
assert.equal(TEXT.made, createHash('sha1').update(JSON.stringify(texts)).digest('hex'), 'a description changed: npm run prepare-model');
assert.deepEqual(TEXT.classes.map(c => c.length), classes.map(c => c.prompts.length));
for (const [en, el] of [...classes.flatMap(c => c.prompts), ...nothing]) assert.ok(/^[a-z ,]+$/.test(en) && /[α-ω]/.test(el), `${en} / ${el}`);
for (const e of [...TEXT.classes.flat(), ...TEXT.nothing, ...TEXT.person, ...TEXT.scene]) assert.ok(e.length === 512 && Math.abs(Math.hypot(...e) - 1) < 0.01);
// The accuracy the app shows was measured with these very descriptions.
const measured = JSON.parse(read('../src/ai/measured.json'));
assert.equal(measured.made, TEXT.made, 'the descriptions changed: run npm run measure-ai');
assert.equal(measured.table.flat().reduce((a, b) => a + b), measured.all.photos);
assert.equal(measured.table.reduce((n, row, k) => n + row[k], 0), measured.all.right);
console.log('predict: ok');
