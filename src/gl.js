// What the app's 3D pictures share (the 3D Lab's models in model.js, the Digital Twin's beach in shore.js): WebGL's small
// print, the camera, and turning a picture with a finger. Without a library.

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// A vertex and a fragment shader as a function: from its call on they draw, with these values. units: which texture is where.
export function program(gl, codes, units = {}) {
  const p = gl.createProgram(), where = {}, at = name => (where[name] ??= gl.getUniformLocation(p, name));
  codes.forEach((code, i) => {
    const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
    gl.shaderSource(s, `#version 300 es\nprecision highp float;${code}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([p, ...gl.getAttachedShaders(p)].map((x, i) => (i ? gl.getShaderInfoLog(x) : gl.getProgramInfoLog(x))).join('\n'));
  gl.useProgram(p);
  for (const [name, unit] of Object.entries(units)) gl.uniform1i(at(name), unit);
  return values => {
    gl.useProgram(p);
    for (const [name, v] of Object.entries(values)) {
      if (v.length === 16) gl.uniformMatrix4fv(at(name), false, v); else if (v.length) gl[`uniform${v.length}fv`](at(name), v); else gl.uniform1f(at(name), v);
    }
  };
}

// As sharp as the screen is, but not more than twice: a phone has better things to do.
export function fit(canvas, sharp = 2) {
  const [width, height] = [canvas.clientWidth, canvas.clientHeight].map(v => Math.max(1, Math.round(v * Math.min(sharp, devicePixelRatio))));
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  return [width, height];
}

// The three ways of a camera that stands `turn` around and `tilt` above what it looks at: back to it, to its right, and up.
export function ways({ turn, tilt }) {
  const [c, s, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  return { back: [ct * c, ct * s, st], side: [-s, c, 0], up: [-st * c, -st * s, ct] };
}
// What it sees from `eye`: tall and wide are half the picture's size, one unit away from it.
export function lens({ back, side, up }, eye, tall, wide, near, far) {
  const cam = new Float32Array(16), A = (far + near) / (near - far), B = 2 * far * near / (near - far);
  [[side, 1 / wide, 0], [up, 1 / tall, 0], [back, A, B], [back, -1, 0]].forEach(([to, by, plus], row) => {
    for (let i = 0; i < 3; i++) cam[i * 4 + row] = to[i] * by;
    cam[12 + row] = plus - dot(to, eye) * by;
  });
  return cam;
}

// One finger or the mouse turns a picture, and so do two fingers sideways on a trackpad. Two fingers or the wheel bring it closer.
// The arrow keys, + and - do both.
// Gives back where it is seen from now: { turn, tilt, zoom }. spin: how fast it turns when nobody touches it, in radians a
// second. wheel(): may the wheel bring it closer now, or does it scroll the page?
export function orbit(canvas, { rest, tilts = [.04, 1.5], zooms = [.3, 1.5], wake, wheel = () => true }) {
  const fingers = new Map(), apart = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y), within = (v, [low, high]) => Math.min(high, Math.max(low, v));
  let moved = 0, speed = 0, used = false;
  const closer = by => { o.zoom = within(o.zoom * by, zooms); o.touched = true; wake(); };
  const o = {
    ...rest, spin: 0,
    get touched() { return used; }, // has somebody moved it? The box around it is told, too (.touched in style.css)
    set touched(yes) { used = yes; canvas.parentElement?.classList.toggle('touched', yes); },
    get moving() { return !!speed || fingers.size > 0; },
    back(spin = 0) { Object.assign(o, rest, { spin, touched: false }); speed = spin; wake(); },
    go(spin) { o.spin = speed = spin; },
    step(seconds) {
      if (fingers.size) return;
      speed += (o.spin - speed) * Math.min(1, seconds * 2.5);
      if (Math.abs(speed - o.spin) < .001) speed = o.spin;
      o.turn += speed * seconds;
    },
  };
  canvas.onpointerdown = e => {
    if (e.button) return;
    e.stopPropagation(); // a presentation would take it for a swipe
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    o.go(0);
    o.touched = true;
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
    o.turn += by;
    o.tilt = within(o.tilt + (now.y - was.y) * .009, tilts);
    speed = .7 * speed + .3 * by / Math.max(.004, (e.timeStamp - moved) / 1000); // it goes on turning a little when let go
    moved = e.timeStamp;
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    e.stopPropagation();
    fingers.delete(e.pointerId);
    if (e.timeStamp - moved > 90 || calm.matches) speed = 0; // held still before letting go
    wake();
  };
  canvas.onclick = e => e.stopPropagation();
  canvas.addEventListener('wheel', e => {
    const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (sideways ? canvas.closest('#present') : !e.ctrlKey && !wheel()) return; // there it turns the pages
    e.preventDefault();
    if (!sideways) return closer(Math.exp(e.deltaY * .0012));
    o.go(0);
    o.turn += e.deltaX * .005;
    o.touched = true;
    wake();
  }, { passive: false });
  canvas.ondblclick = () => o.back();
  canvas.onkeydown = e => {
    if (canvas.closest('#present')) return; // there the arrows move the slides
    const [side, up, near] = { ArrowLeft: [.15, 0, 1], ArrowRight: [-.15, 0, 1], ArrowUp: [0, -.12, 1], ArrowDown: [0, .12, 1], '+': [0, 0, .9], '-': [0, 0, 1.1] }[e.key] ?? [];
    if (near === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    o.go(0);
    o.turn += side;
    o.tilt = within(o.tilt + up, tilts);
    closer(near);
  };
  new ResizeObserver(() => wake()).observe(canvas);
  return o;
}
