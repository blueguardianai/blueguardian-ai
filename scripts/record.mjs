// Takes the website's demo video again, from today's app: site/video/demo-<lang>.mp4 and its poster .jpg.
//   npm run build:web && npm run record             (Greek and English, about 25 minutes)
//   npm run record -- el dashboard,ai               (one language, some scenes, as dist/record/draft-el.mp4)
// The film as it was taken stays in dist/record; the website gets a small copy. Needs Chrome and ffmpeg. The app plays in a frame on a stage of our own, in slow motion: its clock and its animations
// run SLOW times slower, a picture is taken as often as the computer can, and ffmpeg makes 30 even pictures a second.
// Nothing is faked: a real mouse presses real buttons, and the AI reads the photos. For TILES see chrome.mjs.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { inApp, sleep, start } from './chrome.mjs';

const args = process.argv.slice(2), only = args.find(a => !['el', 'en'].includes(a))?.split(','), langs = args.filter(a => ['el', 'en'].includes(a));
const SLOW = 8, FPS = 30, OUT = 'dist/record';
const W = 1600, H = 900, SCALE = 1.2; // the stage in points, and how much bigger it is drawn: a video of 1920 x 1080
const COLOURS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-movflags', '+faststart'];
const APP = { w: 1240, h: 668 }, WIN = { x: 80, y: 28, w: 1440 }; // the app's own size, and its place on the stage

// Runs first in the stage and in the app: a clock that __slow(k) makes k times slower, for all that uses time in scripts.
const clock = `(() => {
  const now = performance.now.bind(performance), real = () => performance.timeOrigin + now(), D = Date, later = setTimeout, every = setInterval, frame = requestAnimationFrame;
  if (window === top) window.__clock = { k: 1, real: real(), virt: D.now() };
  const c = top.__clock, virt = () => c.virt + (real() - c.real) / c.k, zero = virt();
  if (window === top) window.__slow = k => Object.assign(c, { virt: virt(), real: real(), k });
  performance.now = () => virt() - zero;
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(virt()); } static now() { return Math.round(virt()); } };
  window.setTimeout = (f, ms = 0, ...a) => later(f, ms * c.k, ...a);
  window.setInterval = (f, ms = 0, ...a) => every(f, ms * c.k, ...a);
  window.requestAnimationFrame = f => frame(() => f(virt() - zero));
})()`;

