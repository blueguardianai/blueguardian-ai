// node test/predict.test.mjs
import assert from 'node:assert/strict';
import { predict, Scorer } from '../src/ai/predict.js';

const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
const basis = k => Array.from({ length: 8 }, (_, i) => (i === k ? 1 : 0));
const W = [0, 1, 2, 3].map(basis);

// Photo a bit closer to class 0 than class 1: zero-shot picks 0.
const photo = unit([0.32, 0.3, 0.1, 0.1, 0.9, 0, 0, 0]);
assert.equal(predict(photo, W).k, 0);

// A student labels this same photo as class 1: it now predicts 1.
assert.equal(predict(photo, W, [{ emb: photo, k: 1 }]).k, 1);

// An unrelated photo that is clearly class 3 is not dragged along.
const other = unit([0, 0, 0, 0.35, 0, 0, 0.9, 0]);
assert.equal(predict(other, W, [{ emb: photo, k: 1 }]).k, 3);

const { probs } = predict(photo, W);
assert.ok(Math.abs(probs.reduce((a, b) => a + b) - 1) < 1e-9);

// The Scorer keeps running sums; whatever is added, relabelled or removed, it must answer exactly like predict().
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const photos = Array.from({ length: 40 }, (_, i) => ({ key: `p${i}`, emb: Float32Array.from(unit(Array.from({ length: 8 }, rnd))), k: null }));
const scorer = new Scorer(W);
const agrees = step => {
  const known = photos.filter(p => p.k !== null);
  scorer.sync(known.map(p => [p.key, p.emb, p.k]));
  for (const p of photos) {
    const want = predict(p.emb, W, known.filter(x => x !== p)), got = scorer.score(p.emb, p.key);
    assert.equal(got.k, want.k, step);
    got.probs.forEach((x, i) => assert.ok(Math.abs(x - want.probs[i]) < 1e-6, step));
  }
};
agrees('no labels');
photos.forEach((p, i) => { if (i % 2) p.k = i % 4; });
agrees('half labelled');
photos[1].k = 3; photos[3].k = null; photos[4].k = 0;
agrees('relabelled, removed, added');
photos[5].emb = Float32Array.from(unit([1, 2, 3, 4, 5, 6, 7, 8]));
agrees('analysed again');
// Without a key (a photo that is not stored) every example counts.
assert.deepEqual(scorer.score(photos[1].emb).probs.map(x => x.toFixed(6)), predict(photos[1].emb, W, photos.filter(p => p.k !== null)).probs.map(x => x.toFixed(6)));
console.log('predict: ok');
