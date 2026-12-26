// The Digital Twin: a beach in miniature (shore.js), as it was at each of its visits, with a time line to press, to walk
// through with the arrow keys or to play. Next to it: what was found, what the kit measured and what is usual there (sea.js),
// and what the AI saw in the photos. From the beach it goes up to the satellite and back (space.js). app.js has it on a page,
// present.js on a slide.
import { t, lang, inMonth } from './i18n.js';
import { shore } from './shore.js';
import { calm } from './gl.js';
import { KINDS, BUOY, HALF, colors, lay, onSand, places, shoreline } from './shapes.js';
import { kitTile, SENSED } from './kit.js';
import { usualAt, seaYears } from './sea.js';
import { photoAt, files, spot, spaceView, spaceText } from './space.js';
import { year } from './plan.js';
import { surveys } from './stats.js';
import { PLANS, planName, planSays, bestPlan, planCard } from './ahead.js';

const LOCALE = lang === 'el' ? 'el-GR' : 'en-GB', STEP = 3000, FLY = 1500; // milliseconds from one visit to the next when it plays, and from the beach up to the satellite
const PAPER = [656, 400]; // how large the picture is on a sheet of A4: the shape is in style.css
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const show = (v, digits = 2) => v.toLocaleString(LOCALE, { maximumFractionDigits: digits });
const day = (d, how = { dateStyle: 'medium' }) => new Date(d).toLocaleDateString(LOCALE, how);
const stage = o => (o.stage === 'monitor' ? '' : t('stage_' + o.stage)); // an ordinary visit needs no name
const kindName = k => t(k === 'any' ? 'twinAny' : 'it_' + k);

// ---------- without WebGL: the beach from above, as a drawing ----------

function flat(look) {
  const box = Object.assign(document.createElement('div'), { className: 'twin-flat' }), [w, h] = HALF;
  const say = () => look(([x, y]) => [(x + w) / w / 2, (h - y) / h / 2], { sky: [w * .5, h * .8], buoy: [BUOY[0] - 4, BUOY[1]] });
  const its = () => box.querySelectorAll('.it');
  let all;
  new ResizeObserver(say).observe(box);
  return {
    canvas: box,
    show(visits, name, i) {
      all = lay(visits);
      const at = places(all.spots, name), water = Array.from({ length: 51 }, (_, k) => { const x = -w + k * w / 25; return `${x} ${(-shoreline(x)).toFixed(2)}`; }).join('L');
      box.innerHTML = `<svg viewBox="${-w} ${-h} ${w * 2} ${h * 2}" preserveAspectRatio="none" aria-hidden="true"><rect class="sand" x="${-w}" y="${-h}" width="${w * 2}" height="${h * 2}"/>
        <path class="sea" d="M${water}V${h}H${-w}Z"/><path class="foam" d="M${water}"/><circle class="buoy" cx="${BUOY[0]}" cy="${-BUOY[1]}" r="3"/>
        ${all.pieces.map(({ kind, spot, i: n }) => { const [x, y] = at[spot], some = colors(kind);
          return `<circle class="it" cx="${x.toFixed(1)}" cy="${(-y).toFixed(1)}" r="1.1" fill="${kind === 'butts' ? '#c98a45' : some[n % some.length]}"><title>${kindName(kind)}</title></circle>`; }).join('')}</svg>`;
      this.to(i);
      return all.per;
    },
    to(i) { its().forEach((c, n) => c.classList.toggle('gone', !all.there[i][n])); say(); },
    only(kind) { its().forEach((c, n) => c.classList.toggle('dim', !!kind && all.pieces[n].kind !== kind)); },
    space: say, // the two chips have new words: they stand anew
    rest() {}, under: () => null, icons: () => ({}),
    photo(i) {
      const copy = Object.assign(box.cloneNode(true), { at: { buoy: [(BUOY[0] - 4 + w) / w / 2, (h - BUOY[1]) / h / 2] } });
      copy.querySelectorAll('.it').forEach((c, n) => c.classList.toggle('gone', !all.there[i][n]));
      return copy;
    },
  };
}

