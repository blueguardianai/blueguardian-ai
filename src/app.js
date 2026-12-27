import { Scorer, predict, softmax, dot } from './ai/predict.js';
import { snapshot, mergeVisits, unsaved, recover } from './store.js';
import { rounds, complete, latestRound, change, surveys, together, united } from './stats.js';
import { pace, passes, enough } from './plan.js';
import { planName, paceSays, onDay } from './ahead.js';
import { t, lang, LOCALE, translate, inMonth, dated } from './i18n.js';
import { renderLab, renderGame, showWays } from './ideas.js';
import { origins } from './ideas-data.js';
import { openModel, apple, inside } from './model.js';
import { qrSvg } from './qr.js';
import { taken } from './exif.js';
import { openPhoto } from './heic.js';
import { renderQuiz } from './quiz.js';
import { beachPicture, resultPicture, openCard } from './card.js';
import { canKit, openKit, SENSED, SENSORS } from './kit.js';
import { openCount } from './count.js';
import { openWhy, sharesHtml } from './why.js';
import { openLive, canLive, cameraProblem } from './live.js';
import { openDuel } from './duel.js';
import { openPresent, slideBack, slideName } from './present.js';
import { columns, line, stripes, strip, dumbbell, plot } from './charts.js';
import { loadSea, usualAt, usualOn, yearsAt } from './sea.js';
import { loadSpace, photoAt, rings, shows } from './space.js';
import { listShared, shareVisit, unshareVisit, reportVisit, moderate, sharedPhotoUrl, isPreset } from './cloud.js';

// Install as an app (Chrome, Edge, Android): keep the browser's install prompt and offer it on the dashboard,
// once the student has recorded a visit of their own (a first look has enough to read already).
// Registered before the first await so an early event is not missed. Safari never sends it.
let installPrompt;
addEventListener('beforeinstallprompt', e => {
  if (localStorage.installLater) return; // dismissed: leave it to the browser's own menu
  e.preventDefault();
  installPrompt = e;
});
addEventListener('appinstalled', () => { installPrompt = null; document.querySelector('#install-banner').hidden = true; });

await api.ready; // website: wait for the service worker that serves the photos
translate();

const json = async url => (await fetch(url)).json();
const [CLASSES, NOTHING, MEASURED, TEXT] = await Promise.all([json('./ai/classes.json'), json('./ai/nothing.json'), json('./ai/measured.json'), json(api.textEmbeds)]);
const scorer = Object.assign(new Scorer(TEXT.classes), { stale: true });
const DAY = 864e5;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmtDate = d => dated(d, { dateStyle: 'medium', timeStyle: 'short' }), fmtDay = d => dated(d), dayMonth = d => dated(d, { day: 'numeric', month: 'short' });
const localIso = ms => new Date(ms - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const num = v => (v === '' || v == null ? null : Number(v));
const EU_LIMIT = 20; // EU threshold for a clean beach (MSFD, 2020): 20 items per 100 m of coastline
const show2 = v => v.toLocaleString(LOCALE, { maximumFractionDigits: 2 }); // 8.05, in Greek 8,05
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// Shares as whole percentages that add up to exactly 100.
function percents(shares) {
  const out = shares.map(p => Math.floor(p * 100)), left = 100 - out.reduce((a, b) => a + b, 0);
  shares.map((p, i) => [p * 100 - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++);
  return out;
}
const cname = c => c[lang];
const stage = s => t('stage_' + s);

// ---------- saving ----------

const stored = await api.loadDb();
const db = stored ?? { version: 1, observations: [] };
const base0 = snapshot(db.observations);
const late = localStorage.unsaved; // changes the last page could not finish saving
if (late) try { db.observations = recover(db.observations, late); } catch { localStorage.removeItem('unsaved'); }
// Embeddings only compare within one model (backups from an older version used another one).
if (db.model !== TEXT.model) {
  for (const o of db.observations) for (const p of o.photos) p.emb = null;
  db.model = TEXT.model;
}

// Every change is written at once. The write first merges whatever another open tab saved meanwhile (store.js),
// and the other tabs are told, so they show it too.
let base = base0, rev = db.rev ?? 0; // what this tab last read or wrote
let writing = null, again = false, failed = false, over = false;
const tabs = window.BroadcastChannel && new BroadcastChannel('blueguardian');
function save() {
  scorer.stale = true;
  again = !over;
  return writing ??= (async () => {
    try { while (again) { again = false; await write(); } failed = false; }
    catch (e) { failed = true; console.error(e); toast(t(e.name === 'QuotaExceededError' ? 'saveFull' : 'saveFailed'), true); }
    writing = null;
  })();
}
async function write() {
  let merged = false, now, next;
  await api.updateDb(there => {
    next = (there?.rev ?? 0) + 1;
    if (there && (there.rev ?? 0) !== rev) {
      db.observations = mergeVisits(base, db.observations, there.observations);
      merged = true;
    }
    now = snapshot(db.observations);
    return { ...db, rev: next };
  });
  [base, rev] = [now, next];
  localStorage.removeItem('unsaved');
  tabs?.postMessage(rev);
  if (merged) { scorer.stale = true; $('#why').close(); render(); } // its photo may be a stale copy now
}
// Another tab saved, or this one was asleep and may have missed it.
async function catchUp() {
  if (writing) return void (again = true); // the write in progress merges it
  const there = await api.loadDb();
  if (writing || !there || (there.rev ?? 0) === rev) return;
  db.observations = mergeVisits(base, db.observations, there.observations);
  [base, rev] = [snapshot(there.observations), there.rev ?? 0];
  scorer.stale = true;
  $('#why').close();
  render();
}
// Everything was deleted, here or in another tab: what this page still holds must not be written back. Start like the first time.
function startOver() {
  over = true;
  draft = null;
  history.replaceState(null, '', location.pathname);
  location.reload();
}
if (tabs) tabs.onmessage = e => (e.data === 'deleted' ? startOver() : catchUp());
addEventListener('pagehide', () => { if (!over && (writing || failed)) try { localStorage.unsaved = unsaved(base, db.observations); } catch {} });
addEventListener('visibilitychange', () => document.visibilityState === 'visible' && catchUp());

// Every browser on an iPhone or iPad, and Safari on a Mac, deletes what a website has stored when nobody has opened it for
// 7 days of use: fewer than there are between a "Before" and an "After". An app on the home screen keeps it, in a place of its own.
const forgets = navigator.vendor.startsWith('Apple') && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
const ownVisits = () => db.observations.filter(o => !o.demo);
// Which visits are in a backup, and how they were then: one that somebody has changed since, or added photos to, needs a new backup.
// What the AI says about the photos changes by itself: that does not count. Until December 2026 only the ids were kept.
const printOf = o => [...JSON.stringify(Object.entries({ ...o, shared: null, photos: o.photos.map(p => p.file) }).filter(([, v]) => v != null).sort(([a], [b]) => (a < b ? -1 : 1)))]
  .reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);
const inCopy = () => { try { return JSON.parse(localStorage.copied) ?? {}; } catch { return Object.fromEntries((localStorage.copied ?? '').split(',').map(id => [id, null])); } };
const uncopied = () => { const there = inCopy(); return ownVisits().filter(o => there[o.id] !== null && there[o.id] !== printOf(o)); };
const noteCopied = (visits, more) => { localStorage.copied = JSON.stringify({ ...more, ...Object.fromEntries(visits.map(o => [o.id, printOf(o)])) }); };
const copied = () => { noteCopied(ownVisits()); render(); }; // all of them are in a backup now
// Inside another app (model.js) it is worse: Chrome and Safari never see what is recorded there, and files are often not saved.
const insideSays = () => t('inside', { browser: apple ? 'Safari' : 'Chrome' });
if (inside) {
  $('#copy-banner > span').textContent = $('#obs-inside').textContent = insideSays();
  $('#obs-inside').hidden = !($('#copy-now').hidden = true);
}

// ---------- AI ----------

async function analyze(photo) {
  const e = await api.embed(photo.src ? await (await fetch(photo.src)).blob() : await (await fetch(api.photoUrl(photo.file))).blob());
  photo.emb = Array.from(e, x => Math.round(x * 1e4) / 1e4);
}

const allPhotos = () => db.observations.flatMap(o => o.photos.map(p => ({ ...p, obs: o, ref: p })));
// Learns from every photo a student verified. `stale`: something was saved, so look for new or changed labels.
const classIndex = Object.fromEntries(CLASSES.map((c, k) => [c.id, k]));
function learn() {
  if (!scorer.stale) return;
  scorer.stale = false;
  scorer.sync(db.observations.flatMap(o => o.photos).filter(p => p.label && p.emb).map(p => [p.file, p.emb, classIndex[p.label]]));
}

// The class a photo counts as: the student's label if verified, else the AI's guess.
// A verified photo is scored without its own label (leave-one-out), so `ai` is what the AI would really have said.
function classify(photo) {
  if (!photo.emb) return null;
  learn();
  const { k, probs, near } = scorer.score(photo.emb, photo.file);
  return { ai: CLASSES[k].id, probs, near, final: photo.label ?? CLASSES[k].id };
}
// Outside a visit (quick check, live camera) a photo may show neither a beach nor litter: a fifth answer.
const isOther = emb => predict(emb, [...TEXT.classes, TEXT.nothing]).k === CLASSES.length;

// Person check before sharing: the share of the person descriptions among person and scene ones (scripts/prepare-model.mjs).
// At 0.1 it found 47 of 48 photos with people; 1 in 6 without people is asked about for nothing, which costs one tick.
const PEOPLE_AT = 0.1;
const personScore = emb => softmax([...TEXT.person, ...TEXT.scene].map(e => 100 * dot(emb, e))).slice(0, TEXT.person.length).reduce((a, b) => a + b, 0);

// Website only: the model downloads on first use, so say how far along it is. then: what to say once it is here.
let modelPct = null;
const busyText = (then = t('analyzing')) => (modelPct == null ? then : t('downloading', { pct: modelPct }));
addEventListener('ai-progress', e => {
  modelPct = e.detail == null ? null : Math.round(e.detail * 100);
  document.querySelectorAll('.busy').forEach(el => { el.textContent = busyText(el.dataset.then); });
});

// What the live camera (live.js) and "What the AI sees" (why.js) need from here.
const ai = {
  CLASSES, TEXT, NOTHING, MEASURED, icon, esc, cname, percents, classify, isOther, analyze, busyText, barsHtml, wireBars,
  aiProblem: e => aiProblem(e),
  url: photo => photo.src ?? api.photoUrl(photo.file),
  checkedPhoto: file => db.observations.flatMap(o => o.photos).find(p => p.file === file),
  checked: () => { learn(); return [...scorer.examples].map(([key, x]) => ({ key, ...x })); },
  keep: photos => { if (!draft) openObs(null); addFiles(photos); }, // into the open visit, or a new one
  entitle: name => entitle(name),
  speed: async () => (offline && !offline.ai ? aiSpeed() : null),
};
// How many seconds the AI needs for a photo on this computer. The first one waits until it has started.
async function aiSpeed() {
  const photo = await (await fetch('demo/plastic_1.jpg')).blob();
  await api.embed(photo);
  const at = performance.now();
  await api.embed(photo);
  return (performance.now() - at) / 1000;
}

// ---------- photo cards ----------

// One row per category: how sure the AI is, and the button that corrects it. Pressing it again undoes that.
let fresh; // the photo whose label was just clicked: only its check icon animates in
function barsHtml(photo, probs) {
  const pct = percents(probs);
  return CLASSES.map((c, i) => {
    const on = photo.label === c.id;
    return `
    <button type="button" class="bar ${on ? 'active' : ''} ${on && photo === fresh ? 'fresh' : ''}" data-k="${c.id}"
            style="--c:${c.color};--w:${pct[i]}%" title="${t('correct', { cls: cname(c) })}" aria-pressed="${on}">
      ${on ? icon('check') : '<i class="dot"></i>'}<span>${cname(c)}</span>
      <i class="track"><i></i></i><b>${pct[i]}%</b></button>`;
  }).join('');
}
function wireBars(box, photo, onChange) { // onChange: gets the category that it had before
  box.querySelectorAll('.bar').forEach(b => b.onclick = () => {
    const was = classify(photo)?.final;
    photo.label = photo.label === b.dataset.k ? null : b.dataset.k;
    fresh = photo;
    onChange?.(was);
    fresh = null;
  });
}
const cards = new WeakMap(); // photo -> its card
function photoCard(photo, { onChange, onRemove, from } = {}) {
  const el = document.createElement('div');
  el.className = 'photo';
  cards.set(photo, el);
  const render = () => {
    const r = classify(photo);
    const rows = r ? barsHtml(photo, r.probs)
      : errors.has(photo) ? `<p class="err">${esc(errors.get(photo))}</p>` : `<p class="busy">${busyText()}</p>`;
    const retry = errors.has(photo) && !r ? `<button type="button" class="btn retry">${icon('refresh')}${t('again')}</button>` : '';
    const none = r && photo.src && isOther(photo.emb);
    const top = none ? { color: 'var(--muted)', el: t('somethingElse'), en: t('somethingElse') } : r && CLASSES.find(c => c.id === r.final);
    el.innerHTML = `
      <img src="${ai.url(photo)}" loading="lazy" decoding="async" alt="">
      ${r ? `<button type="button" class="why-btn" title="${t('seeTitle')}">${icon('eye')}${t('seeOpen')}</button>` : ''}
      ${onRemove ? `<button type="button" class="x" title="${t('remove')}" aria-label="${t('remove')}">${icon('x')}</button>` : ''}
      ${top ? `<div class="verdict" style="--c:${top.color}"><i class="dot"></i><b>${cname(top)}</b>
                 <small class="by" title="${t(photo.label ? 'isChecked' : 'isGuess')}">${photo.label ? icon('check') : 'AI'}</small></div>` : ''}
      ${none ? `<p class="hint">${t('somethingElseHint')}</p>` : `<div class="bars"${onChange ? '' : ' inert'}>${rows}</div>${retry}`}
      ${from ? `<small class="from">${from}</small>` : ''}`; // no onChange: read-only (quick check)
    wireBars(el, photo, onChange);
    el.querySelector('.why-btn')?.addEventListener('click', () => openWhy(photo, ai, { onChange }));
    el.querySelector('.x')?.addEventListener('click', () => onRemove(photo));
    el.querySelector('.retry')?.addEventListener('click', async () => { errors.delete(photo); render(); await analyzeAll([photo], () => render()); });
  };
  render();
  el.render = render;
  return el;
}

const errors = new WeakMap(); // photo -> what went wrong
const noNet = e => /fetch|load|import/i.test(e.message); // Safari says "Load failed"
const aiProblem = e => (/decod/i.test(e.message) ? t('badFiles', { n: 1 }) // not a photo, or of a kind that this browser cannot open
  : t(/SIMD|OffscreenCanvas|import\.meta/.test(e.message) ? 'aiOld' : noNet(e) ? 'aiNoNet' : 'aiError', { msg: e.message }));
// The AI reads the photos one after the other. New ones go to the front: somebody has just added them and is waiting.
let queue = new Map(), reading = false; // photo -> what to draw again once it is read
async function analyzeAll(photos, redraw = photoRead) {
  const asked = photos.filter(p => !p.emb && !errors.has(p));
  queue = new Map([...asked.filter(p => !queue.has(p)).map(p => [p]), ...queue]);
  for (const p of asked) queue.set(p, redraw);
  if (reading) return;
  reading = true;
  try {
    while (queue.size) {
      while ($('#live').open) await new Promise(r => setTimeout(r, 500)); // the live camera needs the AI for itself
      const [p] = queue.keys();
      try { if (!p.emb) { await analyze(p); save(); } }
      catch (e) { errors.set(p, aiProblem(e)); }
      const draw = queue.get(p);
      queue.delete(p);
      while (down) await new Promise(r => setTimeout(r, 50));
      draw(p);
    }
  } finally { reading = false; }
}
const analyzeRest = () => analyzeAll(allPhotos().map(p => p.ref));
const drawCard = photo => cards.get(photo)?.render();
// The AI has read this photo: only what says something about it is drawn again. Everything else on the page stays: under a finger, on its
// place, with its open popup.
const photoRead = photo => {
  const shows = visits => visits.some(o => o?.photos.includes(photo)), beach = $('#twin-site').value;
  if (current === 'dashboard') { renderFindings(); renderClasses(); }
  if (current === 'observations') renderObservations();
  if (current === 'ai') { if (photo.label) renderAi(); else drawCard(photo); } // with a label it is one of the checked ones now
  if (current === 'compare' && shows(Object.values(cmpShown))) renderCompare();
  if (current === 'twin' && beach.startsWith('own:') && shows(visitsAt(beach.slice(4)))) renderTwin();
};
// And nothing at all while a finger or the mouse button is down: a button that comes anew in between does not hear of the press.
let down = false, letGo;
addEventListener('pointerdown', () => { clearTimeout(letGo); letGo = null; down = true; }, true);
const up = () => { if (down) letGo ??= setTimeout(() => { letGo = null; down = false; }, 100); }; // the click comes right after it
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, up, true);
addEventListener('pointermove', e => { if (!e.buttons) up(); }, { capture: true, passive: true }); // let go outside the window

// Phone photos are several MB each: shrink to 1600px JPEG before storing, so backups and browser storage stay small.
const storePhoto = async blob => api.savePhoto(await (await shrunk(blob, 1600, 0.85)).arrayBuffer(), '.jpg');
async function shrunk(blob, size, quality) {
  const bmp = await openPhoto(blob); // throws for files that are not images
  const s = Math.min(1, size / Math.max(bmp.width, bmp.height));
  const canvas = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s)), draw = canvas.getContext('2d');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, canvas.width, canvas.height); // under a cut-out picture (PNG): a JPEG would show black there
  draw.imageSmoothingQuality = 'medium'; // else Chrome skips pixels: rough edges, and bigger files
  draw.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close(); // up to 200 MB each, and there may be thirty of them
  return canvas.convertToBlob({ type: 'image/jpeg', quality });
}

// ---------- tabs ----------

