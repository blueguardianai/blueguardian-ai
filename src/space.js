// The shore from space: two photos by the Sentinel-2 satellites of Copernicus, one from the summer of 2017 and one from the
// summer of 2026, with a line to drag between them. The Digital Twin goes up to them and comes down again (twin.js), and the
// presentation has them on a slide. scripts/build-space.py makes the photos (src/space/) and the list of where and when each
// was taken (src/preset/space.json).
import { t, lang } from './i18n.js';
import { calm } from './gl.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = d => new Date(d).toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-GB', { dateStyle: 'long' });
const within = v => Math.min(1, Math.max(0, v));

let all = []; // the list, once it is here
export const loadSpace = async () => { if (!all.length) all = await (await fetch('./preset/space.json')).json(); };

// Where a place is on a photo: from the left and from the top, 0 to 1. And the photo that has it furthest from its edges.
export const spot = (p, { lat, lon }) => [(lon - p.west) / (p.east - p.west), (p.north - lat) / (p.north - p.south)];
export function photoAt(place, photos = all) {
  if (place.lat == null || !photos.length) return null;
  const edge = p => Math.min(...spot(p, place).flatMap(v => [v, 1 - v])), best = photos.reduce((a, b) => (edge(b) > edge(a) ? b : a));
  return edge(best) > .03 ? best : null;
}
export const files = p => p.days.map(d => `space/${p.name}-${d.slice(0, 4)}.avif`); // the older one first
export const yearsOf = p => p.days.map(d => d.slice(0, 4));
// The outline of Greece as the same satellites saw it (src/preset/greece.json, made by scripts/build-greece.py): its 'land', or
// the countries 'near' it. Each piece is a ring of [latitude, longitude].
export const rings = (g, kind) => g[kind].split('M').slice(1).map(piece => { // the path of an SVG: from one corner to the next
  const by = piece.match(/-?\d*\.?\d+/g).map(Number);
  let x = 0, y = 0;
  return by.flatMap((v, i) => (i % 2 ? [] : [[g.north - (y += by[i + 1]) / g.k, g.west + (x += v) / g.cos / g.k]]));
});
// Can they be shown? Without internet, and never seen before, they cannot. A slow line gets the benefit of the doubt.
export const shows = p => Promise.race([Promise.all(files(p).map(src => Object.assign(new Image(), { src }).decode())).then(() => true, () => false), new Promise(r => setTimeout(r, 800, true))]);

// The two photos on top of each other, with a mark where the place is, and a line between them that follows the finger, the
// mouse or the arrow keys. It fills the box it is put in; the mark stays as close to the middle as the photo allows.
export function spaceView(photo, place) {
  const [x, y] = spot(photo, place), wide = (photo.east - photo.west) * 111.32 * Math.cos(place.lat * Math.PI / 180), [then, now] = yearsOf(photo);
  const el = Object.assign(document.createElement('div'), { className: 'space' });
  el.style = `--mx:${x.toFixed(4)};--my:${y.toFixed(4)};--km:${wide.toFixed(2)}`;
  el.innerHTML = `${files(photo).map((src, i) => `<figure class="${i ? 'now' : 'then'}"><div class="space-pic"><img src="${src}" alt="${t('spaceAlt', { site: esc(place.name), date: day(photo.days[i]) })}" draggable="false">
      <span class="space-spot" ${i ? '' : 'aria-hidden="true"'}><b>${esc(place.name)}</b></span></div><figcaption>${i ? now : then}</figcaption></figure>`).reverse().join('')}
    <span class="space-line" aria-hidden="true"><svg class="i"><use href="#i-compare"/></svg></span><span class="space-km" aria-hidden="true">1 ${t('km')}</span>
    <input type="range" min="0" max="100" value="62" aria-label="${t('spaceLine', { then, now })}">`;
  const range = el.lastElementChild, to = v => { el.getAnimations().forEach(a => a instanceof CSSTransition || a.cancel()); el.style.setProperty('--split', v); range.value = v * 100; };
  const at = e => { const r = el.getBoundingClientRect(); to(within((e.clientX - r.left) / r.width)); };
  let from = null; // where the finger or the mouse was pressed
  range.oninput = () => to(range.value / 100);
  el.onpointerdown = e => {
    e.stopPropagation(); // a presentation would take it for a swipe
    if (e.button) return;
    el.setPointerCapture(e.pointerId);
    from = e.isPrimary ? e.clientX : null; // a second finger: they enlarge the photos
  };
  el.onpointermove = e => {
    if (from == null || (e.pointerType === 'touch' && Math.abs(e.clientX - from) < 8)) return; // a finger that goes up or down scrolls the page
    from = -Infinity;
    el.classList.add('held');
    at(e);
  };
  el.onpointerup = el.onpointercancel = e => { e.stopPropagation(); from = null; el.classList.remove('held'); };
  el.onclick = e => { e.stopPropagation(); if (e.detail) at(e); }; // a press or a tap calls the line; the finger of somebody who scrolls does not
  return el;
}
// Once by itself, so that everybody sees what it does: all of 2017, then the line goes across, and comes back to its place.
export const sweep = (el, ms = 6000) => (calm.matches ? null : el.animate([{ '--split': 1 }, { '--split': 1, offset: .22, easing: 'ease-in-out' }, { '--split': 0, offset: .64 }, { '--split': 0, offset: .74, easing: 'ease-in-out' }, { '--split': .62 }], ms));

// What to know about them, for next to the picture.
export const spaceText = photo => `
  <section class="card"><h2>${t('spaceTitle')}</h2><p>${t('spaceText', { then: day(photo.days[0]), now: day(photo.days[1]) })}</p>
    ${photo.name === 'alimos' ? `<p>${t('spaceAirport')}</p>` : ''}<p>${t('spaceWhy')}</p></section>
  <p class="hint">${t('spaceSource', { years: yearsOf(photo).join(', ') })} ${t('spaceColours')}</p>`;
