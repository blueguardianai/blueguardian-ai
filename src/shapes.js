// The things on the Digital Twin's beach (shore.js), made of simple solids: every kind of litter that the app counts, the
// team's own devices from the 3D Lab, a satellite, trees and stones. No DOM here: test/twin.test.mjs runs it in Node.

// Always the same numbers between 0 and 1 for the same word: a beach looks the same every time it is opened.
export function dice(word) {
  let a = 2166136261;
  for (const c of String(word)) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let n = Math.imul(a ^ (a >>> 15), 1 | a);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- solids ----------

// A solid is a list of triangles { at: its corners, dir: which way the surface faces at each, paint: red, green, blue as
// amounts of light, and 1 if the colour comes from the piece itself }. Heights are z.
const sub = (a, b) => a.map((v, i) => v - b[i]), unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const color = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const paint = hex => [...color(hex), 0], OWN = [1, 1, 1, 1], own = part => [part, part, part, 1]; // OWN: painted in the piece's own colour
const face = (p, q, r, c, dir) => ({ at: [p, q, r], dir: dir ?? Array(3).fill(unit(cross(sub(q, p), sub(r, p)))), paint: c });
const quad = (p, q, r, s, c, n) => [face(p, q, r, c, n && [n[0], n[1], n[2]]), face(p, r, s, c, n && [n[0], n[2], n[3]])];

const circle = (k, sides) => [Math.cos(k / sides * 2 * Math.PI), Math.sin(k / sides * 2 * Math.PI)];
// A line of [radius, height] turned around once, with a colour for every part of it (the last one goes on).
export function lathe(line, paints, sides = 10) {
  return line.slice(1).flatMap(([r1, z1], i) => {
    const [r0, z0] = line[i], long = Math.hypot(r1 - r0, z1 - z0), c = paints[Math.min(i, paints.length - 1)];
    return Array.from({ length: sides }, (_, k) => {
      const a = circle(k, sides), b = circle(k + 1, sides), n = ([x, y]) => [x * (z1 - z0) / long, y * (z1 - z0) / long, (r0 - r1) / long], at = ([x, y], r, z) => [x * r, y * r, z];
      return quad(at(a, r0, z0), at(b, r0, z0), at(b, r1, z1), at(a, r1, z1), c, [n(a), n(b), n(b), n(a)]).filter((_, t) => (t ? r1 : r0) > 0);
    }).flat();
  });
}
// A box standing on 0, w wide, d deep and h high; `top` makes its upper end smaller or larger.
export function box([w, d, h], c, top = 1) {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * w / 2, y * d / 2]), low = p.map(q => [...q, 0]), high = p.map(q => [...q.map(v => v * top), h]);
  return [...quad(...high, c), ...quad(...[...low].reverse(), c), ...[0, 1, 2, 3].flatMap(i => quad(low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i], c))];
}
// A pipe along some points.
export function tube(points, r, paints, sides = 6) {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i], way = unit(sub(b, a)), side = unit(cross(way, Math.abs(way[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), up = cross(side, way);
    const round = k => { const [x, y] = circle(k, sides); return side.map((v, j) => v * x + up[j] * y); }, at = (p, n) => p.map((v, j) => v + n[j] * r);
    return Array.from({ length: sides }, (_, k) => { const n = round(k), m = round(k + 1); return quad(at(a, n), at(b, n), at(b, m), at(a, m), paints[i % paints.length], [n, n, m, m]); }).flat();
  });
}
// A sheet: at(u, v), both from 0 to 1, says where each of its points is. It is creased, so every triangle is flat.
const sheet = (at, [nu, nv], c) => Array.from({ length: nu * nv }, (_, i) => {
  const u = i % nu, v = Math.floor(i / nu), p = (a, b) => at((u + a) / nu, (v + b) / nv);
  return quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), c);
}).flat();
// A stone, a piece of foam, the crown of a tree: a ball of triangles that is not quite round. `rough`: how uneven it is.
export function lump(size, c, rough, roll, times = 1) {
  const g = (1 + Math.sqrt(5)) / 2, corners = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => corners[i]));
  const middle = (a, b) => unit(a.map((v, i) => v + b[i]));
  for (let i = 0; i < times; i++) faces = faces.flatMap(([a, b, d]) => { const [e, f, h] = [middle(a, b), middle(b, d), middle(d, a)]; return [[a, e, h], [e, b, f], [h, f, d], [e, f, h]]; });
  const far = new Map(), out = p => { const key = p.map(v => v.toFixed(3)).join(); if (!far.has(key)) far.set(key, 1 + (roll() - .5) * 2 * rough); return p.map((v, i) => v * far.get(key) * size[i]); };
  return faces.map(f => face(...f.map(out), c));
}

