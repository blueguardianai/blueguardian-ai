// Presentation: the project on a big screen, in slides made from the app's own data. The arrow keys, a clicker
// (Page Up / Page Down), a click or a swipe move it, B or . makes the screen black, Esc ends it. The number of the slide opens
// the list of all of them, for the questions afterwards. For a stand at an exhibition it runs by itself, and as a PDF it can be
// handed in. The address says which slide is on (#present-twin): loaded anew, it goes on from there.
import { t, lang } from './i18n.js';
import { plot } from './charts.js';
import { waysHtml } from './ideas.js';
import { PROTOTYPES } from './ideas-data.js';
import { kitTile, showKit, stopKit, kitAsks, kitMoves, SENSED } from './kit.js';
import { openLive, canLive, stayAwake } from './live.js';
import { openDuel } from './duel.js';
import { showModel, turnHtml, tableQr } from './model.js';
import { shows, spaceView, sweep, yearsOf } from './space.js';
import { planSlide, movePlan } from './ahead.js';
import { scan, seeHtml, saysHtml, sharesHtml } from './why.js';

const $ = s => document.querySelector(s);
const L = pair => pair[lang === 'el' ? 0 : 1];
const dlg = $('#present'), stage = $('#present-stage'), bar = $('.ps-bar'), paper = $('#slides'), where = $('#present-at'), list = $('#present-list');
let slides = [], at = 0, leave, app, taken = [];
let auto = false, next, round = 0, held = 0; // does it run by itself, when does it go on, how often did it start again, and how often did a sensor hold it

// What the slides are called, in the list of all of them and next to the questions of a jury (app.js): a key of i18n.js, or a
// name that is the same in both languages.
const NAMES = { title: 'BlueGuardian AI', problem: 'prProblem', idea: 'prIdea', see: 'BlueVision AI', live: 'liveOpen', good: 'prGood', kit: 'Smart Monitoring Kit', warm: 'prWarm', space: 'prSpace', twin: 'tabTwin',
  result: 'prResult', plan: 'planTitle', ways: 'prWays', lab: '3D Innovation Lab', end: 'prNow' };
export const slideName = id => t(NAMES[id]);
const sentences = text => text.split('\n').map(s => `<span>${s}</span>`).join(''); // each begins a line of its own
const head = (kicker, title) => `<p class="ps-kicker">${kicker}</p><h2>${title}</h2>`;
const count = (to, before = '', after = '') => `<b class="ps-num" role="img" style="--to:${to}" aria-label="${before}${to}${after}">${before}<i></i>${after}</b>`; // counts up (style.css)
export const waves = `<div class="ps-sea" aria-hidden="true">${[0, 1, 2].map(i => `<svg viewBox="0 0 2400 200" preserveAspectRatio="none"><path d="M0 60C200 ${20 + i * 8} 400 ${20 + i * 8} 600 60S1000 ${100 - i * 8} 1200 60S1600 ${20 + i * 8} 1800 60S2200 ${100 - i * 8} 2400 60V200H0Z"/></svg>`).join('')}</div>`;

export const STEPS = [['list', 'blue', 'prStep1'], ['scan', 'purple', 'prStep2'], ['flag', 'green', 'prStep3'], ['refresh', 'orange', 'prStep4']]; // the idea: icon, colour, words

// Greece with a dot for every measured beach, drawn here: no map service, so no internet needed. The first of the school's own
// have their names (`size` large): where two would lie on each other, the second one stands above the first.
export function beachMap({ size: [w, h], west, north, k, cos, land, near }, refs, own, limit, { esc }, size = 21) {
  const x = lon => ((lon - west) * cos * k).toFixed(1), y = lat => ((north - lat) * k).toFixed(1), names = [];
  for (const { name, lat, lon } of own.slice(0, 4)) {
    const n = { name, x: +x(lon), y: y(lat) - size * .86, half: name.length * size * .32 }, below = () => names.find(o => Math.abs(o.x - n.x) < o.half + n.half && Math.abs(o.y - n.y) < size * 1.14);
    for (let o; (o = below());) n.y = o.y - size * 1.15;
    names.push(n);
  }
  const dots = [...refs].sort((a, b) => b.litter - a.litter); // small ones on top
  return `<svg class="ps-map" viewBox="0 0 ${w} ${h}" role="img" aria-label="${t('prMap')}"><linearGradient id="ps-near" gradientUnits="userSpaceOnUse" x1="-90" x2="230"><stop/><stop offset="1"/></linearGradient><path fill="url(#ps-near)" d="${near}"/><path class="land" d="${land}"/>
    ${dots.map((b, i) => `<circle class="${b.litter > limit ? 'over' : 'under'}" cx="${x(b.lon)}" cy="${y(b.lat)}" r="${Math.min(17, 6 + Math.sqrt(b.litter) / 3.2).toFixed(1)}" style="--i:${i}"/>`).join('')}
    <g class="own" style="font-size:${size}px">${own.map(b => `<circle cx="${x(b.lon)}" cy="${y(b.lat)}" r="9"/>`).join('')}${names.map(n => `<text x="${n.x}" y="${n.y.toFixed(1)}">${esc(n.name)}</text>`).join('')}</g></svg>`;
}

