// The Digital Twin's beach as a small model to turn: 100 m of shore cut out like a piece of cake, with the sea, the team's
// own devices, and one thing on the sand for every piece of litter that was counted. Drawn with WebGL, without a library.
// What is on the beach comes from shapes.js, what it means from twin.js.
import { program, fit, ways, lens, orbit, calm, dot } from './gl.js';
import { KINDS, litter, colors, color, pack, EACH, scenery, buoy, satellite, ground, places, lay, dice, HALF, BASE, BIN, BUOY } from './shapes.js';

const GRID = [141, 91]; // points of the ground
const FOV = Math.tan(.2), REST = { turn: -Math.PI / 2 + .46, tilt: .52, zoom: 1 }, MIDDLE = [0, -1, 1.5];
const LONG = 1.5, SPREAD = 1.3; // seconds: how long a piece is on its way, and how much later than the first the last one starts
const SUN = [-.42, -.5, .757], SHADE = 2048, SKY = [3, -13, 37]; // where the light comes from, the shadows' picture, the satellite
const number = v => `${+v.toFixed(5)}`.replace(/^(-?\d+)$/, '$1.'), vec = v => `vec${v.length}(${v.map(number).join()})`;

// ---------- the shaders ----------

const SHARED = `
const vec2 HALF = ${vec(HALF)}; const vec3 SUN = ${vec(SUN)};
uniform sampler2D heights; uniform float time;
float ground(vec2 p) { return texture(heights, ((p / HALF * .5 + .5) * ${vec(GRID.map(v => v - 1))} + .5) / ${vec(GRID)}).r; }
float sea(vec2 p, float bed) { // how high the water stands: it runs up the sand and back, and has waves where it is deep
  float deep = clamp(-bed * .3, 0., 1.);
  return (.19 * sin(time * .9 + p.x * .06) + .08 * sin(time * 1.7 + p.x * .13 + 1.)) * (1. - deep * .7)
    + deep * (.17 * sin(p.x * .21 + time * 1.1) * sin(p.y * .33 - time * .7) + .13 * sin(p.y * .5 + time * 1.5 + p.x * .09));
}
float dots(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f);
  return mix(mix(dots(i), dots(i + vec2(1, 0)), f.x), mix(dots(i + vec2(0, 1)), dots(i + 1.), f.x), f.y);
}`;
const LIGHT = `
uniform vec3 eye; uniform mat4 sun; uniform highp sampler2DShadow shade;
float lit(vec3 p) { // 0 in the shadow, 1 in the sun
  vec3 q = (sun * vec4(p, 1)).xyz * .5 + .5; float s = 0.;
  for (int i = 0; i < 4; i++) s += texture(shade, vec3(q.xy + (vec2(i & 1, i >> 1) - .5) * .0011, q.z - .0022));
  return s * .25;
}
vec3 under(vec3 c, vec3 n, float bright) { // a surface of this colour under the sky, with sand around it
  return c * (mix(vec3(.5, .42, .33), vec3(.56, .66, .8), n.z * .5 + .5) + vec3(1.02, .95, .82) * max(dot(n, SUN), 0.) * bright);
}
vec4 seen(vec3 c) { return vec4(pow(c, vec3(1. / 2.2)), 1); }`;