// ---------- the beach with its time line ----------

let pic = null, asked = 0; // one picture for the whole app: a browser allows only a few
let on = null; // where it is now
const look = (where, spots) => on?.look(where, spots);
const picture = () => pic ??= solid() ?? flat(look);
const anew = made => { pic = made; if (on) twinIn(on.box, on.beach, { ...on.options, from: undefined }); };
// The beach in 3D, or null. Then the graphics card cannot do it, or it is only busy: it is asked three more times.
function solid() {
  let made = null;
  try { made = shore(look); } catch {}
  made?.canvas.addEventListener('webglcontextlost', () => anew(null)); // a phone took the memory back: a new picture
  if (!made && asked < 3) setTimeout(() => { const next = solid(); if (next) anew(next); }, 1000 * 3 ** asked++);
  return made;
}

// Was the beach cleaned between these two visits? Then the litter went into the bin, and not back to the sea.
const cleaned = (visits, a, b) => !!visits[b].soon || a < b && (visits[a].stage === 'action' || visits.slice(a + 1, b + 1).some(o => o.stage === 'action' || o.stage === 'after'));

// beach: { name, lat, lon, limit, visits: [{ date, stage, litter, items, temp, ph }], plan }, the oldest visit first. With a
// plan (pace() in plan.js) the time line goes on for a year: how the beach would look then on its worst day, with one of PLANS.
// from: the visit to start playing at; without it, it shows the last one. up: begin at the satellite; 'down': and come down
// from there first. ahead: begin with the year ahead. then(i): hears which visit is shown, and when it goes up or down.
export const warm = picture; // it takes a moment the first time
export function twinIn(box, beach, options = {}) {
  on?.stop();
  const { visits: seen, limit, plan } = beach, { from, then } = options, photo = photoAt(beach), last = seen.length - 1, lying = surveys(seen), top = Math.max(1, ...lying.map(o => o.litter)), counted = seen.some(o => o.litter != null);
  // The year ahead has a beach for every plan; what lies there is of the same kinds as so far. In the time line they are one step.
  const kinds = {}, end = plan ? seen.length : last;
  for (const o of plan ? seen : []) for (const [k, n] of Object.entries(o.items ?? {})) kinds[k] = (kinds[k] ?? 0) + n;
  const visits = [...seen, ...(plan ? PLANS : []).map(weeks => ({ soon: true, weeks, stage: 'soon', litter: year(plan, weeks, limit).most, items: kinds }))];
  let chosen = plan && bestPlan(beach);
  box.innerHTML = `
    <div class="twin-scene">
      <div class="twin-now"><p class="twin-day"></p><p class="twin-num"><b></b> <span></span></p></div><p class="twin-eu" role="status"></p>
      <div class="twin-view"><p class="twin-chip" data-at="sky" hidden></p><p class="twin-chip" data-at="buoy" hidden></p><p class="twin-tip" hidden></p>
      ${photo ? '<button type="button" class="twin-up"></button>' : ''}<div class="twin-tools"><button type="button" class="btn icon" data-rest data-tip="${t('twinRest')}" aria-label="${t('twinRest')}">${icon('refresh')}</button>${document.fullscreenEnabled
        ? `<button type="button" class="btn icon" data-full data-tip="${t('mapFull')}" aria-label="${t('mapFull')}">${icon('expand')}</button>` : ''}</div></div>
    </div>
    <div class="twin-time" ${end ? '' : 'hidden'}><button type="button" class="btn primary" data-play></button>
      <div class="twin-days" role="group" aria-label="${t('twinTime')}">${seen.map((o, i) => `<button type="button" data-visit="${i}" style="--v:${lying.includes(o) ? (o.litter / top).toFixed(3) : 0}"><b>${lying.includes(o) ? `${show(o.litter)}<span class="vh"> ${
        t(o.litter === 1 ? 'item' : 'items')}</span>` : ''}</b><i></i><span>${stage(o) || day(o.date, { year: 'numeric' })}</span><small>${day(o.date, { day: 'numeric', month: 'short' })}</small></button>`).join('')}${plan ? `<button type="button" class="soon"><b></b><i></i><span>${t('planGuess')}</span><small>${t('planSoon')}</small></button>` : ''}</div></div>`;
  const $ = s => box.querySelector(s), scene = $('.twin-view'), row = $('.twin-days'), days = [...row.children], [sky, buoy] = box.querySelectorAll('.twin-chip'), tip = $('.twin-tip');
  let at = from ?? (options.ahead && plan ? seen.length + chosen : last), timer, counting, playing = false, space; // space: the view from there, once somebody has gone up

  // The two chips stay next to the satellite (right of it) and the buoy (left of it), but inside the picture. at: from 0 to 1 across
  // and down. 100% is the chip itself.
  const chips = () => [sky, buoy].filter(c => !c.hidden), within = (v, size) => `clamp(8px, ${v}, ${size - 8}px - 100%)`;
  const beside = (c, at, w, h) => `${within(`${(at[0] * w).toFixed(1)}px - ${c === sky ? 0 : 100}%`, w)} ${within(`${(at[1] * h).toFixed(1)}px - 50%`, h)}`;
  const mine = on = {
    box, beach, options, photo, per: 1, up: false, // per: how many counted pieces one in the picture stands for
    get at() { return at; },
    plan: plan && { get on() { return at > last; }, get chosen() { return chosen; }, show: () => { play(false); step(end); }, choose(i) { chosen = i; ahead(); go(seen.length + i, true); } },
    only: kind => pic.only(kind),
    icons: kinds => pic.icons(kinds),
    paper() { // the picture as it is now, for the printer: it cannot take one that WebGL draws
      if (mine.up) return; // photos
      const [w, h] = PAPER, c = pic.photo(at, w * 2.5, h * 2.5, false);
      scene.querySelector('.twin-paper')?.remove();
      c.classList.add('twin-paper');
      canvas.after(c);
      for (const chip of chips()) chip.style.setProperty('--paper', beside(chip, c.at[chip.dataset.at] ?? chip.at, w, h));
    },
    look(where, spots) {
      const { clientWidth: w, clientHeight: h } = scene;
      for (const chip of chips()) chip.style.translate = beside(chip, chip.at = where(spots[chip.dataset.at]), w, h);
    },
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(counting);
      if (on === mine) on = null;
    },
  };
  const { canvas } = picture();
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('twinPicture', { site: beach.name }));
  scene.prepend(canvas);
  scene.parentElement.classList.toggle('flat', canvas.matches('.twin-flat'));
  mine.per = pic.show(visits, beach.name, at);

  const counts = onSand(visits).map(v => v?.litter);
  let shown = counts[at]; // the number runs from one count to the next
  function number(n, quick) {
    const out = $('.twin-num b'), a = quick ? n : shown ?? 0, start = performance.now();
    cancelAnimationFrame(counting);
    shown = n;
    const run = now => {
      const k = Math.min(1, Math.max(0, (now - start) / 1400)), done = k === 1 || a === n || calm.matches;
      out.textContent = done ? show(n) : show(a + (n - a) * (1 - (1 - k) ** 3), 0);
      if (!done) counting = requestAnimationFrame(run);
    };
    if (n == null) out.textContent = '–'; else run(start);
  }
  const place = () => Math.min(at, seen.length), step = i => go(i > last ? seen.length + chosen : i); // in the time line
  function ahead() { // the last step in it
    const b = row.querySelector('.soon'), n = visits[seen.length + chosen].litter;
    b.firstChild.innerHTML = `${show(n)}<span class="vh"> ${t('items')}, ${planName(PLANS[chosen])}</span>`;
    b.style.setProperty('--v', Math.min(1, n / top).toFixed(3));
  }
  function words(quick) {
    const o = visits[at], n = o.litter, picked = n != null && o.stage === 'action', there = counts[at], here = !o.soon && usualAt(beach.lat, beach.lon, o.date), eu = $('.twin-eu');
    $('.twin-day').innerHTML = o.soon ? `<span class="stage soon">${t('planGuess')}</span>`
      : `${stage(o) ? `<span class="stage ${o.stage}">${stage(o)}</span>` : ''}${day(o.date)}`;
    number(there, quick);
    $('.twin-num span').textContent = there == null ? '' : t(o.soon ? 'planMost' : picked ? 'twinPicked' : 'twinItems', { n: there });
    $('.twin-num').classList.toggle('old', n == null);
    eu.className = `twin-eu ${n == null || picked ? '' : n <= limit ? 'good' : 'bad'}`;
    eu.textContent = n == null ? t(!counted ? 'twinNone' : there != null ? 'twinLast' : visits.slice(0, at).some(v => v.litter != null) ? 'twinCleaned' : 'twinNotYet')
      : picked ? t('twinPickedUp') : n <= limit ? t(o.soon ? 'planUnder' : 'underLimit') : t('timesOver', { x: show(n / limit, n / limit < 10 ? 1 : 0) });
    if (o.soon) eu.insertAdjacentHTML('afterbegin', `<b aria-hidden="true">${planSays(beach, o.weeks).title}</b>`); // read aloud it is the slider, or the button, that says so
    sky.hidden = !here;
    if (here) sky.innerHTML = `${icon('sat')}<span><b>${show(here.from)}–${show(here.to)} °C</b><small>${t('twinUsual', { month: inMonth(o.date) })}</small></span>`;
    buoy.hidden = o.temp == null && o.ph == null;
    buoy.innerHTML = [o.temp != null && `${icon('thermometer')}<b>${show(o.temp)} °C</b>`, o.ph != null && `${icon('droplet')}<b>pH ${show(o.ph)}</b>`].filter(Boolean).join('');
    pic.space(!!here);
    tip.hidden = true;
    const now = days[place()];
    days.forEach(b => { b.setAttribute('aria-pressed', b === now); b.tabIndex = b === now ? 0 : -1; });
    row.scrollTo({ left: now.offsetLeft - (row.clientWidth - now.offsetWidth) / 2, behavior: quick || calm.matches ? 'auto' : 'smooth' }); // only the row moves, not the page
    then?.(at);
  }

  // Up to the satellite, or down to the beach: the photo opens out of the very spot where the beach is, and closes into it.
  const lift = $('.twin-up');
  let flight = [];
  function sign() { // on the button is where it leads to
    const small = mine.up ? pic.photo(at, 200, 140) : Object.assign(new Image(), { src: files(photo)[1], alt: '', onerror: () => { lift.hidden = true; } }); // without internet, and never seen before
    lift.innerHTML = `${small ? '' : icon('twin')}<span>${t(mine.up ? 'spaceDown' : 'spaceUp')}</span>`;
    if (small) lift.prepend(small);
    lift.style = spot(photo, beach).map((v, i) => `--m${'xy'[i]}:${v.toFixed(4)}`).join(';');
  }
  function photos() {
    scene.insertBefore(space = spaceView(photo, beach), lift);
    space.querySelectorAll('img').forEach(i => { i.onerror = () => { i.style.visibility = 'hidden'; lift.hidden = true; fly(false); }; }); // without them there is only the beach
  }
  const loaded = () => Promise.race([Promise.all([...space.querySelectorAll('img')].map(i => i.decode())).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  async function fly(up) {
    if (up === mine.up) return;
    mine.up = up;
    if (up) play(false);
    sign();
    then?.(at);
    if (!space) {
      photos();
      await loaded();
    }
    scene.classList.replace('up', 'flying') || scene.classList.add('flying');
    if (flight.length) flight.forEach(a => a.reverse()); // somebody has turned round on the way
    else {
      const r = scene.getBoundingClientRect(), s = space.querySelector('.space-spot').getBoundingClientRect(), far = calm.matches ? 1 : 16;
      const how = { duration: calm.matches ? 300 : FLY, easing: 'cubic-bezier(.45, 0, .35, 1)', direction: up ? 'normal' : 'reverse', fill: 'both' };
      const way = (from, clear) => Array.from({ length: 11 }, (_, i) => ({ scale: from * far ** (-i / 10), opacity: clear(i / 10) })); // as if one flew: every moment by the same part
      space.style.transformOrigin = canvas.style.transformOrigin = `${(s.x - r.x).toFixed()}px ${(s.y - r.y).toFixed()}px`;
      flight = [space.animate(way(far, k => Math.min(1, k * 2.5)), how), canvas.animate(way(1, k => Math.max(0, 1 - k * 2)), how)];
    }
    await Promise.all(flight.map(a => a.finished)).catch(() => {});
    if (mine.up !== up) return;
    scene.classList.remove('flying');
    scene.classList.toggle('up', up);
    flight.splice(0).forEach(a => a.cancel());
  }
  if (lift) lift.onclick = () => fly(!mine.up);

  function go(i, quick) {
    if (mine.up) fly(false);
    if (i === at) return;
    pic.to(i, true, cleaned(visits, at, i));
    at = i;
    words(quick);
  }
  function play(yes) { // from where it is
    const first = STEP / 2 + (yes && mine.up ? FLY : 0);
    if (yes) fly(false);
    clearTimeout(timer);
    playing = yes;
    $('[data-play]').innerHTML = `${icon(yes ? 'pause' : 'play')}<span>${t(yes ? 'yearsPause' : 'twinPlay')}</span>`; // on a small screen without the words
    const next = () => {
      if (!scene.clientWidth) return play(false); // the page was left
      step(place() + 1);
      if (place() < end) timer = setTimeout(next, STEP); else play(false);
    };
    if (yes) timer = setTimeout(next, first);
  }
  $('[data-play]').onclick = () => { if (!playing && place() >= last) step(0); play(!playing); }; // at the end it starts again
  days.forEach((b, i) => { b.onclick = () => { play(false); step(i); }; });
  row.onkeydown = e => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key], to = e.key === 'Home' ? 0 : e.key === 'End' ? end : by && Math.min(end, Math.max(0, place() + by));
    if (to == null || box.closest('#present')) return; // there the arrows move the slides
    e.preventDefault();
    play(false);
    step(to);
    days[to].focus({ preventScroll: true });
  };
  $('[data-rest]').onclick = () => { pic.rest(); canvas.focus({ preventScroll: true }); }; // the button goes away
  $('[data-full]')?.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen()));

  // What is this thing on the sand? The mouse over it, or a tap, says so. And whoever presses the satellite flies up to it.
  let down = [0, 0];
  const ask = e => {
    const r = scene.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, far = e.pointerType === 'touch' ? 26 : 15;
    const turned = e.type === 'pointermove' ? e.buttons : Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8, kind = e.target === canvas && !turned && pic.under(x / r.width, y / r.height, far);
    const high = kind === 'satellite', open = high && lift && !lift.hidden, press = e.type === 'pointerup';
    canvas.style.cursor = open ? 'pointer' : '';
    tip.hidden = !kind || (high && (press || !open));
    if (open && press) fly(true);
    if (tip.hidden) return;
    tip.textContent = high ? t('spaceUp') : kindName(kind);
    const half = tip.offsetWidth / 2 + 6;
    tip.style.translate = `${Math.min(r.width - half, Math.max(half, x)).toFixed()}px ${Math.max(tip.offsetHeight + 8, y - 14).toFixed()}px`;
  };
  scene.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }, true); // before the picture's own (gl.js): it keeps them to itself
  for (const kind of ['pointermove', 'pointerup']) scene.addEventListener(kind, ask, true);
  scene.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hidden = true; });

  if (plan) ahead();
  const start = () => play(from != null && at < last);
  if (lift && options.up) {
    play(false);
    photos();
    mine.up = true;
    if (options.up === 'down') { // all of the newer photo, for a moment, and down
      space.style.setProperty('--split', 0);
      scene.classList.add('flying');
      loaded().then(() => { if (on === mine) timer = setTimeout(start, 1000); });
    } else scene.classList.add('up');
  } else start();
  if (lift) sign();
  words(true); // last: the time line knows its width once the button next to it has its name
  return mine;
}
addEventListener('beforeprint', () => on?.box.closest('.page.active') && on.paper());

