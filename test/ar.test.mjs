// node test/ar.test.mjs: the files that put a 3D Lab model on a real table, through a phone's camera
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crc32 } from 'node:zlib';
import { PROTOTYPES } from '../src/ideas-data.js';
import { printed, readStl } from '../src/stl.js';
import { glb, light, mesh, usdz } from '../scripts/ar.mjs';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

// The style sheet's colours as light: white, black, and the red, green and blue of a screen.
assert.deepEqual([light(1, 0, 0), light(0, 0, 0)], [[1, 1, 1], [0, 0, 0]]);
[[.62796, .25768, 29.23], [.86644, .29483, 142.5], [.45201, .31321, 264.05]].forEach((c, i) => light(...c).forEach((v, k) => near(v, +(i === k), .003, `colour ${i}`)));

const color = light(.52, .18, 258);
for (const { id, name: [, name] } of PROTOTYPES) {
  const model = readStl(new Uint8Array(fs.readFileSync(new URL(`../src/lab/${id}.stl`, import.meta.url))).buffer), { scale, size: [wide, deep, tall] } = printed(model.size);
  const m = mesh(model, scale), { points, normals, index, low, high } = m;
  // As big as the print, in metres, standing on the table with its middle where you put it.
  [wide, tall, deep].forEach((v, i) => near((high[i] - low[i]) * 1000, v, .02, `${id}: a side`));
  [low[1], low[0] + high[0], low[2] + high[2]].forEach(v => near(v, 0, 2e-5, `${id}: where it stands`));
  normals.forEach(n => near(Math.hypot(...n), 1, 1e-4, `${id}: a direction`));
  // Not mirrored and not inside out: seen from outside, every side goes round the same way, so the volume is above zero.
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => points[index[i + k]]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  const inFile = model.at.reduce((sum, _, i) => { // the same in the file for the printer
    if (i % 9) return sum;
    const [a, b, c, d, e, f, g, h, k] = model.at.subarray(i, i + 9);
    return sum + (a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g)) / 6;
  }, 0) * (scale / 1000) ** 3;
  near(volume / inFile, 1, .01, `${id}: its volume`);

  // Android's file: its parts lie inside of it, and there are as many numbers as it says.
  const a = glb(m, name, color), long = a.readUInt32LE(12), scene = JSON.parse(a.toString('utf8', 20, 20 + long)), rest = 28 + long;
  assert.deepEqual([a.toString('latin1', 0, 4), a.readUInt32LE(4), a.readUInt32LE(8), a.length % 4], ['glTF', 2, a.length, 0], id);
  assert.equal(a.readUInt32LE(20 + long), a.length - rest);
  assert.deepEqual(scene.accessors.map(x => x.count), [points.length, points.length, index.length]);
  scene.bufferViews.forEach((v, i) => {
    const bytes = i < 2 ? 12 : scene.accessors[2].componentType === 5123 ? 2 : 4;
    assert.ok(v.byteOffset % 4 === 0 && v.byteLength === scene.accessors[i].count * bytes && rest + v.byteOffset + v.byteLength <= a.length, `${id}: part ${i}`);
  });
  near(a.readFloatLE(rest + 4), points[0][1], 1e-7, `${id}: the first corner`);

  // The iPhone's: a zip with one file in it, not compressed and at a multiple of 64 bytes.
  const u = usdz(m, name, color), end = u.length - 22, at = u.readUInt32LE(end + 16), bytes = u.readUInt32LE(18), from = 30 + u.readUInt16LE(26) + u.readUInt16LE(28);
  assert.deepEqual([u.readUInt32LE(0), u.readUInt32LE(at), u.readUInt32LE(end)], [0x04034b50, 0x02014b50, 0x06054b50], id);
  assert.deepEqual([u.readUInt16LE(8), from % 64, from + bytes, at + u.readUInt32LE(end + 12)], [0, 0, at, end], id);
  const file = u.subarray(from, at), text = file.toString(), list = what => text.match(new RegExp(`\\b${what} = \\[(.*)\\]`))[1];
  assert.equal(crc32(file), u.readUInt32LE(14));
  assert.deepEqual([text.startsWith('#usda 1.0'), list('point3f\\[\\] points').split('), (').length, list('normals').split('), (').length, list('faceVertexIndices').split(',').length, list('faceVertexCounts').split(',').length],
    [true, points.length, points.length, index.length, index.length / 3], id);
  assert.ok(!/NaN|Infinity|e-|undefined/.test(text), id);
}
console.log('ar: ok');