const GROUND = [`uniform mat4 cam; ${SHARED} out vec3 p;
void main() { ivec2 g = ivec2(gl_VertexID % ${GRID[0]}, gl_VertexID / ${GRID[0]});
  p = vec3((vec2(g) / ${vec(GRID.map(v => v - 1))} * 2. - 1.) * HALF, texelFetch(heights, g, 0).r); gl_Position = cam * vec4(p, 1); }`, `
in vec3 p; out vec4 o; ${SHARED} ${LIGHT}
void main() {
  vec2 q = p.xy, e = vec2(.6, 0);
  vec3 n = vec3(ground(q - e.xy) - ground(q + e.xy), ground(q - e.yx) - ground(q + e.yx), 1.2);
  float grain = noise(q * 5.), patches = noise(q * .35), rise = sin(q.y * 2.2 + sin(q.x * .5) * 1.4 + patches * 5.) * smoothstep(.7, 1.8, p.z);
  n = normalize(n + vec3(noise(q * 2.3) - .5, noise(q * 2.3 + 40.) - .5, 0) * .3 + vec3(0, rise * .1, 0));
  float wet = 1. - smoothstep(.22, .62, p.z + (noise(q * .8) - .5) * .16 - .2 * sin(time * .9 + q.x * .06));
  vec3 c = mix(vec3(.7, .5, .27), vec3(.8, .62, .38), patches) * (.92 + .16 * grain);
  c = mix(c, vec3(.36, .37, .15) * (.8 + .5 * grain), smoothstep(3.6, 5.4, p.z + noise(q * .6) * 1.8 - .9) * .55); // what grows on the dune
  c = mix(c, c * vec3(.6, .53, .46), wet);
  float bright = lit(p);
  c = under(c, n, bright);
  if (p.z > -.3) c += wet * .5 * pow(max(dot(reflect(normalize(p - eye), n), SUN), 0.), 24.) * bright;
  if (p.z < 0.) { // sunlight that the waves bundle
    vec2 a = q * .75 + vec2(sin(q.y * .6 + time * .8), cos(q.x * .5 - time * .6)) * .8;
    c += vec3(.5, .55, .4) * pow(1. - abs(noise(a) - noise(a.yx * 1.3 + time * .25)), 14.) * smoothstep(0., -.5, p.z) * exp(p.z * .35) * bright;
  }
  o = seen(c);
}`];
// The cut sides: of the ground down to the bottom, and of the sea down to its bed.
const SIDE = [`layout(location = 0) in vec3 at; uniform mat4 cam; uniform float water; ${SHARED} out vec3 p; out float top;
void main() { float bed = ground(at.xy); top = mix(bed, max(bed, sea(at.xy, bed)), water);
  p = vec3(at.xy, mix(mix(${number(BASE)}, bed, water), top, at.z)); gl_Position = cam * vec4(p, 1); }`, `
in vec3 p; in float top; uniform float water; out vec4 o; ${SHARED} ${LIGHT}
void main() {
  bool front = abs(p.y) > HALF.y - .01; vec3 n = front ? vec3(0, sign(p.y), 0) : vec3(sign(p.x), 0, 0); float along = front ? p.x : p.y, deep = top - p.z;
  if (water > .5) {
    if (top <= ground(p.xy) + .01) discard;
    vec3 c = mix(vec3(.16, .6, .68), vec3(.012, .15, .36), 1. - exp(-deep * .34)) * (.93 + .1 * noise(vec2(along * .5 + time * .1, p.z * .8 - time * .2)));
    o = vec4(pow(c + .5 * exp(-deep * 9.), vec3(1. / 2.2)), 1) * mix(.62, .86, 1. - exp(-deep * .6));
    return;
  }
  float wave = noise(vec2(along * .12, 3.)) * 1.6 + noise(vec2(along * .5, 9.)) * .4, z = deep + wave, grain = noise(vec2(along, p.z) * 4.);
  vec3 c = mix(vec3(.72, .53, .3), vec3(.56, .37, .2), smoothstep(1.7, 1.9, z));
  c = mix(c, vec3(.42, .27, .15), smoothstep(4., 4.25, z)); c = mix(c, vec3(.27, .18, .12), smoothstep(7.4, 7.7, z));
  o = seen(under(c * (.88 + .24 * grain), n, .75) * mix(.72, 1., smoothstep(${number(BASE)}, ${number(BASE + 5)}, p.z)));
}`];
const SEA = [`uniform mat4 cam; ${SHARED} out vec3 p;
void main() { ivec2 g = ivec2(gl_VertexID % ${GRID[0]}, gl_VertexID / ${GRID[0]}); vec2 q = (vec2(g) / ${vec(GRID.map(v => v - 1))} * 2. - 1.) * HALF;
  p = vec3(q, sea(q, texelFetch(heights, g, 0).r)); gl_Position = cam * vec4(p, 1); }`, `
in vec3 p; out vec4 o; ${SHARED} ${LIGHT}
void main() {
  vec2 q = p.xy, e = vec2(.35, 0); float bed = ground(q), d = p.z - bed;
  if (d <= 0.) discard;
  float far = 1. - exp(-d * .42), small = clamp(d, .15, 1.);
  vec2 a = q * .62 + vec2(time * .35, time * .5), b = q * 1.5 - vec2(time * .6, time * .15);
  vec3 n = normalize(vec3(noise(a + e.xy) - noise(a - e.xy) + (noise(b + e.xy) - noise(b - e.xy)) * .5, noise(a + e.yx) - noise(a - e.yx) + (noise(b + e.yx) - noise(b - e.yx)) * .5, 1.6 / small));
  vec3 look = normalize(eye - p); float bright = lit(p), edge = pow(1. - max(dot(n, look), 0.), 3.);
  vec3 c = mix(vec3(.2, .68, .68), vec3(.012, .19, .42), far) * (.62 + .5 * bright);
  c = mix(c, vec3(.62, .8, .95), edge * .5) + vec3(1.2, 1.1, .9) * pow(max(dot(reflect(-look, n), SUN), 0.), 90.) * bright;
  // Foam: where the sea ends, and in lines that come in and break up.
  float torn = noise(q * vec2(.9, 1.6) + vec2(0, time * .25)), line = sin(d * 4.6 + time * 1.15 + noise(q * .28) * 5.);
  float foam = max(smoothstep(.36, .06, d - (torn - .5) * .22), smoothstep(.86, .98, line) * smoothstep(1.9, .5, d) * smoothstep(.34, .62, torn));
  float clear = mix(mix(.3, .9, far), .96, foam) * smoothstep(0., .07, d);
  o = vec4(pow(mix(c, vec3(.94, .97, 1.) * (.72 + .28 * bright), foam), vec3(1. / 2.2)), 1) * clear;
}`];