const wave = (y, up) => `<path d="M0 ${y}C200 ${y - up} 400 ${y - up} 600 ${y}S1000 ${y + up} 1200 ${y}S1600 ${y - up} 1800 ${y}V400H0Z"/>`;
const STAGE = `<!doctype html><meta charset="utf-8"><title>Stage</title>
<style>
  * { box-sizing: border-box; margin: 0; }
  html { height: 100%; overflow: hidden; background: radial-gradient(1320px 840px at 20% -8% in oklch, oklch(0.6 0.17 248), transparent), linear-gradient(in oklch, oklch(0.33 0.12 256), oklch(0.21 0.08 258)); }
  body { width: ${W}px; height: ${H}px; color: #fff; font-family: system-ui, sans-serif; transform: scale(${SCALE}); transform-origin: 0 0; }
  .sea { position: absolute; inset: auto 0 0; width: 100%; height: 400px; fill: oklch(0.6 0.15 245 / .17); }
  #cursor, #ring, #veil, #caption { pointer-events: none; }
  #win { position: absolute; left: ${WIN.x}px; top: ${WIN.y}px; width: ${WIN.w}px; height: ${Math.floor(APP.h * WIN.w / APP.w)}px; border-radius: 20px; overflow: hidden; background: oklch(0.97 0.01 255);
    box-shadow: 0 0 0 6px oklch(1 0 0 / .12), 0 50px 90px -30px oklch(0.1 0.06 258 / .8); }
  #zoom { width: 100%; height: 100%; transform-origin: 0 0; }
  #veil { position: absolute; inset: 0; background: oklch(0.97 0.01 255); opacity: 0; }
  iframe { display: block; width: ${APP.w}px; height: ${APP.h}px; border: 0; transform: scale(${WIN.w / APP.w}); transform-origin: 0 0; }
  #caption { position: absolute; inset: auto 0 0; height: ${H - WIN.y - Math.floor(APP.h * WIN.w / APP.w)}px; display: grid; place-items: center; font-size: 31px; font-weight: 500; letter-spacing: -.01em; }
  #caption > p { grid-area: 1 / 1; white-space: nowrap; }
  #caption b { margin-right: .5em; font-weight: 720; color: oklch(0.88 0.12 200); }
  #cursor { position: absolute; left: -3px; top: -2px; width: 30px; height: 36px; transform-origin: 3px 2px; filter: drop-shadow(0 2px 3px oklch(0 0 0 / .4)); }
  #ring { position: absolute; left: 0; top: 0; width: 56px; height: 56px; margin: -28px; border-radius: 50%; background: oklch(0.6 0.19 255 / .45); opacity: 0; }
  .card { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center; opacity: 0; pointer-events: none; }
  .card img { width: 210px; }
  .card h1 { font-size: 120px; line-height: 1.1; font-weight: 760; letter-spacing: -.045em; }
  .card p { margin-top: 18px; font-size: 40px; font-weight: 500; color: oklch(0.9 0.05 235); }
  .card .link { margin-top: 34px; padding: 16px 40px; border-radius: 99px; font-size: 46px; font-weight: 720; color: oklch(0.3 0.12 256); background: oklch(0.93 0.07 205); }
</style>
<svg class="sea" viewBox="0 0 1800 400" preserveAspectRatio="none">${wave(200, 70)}${wave(270, 50)}</svg>
<div class="card" id="first"><img src="/build/favicon.png" alt=""><h1>BlueGuardian AI</h1><p></p></div>
<div class="card" id="last"><img src="/build/favicon.png" alt=""><h1>BlueGuardian AI</h1><p class="link">blueguardianai.gr</p><p></p></div>
<div id="win" style="opacity:0"><div id="zoom"><iframe src="/app/" allow="fullscreen 'none'"></iframe></div><div id="veil"></div></div>
<div id="caption"></div>
<div id="ring"></div>
<svg id="cursor" viewBox="0 0 30 36" style="opacity:0"><path d="M3 2v27l7-6 5 11 5-2-5-11h10Z" fill="oklch(0.2 0.03 258)" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>
<script>
  const $ = s => document.querySelector(s), frame = $('iframe'), S = ${WIN.w / APP.w}, ease = 'cubic-bezier(.45,.05,.2,1)', out = 'cubic-bezier(.2,.8,.2,1)';
  const play = (e, to, duration, easing = ease) => e.animate(to, { duration, easing, fill: 'forwards' }).finished;
  const zoomed = () => new DOMMatrix(getComputedStyle($('#zoom')).transform);
  const inApp = s => typeof s === 'string' ? frame.contentDocument.querySelector(s) : s;
  let mouse = { x: ${W / 2}, y: ${H + 40} };
  window.stage = {
    app: () => frame.contentWindow,
    // Where the middle of something in the app is on the stage.
    at(s, dx = .5, dy = .5) {
      const r = inApp(s).getBoundingClientRect(), z = zoomed();
      return { x: ${WIN.x} + z.e + (r.left + r.width * dx) * S * z.a, y: ${WIN.y} + z.f + (r.top + r.height * dy) * S * z.a };
    },
    point(to, ms) {
      const p = a => a.x + 'px ' + a.y + 'px', from = mouse; mouse = to;
      $('#cursor').style.opacity = 1;
      return play($('#cursor'), { translate: [p(from), p(to)] }, ms);
    },
    press() { $('#ring').style.translate = mouse.x + 'px ' + mouse.y + 'px'; $('#ring').animate({ opacity: [1, 0], scale: [.3, 1.25] }, { duration: 500, easing: out }); $('#cursor').animate({ scale: [1, .86, 1] }, 260); },
    hide: () => play($('#cursor'), { opacity: [1, 0] }, 250),
    show: () => play($('#cursor'), { opacity: [0, 1] }, 250),
    caption(title, text) {
      const old = $('#caption > p:last-child'), now = document.createElement('p');
      old?.animate({ opacity: [1, 0], translate: ['0 0', '0 -26px'] }, { duration: 260, easing: ease, fill: 'forwards' }).finished.then(() => old.remove());
      if (!title && !text) return;
      now.innerHTML = '<b></b><span></span>'; now.children[0].textContent = title; now.children[1].textContent = text;
      $('#caption').append(now); now.animate({ opacity: [0, 1], translate: ['0 26px', '0 0'] }, { duration: 420, delay: 140, easing: out, fill: 'backwards' });
    },
    // Moves the camera: k times bigger, with this part of the app in the middle, never past the window's edge.
    zoom(s, k, ms) {
      const w = ${WIN.w}, h = $('#win').clientHeight, r = s && inApp(s).getBoundingClientRect(), x = s ? (r.left + r.width / 2) * S : 0, y = s ? (r.top + r.height / 2) * S : 0;
      const keep = (v, size) => Math.min(0, Math.max(size - size * k, v));
      return play($('#zoom'), { transform: [String(zoomed()), 'matrix(' + [k, 0, 0, k, s ? keep(w / 2 - x * k, w) : 0, s ? keep(h / 2 - y * k, h) : 0] + ')'] }, ms);
    },
    scroll(s, by, ms) { // by: points, or something that should come to the middle
      const box = inApp(s), from = box.scrollTop, b = typeof by === 'string' && inApp(by).getBoundingClientRect(), t0 = performance.now();
      const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, b ? from + b.top + b.height / 2 - box.getBoundingClientRect().top - box.clientHeight / 2 : from + by));
      return new Promise(done => { const step = () => { const t = Math.min(1, (performance.now() - t0) / ms); box.scrollTop = from + (to - from) * (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2); if (t < 1) requestAnimationFrame(step); else done(); }; step(); });
    },
    card(id, text) { const c = $(id); c.querySelector('p:last-child').textContent = text; [...c.children].forEach((e, i) => e.animate({ opacity: [0, 1], translate: ['0 40px', '0 0'] }, { duration: 800, delay: i * 130, easing: out, fill: 'backwards' })); c.style.opacity = 1; },
    veil: on => play($('#veil'), { opacity: on ? [0, 1] : [1, 0] }, on ? 200 : 280),
    clear: id => play($(id), { opacity: [1, 0] }, 400),
    open: () => play($('#win'), { opacity: [0, 1, 1], translate: ['0 200px', '0 60px', '0 0'], scale: [.9, .97, 1] }, 1000, out),
    close: () => play($('#win'), { opacity: [1, 0], translate: ['0 0', '0 240px'], scale: [1, .92] }, 700),
  };
</script>`;