// Moving a solid. turn: around x, y or z (0, 1, 2) by so many degrees.
export const move = (solid, x, y, z = 0) => solid.map(f => ({ ...f, at: f.at.map(p => [p[0] + x, p[1] + y, p[2] + z]) }));
export function turn(solid, axis, degrees) {
  const a = degrees / 180 * Math.PI, c = Math.cos(a), s = Math.sin(a), [i, j] = [[1, 2], [2, 0], [0, 1]][axis];
  const by = p => { const q = [...p]; q[i] = p[i] * c - p[j] * s; q[j] = p[i] * s + p[j] * c; return q; };
  return solid.map(f => ({ ...f, at: f.at.map(by), dir: f.dir.map(by) }));
}
export const scale = (solid, by) => solid.map(f => ({ ...f, at: f.at.map(p => p.map(v => v * by)) }));
const lying = (solid, r) => move(turn(solid, 0, -90), 0, -Math.max(...solid.flatMap(f => f.at.map(p => p[2]))) / 2, r); // what stood lies on its side, r above the sand

// ---------- litter ----------

const WHITE = paint('#f7f8f5'), STEEL = paint('#c3c9d1'), DARK = paint('#3a3d42');
const roll = dice('BlueGuardian'), wavy = (x, y, by) => by * (Math.sin(x * 2.1 + y * 1.3) + Math.sin(y * 3.1 - x * .7 + 2) + Math.sin(x * 4.3 + y * 2.2 + 1) * .6);