// What stands, floats or lies there. A piece of litter: spot is its place, how it is turned and its size, tint its colour and
// its kind; way: was it there before, is it there now, how long it waits, and how it comes or goes (0 another one lies there
// now, 1 the sea, 2 the bin, -1 it is no litter: `put` says where it is).
const THING = [`
layout(location = 0) in vec3 at; layout(location = 1) in vec3 dir; layout(location = 2) in vec4 paint;
layout(location = 3) in vec4 spot; layout(location = 4) in vec4 tint; layout(location = 5) in vec4 way;
uniform mat4 cam, put; uniform float since; out vec3 p, n, c; out float kind; ${SHARED}
void main() {
  c = mix(paint.rgb, paint.rgb * tint.rgb, paint.a); kind = tint.a;
  if (way.w < 0.) { p = (put * vec4(at, 1)).xyz; n = mat3(put) * dir; }
  else {
    float k = clamp((since - way.z) / ${number(LONG)}, 0., 1.), e = k * k * (3. - 2. * k), there = mix(way.x, way.y, e), turned = spot.z, size = spot.w, bed = ground(spot.xy);
    vec3 to = vec3(spot.xy, bed);
    if (way.x == way.y || way.w < .5) size *= there;
    else if (way.w < 1.5) { // on the water, in or out
      to.xy = mix(vec2(clamp(spot.x + sin(spot.x * 5.) * 8., 3. - HALF.x, HALF.x - 3.), 1. - HALF.y), spot.xy, there); // from the edge of the sea, never beside the block
      bed = ground(to.xy); to.z = max(bed, sea(to.xy, bed) - .15); turned += (1. - there) * 5.; size *= smoothstep(0., .12, there);
    } else {
      to = mix(${vec([...BIN, 9])} + vec3(0, 0, ground(${vec(BIN)})), to, there); to.z += sin(there * 3.1416) * 11.; turned += (1. - there) * 8.; size *= smoothstep(0., .3, there);
    }
    float a = cos(turned), b = sin(turned); mat3 round = mat3(a, b, 0, -b, a, 0, 0, 0, 1);
    p = round * at * size + to; n = round * dir;
  }
  gl_Position = cam * vec4(p, 1);
}`, `
in vec3 p, n, c; in float kind; uniform float only, guess; out vec4 o; ${SHARED} ${LIGHT}
void main() {
  vec3 look = normalize(eye - p), m = normalize(n); if (dot(m, look) < 0.) m = -m;
  float bright = lit(p + m * .08); vec3 b = under(c, m, bright) + .22 * pow(max(dot(m, normalize(SUN + look)), 0.), 30.) * bright;
  if (only >= 0. && kind >= 0. && kind != only) b = mix(b, vec3(.55, .42, .27), .82); // another kind was asked for
  o = seen(b) * (kind < 0. ? 1. : 1. - guess * .45); // what was not counted but estimated can be seen through
}`];
const DARK = [THING[0], 'void main() {}'];

