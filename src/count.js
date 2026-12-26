// Counting on the beach, from the visit's form: a picture for every kind of litter, and each press is one more piece.
// The numbers stand in the form's own fields, so everything that keeps a form keeps them too.
import { t } from './i18n.js';
import { SOURCES } from './ideas-data.js';
import { calm } from './gl.js';
import { stayAwake } from './live.js';

const $ = s => document.querySelector(s), dlg = $('#count'), body = $('#count-body');
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const ROWS = SOURCES.flatMap(s => s.kinds); // of img/litter.webp (scripts/litter.mjs): five looks of each kind
let then;

// fields: the field of every kind, { butts: <input>, … }; limit: the EU's, where it says something; changed(): after every
// piece; done(): the window is closed.
export function openCount({ fields, limit, changed, done }) {
  const kinds = Object.keys(fields), n = k => Number(fields[k].value) || 0, pressed = [];
  then = done;
  body.innerHTML = `
    <header><div><h2 id="count-title">${t('countTitle')}</h2><p class="count-sum"><b></b> <span></span> <small></small></p></div>
      <button type="button" class="btn primary" data-close>${icon('check')}${t('countDone')}</button></header>
    <div class="count-grid" tabindex="-1" autofocus>${kinds.map(k => `
      <button type="button" class="count-one" data-k="${k}" title="${t('it_' + k)}">${ROWS.includes(k) ? `<i style="--row:${ROWS.indexOf(k)}"></i>` : icon('more')}<span>${t('ct_' + k)}</span><b></b></button>`).join('')}
      <button type="button" class="count-undo">${icon('back')}<span>${t('undo')}</span></button></div>
    <p class="vh" role="status"></p>`;
  const undo = body.querySelector('.count-undo'), one = k => body.querySelector(`[data-k="${k}"]`);
  const show = k => { // the number of a kind, and the sum
    const b = one(k);
    b.lastElementChild.textContent = n(k) || '';
    b.style.setProperty('--look', n(k) % 5); // the next piece looks different
    const all = kinds.reduce((s, k) => s + n(k), 0), sum = body.querySelector('.count-sum');
    sum.className = `count-sum ${limit && all ? (all > limit ? 'warm' : 'good') : ''}`;
    sum.children[0].textContent = all;
    sum.children[1].textContent = t(all === 1 ? 'item' : 'items');
    sum.children[2].textContent = !limit ? '' : all > limit ? t('countOver', { limit }) : t('euLimit', { limit });
    undo.disabled = !pressed.length;
  };
  const add = (k, by) => {
    fields[k].value = Math.max(0, n(k) + by) || '';
    changed();
    show(k);
    navigator.vibrate?.(12);
    if (!calm.matches) one(k).lastElementChild.animate([{ scale: 1.4 }, { scale: 1 }], { duration: 200, easing: 'ease-out' });
    body.querySelector('[role=status]').textContent = `${t('it_' + k)}: ${n(k)}. ${body.querySelector('.count-sum').textContent}`;
  };
  kinds.forEach(k => { show(k); one(k).onclick = () => { pressed.push(k); add(k, 1); }; });
  undo.onclick = () => add(pressed.pop(), -1);
  body.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.showModal();
  stayAwake(true);
}
dlg.onclose = () => { stayAwake(false); then(); }; // a press beside the window does not close it: that happens while counting
