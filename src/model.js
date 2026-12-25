// The 3D Innovation Lab's models, to turn with a finger and to watch being printed, layer by layer: drawn with WebGL from
// the very files a 3D printer gets, without a library. openModel() is the model's window; showModel() puts the picture in
// any turnHtml() box, which the presentation does too. On a phone a model also stands on a real table: onTable().
import { t, lang } from './i18n.js';
import { PROTOTYPES } from './ideas-data.js';
import { PRINTER, LAYER, printed, readStl, rounds } from './stl.js';
import { qrSvg } from './qr.js';

const $ = s => document.querySelector(s);
const L = pair => pair[lang === 'el' ? 0 : 1];
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- the picture ----------

const SOLID = [`
layout(location = 0) in vec3 at; layout(location = 1) in vec3 dir; uniform mat4 cam; uniform vec4 place; out vec3 p, n;
void main() { p = at * place.w + place.xyz; n = dir; gl_Position = cam * vec4(p, 1); }`, `
in vec3 p, n; uniform vec3 eye, up, side, color; uniform float cut, layer, heat; out vec4 o;
void main() {
  if (p.z > cut) discard; // not printed yet
  vec3 look = normalize(eye - p), c;
  if (gl_FrontFacing) {
    float l = p.z / layer, seen = smoothstep(.55, .2, fwidth(l)); // the layers of a print, while they are wide enough to see
    vec3 m = normalize(n), key = normalize(look + up * .8 - side * .7);
    m = normalize(m + vec3(0, 0, (abs(fract(l) * 2. - 1.) * 2. - 1.) * .28 * seen * (1. - m.z * m.z)));
    c = color * (.34 + .18 * m.z + .78 * max(dot(m, key), 0.)) + .16 * pow(max(dot(m, normalize(key + look)), 0.), 36.) + .1 * pow(1. - max(dot(m, look), 0.), 4.);
  } else { // we look into it: the layer being printed now, with its criss-cross filling
    vec2 q = (eye + (p - eye) * (cut - eye.z) / (p.z - eye.z)).xy / (layer * 5.), d = vec2(q.x + q.y, q.x - q.y);
    vec2 line = smoothstep(.1 + fwidth(d), vec2(.1), .5 - abs(fract(d) - .5));
    c = color * mix(.42, 1.15, max(line.x, line.y));
  }
  float hot = heat * smoothstep(4. * layer, 0., cut - p.z) * (gl_FrontFacing ? .9 : .35); // fresh plastic glows
  o = vec4(pow(mix(c, vec3(1.2, .5, .08), hot), vec3(1. / 2.2)), 1);
}`];
const FLOOR = [`
uniform mat4 cam; uniform float reach; out vec2 p;
void main() { p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * reach; gl_Position = cam * vec4(p, 0, 1); }`, `
in vec2 p; uniform float reach, square; uniform sampler2D shade; out vec4 o;
float grid(float s) { vec2 g = p / s, d = (.5 - abs(fract(g) - .5)) / fwidth(g); return 1. - min(min(d.x, d.y), 1.); }
void main() {
  float s = 0., g = max(grid(square) * .14, grid(square * 5.) * .32);
  for (int i = 0; i < 4; i++) s += textureLod(shade, p / reach * .5 + .5 + (vec2(i & 1, i >> 1) - .5) * .014, 2.).r * .15; // soft
  o = vec4(vec3(.5) * g * (1. - s), s + g * (1. - s)) * smoothstep(1., .55, length(p) / reach);
}`];
// The shadow on the floor: the model pressed flat from many directions around straight above, one light grey over the other.
const SHADE = [`
layout(location = 0) in vec3 at; uniform vec3 ray; uniform float reach; out float z;
void main() { z = at.z; gl_Position = vec4((at.xy + ray.xy * at.z) / reach, ray.z, 1); }`, `
in float z; uniform float cut, part; out vec4 o;
void main() { if (z > cut) discard; o = vec4(part); }`];

