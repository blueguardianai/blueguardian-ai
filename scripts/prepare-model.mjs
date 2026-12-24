// Prepares the AI the website ships:
//   models/vision-web.onnx           CLIP's image half, small enough for a browser. Downloaded, not in git.
//   src/ai/text-embeds-web.json      the descriptions of src/ai/classes.json as numbers. In git; made again only when a description changed.
// The numbers come from CLIP's full-size text half: the small one costs the AI 4 to 9 points of accuracy (scripts/measure-ai.mjs).
import { AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, env } from '@huggingface/transformers';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MODEL = 'Xenova/clip-vit-base-patch32';
const root = path.resolve(import.meta.dirname, '..');
const classes = JSON.parse(fs.readFileSync(path.join(root, 'src/ai/classes.json'), 'utf8'));
const photo = list => list.map(s => 'a photo of ' + s);
// Neither a beach nor litter: the live camera and the quick check say "something else" when these fit better than the four categories.
const NOTHING = ['a person', 'a face', 'a group of people', 'a hand', 'a room in a house', 'a classroom with desks and chairs',
  'a computer screen or a phone', 'a page with text', 'a plate of food', 'an animal', 'a car on a street', 'a building in a city',
  'green plants and flowers', 'a toy', 'clothes', 'a wall or a ceiling', 'a dark blurry picture', 'a sports match', 'a logo or a drawing',
  'a machine or a tool', 'jewellery', 'a painting', 'shelves in a shop', 'a ship or a boat'];
// Person check before sharing (app.js personScore): the person descriptions' share of both lists.
const PERSON = ['a person', 'people', 'a child', 'children playing', 'a face', 'people on a beach', 'a hand'];
const SCENE = ['a beach', 'an empty beach', 'litter', 'plastic waste', 'the sea', 'sand', 'rocks', 'seaweed', 'a bottle'];
const texts = {
  classes: classes.map(c => photo(c.prompts.map(([en]) => en))),
  nothing: photo(NOTHING),
  person: [...photo(PERSON), 'a selfie'],
  scene: [...photo(SCENE), 'an illustration'],
};

const file = path.join(root, 'src/ai/text-embeds-web.json');
const made = createHash('sha1').update(JSON.stringify(texts)).digest('hex');
if (JSON.parse(fs.readFileSync(file, 'utf8')).made === made) console.log('OK: the descriptions have not changed');
else {
  const tok = await AutoTokenizer.from_pretrained(MODEL);
  const text = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' });
  const embed = async list => (await text(tok(list, { padding: true, truncation: true }))).text_embeds.tolist()
    .map(row => { const n = Math.hypot(...row); return row.map(x => +(x / n).toFixed(3)); });
  const out = { model: MODEL, made, classes: [] };
  for (const list of texts.classes) out.classes.push(await embed(list));
  for (const k of ['nothing', 'person', 'scene']) out[k] = await embed(texts[k]);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`OK: ${texts.classes.flat().length} descriptions -> src/ai/text-embeds-web.json`);
}

await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'q8' }); // into the library's cache
fs.mkdirSync(path.join(root, 'models'), { recursive: true });
fs.copyFileSync(path.join(env.cacheDir, MODEL, 'onnx', 'vision_model_quantized.onnx'), path.join(root, 'models/vision-web.onnx'));
console.log('OK: models/vision-web.onnx');