// Every photo of the AI's test is a dot in the colour of what it shows: full if the AI was right, a ring if not.
export function tested({ all, table }, { CLASSES, cname }) {
  const dots = table.flatMap((row, k) => row.flatMap((n, said) => Array(n).fill(`<i class="${said === k ? '' : 'wrong'}" style="--c:${CLASSES[k].color}"></i>`)));
  return `<figure class="ps-tested"><div>${dots.join('')}</div><figcaption>${t('prMeasured', { n: all.photos })}
    <ul>${CLASSES.map(c => `<li style="--c:${c.color}"><i></i>${cname(c)}</li>`).join('')}<li style="--c:var(--muted)"><i class="wrong"></i>${t('prWrong')}</li></ul></figcaption></figure>`;
}

function build({ greece, refs, own, limit, photos, result, score, measured, kit, warm, space, coast, twin, plan, ways, sums, school, link, qr }) {
  const over = refs.filter(b => b.litter > limit).length, sorted = refs.map(b => b.litter).sort((a, b) => a - b), median = sorted[sorted.length >> 1];
  const share = (n, of) => Math.round(n / of * 100);
  first = Math.max(0, PROTOTYPES.findIndex(p => p.id === ways?.from.ways[0].models[0]));
  // stay: how many seconds when it runs by itself. hands: it needs somebody, so it is left out there and on paper. soon: what
  // to get ready while the slide before it is on.
  return [
    { id: 'title', stay: 8, html: `<section class="ps ps-title">${waves}<img class="ps-logo" src="../build/favicon.png" alt=""><p class="ps-kicker">${app.esc(school)}</p>
        <h1>BlueGuardian AI</h1><p class="ps-lead">${t('tagline')}</p><p class="ps-keys">${t('prKeys')}</p></section>` },
    refs.length && greece && { id: 'problem', stay: 16, html: `<section class="ps ps-two ps-problem"><div>${head(t('prProblem'), `${count(over)} ${t('prOf', { of: refs.length })}`)}
        <p class="ps-lead">${t('prOver')}</p><p>${t('prLimit', { limit, median: `<b>${median}</b>`, times: Math.round(median / limit) })}</p><p class="ps-source">${t('cardSource')}</p></div><div class="ps-greece">${beachMap(greece, refs, own, limit, app)}</div></section>` },
    { id: 'idea', stay: 14, html: `<section class="ps ps-how">${head(t('prIdea'), t('prIdeaTitle'))}<ol>${STEPS.map(([ic, c, key], i) => `<li style="--c:var(--c-${c});--i:${i}"><span>${app.icon(ic)}</span><b>${t(key)}</b><p>${t(key + 'Text')}</p></li>`).join('')}</ol></section>` },
    { id: 'see', stay: 20, html: `<section class="ps ps-two ps-see"><div class="ps-photo">${seeHtml(photos[0], app)}
        <div class="ps-strip">${photos.map((p, i) => `<button type="button" data-photo="${i}" aria-label="${i + 1} / ${photos.length}"><img src="${app.url(p)}" alt=""></button>`).join('')}</div></div>
        <div>${head('BlueVision AI', t('prSees'))}<div class="ps-says" role="status"></div></div></section>`,
      enter: el => readPhotos(el, photos), print: el => readPhoto(el, photos[0]) },
    canLive && { id: 'live', hands: true, html: `<section class="ps ps-live">${head(t('prTry'), t('prTryTitle'))}<p class="ps-lead">${sentences(t('prTryText'))}</p>
        <button type="button" class="btn primary" data-main>${app.icon('camera')}${t('liveOpen')} <kbd>Enter</kbd></button>
        <ul>${[...app.CLASSES.map(c => [app.cname(c), c.color]), [t('somethingElse'), 'var(--else)']].map(([name, color]) => `<li style="--c:${color}"><i class="dot"></i>${name}</li>`).join('')}</ul></section>`,
      enter: el => { el.querySelector('[data-main]').onclick = () => openLive({ ...app, keep: files => taken.push(...files) }); } },
    { id: 'good', stay: 16, html: `<section class="ps ps-two ps-good">${tested(measured, app)}<div>${head(t('prGood'), t('prGoodTitle'))}<div class="ps-nums${score ? ' three' : ''}">
        <p>${count(share(measured.all.right, measured.all.photos), '', '%')}<span>${t('prRight')}</span></p>
        <p>${count(share(measured.all.litter, measured.all.photos), '', '%')}<span>${t('prLitter')}</span></p>
        ${score ? `<p>${count(share(score.after, score.n), '', '%')}<span>${t('prOwn', { n: score.n })}</span></p>` : ''}</div>
        <p class="ps-lead">${sentences(t('prPeople'))}</p><button type="button" class="btn ps-duel">${app.icon('compare')}${t('duel')}</button></div></section>`,
      enter: el => { el.querySelector('.ps-duel').onclick = () => openDuel(app); } },
    { id: 'kit', stay: 13, html: `<section class="ps ps-two ps-kit"><div>${head('Smart Monitoring Kit', t('prKitTitle'))}<p class="ps-lead">${t('prKitText')}</p><p>${t('prKitWhy')}</p>
        <div class="ps-kit-do"><div class="row kit-ways"></div><p class="kit-note" role="status"></p></div></div>
        <div><div class="kit-now">${SENSED.filter(k => kit.read[k] != null).map(k => kitTile(k, kit.read[k])).join('')}</div><p class="ps-source kit-from">${app.esc(kit.from)}</p></div></section>`,
      enter: el => { showKit(el); el.querySelector('[data-way]')?.setAttribute('data-main', ''); return stopKit; } }, // Enter connects
    warm && { id: 'warm', stay: 15, html: `<section class="ps ps-warm"><div class="ps-head"><div>${head(`Copernicus · ${app.esc(warm.name)}${warm.demo ? ` · ${t('example')}` : ''}`, t('prWarm'))}<p class="ps-lead">${t('prWarmText')}</p></div>
        <p class="ps-more"><b>+${warm.facts.more}</b><span>${t('seaSince', warm.facts)}</span></p></div><div class="ps-years">${warm.draw(640, 180, 8)}</div>
        <p class="ps-source">${t('prWarmNote')}</p></section>`,
      // The stripes fill what the words leave. On paper they are only pulled a little into that shape.
      enter: el => { const box = el.querySelector('.ps-years'); plot(box, w => warm.draw(Math.min(640, w), Math.min(640, w) * box.clientHeight / w, 8), warm.points); }, print: el => el.querySelector('.ps-years svg').setAttribute('preserveAspectRatio', 'none') },
    space && { id: 'space', stay: 16, html: `<section class="ps ps-space"><div>${head('Copernicus', t('prSpace'))}<p class="ps-lead">${t('prSpaceText')}</p>${space.name === 'alimos' ? `<p>${t('spaceAirport')}</p>` : ''}<p>${t('prSpaceWhy')}</p>
        <p class="ps-source">${t('spaceSource', { years: yearsOf(space).join(', ') })}</p></div><div class="ps-sat"></div></section>`,
      soon: () => shows(space), enter: el => { sweep(fromSpace(el, space, coast)); }, print: el => fromSpace(el, space, coast) },
    { id: 'twin', stay: 7 + 3 * twin.visits.length, html: `<section class="ps ps-twin"><div class="ps-head">${head(t('tabTwin'), t('prTwin'))}</div><div class="ps-beach"></div>
        <p class="ps-source">${app.esc(twin.name)}${twin.demo ? ` · ${t('example')}` : ''}<br><span></span></p></section>`,
      soon: () => setTimeout(() => dlg.open && twinCode().then(code => code.warm()), 1200), enter: el => playTwin(el, twin), print: el => printTwin(el, twin) },
    { id: 'result', stay: 13, html: `<section class="ps ps-result ${result.pct < 0 ? 'good' : 'bad'}">${head(result.demo ? t('prExample') : t('prResult'), `${count(Math.abs(result.pct), result.pct < 0 ? '−' : '+', '%')} ${t('prLess')}`)}
        <p class="ps-lead">${app.esc(result.site)}</p>
        <div class="ps-ba">${result.sides.map(s => `<figure class="${s.stage}" style="--v:${(s.litter / result.top).toFixed(3)}">${s.photo ? `<img src="${app.url(s.photo)}" alt="">` : ''}
          <figcaption>${s.name}<b>${s.says}</b></figcaption><i></i></figure>`).join('')}</div><p class="ps-source">${t('prPer100', { limit })}</p></section>` },
    plan && { id: 'plan', stay: 16, html: planSlide(plan, head(`${app.esc(plan.name)}${plan.demo ? ` · ${t('example')}` : ''}`, t('planTitle'))), enter: el => movePlan(el, plan), print: el => movePlan(el, plan, true) },
    ways && { id: 'ways', stay: 16, html: `<section class="ps ps-ways"><div class="ps-head">${head(app.esc(ways.name), t('prWays'))}<p class="ps-lead">${t('prWaysText')}</p></div>${waysHtml(ways.from, ways.greece)}
        <p class="ps-source">${t('wayNote')}</p></section>`,
      soon: litter, print: litter, enter: el => el.querySelectorAll('[data-model]').forEach(b => { b.onclick = () => { first = PROTOTYPES.findIndex(p => p.id === b.dataset.model) - round; go(at + 1); }; }) },
    { id: 'lab', stay: 17, html: `<section class="ps ps-two ps-lab"><div class="ps-model">${modelHtml(first)}</div>
        <div>${head('3D Innovation Lab', t('prLab', { n: PROTOTYPES.length }))}<div class="ps-models">${PROTOTYPES.map((p, i) => `<button type="button" data-model="${i}" style="--i:${i}" aria-label="${L(p.name)}"><img src="img/lab-${p.id}.jpg" alt=""></button>`).join('')}</div>
        <p>${t('prGame')}</p></div></section>`,
      enter: printModels },
    { id: 'end', stay: 12, html: `<section class="ps ps-two ps-end${sums.length ? ' own' : ''}">${waves}<div>${head(t('prEvery'), t('prNow'))}<p class="ps-lead">${t('prFree')}</p><p class="ps-url">${link}</p>
        ${sums.length ? `<div class="ps-sums"><p>${t('prSoFar')}</p><ul>${sums.map(({ n, says }) => `<li><b>${n}</b>${says}</li>`).join('')}</ul></div>` : ''}<p class="ps-thanks">${t('prThanks')}</p></div><figure class="ps-qr">${qr}</figure></section>` },
  ].filter(Boolean);
}

