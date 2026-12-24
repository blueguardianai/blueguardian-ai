// BlueVision AI scoring. Runs in the renderer and in node (tests).
// CLIP zero-shot logits + a cache of student-verified photos (Tip-Adapter,
// Zhang et al. 2022): every correction pulls similar photos toward its label
// instantly, no retraining needed.

// ponytail: fixed ALPHA/BETA tuned on a handful of photos; fit them on a
// validation split once the class has a few hundred verified photos.
const ALPHA = 6;  // how much one verified example can move the logits
const BETA = 10;  // how fast its influence falls off with dissimilarity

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

const pull = (ex, emb) => ALPHA * Math.exp(-BETA * (1 - dot(ex.emb, emb)));
function answer(logits) {
  const probs = softmax(logits);
  return { k: probs.indexOf(Math.max(...probs)), probs };
}

// emb: normalized image embedding. classEmbeds: normalized text embedding per class.
// examples: [{ emb, k }] verified photos, k = class index.
export function predict(emb, classEmbeds, examples = []) {
  const logits = classEmbeds.map(w => 100 * dot(w, emb));
  for (const ex of examples) logits[ex.k] += pull(ex, emb);
  return answer(logits);
}

// The same answers as predict(), for a page that shows hundreds of photos. It remembers what the verified photos
// add to each photo's score, so a new label costs one comparison per photo instead of comparing every pair again.
export class Scorer {
  examples = new Map(); // key -> { emb, k }
  seen = new Map(); // key -> { emb, zero, sum }
  constructor(classEmbeds) { this.classes = classEmbeds; }

  // The verified photos as they are now: [key, emb, k] each. Works out what changed since the last call.
  sync(rows) {
    const now = new Map(rows.map(([key, emb, k]) => [key, { emb, k }]));
    const differs = (a, b) => !b || a.k !== b.k || a.emb !== b.emb;
    for (const [key, ex] of this.examples) if (differs(ex, now.get(key))) this.#apply(key, ex, -1);
    for (const [key, ex] of now) if (differs(ex, this.examples.get(key))) this.#apply(key, ex, 1);
    this.examples = now;
  }
  #apply(key, ex, sign) {
    for (const [other, s] of this.seen) if (other !== key) s.sum[ex.k] += sign * pull(ex, s.emb);
  }

  // With a key, a verified photo does not count as an example for itself.
  score(emb, key) {
    let s = this.seen.get(key);
    if (s?.emb !== emb) {
      s = { emb, zero: this.classes.map(w => 100 * dot(w, emb)), sum: this.classes.map(() => 0) };
      for (const [other, ex] of this.examples) if (other !== key) s.sum[ex.k] += pull(ex, emb);
      if (key !== undefined) this.seen.set(key, s);
    }
    return answer(s.zero.map((z, k) => z + s.sum[k]));
  }
}