// What a piece looks like, about ten times as large as it is, so that it can be seen on a beach of 100 m; and the colours
// such pieces come in. `any`: counted, but nobody noted what it was.
const LITTER = {
  butts: [lying(lathe([[0, 0], [.42, 0], [.42, 1.1], [.4, 2.3], [.36, 2.6], [0, 2.6]], [paint('#c98a45'), paint('#c98a45'), WHITE, paint('#77736e')], 8), .4), ['#ffffff']],
  pieces: [(() => { const p = [[-.9, -.5], [.3, -.9], [1.1, -.1], [.5, .8], [-.7, .6]], z = .35, low = p.map(q => [...q, 0]), high = p.map(([x, y]) => [x * .92, y * .92, z]);
    return [...[1, 2, 3].map(i => face(high[0], high[i], high[i + 1], OWN)), ...p.flatMap((_, i) => quad(low[i], low[(i + 1) % 5], high[(i + 1) % 5], high[i], own(.8)))]; })(), ['#2f80d8', '#e05a3a', '#37a268', '#f1f3f2', '#e9b52c', '#7b62c9']],
  foam: [move(lump([1.15, .95, .75], WHITE, .22, roll), 0, 0, .5), ['#ffffff']],
  string: [tube(Array.from({ length: 27 }, (_, i) => { const a = i * .62, r = 1.15 + .35 * Math.sin(i * 1.7); return [Math.cos(a) * r + i * .035, Math.sin(a) * r, .2 + .22 * (i % 3)]; }), .17, [OWN, own(.75)], 5), ['#1fa3a0', '#e8772e', '#3b78c9']],
  caps: [lathe([[.86, 0], [.92, .5], [.8, .68], [0, .68]], [own(.82), OWN], 12), ['#d93a35', '#2f6fd0', '#f4f5f3', '#2f9c5b', '#efb72a']],
  straws: [tube([[-2.6, 0, .24], [-1.8, 0, .24], [-1, 0, .24], [-.2, 0, .24], [.6, 0, .26], [1, .1, .34], [1.7, .55, .3], [2.4, 1, .26]], .22, [OWN, WHITE]), ['#e2477c', '#2f80d8', '#37a268', '#e8772e']],
  sheets: [sheet((u, v) => { const x = (u - .5) * 4.4, y = (v - .5) * 3.2; return [x + wavy(y, x, .12), y + wavy(x, y, .1), .38 + wavy(x, y, .16)]; }, [7, 5], paint('#c5dbe6')), ['#ffffff']],
  wrappers: [sheet((u, v) => { const x = (u - .5) * 3.6, y = (v - .5) * 2.3; return [x, y, .12 + .75 * Math.sin(u * Math.PI) ** .6 * Math.sin(v * Math.PI) ** .7 + wavy(x * 2, y * 2, .05)]; }, [7, 5], OWN), ['#e0483a', '#efb72a', '#2f80d8', '#7b62c9', '#37a268']],
  buds: [lying(lathe([[0, 0], [.3, .1], [.34, .4], [.24, .75], [.13, .75], [.13, 2.9], [.24, 2.9], [.34, 3.2], [.3, 3.5], [0, 3.6]], [WHITE, WHITE, WHITE, WHITE, OWN, WHITE], 7), .34), ['#79b7ee', '#f29ab5', '#f7f8f5']],
  bags: [[...move(lump([2, 1.6, .85], OWN, .2, roll), 0, 0, .62), ...[-.6, .6].flatMap(y => tube([[1.5, y - .35, .6], [2.5, y - .3, .7], [2.8, y, .6], [2.5, y + .3, .5], [1.5, y + .35, .6]], .13, [OWN], 4))], ['#f4f7f8', '#f4f7f8', '#8ecbe8', '#e9eef0']],
  bottles: [lying([...lathe([[0, .15], [.7, 0], [1.05, .3], [1, .9], [1.05, 1.5], [1.05, 2.9], [.98, 3.2], [.95, 3.7], [.42, 4.7], [.42, 5]], [...Array(4).fill(paint('#bfe3f1')), OWN, paint('#bfe3f1')], 12),
    ...lathe([[.42, 5], [.52, 5], [.52, 5.5], [0, 5.5]], [OWN], 10)], 1.05), ['#2f80d8', '#2f80d8', '#37a268', '#d93a35']],
  sticks: [lying(lathe([[0, 0], [.17, 0], [.17, 3.6], [0, 3.6]], [WHITE, OWN], 7), .2), ['#f7f8f5', '#f29ab5', '#79b7ee']],
  packs: [[...move(box([1.9, 2, .85], WHITE), 0, -.45), ...move(box([1.92, .9, .87], OWN), 0, 1), ...move(box([1.2, .9, .87], own(.9)), 0, -.5, .02)], ['#c9322d', '#2f6fd0', '#c9a24a']],
  glass: [lying(lathe([[0, 0], [.95, 0], [.95, 2.7], [.4, 3.7], [.36, 4.6], [.45, 4.6], [.45, 4.9], [0, 4.9]], [OWN], 12), .95), ['#3f8a55', '#8a5a2b', '#3f8a55']],
  cups: [lying(lathe([[0, 0], [.75, 0], [.88, 1], [1, 1.9], [1.06, 2.4], [1.18, 2.4], [1.18, 2.55], [.95, 2.55], [.7, .12], [0, .12]], [WHITE, WHITE, OWN, WHITE], 12), 1.05), ['#d93a35', '#8a5a2b', '#2f80d8']],
  paper: [sheet((u, v) => { const x = (u - .5) * 3, y = (v - .5) * 2.3; return [x, y, .42 + wavy(x * 1.4, y * 1.6, .17)]; }, [5, 4], paint('#fbfaf3')), ['#ffffff']],
  lighters: [[...move(box([.95, 1.9, .5], OWN), 0, -.3), ...move(box([.85, .5, .46], STEEL), 0, .9, .02), ...move(box([.4, .3, .5], DARK), .15, 1.2, .02)], ['#d93a35', '#efb72a', '#2f80d8', '#7b62c9']],
  cans: [lying(lathe([[0, .15], [.72, 0], [.95, .25], [.95, 2.45], [.74, 2.7], [.66, 2.7], [.66, 2.58], [0, 2.58]], [STEEL, STEEL, OWN, STEEL], 12), .95), ['#d2322d', '#2f6fd0', '#37a268', '#c3c9d1']],
  other: [move(lump([1.2, .9, .6], OWN, .28, roll), 0, 0, .4), ['#8d8a94', '#a08a72', '#6f7f8f']],
  any: [move(lump([1.15, .95, .65], OWN, .24, roll), 0, 0, .42), ['#7c8794', '#93a0ad', '#66717e']],
};
export const KINDS = Object.keys(LITTER);
export const litter = k => LITTER[k][0], colors = k => LITTER[k][1];