// The printer's nozzle, its tip at 0: how wide it is at which height, turned around once. A brass tip in a steel block.
const NOZZLE = [[.16, 0], [.62, .6], [.62, 1.1], [1.2, 1.1], [1.2, 2.4], [.42, 2.4], [.42, 9]], BRASS = [.75, .45, .12], STEEL = [.2, .22, .26];
function turned(line, sides = 20) {
  const at = [], dir = [];
  line.slice(1).forEach(([r1, z1], i) => {
    const [r0, z0] = line[i], long = Math.hypot(r1 - r0, z1 - z0);
    for (let k = 0; k < sides; k++) for (const [turn, r, z] of [[0, r0, z0], [1, r0, z0], [1, r1, z1], [0, r0, z0], [1, r1, z1], [0, r1, z1]]) {
      const a = (k + turn) / sides * 2 * Math.PI;
      at.push(r * Math.cos(a), r * Math.sin(a), z);
      dir.push(Math.cos(a) * (z1 - z0) / long, Math.sin(a) * (z1 - z0) / long, (r0 - r1) / long);
    }
  });
  return { at: new Float32Array(at), dir: new Float32Array(dir), corners: at.length / 3 };
}

const REST = { turn: -2.16, tilt: .42, zoom: 1 }; // seen from where the photos were taken (lab3d)
const FOV = Math.tan(.22), SHADE_SIDE = 512, SECONDS = 5, SPIN = -.2; // SECONDS: a whole print. SPIN: radians a second