// The pictures of the pieces lie in the background of their strips, for which paper does not wait.
let pieces;
export const litter = () => { pieces = Object.assign(new Image(), { src: 'img/litter.webp' }); return pieces.decode().catch(() => {}); };
// The Lab slide: a model is printed in front of everyone, at first the one against the most litter; the small pictures choose another one.
let first = 0;
const modelHtml = i => `${turnHtml(PROTOTYPES[i])}<p class="ps-lead"><b>${L(PROTOTYPES[i].name)}</b></p>
  <div class="ps-table"><div><p>${L(PROTOTYPES[i].does)}</p><p class="ps-scan">${t('prTable')} ${app.icon('arrow')}</p></div>${tableQr(PROTOTYPES[i])}</div>`;
function printModels(el) {
  const box = el.querySelector('.ps-model'), small = el.querySelectorAll('[data-model]');
  let chosen = (first + round) % PROTOTYPES.length;
  box.innerHTML = modelHtml(chosen);
  const mark = () => small.forEach((b, i) => b.classList.toggle('on', i === chosen)), print = () => showModel(box.firstElementChild, PROTOTYPES[chosen].id);
  small.forEach((b, i) => { b.onclick = () => { chosen = i; box.innerHTML = modelHtml(i); mark(); print(); }; });
  mark();
  setTimeout(() => el.isConnected && !box.querySelector('canvas') && print(), 900); // the slide and the photo arrive first
}