// The satellite's look at the sea, and the shadow of the whole block on what it stands on.
const BEAM = [`uniform mat4 cam; uniform vec3 from; out float down; out vec2 q;
void main() { int i = gl_VertexID % 3, side = gl_VertexID / 3; vec2 a[4] = vec2[](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, 1));
  down = i == 0 ? 0. : 1.; q = a[(side + (i == 2 ? 1 : 0)) % 4]; vec3 p = i == 0 ? from : vec3(from.xy + q * vec2(13, 8), .4);
  gl_Position = cam * vec4(p, 1); }`, `
in float down; in vec2 q; uniform float time; out vec4 o;
void main() { o = vec4(.5, .85, 1, 1) * (.09 + .15 * smoothstep(.75, 1., sin(down * 26. - time * 3.))) * smoothstep(0., .25, down); }`];
const BELOW = [`uniform mat4 cam; out vec2 p; void main() { p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * ${vec(HALF.map(v => v + 24))}; gl_Position = cam * vec4(p, ${number(BASE - .1)}, 1); }`, `
in vec2 p; uniform vec2 size; out vec4 o; void main() { // it fades out before the picture ends: on a slide that has no frame
  float d = length(max(abs(p - vec2(4, 5)) - ${vec(HALF.map(v => v - 3))}, 0.)); vec2 at = gl_FragCoord.xy / size, edge = min(at, 1. - at);
  o = vec4(0, 0, 0, .3 * exp(-d * d / 70.) * smoothstep(0., .1, min(edge.x, edge.y))); }`];

// ---------- the picture ----------

const same = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const sum = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