function start() {
  const canvas = Object.assign(document.createElement('canvas'), { tabIndex: 0 });
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) return null;

  const program = codes => {
    const p = gl.createProgram(), where = {};
    codes.forEach((code, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(s, `#version 300 es\nprecision highp float;${code}`);
      gl.compileShader(s);
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    return values => { // from now on this program, with these values
      gl.useProgram(p);
      for (const [name, v] of Object.entries(values)) {
        const at = where[name] ??= gl.getUniformLocation(p, name);
        if (v.length === 16) gl.uniformMatrix4fv(at, false, v); else if (v.length) gl[`uniform${v.length}fv`](at, v); else gl.uniform1f(at, v);
      }
    };
  };
  const solid = program(SOLID), floor = program(FLOOR), shadow = program(SHADE);
  const shape = () => { // something to draw: fill() gives it its corners
    const all = gl.createVertexArray(), buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(all);
    buffers.forEach((b, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    });
    return { all, fill: ({ at, dir }) => [at, dir].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }) };
  };
  const thing = shape(), nozzle = shape(), tip = turned(NOZZLE), none = gl.createVertexArray();
  nozzle.fill(tip);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  const shade = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shade);
  gl.texStorage2D(gl.TEXTURE_2D, 4, gl.R8, SHADE_SIDE, SHADE_SIDE); // and smaller copies of it: read from one of those it is soft
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shade, 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer());
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADE_SIDE, SHADE_SIDE);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING));
  gl.enable(gl.BLEND);

  let model = null, layer = 0, printing = false, say; // layer: printed so far
  let { turn, tilt, zoom } = REST, speed = 0, spin = 0; // speed: how fast it turns now, spin: how fast when left alone
  let color, shaded, due = 0, last = 0, lift = 0, head = [0, 0], went = 0; // the nozzle: how far above the print, where, and how far along its round
  const tell = () => say?.(Math.round(layer), model.layers, printing);

  function drawShade(cut, rays) {
    if (shaded === `${cut} ${rays}`) return;
    shaded = `${cut} ${rays}`;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, SHADE_SIDE, SHADE_SIDE);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 0; i < rays; i++) { // every ray a little nearer than the one before, so each darkens a spot only once
      const far = .7 * Math.sqrt((i + .5) / rays), a = i * 2.39996;
      shadow({ ray: [far * Math.cos(a), far * Math.sin(a), .9 - 1.8 * i / rays], reach: model.reach, cut, part: 1 / rays });
      gl.drawArrays(gl.TRIANGLES, 0, model.corners);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function draw() {
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map(v => Math.round(v * Math.min(2, devicePixelRatio)));
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const { layers, scale, around, reach, size: [, , tall] } = model, done = layer >= layers, cut = done ? 1e6 : layer * LAYER / scale;
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(thing.all);
    const steps = SECONDS * 12 / layers; // while it is printed the shadow grows 12 times a second: enough for it, and light for a phone
    drawShade(printing ? Math.ceil(layer * steps) / steps * LAYER / scale : cut, Math.round(Math.min(48, Math.max(12, (printing ? 1e6 : 25e5) / model.corners))));

    // The camera looks at the middle of the model, far enough away for all of it, whichever way it turns.
    const [c, s, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)], wide = FOV * width / height, h = tall / 2;
    const back = [ct * c, ct * s, st], side = [-s, c, 0], up = [-st * c, -st * s, ct], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const fits = Math.max(h * st + around * Math.hypot(ct, 1 / wide), ...[h, -h].flatMap(z => [around, -around].map(x => x * ct + z * st + Math.abs(z * ct - x * st) / FOV)));
    const away = fits * 1.04 * zoom, near = Math.max(away * .04, away - around * 2 - tall), far = away + reach * 3;
    const eye = back.map((v, i) => v * away + (i === 2 ? h : 0)), A = (far + near) / (near - far), B = 2 * far * near / (near - far);
    const cam = new Float32Array(16);
    [[side, 1 / wide, 0], [up, 1 / FOV, 0], [back, A, B], [back, -1, 0]].forEach(([to, by, plus], row) => {
      for (let i = 0; i < 3; i++) cam[i * 4 + row] = to[i] * by;
      cam[12 + row] = plus - dot(to, eye) * by;
    });

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    solid({ cam, eye, up, side, color, cut, layer: model.stripe, heat: printing ? 1 : 0, place: [0, 0, 0, 1] });
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.drawArrays(gl.TRIANGLES, 0, model.corners);
    if (lift < tall + around * 2) {
      gl.bindVertexArray(nozzle.all);
      solid({ color: BRASS, cut: 1e6, layer: 1e6, heat: 0, place: [...head, layer * LAYER / scale + lift, model.stripe * 3.2] });
      gl.drawArrays(gl.TRIANGLES, 0, tip.corners / 3); // the first two of its six rings
      solid({ color: STEEL });
      gl.drawArrays(gl.TRIANGLES, tip.corners / 3, tip.corners / 3 * 2);
    }
    gl.bindVertexArray(none);
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE); // the floor goes behind what is there
    floor({ cam, reach, square: 10 / scale }); // a square is 1 cm of the print
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function frame(now) {
    due = 0;
    if (!model || !canvas.clientWidth || !canvas.clientHeight) return; // closed: show() starts it again
    const step = Math.min(.1, Math.max(0, now - last) / 1000);
    last = now;
    if (printing) {
      layer = Math.min(model.layers, layer + step * model.layers / SECONDS);
      if (layer === model.layers) printing = false;
      tell();
      const round = model.rounds[Math.min(model.rounds.length - 1, Math.floor(layer / model.layers * model.rounds.length))];
      if (round.length) {
        went += step * 36;
        const to = round[Math.floor(went) % round.length];
        head = head.map((v, i) => v + (to[i] - v) * Math.min(1, step * 22));
      }
    } else if (lift < 1e4) lift = lift * (1 + step * 6) + step * model.size[2]; // done: up and away
    if (!fingers.size) {
      speed += (spin - speed) * Math.min(1, step * 2.5);
      if (Math.abs(speed - spin) < .001) speed = spin;
      turn += speed * step;
    }
    draw();
    if (printing || speed || fingers.size || lift < 1e4) wake();
  }
  const wake = () => { due ||= requestAnimationFrame(frame); };

  // One finger or the mouse turns it, two fingers or the wheel bring it closer.
  const fingers = new Map(), apart = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
  let moved = 0;
  canvas.onpointerdown = e => {
    if (e.button) return;
    e.stopPropagation(); // a presentation would take it for a swipe
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    spin = speed = 0;
    moved = e.timeStamp;
    wake();
  };
  canvas.onpointermove = e => {
    const was = fingers.get(e.pointerId), now = { x: e.clientX, y: e.clientY };
    if (!was) return;
    if (fingers.size > 1) {
      const before = apart([...fingers.values()]);
      fingers.set(e.pointerId, now);
      closer(before / Math.max(1, apart([...fingers.values()])));
      return;
    }
    fingers.set(e.pointerId, now);
    const by = (was.x - now.x) * .011;
    turn += by;
    tilt = Math.min(1.5, Math.max(.04, tilt + (now.y - was.y) * .009));
    speed = .7 * speed + .3 * by / Math.max(.004, (e.timeStamp - moved) / 1000); // it goes on turning a little when let go
    moved = e.timeStamp;
    canvas.parentElement.classList.add('touched');
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    e.stopPropagation();
    fingers.delete(e.pointerId);
    if (e.timeStamp - moved > 90 || calm.matches) speed = 0; // held still before letting go
    wake();
  };
  canvas.onclick = e => e.stopPropagation();
  const closer = by => { zoom = Math.min(1.5, Math.max(.3, zoom * by)); wake(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); closer(Math.exp(e.deltaY * .0012)); }, { passive: false });
  canvas.ondblclick = () => { ({ turn, tilt, zoom } = REST); wake(); };
  canvas.onkeydown = e => {
    if (canvas.closest('#present')) return; // there the arrows move the slides
    const [side, up, near] = { ArrowLeft: [.15, 0, 1], ArrowRight: [-.15, 0, 1], ArrowUp: [0, -.12, 1], ArrowDown: [0, .12, 1], '+': [0, 0, .9], '-': [0, 0, 1.1] }[e.key] ?? [];
    if (near === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    spin = speed = 0;
    turn += side;
    tilt = Math.min(1.5, Math.max(.04, tilt + up));
    closer(near);
  };
  new ResizeObserver(() => wake()).observe(canvas);

  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  return {
    canvas,
    // The model in the colour of the box it was put in, from its first layer on.
    show(next, hear) {
      model = next;
      say = hear;
      thing.fill(model);
      paint.fillStyle = getComputedStyle(canvas).color;
      paint.fillRect(0, 0, 1, 1);
      color = [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v / 255) ** 2.2 * .94 + .04);
      shaded = null;
      ({ turn, tilt, zoom } = REST);
      this.print();
      if (printing) turn -= SPIN * SECONDS; // done, it stands as in its photo
    },
    // asked: somebody pressed the button. A stopped print goes on, and it moves even for those who want little movement.
    print(asked) {
      printing = asked || !calm.matches;
      if (!printing) layer = model.layers;
      else if (!asked || layer >= model.layers) layer = 0;
      lift = printing ? 0 : 1e4;
      spin = speed = calm.matches ? 0 : SPIN;
      last = performance.now();
      tell();
      wake();
    },
    // Up to this layer, or stop at the one it is at: whoever pulls the slider looks inside.
    to(n = Math.round(layer)) {
      printing = false;
      lift = 1e4;
      layer = n;
      tell();
      wake();
    },
  };
}