// The shore from space: the two photos with the line between them.
const fromSpace = (el, photo, place) => { const view = spaceView(photo, place); el.querySelector('.ps-sat').append(view); return view; };

// The Digital Twin's slide: down from the satellite to the beach, which goes through its visits, up to the end of the clean-up.
// On paper all of them are there at once.
const twinCode = () => import('./twin.js');
function playTwin(el, beach) {
  let gone = false, shown;
  twinCode().then(({ twinIn, sandSays }) => {
    if (gone) return;
    shown = twinIn(el.querySelector('.ps-beach'), beach, { from: 0, up: 'down' });
    el.querySelector('.ps-source span').textContent = sandSays(shown.per);
  });
  return () => { gone = true; shown?.stop(); };
}
async function printTwin(el, beach) {
  el.querySelector('.ps-source span').textContent = (await twinCode()).twinSheet(el.querySelector('.ps-beach'), beach);
}

// The AI reads the photo of this slide: a dot at every spot of it, and in words how many show litter.
async function readPhoto(el, photo, go = () => true) {
  if (!photo.emb) await app.analyze(photo);
  const seen = go() && await scan(el.querySelector('.see'), photo, app, go);
  if (seen) el.querySelector('.ps-says').innerHTML = `<p class="ps-lead"><b>${saysHtml(seen, app)}</b></p>${sharesHtml(seen, app)}<p>${t('prDots')}</p>`;
}

