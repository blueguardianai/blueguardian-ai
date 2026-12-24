// BlueVision AI scoring. Runs in the renderer and in node (tests).
// CLIP turns a photo, and a description in words, into 512 numbers each: the better they match, the more alike the numbers.
// Every category has 12 descriptions (classes.json) and scores as well as they fit the photo.
// On top comes what the students checked (after Tip-Adapter, Zhang et al. 2022): the most similar checked photo
// of each category pulls toward its label, at once, no retraining needed.

// ALPHA and BETA were chosen on 257 of the photos in scripts/measure-ai.json. Only the most similar photo counts, not the
// sum of all: with the sum, a class that had checked 40 plastic photos and few others took the AI from 92% right to 77%.
const SCALE = 100; // CLIP's own
const ALPHA = 15; // how much a checked photo can move the score of one that looks the same
const BETA = 15; // how fast its influence falls off as they look less alike

export const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export function softmax(logits) {
  const m = Math.max(...logits);
  const e = logits.map(x => Math.exp(x - m));
  const z = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / z);
}

// How well a category's descriptions fit: like a softmax over all descriptions, where a category gets the share of its own.
function fit(texts, emb) {
  const s = texts.map(w => SCALE * dot(w, emb)), top = Math.max(...s);
  return top + Math.log(s.reduce((sum, x) => sum + Math.exp(x - top), 0) / s.length);
}

const pull = near => (near ? ALPHA * Math.exp(-BETA * (1 - near.like)) : 0);
function answer(zero, near) {
  const probs = softmax(zero.map((z, k) => z + pull(near[k]))), k = probs.indexOf(Math.max(...probs));
  return { k, probs, near: near[k] };
}

// emb: normalized image embedding. classes: per category, the normalized embeddings of its descriptions.
// examples: [{ emb, k }] checked photos, k = category index.
// near: the most similar checked photo of the winning category, { key, like }, if there is one.
export function predict(emb, classes, examples = []) {
  const near = [];
  for (const { emb: e, k, key } of examples) {
    const like = dot(e, emb);
    if (!(near[k]?.like >= like)) near[k] = { key, like };
  }
  return answer(classes.map(w => fit(w, emb)), near);
}

// The descriptions that fit best, each with its share of all of them: the AI's reasons, in words.
export function reasons(emb, classes, n = 3) {
  const all = classes.flatMap((texts, k) => texts.map((w, i) => ({ k, i, share: SCALE * dot(w, emb) })));
  softmax(all.map(r => r.share)).forEach((p, j) => { all[j].share = p; });
  return all.sort((a, b) => b.share - a.share).slice(0, n);
}

// The same answers as predict(), for a page that shows hundreds of photos. It remembers the most similar checked photos
// of every photo, so a new label costs one comparison per photo instead of comparing every pair again.
export class Scorer {
  examples = new Map(); // key -> { emb, k }
  seen = new Map(); // key -> { emb, zero, near }
  constructor(classes) { this.classes = classes; }

  // The checked photos as they are now: [key, emb, k] each. Works out what changed since the last call.
  sync(rows) {
    const now = new Map(rows.map(([key, emb, k]) => [key, { emb, k }]));
    const differs = (a, b) => !b || a.k !== b.k || a.emb !== b.emb;
    const gone = new Set([...this.examples].filter(([key, ex]) => differs(ex, now.get(key))).map(([key]) => key));
    const added = [...now].filter(([key, ex]) => differs(ex, this.examples.get(key)));
    this.examples = now;
    for (const [key, s] of this.seen) {
      if (s.near.some(n => n && gone.has(n.key))) s.near = this.#nearest(s.emb, key, now); // its most similar one is gone: look again
      else for (const row of added) this.#compare(s.near, s.emb, key, row);
    }
  }
  #compare(near, emb, key, [other, ex]) {
    if (other === key) return;
    const like = dot(ex.emb, emb);
    if (!(near[ex.k]?.like >= like)) near[ex.k] = { key: other, like };
  }
  #nearest(emb, key, rows) {
    const near = [];
    for (const row of rows) this.#compare(near, emb, key, row);
    return near;
  }

  // With a key, a checked photo does not count as an example for itself.
  score(emb, key) {
    let s = this.seen.get(key);
    if (s?.emb !== emb) {
      s = { emb, zero: this.classes.map(w => fit(w, emb)), near: this.#nearest(emb, key, this.examples) };
      if (key !== undefined) this.seen.set(key, s);
    }
    return answer(s.zero, s.near);
  }
}
