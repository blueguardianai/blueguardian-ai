// Reads a 3D Innovation Lab model (src/lab/<id>.stl) for model.js. No DOM here: test/stl.test.mjs runs it in Node.

export const PRINTER = [220, 220, 250], LAYER = .2; // a common school printer: what fits in it, and how thick a layer is, in millimetres

// How much of its full size a model can have in that printer, how big it is then, and in how many layers it is made.
export function printed(size) {
  const scale = Math.min(1, ...size.map((v, i) => PRINTER[i] / v)); // 1: it fits as it is
  return { scale, size: size.map(v => v * scale), layers: Math.round(size[2] * scale / LAYER) };
}

// Where a printer's nozzle goes: at each of so many heights a round over the places where the surface of a model is, as x, y, x, y…
export function rounds({ at, corners, size: [, , tall] }, heights = 60, most = 48) {
  const all = Array.from({ length: heights }, () => []);
  for (let i = 0; i < corners * 3; i += 9) {
    const low = Math.min(at[i + 2], at[i + 5], at[i + 8]), high = Math.max(at[i + 2], at[i + 5], at[i + 8]);
    for (let h = Math.max(0, Math.ceil(low / tall * heights - .5)); h < heights && (h + .5) / heights * tall <= high; h++) {
      const z = (h + .5) / heights * tall;
      let x = 0, y = 0, n = 0;
      for (const [a, b] of [[i, i + 3], [i + 3, i + 6], [i + 6, i]]) { // the edges it cuts at that height
        const from = at[a + 2] - z, to = at[b + 2] - z;
        if (from * to > 0 || from === to) continue;
        const k = from / (from - to);
        x += at[a] + (at[b] - at[a]) * k; y += at[a + 1] + (at[b + 1] - at[a + 1]) * k; n++;
      }
      if (n) all[h].push([x / n, y / n]);
    }
  }
  return all.map(points => {
    const middle = [0, 1].map(k => points.reduce((sum, p) => sum + p[k], 0) / points.length), way = p => Math.atan2(p[1] - middle[1], p[0] - middle[0]);
    const round = points.sort((a, b) => way(a) - way(b)), step = Math.max(1, round.length / most);
    return Array.from({ length: Math.floor(round.length / step) }, (_, i) => round[Math.floor(i * step)]);
  });
}

// A binary STL: 80 bytes, the number of triangles, then for each the way it faces, its three corners and two spare bytes.
// Gives back every corner (`at`, with the model standing in the middle of the floor), which way the surface faces there
// (`dir`: the same for all triangles that meet on a round surface, so it looks round, but not across an edge), how big the
// model is, and how far from its middle it reaches while it turns (`around`).
export function readStl(buffer) {
  const file = new DataView(buffer), corners = file.getUint32(80, true) * 3;
  if (buffer.byteLength !== 84 + corners / 3 * 50) throw new Error('not a whole STL file');
  const at = new Float32Array(corners * 3), dir = new Float32Array(corners * 3), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < at.length; i++) {
    const v = at[i] = file.getFloat32(96 + Math.floor(i / 9) * 50 + i % 9 * 4, true), k = i % 3;
    if (v < low[k]) low[k] = v;
    if (v > high[k]) high[k] = v;
  }
  const size = high.map((v, k) => v - low[k]), middle = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2]], longest = Math.max(...size);
  let around = 0;
  for (let i = 0; i < at.length; i++) at[i] -= middle[i % 3];
  for (let i = 0; i < at.length; i += 3) around = Math.max(around, Math.hypot(at[i], at[i + 1]));

  // Which way each triangle faces, and how wide it is at each of its corners.
  const face = new Float32Array(corners), wide = new Float32Array(corners);
  for (let i = 0; i < corners; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [k, (k + 1) % 3, (k + 2) % 3].map(j => (i + j) * 3);
      const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, n = Math.hypot(x, y, z);
      wide[i + k] = Math.atan2(n, ux * vx + uy * vy + uz * vz);
      if (!k && n) { face[i] = x / n; face[i + 1] = y / n; face[i + 2] = z / n; }
    }
  }
  // Corners at the same place, as chains: `last` has one of them, `next` leads to the others.
  const last = new Map(), next = new Int32Array(corners).fill(-1), step = v => Math.round(v / longest * 65535) + 32768;
  const place = i => (step(at[i * 3]) * 131072 + step(at[i * 3 + 1])) * 131072 + step(at[i * 3 + 2]);
  for (let i = 0; i < corners; i++) {
    const p = place(i);
    next[i] = last.get(p) ?? -1;
    last.set(p, i);
  }
  for (let i = 0; i < corners; i++) {
    const f = i - i % 3, [fx, fy, fz] = face.subarray(f, f + 3);
    let x = 0, y = 0, z = 0;
    for (let j = last.get(place(i)); j >= 0; j = next[j]) {
      const g = j - j % 3;
      if (face[g] * fx + face[g + 1] * fy + face[g + 2] * fz < .8) continue; // more than 37° apart: an edge
      x += face[g] * wide[j]; y += face[g + 1] * wide[j]; z += face[g + 2] * wide[j];
    }
    const n = Math.hypot(x, y, z);
    dir.set(n ? [x / n, y / n, z / n] : [0, 0, 1], i * 3);
  }
  return { corners, at, dir, size, around };
}
