// node test/exif.test.mjs: when and where a photo was taken
import assert from 'node:assert/strict';
import { exif } from './exif-photo.mjs';
import { taken } from '../src/exif.js';

const start = new Uint8Array([0xff, 0xd8]), rest = new Uint8Array(5000).fill(0x45); // a photo full of the letter E
const photo = (...parts) => new Blob([start, ...parts, rest]);
const near = (got, want, what) => {
  assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), what);
  for (const k in want) typeof want[k] === 'number' ? assert.ok(Math.abs(got[k] - want[k]) < 1e-6, `${what}: ${k} is ${got[k]}`) : assert.equal(got[k], want[k], what);
};
const here = { lat: 37.9034278, lon: 23.715 }, then = { date: '2026-06-12T10:32' }, none = [[0, 0], [0, 0], [0, 0]], zero = [[0, 1], [0, 1], [0, 1]];

near(await taken(photo(exif())), { ...then, ...here }, 'a JPEG');
near(await taken(photo(exif({ little: false }))), { ...then, ...here }, 'the other order of bytes');
near(await taken(photo('infe\0\0Exif\0\0\0\0\x15infe', new Uint8Array(3e6), exif())), { ...then, ...here }, 'a HEIC: a list of its parts first, the data deep inside');
near(await taken(photo(exif({ ns: 'S', ew: 'W' }))), { ...then, lat: -here.lat, lon: -here.lon }, 'south and west');
near(await taken(photo(exif({ lat: [[37, 1], [5420567, 100000], [0, 0]], lon: [[23, 1], [429, 10], [0, 0]] }))), { ...then, ...here }, 'minutes with decimals');
near(await taken(photo(exif({ lat: none, lon: none }))), then, 'the phone has taken the place out (0/0)');
near(await taken(photo(exif({ lat: zero, lon: zero }))), then, 'the phone has taken the place out (0)');
near(await taken(photo(exif({ lat: [[137, 1], [0, 1], [0, 1]] }))), then, 'a place that is not on Earth');
for (const date of ['0000:00:00 00:00:00', '    :  :     :  :  ', '2026:13:45 10:32:05', '1980:01:01 00:00:00', '2999:01:01 00:00:00']) near(await taken(photo(exif({ date }))), here, `the date "${date}"`);
near(await taken(photo()), {}, 'nothing inside');
near(await taken(new Blob([])), {}, 'an empty file');
near(await taken(new Blob([start, exif().slice(0, 100)])), then, 'cut off in the middle');
near(await taken(new Blob([start, exif().slice(0, 20)])), {}, 'cut off at once');

console.log('exif: ok');