// ---------- the team's devices (lab3d/), with the colours of their pictures ----------

const SOLAR = paint('#182c62'), GREY = paint('#8c9096');
// The buoy with the sensors: it floats, so 0 is where the water stands.
export const buoy = scale([
  ...lathe([[0, -52], [16, -52], [22, -40], [66, -12], [80, 0]], [paint('#a8322a')], 24), ...lathe([[80, 0], [86, 4], [86, 13], [80, 17]], [WHITE], 24), ...lathe([[80, 17], [70, 28], [36, 33], [0, 33]], [paint('#db382e')], 24),
  ...move(box([64, 46, 34], WHITE), 0, 0, 32), ...move(box([44, 2, 22], paint('#8fb8d8')), 0, -23, 39), ...move(turn(box([78, 58, 4], SOLAR), 0, 18), 0, 4, 74),
  ...move(lathe([[2.6, 0], [2.6, 120]], [DARK], 6), 24, 16, 66), ...move(lump([7, 7, 7], paint('#ff8c1a'), 0, roll), 24, 16, 188),
], .078);
// The bin: where the litter goes after a clean-up. Its front looks at the sea.
export const bin = scale([...box([246, 104, 170], WHITE), ...[['#1f61d9', -82], ['#ffc71f', 0], ['#299952', 82]].flatMap(([c, x]) => [...move(box([80, 108, 9], paint(c)), x, 0, 170), ...move(box([60, 3, 22], paint(c)), x, -52, 135)]),
  ...[-82, 0, 82].flatMap(x => move(box(x < 0 ? [54, 12, 1] : [34, 34, 1], paint('#1b2433')), x, -6, 179)), ...move(box([66, 8, 50], paint('#40454d')), 0, -54, 57), ...move(box([54, 3, 40], paint('#15171c')), 0, -58, 62),
  ...[1, 3, 5, 6, 7, 8, 9, 11, 12, 13, 17].flatMap(i => move(box([4, 2, 4], paint('#ff3b2e')), -12 + 6 * (i % 5), -60, 88 - 6 * Math.floor(i / 5)))], .055);
// The station on the shore, with its probe on a cable.
export const station = scale([...lathe([[60, -8], [40, 20], [9, 20], [9, 270], [0, 270]], [GREY, GREY, STEEL], 14), ...move(box([110, 70, 80], paint('#fa851f')), 0, -45, 140), ...move(box([118, 78, 8], WHITE), 0, -45, 219),
  ...move(box([64, 3, 44], paint('#1b2433')), 0, -80, 158), ...move(turn(box([150, 100, 6], SOLAR), 0, 28), 0, 22, 282), ...tube([[0, 0, 236], [-110, 0, 236], [-110, 0, 328]], 3, [WHITE], 5),
  ...[0, 1, 2].flatMap(k => { const [x, y] = circle(k, 3); return [...tube([[-110, 0, 328], [-110 + 30 * x, 30 * y, 328]], 2.4, [WHITE], 4), ...move(lump([9, 9, 9], WHITE, 0, roll, 0), -110 + 30 * x, 30 * y, 328)]; })], .046);
