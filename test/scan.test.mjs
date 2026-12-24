// node test/scan.test.mjs: reading a photo piece by piece
import assert from 'node:assert/strict';
import { pieces, spots } from '../src/ai/scan.js';

for (const [w, h, cols, rows] of [[1600, 1200, 7, 5], [1200, 1600, 5, 7], [900, 900, 5, 5], [4000, 500, 16, 5], [40, 30, 7, 5]]) {
  const grid = pieces(w, h), seen = new Set();
  assert.deepEqual([grid.cols, grid.rows], [cols, rows], `${w} × ${h}`);
  assert.equal(grid.list.length, (cols - 1) * (rows - 1));
  for (const [i, p] of grid.list.entries()) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= w + 1e-6 && p.y + p.h <= h + 1e-6, 'a piece reaches outside the photo');
    const before = grid.list[i - 1];
    if (before) assert.equal(Math.abs(p.c - before.c) + Math.abs(p.r - before.r), 1, 'the frame jumps instead of gliding');
    for (const at of [0, 1, cols, cols + 1]) seen.add(p.r * cols + p.c + at);
  }
  assert.equal(seen.size, cols * rows, 'a spot no piece looks at');
}

// Two pieces read, side by side: the spots they share get the average, the ones not read yet stay empty.
const grid = pieces(900, 900), half = spots(grid, [[1, 0], [0, 1]]);
assert.deepEqual(half.slice(0, 5), [[1, 0], [.5, .5], [0, 1], null, null]);
assert.deepEqual(half.slice(10), Array(15).fill(null));
// Litter in one corner stays there.
const all = spots(grid, grid.list.map(p => (p.c < 2 && p.r < 2 ? [0, 1] : [1, 0])));
assert.equal(all[0][1], 1);
assert.equal(all[24][1], 0);
assert.ok(all.every(p => Math.abs(p[0] + p[1] - 1) < 1e-9));
console.log('scan: ok');