const pages = { dashboard: renderDashboard, observations: renderObservations, ai: renderAi, compare: renderCompare, twin: renderTwin, ideas: renderIdeas, community: renderCommunity, data: renderData };
let current = 'dashboard', next = current; // `next`: already on its way
const TABS = [...document.querySelectorAll('.tab[data-tab]')];
let waiting = null; // { on, then }: what comes once somebody leaves the page `on`
let union = null; // { one, list, on }: the visits that have just become one. Until the page is left it can be undone
function show(tab, step, still) { // step: the one that "back" or "forward" has gone to
  if (tab === next && tab !== current) return; // a double click
  tops.set(here, $('main').scrollTop);
  const further = document.documentElement.classList.contains('started') && !step && tab !== current;
  const again = tab === current && tab === next, tabs = TABS.map(b => b.dataset.tab);
  next = tab;
  document.documentElement.dataset.dir = tabs.indexOf(tab) < tabs.indexOf(current) ? 'up' : 'down'; // directional slide (style.css)
  const swap = () => {
    document.querySelectorAll('.tab, .page').forEach(x => x.classList.remove('active', 'entering'));
    const button = $(`.tab[data-tab="${tab}"]`);
    button.classList.add('active');
    for (const b of TABS) b.setAttribute('aria-current', b === button ? 'page' : false); // for a screen reader
    $('#more-open').classList.toggle('active', $('#more').contains(button));
    $('#more').hidePopover();
    $('#' + tab).classList.add('active', 'entering'); // rows stagger in only while the page is opening, not on every re-render
    setTimeout(() => $('#' + tab).classList.remove('entering'), 700);
    if (tab !== current) union = null;
    current = tab;
    address(further);
    $('main').scrollTop = 0; // every page opens at its top
    render();
    if (step) $('main').scrollTop = tops.get(step.n) ?? 0; // or where it was left
    if (waiting && waiting.on !== tab) { setTimeout(waiting.then, 400); waiting = null; }
  };
  // Not in Safari: after such a soft change its engine may show an empty page for good.
  if (!again && !still && document.startViewTransition && !document.hidden && !navigator.vendor.startsWith('Apple')) document.startViewTransition(swap).ready.catch(() => {}); // skipped, e.g. by a quick second click: the page still changes
  else swap();
}
TABS.forEach(b => b.onclick = () => show(b.dataset.tab));
// The address names the open page, or the open 3D model, so a reload (F5, the other language) comes back to it. Every page that somebody
// goes to is also a step in the browser's history, for its "back": on a phone the most pressed button of all.
const PARTS = ['lab', 'game', 'quiz'], pageName = () => (current === 'ideas' ? sub : current), tops = new Map(); // how far down each step was scrolled
let here; // the step on the screen; its number is the time when it was made
// What the browser calls this page: on its tab, in its list behind "back", and as a file when somebody prints it.
const entitle = (name = $(`[data-tab="${pageName()}"] span, [data-sub="${pageName()}"]`).textContent) => { document.title = `BlueGuardian AI · ${name}`; };
function address(further) {
  const { n = Date.now(), first = true } = history.state ?? {}, page = pageName();
  here = further ? Date.now() : n;
  const link = $('#model').open ? $('#model').dataset.link : page === 'dashboard' ? location.pathname : '#' + page;
  try { history[further ? 'pushState' : 'replaceState']({ n: here, page, first: first && !further }, '', link); } catch {} // Safari: not more than 100 times in 30 seconds
  entitle();
}
// "Back" closes the window on top, like Esc, and turns the presentation one slide back. With no window open it goes to the page before,
// to the place where it was left. So a wrong press in the middle of a show does not lead out of the app.
let onTop = null, tries; // the window that is about to close
function closeTop() {
  const top = onTop;
  onTop = null;
  if (top.id === 'present' && slideBack()) return;
  if (top.requestClose) top.requestClose();
  else if (top.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close();
}
// Before that the browser goes forward again, to the step of this page. A new step would not do: browsers skip those that a page adds
// without a press. And they do not listen while their own step is not over yet: so a moment later, and again if need be.
function comeBack() {
  if (!onTop) return;
  if (history.state?.n === here || !tries--) return closeTop();
  history[history.state?.n < here ? 'forward' : 'back']();
  setTimeout(comeBack, 400);
}
addEventListener('popstate', ({ state, hasUAVisualTransition: still }) => {
  if (!state) return; // somebody has typed or pressed a link: see hashchange
  const top = onTop ?? document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('dialog[open]') ?? document.querySelector('dialog[open]');
  if (state.n !== here && top) {
    if (!onTop) tries = 5;
    onTop = top;
    setTimeout(comeBack, 30);
  } else if (onTop) closeTop();
  else if (state.page === pageName()) { // a window was open over this page
    if (state.n < here) setTimeout(() => history.back(), 30);
    here = state.n;
  } else {
    const part = PARTS.includes(state.page);
    if (part) setSub(state.page);
    show(part ? 'ideas' : state.page, state, still);
  }
});
function render() {
  const todo = allPhotos().filter(p => !p.label).length;
  $('#todo-count').textContent = todo;
  $('#todo-count').hidden = !todo;
  pages[current]();
}
const refresh = () => { save(); render(); analyzeRest(); };
// Draws only the parts of a box that have changed. The others stay, with their pictures, and the keyboard keeps its place.
const buttons = box => [...box.querySelectorAll('a, button, input, select')];
function put(box, html) {
  const fresh = document.createElement('template'), old = [...box.children], at = document.activeElement;
  fresh.innerHTML = html;
  const parts = [...fresh.content.children];
  parts.forEach((el, i) => {
    const was = old[i], n = was?.contains(at) ? buttons(was).indexOf(at) : -1;
    if (!was) box.append(el); else if (!was.isEqualNode(el)) was.replaceWith(el);
    if (n >= 0 && !at.isConnected) buttons(el)[n]?.focus({ preventScroll: true });
  });
  for (const el of old.slice(parts.length)) el.remove();
}

// Dialogs grow out of, and shrink back into, whatever was pressed to open them. A modal dialog is centred,
// so the origin is the press point measured from the middle of the screen; no layout is needed yet.
let press;
addEventListener('pointerdown', e => press = e, true);
addEventListener('beforetoggle', e => {
  if (!(e.target instanceof HTMLDialogElement) || e.newState !== 'open' || !press) return;
  e.target.style.transformOrigin = `calc(50% + ${press.clientX - innerWidth / 2}px) calc(50% + ${press.clientY - innerHeight / 2}px)`;
  overFirst();
}, true);
// A window over the app's first page gets a step of its own in the browser's history: "back" must close it, not lead to another website.
// If a link has opened it, that comes with the first press: without one the browser would skip the step.
function overFirst() {
  if (!history.state?.first || onTop) return;
  const link = location.href;
  address(); // this step is the page
  address(true); // and this one what is open over it
  history.replaceState(history.state, '', link);
}
for (const type of ['click', 'keydown']) addEventListener(type, () => document.querySelector('dialog[open]') && overFirst(), true);

// Many people double-click everything. The second click belongs to the window of the first: it must not press what has just come up
// there (the first slide would be skipped), or what lay behind (another visit would open after "Save"). The same goes for Enter held down.
const windowOf = e => e.target.closest?.('dialog') ?? null;
let clicked, entered;
for (const type of ['mousedown', 'click', 'dblclick']) addEventListener(type, e => {
  if (!e.detail) return; // by a key, or by the app itself
  const at = windowOf(e), again = clicked && e.timeStamp - clicked.time < 500 && Math.hypot(e.clientX - clicked.x, e.clientY - clicked.y) < 30;
  if (again && at !== clicked.at) { e.preventDefault(); e.stopImmediatePropagation(); }
  else if (type === 'click') clicked = { at, time: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (!e.repeat) entered = windowOf(e);
  else if (windowOf(e) !== entered) e.preventDefault();
  // On a phone it puts the keyboard away, and no more: it would save a visit that has only a name yet, or share one at once.
  if (e.target.matches?.(':is(#obs-form, #share-form) input, #com-search') && matchMedia('(pointer: coarse)').matches) { e.preventDefault(); e.target.blur(); }
}, true);

// A form that opens: on a computer people can type at once. On a phone the keyboard would cover half of it, so it waits to be asked.
const typeInto = field => !field.value && matchMedia('(hover: hover)').matches && field.focus();

// Segmented control: the knob slides to the active button and stretches 12% on the way.
function placeKnob(seg, move) {
  for (const b of seg.children) b.setAttribute('aria-pressed', b.classList.contains('active')); // for a screen reader
  const a = seg.querySelector('.active');
  if (!a?.offsetWidth) return;
  seg.style.setProperty('--x', a.offsetLeft + 'px');
  seg.style.setProperty('--w', a.offsetWidth + 'px');
  seg.classList.add('ready');
  if (move) seg.animate({ scale: [1, '1.12 1', 1] }, { duration: 250, easing: 'ease-in-out', pseudoElement: '::before' });
}

// ---------- shared ----------

function sites() {
  const m = new Map();
  for (const o of [...db.observations].sort((a, b) => b.date.localeCompare(a.date))) {
    const last = m.get(o.site);
    if (!last) m.set(o.site, o);
    else if (last.lat == null && o.lat != null) m.set(o.site, { ...last, lat: o.lat, lon: o.lon }); // the place was left out the last time
  }
  return m; // site name -> latest observation, the beach visited last first
}
const byTime = (a, b) => a.date.localeCompare(b.date);
const visitsAt = site => db.observations.filter(o => o.site === site).sort(byTime);
const lastCount = visits => surveys(visits).at(-1); // oldest first: the visit that says how much litter lies there now
// The school's own clean-ups that say how many pieces they picked up, and how many that is.
function cleanUps(visits) { // where several have counted the same pieces (`same`), the last one speaks for all of them
  const all = visits.filter(o => !o.demo && o.stage === 'action' && o.litter), again = together(all.filter(o => o.same)).flatMap(list => list.sort(byTime).slice(0, -1));
  return all.filter(o => !again.includes(o));
}
const pickedUp = visits => cleanUps(visits).reduce((n, o) => n + o.litter, 0);

// The beach somebody chose, or recorded last, is the one every page shows, also after a reload.
const chooseSite = site => { sessionStorage.site = site; sessionStorage.removeItem('twin'); };
// Until then a page opens with the beach visited last that has what it shows (the best wish first). The example comes after the school's own.
function opensWith(...wishes) {
  const names = [...sites().keys()], all = names.map(visitsAt);
  for (const demo of [false, true]) for (const shows of wishes) {
    const i = all.findIndex(v => v.every(o => o.demo) === demo && shows(v));
    if (i >= 0) return names[i];
  }
  return names[0] ?? '';
}
const measured = r => complete(r) && change(r.before.litter, r.after.litter); // a round whose result is a number
const followed = visits => surveys(visits).length > 1; // counted more than once: there is something to watch
function fillSiteSelect(sel, redraw, ...wishes) {
  const names = [...sites().keys()];
  put(sel, names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')); // without a value it would be the text, which a browser may translate
  sel.hidden = !names.length;
  sel.value = names.includes(sessionStorage.site) ? sessionStorage.site : opensWith(...wishes);
  sel.onchange = () => { chooseSite(sel.value); redraw(); };
}

function classShare(obsList) {
  const counts = Object.fromEntries(CLASSES.map(c => [c.id, 0]));
  let n = 0;
  for (const o of obsList) for (const p of o.photos) {
    const r = classify(p);
    if (r) { counts[r.final]++; n++; }
  }
  return { counts, n };
}
const wastePct = obsList => {
  const s = classShare(obsList);
  return s.n ? Math.round(((s.counts.plastic + s.counts.other) / s.n) * 100) : null;
};

const popDigits = v => (typeof v === 'number' ? [...show2(v)].map((ch, i) => `<span class="pop-digit" style="--i:${i}">${ch}</span>`).join('') : v);
const tile = (value, label) => `<div class="tile"><span>${label}</span><b>${popDigits(value)}</b></div>`;

// Toast: one line at the bottom, gone after a moment. An error one is red and shakes once.
let toastTimer;
function toast(text, bad = false) {
  const el = $('#toast');
  el.querySelector('span').textContent = text;
  el.classList.toggle('bad', bad);
  el.querySelector('use').setAttribute('href', bad ? '#i-x' : '#i-check');
  el.showPopover();
  if (bad) { el.classList.remove('shake'); requestAnimationFrame(() => el.classList.add('shake')); navigator.vibrate?.([10, 40, 10]); }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidePopover(), Math.max(bad ? 4000 : 2600, text.length * 60)); // as long as it takes to read
}
$('#toast').onclick = () => $('#toast').hidePopover();
// A question in the app's own look and language: the browser's confirm() box speaks the browser's language and names
// the web address. Resolves to true or false; with `input`, to what was typed, or null.
const askDlg = $('#ask');
function ask(text, { ok, no = t('cancel'), danger = false, input = false } = {}) {
  const field = $('#ask-input');
  $('#ask-text').textContent = text;
  $('#ask-ok').textContent = ok;
  $('#ask-no').textContent = no;
  $('#ask-ok').className = 'btn ' + (danger ? 'danger solid' : 'primary');
  field.hidden = !input;
  field.value = '';
  askDlg.returnValue = '';
  askDlg.showModal();
  (input ? field : $('#ask-no')).focus(); // so Enter does not delete anything by accident
  return new Promise(done => askDlg.addEventListener('close', () => {
    const yes = askDlg.returnValue === 'ok';
    done(input ? (yes && field.value.trim()) || null : yes);
  }, { once: true }));
}
$('#ask-no').onclick = () => askDlg.close('');
const shake = el => { el.classList.remove('shake'); requestAnimationFrame(() => el.classList.add('shake')); };
// Text state swap: the old words blur out, the new ones blur in.
async function swapText(el, text) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (el.textContent = text);
  await el.animate({ opacity: [1, 0], filter: ['none', 'blur(4px)'], translate: ['0 0', '0 -4px'] }, { duration: 140, easing: 'ease-in' }).finished;
  el.textContent = text;
  el.animate({ opacity: [0, 1], filter: ['blur(4px)', 'none'], translate: ['0 4px', '0 0'] }, { duration: 200, easing: 'cubic-bezier(.2, .7, .2, 1)' });
}

// Tooltips (data-tip): after one has been shown, the next ones skip the delay for a short while.
let tipAt = 0, tipTimer;
addEventListener('pointerover', e => { if (e.target.closest('[data-tip]')) tipAt = performance.now(); });
addEventListener('pointerout', e => {
  if (!e.target.closest('[data-tip]') || performance.now() - tipAt < 500) return; // left before it showed
  document.documentElement.classList.add('tips-warm');
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => document.documentElement.classList.remove('tips-warm'), 600);
});

// Input clear: the text dissolves, then the field is empty and focused.
document.querySelectorAll('.clear-wrap .clear').forEach(b => b.onclick = () => {
  const input = b.previousElementSibling;
  input.classList.add('dissolve');
  setTimeout(() => {
    input.classList.remove('dissolve');
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }, 280);
});
const thumbs = (o, cls = '') =>
  `<div class="thumbs ${cls}">${o.photos.slice(0, 4).map(p => `<img src="${api.photoUrl(p.file)}" loading="lazy" alt="">`).join('')}</div>`;
const MORE = SENSED.filter(k => k !== 'temp' && k !== 'ph'); // what else a kit may measure: a visit has only what was measured
const inUnit = (k, n) => show2(n) + SENSORS[k].unit;
const inItems = n => `${show2(n)} ${t(n === 1 ? 'item' : 'items')}`;
const itemsOf = o => (o.stage === 'action' ? `${show2(o.litter)} ${t('twinPicked', { n: o.litter })}` : inItems(o.litter)); // of a visit
// `o` is a local visit or a shared one; both carry temp, ph and litter.
const metrics = o => [
  o.temp != null && `<span>${icon('thermometer')}${show2(o.temp)}&nbsp;°C</span>`,
  o.ph != null && `<span>${icon('droplet')}pH ${show2(o.ph)}</span>`,
  MORE.some(k => o[k] != null) && `<span class="types">${MORE.filter(k => o[k] != null).map(k => `${t(SENSORS[k].name)}&nbsp;${inUnit(k, o[k])}`).join('&nbsp;· ')}</span>`,
  o.litter != null && `<span>${icon('trash')}${itemsOf(o)}</span>`,
  o.items && Object.keys(o.items).length && `<span class="types">${Object.entries(o.items).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([k, n]) => `${t('it_' + k)}&nbsp;${show2(n)}`).join('&nbsp;· ')}</span>`,
].filter(Boolean).join('');
const cleanItems = items => Object.fromEntries(Object.entries(items)
  .filter(([k, n]) => ITEM_KEYS.includes(k) && Number.isFinite(n) && n > 0).map(([k, n]) => [k, Math.round(n)]));
// Long lists start with one or two screens of cards; a button adds the next ones. Hundreds of cards at once stall a phone.
const PER_PAGE = { visits: 20, ai: 24, beaches: innerWidth < 600 ? 12 : 24 }, pageSize = { ...PER_PAGE };
function moreButton(box, list, total, redraw = render) {
  const left = total - pageSize[list];
  if (left <= 0) return;
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn more', textContent: t('showMore', { n: left }) });
  b.onclick = () => { pageSize[list] += PER_PAGE[list]; redraw(); };
  box.append(b);
}
const emptyState = (text, button, id, ic) =>
  `<div class="empty">${ic ? `<span class="empty-ic">${icon(ic)}</span>` : ''}<p>${text}</p>${button ? `<button class="btn primary" id="${id}">${button}</button>` : ''}</div>`;

// ---------- guide ----------

// The four steps tick themselves off from the student's own data (the example beach doesn't count).
function guideSteps() {
  const own = ownVisits(), photos = own.flatMap(o => o.photos);
  return [
    { key: 'Visit', done: own.length > 0, go: () => openObs(null) },
    { key: 'Photos', done: photos.length > 0, go: () => openObs(own.at(-1) ?? null) },
    { key: 'Check', done: photos.some(p => p.label), go: () => show('ai') },
    { key: 'Compare', done: own.some(o => rounds(visitsAt(o.site)).some(complete)), go: () => show('compare') },
  ];
}

function renderGuide() {
  const box = $('#guide'), steps = guideSteps(), next = steps.find(s => !s.done);
  if (next) sessionStorage.guide = 1;
  // All done: it says so until the app is closed. The next time the numbers have its place.
  box.hidden = localStorage.guide === 'off' || !next && !sessionStorage.guide;
  if (box.hidden) return;
  // Somebody who looks at the example wants to see its numbers first. The steps come first for those who begin.
  const looking = hasDemo() && !ownVisits().length, page = box.parentElement;
  if (looking !== (page.lastElementChild === box)) looking ? page.append(box) : $('#tiles').before(box);
  box.innerHTML = `
    <h2><span>${t('guideTitle')} <small>${steps.filter(s => s.done).length}/${steps.length}</small></span>
      <button class="btn" id="guide-hide">${t('guideHide')}</button></h2>
    ${next ? `<ol class="steps">${steps.map(s => `
      <li class="step ${s.done ? 'done' : s === next ? 'next' : ''}">
        <b>${t('step' + s.key)}</b><p>${t('step' + s.key + 'Text')}</p>
        ${s === next ? `<button class="btn primary" id="guide-go">${t('start')}${icon('arrow')}</button>` : ''}
      </li>`).join('')}</ol>` : `<p class="hint">${t('guideDone')}</p>
      <p class="guide-offline">${icon('screen')}${t('ckTitle')} <button class="link" id="guide-check">${t('ckGo')}${icon('arrow')}</button></p>`}
    ${(inside || apple && forgets) && !steps[0].done ? `<p class="guide-offline">${icon(inside ? 'globe' : 'share')}<span>${inside ? insideSays() : t('homeFirst')}</span></p>` : ''}
    ${offline?.ai && !inside ? `<p class="guide-offline">${icon('offline')}${t('offGuide')} <button class="link" id="guide-offline">${t('offGet')}${icon('arrow')}</button></p>` : ''}`;
  $('#guide-hide').onclick = () => { localStorage.guide = 'off'; renderGuide(); };
  if (next) $('#guide-go').onclick = next.go;
  $('#guide-offline')?.addEventListener('click', () => show('data'));
  $('#guide-check')?.addEventListener('click', () => { show('data'); $('#check-go').click(); });
}
$('#guide-open').onclick = () => {
  localStorage.removeItem('guide');
  sessionStorage.guide = 1;
  show('dashboard');
  startTour();
};

// ---------- first-run intro ----------

// Five slides in a scroll-snap row: swiping, the arrow keys and the buttons all move the same scroll.
// The pictures are small mock-ups of the app's own screens, so a new user meets what they are about to see.
function renderIntro(dlg) {
  const p = { plastic: 88, other: 8, clean: 3 };
  const cls = CLASSES.map(c => ({ ...c, p: p[c.id] ?? 1 })).sort((a, b) => b.p - a.p);
  const slides = [
    { c: 'blue', title: t('welcomeTitle'), text: t('introText'),
      art: `<img class="art-beach" src="img/beach.webp" alt=""><img class="art-beach" src="img/beach-litter.webp" alt="">
        <span class="m-brand"><img src="../build/favicon.png" alt=""><span><b>BlueGuardian AI</b><small>${t('tagline')}</small></span></span>` },
    { c: 'blue', title: t('stepVisit'), text: t('stepVisitText'),
      art: `<div class="mock m-visit"><img src="img/ev-cleanup.jpg" alt="">
        <div><b>${icon('pin')}${DEMO_SITE}</b><small>${t('stage_monitor')} · ${fmtDay(new Date())}</small>
        <span class="m-metrics"><span>${icon('thermometer')}24 °C</span><span>${icon('droplet')}pH ${show2(8.1)}</span><span>${icon('trash')}54 ${t('items')}</span></span></div></div>` },
    { c: 'purple', title: 'BlueVision AI', text: t('introAiText'),
      art: `<div class="mock m-ai"><img src="img/ev-plastic.jpg" alt="">
        <ul>${cls.map(c => `<li style="--c: ${c.color}; --w: ${c.p}%"><span>${c[lang]}</span><b>${c.p}%</b><i></i></li>`).join('')}</ul>
        <span class="m-ok">${icon('check')}${t('introCorrect')}</span></div>` },
    { c: 'green', title: t('stepCompare'), text: t('stepCompareText'),
      art: `<div class="mock m-cmp">
        <span class="m-bar" style="--c: var(--c-red); --h: 100%"><b>120</b><i></i><small>${t('stage_before')}</small></span>
        <span class="m-bar" style="--c: var(--c-green); --h: 15%"><b>18</b><i></i><small>${t('stage_after')}</small></span>
        <strong>−85%</strong></div>` },
    { c: 'orange', title: t('introShareTitle'), text: t('introShareText'), last: true,
      art: `<div class="mock m-com">
        <span class="m-tile"><small>${t('beaches')}</small><b>65</b></span><span class="m-tile"><small>${t('overLimit')}</small><b>63/65</b></span>
        <span class="m-row">${icon('pin')}<span><b>${DEMO_SITE}</b><small>${t('introYourSchool')}</small></span><em>18<small>/100 m</small></em></span></div>` },
  ];
  dlg.innerHTML = `<div class="intro" tabindex="-1" autofocus>
    <div class="intro-track" id="intro-track" tabindex="0" role="group" aria-labelledby="intro-title">${slides.map((s, i) => `
      <section class="slide" style="--c: var(--c-${s.c})" aria-label="${i + 1} / ${slides.length}" ${i ? 'inert' : ''}>
        <figure class="art">${s.art}</figure>
        ${i ? `<small class="kicker">${t('introStep', { n: i })}</small>` : ''}
        <h2 ${i ? '' : 'id="intro-title"'}>${s.title}</h2>
        <p>${s.text}</p>
        ${s.last ? `<div class="row"><button class="btn primary" id="welcome-demo">${t('welcomeDemo')}</button>
          <button class="btn" id="welcome-empty">${t('welcomeEmpty')}</button></div><small class="privacy">${t('welcomePrivacy')}</small>` : ''}
      </section>`).join('')}</div>
    <footer>
      <button class="btn ghost" id="intro-skip">${t('introSkip')}</button>
      <button class="btn" id="intro-back">${icon('back')}${t('introBack')}</button>
      <span class="intro-dots">${slides.map((_, i) => `<button aria-label="${i + 1} / ${slides.length}"></button>`).join('')}</span>
      <button class="btn primary" id="intro-next">${t('introNext')}${icon('arrow')}</button>
    </footer></div>`;
  const beach = [...dlg.querySelectorAll('.art-beach')]; // both pictures at once, and only then it is swept (style.css)
  Promise.allSettled(beach.map(img => img.decode())).then(() => beach[0].parentNode.classList.add('ready'));
  const track = $('#intro-track'), all = [...track.children], dots = [...dlg.querySelectorAll('.intro-dots button')];
  const at = () => Math.round(Math.abs(track.scrollLeft) / (track.clientWidth || 1)); // 0 wide until the dialog opens
  const go = i => track.scrollTo({ left: Math.max(0, Math.min(i, all.length - 1)) * track.clientWidth, behavior: 'smooth' });
  const mark = () => {
    const i = at(), last = i === all.length - 1;
    all.forEach((s, k) => { s.classList.toggle('on', k === i); s.inert = k !== i; });
    dots.forEach((d, k) => d.setAttribute('aria-current', k === i));
    dlg.classList.toggle('first', i === 0);
    dlg.classList.toggle('last', last);
  };
  track.onscroll = mark;
  mark();
  dots.forEach((d, k) => d.onclick = () => go(k));
  $('#intro-next').onclick = () => go(at() + 1);
  $('#intro-back').onclick = () => go(at() - 1);
  $('#intro-skip').onclick = () => go(all.length - 1);
  dlg.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(at() + (e.key === 'ArrowRight' ? 1 : -1)); } };
}

// ---------- tour ----------

// A spotlight walks over the menu, one button at a time. The dialog is modal, so the page behind cannot be clicked.
const TOUR = [
  ['#new-obs', 'newVisit', 'newVisitTip'],
  ['.tab[data-tab="dashboard"]', 'tabDashboard', 'dashHint'],
  ['.tab[data-tab="observations"]', 'tabVisits', 'visitsHint'],
  ['.tab[data-tab="ai"]', 'tabAi', 'tourAi'],
  ['.tab[data-tab="compare"]', 'tabCompare', 'compareHint'],
  ['.tab[data-tab="twin"]', 'tabTwin', 'twinHint'],
  ['.tab[data-tab="ideas"]', 'tabIdeas', 'tourIdeas'],
  ['.tab[data-tab="community"]', 'tabCommunity', 'communityHint'],
  ['.tab[data-tab="data"]', 'tabData', 'dataHint'],
  ['#guide-open', 'guide', 'tourGuide'],
];
const tour = $('#tour');
let stop = 0;
function tourStep(i) {
  stop = i;
  const [sel, title, text] = TOUR[i], last = i === TOUR.length - 1;
  const card = $('#tour-card'), hole = tour.querySelector('.tour-hole');
  card.innerHTML = `<small class="kicker">${i + 1} / ${TOUR.length}</small><h3>${t(title)}</h3><p>${t(text)}</p>
    <div class="row"><button class="btn ghost" id="tour-end">${t('close')}</button><span class="grow"></span>
      ${i ? `<button class="btn icon" id="tour-back" aria-label="${t('introBack')}">${icon('back')}</button>` : ''}
      <button class="btn primary" id="tour-next">${last ? t('tourDone') : t('introNext') + icon('arrow')}</button></div>`;
  $('#tour-end').onclick = () => tour.close();
  $('#tour-next').onclick = () => last ? tour.close() : tourStep(i + 1);
  if (i) $('#tour-back').onclick = () => tourStep(i - 1);
  $('#tour-next').focus();
  const target = $(sel).getClientRects().length ? $(sel) : $('#more-open'); // on a phone some pages are behind "More"
  const r = target.getBoundingClientRect(), pad = 5;
  Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
  // The card goes beside the button (sidebar), else above it (bottom bar), else below it (top bar).
  const cw = card.offsetWidth, ch = card.offsetHeight, gap = 16, m = 12;
  let x = r.left + r.width / 2 - cw / 2, y;
  if (innerWidth - r.right > cw + gap + m) { x = r.right + gap; y = r.top + r.height / 2 - ch / 2; }
  else if (r.top > ch + gap + m) y = r.top - pad - gap - ch;
  else y = r.bottom + pad + gap;
  card.style.left = Math.max(m, Math.min(x, innerWidth - cw - m)) + 'px';
  card.style.top = Math.max(m, Math.min(y, innerHeight - ch - m)) + 'px';
}
function startTour() {
  tour.classList.remove('moving');
  tour.showModal();
  tourStep(0);
  requestAnimationFrame(() => tour.classList.add('moving')); // place the first step without sliding to it
}
tour.onkeydown = e => {
  if (e.key === 'ArrowRight' && stop < TOUR.length - 1) tourStep(stop + 1);
  if (e.key === 'ArrowLeft' && stop) tourStep(stop - 1);
};
addEventListener('resize', () => { if (tour.open) tourStep(stop); });

// ---------- example data ----------

const DEMO_SITE = 'Symphonia Bay';
const DEMO = [
  { stage: 'monitor', days: 130, temp: 24.8, ph: 8.03, litter: 24, notes: 'demoWatch', photos: [], items: { butts: 8, caps: 5, bottles: 3, wrappers: 3, bags: 2, straws: 2, cans: 1 } },
  { stage: 'monitor', days: 88, temp: 23.6, ph: 8.04, litter: 35, notes: 'demoWatch', photos: [], items: { butts: 11, caps: 7, bottles: 5, wrappers: 5, bags: 3, straws: 2, cans: 2 } },
  { stage: 'before', days: 45, temp: 21.4, ph: 8.05, litter: 46, notes: 'demoBefore', photos: ['other_1', 'plastic_1', 'plastic_2', 'plastic_3'],
    items: { butts: 14, caps: 9, bottles: 7, wrappers: 6, bags: 4, straws: 3, cans: 3 } },
  { stage: 'action', days: 30, temp: 20.8, ph: 8.08, litter: null, notes: 'demoAction', photos: [] },
  { stage: 'after', days: 14, temp: 19.6, ph: 8.1, litter: 7, notes: 'demoAfter', photos: ['clean_1', 'clean_2', 'natural_1', 'natural_2'], items: { butts: 4, caps: 2, wrappers: 1 } },
];
const demoDay = d => localIso(Date.now() - d.days * DAY).slice(0, 11) + '10:30', DEMO_AT = { lat: 37.905, lon: 23.715 };
const hasDemo = () => db.observations.some(o => o.demo);

