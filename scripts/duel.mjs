// The photos of "You or the AI?" (src/duel.js): 24 of the 405 of scripts/measure-ai.json, listed in duel.json with what
// each shows and who took it (Open Images, CC BY 2.0). Six of each category, and the AI is right on them as often as on all 405
// (test/duel.test.mjs). Each is cut to 4:3 and made smaller, then the app's own AI reads it: src/duel/<id>.webp, and its numbers
// in photos.json. By hand, after changing duel.json or the AI's image half (npm run check says when they no longer agree):
//   npm run build:web && node scripts/duel.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { inApp, start } from './chrome.mjs';
import { predict } from '../src/ai/predict.js';

const OUT = 'src/duel/', read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const sorted = read('scripts/measure-ai.json'), classes = read('src/ai/classes.json'), TEXT = read('src/ai/text-embeds-web.json');
const chrome = await start({ port: 8823, debug: 9363 }), page = await chrome.openTab({ width: 1280 }), { app, until } = inApp(page), photos = [];
await page.send('Page.navigate', { url: `${chrome.origin}/app/` });
await until('the app', `$('#welcome')?.open`);
fs.mkdirSync(OUT, { recursive: true });
for (const { id, what, title, by, from, cut: [x, y] = [.5, .5] } of read('scripts/duel.json')) {
  const name = path.basename(id), is = classes.find(c => sorted[c.id].includes(id)).id, here = `models/test-photos/${name}.jpg`;
  const file = fs.existsSync(here) ? here : Buffer.from(await (await fetch(`https://open-images-dataset.s3.amazonaws.com/${id}.jpg`)).arrayBuffer());
  const photo = sharp(file), { width, height } = await photo.metadata(), w = Math.min(width, Math.round(height / .75)), h = Math.min(height, Math.round(width * .75));
  const small = await photo.extract({ left: Math.round((width - w) * x), top: Math.round((height - h) * y), width: w, height: h })
    .resize(880, 660, { withoutEnlargement: true }).webp({ quality: 64, effort: 6 }).toBuffer();
  fs.writeFileSync(`${OUT}${name}.webp`, small);
  const emb = await app(`Array.from(await api.embed(new Blob([Uint8Array.from(atob('${small.toString('base64')}'), c => c.charCodeAt(0))])), x => Math.round(x * 1e4) / 1e4)`);
  const { k, probs } = predict(emb, TEXT.classes);
  console.log(`${name} ${is.padEnd(8)}${classes[k].id === is ? '' : `the AI says ${classes[k].id}, `}${Math.round(probs[k] * 100)}%, ${Math.round(small.length / 1e3)} KB`);
  photos.push({ id: name, is, what, title, by, from, emb });
}
await chrome.stop();
fs.writeFileSync(`${OUT}photos.json`, `[\n${photos.map(p => JSON.stringify(p)).join(',\n')}\n]\n`);
fs.writeFileSync(`${OUT}CREDITS.txt`, `Photos of "You or the AI?", all from Open Images (Flickr), CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/):
${photos.map(p => `${p.id}  "${p.title}" by ${p.by}, ${p.from}`).join('\n')}\nCut to 4:3 and made smaller. What they show, and the list itself: scripts/duel.json.\n`);