const T = { // what the captions say: [Greek, English]
  tagline: ['Από τη γνώση στη δράση', 'From knowledge to action'],
  school: ['3ο Γυμνάσιο Αργυρούπολης', '3rd Junior High School of Argyroupoli'],
  dash: [['Πίνακας Ελέγχου', 'όλες οι παραλίες σας με μια ματιά'], ['Dashboard', 'all your beaches at a glance']],
  charts: [['Γραφήματα', 'πόσο απέχουμε από το όριο της ΕΕ;'], ['Charts', 'how far are we from the EU limit?']],
  visit: [['Νέα καταγραφή', 'σημείο, μετρήσεις και φωτογραφίες'], ['New visit', 'place, measurements and photos']],
  count: [['Μέτρηση με εικόνες', 'ένα πάτημα για κάθε απόρριμμα'], ['Counting with pictures', 'one press for every piece']],
  ai: [['BlueVision AI', 'βρίσκει τα απορρίμματα, μέσα στη συσκευή σας'], ['BlueVision AI', 'finds the litter, right on your device']],
  why: [['Τι βλέπει η AI', 'δείχνει πού είναι τα απορρίμματα, και γιατί'], ['What the AI sees', 'it shows where the litter is, and why']],
  teach: [['Ο άνθρωπος αποφασίζει', 'κάθε έλεγχος τη μαθαίνει κάτι'], ['People decide', 'every check teaches it something']],
  duel: [['Εσείς ή η AI;', 'ποιος ξεχωρίζει καλύτερα δέκα φωτογραφίες;'], ['You or the AI?', 'who sorts ten photos better?']],
  compare: [['Πριν / Μετά', 'είχε αποτέλεσμα η δράση μας;'], ['Before / After', 'did our action make a difference?']],
  share: [['Το αποτέλεσμα', 'μια εικόνα έτοιμη για κοινοποίηση'], ['The result', 'a picture, ready to be shared']],
  twin: [['Ψηφιακό Δίδυμο', 'η παραλία σε μικρογραφία, από όσα μετρήσατε'], ['Digital Twin', 'the beach in miniature, from what you counted']],
  clean: [['Μετά τη δράση', '46 απορρίμματα έγιναν 7'], ['After the clean-up', '46 pieces of litter became 7']],
  plan: [['Τι ακολουθεί;', 'κάθε πότε χρειάζεται καθαρισμός, από τις ίδιες τις μετρήσεις'], ['What comes next?', 'how often it needs a clean-up, from its own counts']],
  space: [['Από το διάστημα', 'η ίδια ακτή το 2017 και το 2026, από το Copernicus'], ['From space', 'the same coast in 2017 and in 2026, from Copernicus']],
  lab: [['3D Innovation Lab', 'από πού έρχονται τα απορρίμματα, και τι τα σταματά'], ['3D Innovation Lab', 'where the litter comes from, and what stops it']],
  print: [['12 πρωτότυπα σε 3D', 'δείτε τα να τυπώνονται, στρώση στρώση'], ['12 prototypes in 3D', 'watch them being printed, layer by layer']],
  table: [['Στο τραπέζι σας', 'σκανάρετε, και το κινητό το βάζει μπροστά σας'], ['On your table', 'scan it, and your phone puts it in front of you']],
  game: [['Save Symphonia Bay', 'παιχνίδι στρατηγικής για την τάξη'], ['Save Symphonia Bay', 'a strategy game for the classroom']],
  map: [['Κοινότητα', '65 ελληνικές παραλίες, οι 63 πάνω από το όριο'], ['Community', '65 Greek beaches, 63 of them over the limit']],
  poster: [['Αφίσα', 'ένα φύλλο για το σταντ σας, από τα δικά σας αποτελέσματα'], ['Poster', 'one sheet for your stand, from your own results']],
  present: [['Παρουσίαση', 'το έργο σας σε διαφάνειες, για την τάξη ή μια επιτροπή'], ['Presentation', 'your project as slides, for your class or a jury']],
};