let demoLoading = false; // two clicks must not bring it twice
async function loadDemo() {
  if (hasDemo() || demoLoading) return;
  demoLoading = true;
  const picture = async name => {
    const res = await fetch(`demo/${name}.jpg`);
    if (!res.ok) throw new Error('no picture');
    return res;
  };
  try { // all of it or nothing
    const read = await json('./demo/read.json'); // the AI has read these already: nobody waits for its download to see the example
    const photo = async name => ({ file: await api.savePhoto(await (await picture(name)).arrayBuffer(), '.jpg'), emb: read[name], label: null });
    const visits = await Promise.all(DEMO.map(async d => ({
      id: crypto.randomUUID(), demo: true, site: DEMO_SITE, ...DEMO_AT, stage: d.stage,
      date: demoDay(d), temp: d.temp, ph: d.ph, litter: d.litter, notes: t(d.notes),
      photos: await Promise.all(d.photos.map(photo)), ...(d.items && { items: d.items }),
    })));
    db.observations.push(...visits);
    refresh();
    // On a computer the AI gets ready meanwhile for the visitor's own photos. A phone may be on mobile data: once it is needed.
    if (innerWidth > 1000 && !navigator.connection?.saveData) picture('clean_1').then(res => res.blob()).then(api.embed).catch(() => {});
  } catch { toast(t('demoFailed'), true); }
  demoLoading = false;
}

function clearDemo() {
  api.removePhotos(db.observations.filter(o => o.demo).flatMap(o => o.photos.map(p => p.file)));
  db.observations = db.observations.filter(o => !o.demo);
  refresh();
}
$('#demo-remove').onclick = clearDemo;
$('#install').onclick = async () => {
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $('#install-banner').hidden = true;
};
if (/Android/.test(navigator.userAgent)) $('#install-banner span').textContent = t('installPhone');
$('#install-later').onclick = () => { localStorage.installLater = 1; installPrompt = null; $('#install-banner').hidden = true; };
$('#demo-toggle').onclick = () => (hasDemo() ? clearDemo() : loadDemo());

// ---------- dashboard ----------

let map;
const OSM = () => L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, keepBuffer: 6, updateWhenZooming: false, className: 'base osm', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
});
const ESRI = () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19, keepBuffer: 6, updateWhenZooming: false, className: 'base', attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
});
// Esri's transparent label and road layers, drawn over the satellite photo for SMap. Esri serves tiles over
// HTTP/1.1 (6 connections per host), so these come from its second host and do not queue behind the photo tiles.
const ESRI_REF = name => L.tileLayer(`https://services.arcgisonline.com/ArcGIS/rest/services/Reference/${name}/MapServer/tile/{z}/{y}/{x}`, {
  maxZoom: 19, keepBuffer: 6, updateWhenZooming: false, zIndex: 2,
});
// SMap (satellite photo with roads and place names) by default. A three-part switch on the map shows which view
// is on (highlighted) and which one a click picks. The choice is remembered.
function baseMap(m) {
  const photo = ESRI(), sat = ESRI(), street = OSM(), roads = ESRI_REF('World_Transportation'), names = ESRI_REF('World_Boundaries_and_Places');
  const layers = { smap: L.layerGroup([photo, roads, names]), sat, street };
  // A picture that does not come is asked for twice more. While none is there at all, the map has the outline of Greece.
  const rough = on => m.getContainer().classList.toggle('rough', m.rough = on);
  const none = () => {
    if (m.getContainer().querySelector('.base .leaflet-tile-loaded')) return;
    m.outline ??= outline(m);
    rough(true);
    if (!m.seen && m.getZoom() > ROUGH + 2) m.setZoom(ROUGH);
  };
  let wait = setTimeout(none, 8000); // a wireless network without internet often does not even say no
  if (!navigator.onLine) none();
  for (const base of [photo, sat, street]) base.on('tileload', () => { m.seen = true; rough(false); }).on('tileerror', () => { clearTimeout(wait); wait = setTimeout(none, 1000); });
  for (const layer of [photo, sat, street, roads, names]) layer.on('tileerror', ({ tile }) => {
    tile.asked = (tile.asked ?? 0) + 1;
    if (tile.asked < 3) setTimeout(() => { if (tile.isConnected) tile.src = tile.src; }, 3000 * tile.asked); // the same address again: it loads anew
  });
  addEventListener('online', () => setTimeout(() => m.eachLayer(l => l instanceof L.GridLayer && l.redraw()), 1000));
  let mode = 'smap';
  try { if (localStorage.mapView in layers) mode = localStorage.mapView; } catch {} // new key: older choices are dropped, so everyone starts on SMap
  layers[mode].addTo(m);
  // Rubber band: the map can be dragged a little past the edge of the world, then springs back.
  m.setMaxBounds([[-85, -180], [85, 180]]);
  m.options.maxBoundsViscosity = 0.7;
  const Switch = L.Control.extend({
    onAdd() {
      const b = L.DomUtil.create('div', 'seg map-switch');
      b.innerHTML = `<button data-mode="smap">${icon('layers')}<span>SMap</span></button><button data-mode="sat">${icon('image')}<span>${t('mapSat')}</span></button><button data-mode="street">${icon('pin')}<span>${t('mapStreet')}</span></button>`;
      const mark = () => b.querySelectorAll('button').forEach(x => {
        x.classList.toggle('active', x.dataset.mode === mode);
        x.setAttribute('aria-pressed', x.dataset.mode === mode);
      });
      mark();
      L.DomEvent.disableClickPropagation(b);
      b.onclick = e => {
        const next = e.target.closest('button')?.dataset.mode;
        if (!next || next === mode) return;
        m.removeLayer(layers[mode]);
        mode = next;
        layers[mode].addTo(m);
        try { localStorage.mapView = mode; } catch {}
        mark();
        placeKnob(b, true);
      };
      return b;
    },
  });
  new Switch({ position: 'topright' }).addTo(m);
}
// The outline of Greece, as in the presentation, under the place of a map's pictures. It says on which coast a beach is, but
// not in which bay: from close up it goes away, and as long as nothing better is there (m.rough) no button leads that close.
const ROUGH = 10;
const greeceMap = () => json('./preset/greece.json').catch(() => null);
async function outline(m) {
  const g = await greeceMap();
  if (!g) return;
  const pane = m.createPane('outline'), far = () => { pane.hidden = m.getZoom() > ROUGH + 2; };
  for (const kind of ['near', 'land']) L.polygon(rings(g, kind), { pane: 'outline', className: kind, interactive: false }).addTo(m);
  m.on('zoomend', far);
  far();
}
const closer = (m, zoom) => Math.max(m.getZoom(), m.rough ? ROUGH : zoom);
const DEFAULT_VIEW = [[37.9, 23.73], 10];
const GREECE_VIEW = [[37.2, 23.9], 7]; // the community map waits for its data here: the tiles it ends up on, not Athens'
const PIN = { radius: 8, className: 'pin' }; // colors come from CSS