let view; // one picture for all: a browser allows only a few. null: it cannot draw in 3D
const files = new Map(); // id -> the model, once somebody looked at it
async function load(id) {
  const file = await fetch(`lab/${id}.stl`);
  if (!file.ok) throw new Error(file.statusText);
  const model = readStl(await file.arrayBuffer()), { scale, layers } = printed(model.size);
  return { ...model, scale, layers, rounds: rounds(model), reach: model.around * 1.35 + model.size[2] * .45, stripe: Math.max(...model.size) / 85 }; // reach: of the floor
}

// The model's photo, until the model itself is there, and for good where it cannot be shown. `more`: what stands on it.
export const turnHtml = (p, more = '') => `<figure class="turn" style="--c:var(--c-${p.c})"><img src="img/lab-${p.id}.jpg" alt="">${more}</figure>`;

// say(layer, of, printing) hears how far the print is. Gives back the picture's print() and to(), or null where there is no 3D.
let turnNo = 0;
export async function showModel(box, id, say) {
  const mine = ++turnNo;
  if (view === undefined) {
    view = start();
    view?.canvas.addEventListener('webglcontextlost', e => { // a phone took the memory back: the photo, and a new picture next time
      e.target.parentElement?.classList.remove('ready');
      e.target.remove();
      view = undefined;
    });
  }
  if (!view) return null;
  if (!files.has(id)) files.set(id, load(id));
  const model = await files.get(id).catch(() => null);
  if (!model) files.delete(id); // no internet: try again next time
  if (!model || !view || mine !== turnNo || !box.isConnected) return null;
  view.canvas.setAttribute('aria-label', t('modelTurn'));
  view.canvas.setAttribute('role', 'img');
  box.append(view.canvas);
  box.classList.add('ready');
  view.show(model, say);
  return view;
}

// ---------- on your own table ----------

// A phone shows the model on the table in front of it, through its camera and as big as the print: Android in Scene Viewer,
// an iPhone or iPad in Quick Look, each from a file of its own (scripts/ar.mjs). `table` is the kind of file, if this browser
// can open it (null: it could not after all); `phone` the browser that can, on a phone. On a computer a QR code opens the
// same window on a phone.
const ua = navigator.userAgent, android = /Android/.test(ua);
export const apple = /iPhone|iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const way = document.createElement('a'), phone = apple ? 'Safari' : android && 'Chrome';
let table = apple ? (way.relList.supports('ar') || /CriOS|EdgiOS|FxiOS/.test(ua)) && 'usdz' : android && !/Firefox|; wv\)/.test(ua) && 'glb'; // wv: inside another app
export const tableQr = p => qrSvg(`https://blueguardianai.gr/app/#model-${p.id}`, 'L');