// The photo slide: it reads one in front of everyone; the small pictures choose another one.
function readPhotos(el, photos) {
  let turn = 0;
  const show = async i => {
    const mine = ++turn, says = el.querySelector('.ps-says'), old = el.querySelector('.see');
    if (old.dataset.i !== `${i}`) old.outerHTML = seeHtml(photos[i], app);
    el.querySelector('.see').dataset.i = i;
    el.querySelectorAll('[data-photo]').forEach((b, k) => b.classList.toggle('on', k === i));
    says.innerHTML = `<p class="ps-lead busy">${app.busyText()}</p>`; // or how far the download of the AI is
    try { await readPhoto(el, photos[i], () => mine === turn); } catch (e) { if (mine === turn) says.textContent = app.aiProblem(e); }
  };
  el.querySelectorAll('[data-photo]').forEach((b, i) => { b.onclick = () => show(i); });
  setTimeout(() => el.isConnected && !turn && show(round % photos.length), 700); // the slide arrives first
  return () => { turn++; };
}

function place(text = `${at + 1} / ${slides.length}`) {
  where.textContent = text;
  where.setAttribute('aria-label', `${text}, ${t('prAll')}`);
}
// The list of all slides, above the number that opens it.
function showList(on) {
  list.hidden = !on;
  where.setAttribute('aria-expanded', on);
  if (!on) return;
  list.innerHTML = slides.map((s, i) => `<li><button type="button"${i === at ? ' aria-current="true"' : ''}><i>${i + 1}</i>${slideName(s.id)}</button></li>`).join('');
  list.querySelectorAll('button').forEach((b, i) => { b.onclick = () => go(i); });
  list.querySelector('[aria-current]').focus();
}
where.onclick = () => showList(list.hidden);

function go(i) {
  if (i < 0 || i >= slides.length) return;
  showList(false);
  dlg.classList.remove('black');
  leave?.();
  stage.classList.toggle('back', i < at);
  at = i;
  stage.innerHTML = slides[i].html;
  const slide = stage.firstElementChild;
  leave = slides[i].enter?.(slide);
  place();
  try { history.replaceState(history.state, '', `#present-${slides[i].id}`); } catch {} // Safari: not more than 100 times in 30 seconds
  dlg.style.setProperty('--done', (i + 1) / slides.length);
  Object.assign(document.createElement('div'), { innerHTML: slides[i + 1]?.html ?? '' }); // its pictures load now, not when it comes
  slides[i + 1]?.soon?.();
  slide.tabIndex = -1;
  slide.setAttribute('aria-label', slideName(slides[i].id)); // a screen reader says which one has come
  slide.focus({ preventScroll: true });
  later(slides[i].stay ?? 15);
}

// The browser's "back" goes to the slide before. From the first one it leaves the show: false.
export function slideBack() {
  const more = at > 0;
  go(at - 1);
  return more;
}