// Smooth maps: quarter-step zoom on the wheel and trackpad, a long soft glide after a drag.
const MAP_OPTS = { zoomControl: false, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 110, wheelDebounceTime: 20, inertiaDeceleration: 2400, easeLinearity: 0.15 };
// Did the mouse move, or only the page under it? The browser tells both alike, but the second from the same place on the screen.
const mouse = {};
addEventListener('mousemove', e => { mouse.moved = e.screenX !== mouse.x || e.screenY !== mouse.y; mouse.x = e.screenX; mouse.y = e.screenY; }, true);
// A map in a page that scrolls. On a touch screen a map as wide as the page would catch every finger that only wants to go on: so one
// finger scrolls the page, two move the map, and it says so. In full screen one finger moves it. And the wheel zooms only a map that the
// mouse has moved over: one that came under a resting mouse lets the page scroll on.
function inPage(m, box) {
  const hint = L.DomUtil.create('div', 'map-hint', box);
  hint.textContent = t('mapTwo');
  hint.setAttribute('aria-hidden', true);
  let from, later, meant = false;
  const on = (kind, does) => box.addEventListener(kind, does, { capture: true, passive: true }), one = shown => box.classList.toggle('one-finger', shown);
  on('touchstart', e => { from = e.touches[0]; if (e.touches[1]) one(false); });
  on('touchmove', ({ touches: [a, b] }) => {
    if (b || m.dragging.enabled() || Math.hypot(a.clientX - from.clientX, a.clientY - from.clientY) < 10) return;
    one(true);
    clearTimeout(later);
    later = setTimeout(one, 1400, false);
  });
  on('mousemove', () => { if (mouse.moved) meant = true; });
  on('mousedown', () => { meant = true; });
  on('mouseleave', e => { if (e.target === box) meant = false; });
  on('wheel', e => { if (!meant && !e.ctrlKey) e.stopPropagation(); }); // with the key: two fingers that spread on a trackpad
  const touch = matchMedia('(pointer: coarse)');
  const hands = () => m.dragging[touch.matches && document.fullscreenElement !== box && box.clientWidth > innerWidth * .6 ? 'disable' : 'enable']();
  touch.addEventListener('change', hands); // a laptop whose keyboard was taken off
  return hands;
}
// view null: no view until the first fitTo, so no tiles load for a place the map is about to leave.
function newMap(id, tools = true, view = DEFAULT_VIEW) {
  const m = L.map(id, MAP_OPTS), box = m.getContainer();
  // For a screen reader: a map with a name. The pins are for the eye, what they show is in the lists too.
  for (const [el, name, value] of [[box, 'role', 'region'], [box, 'aria-label', t('map')], [m.getPane('mapPane'), 'aria-hidden', true]]) el.setAttribute(name, value);
  L.control.zoom({ zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(m);
  box.dataset.rough = t('offMap'); // shown by style.css while the map has only its outline
  const scaled = () => box.classList.toggle('scaled', devicePixelRatio !== 1 || m.getZoom() % 1 !== 0); // its tiles, by the browser: see style.css
  const room = () => { box.classList.toggle('low', box.clientHeight <= 360); box.classList.toggle('slim', box.clientWidth <= 356); }; // where its legend stands
  const hands = inPage(m, box);
  m.on('zoomend', scaled);
  if (view) m.setView(...view);
  new ResizeObserver(() => { m.invalidateSize(); scaled(); room(); hands(); }).observe(box); // full screen, a turned phone, a card that grew
  baseMap(m);
  if (!tools) return m;
  m.pins = L.layerGroup().addTo(m);
  m.pts = [];
  // Under the zoom buttons: all beaches, my location, full screen.
  const Tools = L.Control.extend({
    onAdd() {
      const bar = L.DomUtil.create('div', 'leaflet-bar map-tools');
      const btn = (name, title, fn) => {
        const a = L.DomUtil.create('a', '', bar);
        a.href = '#';
        a.role = 'button';
        a.title = title;
        a.setAttribute('aria-label', title);
        a.innerHTML = icon(name);
        L.DomEvent.on(a, 'click', e => { L.DomEvent.preventDefault(e); fn(); });
      };
      btn('fit', t('mapFit'), () => fitTo(m, m.pts));
      if (navigator.geolocation) btn('locate', t('mapMe'), () => m.locate({ enableHighAccuracy: true }));
      if (document.fullscreenEnabled) btn('expand', t('mapFull'), () =>
        (document.fullscreenElement ? document.exitFullscreen() : m.getContainer().requestFullscreen()));
      L.DomEvent.disableClickPropagation(bar);
      return bar;
    },
  });
  new Tools({ position: 'topleft' }).addTo(m);
  let me;
  m.on('locationfound', e => {
    (me ??= L.circleMarker(e.latlng, { radius: 7, className: 'me', interactive: false }).addTo(m)).setLatLng(e.latlng);
    if (m.getSize().x) m.flyTo(e.latlng, closer(m, 12), { duration: 1.2 });
    else m.setView(e.latlng, closer(m, 12)); // its page was left before the answer came: a hidden map cannot fly
  });
  m.on('locationerror', () => toast(t('locateFail'), true));
  m.on('zoomend', () => m.pins.eachLayer(p => p.size && p.setRadius(p.size * pinScale(m))));
  m.on('popupopen', e => {
    const el = e.popup.getElement();
    wirePhotos(el);
    const cmp = el.querySelector('[data-cmp]');
    if (cmp) cmp.onclick = () => openCompare(cmp.dataset.cmp);
  });

  // Pin colour and size follow the litter count. Legend in the corner.
  const Legend = L.Control.extend({
    onAdd() {
      const d = L.DomUtil.create('div', 'map-legend');
      d.innerHTML = `<b>${t('litterItems')}</b>` +
        [`≤ ${EU_LIMIT} (${t('euShort')})`, `${EU_LIMIT + 1}–300`, '> 300'].map((r, i) => `<span><i class="dot" style="--c:var(--pin-${LITTER[i][1]});--size:${7 + i * 3}px"></i>${r}</span>`).join('') +
        `<span><i class="dot" style="--c:var(--accent);--size:9px"></i>${t('mapNoCount')}</span>`;
      return d;
    },
  });
  new Legend({ position: 'bottomleft' }).addTo(m);
  return m;
}

const LITTER = [[EU_LIMIT, 'good'], [300, 'warm'], [Infinity, 'bad']]; // green is what the EU calls a clean beach
const pinStyle = litter => litter == null ? PIN
  : { className: 'pin ' + LITTER.find(([max]) => litter <= max)[1], radius: Math.min(7 + Math.sqrt(litter) / 3, 16) };

// The first fit jumps straight to the pins, so only that view's tiles load (a fly-in from the default view
// fetched every zoom level on the way: 200 tiles instead of 30). Later fits glide.
function fitTo(m, pts) {
  m.pts = pts;
  if (!pts.length) return void (m.getZoom() === undefined && m.setView(...DEFAULT_VIEW)); // no pins: the default view
  m.invalidateSize();
  const opts = { maxZoom: m.rough ? ROUGH : 13, padding: [40, 40] };
  if (!m.getSize().x || !m.fitted) { m.fitted = !!m.getSize().x; return m.fitBounds(pts, { ...opts, animate: false }); } // hidden page: no size yet
  m.flyToBounds(pts, { ...opts, duration: 0.6 });
}

// Only when the pins are others than before: a map stays where somebody moved it, also when the AI has read another photo.
const fitNew = (m, pts) => { if (!m.fitted || String(pts) !== String(m.pts)) fitTo(m, pts); };

// Smaller while the map shows the whole country, so that neighbouring beaches stay apart.
const pinScale = m => Math.min(1, Math.max(.6, 1 - (9 - (m.getZoom() ?? 9)) * .13));
function pinAt(m, ll, litter) {
  const pin = L.circleMarker(ll, pinStyle(litter)).addTo(m.pins);
  pin.getElement()?.setAttribute('tabindex', -1); // Chrome's Tab key would stop at every pin: the beaches are also in a list, and there it works
  pin.size = pin.getRadius();
  return pin.setRadius(pin.size * pinScale(m));
}

// A beach pin: name on hover; a click flies in, then opens the popup with its photos.
function addPin(m, ll, litter, name, html) {
  const pin = pinAt(m, ll, litter)
    .bindTooltip(esc(name), { direction: 'top', offset: [0, -10], className: 'map-tip' });
  pin.on('click', () => {
    m.closePopup();
    pin.closeTooltip();
    m.once('moveend', () => L.popup({ maxWidth: 300, minWidth: 250, offset: [0, -4], autoPanPaddingTopLeft: [56, 64], autoPanPaddingBottomRight: [20, 20] }).setLatLng(ll).setContent(html).openOn(m));
    m.flyTo(ll, closer(m, 12), { duration: 0.8 });
  });
  return pin;
}

// Popup body: photos (a click opens them full size), when, what was measured, the last count if that was another day, and one action.
function popupHtml({ name, sub, o, photos, count, action }) {
  const shown = photos.slice(0, 4);
  return `<div class="pop">
    ${photos.length ? `<div class="pop-photos" data-photos="${esc(JSON.stringify(photos))}" data-cap="${esc(name)}">${shown.map((u, i) => `
      <button data-i="${i}" aria-label="${t('photoOf', { i: i + 1, n: photos.length })}"><img src="${u}" alt="" loading="lazy">${i === shown.length - 1 && photos.length > shown.length ? `<span>+${photos.length - shown.length}</span>` : ''}</button>`).join('')}
    </div>` : ''}
    <h3>${esc(name)} <span class="stage ${o.stage}">${stage(o.stage)}</span></h3>
    <p class="sub">${sub}</p>
    <p class="metrics">${metrics(o)}</p>
    ${count ? `<p class="metrics"><span>${icon('trash')}${inItems(count.litter)} · ${dayMonth(count.date)}</span></p>` : ''}
    ${action}
  </div>`;
}

// ---------- photo viewer ----------

const viewer = $('#viewer');
let gallery = [], gi = 0, gcap = '';
function showPhoto(i) {
  gi = (i + gallery.length) % gallery.length;
  $('#viewer-img').src = gallery[gi];
  $('#viewer-cap').textContent = gallery.length > 1 ? `${gcap} · ${gi + 1} / ${gallery.length}` : gcap;
  $('#viewer-prev').hidden = $('#viewer-next').hidden = gallery.length < 2;
}
// Any element with data-photos (a JSON list of URLs): its buttons or images open the viewer at their index.
function wirePhotos(root) {
  root?.querySelectorAll('[data-photos] :is(button, img:not(button *))').forEach((el, _, all) => el.onclick = e => {
    e.stopPropagation();
    const box = el.closest('[data-photos]');
    gallery = JSON.parse(box.dataset.photos);
    gcap = box.dataset.cap;
    showPhoto(+(el.dataset.i ?? [...box.querySelectorAll('img')].indexOf(el)));
    viewer.showModal();
  });
}
// Directional slide: the next photo comes in from the side it was pushed towards.
const vImg = $('#viewer-img');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function slidePhoto(dir) {
  showPhoto(gi + dir);
  if (!reduceMotion()) vImg.animate({ opacity: [0, 1], translate: [`${dir * 48}px 0`, '0 0'] }, { duration: 260, easing: 'cubic-bezier(.2, .7, .2, 1)' });
}
$('#viewer-prev').onclick = () => slidePhoto(-1);
$('#viewer-next').onclick = () => slidePhoto(1);
$('#viewer-close').onclick = () => viewer.close();
viewer.onclick = e => { if (e.target === viewer) viewer.close(); }; // backdrop
viewer.onkeydown = e => {
  if (e.key === 'ArrowLeft') slidePhoto(-1);
  if (e.key === 'ArrowRight') slidePhoto(1);
};
// Swipe: the photo follows the finger. With a single photo it pulls like a rubber band. Let go and it springs back,
// starting at the finger's own speed; flung or dragged far enough, it slides on to the next photo.
const rubber = (x, dim = 300) => (1 - 1 / (Math.abs(x) * .55 / dim + 1)) * dim * Math.sign(x);
function spring(el, from, v0) { // critically damped spring, in 60 fps keyframes; v0 in px/s
  const k = 420, c = 2 * Math.sqrt(k), frames = [];
  for (let x = from, v = v0, i = 0; i < 90 && (Math.abs(x) > .3 || Math.abs(v) > 5); i++) {
    frames.push({ translate: `${x}px 0` });
    v += (-k * x - c * v) / 60;
    x += v / 60;
  }
  frames.push({ translate: '0 0' });
  el.style.translate = '';
  el.animate(frames, { duration: frames.length * 1000 / 60, easing: 'linear' });
}
let drag = null;
vImg.onpointerdown = e => {
  if (!e.isPrimary) return vImg.onpointerup(e); // a second finger: they enlarge the photo
  drag = { x0: e.clientX, x: e.clientX, t: e.timeStamp, v: 0 };
  vImg.setPointerCapture(e.pointerId);
};
vImg.onpointermove = e => {
  if (!drag) return;
  drag.v = .8 * ((e.clientX - drag.x) / Math.max(1, e.timeStamp - drag.t) * 1000) + .2 * drag.v; // px/s, smoothed
  drag.x = e.clientX;
  drag.t = e.timeStamp;
  const dx = drag.x - drag.x0;
  vImg.style.translate = `${gallery.length > 1 ? dx : rubber(dx)}px 0`;
};
vImg.onpointerup = vImg.onpointercancel = e => { // cancelled: the browser has taken over, to enlarge or to scroll
  if (!drag) return;
  const dx = drag.x - drag.x0, v = e.timeStamp - drag.t > 80 ? 0 : drag.v; // a finger that stopped has no speed left
  drag = null;
  if (gallery.length > 1 && e.type === 'pointerup' && (Math.abs(dx) > 90 || (Math.abs(v) > 600 && Math.abs(dx) > 20))) {
    vImg.style.translate = '';
    return slidePhoto(dx < 0 ? 1 : -1);
  }
  const from = gallery.length > 1 ? dx : rubber(dx);
  if (Math.abs(from) < 1 || reduceMotion()) return void (vImg.style.translate = '');
  spring(vImg, from, v);
};

// Reference beaches (src/preset/beaches.json, the Community map's published surveys): each one's latest record,
// to compare a school's count with. Loaded once; the dashboard redraws when they arrive.
let refBeaches = null;
const openCompare = site => { chooseSite(site); show('compare'); };
const refReady = Promise.all([json('./preset/beaches.json').then(rows => { refBeaches = groupBeaches(rows).filter(b => b.latest); }).catch(() => { refBeaches = []; }), loadSea().catch(() => {})]);
refReady.then(() => ['dashboard', 'twin'].includes(current) && render());
const kmBetween = (a, b, c, d) => { // great-circle distance in km
  const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
// n items per 100 m against the reference beaches: how many are dirtier, the median, and the nearest one (from Cyprus none is near).
function compareRef(n, lat, lon, skip) {
  const refs = (refBeaches ?? []).filter(b => b.site !== skip);
  if (!refs.length) return null;
  const vals = refs.map(b => b.latest.litter).sort((a, b) => a - b);
  const mid = vals.length >> 1;
  const near = lat == null ? null : refs.map(b => ({ b, km: kmBetween(lat, lon, b.lat, b.lon) })).filter(x => x.km < 200).sort((a, b) => a.km - b.km)[0];
  return { dirtier: vals.filter(x => x > n).length, of: vals.length, median: vals.length % 2 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2), near };
}

// Plain-language findings computed from the data. Each may carry a link to where the student can act on it.
// `only` limits them to one beach (the printed report).
function insights(only) {
  const out = [], quiet = []; // quiet: where nobody has been for a month
  // The dashboard speaks of the three beaches visited last, or a school with many beaches gets a wall of text. The one where the school's
  // newest clean-up was measured begins; if it is not among them, only that result is told.
  const names = only ? [only] : [...sites().keys()].slice(0, 3), first = only ?? opensWith(v => !v.every(o => o.demo) && rounds(v).some(measured));
  for (const site of new Set([first, ...names].filter(Boolean))) {
    const v = visitsAt(site), last = lastCount(v);
    const all = rounds(v), { before, after } = all.findLast(measured) ?? all.findLast(complete) ?? {};
    const c = change(before?.litter, after?.litter);
    if (c) {
      const vars = { site: esc(site), a: show2(before.litter), b: show2(after.litter), pct: Math.abs(c.pct ?? 0) };
      out.push({ go: 'compare', site, ...(c.diff < 0 ? { tone: 'good', text: t('insLitterDown', vars) }
        : c.diff > 0 ? { tone: 'bad', text: t(before.litter ? 'insLitterUp' : 'insLitterNew', vars) } : { text: t('insLitterSame', vars) }) });
    }
    if (!names.includes(site)) continue;
    // Counted again after the clean-up: how fast litter comes back says when the next one is due.
    if (after?.litter != null && last.date > after.date && last.litter > after.litter) out.push({ tone: last.litter > EU_LIMIT ? 'bad' : 'warm',
      text: t('insBack', { site: esc(site), a: show2(after.litter), b: show2(last.litter), n: Math.max(1, Math.round((new Date(last.date) - new Date(after.date)) / DAY)) }) + (last.litter > EU_LIMIT ? ' ' + t('insCleanNow') : '') });
    if (all.at(-1)?.before && !all.at(-1).after) out.push({ tone: 'todo', text: t('insNeedAfter', { site: esc(site) }) });
    const group = !only && groups(v.filter(o => !o.demo))[0];
    if (group) out.push({ tone: 'todo', go: 'observations', site, text: t('insUnite', { site: esc(site), n: group.length }) });
    const days = Math.floor((Date.now() - new Date(v.at(-1).date)) / DAY);
    if (days >= 30 && !v.at(-1).demo) quiet.push({ site: esc(site), n: days });
    // When it is over the limit (again), if litter comes back as fast as it did between the visits so far, and what prevents it: for one beach.
    const next = !out.some(f => f.go === 'twin') && pace(v), day = next && passes(next, EU_LIMIT), weeks = next && enough(next, EU_LIMIT);
    if (next && weeks !== 0) out.push({ tone: 'todo', go: 'twin', site,
      text: t(!day ? (weeks ? 'insKeep' : 'insKeepMore') : day < Date.now() ? 'insNextPast' : weeks ? 'insNext' : 'insNextMore', { site: esc(site), pace: paceSays(next), day: day && onDay(day), every: planName(weeks) }) });
    const place = sites().get(site), cmp = last && !out.some(f => f.go === 'community') && compareRef(last.litter, place.lat, place.lon);
    if (cmp) out.push({
      tone: tone(last.litter), go: 'community',
      text: t(last.litter > EU_LIMIT ? 'insRefOver' : cmp.dirtier === cmp.of ? 'insRefAll' : 'insRef', { site: esc(site), a: inItems(last.litter), x: timesLimit(last.litter), limit: EU_LIMIT, k: cmp.dirtier, of: cmp.of })
        + (cmp.near ? ' ' + t('insNear', { name: esc(cmp.near.b.name), m: show2(cmp.near.b.latest.litter), km: Math.round(cmp.near.km) }) : ''),
    });
    // Which way most of it came, once enough was counted by kind. What stops it there is in the Lab.
    const from = !out.some(f => f.go === 'ideas') && origins([counted(v)]), top = from.n >= 20 && from.ways[0];
    if (top) out.push({ go: 'ideas', site, text: t('insWay', { site: esc(site), from: top.from[lang === 'el' ? 0 : 1], pct: Math.round(top.share * 100) }) });
  }
  const all = only ? visitsAt(only) : db.observations, picked = pickedUp(all);
  if (picked > 1) out.push({ tone: 'good', text: t('insDone', { n: cleanUps(all).length, m: inItems(picked) }) });
  if (only) return out;
  const todo = allPhotos().filter(p => !p.label && p.emb).length;
  if (todo) out.push({ tone: 'todo', text: t('insTodo', { n: todo }), go: 'ai' });
  const share = classShare(db.observations);
  if (share.n >= 4) {
    const top = CLASSES.reduce((a, c) => (share.counts[c.id] > share.counts[a.id] ? c : a));
    out.push({ text: t('insTop', { cls: cname(top), pct: Math.round((share.counts[top.id] / share.n) * 100) }) });
  }
  // Not in the report: nobody knows when a sheet of paper is read.
  if (quiet.length) out.push({ text: quiet[1] ? t('insQuiet', { list: quiet.sort((a, b) => a.n - b.n).map(q => t('insQuietOne', q)).join(', ') }) : t('insStale', quiet[0]) });
  return out;
}

// What the data says, in numbers and in words.
function renderFindings() {
  const waste = wastePct(db.observations), found = insights(), box = $('#insights');
  put($('#tiles'), tile(sites().size, t('beaches')) + tile(db.observations.length, t('visits')) + tile(allPhotos().length, t('photos')) + tile(waste == null ? '—' : waste + '%', t('wastePhotos')));
  box.hidden = !found.length;
  if (!box.firstElementChild) box.innerHTML = `<h2>${t('insights')}</h2><ul></ul>`;
  put(box.lastElementChild, found.map(f => `
    <li class="${f.tone ?? ''}"><i class="dot"></i><span>${f.text}</span>
      ${f.go ? `<button data-go="${f.go}" data-site="${esc(f.site ?? '')}">${t('tab' + { ai: 'Ai', compare: 'Compare', community: 'Community', ideas: 'Ideas', twin: 'Twin', observations: 'Visits' }[f.go])}${icon('arrow')}</button>` : ''}</li>`).join(''));
  const to = { observations: seeGroups, ideas: site => openWays(`own:${site}`), twin: site => { goAhead = true; openTwin(site); } };
  box.querySelectorAll('button').forEach(b => { b.onclick = () => { const { go, site } = b.dataset; if (to[go]) to[go](site); else if (site) openCompare(site); else show(go); }; });
}

function renderDashboard() {
  $('#draft-banner').hidden = !keptDraft;
  if (keptDraft) $('#draft-text').textContent = t('draftKept', { site: keptDraft.draft.site || t('noName') });
  $('#demo-banner').hidden = !hasDemo();
  const alone = uncopied().length; // they exist only here
  $('#copy-banner').hidden = !alone;
  if (!inside) $('#copy-banner > span').textContent = t(forgets ? 'copyHint' : 'copyOnly');
  $('#install-banner').hidden = !installPrompt || !ownVisits().length || !!alone; // one after the other
  renderGuide();
  renderFindings();

  map ??= newMap('map', true, null); // its first view comes from fitTo below
  map.pins.clearLayers();
  const pts = [];
  const beaches = [...sites()].filter(([, o]) => o.lat != null).map(([name, o]) => ({ name, o, visits: visitsAt(name) })).map(b => ({ ...b, count: lastCount(b.visits) }));
  for (const { name, o, visits, count } of beaches.sort((a, b) => (b.count?.litter ?? 0) - (a.count?.litter ?? 0))) { // the small pins last, on top
    pts.push([o.lat, o.lon]);
    const photos = visits.flatMap(v => v.photos.map(p => api.photoUrl(p.file)));
    addPin(map, [o.lat, o.lon], count?.litter, name, popupHtml({ name, o, photos, count: count?.id !== o.id && count,
      sub: `${fmtDate(o.date)} · ${t('nPhotos', { n: photos.length })}`,
      action: `<button class="btn" data-cmp="${esc(name)}">${t('tabCompare')}${icon('arrow')}</button>` }));
  }
  setTimeout(() => fitNew(map, pts));

  fillSiteSelect($('#dash-site'), renderSiteCharts, followed, lastCount, v => v.some(o => o.temp != null || o.ph != null));
  $('#dash-twin').onclick = () => openTwin($('#dash-site').value);
  renderSiteCharts();
}

// The charts of one beach, for the dashboard and for the printed report. Each is { points, draw(width) }, or null without data.
const euLimit = () => ({ value: EU_LIMIT, labels: t('euLimit', { limit: EU_LIMIT }).split(': ') });
function beachCharts(site) {
  const obs = visitsAt(site), named = o => (o.stage === 'monitor' ? '' : stage(o.stage));
  const say = (o, value) => [fmtDay(o.date), named(o), value].filter(Boolean).join(' · ');
  const lying = surveys(obs); // what a clean-up picked up is no litter there: a line instead of a column, if other visits have a count
  let year; // written under the first visit of each year
  const visits = obs.filter(o => o.litter != null || o.stage === 'action').map(o => {
    const y = new Date(o.date).getFullYear(), under = named(o) || (y === year ? '' : `${y}`);
    year = y;
    return { value: lying.includes(o) ? o.litter : null, mark: !lying.includes(o), stage: o.stage !== 'monitor', labels: [dayMonth(o.date), under], say: say(o, o.litter != null && itemsOf(o)) };
  });
  const over = (key, format, more) => {
    const points = obs.filter(o => o[key] != null).map(o => ({ value: o[key], at: +new Date(o.date), label: dayMonth(o.date), say: say(o, format(o[key])) }));
    return points.length ? { points, usual: !!more.band, draw: (width, height) => line(points, { width, height, format: show2, ...more }) } : null;
  };
  const place = obs.findLast(o => o.lat != null), here = ms => usualOn(place?.lat, place?.lon, ms);
  const last = lastCount(obs), refs = last ? (refBeaches ?? []).map(b => b.latest.litter) : [];
  return {
    litter: last ? { points: visits, draw: (width, height) => columns(visits, { width, height, limit: euLimit(), format: show2, name: t('chartLitter') }) } : null,
    place: refs.length ? { cmp: compareRef(last.litter, place?.lat, place?.lon), draw: width => strip(refs, { value: last.litter, label: site }, { width, limit: euLimit(), format: show2, name: t('chartPlace', { n: refs.length }) }) } : null,
    temp: over('temp', v => `${show2(v)} °C`, { name: t('temp'), band: here(Date.now()) && { at: here, label: t('tempUsual') } }),
    ph: over('ph', v => `pH ${show2(v)}`, { name: 'pH', band: { from: 7.9, to: 8.3, label: t('phUsual') } }),
    sea: seaChart(place?.lat, place?.lon),
  };
}
// How the sea at a place has warmed since 1980 (sea.js): what it was like, and a stripe for every year.
const degrees = v => `${v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0°C`; // no line may end between the two
function seaChart(lat, lon) {
  const sea = yearsAt(lat, lon), points = sea?.years.map((value, i) => ({ value, label: `${sea.since + i}`, say: `${sea.since + i} · ${degrees(value)}` }));
  return sea && { points, facts: { since: sea.since, then: degrees(sea.then), now: degrees(sea.now), more: degrees(sea.more) },
    draw: (width, height, edge) => stripes(points, { width, height, edge, then: sea.then, now: sea.now, format: degrees, name: t('seaYears') }) };
}
const seaText = ({ more, since }) => `<b>+${more}</b> ${t('seaSince', { since })} <small>(Copernicus)</small>`;
// Whose sea the slide and the answer to a jury are about: that of the school's last visit by the sea, or the example's.
const seaPlace = () => ownVisits().filter(o => yearsAt(o.lat, o.lon)).sort((a, b) => b.date.localeCompare(a.date))[0] ?? { site: DEMO_SITE, ...DEMO_AT, demo: true };
// The categories of the photos of some visits: one bar and what each part of it is.
const classBar = obs => sharesHtml(CLASSES.map(c => classShare(obs).counts[c.id]), ai);

function renderSiteCharts() {
  const site = $('#dash-site').value, charts = beachCharts(site);
  $('#charts').hidden = $('#dash-twin').hidden = !site;
  $('#charts-empty').hidden = !!(charts.litter || charts.temp || charts.ph);
  $('#charts-empty').textContent = t(site ? 'noNumbers' : 'noData');
  for (const [key, c] of Object.entries(charts)) {
    const figure = $('#chart-' + key);
    figure.hidden = !c;
    if (c) plot(figure.lastElementChild, c.draw, c.points);
  }
  if (charts.place) $('#chart-place figcaption').innerHTML = placeText(charts.place.cmp);
  if (charts.sea) $('#chart-sea figcaption').innerHTML = `${t('seaHere')}: ${seaText(charts.sea.facts)}`;
  $('#chart-temp small').hidden = !charts.temp?.usual;
  renderClasses();
}
function renderClasses() {
  const visits = visitsAt($('#dash-site').value), { n } = classShare(visits);
  $('#chart-classes').hidden = !n;
  $('#classes-count').textContent = `(${n})`;
  if (n) $('#chart-classes div').innerHTML = classBar(visits);
}
const placeText = cmp => t('chartCleaner', { k: `<b>${cmp.dirtier}</b>`, of: cmp.of });

// ---------- observations ----------

// Several visits of one beach and day, with a count each: groups of a class. If they shared the 100 metres among them, their counts belong
// together. `same`: somebody has said that each of them counted all of it.
const groups = (visits = ownVisits()) => together(visits).filter(list => !list.every(o => o.same));
const counts = list => list.filter(o => o.litter != null).sort(byTime).map(o => o.litter);
function askUnite(first, list) {
  const n = counts(list), all = `<b>${inItems(n.reduce((a, b) => a + b))}</b>`;
  return `<div class="banner install" data-unite="${esc(first.id)}"><span>${t('uniteAsk', { site: `<b>${esc(first.site)}</b>`, day: fmtDay(first.date), n: list.length, sum: n.length > 9 ? all : `${n.map(show2).join(' + ')} = ${all}` })}</span>
    <span class="acts"><button type="button" class="btn primary">${t('uniteYes')}</button><button type="button" class="btn">${t('uniteNo')}</button></span></div>`;
}
function unite(list) {
  if (keptDraft && list.some(o => o.id === keptDraft.id)) { reopenDraft(); return toast(t('draftFirst')); }
  const one = { id: crypto.randomUUID(), ...united(list, Object.fromEntries(SENSED.map(k => [k, SENSORS[k].digits]))) }, [first, ...others] = list.filter(o => o.shared);
  if (first) one.shared = { ...first.shared, old: true }; // on the shared map it takes the place of the first one, the others go
  takeBack(...others.map(o => o.shared));
  for (const o of others) delete o.shared;
  db.observations = db.observations.filter(o => !one.parts.includes(o.id)).concat(one);
  union = { one, list, on: one.shared };
  chooseSite(one.site);
  refresh();
  $('#unite-undo')?.focus();
  if (first) toast(t('shareOld'));
}
let toGroups = false; // somebody came to answer that question: the page opens at it
const newestFirst = () => [...db.observations].sort((a, b) => b.date.localeCompare(a.date));
function seeGroups() {
  const all = groups().flat();
  pageSize.visits = Math.max(pageSize.visits, newestFirst().findIndex(o => all.includes(o)) + 1);
  toGroups = true;
  show('observations');
}
function renderObservations() {
  const list = newestFirst(), asks = new Map(groups().map(g => [list.find(o => g.includes(o)), g])); // over the first card of a group
  put($('#obs-list'), list.length ? list.slice(0, pageSize.visits).map(o => {
    const share = classShare([o]);
    return `${asks.has(o) ? askUnite(o, asks.get(o)) : ''}${o === union?.one && o.shared === union.on ? `<div class="banner install"><span id="unite-says">${t('uniteDone', { n: union.list.length, sum: itemsOf(o) })}</span><button type="button" class="btn" id="unite-undo" aria-describedby="unite-says">${icon('back')}${t('undo')}</button></div>` : ''}
      <div class="obs card" data-id="${esc(o.id)}">
        ${thumbs(o)}
        <div class="grow">
          <h2><button type="button" class="obs-open">${esc(o.site)}</button> <span class="stage ${o.stage}">${stage(o.stage)}</span>${o.demo ? `<span class="example">${t('example')}</span>` : ''}</h2>
          <p>${fmtDate(o.date)}${o.photos.length ? ` · ${t('nPhotos', { n: o.photos.length })}` : ''}</p>
          <p class="metrics">
            ${metrics(o)}
            ${CLASSES.filter(c => share.counts[c.id]).map(c => `<span style="--c:${c.color}"><i class="dot"></i>${cname(c)}: ${share.counts[c.id]}</span>`).join('')}
          </p>
          ${o.notes ? `<p class="notes">${esc(o.notes)}</p>` : ''}
        </div>
        ${o.demo ? '' : !o.shared || o.shared.old
          ? `<button class="btn" data-share="${esc(o.id)}">${icon(o.shared ? 'refresh' : 'share')}${t(o.shared ? 'shareNew' : 'share')}</button>`
          : `<button class="btn shared" data-unshare="${esc(o.id)}" title="${t('unshare')}">${icon('check')}${t('shared')}</button>`}
      </div>`;
  }).join('') : emptyState(`<b>${t('visitsEmpty')}</b>${t('stepVisitText')}`, icon('plus') + t('newVisit'), 'empty-new', 'list'));
  moreButton($('#obs-list'), 'visits', list.length);
  if ($('#empty-new')) $('#empty-new').onclick = () => openObs(null);
  const byId = id => db.observations.find(o => o.id === id);
  // The mouse may press anywhere on the card; its name is a button, for the keyboard and for a screen reader.
  document.querySelectorAll('#obs-list .obs').forEach(el => { el.onclick = () => openObs(byId(el.dataset.id)); });
  // The other buttons sit inside the clickable card: stop the click from also opening the editor.
  document.querySelectorAll('[data-share]').forEach(b => b.onclick = e => { e.stopPropagation(); openShare(byId(b.dataset.share)); });
  document.querySelectorAll('[data-unshare]').forEach(b => b.onclick = e => { e.stopPropagation(); unshare(byId(b.dataset.unshare)); });
  document.querySelectorAll('[data-unite]').forEach(box => {
    const first = byId(box.dataset.unite), group = asks.get(first), [yes, no] = box.querySelectorAll('button');
    yes.onclick = () => unite(group);
    no.onclick = () => {
      for (const o of group) o.same = true;
      refresh();
      $(`#obs-list [data-id="${CSS.escape(first.id)}"] .obs-open`)?.focus();
      toast(t('uniteSame', { sum: inItems(counts(group).at(-1)) }));
    };
  });
  if ($('#unite-undo')) $('#unite-undo').onclick = () => {
    db.observations = db.observations.filter(o => o !== union.one).concat(union.list);
    union = null;
    refresh();
    $('[data-unite] button')?.focus();
  };
  if (toGroups) $('[data-unite]')?.scrollIntoView({ block: 'center' });
  toGroups = false;
}

let obsMap, obsMarker, draft, original, addedFiles;
let shots, ownDate; // what the added photos know about their time and place, and the date that the form itself has put there
let touched = false; // something was typed, picked or added since the form opened
const dlg = $('#obs-dialog');
const form = $('#obs-form').elements;

// Count by type: the item groups of the EU beach surveys (EMODnet), most common on Greek beaches first.
// When any type has a number, the litter total is their sum.
const ITEM_KEYS = ['butts', 'pieces', 'foam', 'string', 'caps', 'straws', 'sheets', 'wrappers', 'buds', 'bags', 'bottles',
  'sticks', 'packs', 'glass', 'cups', 'paper', 'lighters', 'cans', 'other'];
$('#obs-tally').innerHTML = ITEM_KEYS.map(k => `<div class="tally-row"><span id="tl-${k}" data-t="it_${k}"></span>
  <button type="button" class="btn icon" data-step="-1" data-k="${k}" aria-label="−1">${icon('minus')}</button>
  <input name="it_${k}" type="number" min="0" step="1" inputmode="numeric" aria-labelledby="tl-${k}">
  <button type="button" class="btn icon" data-step="1" data-k="${k}" aria-label="+1">${icon('plus')}</button></div>`).join('');
translate($('#obs-tally'));
const tallyItems = () => Object.fromEntries(ITEM_KEYS.map(k => [k, Math.max(0, Math.round(num(form['it_' + k].value) ?? 0))]).filter(([, n]) => n > 0));
let typed = ''; // the total that stood there before anything was counted by type
function syncTally() {
  const items = tallyItems(), sum = Object.values(items).reduce((s, n) => s + n, 0);
  if (sum > 0 && !form.litter.readOnly) typed = form.litter.value;
  if (sum > 0) form.litter.value = sum;
  else if (form.litter.readOnly) form.litter.value = typed; // the counts were the total: with none left it is what it was
  form.litter.readOnly = sum > 0;
}
$('#obs-tally').addEventListener('click', e => {
  const b = e.target.closest('[data-step]');
  if (!b) return;
  const input = form['it_' + b.dataset.k];
  input.value = Math.max(0, (num(input.value) ?? 0) + Number(b.dataset.step)) || '';
  syncTally();
  keepDraft();
});
$('#obs-tally').addEventListener('input', syncTally);
$('#obs-count').onclick = () => openCount({
  fields: Object.fromEntries(ITEM_KEYS.map(k => [k, form['it_' + k]])), limit: form.stage.value === 'action' ? null : EU_LIMIT,
  changed: () => { syncTally(); keepDraft(); }, done: () => { if (form.litter.readOnly) $('#obs-items').open = true; },
});

// `preset` pre-fills a new observation, e.g. the beach and stage when coming from Before / After.
// `kept` is a form that was open when the page closed.
function openObs(obs, preset = {}, kept = null) {
  if (keptDraft && !kept) { reopenDraft(); return toast(t('draftFirst')); } // one form at a time: never write over the kept one
  original = obs;
  draft = kept ? kept.draft : obs ? structuredClone(obs) : {
    id: crypto.randomUUID(), site: '', lat: null, lon: null, stage: 'monitor', date: localIso(Date.now()),
    temp: null, ph: null, litter: null, notes: '', photos: [], ...preset,
  };
  addedFiles = kept ? kept.added : [];
  [shots, ownDate] = [[], kept ? kept.ownDate : obs ? null : draft.date];
  touched = !!kept;
  comes(-coming);
  holdDraft();
  form.date.max = localIso(Date.now() + DAY); // a year typed as "26" is the year 26, and "2062" a slip
  for (const k of ['site', 'date', 'stage', 'litter', 'notes', ...SENSED]) form[k].value = draft[k] ?? '';
  for (const k of ITEM_KEYS) form['it_' + k].value = draft.items?.[k] ?? '';
  form.litter.readOnly = false;
  syncTally(); // with counts by type, the total is their sum
  typed = '';
  $('#obs-items').open = !!draft.items;
  $('#obs-more').open = MORE.some(k => draft[k] != null);
  $('#obs-title').textContent = t(obs ? 'editVisit' : 'newVisit');
  $('#obs-delete').hidden = !obs;
  $('#photo-note').textContent = '';
  $('#sites').innerHTML = [...sites().keys()].map(n => `<option value="${esc(n)}">`).join('');
  form.stage.onchange();
  tempHelp();
  dlg.showModal();
  dlg.querySelector('.dlg-body').scrollTop = 0;
  typeInto(form.site);

  if (!obsMap) {
    obsMap = newMap('obs-map', false);
    obsMap.on('click', e => { if (draft) { setLoc(e.latlng.lat, e.latlng.lng); keepDraft(); } }); // it can still be pressed while the form fades out
  }
  obsMarker?.remove();
  obsMarker = null;
  setTimeout(() => {
    if (!draft) return; // closed already
    obsMap.invalidateSize();
    form.site.onchange(); // a new visit at a known beach starts from that beach's location
    if (draft.lat != null) setLoc(draft.lat, draft.lon);
    else { $('#obs-loc').textContent = ''; obsMap.setView(...DEFAULT_VIEW); }
  });
  renderDraftPhotos();
  analyzeAll(draft.photos, drawCard);
}
$('#obs-kit').hidden = !canKit;
$('#obs-kit').onclick = () => openKit(found => {
  for (const k in found) form[k].value = found[k];
  if (MORE.some(k => k in found)) $('#obs-more').open = true;
  keepDraft();
});
// A number that cannot be: the browser points at it, but not into a closed fold. Then "Save" did nothing and did not say why.
$('#obs-form').addEventListener('invalid', e => {
  const fold = e.target.closest('details');
  if (!fold || fold.open) return;
  fold.open = true;
  setTimeout(() => $('#obs-form').reportValidity(), 350); // once the fold is all open (style.css), the browser can
}, true);
form.stage.onchange = () => {
  $('#stage-help').textContent = t('stageHelp_' + form.stage.value);
  $('#litter-help').textContent = t(form.stage.value === 'action' ? 'litterPicked' : 'litterHelp');
};
form.site.onchange = () => {
  if (!draft) return; // also sent when the form closes
  const prev = sites().get(form.site.value.trim());
  if (draft.lat == null && prev?.lat != null) setLoc(prev.lat, prev.lon);
};

// What the thermometer will probably say: what is usual at this beach in the month of the visit.
function tempHelp() {
  const date = form.date.value || Date.now(), here = draft && usualAt(draft.lat, draft.lon, date);
  $('#temp-help').textContent = here ? t('tempHere', { month: inMonth(date), from: show2(here.from), to: show2(here.to) }) : t('tempHelp');
}
form.date.onchange = tempHelp;

function setLoc(lat, lon) {
  draft.lat = Math.round(lat * 1e6) / 1e6;
  draft.lon = Math.round(lon * 1e6) / 1e6;
  tempHelp();
  obsMarker ??= L.circleMarker([lat, lon], PIN).addTo(obsMap);
  obsMarker.setLatLng([lat, lon]);
  obsMap.flyTo([lat, lon], closer(obsMap, 14), { duration: .6 }); // flies in an arc, not a straight jump
  $('#obs-loc').innerHTML = `${icon('pin')}${draft.lat}, ${draft.lon}`;
}

$('#obs-locate').hidden = !navigator.geolocation;
$('#obs-locate').onclick = () => {
  $('#obs-loc').textContent = t('locating'); // outdoors it takes a few seconds
  navigator.geolocation.getCurrentPosition(
    pos => { if (draft) { setLoc(pos.coords.latitude, pos.coords.longitude); keepDraft(); } },
    () => { $('#obs-loc').textContent = t('locateFail'); },
    { enableHighAccuracy: true, timeout: 10000 });
};

const draftCard = p => photoCard(p, {
  onChange: () => { renderDraftPhotos(); keepDraft(); },
  onRemove: photo => { draft.photos = draft.photos.filter(x => x !== photo); renderDraftPhotos(); keepDraft(); },
});
function renderDraftPhotos() {
  if (!draft) return; // closed while the AI was still reading its photos
  $('#obs-photos').replaceChildren(...draft.photos.map(draftCard));
}

// A visit is often written down later, at school. Its photos know the day and the spot, and near a beach of ours its name
// too: only what nobody has typed or picked. Gives back what it has filled in.
function fillFromPhotos() {
  const found = [], spot = shots.find(s => s.lat != null), days = Map.groupBy(shots.filter(s => s.date), s => s.date.slice(0, 10));
  if (spot && draft.lat == null) {
    const beach = !form.site.value.trim() && [...sites().values()].find(o => !o.demo && o.lat != null && kmBetween(o.lat, o.lon, spot.lat, spot.lon) < .5);
    if (beach) { form.site.value = beach.site; found.push(beach.site); }
    form.site.onchange(); // a beach that is known has its own spot
    if (draft.lat == null) setLoc(spot.lat, spot.lon);
    found.push(t('photoSpot'));
  }
  const day = [...days.values()].sort((a, b) => b.length - a.length)[0], date = day?.map(s => s.date).sort()[0]; // the day of most photos
  if (date && form.date.value === ownDate && Math.abs(new Date(date) - new Date(ownDate)) > 2 * 36e5) {
    form.date.value = ownDate = date;
    tempHelp();
    found.unshift(fmtDate(date));
  }
  return found;
}

// A big photo takes a phone a second. "Save" waits for all of them and says so: a visit saved earlier would miss the rest.
let coming = 0;
function comes(n) {
  coming += n;
  const save = $('#obs-form [type=submit]');
  save.disabled = coming > 0;
  save.textContent = coming ? t('photosComing', { n: coming }) : t('save');
}
async function addFiles(files) {
  if (!draft) return; // the form was closed while the computer's file window was open
  const mine = draft, photos = [], body = dlg.querySelector('.dlg-body'); // the dialog may be closed or reopened while photos are still being stored
  let bad = 0, full = false, away = false;
  comes(files.length);
  // Photos that were dropped, pasted or sent here from the gallery come to the end of the form: that is what it shows now.
  $('#obs-drop').scrollIntoView({ block: 'nearest' });
  const at = body.scrollTop;
  for (const f of files) {
    try {
      const [file, shot] = await Promise.all([storePhoto(f), taken(f)]), photo = { file, emb: null, label: null };
      if (mine !== draft) return void api.removePhotos([file]);
      addedFiles.push(file);
      shots.push(shot);
      photos.push(photo);
      draft.photos.push(photo);
      $('#obs-photos').append(draftCard(photo));
      keepDraft();
    } catch (e) { if (e.name === 'QuotaExceededError') full = true; else if (noNet(e)) away = true; else bad++; }
    if (mine !== draft) return;
    comes(-1);
  }
  const found = fillFromPhotos();
  $('#photo-note').textContent = [full ? t('saveFull') : away ? t('heicNoNet') : bad && t('badFiles', { n: bad }), found.length && t('photoFilled', { what: found.join(' · ') })].filter(Boolean).join(' ');
  // And all of them once they are in, if nobody has gone on writing meanwhile.
  if (photos.length && Math.abs(body.scrollTop - at) < 2) $('#obs-add-photos').parentElement.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
  keepDraft();
  await analyzeAll(photos, drawCard);
}

const filePhotos = $('#file-photos');
// So that the file window of a computer shows an iPhone's photos too. Phones count them as pictures anyway, and Safari opens them itself.
if (!navigator.vendor.startsWith('Apple') && !/Android/.test(navigator.userAgent)) for (const input of document.querySelectorAll('[accept="image/*"]')) input.accept += ',.heic,.heif';
$('#obs-add-photos').onclick = $('#obs-drop').onclick = () => filePhotos.click();
filePhotos.onchange = () => { addFiles([...filePhotos.files]); filePhotos.value = ''; };

$('#new-obs').onclick = () => openObs(null);
$('#live-open').hidden = $('#obs-live').hidden = !canLive;
$('#live-open').onclick = $('#obs-live').onclick = () => openLive(ai);
$('#duel-open').onclick = () => openDuel(ai);

function readForm() {
  const { items: _, ...rest } = draft, items = tallyItems(), more = MORE.map(k => [k, num(form[k].value)]).filter(([, n]) => n != null);
  for (const k of MORE) delete rest[k];
  return { ...rest, site: form.site.value.trim(), date: form.date.value, stage: form.stage.value,
    temp: num(form.temp.value), ph: num(form.ph.value), ...Object.fromEntries(more), litter: num(form.litter.value), notes: form.notes.value.trim(),
    ...(Object.keys(items).length && { items }) };
}

// The half-filled form is saved as it changes. If the page closes (a phone often drops it when the camera opens),
// it comes back: in the same tab at once, otherwise as a banner on the dashboard.
let keptDraft = null, draftTimer, freeDraft;
const unfinished = () => ({ draft: readForm(), added: addedFiles, id: original?.id ?? null, ownDate });
function keepDraft(now = false) {
  touched = true;
  clearTimeout(draftTimer);
  const write = () => draft && api.saveDraft(unfinished()).catch(() => {});
  if (now) write(); else draftTimer = setTimeout(write, 300);
}
// While a form is open its tab holds this lock, so another tab does not offer the same draft. The browser frees it with the tab.
function holdDraft() {
  try { sessionStorage.drafting = 1; } catch {}
  keptDraft = null;
  $('#draft-banner').hidden = true; // it is open again, or about to be thrown away
  if (!freeDraft) navigator.locks?.request('draft', { ifAvailable: true }, () => draft && new Promise(free => { freeDraft = free; }));
}
function endDraft() {
  draft = null;
  clearTimeout(draftTimer);
  sessionStorage.removeItem('drafting');
  freeDraft?.();
  freeDraft = null;
  api.saveDraft(null).catch(() => {});
}
$('#obs-form').addEventListener('input', () => keepDraft());
for (const [type, gone] of [['pagehide', () => true], ['visibilitychange', () => document.visibilityState === 'hidden']])
  addEventListener(type, () => draft && touched && gone() && keepDraft(true));

function discardDraft() { // photos picked for a visit that was never saved go too
  api.removePhotos(addedFiles);
  endDraft();
}
async function cancelObs() {
  if (touched && !(await ask(t('confirmDiscard'), { ok: t('discard'), no: t('keepWriting'), danger: true }))) return;
  discardDraft();
  dlg.close();
}
$('#obs-cancel').onclick = cancelObs;
// Esc key, or back on a phone. Closing the photo picker without a photo also sends a "cancel" up to here: that one is not for us.
dlg.addEventListener('cancel', e => { if (e.target === dlg) { e.preventDefault(); cancelObs(); } });
// Pressing Esc again and again closes a dialog without asking: the form is kept, not lost.
dlg.addEventListener('close', () => {
  if (!draft || dlg.open) return; // this news comes a moment later: the next form may be open already
  keptDraft = unfinished();
  endDraft();
  api.saveDraft(keptDraft).catch(() => {});
  render();
});
const reopenDraft = () => { const k = keptDraft; openObs(db.observations.find(o => o.id === k.id) ?? null, {}, k); };
$('#draft-open').onclick = reopenDraft;
$('#draft-drop').onclick = async () => {
  if (!(await ask(t('confirmDiscard'), { ok: t('discard'), no: t('cancel'), danger: true }))) return;
  api.removePhotos(keptDraft.added);
  api.saveDraft(keptDraft = null).catch(() => {});
  render();
};

$('#obs-form').onsubmit = () => {
  if (!draft) return; // the second click of a double click: it is saved
  const visit = readForm();
  delete visit.demo; // an edited example becomes the student's own visit
  if (visit.shared && (!original || onTheMap(visit) !== onTheMap(original))) visit.shared.old = true;
  const kept = new Set(visit.photos.map(p => p.file));
  api.removePhotos([...(original?.photos ?? []).map(p => p.file), ...addedFiles].filter(f => !kept.has(f)));
  const at = db.observations.findIndex(o => o.id === visit.id); // by id: another tab may have replaced the object
  if (at < 0) db.observations.push(visit); else db.observations[at] = visit;
  chooseSite(visit.site);
  endDraft();
  refresh();
  if (visit.shared?.old) toast(t('shareOld'));
  if (localStorage.autoCopy && uncopied().length) pack().then(text => saveBackup(text, visit.shared?.old)).catch(() => {}); // if it did not work, the dashboard still says so
  if (original && original.site !== visit.site) setTimeout(renameBeach, 300, original.site, visit.site); // once the form is gone
  navigator.storage?.persist?.(); // now there is something to keep. Firefox asks the visitor about it, so not before
};
// Two groups have spelled the same beach in two ways, or the first visit had a slip: its other visits may get the new name too.
async function renameBeach(old, site) {
  const others = () => db.observations.filter(o => !o.demo && o.site === old), n = others().length;
  if (!n || !(await ask(t('renameAll', { n, old }), { ok: t('renameYes'), no: t('renameNo') }))) return;
  const shared = others().filter(o => o.shared);
  for (const o of others()) o.site = site;
  for (const o of shared) o.shared.old = true;
  refresh();
  if (shared.length) toast(t('shareOld'));
}

$('#obs-delete').onclick = async () => {
  if (!(await ask(t('confirmDelete', { site: draft.site }), { ok: t('delete'), danger: true }))) return;
  api.removePhotos([...original.photos.map(p => p.file), ...addedFiles]);
  if (original.shared) takeBack(original.shared);
  db.observations = db.observations.filter(o => o.id !== original.id);
  endDraft();
  dlg.close();
  refresh();
};

// ---------- BlueVision AI ----------

let filter = 'todo';
document.querySelectorAll('#ai-filter button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#ai-filter button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  placeKnob(b.parentElement, true);
  filter = b.dataset.filter;
  pageSize.ai = PER_PAGE.ai;
  renderAi();
});

// Quick check: one photo in, the AI's answer out. Runs on the device; nothing is stored in the visits.
let quickUrl, quickLast;
async function quickCheck(file) {
  if (!file) return;
  quickLast = file;
  const result = $('#quick-result'), slow = setTimeout(() => { result.innerHTML = `<p class="hint">${t('quickOpens')}</p>`; }, 300);
  const small = await shrunk(file, 1600, 0.85).catch(e => e); // the size of a visit's photos: the answer is the same there
  clearTimeout(slow);
  if (quickLast !== file) return; // the next one is here already
  result.replaceChildren();
  if (!(small instanceof Blob)) return toast(t(noNet(small) ? 'heicNoNet' : 'quickBad'), true);
  URL.revokeObjectURL(quickUrl);
  const photo = { src: (quickUrl = URL.createObjectURL(small)) }, card = photoCard(photo);
  result.append(card);
  await analyzeAll([photo], card.render);
}
const quickFile = $('#quick-file');
$('#quick-drop').onclick = () => quickFile.click();
quickFile.onchange = () => { quickCheck(quickFile.files[0]); quickFile.value = ''; };

// A photo may be dropped anywhere in the window, or pasted: "Copy image" on a website and then Ctrl+V here is the quickest way to try any
// picture. It goes into the visit that is open, else into the quick check. (Left to itself the browser would leave the app and show the
// file.) A picture of the app, dragged by mistake, stays where it is: it carries a mark.
const OURS = 'text/x-blueguardian';
addEventListener('dragstart', e => e.dataTransfer.setData(OURS, '1'));
function taker() {
  const open = [...document.querySelectorAll('dialog[open]')];
  return !open.length ? $('#quick') : open.length === 1 && dlg.open ? dlg : null; // over the form lies a question, the kit or the camera
}
const lightUp = box => [dlg, $('#quick')].forEach(b => b.classList.toggle('dragging', b === box));
function takePhotos(files) {
  if (dlg.open) return addFiles([...files]);
  const backups = [...files].filter(f => /\.(json|txt)$/i.test(f.name)), page = backups.length ? 'data' : 'ai';
  if (waiting) waiting.on = page; // the welcome comes after the answer
  show(page);
  if (!backups.length) return quickCheck(files[0]);
  addBackups(backups);
  setTimeout(() => $('#restore').scrollIntoView({ block: 'center' }), 400); // once the page is there
}
addEventListener('dragover', e => {
  const { types } = e.dataTransfer;
  if (!types.includes('Files')) return;
  e.preventDefault();
  if (types.includes(OURS) || !taker()) e.dataTransfer.dropEffect = 'none'; else lightUp(taker());
});
addEventListener('dragleave', e => { if (!e.relatedTarget) lightUp(); }); // out of the window
addEventListener('drop', e => {
  const { types, files } = e.dataTransfer;
  lightUp();
  if (!types.includes('Files')) return;
  e.preventDefault();
  if (!types.includes(OURS) && taker() && files.length) takePhotos(files);
});
addEventListener('beforepaste', e => { if (taker()) e.preventDefault(); }); // Safari asks whether anything may be pasted outside of a field
addEventListener('paste', e => {
  const { files, types } = e.clipboardData;
  if (!files.length || !taker() || (e.target.matches('input, textarea') && types.includes('text/plain'))) return; // cells from Excel are words and a picture
  e.preventDefault();
  takePhotos(files);
});

function renderAi() {
  const photos = allPhotos();
  const verified = photos.filter(p => p.label && p.emb);
  renderHow(verified);
  for (const [f, n] of [['todo', photos.filter(p => !p.label).length], ['verified', verified.length], ['all', photos.length]])
    $(`#ai-filter [data-filter=${f}] small`).textContent = n;
  $('#ai-filter').hidden = !photos.length;
  placeKnob($('#ai-filter'));

  let shown = photos;
  if (filter === 'todo') shown = photos.filter(p => !p.label)
    .map(p => [p, Math.max(...(classify(p.ref)?.probs ?? [0]))]).sort((a, b) => a[1] - b[1]).map(([p]) => p); // least sure first
  if (filter === 'verified') shown = verified;

  const grid = $('#ai-grid');
  grid.replaceChildren(...shown.slice(0, pageSize.ai).map(p => photoCard(p.ref, { from: `${esc(p.obs.site)} · ${fmtDate(p.obs.date)}`, onChange: was => {
    if (p.obs.shared && classify(p.ref)?.final !== was) p.obs.shared.old = true; // corrected: the map still shows the AI's mistake
    refresh();
  } })));
  moreButton(grid, 'ai', shown.length);
  if (!photos.length) {
    grid.innerHTML = emptyState(t('aiEmpty'), icon('plus') + t('newVisit'), 'ai-new', 'scan');
    $('#ai-new').onclick = () => openObs(null);
  } else if (!shown.length) grid.innerHTML = emptyState(t(filter === 'todo' ? 'allChecked' : 'noneChecked'));
  analyzeRest(); // photos that came from another tab
}

// How good the AI is: on public photos (measured once, scripts/measure-ai.mjs) and on the photos this class checked,
// where every photo is judged without its own label: once with nothing learned, once with all the other checks.
const ENOUGH = 5; // fewer checked photos say nothing yet
const ownScore = checked => ({ n: checked.length,
  before: checked.filter(p => CLASSES[predict(p.emb, TEXT.classes).k].id === p.label).length,
  after: checked.filter(p => classify(p.ref ?? p).ai === p.label).length });
function renderHow(verified) {
  const share = (n, of) => `${Math.round((n / of) * 100)}%`, { all, unseen, table } = MEASURED;
  const { before, after } = ownScore(verified);
  const how = (value, label, note) => `<div class="tile"><span>${label}</span><b>${value}</b><small>${note}</small></div>`;
  $('#ai-tiles').innerHTML =
    how(share(all.right, all.photos), t('tileRight'), t('tileOf', { n: all.photos })) +
    how(share(all.litter, all.photos), t('tileLitter'), t('tileOf', { n: all.photos })) +
    (verified.length < ENOUGH ? how(`${verified.length}<small> / ${ENOUGH}</small>`, t('tileYours'), t('tileFew', { n: ENOUGH - verified.length }))
      : how(`<span class="from-to">${share(before, verified.length)}${icon('arrow')}<em class="${after > before ? 'good' : ''}">${share(after, verified.length)}</em></span>`, t('tileYours'), t('tileLearned')));
  const steps = [['eye', 'how1'], ['compare', 'how2'], ['bulb', 'how3']], prompts = CLASSES.map(c => c.prompts.length);
  $('#ai-how > div').innerHTML = `
    <ol class="how-steps">${steps.map(([ic, key]) => `<li>${icon(ic)}<div><b>${t(key)}</b><p>${t(key + 'Text', { n: prompts.reduce((a, b) => a + b), each: prompts[0] })}</p></div></li>`).join('')}</ol>
    <h3>${t('howTable', { n: all.photos })}</h3>
    <div class="how-facts"><div class="how-box"><table class="how-table"><thead><tr><td></td>${CLASSES.map(c => `<th scope="col" style="--c:${c.color}"><i class="dot"></i><span>${cname(c)}</span></th>`).join('')}</tr></thead>
      <tbody>${table.map((row, k) => `<tr><th scope="row" style="--c:${CLASSES[k].color}"><i class="dot"></i><span>${cname(CLASSES[k])}</span></th>${row.map((n, j) => `
        <td class="${j === k ? 'right' : ''}" style="--c:${CLASSES[j].color};--v:${(n / row.reduce((a, b) => a + b)).toFixed(3)}">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div><p class="hint">${t('howTableHint')}</p><p class="hint">${t('howSource', { n: unseen.photos, right: unseen.right })}</p></div></div>`;
}

// ---------- solutions: 3D lab + game (ideas.js) ----------

let sub = 'lab';
function setSub(name) {
  sub = name;
  document.querySelectorAll('#ideas-seg button').forEach(x => x.classList.toggle('active', x.dataset.sub === name));
}
document.querySelectorAll('#ideas-seg button').forEach(b => b.onclick = () => {
  setSub(b.dataset.sub);
  address();
  placeKnob(b.parentElement, true);
  renderIdeas();
});
function renderIdeas() {
  placeKnob($('#ideas-seg'));
  $('#lab-view').hidden = sub !== 'lab';
  $('#game-view').hidden = sub !== 'game';
  $('#quiz-view').hidden = sub !== 'quiz';
  ({ lab: () => { renderLab(); renderWays(); }, game: renderGame, quiz: renderQuiz })[sub]();
}

// Where the litter of a beach comes from, and what stops it there: the first card under the Lab's title. The beaches have the
// same keys as in the twin; "all" are the measured ones of the map together.
const counted = visits => { const all = {}; for (const o of visits) for (const [k, n] of Object.entries(o.items ?? {})) all[k] = (all[k] ?? 0) + n; return all; };
const ownCounts = () => [...sites().keys()].map(site => ({ site, demo: visitsAt(site).every(o => o.demo), items: counted(visitsAt(site)) })).filter(b => Object.keys(b.items).length);
const mapCounts = beaches => beaches.map(b => ({ site: b.site, name: b.name, items: counted(b.visits) })).filter(b => Object.keys(b.items).length);
let toWays = false; // somebody came for this card: the page opens at it
const openWays = key => { sessionStorage.ways = key; toWays = true; setSub('lab'); show('ideas'); };
async function renderWays() {
  await refReady;
  const own = ownCounts(), map = mapCounts(onMap());
  const from = new Map([...own.map(b => [`own:${b.site}`, b]), ...(hasDemo() ? [] : [['demo', { items: counted(DEMO) }]]), ...map.map(b => [`map:${b.site}`, b])]);
  const mine = own.filter(b => !b.demo), first = mine.find(b => b.site === sessionStorage.site) ?? mine[0], all = mapCounts(refBeaches).map(b => b.items);
  const key = [sessionStorage.ways, first && `own:${first.site}`].find(k => k === 'all' || from.has(k)) ?? (all.length ? 'all' : from.keys().next().value);
  showWays({
    key, counted: key === 'all' ? all : [from.get(key).items], greece: key !== 'all' && all.length ? all : null,
    choices: options([[t('twinYours'), [...own.map(b => [`own:${b.site}`, b.site]), ...(from.has('demo') ? [['demo', `${DEMO_SITE} (${t('example')})`]] : [])]],
      [t('twinMap'), [...(all.length ? [['all', t('wayAll', { n: all.length })]] : []), ...map.map(b => [`map:${b.site}`, b.name]).sort((a, b) => a[1].localeCompare(b[1], LOCALE))]]]),
    pick: async k => { sessionStorage.ways = k; await renderWays(); $('#way-site').focus({ preventScroll: true }); },
  });
  if (toWays) $('#ways').scrollIntoView({ block: 'start' });
  toWays = false;
}

// ---------- before / after ----------

let cmpShown = {}; // the round on the page
let cmpRound = {}; // the round picked in a beach's list. None: the latest one with a result
function renderCompare() {
  const sel = $('#cmp-site'), pickRound = $('#cmp-round');
  fillSiteSelect(sel, renderCompare, v => rounds(v).some(measured), v => rounds(v).some(complete), v => rounds(v).length);
  const site = sel.value;
  $('#cmp-report').hidden = $('#cmp-card').hidden = $('#cmp-twin').hidden = pickRound.hidden = true;
  if (!site) {
    $('#cmp').innerHTML = emptyState(`<b>${t('visitsEmpty')}</b>${t('stepCompareText')}`, icon('plus') + t('newVisit'), 'cmp-new', 'compare');
    $('#cmp-new').onclick = () => openObs(null);
    return;
  }
  const all = rounds(visitsAt(site));
  const r = cmpShown = (cmpRound.site === site && all[cmpRound.i]) || latestRound(all) || {};
  $('#cmp-report').hidden = $('#cmp-twin').hidden = false;
  $('#cmp-twin').onclick = () => openTwin(site);
  $('#cmp-report').onclick = () => printReport(site, r);
  $('#cmp-card').hidden = !measured(r);
  $('#cmp-card').onclick = () => shareResult(site, r).catch(() => toast(t('err_other'), true));
  if (all.length > 1) { // cleaned more than once: one comparison per clean-up
    pickRound.hidden = false;
    put(pickRound, all.map((x, i) => `<option value="${i}">${roundName(x, i)}</option>`).join(''));
    pickRound.value = all.indexOf(r);
    pickRound.onchange = () => { cmpRound = { site, i: +pickRound.value }; renderCompare(); };
  }
  // An "after" with an older date than every "before" cannot show a result: say so instead of only showing a gap.
  const odd = !complete(r) && !r.after && all.length > 1 && all.some(x => x.after && !x.before), items = itemsChange(r);

  $('#cmp').innerHTML = `
    ${complete(r) ? outcome(r) : odd ? `<p class="callout" style="--c:var(--warm)"><span class="badge">!</span><span>${t('oddDates')}</span></p>` : ''}
    ${items ? `<figure class="card chart cmp-items"><figcaption>${t('chartItems')}</figcaption><div id="cmp-items"></div></figure>` : ''}
    <div class="cmp">${['before', 'action', 'after'].map(s => {
      const o = r[s], pct = o && wastePct([o]);
      return `
      <div class="card col">
        <h2><span class="stage ${s}">${stage(s)}</span></h2>
        ${o ? `
          <p class="date">${fmtDate(o.date)}</p>
          ${thumbs(o, 'big')}
          <p class="metrics">${metrics(o)}${pct != null ? `<span>${t('pctWaste', { n: pct })}</span>` : ''}</p>
          ${o.notes ? `<p class="notes">${esc(o.notes)}</p>` : ''}
          ${o.photos.length ? '' : `<button class="btn" data-edit="${s}">${icon('camera')}${t('addPhotosTo')}</button>`}`
        : `<div class="empty"><p>${t('noStage', { stage: stage(s) })}</p>
             <button class="btn" data-add="${s}">${icon('plus')}${t('addStage', { stage: stage(s) })}</button></div>`}
      </div>`;
    }).join('')}
    </div>`;
  if (items) plot($('#cmp-items'), items);
  document.querySelectorAll('#cmp [data-add]').forEach(b => b.onclick = () => openObs(null, { site, stage: b.dataset.add }));
  document.querySelectorAll('#cmp [data-edit]').forEach(b => b.onclick = () => openObs(r[b.dataset.edit]));
}
const roundName = (r, i) => {
  const ends = [r.before ?? r.action ?? r.after, r.after].map(o => (o ? fmtDay(o.date) : '…'));
  return `${i + 1}. ${ends[0] === ends[1] ? ends[0] : ends.join(' – ')}`;
};

const signed = (d, digits) => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toLocaleString(LOCALE, { maximumFractionDigits: digits });
// One line of the result. Percent only for the litter count: 20 °C is not "33% warmer" than 15 °C.
function delta(label, a, b, { unit = '', pct = false, better = false, points = false } = {}) {
  const c = change(a, b);
  if (!c) return '';
  const tone = !better || !c.diff ? '' : c.diff < 0 ? 'good' : 'bad';
  const by = !c.diff ? t('noChange') : pct && c.pct != null ? `${signed(c.pct, 0)}%` : points ? t(Math.round(Math.abs(c.diff)) === 1 ? 'points1' : 'points', { n: signed(c.diff, 0) }) : signed(c.diff, 2) + unit;
  return `<div class="delta ${tone}"><span>${label}</span><b>${show2(a)}${unit} → ${show2(b)}${unit}</b><small>${by}</small></div>`;
}
const deltas = ({ before, after }, litter = true) =>
  (litter ? delta(t('litterItems'), before.litter, after.litter, { pct: true, better: true }) : '') +
  delta(t('wastePhotos'), wastePct([before]), wastePct([after]), { unit: '%', points: true, better: true }) +
  delta(t('waterTemp'), before.temp, after.temp, { unit: '\u00a0°C' }) +
  delta('pH', before.ph, after.ph) +
  MORE.map(k => delta(t(SENSORS[k].name), before[k], after[k], { unit: SENSORS[k].unit, points: SENSORS[k].unit === '%' })).join('');

const byHow = c => (c.pct == null ? signed(c.diff, 0) : `${signed(c.pct, 0)}%`); // −85%, or +12 where there was nothing before
const nowIs = (before, after) => t(after.litter <= EU_LIMIT ? 'outUnder' : before.litter > EU_LIMIT ? 'outOver' : 'outOverNow', { n: show2(after.litter), limit: EU_LIMIT });
// The answer first: how much litter fell, as one big number, two bars on the same scale and the EU limit.
function outcome(r) {
  const { before, after } = r, c = change(before.litter, after.litter);
  const rest = deltas(r, false), seasonal = SENSED.some(k => before[k] != null && after[k] != null);
  if (!c) return rest ? `<div class="card outcome"><h2>${t('result')}</h2><div class="result">${rest}</div>${seasonal ? `<p class="hint">${t('seasonal')}</p>` : ''}</div>` : '';
  const top = Math.max(before.litter, after.litter, EU_LIMIT, 1), at = n => `--v:${(n / top).toFixed(4)}`;
  return `<div class="card outcome ${c.diff < 0 ? 'good' : c.diff > 0 ? 'bad' : ''}">
    <div class="o-top">
      <div><b class="o-num">${byHow(c)}</b><p>${t('outSay')}</p>
        <p class="hint">${nowIs(before, after)}</p></div>
      <div class="o-bars" role="img" aria-label="${t('litterItems')}: ${stage('before')} ${show2(before.litter)}, ${stage('after')} ${show2(after.litter)}">
        ${[['before', before.litter], ['after', after.litter]].map(([s, n]) => `<div class="o-row ${s}" style="${at(n)}"><span>${stage(s)}</span><i><i></i></i><b>${show2(n)}</b></div>`).join('')}
        <div class="o-limit${EU_LIMIT / top > .5 ? ' late' : ''}" style="${at(EU_LIMIT)}"><span></span><i><i></i></i><b></b><small>${t('euLimit', { limit: EU_LIMIT })}</small></div>
      </div>
    </div>
    ${rest ? `<div class="result">${rest}</div>${seasonal ? `<p class="hint">${t('seasonal')}</p>` : ''}` : ''}
  </div>`;
}

// Photos from the cleanest to the one with the most litter, as the AI sees them; and the photo that shows best what a visit
// was like: the most litter before the clean-up, the least after it.
const litterShare = p => { const { probs } = classify(p); return probs[1] + probs[2]; };
const cleanFirst = photos => photos.sort((a, b) => litterShare(a) - litterShare(b));
const typical = o => cleanFirst(o.photos.filter(p => p.emb)).at(o.stage === 'before' ? -1 : 0) ?? o.photos[0];

// The same answer as a picture to share (card.js).
async function shareResult(site, { before, after }) {
  const c = change(before.litter, after.litter), seen = o => { const p = typical(o); return p && ai.url(p); };
  const canvas = await resultPicture({
    name: site, number: byHow(c), tone: c.diff < 0 ? 'good' : c.diff > 0 ? 'bad' : 'warm', says: t('outSay'), means: nowIs(before, after),
    sub: [`${fmtDay(before.date)} – ${fmtDay(after.date)}`, after.demo ? t('example') : localStorage.school].filter(Boolean).join(' · '),
    sides: [before, after].map(o => ({ name: stage(o.stage), value: o.litter, label: show2(o.litter), photo: seen(o) })), limit: { value: EU_LIMIT, label: t('euLimit', { limit: EU_LIMIT }) },
  });
  await openCard(canvas, site, `${site}: ${byHow(c)} ${t('outSay')} (${show2(before.litter)} → ${show2(after.litter)}). ${nowIs(before, after)}`);
}

// ---------- digital twin ----------

// The beaches to choose from: the school's own, the example (also before it is loaded), and those of the community map.
// `key` says which one: "own:", "demo" or "map:" and the beach's name.
const openTwin = (site, kind = 'own:') => { chooseSite(site); if (kind !== 'own:') sessionStorage.twin = kind + site; show('twin'); };
const onMap = () => (comBeaches.length ? comBeaches : refBeaches ?? []);
let demoRead; // what the AI sees in the example's photos
const exampleVisits = () => DEMO.map(d => ({ ...d, ...DEMO_AT, demo: true, date: demoDay(d), notes: t(d.notes), photos: d.photos.map(name => ({ src: `demo/${name}.jpg`, emb: demoRead?.[name] })) }));

// The beach as twin.js takes it. A photo comes with what the student or the AI says about it, or, until then, with `busy`.
function twinOf(key) {
  const says = (url, id, busy = '') => { const c = CLASSES.find(c => c.id === id); return c ? { url, name: cname(c), color: c.color } : { url, busy }; };
  const b = key.startsWith('map:') && onMap().find(b => b.site === key.slice(4));
  if (b) return { name: b.name, lat: b.lat, lon: b.lon, limit: EU_LIMIT, visits: b.visits.toReversed().map(v => ({ ...v, date: v.visited_at, photos: (v.shared_photos ?? []).map(p => says(sharedPhotoUrl(p.path), p.class)) })) };
  const visits = key === 'demo' ? exampleVisits() : visitsAt(key.slice(4)), { lat, lon } = visits.findLast(o => o.lat != null) ?? {};
  return { name: key === 'demo' ? DEMO_SITE : key.slice(4), lat, lon, limit: EU_LIMIT, plan: pace(visits), visits: visits.map(o => ({ ...o, photos: o.photos.map(p => says(ai.url(p), classify(p)?.final, errors.has(p) ? '' : busyText())) })) };
}

const options = groups => groups.map(([label, list]) => list.length ? `<optgroup label="${label}">${list.map(([key, name]) => `<option value="${esc(key)}">${esc(name)}</option>`).join('')}</optgroup>` : '').join('');
let goUp = false, goAhead = false; // the link app/#space begins at the satellite, app/#plan with the year ahead
async function renderTwin() {
  const sel = $('#twin-site'), own = [...sites().keys()].map(site => [`own:${site}`, site]), example = hasDemo() ? [] : [['demo', `${DEMO_SITE} (${t('example')})`]];
  const map = onMap().filter(b => b.latest).map(b => [`map:${b.site}`, b.name]).sort((a, b) => a[1].localeCompare(b[1], LOCALE)), keys = [...own, ...example, ...map].map(([key]) => key);
  const wanted = sessionStorage.twin ?? `own:${sessionStorage.site}`;
  await loadSpace().catch(() => {}); // no photos from space then
  let key = keys.includes(wanted) ? wanted : own.length ? `own:${opensWith(...(goAhead ? [pace] : goUp ? [v => photoAt(v.findLast(o => o.lat != null) ?? {})] : [followed, lastCount]))}` : keys[0];
  if (goUp && !photoAt(twinOf(key))) key = example.length ? 'demo' : `own:${DEMO_SITE}`; // the satellite's photos are of the coasts around the school, and of the map's beaches
  if (goAhead && !twinOf(key).plan) key = example.length ? 'demo' : `own:${DEMO_SITE}`; // two counts without a clean-up between them are needed
  put(sel, options([[t('twinYours'), [...own, ...example]], [t('twinMap'), map]]));
  sel.value = key;
  sel.onchange = () => { if (sel.value.startsWith('own:')) chooseSite(sel.value.slice(4)); else sessionStorage.twin = sel.value; renderTwin(); };
  if (key === 'demo') demoRead ??= await json('./demo/read.json').catch(() => ({}));
  const { showTwin } = await import('./twin.js').catch(() => ({}));
  if (current !== 'twin' || sel.value !== key) return; // somebody has gone on
  if (!showTwin) { // its code did not come, and some browsers ask for it again only after a reload
    $('#twin-box').innerHTML = emptyState(t('partFailed'), icon('refresh') + t('again'), 'twin-again', 'offline');
    $('#twin-again').onclick = () => location.reload();
    return;
  }
  const beach = twinOf(key), last = beach.visits.findLastIndex(o => o.litter != null && o.stage !== 'action'), short = key.startsWith('own:') && !beach.plan && last >= 0; // no estimate yet: one more count is missing
  showTwin($('#twin-box'), beach, { wire: wirePhotos, source: key.startsWith('map:') && t('srcNote'), hint: short && t(pace(beach.visits.slice(0, last + 1)) ? 'planAgain' : 'planNeed'), up: goUp || undefined, ahead: goAhead, save: api.saveFile,
    ways: origins([counted(beach.visits)]).ways.length && (() => openWays(key)) });
  goUp = goAhead = false;
}

// ---------- presentation ----------

// What the school itself has done so far, in numbers: for the last slide, the poster and the jury's first question.
function soFar() {
  const own = ownVisits();
  return [['visits', own.length], ['beaches', new Set(own.map(o => o.site)).size], ['photos', own.flatMap(o => o.photos).length], ['picked', pickedUp(own)]]
    .filter(([, n]) => n).map(([what, n]) => ({ n: show2(n), says: t('so_' + what, { n }) }));
}

// The slides (present.js) show the school's own photos and results; the example's where there are none yet.
async function slideData() {
  const real = o => !o.demo, photos = allPhotos().filter(p => p.emb), mine = photos.some(p => !p.obs.demo) ? photos.filter(p => !p.obs.demo) : photos;
  const example = name => ({ src: `demo/${name}.jpg` }), exampleRound = Object.fromEntries(['before', 'after'].map(s => { const d = DEMO.find(d => d.stage === s); return [s, { ...d, demo: true, photos: d.photos.map(example) }]; }));
  // The AI reads these in front of everyone. A litter photo with a clean part shows best that it knows where the litter is.
  const show = (n, names, ...classes) => { const own = cleanFirst(mine.map(p => p.ref).filter(p => classes.includes(classify(p).final))).slice(0, n); return own.length ? own : names.map(example); };
  // The clean-up to show: a finished one with counts before and after, the school's own before the example's, the latest first.
  const done = [...sites().keys()].flatMap(site => rounds(visitsAt(site)).filter(complete).map(r => ({ site, ...r, c: change(r.before.litter, r.after.litter) }))).filter(r => r.c?.pct)
    .sort((a, b) => real(b.after) - real(a.after) || b.after.date.localeCompare(a.after.date))[0]
    ?? { site: DEMO_SITE, ...exampleRound, c: change(exampleRound.before.litter, exampleRound.after.litter) };
  // What the Smart Monitoring Kit measured last: the school's own before the example's.
  const sea = [...db.observations].filter(o => SENSED.some(k => o[k] != null)).sort((a, b) => real(b) - real(a) || b.date.localeCompare(a.date))[0] ?? { site: DEMO_SITE, ...exampleRound.after };
  // The Digital Twin plays the visits up to the end of that clean-up: at most six, and the one before it is always among them.
  const beach = twinOf(done.after.date ? `own:${done.site}` : 'demo'), till = beach.visits.filter(o => !done.after.date || o.date <= done.after.date), start = till.findLast(o => o.stage === 'before' && o.litter != null);
  const twin = { ...beach, plan: null, demo: !real(done.after), visits: till.slice(-6).includes(start) ? till.slice(-6) : [start, ...till.slice(-5)] };
  // How often to clean: on this beach if its counts say so, else on another one of the school's, else on the example.
  const own = [done.site, ...sites().keys()].find(site => { const v = visitsAt(site), p = v.length && real(v.at(-1)) && pace(v); return p && enough(p, EU_LIMIT) !== 0; });
  const plan = own ? twinOf(`own:${own}`) : twin.demo && beach.plan ? beach : twinOf('demo');
  const checked = photos.filter(p => p.label && !p.obs.demo), greece = greeceMap();
  await Promise.all([refReady, loadSpace().catch(() => {})]);
  // The coast from space: at that beach, else at another one of the school's, the latest first; the example's only instead of the example.
  const mineToo = ownVisits().sort((a, b) => b.date.localeCompare(a.date)).map(o => ({ name: o.site, lat: o.lat, lon: o.lon }));
  const coast = [...(twin.demo ? [...mineToo, twin] : [twin, ...mineToo])].find(b => photoAt(b)), space = coast && await shows(photoAt(coast)) ? photoAt(coast) : null;
  const shore = seaPlace(), water = seaChart(shore.lat, shore.lon);
  // Where the litter comes from: on the school's own beach once enough was counted there by kind, else on the measured ones.
  const all = origins(mapCounts(refBeaches).map(b => b.items)), here = ownCounts().filter(b => !b.demo).map(b => ({ name: b.site, from: origins([b.items]) })).find(b => b.from.n >= 20 && b.from.ways.length > 1);
  return {
    greece: await greece, limit: EU_LIMIT, measured: MEASURED, link: 'blueguardianai.gr', qr: qrSvg('https://blueguardianai.gr/app/'), school: localStorage.school || t('prSchool'),
    refs: refBeaches.map(b => ({ lat: b.lat, lon: b.lon, litter: b.latest.litter })),
    own: [...sites().values()].filter(o => o.lat != null && real(o)).map(o => ({ name: o.site, lat: o.lat, lon: o.lon })),
    photos: [...show(3, ['other_1', 'plastic_1'], 'plastic', 'other'), ...show(1, ['clean_2'], 'clean'), ...show(1, ['natural_2'], 'natural')],
    score: checked.length >= ENOUGH ? ownScore(checked) : null,
    twin, space, coast, warm: water && { ...water, name: shore.site, demo: shore.demo }, plan: { ...plan, demo: !own }, ways: here ? { ...here, greece: all } : all.ways.length ? { name: t('wayAll', { n: all.beaches }), from: all } : null, kit: { read: sea, from: [sea.site, sea.date && fmtDay(sea.date), sea.demo && t('example')].filter(Boolean).join(' · ') },
    sums: soFar(),
    result: { site: done.site, demo: !real(done.after), pct: done.c.pct, top: Math.max(done.before.litter, done.after.litter),
      sides: ['before', 'after'].map(s => ({ stage: s, name: stage(s), litter: done[s].litter, says: show2(done[s].litter), photo: typical(done[s]), visit: done[s].date ? done[s] : twin.visits.findLast(o => o.stage === s && o.litter != null) })) },
  };
}
const present = start => openPresent(ai, slideData(), start);
// The same as one sheet for a stand (poster.js). Like the report it stays until the next press.
$('#poster-go').onclick = async () => {
  const b = $('#poster-go'), word = b.querySelector('span');
  if (b.ariaBusy) return;
  b.ariaBusy = 'true';
  word.textContent = t('poWait');
  try {
    const data = await slideData(), { poster } = await import('./poster.js');
    await poster($('#slides'), data, ai);
    entitle(t('poName'));
    print();
  } catch { toast(t('poFailed'), true); }
  b.ariaBusy = null;
  word.textContent = t('poGo');
};
$('#present-open').onclick = () => present();

// ---------- printable report ----------

// A link that opens a new visit at this beach: printed as a QR code on the report and on a sign at the beach.
const visitLink = o => 'https://blueguardianai.gr/app/#visit?' + new URLSearchParams({ site: o.site, ...(o.lat != null && { lat: o.lat, lon: o.lon }) });

// Which kinds of litter became fewer: only for a round where both visits were counted by type.
function itemsChange({ before, after }) {
  if (!before?.items || !after?.items) return null;
  const n = (o, k) => o.items[k] ?? 0, rows = ITEM_KEYS.map(k => ({ name: t('it_' + k), a: n(before, k), b: n(after, k) })).filter(r => r.a || r.b)
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b)).slice(0, 8);
  return rows.length ? (width, row) => dumbbell(rows, { width, row, format: show2, name: t('chartItems'), legend: [stage('before'), stage('after')] }) : null;
}

// Two pages of A4: the result and its photos first, then what is behind it. The charts are the dashboard's.
function printReport(site, round) {
  const obs = visitsAt(site), done = complete(round), charts = beachCharts(site), W = 686; // 182 mm of paper
  const figure = (title, svg, look = '') => `<figure class="chart ${look}"><figcaption>${title}</figcaption>${svg}</figure>`, items = itemsChange(round);
  const photos = [round.before, round.after].filter(o => o?.photos.length), notes = [round.before, round.action, round.after].filter(o => o?.notes), more = MORE.filter(k => obs.some(o => o[k] != null));
  const findings = insights(site).map(f => f.text.replace(`${esc(site)}: `, '')).map(s => s[0].toLocaleUpperCase(LOCALE) + s.slice(1));
  $('#report').innerHTML = `
    <header>
      <img class="logo" src="${$('.brand img').src}" alt="">
      <div class="grow"><small>BlueGuardian AI · ${t('beachReport')}</small><h1>${esc(site)}</h1>
        <p>${localStorage.school ? `${esc(localStorage.school)} · ` : ''}${t('reportMade', { date: dated(new Date(), { dateStyle: 'long' }) })}</p></div>
      <figure class="qr">${qrSvg(visitLink(sites().get(site)))}<figcaption>${t('reportQr')}</figcaption></figure>
    </header>
    ${done ? outcome(round) : ''}
    ${photos.length ? `<div class="pair">${photos.map(o => `<figure><img src="${api.photoUrl(typical(o).file)}" alt=""><figcaption><b>${stage(o.stage)}</b> · ${fmtDay(o.date)}</figcaption></figure>`).join('')}</div>` : ''}
    ${findings.length ? `<h2>${t('insights')}</h2><ul>${findings.map(s => `<li>${s}</li>`).join('')}</ul>` : ''}
    ${charts.litter ? figure(t('chartLitter100'), charts.litter.draw(W, 160)) : ''}
    ${charts.place ? figure(placeText(charts.place.cmp), charts.place.draw(W)) : ''}
    <div class="two">${charts.temp ? figure(`${t('temp')}${charts.temp.usual ? ` <small>${t('tempUsual')}</small>` : ''}`, charts.temp.draw(W / 2 - 12, 112), 'warm') : ''}${charts.ph ? figure(`pH <small>${t('phUsual')}</small>`, charts.ph.draw(W / 2 - 12, 112)) : ''}</div>
    ${items ? figure(t('chartItems'), items(W, 21)) : ''}
    ${classShare(obs).n ? figure(`${t('chartClasses')} (${classShare(obs).n})`, classBar(obs)) : ''}
    ${notes.length ? `<h2>${t('fNotes')}</h2><ul>${notes.map(o => `<li><b>${stage(o.stage)}:</b> ${esc(o.notes).replace(/\n+/g, '<br>')}</li>`).join('')}</ul>` : ''}
    <h2>${t('reportVisits')}</h2>
    <table><thead><tr><th>${t('fDate')}</th><th>${t('fStage')}</th><th>${t('litterItems')}</th><th>°C</th><th>pH</th>${more.map(k => `<th>${t(SENSORS[k].name)}</th>`).join('')}<th>${t('photos')}</th></tr></thead>
      <tbody>${obs.map(o => `<tr><td>${fmtDate(o.date)}</td><td>${stage(o.stage)}</td>${['litter', 'temp', 'ph'].map(k => `<td>${o[k] == null ? '–' : show2(o[k])}</td>`).join('')}${more.map(k => `<td>${o[k] == null ? '–' : inUnit(k, o[k])}</td>`).join('')}<td>${o.photos.length}</td></tr>`).join('')}</tbody></table>
    <footer>${t('reportSource')} · blueguardianai.gr</footer>`;
  // Wait for the photos, or the print preview shows empty boxes.
  Promise.all([...$('#report').querySelectorAll('img')].map(i => i.decode().catch(() => {}))).then(() => { entitle(`${t('beachReport')} ${site}`); print(); });
}
// A phone says "printed" while its print window is still drawing the page: the report and its name stay until the next press.
let printed = false;
addEventListener('afterprint', () => { printed = true; });
for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => {
  if (!printed) return;
  printed = false;
  for (const sheet of ['#report', '#slides']) $(sheet).innerHTML = '';
  entitle();
}, true);

