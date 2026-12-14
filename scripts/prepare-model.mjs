// Downloads the CLIP model once and produces what the website ships:
//   models/vision-web.onnx + src/ai/text-embeds-web.json   small model, run in the browser
// The text-embeds file holds one averaged text embedding per class (from the classes.json prompts).
// Re-run after editing the prompts in src/ai/classes.json.
import { AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, env } from '@huggingface/transformers';
import fs from 'node:fs';
import path from 'node:path';

const TARGETS = [
  { model: 'Xenova/clip-vit-base-patch32', dtype: 'q8', onnx: 'vision-web.onnx', embeds: 'text-embeds-web.json' },
];
const root = path.resolve(import.meta.dirname, '..');
const norm = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
const classes = JSON.parse(fs.readFileSync(path.join(root, 'src/ai/classes.json'), 'utf8'));
// Person check before sharing (app.js personScore): each prompt is its own class in a softmax over both lists;
// the person prompts' share is the score. Tested on beach photos with and without people: 0.3 separates them.
const PEOPLE = {
  person: ['a photo of a person', 'a photo of people', 'a photo of a child', 'a photo of children playing', 'a photo of a face', 'a selfie',
    'a photo of people on a beach', 'a photo of a hand'],
  scene: ['a photo of a beach', 'a photo of an empty beach', 'a photo of litter', 'a photo of plastic waste', 'a photo of the sea',
    'a photo of sand', 'a photo of rocks', 'a photo of seaweed', 'a photo of a bottle', 'an illustration'],
};
fs.mkdirSync(path.join(root, 'models'), { recursive: true });

for (const { model, dtype, onnx, embeds } of TARGETS) {
  const tok = await AutoTokenizer.from_pretrained(model);
  const text = await CLIPTextModelWithProjection.from_pretrained(model, { dtype });
  const embed = async prompts => { // one averaged, normalized text embedding for a set of prompts
    const { text_embeds } = await text(tok(prompts, { padding: true, truncation: true }));
    const rows = text_embeds.tolist().map(norm);
    return norm(rows[0].map((_, i) => rows.reduce((s, r) => s + r[i], 0))).map(x => +x.toFixed(6));
  };
  const out = [];
  for (const c of classes) out.push(await embed(c.prompts));
  const one = async prompts => (await text(tok(prompts, { padding: true, truncation: true }))).text_embeds.tolist().map(r => norm(r).map(x => +x.toFixed(5)));
  const people = { person: await one(PEOPLE.person), scene: await one(PEOPLE.scene) };
  fs.writeFileSync(path.join(root, 'src/ai', embeds), JSON.stringify({ model, dtype, classes: out, people }));

  // Same file transformers.js downloaded into its cache.
  const suffix = { q8: '_quantized', fp16: '_fp16', fp32: '' }[dtype];
  await CLIPVisionModelWithProjection.from_pretrained(model, { dtype }); // ensure cached
  fs.copyFileSync(path.join(env.cacheDir, model, 'onnx', `vision_model${suffix}.onnx`), path.join(root, 'models', onnx));
  console.log(`OK: ${model} (${dtype}), ${classes.length} classes, ${out[0].length}-dim -> models/${onnx}`);
}
