// node test/eyes.test.mjs: the maps' pins and the AI's four categories look different to every eye, and on a black-and-white printer
import assert from 'node:assert/strict';
import fs from 'node:fs';

// What is left of a colour for people without the cones for red, green or blue (as Chrome's developer tools show it), and in grey
const EYES = {
  usual: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  'no red': [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]],
  'no green': [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.01182, .04294, .968881]],
  'no blue': [[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .3039]],
  grey: Array(3).fill([.2126, .7152, .0722]),
};
const by = (rows, c) => rows.map(row => row.reduce((sum, v, i) => sum + v * c[i], 0)), clip = v => Math.min(1, Math.max(0, v));
const light = ([L, C, h]) => { // OKLCH as a screen's red, green and blue
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  return by([[4.0767416621, -3.3077115913, .2309699292], [-1.2684380046, 2.6097574011, -.3413193965], [-.0041960863, -.7034186147, 1.707614701]],
    [L + .3963377774 * a + .2158037573 * b, L - .1055613458 * a - .0638541728 * b, L - .0894841775 * a - 1.291485548 * b].map(v => v ** 3)).map(clip);
};
const lab = c => by([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]],
  by([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]], c).map(Math.cbrt));
const far = (a, b, eye) => { // 100 is from black to white
  const [p, q] = [a, b].map(c => lab(by(EYES[eye], light(c)).map(clip)));
  return 100 * Math.hypot(...p.map((v, i) => v - q[i]));
};
assert.ok(Math.abs(far([1, 0, 0], [0, 0, 0], 'usual') - 100) < .1 && far([.62, .2, 29], [.62, .2, 142], 'no green') < far([.62, .2, 29], [.62, .2, 142], 'usual') / 2, 'red and green are alike without green');

const apart = (colours, eyes, pairs = colours.flatMap((a, i) => colours.slice(i + 1).map(b => [a, b]))) => {
  for (const eye of eyes) for (const [[one, a], [two, b]] of pairs) assert.ok(far(a, b, eye) >= (eye === 'usual' ? 15 : 8), `${one} and ${two} look alike (${eye}): ${far(a, b, eye).toFixed(1)}`);
};
const numbers = colour => colour.match(/[\d.]+/g).map(Number), css = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const token = name => css.match(new RegExp(`--${name}:\\s*light-dark\\((oklch\\([^)]+\\)),\\s*(oklch\\([^)]+\\))\\)`)).slice(1).map(numbers); // in the light theme and in the dark one

for (const theme of [0, 1]) {
  const [good, warm, bad, none] = ['pin-good', 'pin-warm', 'pin-bad', 'accent'].map(name => [name, token(name)[theme]]);
  apart([good, warm, bad], Object.keys(EYES));
  apart([good, warm, bad, none], ['usual', 'no red', 'no green', 'no blue']);
  assert.ok(good[1][0] > warm[1][0] && warm[1][0] > bad[1][0], 'the darker, the more litter');
}

// The categories: always with their names and in this order, so in grey only neighbours have to differ
const kinds = JSON.parse(fs.readFileSync(new URL('../src/ai/classes.json', import.meta.url))).map(c => [c.id, numbers(c.color)]);
apart(kinds, ['usual', 'no red', 'no green', 'no blue']);
apart(kinds, ['grey'], kinds.slice(1).map((kind, i) => [kinds[i], kind]));
console.log('eyes: ok');