// ---------- community: share, browse, report ----------

// What the map takes (supabase/functions/share): so many photos, and texts up to a length.
const MAX_SHARED = 8, upTo = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/[\ud800-\udbff]$/, '').trimEnd()}…` : s);
const shareDlg = $('#share-dialog');
const shareForm = $('#share-form').elements;
let sharing; // the visit in the share dialog
// What others see of a visit. Its copy on the map stays as it was shared: once one of these is changed here, that copy is `old`.
const onTheMap = o => JSON.stringify([o.site, o.lat, o.lon, o.date, o.stage, o.temp, o.ph, o.litter, o.notes || '', ITEM_KEYS.map(k => o.items?.[k] ?? 0), o.photos.map(p => [p.file, classify(p)?.final])]);

function openShare(o) {
  sharing = o;
  $('#share-what').textContent = t('shareWhat', { site: o.site, date: fmtDate(o.date) });
  if (o.shared) $('#share-what').append(document.createElement('br'), t('shareNewWhat'));
  shareForm.school.value = localStorage.school ?? '';
  shareForm.photos.checked = true;
  shareForm.photos.closest('label').hidden = !o.photos.length;
  $('#share-photos-label').textContent = t(o.photos.length > MAX_SHARED ? 'sharePhotosMost' : 'sharePhotos', { n: o.photos.length, most: MAX_SHARED });
  $('#share-note').textContent = '';
  $('#share-send').disabled = false;
  $('#share-send span').textContent = t(o.shared ? 'shareNewSend' : 'shareSend'); // after a share it read "Shared"
  $('#share-stop').hidden = !o.shared;
  shareForm.people.checked = false;
  peopleCheck = checkPeople(o);
  shareDlg.showModal();
  typeInto(shareForm.school);
}
// Photos that may show people stay out of a public share unless the students tick that they checked them.
// A photo the AI could not read counts as unchecked.
let flagged = new Set(), peopleCheck;
async function checkPeople(o) {
  const box = $('#share-people');
  box.hidden = true;
  flagged = new Set();
  for (const p of o.photos.filter(p => !p.emb)) await analyze(p).catch(() => {}); // normally done when the photo was added
  flagged = new Set(o.photos.filter(p => !p.emb || personScore(p.emb) >= PEOPLE_AT));
  if (sharing !== o || !flagged.size) return;
  $('#share-people-text').textContent = t('peopleWarn', { n: flagged.size });
  $('#share-people-thumbs').innerHTML = [...flagged].map(p => `<img src="${api.photoUrl(p.file)}" alt="">`).join('');
  box.hidden = false;
}
$('#share-cancel').onclick = () => shareDlg.close();
$('#share-stop').onclick = async () => { if (await unshare(sharing)) shareDlg.close(); };

// Shared photos are smaller than the stored ones: 1024px is plenty for a public map.
async function photoForSharing(p) {
  const url = await dataUrl(await shrunk(await (await fetch(api.photoUrl(p.file))).blob(), 1024, 0.8));
  return { data: url.slice(url.indexOf(',') + 1), class: classify(p)?.final ?? null };
}

$('#share-form').onsubmit = async e => {
  e.preventDefault(); // keep the dialog open until the server answers
  const o = sharing, note = $('#share-note');
  const school = shareForm.school.value.trim();
  localStorage.school = school;
  $('#share-send').disabled = true;
  note.textContent = t('sharing');
  try {
    await peopleCheck;
    const allowed = o.photos.filter(p => shareForm.people.checked || !flagged.has(p));
    const photos = shareForm.photos.checked ? await Promise.all(allowed.slice(0, MAX_SHARED).map(photoForSharing)) : [];
    const key = crypto.randomUUID() + crypto.randomUUID(); // proves later that this device shared it
    const visit = { site: upTo(o.site, 80), lat: o.lat, lon: o.lon, date: new Date(o.date).toISOString(), stage: o.stage, temp: o.temp, ph: o.ph, litter: o.litter, notes: upTo(o.notes ?? '', 500), items: o.items };
    const res = await shareVisit(school, visit, photos, key);
    const mine = db.observations.find(x => x.id === o.id) ?? o, old = mine.shared;
    mine.shared = { id: res.id, key };
    if (old) takeBack(old); // the new one is there: now the old one goes
    refresh();
    toast(t('sharedToast'));
    if (sharing !== o) return; // the window shows another visit by now
    note.textContent = t(res.photos === 'disabled' ? 'shareOkNoPhotos' : 'shareOk');
    swapText($('#share-send span'), t('shared'));
    $('#share-send').classList.add('ok');
    navigator.vibrate?.(12);
    setTimeout(() => $('#share-send').classList.remove('ok'), 600);
    setTimeout(() => shareDlg.close(), res.photos === 'disabled' ? 3500 : 1200);
  } catch (err) {
    const key = err.message.startsWith('bad_') ? 'err_bad' : 'err_' + err.message, says = t(key) === key ? t('err_other') : t(key);
    if (sharing !== o) return toast(says, true);
    note.textContent = says;
    shake(note);
    $('#share-send').disabled = false;
  }
};

const goneBy = err => { if (err.message !== 'not_yours') throw err; }; // not_yours: it was gone already (hidden or deleted)
async function unshare(o) {
  if (!(await ask(t('confirmUnshare', { site: o.site }), { ok: t('unshareBtn') }))) return;
  try { await unshareVisit(o.shared.id, o.shared.key).catch(goneBy); } catch { return toast(t('err_other'), true); }
  delete (db.observations.find(x => x.id === o.id) ?? o).shared;
  refresh();
  return true;
}

// The key to a shared copy lives in the visit. Once that is deleted here, it is kept until the copy is gone too: without
// internet that is later.
const leaving = () => JSON.parse(localStorage.leaving ?? '[]');
function takeBack(...more) {
  if (more.length) localStorage.leaving = JSON.stringify([...leaving(), ...more]);
  for (const { id, key } of leaving()) unshareVisit(id, key).catch(goneBy)
    .then(() => { localStorage.leaving = JSON.stringify(leaving().filter(x => x.id !== id)); }, () => {});
}

// Moderator mode lasts for this browser session only. The server checks the key on every request.
let modKey = sessionStorage.getItem('modKey');
$('#mod-enter').onclick = async () => {
  const key = await ask(t('modPrompt'), { ok: t('modEnter'), input: true });
  if (!key) return;
  sessionStorage.setItem('modKey', modKey = key);
  show('community');
};
$('#mod-exit').onclick = () => {
  sessionStorage.removeItem('modKey');
  modKey = null;
  renderCommunity();
};
const modButtons = v => `<div class="row">
  ${v.status === 'hidden' ? `<span class="example">${t('modHidden')}</span>` : ''}
  ${v.reports ? `<span class="example">${t('modReports', { n: v.reports })}</span>` : ''}
  <button class="btn quiet" data-mod="${v.status === 'hidden' ? 'show' : 'hide'}" data-id="${v.id}">${t(v.status === 'hidden' ? 'modShow' : 'modHide')}</button>
  <button class="btn quiet" data-mod="delete" data-id="${v.id}">${t('modDelete')}</button>