// It runs by itself: after the last slide comes the first, with another photo and another model.
function later(seconds) {
  clearTimeout(next);
  if (auto) next = setTimeout(() => {
    if (above()) { // somebody is trying the camera, or plays against the AI. Whoever walks away from the game leaves it open
      if (!$('#live').open && performance.now() - pressed > 9e4) aside();
      return later(20);
    }
    if (kitMoves() && held++ < 9) return later(5); // or warms a sensor in the hand. One that never settles gets a minute
    held = 0;
    const on = [...slides.keys()].filter(i => !slides[i].hands), to = on.find(i => i > at) ?? on[0];
    if (to <= at) round++;
    go(to);
  }, seconds * 1000);
}
function runs(on) {
  auto = on;
  const b = $('#present-auto'), name = t(on ? 'yearsPause' : 'prAuto');
  b.innerHTML = app.icon(on ? 'pause' : 'play');
  b.dataset.tip = name;
  b.setAttribute('aria-label', name);
  later(5);
}

// As a PDF, or on paper: every slide on a page of its own, as it looks once everything on it has arrived.
let making = false; // the PDF
async function print16x9() {
  if (making) return;
  making = true;
  const on = slides.filter(s => !s.hands), soon = new Promise((_, no) => setTimeout(no, 45e3));
  showList(false);
  bar.setAttribute('aria-busy', 'true');
  place(t('prPdfWait'));
  paper.innerHTML = `<style>@page { size: 13.333in 7.5in; margin: 0; }</style>${on.map(s => s.html).join('').replaceAll('ps-near', 'ps-near-paper')}`; // the slide on the screen, hidden on paper, lends no colours
  const pages = paper.querySelectorAll('.ps');
  await Promise.all(on.map((s, i) => s.print && Promise.race([s.print(pages[i]), soon]).catch(() => pages[i].remove()))); // no AI, no slide about it
  await Promise.all([...paper.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  if (dlg.open && document.fullscreenElement) await new Promise(r => { // the browser's print window has no place there
    document.addEventListener('fullscreenchange', r, { once: true });
    document.exitFullscreen().catch(r);
  });
  making = false;
  bar.removeAttribute('aria-busy');
  place();
  if (!dlg.open) return; // closed in the meantime
  app.entitle(t('prPdfName'));
  print();
}

// First full screen, then the dialog: the last one to come is on top. Chrome can hand us the Esc key, so it closes only the camera.
async function fill() {
  try {
    await Promise.race([document.documentElement.requestFullscreen?.(), new Promise(r => setTimeout(r, 1500))]); // or never: some screens do not answer
    await navigator.keyboard?.lock?.(['Escape']);
  } catch {} // not on an iPhone, or not asked by a press: it fills the window instead
}
// Whoever comes by a link, or loads the page again, has pressed nothing yet, and a question of the browser or its print window
// takes the full screen away: the next press brings it.
const refill = () => { if (dlg.open && !document.fullscreenElement && !making && !asked()) fill(); };
// What somebody may open over the slides: the camera, the game against the AI, and what the AI sees in a photo of either.
const above = () => ['#why', '#duel', '#live'].map($).find(d => d.open), aside = () => { while (above()) above().close(); };
let pressed = 0; // when somebody last pressed anything
for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, () => { pressed = performance.now(); }, true);
const asked = () => kitAsks() || document.querySelector('#live[open].waiting'); // may we use the camera, or which board?

// data: see present() in app.js; it may take a moment, but full screen has to be asked for while the press is fresh.
// start: the slide to begin with, if not the title.
export async function openPresent(a, data, start) {
  app = a;
  await fill();
  data = await data;
  if (dlg.open) return; // pressed twice
  slides = build(data);
  dlg.showModal();
  stayAwake(true);
  round = 0;
  runs(false);
  go(Math.max(0, slides.findIndex(s => s.id === start)));
  move();
}
dlg.onclose = () => {
  leave?.();
  leave = null;
  auto = false;
  clearTimeout(next);
  setTimeout(() => dlg.open || (stage.innerHTML = paper.innerHTML = ''), 300); // it fades out first
  stayAwake(false);
  navigator.keyboard?.unlock?.();
  if (document.fullscreenElement) document.exitFullscreen();
  const files = taken;
  taken = [];
  if (files.length) app.keep(files); // photos from the live camera
};
document.addEventListener('fullscreenchange', () => { // left full screen: with the camera open only that closes
  if (document.fullscreenElement || !dlg.open || making || asked()) return; // Firefox leaves it to ask its question
  if (!list.hidden) return showList(false);
  (above() ?? dlg).close();
});

// The keys, wherever the focus is: a button that goes away (the kit's, once it is connected) leaves it on the page itself.
document.addEventListener('keydown', e => {
  if (dlg.open && e.key === 'F5' && !e.ctrlKey) e.preventDefault(); // the start button of a clicker, as PowerPoint wants it
  if (dlg.open && above() && ['PageDown', 'PageUp'].includes(e.key)) { // with the object in one hand and the clicker in the other
    aside();
    if (e.key === 'PageDown') go(at + 1);
    return e.preventDefault();
  }
  if (!dlg.open || !(dlg.contains(e.target) || e.target === document.body) || above()) return;
  press(e);
  if (e.defaultPrevented) awake(); // a key it knows: not Alt+Tab
  else later(60);
});
function press(e) {
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyP') { e.preventDefault(); return void print16x9(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key, main = stage.querySelector('[data-main]:not([hidden])');
  if (!list.hidden) { // in the list of all slides the keys move from name to name
    const rows = [...list.querySelectorAll('button')], by = { ArrowDown: 1, ArrowUp: -1 }[key];
    if (key === ' ' || key === 'Enter') return; // presses the one with the focus
    if (by) rows.at((rows.indexOf(document.activeElement) + by) % rows.length).focus();
    if (key === 'Escape') { showList(false); where.focus(); }
    if (by || key === 'Escape') return e.preventDefault();
  }
  if (e.code === 'KeyB' || key === '.') dlg.classList.toggle('black');
  else if (e.code === 'KeyL') $('#present-look').click(); // for a bright room: a projector shows black as grey
  else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(key)) go(at + 1);
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(key)) go(at - 1);
  else if (key === 'Home') go(0);
  else if (key === 'End') go(slides.length - 1);
  else if (key === 'Enter' && !e.target.closest('button')) main ? main.click() : go(at + 1);
  else return;
  e.preventDefault();
}
let from = null, swiped = false;
stage.onpointerdown = e => { from = e.isPrimary ? e.clientX : null; swiped = false; }; // a second finger: they enlarge the slide
stage.onpointerup = e => {
  const by = e.clientX - (from ?? e.clientX);
  if (Math.abs(by) < 60) return;
  swiped = true;
  go(at + (by < 0 ? 1 : -1));
};
stage.onclick = e => {
  if (!list.hidden) showList(false);
  else if (!swiped && !e.target.closest('button, a, input, .see')) go(at + 1);
};
// Two fingers sideways on a trackpad: one slide for every swipe, however long it rolls on. To the browser they would mean "back",
// away from here.
let swept = 0, rolled = 0; // how far, and when it last moved
stage.addEventListener('wheel', e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey) return;
  e.preventDefault();
  const before = e.timeStamp - rolled > 150 ? 0 : swept;
  rolled = e.timeStamp;
  swept = before + e.deltaX;
  if (Math.abs(before) < 60 && Math.abs(swept) >= 60) { go(at + Math.sign(swept)); later(60); }
}, { passive: false });
$('#present-next').onclick = () => go(at + 1);
$('#present-back').onclick = () => go(at - 1);
$('#present-auto').onclick = e => { e.stopPropagation(); runs(!auto); refill(); stage.focus({ preventScroll: true }); };
$('#present-look').onclick = () => stage.focus({ preventScroll: true }); // app.js changes the look. A button that keeps the focus keeps the bar in sight
$('#present-pdf').onclick = print16x9;
$('#present-close').onclick = () => dlg.close();
const awake = () => { later(60); refill(); }; // somebody is looking around: it waits a minute
for (const kind of ['click', 'input']) dlg.addEventListener(kind, awake); // a slider keeps its clicks to itself

// The buttons and the pointer disappear while nobody moves the mouse.
let still;
function move() {
  dlg.classList.remove('still');
  clearTimeout(still);
  still = setTimeout(() => dlg.classList.add('still'), 2500);
}
dlg.addEventListener('pointermove', move);
dlg.addEventListener('pointerdown', move);