// What lies on the sand of these pictures. per: how many counted pieces one of them stands for.
export const sandSays = per => `${t('prTwinNote')}${per > 1 ? ` ${t('twinPer', { n: show(per) })}` : ''}`;
// For paper: a beach's pictures at these visits, each with the places in it that its `at` names (shore.js), and what to say below.
export function beachPictures({ name }, visits, width, height) {
  const was = on, p = picture();
  was?.stop();
  const says = sandSays(p.show(visits, name, 0));
  p.space(false);
  const pictures = visits.map((_, i) => p.photo(i, width, height));
  if (was) twinIn(was.box, was.beach, { ...was.options, from: undefined }); // where it was
  return { pictures, says };
}
// The slide: one of every visit that has a count, with its date and its number (what a clean-up picked up is another number, and
// only there if there is no count). Gives back what to say below.
export function twinSheet(box, beach) {
  const visits = surveys(beach.visits), { pictures, says } = beachPictures(beach, visits, 960, 640);
  box.style.setProperty('--cols', visits.length < 4 ? visits.length : Math.ceil(visits.length / 2));
  box.classList.toggle('two', visits.length > 3);
  box.classList.toggle('four', visits.length === 4);
  box.replaceChildren(...visits.map((o, i) => {
    const f = document.createElement('figure');
    f.innerHTML = `<figcaption><b>${show(o.litter)}</b>${stage(o) ? `<span class="stage ${o.stage}">${stage(o)}</span>` : ''}<span>${day(o.date)}</span></figcaption>`;
    f.prepend(pictures[i]);
    return f;
  }));
  return says;
}