</div>`;

let comMap;
const comPins = new Map(); // beach (site) -> its pin
async function renderCommunity() {
  const list = $('#com-list');
  comMap ??= newMap('com-map', true, GREECE_VIEW);
  setTimeout(() => comMap.invalidateSize());
  const skeleton = '<div class="obs card static skel-card" aria-hidden="true"><div class="skel pic"></div><div class="grow"><div class="skel line" style="width:45%"></div><div class="skel line" style="width:30%"></div><div class="skel line" style="width:70%"></div></div></div>';
  if (!list.children.length) list.innerHTML = `<p class="vh">${t('comLoading')}</p>` + skeleton.repeat(3);
  const firstLoad = !!list.querySelector('.skel-card');
  let visits;
  try { visits = modKey ? await moderate(modKey, 'list') : await listShared(v => showCommunity(v, false)); }
  catch (err) {
    if (err.message !== 'not_moderator') { list.innerHTML = emptyState(t('comError')); return; }
    sessionStorage.removeItem('modKey');
    modKey = null;
    toast(t('modBad'), true);
    return renderCommunity();
  }
  showCommunity(visits, firstLoad);
}
function showCommunity(visits, firstLoad) {
  if (current !== 'community') return;
  const list = $('#com-list');
  $('#mod-bar').hidden = !modKey;

  // One entry per beach. Reference surveys hold items per 100 m; only school visits make the school and litter totals.
  comBeaches = groupBeaches(visits);
  const schoolVisits = visits.filter(v => !isPreset(v));
  const counted = schoolVisits.reduce((n, v) => n + (v.litter ?? 0), 0);
  const measured = comBeaches.filter(b => b.latest);
  $('#com-tiles').innerHTML =
    tile(comBeaches.length, t('beaches')) +
    tile(visits.length, t('comRecords')) +
    (schoolVisits.length ? tile(new Set(schoolVisits.map(v => v.school)).size, t('schools')) : '') +
    (measured.length ? tile(`${measured.filter(b => b.latest.litter > EU_LIMIT).length}/${measured.length}`, t('overLimit')) : '') +
    (counted ? tile(counted, t('litterCounted')) : '');
  comYears = [...new Set(comBeaches.flatMap(b => b.surveys).map(v => +v.visited_at.slice(0, 4)))].sort((a, b) => a - b);
  const slider = $('#years');
  stopYears();
  slider.max = comYears.length;
  slider.value = comYears.length; // the last stop is "all years": each beach's latest record
  $('#com-years').hidden = comYears.length < 2;
  mapFound();

  list.innerHTML = (schoolVisits.length ? '' : `<p class="callout" style="--c:var(--c-blue)"><span class="badge">i</span><span>${t('comPresetHint')}</span></p>`) +
    '<div class="beach-grid" id="com-grid"></div>' +
    (modKey ? schoolVisits.map(v => `
    <div class="obs card static">
      <div class="grow"><h2>${esc(v.site)} <span class="stage ${v.stage}">${stage(v.stage)}</span></h2>
        <p>${esc(v.school)} · ${fmtDate(v.visited_at)}</p><p class="metrics">${metrics(v)}</p>${v.notes ? `<p class="notes">${esc(v.notes)}</p>` : ''}</div>
      ${modButtons(v)}
    </div>`).join('') : '');
  renderBeachList();
  if (firstLoad) { list.classList.add('revealed'); setTimeout(() => list.classList.remove('revealed'), 900); }
  document.querySelectorAll('[data-mod]').forEach(b => b.onclick = async () => {
    if (b.dataset.mod === 'delete' && !(await ask(t('confirmModDelete'), { ok: t('delete'), danger: true }))) return;
    try { await moderate(modKey, b.dataset.mod, b.dataset.id); }
    catch { return toast(t('err_other'), true); }
    renderCommunity();
  });
}

// Community map pins: one per beach, coloured by its latest record, or by its records of the year on the slider.
let comYears = [], yearsTimer;
function drawPins() {
  const i = +$('#years').value, year = comYears[i]; // undefined at the last stop: all years
  comMap.pins.clearLayers();
  comPins.clear();
  let shown = 0;
  for (const b of comFound().filter(b => b.lat != null).sort((x, y) => (y.latest?.litter ?? 0) - (x.latest?.litter ?? 0))) { // the small pins last, on top
    const of = year ? b.surveys.filter(v => +v.visited_at.slice(0, 4) === year) : null;
    if (of && !of.length) continue;
    const litter = of ? Math.round(of.reduce((s, v) => s + v.litter, 0) / of.length) : b.latest?.litter;
    const pin = pinAt(comMap, [b.lat, b.lon], litter)
      .bindTooltip(`${esc(b.name)}${litter != null ? ` · ${show2(litter)}/100 m` : ''}`, { direction: 'top', offset: [0, -10], className: 'map-tip' });
    pin.on('click', () => { pin.getElement().blur(); openBeach(b.site); }); // else the focus comes back with the window's end, and with it the name tag
    comPins.set(b.site, pin);
    shown++;
  }
  $('#years-out').textContent = year ? t('yearOf', { year, n: shown }) : t('allYears');
}
function stopYears() {
  clearInterval(yearsTimer);
  yearsTimer = null;
  $('#years-play').innerHTML = icon('play');
  $('#years-play').setAttribute('aria-label', t('yearsPlay'));
}
$('#years').oninput = () => { stopYears(); drawPins(); };
$('#years-play').onclick = () => {
  if (yearsTimer) return stopYears();
  const slider = $('#years');
  if (+slider.value >= comYears.length) slider.value = 0;
  else slider.value = +slider.value + 1;
  drawPins();
  $('#years-play').innerHTML = icon('pause');
  $('#years-play').setAttribute('aria-label', t('yearsPause'));
  yearsTimer = setInterval(() => {
    if (current !== 'community' || +slider.value >= comYears.length) return stopYears();
    slider.value = +slider.value + 1;
    drawPins();
  }, 1200);
};

// Beaches: every record of one place (reference surveys and school visits), newest first.
const pick = pair => (Array.isArray(pair) ? pair[lang === 'el' ? 0 : 1] : pair);
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); // search ignores accents and case
const fmtNum = (x, digits) => x.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const tone = n => (n == null ? '' : LITTER.find(([max]) => n <= max)[1]);
const timesLimit = n => (n / EU_LIMIT).toLocaleString(LOCALE, { maximumFractionDigits: n / EU_LIMIT < 10 ? 1 : 0 });
let comBeaches = [];
function groupBeaches(visits) {
  const m = new Map();
  for (const v of visits) {
    if (!m.has(v.site)) m.set(v.site, { site: v.site, name: pick(v.name) ?? v.site, area: pick(v.area) ?? (isPreset(v) ? '' : v.school), visits: [] });
    const b = m.get(v.site);
    b.visits.push(v);
    if (b.lat == null && v.lat != null && v.lon != null) [b.lat, b.lon] = [v.lat, v.lon];
  }
  for (const b of m.values()) {
    b.visits.sort((x, y) => y.visited_at.localeCompare(x.visited_at));
    b.surveys = surveys(b.visits);
    b.latest = b.surveys[0];
    b.school = b.visits.some(v => !isPreset(v));
    b.text = fold([b.site, ...b.visits.flatMap(v => [v.name, v.area, isPreset(v) ? '' : v.school].flat())].filter(Boolean).join(' '));
  }
  return [...m.values()];
}

function beachCard(b) {
  const n = b.latest?.litter;
  const hist = b.surveys.slice(0, 12).reverse(); // oldest first, like a chart
  const top = Math.max(...hist.map(v => v.litter), 1);
  const photo = b.visits.flatMap(v => v.shared_photos ?? [])[0];
  return `<button type="button" class="beach-card ${tone(n)}" data-site="${esc(b.site)}">
    ${photo ? `<img src="${sharedPhotoUrl(photo.path)}" alt="" loading="lazy">` : `<span class="b-ph">${icon('pin')}</span>`}
    <span class="b-text"><b>${esc(b.name)}</b><span>${esc(b.area)}</span></span>
    <span class="b-num"><b>${n == null ? '–' : show2(n)}</b><small>/100 m</small></span>
    <span class="b-meta">${t(b.visits.length === 1 ? 'oneRecord' : 'nRecords', { n: b.visits.length })} · ${new Date(b.visits[0].visited_at).getFullYear()}${b.school ? ` <i class="chip">${t('schoolChip')}</i>` : ''}</span>
    ${hist.length > 1 ? `<span class="spark" aria-hidden="true">${hist.map(v => `<i class="${tone(v.litter)}" style="--v:${(v.litter / top).toFixed(3)}"></i>`).join('')}</span>` : ''}
  </button>`;
}

// What the search has found, for the list and for the map.
function comFound() {
  const q = fold($('#com-search').value.trim());
  return comBeaches.filter(b => !q || b.text.includes(q));
}
// One visit shared with a wrong place, or from another continent, must not shrink Greece to a dot: the map shows Greece, Cyprus and their
// neighbours, and what is farther away only when nothing else was found.
function mapFound() {
  drawPins();
  const all = comFound().filter(b => b.lat != null).map(b => [b.lat, b.lon]), near = all.filter(([lat, lon]) => lat > 33 && lat < 43 && lon > 17 && lon < 36);
  fitNew(comMap, near.length ? near : all);
}
function renderBeachList() {
  const grid = $('#com-grid');
  if (!grid) return;
  const last = b => b.latest?.litter;
  const order = {
    litter: (a, b) => (last(b) ?? -1) - (last(a) ?? -1),
    clean: (a, b) => (last(a) ?? Infinity) - (last(b) ?? Infinity),
    recent: (a, b) => b.visits[0].visited_at.localeCompare(a.visits[0].visited_at),
    name: (a, b) => a.name.localeCompare(b.name, LOCALE),
  }[$('#com-sort').value];
  const shown = comFound().sort(order);
  grid.innerHTML = shown.length ? shown.slice(0, pageSize.beaches).map(beachCard).join('') : `<p class="hint">${t('noMatch')}</p>`;
  moreButton(grid, 'beaches', shown.length, renderBeachList);
}
let searching;
$('#com-search').oninput = $('#com-sort').onchange = e => {
  pageSize.beaches = PER_PAGE.beaches;
  renderBeachList();
  if (e.target.id !== 'com-search' || !comMap) return;
  clearTimeout(searching);
  searching = setTimeout(mapFound, 350); // the map goes there once the typing pauses
};
$('#com-list').addEventListener('click', e => { const c = e.target.closest('.beach-card'); if (c) openBeach(c.dataset.site); });
// On a big screen the map stays beside the list (style.css). It names the beach that the mouse, or the keyboard, is at.
let named;
function nameOnMap(card) {
  const site = card?.dataset.site;
  if (site === named) return;
  comPins.get(named)?.closeTooltip();
  comPins.get(named = site)?.openTooltip();
}
$('#com-list').addEventListener('pointerover', e => { if (e.pointerType === 'mouse') nameOnMap(e.target.closest('.beach-card')); });
$('#com-list').addEventListener('pointerleave', () => nameOnMap());
$('#com-list').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) nameOnMap(e.target.closest('.beach-card')); });
$('#com-list').addEventListener('focusout', () => nameOnMap());

// The beach sheet: latest number against the EU limit, history, materials, top items, sea values, school visits.
const beachDlg = $('#beach');
beachDlg.onclick = e => { if (e.target === beachDlg) beachDlg.close(); }; // backdrop
function openBeach(site) {
  const b = comBeaches.find(x => x.site === site);
  if (!b) return;
  const history = b.surveys, n = b.latest?.litter;
  const mean = (key, of = b.visits) => { const xs = of.map(v => v[key]).filter(x => x != null); return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null; };
  const avgLitter = mean('litter', history), temp = mean('temp'), ph = mean('ph');
  const avgOf = key => { // item groups or materials per 100 m, averaged over the records that list them
    const rs = b.visits.filter(v => v[key]), sum = {};
    for (const v of rs) for (const [k, x] of Object.entries(v[key])) sum[k] = (sum[k] ?? 0) + x;
    return Object.entries(sum).map(([k, x]) => [k, x / rs.length]).sort((p, q) => q[1] - p[1]);
  };
  const items = avgOf('items').filter(([k]) => k !== 'other').slice(0, 6);
  const mats = avgOf('materials'), matSum = mats.reduce((s, [, x]) => s + x, 0);
  const pct = x => `${Math.round((x / matSum) * 100)}%`;
  const top = Math.max(...history.map(v => v.litter), 1);
  const photos = b.visits.flatMap(v => (v.shared_photos ?? []).map(p => sharedPhotoUrl(p.path)));
  const schools = b.visits.filter(v => !isPreset(v));
  const mine = new Set(db.observations.map(o => o.shared?.id));
  // A school beach next to the reference beaches: the nearest one and the median.
  const cmp = b.school && n != null ? compareRef(n, b.lat, b.lon, b.site) : null;
  const bars = cmp && [[t('thisBeach'), n], cmp.near && [`${esc(cmp.near.b.name)} <small>${t('kmAway', { km: Math.round(cmp.near.km) })}</small>`, cmp.near.b.latest.litter],
    [t('refMedian'), cmp.median]].filter(Boolean);
  const barTop = bars && Math.max(...bars.map(x => x[1]), 1);
  const body = $('#beach-body'), sea = seaChart(b.lat, b.lon);
  body.innerHTML = `
    <header class="sheet-head"><div><h2 id="beach-title">${esc(b.name)}</h2><p class="hint">${esc(b.area)}</p></div>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${icon('x')}</button></header>
    ${photos.length ? `<div class="b-photos" data-photos="${esc(JSON.stringify(photos))}" data-cap="${esc(b.name)}">${photos.slice(0, 6).map((u, i) => `<button type="button" data-i="${i}" aria-label="${t('photoOf', { i: i + 1, n: photos.length })}"><img src="${u}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    ${n != null ? `<div class="b-hero ${tone(n)}"><b>${show2(n)}</b><p>${t('latestRecord', { date: fmtDay(b.latest.visited_at) })}<br>
      <strong>${n > EU_LIMIT ? t('timesOver', { x: timesLimit(n) }) : t('underLimit')}</strong></p></div>` : ''}
    <div class="tiles b-tiles">
      ${avgLitter != null ? tile(show2(Math.round(avgLitter)), t('avgLitter')) : ''}
      ${tile(b.visits.length, t('comRecords'))}
      ${temp != null ? tile(`${fmtNum(temp, 1)} °C`, t('seaTemp')) : ''}
      ${ph != null ? tile(fmtNum(ph, 2), t('seaPh')) : ''}
    </div>
    ${cmp ? `<h3>${t('compareTitle')}</h3><ul class="b-items b-cmp">${bars.map(([label, x], i) => `
      <li class="${tone(x)}${i ? '' : ' me'}" style="--v:${(x / barTop).toFixed(3)}"><span>${label}</span><i></i><b>${show2(x)}</b></li>`).join('')}</ul>
      <p class="hint">${t('cmpRank', { k: cmp.dirtier, of: cmp.of })}</p>` : ''}
    ${history.length > 1 || history[0]?.temp != null ? `<h3>${t('historyTitle')}</h3><ol class="b-history">${history.map(v => `
      <li class="${tone(v.litter)}" style="--v:${(v.litter / top).toFixed(3)}">
        <span>${fmtDay(v.visited_at)}<small>${isPreset(v) ? t('kind_' + (v.kind ?? 'study')) + (v.sections ? ` · ${t('nSections', { n: v.sections })}` : '') : esc(v.school) + (v.stage === 'monitor' ? '' : ` · ${stage(v.stage)}`)}</small></span>
        <i></i><b>${show2(v.litter)}</b>
        <small class="env">${[v.temp != null && `${fmtNum(v.temp, 1)}&nbsp;°C`, v.ph != null && `pH&nbsp;${fmtNum(v.ph, 2)}`].filter(Boolean).join(' · ')}</small>
      </li>`).join('')}</ol>` : ''}
    ${sea ? `<h3>${t('seaHere')}</h3><div class="b-sea"></div><p class="hint">${seaText(sea.facts)}</p>` : ''}
    ${mats.length ? `<h3>${t('materialsTitle')}</h3>
      <div class="b-mats" role="img" aria-label="${mats.map(([k, x]) => `${t('mat_' + k)} ${pct(x)}`).join(', ')}">${mats.map(([k, x]) => `<i class="m-${k}" style="flex:${x.toFixed(2)}"></i>`).join('')}</div>
      <ul class="b-legend">${mats.filter(([, x]) => x / matSum >= 0.01).map(([k, x]) => `<li><i class="m-${k}"></i>${t('mat_' + k)} <b>${pct(x)}</b></li>`).join('')}</ul>` : ''}
    ${items.length ? `<h3>${t('topItems')}</h3><ul class="b-items">${items.map(([k, x]) => `
      <li style="--v:${(x / items[0][1]).toFixed(3)}"><span>${t('it_' + k)}</span><i></i><b>${show2(Math.round(x))}</b></li>`).join('')}</ul>` : ''}
    ${schools.length ? `<h3>${t('schoolRecords')}</h3>${schools.map(v => `
      <div class="b-school">
        <p><b>${esc(v.school)}</b> · ${fmtDay(v.visited_at)} <span class="stage ${v.stage}">${stage(v.stage)}</span></p>
        <p class="metrics">${metrics(v)}${CLASSES.filter(c => v.counts?.[c.id]).map(c => `<span style="--c:${c.color}"><i class="dot"></i>${cname(c)}: ${Number(v.counts[c.id])}</span>`).join('')}</p>
        ${v.notes ? `<p class="notes">${esc(v.notes)}</p>` : ''}
        ${mine.has(v.id) ? `<span class="example">${t('shared')}</span>` : `<button type="button" class="btn quiet" data-report="${v.id}">${icon('flag')}${t('report')}</button>`}
      </div>`).join('')}` : ''}
    ${schools.length < b.visits.length ? `<p class="b-src"><b>${t('sourcesTitle')}:</b> ${t('srcNote')}</p>` : ''}
    <div class="row">${b.lat != null ? `<button type="button" class="btn" data-fly>${icon('pin')}${t('showOnMap')}</button>` : ''}
      ${n != null ? `<button type="button" class="btn" data-twin>${icon('twin')}${t('tabTwin')}</button><button type="button" class="btn" data-card>${icon('share')}${t('shareImage')}</button>` : ''}</div>`;
  wirePhotos(body);
  body.querySelector('[data-close]').onclick = () => beachDlg.close();
  const fly = body.querySelector('[data-fly]');
  if (fly) fly.onclick = () => {
    beachDlg.close();
    if (!comPins.has(b.site)) { // nothing was counted there in the year of the slider
      stopYears();
      $('#years').value = comYears.length;
      drawPins();
    }
    $('#com-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
    comMap.flyTo([b.lat, b.lon], closer(comMap, 12), { duration: 0.8 });
    comMap.once('moveend', () => comPins.get(b.site)?.openTooltip());
  };
  body.querySelector('[data-twin]')?.addEventListener('click', () => { beachDlg.close(); openTwin(b.site, 'map:'); });
  const card = body.querySelector('[data-card]');
  if (card) card.onclick = () => shareBeach(b).catch(() => toast(t('err_other'), true));
  body.querySelectorAll('[data-report]').forEach(btn => btn.onclick = async () => {
    if (!(await ask(t('confirmReport'), { ok: t('report'), danger: true }))) return;
    await reportVisit(btn.dataset.report).catch(() => {});
    btn.outerHTML = `<span class="example">${t('reported')}</span>`;
    toast(t('reported'));
  });
  beachDlg.showModal();
  body.scrollTop = 0;
  if (sea) plot(body.querySelector('.b-sea'), sea.draw, sea.points);
}

// The beach as a picture to share (card.js).
async function shareBeach(b) {
  const n = b.latest.litter;
  const canvas = await beachPicture({
    name: b.name, area: b.area, number: show2(n), tone: tone(n), when: t('cardItems', { date: fmtDay(b.latest.visited_at) }),
    means: n > EU_LIMIT ? t('timesOver', { x: timesLimit(n) }) : t('underLimit'),
    bars: b.surveys.slice(0, 10).reverse()
      .map(v => ({ value: v.litter, tone: tone(v.litter), label: new Date(v.visited_at).toLocaleDateString(LOCALE, { month: 'short', year: '2-digit' }) })),
    from: b.school ? b.visits.find(v => !isPreset(v)).school : t('cardSource'),
  });
  await openCard(canvas, b.name, `${b.name}: ${show2(n)} / 100 m`);
}

// ---------- data: export, backup, restore ----------

function renderData() {
  checkOffline();
  renderAsked();
  $('#storage-text').textContent = inside ? insideSays() : t('storage_' + api.platform) + (forgets ? ' ' + t('storageForgets') : '');
  $('#demo-toggle').textContent = t(hasDemo() ? 'demoRemove' : 'demoLoad');
}

// What is already on this device, and one button for the rest. Bytes still to download; null where the browser cannot keep the app.
let offline = null;
async function checkOffline() {
  offline = await api.offline().catch(() => null);
  const ready = offline && !offline.ai && !offline.media && offline.app;
  const mb = n => (n / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 0 }) + '\u00a0MB';
  $('#offline-text').textContent = t(offline ? 'offText' : 'offCannot');
  $('#offline-list').innerHTML = !offline ? '' : [[t('offApp'), offline.app ? 0 : 1e6], ['BlueVision AI', offline.ai], [t('offMedia'), offline.media]].filter((_, i) => i !== 1 || api.canAi)
    .map(([name, left]) => `<li class="${left ? '' : 'ok'}">${left ? '<i></i>' : icon('check')}<span>${name}</span>${left ? `<small>${mb(left)}</small>` : ''}</li>`).join('');
  $('#offline-get').hidden = !offline || ready;
  $('#offline-get span').textContent = t('offGet');
  $('#offline-card').classList.toggle('ok', !!ready);
  return ready;
}
$('#offline-get').onclick = async () => {
  const b = $('#offline-get');
  b.disabled = true;
  try {
    await api.getReady(f => {
      b.querySelector('span').textContent = t('offGetting', { pct: Math.floor(f * 100) });
      b.style.setProperty('--done', f);
    });
    toast(t('offReady'));
  } catch (e) { toast(t(e.name === 'QuotaExceededError' ? 'saveFull' : 'offFailed'), true); }
  b.disabled = false;
  b.style.removeProperty('--done');
  checkOffline();
};

