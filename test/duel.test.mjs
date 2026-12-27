// node test/duel.test.mjs: the photos of "You or the AI?" are six of each category, with their authors, and as hard for the AI as all 405
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { predict } from '../src/ai/predict.js';

const at = f => new URL(`../${f}`, import.meta.url), read = f => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const photos = read('src/duel/photos.json'), classes = read('src/ai/classes.json'), sorted = read('scripts/measure-ai.json'), { all } = read('src/ai/measured.json'), TEXT = read('src/ai/text-embeds-web.json');

assert.deepEqual(photos.map(p => p.from), read('scripts/duel.json').map(p => p.from), 'scripts/duel.json has changed: run scripts/duel.mjs');
for (const { id } of classes) assert.equal(photos.filter(p => p.is === id).length, 6, `six photos of "${id}"`);
for (const p of photos) {
  assert.ok(sorted[p.is].some(id => id.endsWith(`/${p.id}`)), `${p.id} is one of the measured photos of "${p.is}"`);
  assert.ok(p.title && p.by && /^https:\/\/(www\.)?flickr\.com\/photos\//.test(p.from), `${p.id}: its licence asks for title, author and link`);
  assert.ok(p.what.length === 2 && p.what.every(w => w && !/[.;]$/.test(w)), `${p.id}: what it shows, in both languages`);
  assert.ok(fs.statSync(at(`src/duel/${p.id}.webp`)).size < 2e5, `${p.id} is there, and small`);
  assert.equal(p.emb.length, 512);
}
assert.equal(fs.readdirSync(at('src/duel')).length, photos.length + 2, 'nothing in src/duel that nobody needs');

const right = photos.filter(p => classes[predict(p.emb, TEXT.classes).k].id === p.is).length, usual = all.right / all.photos;
assert.ok(Math.abs(right / photos.length - usual) < .06, `the AI is right on ${right} of the ${photos.length}, but on ${Math.round(usual * 100)}% of all: other photos (scripts/duel.json) would be fairer`);

console.log('duel: ok');
