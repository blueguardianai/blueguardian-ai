// How often is BlueVision AI right? Counts on 405 public photos (Open Images, CC BY 2.0) listed in measure-ai.json.
// Each was sorted into one of the four categories by looking at it, before the AI's answer was known.
// 60 of them ("unseen") played no part in choosing the descriptions of src/ai/classes.json: theirs is the number to quote.
// The photos (130 MB) go to models/test-photos, not into git. Nothing is trained on them.
// The result goes to src/ai/measured.json, which the app shows, and into both READMEs by hand.
//   npm run prepare-model && npm run measure-ai
import * as ort from 'onnxruntime-web';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { predict } from '../src/ai/predict.js';

const root = path.resolve(import.meta.dirname, '..'), read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const list = read('scripts/measure-ai.json'), classes = read('src/ai/classes.json'), TEXT = read('src/ai/text-embeds-web.json');
const dir = path.join(root, 'models/test-photos');
fs.mkdirSync(dir, { recursive: true });

async function photo(id) { // "train/0123456789abcdef"
  const file = path.join(dir, path.basename(id) + '.jpg');
  if (!fs.existsSync(file)) {
    const res = await fetch(`https://open-images-dataset.s3.amazonaws.com/${id}.jpg`);
    if (!res.ok) throw new Error(`${id}: ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}
// The same preparation as src/ai/worker.js. Of sharp's ways to scale, this one comes closest to a browser's.
const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711], SIZE = 224, n = SIZE * SIZE;
async function pixels(file) {
  const d = await sharp(file).rotate().toColourspace('srgb').removeAlpha().resize(SIZE, SIZE, { fit: 'cover', kernel: 'linear', fastShrinkOnLoad: false }).raw().toBuffer();
  return Float32Array.from({ length: 3 * n }, (_, j) => (d[(j % n) * 3 + Math.floor(j / n)] / 255 - MEAN[Math.floor(j / n)]) / STD[Math.floor(j / n)]);
}
const session = await ort.InferenceSession.create(fs.readFileSync(path.join(root, 'models/vision-web.onnx')));
async function embed(file) {
  const { image_embeds } = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', await pixels(file), [1, 3, SIZE, SIZE]) });
  const size = Math.hypot(...image_embeds.data);
  return Array.from(image_embeds.data, x => x / size);
}

const unseen = new Set(list.unseen), litter = k => ['plastic', 'other'].includes(classes[k].id);
const table = classes.map(() => classes.map(() => 0)), sum = { all: [0, 0, 0], unseen: [0, 0, 0] };
for (const [k, c] of classes.entries()) for (const id of list[c.id]) {
  const got = predict(await embed(await photo(id)), TEXT.classes).k;
  table[k][got]++;
  for (const s of [sum.all, unseen.has(id) && sum.unseen]) if (s) { s[0]++; s[1] += got === k; s[2] += litter(got) === litter(k); }
}
const pad = s => String(s).padEnd(10);
console.log(pad('is \\ says') + classes.map(c => pad(c.id)).join('') + 'right');
table.forEach((row, k) => console.log(pad(classes[k].id) + row.map(pad).join('') + Math.round((row[k] / row.reduce((a, b) => a + b)) * 100) + '%'));
fs.writeFileSync(path.join(root, 'src/ai/measured.json'), JSON.stringify({ made: TEXT.made, table,
  ...Object.fromEntries(Object.entries(sum).map(([name, [photos, right, seen]]) => [name, { photos, right, litter: seen }])) }) + '\n');
for (const [name, [photos, right, seen]] of Object.entries(sum)) console.log(`${name}: ${right} of ${photos} in the right category, ${seen} of ${photos} right about litter or no litter`);