let failed = 0;
for (const lang of langs.length ? langs : ['el', 'en']) {
  const locale = process.env.LANGUAGE = lang === 'el' ? 'el' : 'en-GB'; // Chrome's own: how it writes a date in the form
  const chrome = await start({ port: 8811, debug: 9351, flags: [`--lang=${locale}`], pages: { '/stage.html': STAGE } });
  let poster;
  try { poster = await film(chrome, lang); }
  catch (e) { console.error(e); failed = 1; }
  await chrome.stop();
  if (poster) publish(lang, poster);
}
process.exit(failed);

// The website's copy, and the picture people see before they press play.
function publish(lang, poster) {
  const from = `${OUT}/film-${lang}.mp4`, to = `site/video/demo-${lang}`, ffmpeg = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  ffmpeg(['-i', from, '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '28', ...COLOURS, `${to}.mp4`]);
  ffmpeg(['-ss', String(poster), '-i', from, '-frames:v', '1', '-vf', 'scale=1280:-1', '-q:v', '4', `${to}.jpg`]);
  console.log(`${to}.mp4`, (fs.statSync(`${to}.mp4`).size / 1e6).toFixed(1) + ' MB');
}

async function film(chrome, lang) {
  const say = key => T[key][lang === 'el' ? 0 : 1];
  const page = await chrome.openTab({ width: W * SCALE, height: H * SCALE, lang, readOnly: true, on: (method, p) => {
    if (method === 'Runtime.exceptionThrown') console.log('page error:', p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
  } });
  const { send, js, close } = page, { app, until, example } = inApp(page, 'stage.app()');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: clock });
  await send('Animation.enable');

  // The film: 30 even pictures a second. For each, the one of the camera's pictures that was taken nearest to its time.
  fs.mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${only ? 'draft' : 'film'}-${lang}.mp4`;
  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', only ? '24' : '12', ...COLOURS, file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const written = new Promise((ok, no) => ffmpeg.once('exit', code => (code ? no(new Error(`ffmpeg stopped with code ${code}`)) : ok())).once('error', no));
  written.catch(() => {}); // told at the end
  ffmpeg.stdin.on('error', () => {});
  let last = null, pictures = 0, taken = 0;
  const develop = (t, data) => {
    for (let at; (at = pictures * 1000 / FPS) <= t; pictures++) ffmpeg.stdin.write(last && at - last.t < t - at ? last.data : data);
    last = { t, data };
    taken++;
  };

  // The mouse. The page has one pixel per point (openTab's scale is 1): with any other scale Chrome changes it for a moment
  // while it takes a picture, and the mouse misses what it points at.
  const mouse = (type, { x, y }, more) => send('Input.dispatchMouseEvent', { type, x: x * SCALE, y: y * SCALE, ...more });

  // The camera. roll() and cut(): what happens in between is not in the film.
  const real = () => performance.now();
  let rolling = false, alive = true, from = 0, before = 0, slow = 1, poster;
  const now = () => (before + (rolling ? (real() - from) / SLOW : 0)) / 1000; // seconds of film
  const pace = async k => { slow = k; await js(`__slow(${k})`); await send('Animation.setPlaybackRate', { playbackRate: 1 / k }); };
  const roll = async () => { await pace(SLOW); from = real(); rolling = true; };
  const cut = async () => { rolling = false; before += (real() - from) / SLOW; await pace(1); };
  const camera = (async () => {
    while (alive) {
      if (!rolling) { await sleep(5); continue; }
      const a = real(), { result } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true }), b = real();
      if (rolling && result) develop(before + ((a + b) / 2 - from) / SLOW, Buffer.from(result.data, 'base64'));
    }
  })();

  // The hand. Times are in film time.
  const wait = ms => sleep(ms * slow);
  const move = async (s, ms = 700, dx, dy) => {
    const p = await js(`(() => { const p = stage.at(${JSON.stringify(s)}, ${dx}, ${dy}); stage.point(p, ${ms}); return p; })()`);
    await wait(ms);
    await mouse('mouseMoved', p);
    return p;
  };
  const click = async (s, ms, dx, dy) => {
    const p = await move(s, ms, dx, dy);
    await wait(120);
    js('stage.press()');
    for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, p, { button: 'left', clickCount: 1 });
    await wait(80);
  };
  const drag = async (s, dx, dy, way) => { // turns something in 3D
    const hand = await move(s, 400, dx, dy);
    await mouse('mousePressed', hand, { button: 'left', clickCount: 1 });
    js(`stage.point(${JSON.stringify({ x: hand.x + way.x, y: hand.y + way.y })}, 1300)`);
    for (let i = 1; i <= 40; i++) { // as evenly as stage.point() moves the pointer
      const t = i / 40, by = t * t * (3 - 2 * t);
      await wait(1300 / 40);
      await mouse('mouseMoved', { x: hand.x + way.x * by, y: hand.y + way.y * by }, { button: 'left', buttons: 1 });
    }
    await mouse('mouseReleased', { x: hand.x + way.x, y: hand.y + way.y }, { button: 'left', clickCount: 1 });
  };
  const write = async (s, text) => { await click(s, 420, .3); await app(`$(${JSON.stringify(s)}).select()`); for (const key of text) { await send('Input.insertText', { text: key }); await wait(85); } };
  const scroll = (s, by, ms = 900) => js(`stage.scroll(${JSON.stringify(s)}, ${JSON.stringify(by)}, ${ms})`);
  const zoom = (s, k, ms = 900) => js(`stage.zoom(${JSON.stringify(s)}, ${k}, ${ms})`);
  // A short blink, and behind it something that is not worth a look.
  const blink = async behind => { await js('stage.veil(true)'); await cut(); await behind(); await roll(); js('stage.veil(false)'); };
  const caption = key => js(`stage.caption(...${JSON.stringify(key ? say(key) : ['', ''])})`);
  const tab = name => click(`.tab[data-tab=${name}]`, 650);
  const place = async (map, ms, lat, lon) => click('#' + map, ms, ...await app(`(() => { const m = app.maps['${map}'], p = m.latLngToContainerPoint([${lat}, ${lon}]), s = m.getSize(); return [p.x / s.x, p.y / s.y]; })()`));
  const slides = n => app(`(() => { for (let i = 0; i < ${n}; i++) $('#present').dispatchEvent(new app.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); })()`);

  // Before the film: the example beach, read by the AI, without the first steps.
  await send('Page.navigate', { url: `${chrome.origin}/stage.html` });
  await until('the app', `$('#welcome')?.open`);
  await app(`(() => { const make = app.L.map; app.maps = {}; app.L.map = (id, o) => (app.maps[id] = make(id, o)); })()`); // to find a place on them
  await example();
  // A laptop needs about a tenth of a second for a photo. So does the AI in the film, however slow this computer is.
  await app(`(() => { const read = app.api.embed; app.api.embed = async x => { const t = app.performance.now(), e = await read(x), rest = 100 - (app.performance.now() - t); if (rest > 0) await new Promise(r => app.setTimeout(r, rest)); return e; }; })()`);
  await app(`$('.tab[data-tab=community]').click()`); // its map and its pictures, once, so that they are there at once
  await sleep(4000);
  await app(`$('.tab[data-tab=dashboard]').click()`);
  await sleep(5000);

  const scenes = {
    async intro() {
      await roll();
      js(`stage.card('#first', ${JSON.stringify(say('tagline'))})`);
      await wait(2300);
      js(`stage.clear('#first')`);
      await wait(150);
      js('stage.open()');
      await wait(900);
    },
    async dashboard() {
      caption('dash');
      await move('#tiles .tile:nth-child(2)', 900);
      await wait(1100);
      caption('charts');
      js(`stage.scroll('main', '#chart-litter', 1300)`);
      await wait(1000);
      await zoom('#chart-litter', 1.9, 900);
      await move('#chart-litter svg', 600, .3, .5);
      await wait(700);
      await move('#chart-litter svg', 700, .85, .5);
      await wait(900);
      await zoom(null, 1, 600);
    },
    async visit() {
      caption('visit');
      await click('#new-obs', 700);
      await wait(400);
      await write('#obs-form [name=site]', lang === 'el' ? 'Η παραλία μας' : 'Our beach');
      await write('#obs-form [name=temp]', '21');
      caption('count');
      await scroll('#obs-dialog .dlg-body', '#obs-count', 500);
      await click('#obs-count', 500);
      await wait(700);
      for (const [kind, n] of [['butts', 4], ['caps', 2], ['bottles', 1], ['wrappers', 2]]) for (let i = 0; i < n; i++) await click(`#count [data-k=${kind}]`, i ? 20 : 380);
      await wait(1100);
      await click('#count [data-close]', 500);
      await wait(300);
      caption('visit');
      await scroll('#obs-dialog .dlg-body', '#obs-map', 800);
      await place('obs-map', 500, 37.905, 23.7155);
      await wait(1300);
      await blink(async () => { await app(`$('#obs-cancel').click()`); await sleep(700); await app(`$('#ask').open && $('#ask-ok').click()`); await sleep(700); });
    },
    async ai() {
      caption('ai');
      await tab('ai');
      await wait(500);
      await scroll('main', '#ai-grid .photo:nth-child(2)', 1100);
      await zoom('#ai-grid .photo:nth-child(2)', 1.12, 600);
      await move('#ai-grid .photo:nth-child(2)', 600, .6, .75);
      await wait(1100);
      caption('why');
      await click('#ai-grid .photo:nth-child(1) .why-btn', 600);
      js(`stage.zoom(null, 1, 500)`);
      await until('what the AI sees', `$('#why .see-bar')`);
      await wait(1000);
      poster = now();
      await wait(600);
      await click('#why [data-close]', 500);
      await wait(250);
    },
    async teach() {
      caption('teach'); // the first two photos show plastic: a checked one goes, the next one takes its place
      for (const ms of [650, 450]) {
        await click('#ai-grid .photo:nth-child(1) .bar[data-k=plastic]', ms, .3);
        await wait(1000);
      }
    },
    async duel() {
      caption('duel');
      js(`stage.scroll('main', -9999, 700)`);
      await move('#duel-open', 750);
      await app(`(s => { app.Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; })(514)`); // bottles first, then a shell that the AI takes for litter
      await click('#duel-open', 100);
      await until('the photos to sort', `$('#duel .quiz-opt')`);
      const right = () => app(`app.fetch('duel/photos.json').then(r => r.json()).then(all => all.find(p => $('.duel-photo img').src.includes(p.id)).is)`);
      await wait(900);
      await click(`#duel [data-k=${await right()}]`, 700, .3);
      await wait(1300);
      await click('#duel [data-next]', 500);
      await wait(900);
      await click(`#duel [data-k=${await right()}]`, 700, .3);
      await wait(1900);
      await blink(async () => { // the other eight, as fast as people are
        for (let i = 2; i < 10; i++) { await app(`$('#duel [data-next]').click()`); await sleep(1300); await app(`$('#duel [data-k=${await right()}]').click()`); }
        await app(`$('#duel [data-next]').click()`);
        await sleep(500);
      });
      await wait(2600);
      await click('#duel [data-close]', 500);
      await wait(250);
    },
    async compare() {
      caption('compare');
      await tab('compare');
      await wait(2000);
      await scroll('main', '#cmp svg.ch', 900);
      await wait(1700);
      caption('share');
      js(`stage.scroll('main', -9999, 700)`);
      await move('#cmp-card', 750);
      await click('#cmp-card', 100);
      await until('the picture to share', `$('#card[open] img')?.complete`);
      await wait(2100);
      await click('#card [data-close]', 500);
      await wait(250);
    },
    async twin() {
      caption('twin');
      await app(`void Object.defineProperty(app, 'devicePixelRatio', { value: 2 })`); // what is in 3D is drawn finer: the film goes near it
      await tab('twin');
      await until('the digital twin', `$('.twin-facts .card')`);
      await wait(300);
      await click('[data-visit="2"]', 600);
      await zoom('.twin-card', 1.2, 900);
      await wait(1800);
      caption('clean');
      await click('[data-visit="4"]', 500);
      await wait(2900); // it flies into the bin
    },
    async plan() {
      caption('plan');
      await zoom(null, 1, 600);
      await click('.twin-days .soon', 500);
      await until('the year ahead', `$('.twin-plan .plan-chart svg')`);
      await wait(1600);
      const [wide, at] = await app(`(range => [range.clientWidth, range.value / range.max])($('.twin-plan input'))`);
      await drag('.twin-plan input', (10 + at * (wide - 20)) / wide, .5, { x: wide * .8, y: 0 }); // nobody cleans any more
      await wait(2100);
      await click('[data-enough]', 700);
      await wait(1500);
      await drag('.twin-view canvas', .42, .62, { x: -150, y: -30 });
      await wait(300);
    },
    async space() {
      caption('space');
      js(`stage.zoom('.twin-card', 1.2, 600)`);
      await wait(200);
      await click('.twin-up', 600);
      await until('the photos from space', `$('.twin-view.up') && !$('.twin-view.flying')`);
      await wait(300);
      await drag('.twin-view .space', .62, .5, { x: 250, y: 0 }); // 2017
      await wait(500);
      await drag('.twin-view .space', .94, .5, { x: -665, y: 0 }); // 2026
      await wait(700);
      await zoom(null, 1, 500);
    },
    async lab() {
      caption('lab');
      await tab('ideas');
      await wait(300);
      await scroll('main', '.ways-list > li:nth-child(2)', 1100);
      await zoom('.ways-list > li:nth-child(2)', 1.14, 700);
      await wait(2300);
      await app(`void Object.defineProperty(app, 'devicePixelRatio', { value: 2 })`);
      await click('.ways [data-model=river-gate]', 600, .5, .5);
      await until('the 3D model', `$('#model .turn.ready canvas')`);
      caption('print');
      await zoom('#model .turn', 1.5, 1000);
      await wait(3300);
      await drag('#model canvas', .22, .55, { x: 460, y: 50 });
      await wait(400);
      caption('table');
      js('stage.hide()');
      await zoom('#model .on-table', 2.1, 1000); // so near that a phone can scan it from the film
      await wait(2000);
      js('stage.show()');
      await zoom(null, 1, 500); // before the hand looks for the button: it is somewhere else until then
      await click('#model [data-close]', 550);
      await wait(250);
    },
    async game() {
      caption('game');
      js(`stage.scroll('main', -9999, 700)`);
      await move('[data-sub=game]', 750);
      await click('[data-sub=game]', 100);
      await wait(1300);
      await blink(async () => { await app(`app.Math.random = () => .3, $('.game-start').click()`); await sleep(900); });
      await wait(1100);
      await scroll('main', '.choice', 700);
      await click('.choice', 500, .3);
      await wait(1500);
    },
    async map() {
      caption('map');
      await tab('community');
      await wait(1100);
      await zoom('#com-map', 1.12, 700);
      await wait(500);
      await place('com-map', 700, 40.377, 22.632); // Kitros: on its own there, measured six times, 109 times over the limit
      js(`stage.zoom(null, 1, 500)`);
      await wait(2900);
      await click('#beach [data-close]', 500);
      await wait(250);
    },
    async poster() { // the sheet that goes to the printer, shown on the screen
      caption('poster');
      await app(`app.print = () => { app.printed = true; }`);
      await tab('data');
      await wait(700);
      await click('#poster-go', 700);
      await until('the poster', `app.printed`);
      js('stage.hide()');
      await blink(async () => {
        await app(`$('#slides').insertAdjacentHTML('beforeend', '<style>#slides { display: block; position: fixed; z-index: 99; inset: 0 180px; overflow: auto; scrollbar-width: none; container-type: inline-size; box-shadow: 0 0 0 200px oklch(0.9 0.02 255); }</style>')`);
        await sleep(600);
      });
      await wait(2000);
      await scroll('#slides', 9999, 1500);
      await wait(2300);
      js('stage.show()');
      await blink(() => app(`$('#slides').replaceChildren()`));
    },
    async present() {
      caption('present');
      await tab('dashboard');
      await click('#present-open', 600);
      js('stage.hide()');
      await wait(1500);
      for (const [n, ms] of [[1, 2400], [4, 3300], [2, 3500], [3, 2300]]) { await slides(n); await wait(ms); } // the problem, how good the AI is, how the sea has warmed, the result
    },
    async end() {
      caption();
      js('stage.close()');
      await wait(500);
      js(`stage.card('#last', ${JSON.stringify(say('school'))})`);
      await wait(3000);
    },
  };
  let problem;
  try {
    for (const [name, scene] of Object.entries(scenes)) {
      if (only && !only.includes(name)) continue;
      if (name !== 'intro' && !rolling) { await js(`stage.open()`); await sleep(1200); await roll(); }
      await scene();
      console.log(lang, name, now().toFixed(1) + ' s');
    }
  } catch (e) { problem = e; } // the film ends where it went wrong: its last picture shows it
  await cut();
  alive = false;
  await camera;
  close();
  ffmpeg.stdin.end();
  await written;
  if (problem) throw problem;
  console.log(file, `${(pictures / FPS).toFixed(1)} s, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, ${(taken / now()).toFixed(0)} pictures a second taken`);
  return only ? null : poster;
}