// ---------- ready to present? ----------

// What a presentation needs, tried for real on this computer: the browser asks about the camera now, and not in front of
// everyone. Each one gives back whether it works, and what to say: that it does, or what to do.
const TRIES = [
  ['offTitle', async () => (await checkOffline()) ? [true, t('ckOffline')] : [false, t(offline ? 'ckOnline' : 'offCannot')]],
  ['analyzing', async () => [true, t('ckAi', { s: (await aiSpeed()).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })], e => aiProblem(e)],
  ['liveOpen', async () => {
    (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(track => track.stop());
    return [true, t('ckCamera')];
  }, cameraProblem],
  ['ck3d', () => document.createElement('canvas').getContext('webgl2') ? [true, t('ck3d')] : [false, t('ckNo3d')]],
  ['ckKit', () => canKit ? [true, t('ckKit')] : [false, t('ckNoKit')]],
  ['prResult', async () => { const { result } = await slideData(); return result.demo ? [false, t('ckDemo')] : [true, t('ckOwn', { site: result.site })]; }],
];
// What a jury may ask, with short answers from the app's own numbers and the slide that shows it: to rehearse with.
const ASKED = { done: 'end', limit: 'problem', goals: 'ways', worked: 'result', exact: 'result', right: 'good', try: canLive ? 'live' : null, trained: 'see', energy: null, warm: 'warm', sources: 'problem', open: null, private: null, real: 'twin', often: 'plan', lab: 'lab', new: 'idea', cost: 'end', all: null, offline: 'end', made: null, next: 'plan' };
let asked; // as they stand there. What somebody has opened stays open, as long as nothing in them has changed
async function renderAsked() {
  await refReady;
  const done = soFar(), { all } = MEASURED, { lat, lon } = seaPlace(), share = n => Math.round((n / all.photos) * 100), over = refBeaches.filter(b => b.latest.litter > EU_LIMIT).length;
  const facts = { done: done.length && { list: done.map(d => `${d.n} ${d.says}`).join(', ') }, limit: { n: refBeaches.length, over }, warm: seaChart(lat, lon)?.facts, right: { n: all.photos, right: share(all.right), litter: share(all.litter) }, trained: { of: CLASSES[0].prompts.length } };
  const html = Object.entries(ASKED).filter(([k]) => !['done', 'warm'].includes(k) || facts[k]).map(([k, slide]) => `<details><summary>${t('q_' + k)}</summary><p>${t('a_' + k, facts[k])}</p>
    ${slide ? `<button type="button" class="link" data-slide="${slide}">${t('askedSlide', { name: slideName(slide) })}${icon('arrow')}</button>` : ''}</details>`).join('');
  if (html === asked) return;
  $('#asked').innerHTML = asked = html;
  document.querySelectorAll('#asked [data-slide]').forEach(b => { b.onclick = () => present(b.dataset.slide); });
}
addEventListener('beforeprint', () => {
  document.querySelectorAll('#asked details').forEach(d => { d.open = true; }); // on paper with the answers
  document.querySelectorAll('.page.active .map').forEach(m => { m.style.setProperty('--w', m.clientWidth); m.style.setProperty('--h', m.clientHeight); });
});
$('#check-go').onclick = async () => {
  const list = $('#check-list'), b = $('#check-go');
  if (b.ariaBusy) return; // not disabled: that would take the keyboard's focus away
  b.ariaBusy = 'true';
  const power = await navigator.getBattery?.().catch(() => null); // laptops slow down on battery, or stop in the middle
  const tries = [...TRIES];
  if (ownVisits().length) tries.push(['backupTitle', () => { const n = uncopied().length; return n ? [false, t('ckNoCopy', { n })] : [true, t('ckCopy')]; }]);
  if (dark()) tries.push(['ckDark', () => [false, t('ckDark')]]); // a projector's black is only as dark as the room
  if (power && !power.charging) tries.push(['ckBattery', () => [false, t('ckBattery', { n: Math.round(power.level * 100) })]]);
  list.replaceChildren(...tries.map(([name]) => Object.assign(document.createElement('li'), { className: 'wait', innerHTML: `<i></i><span class="${name === 'analyzing' ? 'busy' : ''}">${t(name)}</span>` }))); // .busy: how far the AI's download is
  const good = await Promise.all(tries.map(async ([, run, problem], i) => {
    const [ok, says] = await Promise.resolve().then(run).catch(e => [false, problem?.(e) ?? e.message]);
    list.children[i].className = ok ? 'ok' : 'no';
    list.children[i].innerHTML = `${ok ? icon('check') : '<span class="badge">!</span>'}<span>${esc(says)}</span>`;
    return ok;
  }));
  b.ariaBusy = null;
  if (good.every(Boolean)) toast(t('ckAll'));
};

// The connection comes and goes: say so calmly, and let the AI finish what it could not download.
function network() {
  document.documentElement.classList.toggle('offline', !navigator.onLine);
  $('#net span').textContent = navigator.onLine ? '' : t('offNow');
}
addEventListener('offline', network);
addEventListener('online', () => {
  network();
  for (const p of allPhotos()) errors.delete(p.ref);
  analyzeRest();
  takeBack();
});
network();
takeBack();

const today = () => localIso(Date.now()).slice(0, 10);
const flashDone = btn => { // download icon blurs into a check for a moment
  const sw = btn.querySelector('.swap');
  sw.classList.add('on');
  btn.classList.add('ok'); // one pulse to confirm, with a short buzz on phones in the same frame
  navigator.vibrate?.(12);
  setTimeout(() => { sw.classList.remove('on'); btn.classList.remove('ok'); }, 1600);
};

$('#export').onclick = async () => {
  const own = ownVisits(), visits = own.length ? own : db.observations; // the example only while there is nothing else
  const kinds = ITEM_KEYS.filter(k => visits.some(o => o.items?.[k])), more = MORE.filter(k => visits.some(o => o[k] != null)); // only what somebody counted or measured
  const head = [t('fBeach'), t('fDate'), t('fStage'), t('lat'), t('lon'), t('fTemp'), 'pH', ...more.map(k => `${t(SENSORS[k].name)} (${SENSORS[k].unit.trim()})`), t('fLitter'), ...kinds.map(k => t('it_' + k)), t('photos'), ...CLASSES.map(cname), t('fNotes')];
  // Excel reads such a file the way the country writes numbers: with a decimal comma, as in Greece, ";" stands between the cells.
  const comma = lang === 'el' || (0.5).toLocaleString().includes(','), sep = comma ? ';' : ',';
  const words = v => (/^[-+=@]/.test(v) ? ` ${v}` : v); // a note that begins with a dash: Excel would work it out like a formula
  const q = v => (v == null ? '' : typeof v === 'number' ? (comma ? `${v}`.replace('.', ',') : v) : /[",;\n]/.test(v) ? `"${words(v).replace(/"/g, '""')}"` : words(v));
  const rows = visits.toSorted(byTime).map(o => {
    const s = classShare([o]);
    return [o.site, o.date.replace('T', ' '), stage(o.stage), o.lat, o.lon, o.temp, o.ph, ...more.map(k => o[k]), o.litter, ...kinds.map(k => (o.items ? o.items[k] ?? 0 : null)), s.n, ...CLASSES.map(c => s.counts[c.id]), o.notes];
  });
  // BOM so Excel shows Greek correctly
  if (await api.saveFile(`blueguardian-${today()}.csv`, '﻿' + [head, ...rows].map(r => r.map(q).join(sep)).join('\r\n')))
    flashDone($('#export'));
};

// One JSON file: the database plus every photo as a data URL. Photos are already shrunk, so this stays manageable.
// ponytail: whole backup is built in memory; switch to a streamed zip if schools reach thousands of photos.
const dataUrl = blob => new Promise(resolve => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.readAsDataURL(blob);
});
// Everything in one text: the visits with their photos and corrections.
async function pack() {
  const photos = {};
  for (const p of allPhotos()) {
    const res = await fetch(api.photoUrl(p.file));
    if (res.ok) photos[p.file] = await dataUrl(await res.blob());
  }
  return JSON.stringify({ app: 'blueguardian', version: 1, db, photos });
}
const saveBackup = async (text, quiet) => {
  if (!await api.saveFile(`blueguardian-backup-${today()}.json`, text)) return;
  flashDone($('#backup'));
  if (!inside) copied();
  if (!quiet && !$('#data').classList.contains('active')) toast(t('copyMade'));
};
$('#backup').onclick = async () => saveBackup(await pack());
// From a phone straight to the class's computer, by mail or whatever the phone offers. As .txt: Chrome sends no .json.
const parcel = text => ({ files: [new File([text], `blueguardian-${today()}.txt`, { type: 'text/plain' })] });
$('#send').hidden = !navigator.canShare?.(parcel('{}'));
$('#send').onclick = async () => {
  const text = await pack(), send = () => navigator.share(parcel(text)).then(() => '', e => e.name);
  let problem = await send();
  // With many photos it takes longer than a press counts: one more is needed.
  if (problem === 'NotAllowedError') problem = await ask(t('sendReady'), { ok: t('sendGo') }) ? await send() : 'AbortError';
  if (!problem) copied();
  else if (problem !== 'AbortError') saveBackup(text); // too big for the menu (Chrome: 50 MB): the file, to be sent by hand
};
// A phone sends the copy away, so that it is not on the phone alone. A computer puts it into the downloads.
const sends = !$('#send').hidden && matchMedia('(pointer: coarse)').matches;
$('#copy-now use').setAttribute('href', sends ? '#i-share' : '#i-download');
$('#copy-now').onclick = () => $(sends ? '#send' : '#backup').click();
// After every visit by itself: not on an iPhone or iPad, which ask about every file.
const each = $('#backup-each');
$('#copy-each').hidden = each.parentElement.hidden = apple || inside;
each.checked = !!localStorage.autoCopy;
each.onchange = () => {
  if (!each.checked) return delete localStorage.autoCopy;
  localStorage.autoCopy = 1;
  if (uncopied().length) $('#backup').click(); // the first one at once
};
$('#copy-each').onclick = () => { each.checked = true; each.onchange(); };

// Restore adds the visits that aren't here yet. It never overwrites or deletes anything. The example comes along only once, and only
// when a single copy moves to a device that has no visits of its own yet: not with every phone of a class.
const fileRestore = $('#file-restore');
$('#restore').onclick = () => fileRestore.click();
fileRestore.onchange = () => { addBackups([...fileRestore.files]); fileRestore.value = ''; };
let adding = Promise.resolve();
const addBackups = all => adding = adding.catch(() => {}).then(async () => { // a class brings one from each phone: one after the other
  const alone = all.length === 1 && !ownVisits().length;
  let added = 0, bad = 0, full = false;
  for (const file of all.toSorted((a, b) => b.lastModified - a.lastModified)) { // of a visit that is in several of them, the newest counts
    try { added += await addBackup(file, alone); }
    catch (e) { if (e.name === 'QuotaExceededError') { full = true; break; } bad++; }
  }
  if (added) refresh();
  $('#restore-see').hidden = !added || !groups().length;
  $('#restore-note').textContent = [added ? t('restored', { n: added }) : !full && bad < all.length && t('restoredNone'), full && t('saveFull'), bad && t('restoreBad', { n: bad })].filter(Boolean).join(' ');
});
const partsOf = o => (Array.isArray(o.parts) ? o.parts.map(String) : []); // of a visit that was made of several (unite)
async function addBackup(backupFile, alone) {
  const note = $('#restore-note'), visits = [], files = [];
  let taken = [];
  try {
    const backup = JSON.parse(await backupFile.text());
    if (backup.app !== 'blueguardian' || !Array.isArray(backup.db?.observations)) throw new Error('not a backup');
    const sameModel = backup.db.model === TEXT.model;
    const united = new Set(db.observations.flatMap(partsOf)), have = new Set([...db.observations.map(o => o.id), ...united]), example = !hasDemo() && (alone || backup.db.observations.every(o => o.demo));
    let missing = backup.db.observations.filter(o => !have.has(o.id) && (!o.demo || example) && !(partsOf(o)[0] && partsOf(o).every(id => united.has(id))));
    // A visit that was made of several elsewhere holds some that are here too: only one of the two may stay, or they count twice.
    const inside = new Set(missing.flatMap(partsOf)), ids = o => (partsOf(o)[0] ? partsOf(o) : [o.id]);
    taken = db.observations.filter(o => ids(o).every(id => inside.has(id)));
    if (taken.length && !(await ask(t('uniteTake', { n: taken.length }), { ok: t('uniteTakeYes'), no: t('uniteTakeNo') }))) {
      const stay = new Set(taken.flatMap(ids));
      missing = missing.filter(o => !partsOf(o).some(id => stay.has(id)));
      taken = [];
    }
    let left = missing.reduce((n, o) => n + (o.photos?.length ?? 0), 0);
    for (const o of missing) {
      const photos = [];
      for (const p of o.photos ?? []) {
        note.textContent = t('photosComing', { n: left-- });
        if (!String(backup.photos?.[p.file]).startsWith('data:')) continue;
        const file = await storePhoto(await (await fetch(backup.photos[p.file])).blob())
          .catch(e => { if (e.name === 'QuotaExceededError') throw e; }); // one broken photo must not stop the rest
        if (!file) continue;
        files.push(file);
        const emb = sameModel && Array.isArray(p.emb) && p.emb.length === TEXT.classes[0][0].length && p.emb.every(Number.isFinite) ? p.emb : null;
        photos.push({ file, emb, label: CLASSES.some(c => c.id === p.label) ? p.label : null });
      }
      visits.push({
        id: String(o.id), site: String(o.site ?? ''), date: String(o.date ?? ''), lat: num(o.lat), lon: num(o.lon),
        stage: ['monitor', 'before', 'action', 'after'].includes(o.stage) ? o.stage : 'monitor',
        temp: num(o.temp), ph: num(o.ph), litter: num(o.litter), notes: String(o.notes ?? ''), photos, ...(o.demo && { demo: true }),
        ...Object.fromEntries(MORE.map(k => [k, num(o[k])]).filter(([, n]) => n != null)),
        ...(o.items && typeof o.items === 'object' && { items: cleanItems(o.items) }), ...(partsOf(o)[0] && { parts: partsOf(o) }), ...(o.same === true && { same: true }),
        ...(typeof o.shared?.id === 'string' && typeof o.shared?.key === 'string' && { shared: { id: o.shared.id, key: o.shared.key, ...(o.shared.old && { old: true }) } }),
      });
    }
  } catch (e) {
    api.removePhotos(files);
    throw e;
  }
  takeBack(...taken.flatMap(o => o.shared ?? []).filter(s => !visits.some(o => o.shared?.id === s.id)));
  api.removePhotos(taken.flatMap(o => o.photos.map(p => p.file)));
  db.observations = db.observations.filter(o => !taken.includes(o)).concat(visits);
  noteCopied(visits.filter(o => !o.demo), inCopy());
  return visits.length;
}
$('#restore-see').onclick = seeGroups;

// For a computer that others use too. The language, the colours and how fast the AI may run say nothing about anybody: they stay.
$('#wipe').onclick = async () => {
  const shared = db.observations.filter(o => o.shared).length;
  const question = t('confirmWipe', { n: db.observations.length, photos: allPhotos().length }) + (shared ? ' ' + t('confirmWipeShared', { n: shared }) : '');
  if (!(await ask(question, { ok: t('wipeBtn'), danger: true }))) return;
  over = true; // the AI may still be reading photos: its answers must not bring the visits back
  try {
    await writing;
    await api.forget();
    for (const key of Object.keys(localStorage)) if (!['lang', 'theme', 'aiThreads', 'leaving'].includes(key)) localStorage.removeItem(key);
    sessionStorage.clear();
    tabs?.postMessage('deleted');
  } finally { startOver(); } // had something gone wrong, it would show what is still there
};

// ---------- theme + language ----------

const dark = () => document.documentElement.dataset.theme === 'dark', looks = [$('#theme'), $('#present-look')]; // in the menu and in the presentation
const syncTheme = () => looks.forEach(b => b.querySelector('.swap').classList.toggle('on', dark()));
looks.forEach(b => b.addEventListener('click', () => switchTheme(() => {
  localStorage.theme = dark() ? 'light' : 'dark';
  applyTheme();
  syncTheme();
})));
systemDark.addEventListener('change', syncTheme);
syncTheme();

$('#lang').onclick = () => {
  localStorage.lang = lang === 'el' ? 'en' : 'el';
  address(); // not the link that opened the presentation or the camera
  save().then(() => location.reload());
};

// ---------- start ----------

// A visit form that was open when the page closed. Not when another tab has it open right now.
if (!(await navigator.locks?.query())?.held.some(l => l.name === 'draft')) keptDraft = await api.loadDraft().catch(() => null);

const sent = await api.sent().catch(() => []); // from the phone's gallery

const hash = location.hash.slice(1);
history.replaceState({ n: Date.now(), page: 'dashboard', first: true, ...history.state }, '');
here = history.state.n;
// QR code from a beach report: start a new visit at that beach.
const link = hash.startsWith('visit?') && Object.fromEntries(new URLSearchParams(hash.slice(6)));
if (link) {
  history.replaceState(history.state, '', location.pathname);
  const lat = Number(link.lat), lon = Number(link.lon), ok = link.lat && link.lon && Number.isFinite(lat) && Number.isFinite(lon);
  render();
  openObs(null, { site: String(link.site ?? '').slice(0, 80), ...(ok && { lat, lon }) });
} else if (PARTS.includes(hash)) { setSub(hash); show('ideas'); } // links from the website
else if (hash === 'ways') { toWays = true; show('ideas'); }
else if (hash.startsWith('model-')) { show('ideas'); openModel(hash.slice(6)); } // a 3D Lab model
else if (Object.hasOwn(pages, hash)) show(hash); // e.g. app/#community from the website
else if (hash === 'space') { goUp = true; show('twin'); }
else if (hash === 'plan') { goAhead = true; show('twin'); }
else if (hash.split('-')[0] === 'present') { render(); present(hash.slice(8)); } // its slide: present-twin
else if (hash === 'live' || hash === 'duel') show('ai');
else render();
document.documentElement.classList.add('started'); // the page is up: see .no-start
checkOffline().then(() => current === 'dashboard' && renderGuide());
analyzeRest(); // the app was closed before the AI had read them all
if (keptDraft && !link && sessionStorage.drafting) { // this very tab was reloaded with the form open: carry on
  reopenDraft();
  toast(t('draftBack'));
}
if (sent.length) ai.keep(sent);

// First launch: offer the example beach (not when a QR code or a photo from the gallery already opened a visit).
if (late || ((link || sent.length) && !stored)) save();
else if (!stored) {
  const welcome = $('#welcome');
  renderIntro(welcome);
  // What a link asked for comes first. The presentation, the camera or a model: the welcome waits until it is closed (with both
  // open, one Esc would close the two of them). A page: until they go to another one, and if they have used the app by then it stays away.
  const before = { present: $('#present'), live: canLive && $('#live'), duel: $('#duel'), model: $('#model') }[hash.split('-')[0]], on = [...PARTS, 'ways'].includes(hash) ? 'ideas' : ['space', 'plan'].includes(hash) ? 'twin' : hash;
  const open = () => document.querySelector('dialog[open]') || db.observations.length || welcome.showModal();
  if (before) before.addEventListener('close', () => setTimeout(open, 300), { once: true });
  else if (Object.hasOwn(pages, on) && on !== 'dashboard') waiting = { on, then: open };
  else open();
  welcome.addEventListener('close', save);
  // Either way in, the tour follows, once the intro has faded out.
  $('#welcome-empty').onclick = () => { welcome.close(); setTimeout(startTour, 250); };
  $('#welcome-demo').onclick = async () => { welcome.close(); await loadDemo(); setTimeout(startTour, 250); };
}
if (hash === 'live' && canLive) openLive(ai); // from the website
if (hash === 'duel') openDuel(ai);
// The same links while the app is open, pasted or from the menu of its icon (manifest.webmanifest). Closing what a link
// opened takes the link out of the address: it can then be followed again.
addEventListener('hashchange', () => location.hash && !history.state && location.reload()); // with a state it is a step of address()
for (const id of ['#present', '#live', '#duel', '#model']) $(id).addEventListener('close', () => $('#present').open || address());
$('#present').addEventListener('close', () => { if (current === 'twin') render(); }); // its slides have borrowed the picture
