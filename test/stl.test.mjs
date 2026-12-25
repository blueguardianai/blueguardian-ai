// node test/stl.test.mjs: the 3D Innovation Lab's models, as the app draws them and a printer prints them
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROTOTYPES } from '../src/ideas-data.js';
import { PRINTER, LAYER, printed, readStl } from '../src/stl.js';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

// A binary STL out of triangles.
function stl(triangles) {
  const file = new DataView(new ArrayBuffer(84 + triangles.length * 50));
  file.setUint32(80, triangles.length, true);
  triangles.forEach((corners, i) => corners.flat().forEach((v, k) => file.setFloat32(96 + i * 50 + k * 4, v, true)));
  return file.buffer;
}
// A round can, 24 sides: its wall is smooth, its top flat, and the edge between them stays sharp.
const side = 24, ring = (k, z) => [10 + 5 * Math.cos(2 * Math.PI * k / side), 5 * Math.sin(2 * Math.PI * k / side), z];
const can = readStl(stl(Array.from({ length: side }, (_, k) => [
  [ring(k, 2), ring(k + 1, 2), ring(k + 1, 9)], [ring(k, 2), ring(k + 1, 9), ring(k, 9)],
  [ring(k, 9), ring(k + 1, 9), [10, 0, 9]], [ring(k + 1, 2), ring(k, 2), [10, 0, 2]]]).flat()));
[10, 10, 7].forEach((v, i) => near(can.size[i], v, 1e-5, 'the size of the can'));
near(can.around, 5, 1e-5, 'how far it reaches');
for (let i = 0; i < can.corners; i++) {
  const [x, y, z] = can.at.subarray(i * 3, i * 3 + 3), [dx, dy, dz] = can.dir.subarray(i * 3, i * 3 + 3);
  assert.ok(z > -1e-5 && z < 7 + 1e-5, 'it stands on the floor');
  if (Math.abs(dz) > .5) near(Math.abs(dz), 1, 1e-6, 'the top and the bottom are flat');
  else near(dx * x / 5 + dy * y / 5, 1, 1e-4, 'the wall faces straight out');
}
assert.throws(() => readStl(new ArrayBuffer(200)), /whole/);

assert.deepEqual(printed([100, 50, 40]), { scale: 1, size: [100, 50, 40], layers: 200 });
assert.deepEqual(printed([100, 440, 100]), { scale: .5, size: [50, 220, 50], layers: 250 });

for (const { id } of PROTOTYPES) {
  const model = readStl(new Uint8Array(fs.readFileSync(new URL(`../src/lab/${id}.stl`, import.meta.url))).buffer), print = printed(model.size);
  assert.ok(print.size.every((v, i) => v <= PRINTER[i] + 1e-9) && print.layers * LAYER <= PRINTER[2] + LAYER, `${id} fits the printer`);
  for (let i = 0; i < model.dir.length; i += 3) near(Math.hypot(...model.dir.subarray(i, i + 3)), 1, 1e-5, `${id}: a direction`);
  // A solid without holes: along every edge one triangle goes one way and its neighbour the other way.
  const edges = new Map(), at = i => model.at.subarray(i * 3, i * 3 + 3).map(v => Math.round(v * 200)).join();
  for (let i = 0; i < model.corners; i += 3) for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]].map(([a, b]) => [at(a), at(b)])) {
    if (a === b) continue;
    const [key, way] = a < b ? [a + ' ' + b, 1] : [b + ' ' + a, -1];
    edges.set(key, (edges.get(key) ?? 0) + way);
  }
  const open = [...edges.values()].filter(Boolean).length;
  assert.equal(open, 0, `${id}: ${open} of ${edges.size} edges are open`);
}
console.log('stl: ok');