// Copernicus looks at the sea from space.
export const satellite = [...move(box([3, 3, 4], paint('#e9c46a')), 0, 0, -2), ...move(box([3.1, 3.1, .5], WHITE), 0, 0, 1.6), ...[-1, 1].flatMap(s => [...move(box([7, 3, .25], paint('#2456b8')), s * 6, 0), ...move(box([1.4, .4, .4], STEEL), s * 2, 0, -.05)]),
  ...move(lathe([[.3, 0], [1.4, -1], [1.5, -1.1]], [WHITE], 12), 0, 0, -2)];

// ---------- what grows and lies there ----------

const GREEN = ['#6f8f4e', '#7f9d59', '#5f8145'].map(paint), BARK = paint('#7a5c40');
// A tamarisk, the tree of Greek beaches. `r`: dice, so that every one is another.
export function tree(r) {
  const lean = (r() - .5) * 3, high = 7 + r() * 2.5;
  return [...tube([[0, 0, -1.5], [lean * .3, .2, high * .4], [lean, 0, high]], .55, [BARK], 6), ...tube([[lean * .3, .2, high * .4], [lean - 2.4, .6, high]], .35, [BARK], 5),
    ...[[0, 0, 1.6, 4.2], [-2.8, .8, .4, 3.1], [2.7, -.6, .5, 3.3], [.4, 2, .2, 3]].flatMap(([x, y, z, s], i) => move(lump([s, s * .92, s * .68], GREEN[i % 3], .14, r), lean + x, y, high + z))];
}
export const stone = (r, size) => lump([size, size * (.7 + r() * .3), size * (.45 + r() * .2)], paint(['#9a9086', '#8a8279', '#aaa094'][Math.floor(r() * 3)]), .2, r);
export const grass = r => Array.from({ length: 6 }, (_, i) => { const a = i + r(), [x, y] = [Math.cos(a), Math.sin(a)], h = 1.6 + r() * 1.3;
  return face([x * .3 - y * .13, y * .3 + x * .13, -.3], [x * .3 + y * .13, y * .3 - x * .13, -.3], [x * (.6 + r()), y * (.6 + r()), h], paint(i % 2 ? '#93a557' : '#b3ad63')); });

// The corners of a solid one after the other, as WebGL takes them: place, direction and colour.
export const pack = solid => Float32Array.from(solid.flatMap(f => f.at.flatMap((p, i) => [...p, ...f.dir[i], ...f.paint])));
export const EACH = 10; // numbers for a corner

// ---------- the beach ----------

export const HALF = [50, 32], BASE = -10; // the block of the shore: 100 m of it, 64 m from the sea to the dune; and its bottom
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export const shoreline = x => 2.4 * Math.sin(x * .05 + .6) + 1.1 * Math.sin(x * .13 + 2) - 4; // where the calm water ends
// How high the ground is; the sea stands at 0.
export function ground(x, y) {
  const d = y - shoreline(x);
  if (d < 0) return -6.4 * (1 - Math.exp(d / 15)) + .1 * Math.sin(y * 1.1 + Math.sin(x * .2) * 2) * smooth(0, -8, d);
  return 2.7 * (1 - Math.exp(-d / 8)) + (2.9 + 1.2 * Math.sin(x * .11 + 1) + .5 * Math.sin(x * .29)) * smooth(20, 34, d) + .07 * Math.sin(x * .9 + y * .5) * smooth(3, 9, d);
}

export const BIN = [30, 19], STATION = [-36, 13], BUOY = [21, -20]; // where the devices are
const TREES = [[-41, 26], [-27, 28], [-6, 28.5], [13, 27.5], [44, 26]], AWAY = [[...BIN, 9], [...STATION, 7], ...TREES.map(([x, y]) => [x, y, 4])];

// Everything that does not move, as one solid.
export function scenery() {
  const r = dice('shore'), on = (solid, x, y, sink = 0) => move(solid, x, y, ground(x, y) - sink);
  return [...on(bin, ...BIN), ...on(station, ...STATION), ...TREES.flatMap(([x, y]) => on(turn(tree(r), 2, r() * 360), x, y)),
    ...Array.from({ length: 11 }, (_, i) => { const x = -49 + 12 * r(), y = shoreline(x) - 5 + 9 * r(); return on(stone(r, 1 + r() * 2.2 * (i % 3 ? .5 : 1)), Math.max(-46.5, x), y, .2); }).flat(),
    ...Array.from({ length: 60 }, () => { const x = -48 + 96 * r(), y = 23 + 8 * r(); return on(grass(r), x, y); }).flat()];
}