// ---------- the page ----------

let page = null; // what it shows: { key, now, facts }
const small = {}; // the little pictures of the kinds, once they are drawn

// Each visit of the beach also has { notes, photos: [{ url, name, color }] }, or { url, busy } while the AI has no answer yet: what to say meanwhile.
// wire(box): lets photos open. source: who counted. up: begin at the satellite; ahead: with the year ahead. save: keeps a file.
export function showTwin(box, beach, { wire, source, up, ahead, ways, save, hint }) {
  const key = JSON.stringify([beach.name, beach.lat, beach.lon, beach.visits.map(o => [o.date, o.stage, o.litter, o.items, ...SENSED.map(k => o[k])])]);
  let now = page?.now, chosen = page?.chosen; // chosen: the kind that stands out, as long as a visit has it
  const facts = i => {
    const side = box.querySelector('.twin-facts');
    now = page.now = on; // another one, if the graphics card has begun anew
    if (now.up) { side.innerHTML = spaceText(now.photo); return; }
    if (now.plan?.on) { if (!side.querySelector('.twin-plan')) planCard(side, beach, { get chosen() { return now.plan.chosen; }, choose: i => now.plan.choose(i) }, { ways, save }); now.only(null); return; } // the slider stays in the hand
    const o = beach.visits[i], items = Object.entries(o.items ?? {}).filter(([k, n]) => n > 0 && KINDS.includes(k)).sort((a, b) => b[1] - a[1]);
    const here = usualAt(beach.lat, beach.lon, o.date), read = SENSED.filter(k => o[k] != null), missing = items.map(([k]) => k).filter(k => !small[k]);
    if (missing.length) Object.assign(small, now.icons(missing));
    side.innerHTML = `
      ${o.litter ? `<section class="card"><h2>${t('twinFound')}</h2>${items.length ? `<ul class="twin-kinds">${items.map(([k, n]) => `<li><button type="button" data-kind="${k}" aria-pressed="false" style="--v:${(n / items[0][1]).toFixed(3)}">
        ${small[k] ? `<img src="${small[k]}" alt="">` : `<i class="dot" style="--c:${colors(k)[0]}"></i>`}<span>${kindName(k)}</span><b>${show(n)}</b></button></li>`).join('')}</ul>
        <p class="hint twin-press">${t('twinPress')}</p>${ways ? `<button type="button" class="btn twin-ways">${t('twinWays')}${icon('arrow')}</button>` : ''}` : `<p class="hint">${t('twinNoKinds')}</p>`}${now.per > 1 ? `<p class="hint">${t('twinPer', { n: show(now.per) })}</p>` : ''}</section>` : ''}
      ${read.length ? `<section class="card"><h2>${t('twinSea')}</h2><div class="kit-now">${read.map(k => kitTile(k, o[k], { here: k === 'temp' && here && { ...here, says: t('twinHere', { from: show(here.from), to: show(here.to) }) } })).join('')}</div>
        ${here && o.temp != null ? `<p class="hint">${t('twinSpace', { month: inMonth(o.date), years: seaYears() })}</p>` : ''}</section>` : ''}
      ${o.photos.length ? `<section class="card"><h2>${t('twinAi')}</h2><div class="twin-photos" data-photos="${esc(JSON.stringify(o.photos.map(p => p.url)))}" data-cap="${esc(beach.name)}">${o.photos.map((p, n) => `<button type="button" data-i="${n}"
        aria-label="${t('photoOf', { i: n + 1, n: o.photos.length })}${p.name ? `: ${esc(p.name)}` : ''}"><img src="${esc(p.url)}" alt="" loading="lazy">${p.name ? `<span style="--c:${p.color}"><i class="dot"></i>${esc(p.name)}</span>`
        : p.busy ? `<span class="busy">${esc(p.busy)}</span>` : ''}</button>`).join('')}</div></section>` : ''}
      ${o.notes ? `<section class="card"><h2>${t('fNotes')}</h2><p class="notes">${esc(o.notes)}</p></section>` : ''}
      ${[onSand(beach.visits)[i] && t('twinWhere'), source, hint].filter(Boolean).map(s => `<p class="hint">${s}</p>`).join('')}`;
    wire(side);
    side.querySelector('.twin-ways')?.addEventListener('click', ways);
    const kinds = [...side.querySelectorAll('[data-kind]')], choose = kind => {
      page.chosen = chosen = kinds.some(b => b.dataset.kind === kind) ? kind : null;
      kinds.forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === chosen));
      now.only(chosen);
    };
    choose(chosen);
    kinds.forEach(b => { b.onclick = () => {
      choose(b.dataset.kind === chosen ? null : b.dataset.kind);
      box.querySelector('.twin-view').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    }; });
  };
  if (page?.key !== key || on !== now) { // else it is the same beach, only the AI has read on
    if (!ahead) up ??= now?.up; // the next beach is seen from where the last one was
    page = chosen = null;
    box.innerHTML = '<div class="card twin-card"></div><div class="twin-facts"></div>';
    now = twinIn(box.firstElementChild, beach, { up, ahead, then: i => page?.facts(i) });
  } else if (ahead) now.plan?.show();
  page = { key, now, facts, chosen };
  facts(now.at);
}