function onTable(p) {
  const file = new URL(`ar/${p.id}.${table}`, location.href).href, here = `${location.href.split('#')[0]}#model-${p.id}`, full = encodeURIComponent;
  if (apple) {
    way.rel = 'ar';
    way.replaceChildren(new Image()); // without a picture in it, Quick Look does not take a link
    way.href = file;
  } else way.href = `intent://arvr.google.com/scene-viewer/1.2?file=${full(file)}&mode=ar_preferred&disable_occlusion=true&title=${full(L(p.name))}&link=${full(here)}`
    + `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${full(here + '!')};end;`; // !: this phone could not
  way.hidden = true;
  dlg.append(way);
  way.click();
}

// ---------- the window ----------

const dlg = $('#model'), body = $('#model-body');
dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; // backdrop
dlg.onclose = () => setTimeout(() => dlg.open || (body.innerHTML = ''), 300); // it fades out first

export async function openModel(id, pressed) { // pressed: which of the two buttons below led here
  if (id.endsWith('!')) [id, table] = [id.slice(0, -1), null];
  const i = Math.max(0, PROTOTYPES.findIndex(p => p.id === id)), p = PROTOTYPES[i], other = by => PROTOTYPES.at((i + by) % PROTOTYPES.length);
  body.innerHTML = `
    <header class="sheet-head"><h2 id="model-title">${L(p.name)}</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${icon('x')}</button></header>
    <div class="why" style="--c:var(--c-${p.c})">
      <div>${turnHtml(p, table && navigator.onLine ? `<button type="button" class="btn" data-table>${icon('table')}${t('modelTable')}</button>` : '')}
        <div class="years" hidden><button type="button" class="btn icon" data-print aria-label="${t('modelPrint')}">${icon('play')}</button>
          <input type="range" min="1" aria-label="${t('modelLayers')}"><output aria-live="off"></output></div>
      </div>
      <div class="model-text"><p class="does">${L(p.does)}</p><p>${L(p.make)}</p><p>${L(p.test)}</p><p class="hint" data-size></p>
        <a class="btn" href="lab/${p.id}.stl" download="blueguardian-${p.id}.stl">${icon('download')}${t('modelFile')}</a>
        ${table ? '' : phone ? `<p class="hint">${t(table === null ? 'modelNoTable' : 'modelTableIn', { browser: phone })}</p>` : `<div class="on-table">${tableQr(p)}<p>${t('modelTableQr')}</p></div>`}
        <nav><button type="button" class="btn" data-model="${other(-1).id}">${icon('back')}<span>${L(other(-1).name)}</span></button>
          <button type="button" class="btn" data-model="${other(1).id}"><span>${L(other(1).name)}</span>${icon('arrow')}</button></nav></div>
    </div>`;
  body.querySelector('[data-close]').onclick = () => dlg.close();
  body.querySelector('[data-table]')?.addEventListener('click', () => onTable(p));
  const ways = body.querySelectorAll('[data-model]');
  ways.forEach((b, k) => { b.onclick = () => openModel(b.dataset.model, k); });
  body.scrollTop = 0;
  if (!dlg.open) dlg.showModal();
  dlg.dataset.link = `#model-${p.id}`; // app.js keeps it in the address too: a phone may load the page again when it comes back from its camera
  history.replaceState(null, '', dlg.dataset.link);
  ways[pressed]?.focus({ preventScroll: true }); // the keyboard goes on from here
  const row = body.querySelector('.years'), [play, slide, out] = row.children, size = body.querySelector('[data-size]');
  let on = false; // is it being printed?
  const now = await showModel(body.querySelector('.turn'), p.id, (n, of, printing) => {
    slide.max = of;
    slide.value = n;
    out.textContent = t('modelLayer', { n, of });
    if (on === printing) return;
    on = printing;
    play.innerHTML = icon(on ? 'pause' : 'play');
    play.setAttribute('aria-label', t(on ? 'yearsPause' : 'modelPrint'));
  });
  if (!now) return;
  row.hidden = false;
  play.onclick = () => (on ? now.to() : now.print(true));
  slide.oninput = () => now.to(+slide.value);
  const as = printed((await files.get(p.id)).size), cm = v => (v / 10).toLocaleString(lang === 'el' ? 'el' : 'en', { maximumFractionDigits: 1 }), box = sides => sides.map(cm).join('\u00a0×\u00a0') + '\u00a0cm';
  size.textContent = t(as.scale < 1 ? 'modelScaled' : 'modelFits', { printer: box(PRINTER), size: box(as.size), pct: Math.floor(as.scale * 100) });
}