// Places for so many pieces of litter: on the dry sand, more of them near the water, where the sea leaves them, and none
// in a device or a tree. Each new one goes where there is room: the best of a few throws.
export function places(many, word) {
  const r = dice(word), out = [];
  const throwOne = () => {
    for (;;) {
      const x = -48 + 96 * r(), y = shoreline(x) + 2.2 + 24 * r() ** 1.5;
      if (y < 27 && !AWAY.some(([a, b, far]) => Math.hypot(x - a, y - b) < far)) return [x, y];
    }
  };
  while (out.length < many) {
    let best, most = -1;
    for (let i = 0; i < 6; i++) {
      const p = throwOne(), far = Math.min(1e6, ...out.map(q => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2));
      if (far > most) [best, most] = [p, far];
    }
    out.push(best);
  }
  return out;
}

// ---------- from the counts to the pieces ----------

export const MOST = 480; // pieces in the picture

// What lies there at each visit (oldest first): what it counted, or else what the last one did. Once the beach was cleaned only
// a new count says it; until then nobody knows, and the sand stays empty. Gives back the visits that say it, or null.
export function onSand(visits) {
  let last = null, clean = false;
  return visits.map(v => {
    if (v.litter != null) last = v;
    else if (clean || v.stage === 'after') last = null;
    clean = v.stage === 'action';
    return last;
  });
}

// visits: [{ litter, items, soon }], oldest first (soon: not counted, but estimated for the year ahead). Gives back how many
// counted pieces one in the picture stands for (`per`), the pieces themselves ({ kind, spot }: the same spot for the same piece on
// every visit) and for each visit which are there.
export function lay(visits) {
  const per = steps(Math.max(0, ...visits.map(v => (v.soon ? 0 : v.litter ?? 0)))); // an estimate may be more than there is room for
  const known = KINDS.filter(k => k !== 'any'), shares = visits.map(v => share(v, per, known));
  const top = Object.fromEntries(KINDS.map(k => [k, Math.max(0, ...shares.map(s => s?.[k] ?? 0))]));
  // The kinds take turns, so that the first places hold some of each: visits without kinds fill the places from the front.
  const pieces = [], next = Object.fromEntries(known.map(k => [k, 0]));
  while (known.some(k => next[k] < top[k])) {
    const k = known.filter(k => next[k] < top[k]).sort((a, b) => next[a] / top[a] - next[b] / top[b])[0];
    pieces.push({ kind: k, spot: pieces.length, i: next[k]++ });
  }
  for (let i = 0; i < top.any; i++) pieces.push({ kind: 'any', spot: i, i });
  const there = onSand(visits).map(v => { const s = shares[visits.indexOf(v)]; return pieces.map(p => !!s && p.i < (s[p.kind] ?? 0)); });
  return { per, pieces, there, spots: Math.max(0, ...pieces.map(p => p.spot + 1)) };
}
function steps(most) {
  for (let ten = 1; ; ten *= 10) for (const n of [1, 2, 5]) if (most / (n * ten) <= MOST) return n * ten;
}
// How many pieces of each kind stand for a visit's count. The sum is right; what is left over goes to the largest parts.
function share({ litter: count, items }, per, known) {
  if (count == null) return null;
  const total = count ? Math.min(MOST, Math.max(1, Math.round(count / per))) : 0, sum = known.reduce((n, k) => n + (items?.[k] ?? 0), 0);
  if (!sum) return { any: total };
  const parts = known.map(k => [k, (items[k] ?? 0) / sum * total]), out = Object.fromEntries(parts.map(([k, v]) => [k, Math.floor(v)]));
  const left = total - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of parts.sort((a, b) => b[1] % 1 - a[1] % 1).slice(0, left)) out[k]++;
  return out;
}