// Gives back null where the browser cannot draw in 3D. `look` hears after every new picture where a place on the beach is in it.
export function shore(look) {
  const canvas = Object.assign(document.createElement('canvas'), { tabIndex: 0 }), gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) return null;
  const at = { heights: 0, shade: 1 }, [land, side, sea, thing, dark, beam, below] = [GROUND, SIDE, SEA, THING, DARK, BEAM, BELOW].map(codes => program(gl, codes, at));

  // The heights of the ground, as a picture that the shaders read.
  const heights = new Float32Array(GRID[0] * GRID[1]);
  for (let j = 0; j < GRID[1]; j++) for (let i = 0; i < GRID[0]; i++) heights[j * GRID[0] + i] = ground((i / (GRID[0] - 1) * 2 - 1) * HALF[0], (j / (GRID[1] - 1) * 2 - 1) * HALF[1]);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, ...GRID, 0, gl.RED, gl.FLOAT, heights);
  for (const [name, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], v);

  // The shadows: how far the sun sees.
  gl.activeTexture(gl.TEXTURE1);
  const depth = gl.createTexture(), target = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE);
  for (const [name, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  const noon = { back: SUN, side: [SUN[1] / Math.hypot(SUN[0], SUN[1]) * -1, SUN[0] / Math.hypot(SUN[0], SUN[1]), 0] };
  noon.up = [noon.back[1] * noon.side[2] - noon.back[2] * noon.side[1], noon.back[2] * noon.side[0] - noon.back[0] * noon.side[2], noon.back[0] * noon.side[1] - noon.back[1] * noon.side[0]];
  const sun = new Float32Array(16); // straight rays: no lens
  [[noon.side, 1 / 60], [noon.up, 1 / 52], [noon.back, -1 / 70]].forEach(([to, by], row) => { for (let i = 0; i < 3; i++) sun[i * 4 + row] = to[i] * by; });
  sun[15] = 1;

  const buffer = (data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const numbers = (b, place, size, stride, from, each) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, stride * 4, from * 4);
    gl.vertexAttribDivisor(place, each);
  };
  const solid = shape => { // something with corners of its own
    const data = pack(shape), all = gl.createVertexArray();
    gl.bindVertexArray(all);
    const b = buffer(data);
    [[0, 3, 0], [1, 3, 3], [2, 4, 6]].forEach(([place, size, from]) => numbers(b, place, size, EACH, from, 0));
    return { all, corners: data.length / EACH };
  };
  const still = solid(scenery()), float = solid(buoy), up = solid(satellite), kinds = KINDS.map(k => solid(litter(k)));

  // The ground's triangles, and the cut sides.
  const grid = gl.createVertexArray(), index = [];
  for (let j = 0; j < GRID[1] - 1; j++) for (let i = 0; i < GRID[0] - 1; i++) { const a = j * GRID[0] + i, b = a + GRID[0]; index.push(a, a + 1, b + 1, a, b + 1, b); }
  gl.bindVertexArray(grid);
  buffer(Uint16Array.from(index), gl.ELEMENT_ARRAY_BUFFER);
  const edges = gl.createVertexArray(), wall = [], [w, h] = HALF, N = 100;
  for (const [a, b] of [[[-w, -h], [w, -h]], [[w, -h], [w, h]], [[w, h], [-w, h]], [[-w, h], [-w, -h]]]) for (let i = 0; i < N; i++) {
    const p = k => a.map((v, j) => v + (b[j] - v) * k / N);
    wall.push(...p(i), 0, ...p(i + 1), 0, ...p(i + 1), 1, ...p(i), 0, ...p(i + 1), 1, ...p(i), 1);
  }
  gl.bindVertexArray(edges);
  numbers(buffer(Float32Array.from(wall)), 0, 3, 3, 0, 0);
  const none = gl.createVertexArray();
  gl.enable(gl.DEPTH_TEST);

  let beach = null, state, fixed, now = 0, since = 1e3, only = -1, beamed = false, guess = 0; // since: seconds since it went to another visit
  let due = 0, last = 0, time = 40, sharp = 2, slow = 0, tired = false, again, pause, seen = true, drawn = 0;

  function shadows(values) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, SHADE, SHADE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    things(dark, { ...values, cam: sun }, false); // not of the satellite: that one is far away
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const bed = ground(...BUOY), tall = () => { // as sea() in the shaders, at the buoy
    const [x, y] = BUOY, deep = Math.min(1, -bed * .3), { sin } = Math;
    return (.19 * sin(time * .9 + x * .06) + .08 * sin(time * 1.7 + x * .13 + 1)) * (1 - deep * .7) + deep * (.17 * sin(x * .21 + time * 1.1) * sin(y * .33 - time * .7) + .13 * sin(y * .5 + time * 1.5 + x * .09));
  };
  function things(draw, values, space = beamed) {
    const one = (s, put) => { gl.bindVertexArray(s.all); draw({ ...values, put }); gl.drawArrays(gl.TRIANGLES, 0, s.corners); };
    for (let i = 3; i < 6; i++) { gl.disableVertexAttribArray(i); gl.vertexAttrib4f(i, 1, 1, 1, -1); }
    one(still, same);
    const lean = [Math.sin(time * 1.1) * .05, Math.sin(time * .8 + 1) * .06], rock = new Float32Array([1, 0, -lean[0], 0, 0, 1, -lean[1], 0, lean[0], lean[1], 1, 0, ...BUOY, tall() - .5, 1]);
    one(float, rock);
    if (space) one(up, new Float32Array([.92, .39, 0, 0, -.39, .92, 0, 0, 0, 0, 1, 0, ...over(), 1]));
    if (beach) for (const { k, from, many } of beach.rows) {
      gl.bindVertexArray(kinds[k].all);
      [[fixed, 3, 8, 0], [fixed, 4, 8, 4], [state, 5, 4, 0]].forEach(([b, place, stride, first]) => numbers(b, place, 4, stride, from * stride + first, 1));
      draw(values);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, kinds[k].corners, many);
    }
  }
  const over = () => sum(SKY, [Math.sin(time * .22) * 3, 0, Math.sin(time * .5) * .5]);

  const reach = [...[-1, 1].flatMap(x => [-1, 1].flatMap(y => [[x * w, y * h, BASE], [x * w, y * h, y > 0 ? 6 : 0]])), [-41, 26, 16], [44, 26, 16], [13, 27.5, 17], [-27, 28, 17]];
  function draw(size) {
    const [width, height] = size ?? fit(canvas, sharp), three = ways(view), { back, side: right, up: top } = three, wide = FOV * width / height;
    // As near as everything fits in, and in the middle of the picture, whichever way it turns.
    const far = [...reach, ...(beamed ? [[SKY[0] - 12, SKY[1], SKY[2] + 3], [SKY[0] + 12, SKY[1], SKY[2] + 3]] : [])].map(p => sum(p, MIDDLE, -1));
    const [[across, x], [down, y]] = [[right, wide], [top, FOV]].map(([to, half]) => {
      const high = Math.max(...far.map(p => dot(p, to) + half * dot(p, back))), low = Math.min(...far.map(p => dot(p, to) - half * dot(p, back)));
      return [(high - low) / half / 2, (high + low) / 2];
    });
    const away = Math.max(across, down) * 1.03 * view.zoom, eye = sum(sum(sum(MIDDLE, back, away), right, x), top, y), cam = lens(three, eye, FOV, wide, Math.max(1, away - 95), away + 110), values = { time, since, only, guess, cam, sun, eye };
    if (since < LONG + SPREAD + .2 || size || drawn++ % 4 === 0) shadows(values); // while nothing flies only the buoy moves, and slowly
    gl.viewport(0, 0, width, height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (view.tilt > .05) {
      gl.depthMask(false);
      gl.bindVertexArray(none);
      below({ ...values, size: [width, height] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
    }
    gl.bindVertexArray(grid);
    land(values);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    const cuts = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]].map((n, i) => dot(n, eye) > HALF[1 - i % 2] && i).filter(i => i !== false); // the sides that face us
    gl.bindVertexArray(edges);
    side({ ...values, water: 0 });
    for (const i of cuts) gl.drawArrays(gl.TRIANGLES, i * N * 6, N * 6);
    things(thing, values);
    gl.depthMask(false);
    gl.bindVertexArray(grid);
    sea(values);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(edges);
    side({ ...values, water: 1 });
    for (const i of cuts) gl.drawArrays(gl.TRIANGLES, i * N * 6, N * 6);
    if (beamed) {
      gl.bindVertexArray(none);
      beam({ cam, time, from: sum(over(), [0, 0, -3]) });
      gl.drawArrays(gl.TRIANGLES, 0, 12);
    }
    gl.depthMask(true);
    // Where a place on the beach is in the picture, from 0 to 1 across and down.
    eyeAt = p => { const v = [0, 1, 3].map(r => cam[r] * p[0] + cam[4 + r] * p[1] + cam[8 + r] * p[2] + cam[12 + r]); return [v[0] / v[2] * .5 + .5, .5 - v[1] / v[2] * .5]; };
  }
  let eyeAt = null;
  const spots = () => { const right = ways(view).side; return { sky: sum(over(), right, 10.5), buoy: sum([...BUOY, 3], right, -7.5) }; }; // right of the satellite, left of the buoy

  function frame(t) {
    due = 0;
    if (!beach || !canvas.clientWidth || !canvas.clientHeight || !seen) return; // somewhere else: to() or a look at it starts it again
    const step = Math.min(.2, Math.max(0, t - last) / 1000), flying = since < LONG + SPREAD || view.moving;
    // Too much for this computer? Then with fewer points: a smooth sea is worth more than a sharp one. Still too much? Then
    // the sea alone moves in slow steps, and the computer has time for the rest of the page. But perhaps only the AI was busy:
    // it tries again after 8 seconds, then after 16, 32, ...
    slow = t - last > 45 && t - last < 1000 ? slow + 1 : Math.max(0, slow - .25);
    if (slow > 12 && !tired) {
      if (sharp > .75) sharp = Math.min(sharp, devicePixelRatio) * .75; else tired = true;
      slow = 0;
      again = t + pause;
    } else if (t > again) {
      [sharp, slow, tired, again] = [2, 0, false, Infinity];
      pause *= 2;
    }
    last = t;
    since += step;
    guess += Math.max(-step, Math.min(step, beach.soon[now] - guess));
    if (!calm.matches) time += step;
    view.step(step);
    if (!view.touched && !calm.matches) view.turn = REST.turn + Math.sin(time * .16) * .09;
    draw();
    look?.(eyeAt, spots());
    if (tired && !flying) { if (!calm.matches) setTimeout(wake, 120); } else if (!calm.matches || flying) wake();
  }
  const wake = () => { due ||= requestAnimationFrame(frame); };
  const view = orbit(canvas, { rest: { ...REST }, tilts: [.12, 1.35], zooms: [.28, 1.2], wake, wheel: () => document.activeElement === canvas });
  new IntersectionObserver(news => { seen = news.at(-1).isIntersecting; if (seen) wake(); }).observe(canvas); // a slow computer gets several at once: the last one counts

  return {
    canvas,
    // The beach of these visits (oldest first), at one of them; its name decides where things lie.
    show(visits, name, i) {
      [sharp, slow, tired, again, pause] = [2, 0, false, Infinity, 8000];
      const { per, pieces, there, spots } = lay(visits), at = places(spots, name), r = dice(`${name}/`), size = Math.min(1.55, Math.max(1, 1.75 - spots / 260));
      const order = pieces.map((p, n) => n).sort((a, b) => KINDS.indexOf(pieces[a].kind) - KINDS.indexOf(pieces[b].kind)), rows = [], look = pieces.map(() => [r(), r(), r()]);
      const own = Float32Array.from(order.flatMap((n, i) => {
        const { kind, spot } = pieces[n], k = KINDS.indexOf(kind), all = colors(kind);
        if (rows.at(-1)?.k !== k) rows.push({ k, from: i, many: 0 });
        rows.at(-1).many++;
        return [...at[spot], look[n][0] * 6.283, size * (.88 + look[n][1] * .24), ...color(all[Math.floor(look[n][2] * all.length)]), k];
      }));
      for (const b of [fixed, state]) if (b) gl.deleteBuffer(b);
      gl.bindVertexArray(null);
      fixed = buffer(own);
      state = buffer(new Float32Array(order.length * 4));
      beach = { per, pieces, there, at, order, rows, soon: visits.map(v => +!!v.soon) };
      only = -1;
      view.back();
      this.to(i, false);
      return per;
    },
    // To another visit: what is new comes with the sea, what is gone went into the bin (`cleaned`) or back to the sea.
    to(i, moving = true, cleaned = false) {
      const { pieces, there, order } = beach, was = moving ? there[now] : there[i], is = there[i], held = (list, spot) => pieces.some((p, n) => p.spot === spot && list[n]);
      const many = Math.max(1, pieces.filter((_, n) => was[n] !== is[n]).length);
      let turn = 0;
      gl.bindBuffer(gl.ARRAY_BUFFER, state);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, Float32Array.from(order.flatMap(n => {
        const change = was[n] !== is[n], other = change && held(is[n] ? was : is, pieces[n].spot);
        return [+was[n], +is[n], change && !other ? (turn++ * 7919 % many) / many * SPREAD : 0, other || !change ? 0 : cleaned && was[n] ? 2 : 1];
      })));
      now = i;
      if (!moving || calm.matches) guess = beach.soon[i];
      since = moving && !calm.matches ? 0 : 1e3;
      last = performance.now();
      wake();
    },
    only(kind) { only = kind ? KINDS.indexOf(kind) : -1; wake(); },
    space(yes) { beamed = yes; wake(); }, // the satellite: is there something to see from space?
    rest: () => view.back(),
    // What lies nearest to this place in the picture (0 to 1), at most `far` away from it. Or is it the satellite?
    under(x, y, far) {
      if (!eyeAt || !beach) return null;
      const from = p => { const [px, py] = eyeAt(p); return Math.hypot((px - x) * canvas.clientWidth, (py - y) * canvas.clientHeight); };
      if (beamed && from(over()) < far * 2) return 'satellite';
      let best = null, least = far;
      beach.pieces.forEach((p, n) => {
        if (!beach.there[now][n]) return;
        const [a, b] = beach.at[p.spot], d = from([a, b, ground(a, b) + .6]);
        if (d < least) [best, least] = [p.kind, d];
      });
      return best;
    },
    // One piece of each of these kinds as a small picture, for a list: { kind: PNG }. look: in its first colour, or in another one and turned.
    icons(list, size = 96, look = 0) {
      const kept = [canvas.width, canvas.height], three = ways({ turn: -1.15 + look * 1.3, tilt: .6 }), high = [0, 0, 60], out = {}; // so high that nothing throws a shadow on it
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.clear(gl.DEPTH_BUFFER_BIT); // no shadows
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      Object.assign(canvas, { width: size, height: size });
      gl.viewport(0, 0, size, size);
      for (const kind of list) {
        const k = KINDS.indexOf(kind), points = litter(kind).flatMap(f => f.at), middle = [0, 1, 2].map(i => { const all = points.map(p => p[i]); return (Math.min(...all) + Math.max(...all)) / 2; });
        const round = Math.max(...points.map(p => Math.hypot(...sum(p, middle, -1)))), away = round / FOV * 1.03, eye = sum(sum(middle, high), three.back, away);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.bindVertexArray(kinds[k].all);
        for (let i = 3; i < 6; i++) gl.disableVertexAttribArray(i);
        gl.vertexAttrib4f(4, ...color(colors(kind)[look % colors(kind).length]), k);
        gl.vertexAttrib4f(5, 1, 1, 1, -1);
        thing({ time, since: 9, only: -1, guess: 0, cam: lens(three, eye, FOV, FOV, away - round * 2, away + round * 2), sun, eye, put: Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...high, 1]) });
        gl.drawArrays(gl.TRIANGLES, 0, kinds[k].corners);
        out[kind] = canvas.toDataURL();
      }
      [canvas.width, canvas.height] = kept;
      if (eyeAt) draw(kept); // or it would be empty until the next picture
      return out;
    },
    // The beach at one of the visits as a picture that a printer can take: as at first, from somewhere else ({ tilt }), or as it is
    // seen now. Its `at` says where in it the satellite and the buoy are.
    photo(i, width, height, rest = true) {
      const kept = [now, view.turn, view.tilt, view.zoom, canvas.width, canvas.height];
      this.to(i, false);
      if (rest) Object.assign(view, REST, rest);
      Object.assign(canvas, { width, height });
      draw([width, height]);
      const out = Object.assign(document.createElement('canvas'), { width, height, at: Object.fromEntries(Object.entries(spots()).map(([name, p]) => [name, eyeAt(p)])) });
      out.getContext('2d').drawImage(canvas, 0, 0);
      this.to(kept[0], false);
      [view.turn, view.tilt, view.zoom, canvas.width, canvas.height] = kept.slice(1);
      return out;
    },
  };
}
