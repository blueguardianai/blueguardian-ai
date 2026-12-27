// "You or the AI?": a visitor and the AI sort the same ten photos. For a stand, for a class, and in front of a jury. The photos
// are 24 of those the AI was measured with (scripts/duel.mjs). What it sees in them lies ready, so nobody waits for its download.
import { t, lang, LOCALE } from './i18n.js';
import { predict } from './ai/predict.js';
import { openWhy } from './why.js';
import { stayAwake } from './live.js';

const $ = s => document.querySelector(s), dlg = $('#duel'), body = $('#duel-body'), ROUND = 10;
const shuffle = xs => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const src = p => `duel/${p.id}.webp`, L = pair => pair[lang === 'el' ? 0 : 1];
let app, photos, round, at, since, speed;
const left = {}; // of each category: the photos nobody has seen yet, so that the next round brings others

// At least two of each category, in any order.
function deal() {
  const kinds = app.CLASSES.map(c => c.id), dealt = [];
  for (const k of [...kinds, ...kinds, ...shuffle(kinds)].slice(0, ROUND)) {
    if (!left[k]?.length) left[k] = shuffle(photos.filter(p => p.is === k && !dealt.includes(p)));
    dealt.push(left[k].pop());
  }
  return shuffle(dealt).map(photo => ({ photo, ai: photo.ai, you: null }));
}
const right = who => round.filter(r => r.you && r[who] === r.photo.is).length;

// a: what app.js hands over (see `ai` there); a.speed(): how many seconds the AI needs for a photo here, if it is here already.
export async function openDuel(a) {
  app = a;
  if (dlg.open) return;
  dlg.showModal();
  stayAwake(true);
  body.innerHTML = `
    <header class="sheet-head"><h2 id="duel-title">${t('duel')}</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${app.icon('x')}</button></header>
    <div class="duel"></div>`;
  body.querySelector('[data-close]').onclick = () => dlg.close();
  try {
    photos ??= (await (await fetch('duel/photos.json')).json()).map(p => {
      const { k, probs } = predict(p.emb, app.TEXT.classes);
      return { ...p, ai: app.CLASSES[k].id, sure: Math.round(probs[k] * 100) };
    });
  } catch { return lost(); }
  if (!dlg.open) return;
  start();
  speed ??= await app.speed().catch(() => null);
}
dlg.onclose = () => { stayAwake(false); setTimeout(() => dlg.open || (body.innerHTML = ''), 300); }; // it fades out first
document.addEventListener('keydown', e => { // 1 to 4: the answers
  if (dlg.open && !$('#why').open && !e.ctrlKey && !e.metaKey && !e.altKey) body.querySelectorAll('.quiz-opt')[e.key - 1]?.click();
});

const box = () => body.querySelector('.duel');
const look = how => { body.className = how; box().className = `duel ${how}`; }; // told: both have answered. over: the result
const lost = () => { if (box()) { look('over'); box().innerHTML = `<p>${t('duelOffline')}</p>`; } };
const start = () => { round = deal(); show(0); };
// Like a penalty shoot-out: a full dot for a right answer, a ring for a wrong one.
const score = () => `<div class="duel-score">${[['you', t('duelYou')], ['ai', 'AI']].map(([who, name]) => `<p class="${who}"><b>${name}</b>
  <span aria-hidden="true">${round.map(r => `<i class="${!r.you ? '' : r[who] === r.photo.is ? 'on' : 'no'}"></i>`).join('')}</span><em>${right(who)}</em></p>`).join('')}</div>`;

function show(i) {
  const { photo, you } = round[at = i], next = t(you ? 'duelBack' : i === ROUND - 1 ? 'duelEnd' : 'next');
  look('');
  box().innerHTML = `${score()}
    <figure class="duel-photo"><img src="${src(photo)}" width="880" height="660" alt="${t('duelPhoto', { i: i + 1, n: ROUND })}">
      <button type="button" class="why-btn" hidden>${app.icon('eye')}${t('seeTitle')}</button></figure>
    <div class="duel-ask"><h3 tabindex="-1">${t('duelAsk')}</h3>
      <div class="duel-opts">${app.CLASSES.map((c, k) => `<button type="button" class="quiz-opt" data-k="${c.id}" aria-keyshortcuts="${k + 1}">
        <b><i class="dot" style="--c:${c.color}"></i>${app.cname(c)}</b> <small>${t('dh_' + c.id)}</small></button>`).join('')}</div>
      <p class="duel-says" role="status"></p>
      <button type="button" class="btn primary" data-next aria-label="${next}">${you ? app.icon('back') : ''}<span>${next}</span>${you ? '' : app.icon('arrow')}</button></div>`;
  box().querySelectorAll('.quiz-opt').forEach(b => { b.onclick = () => answer(b.dataset.k); });
  // The AI as it was measured, without what the class has taught it here.
  box().querySelector('.why-btn').onclick = () => openWhy({ src: src(photo), emb: photo.emb }, { ...app, isOther: () => false,
    classify: () => ({ ai: photo.ai, final: photo.ai, probs: predict(photo.emb, app.TEXT.classes).probs }) });
  box().querySelector('[data-next]').onclick = () => (you || i === ROUND - 1 ? end() : show(i + 1));
  if (you) return reveal();
  box().querySelector('h3').focus({ preventScroll: true });
  since = performance.now();
  const img = box().querySelector('img');
  img.onload = () => { since = performance.now(); };
  img.onerror = lost;
  if (round[i + 1]) new Image().src = src(round[i + 1].photo); // the next one is there at once
}
function answer(k) {
  const r = round[at];
  if (r.you) return;
  Object.assign(r, { you: k, ms: performance.now() - since });
  navigator.vibrate?.(12);
  reveal();
}
// Both answers, on the buttons themselves.
function reveal() {
  const { photo, you, ai } = round[at], { is } = photo;
  look('told');
  for (const b of box().querySelectorAll('.quiz-opt')) {
    const k = b.dataset.k, said = [you, ai].includes(k);
    b.disabled = true;
    b.classList.toggle('said', said);
    b.classList.toggle('right', k === is);
    b.classList.toggle('wrong', said && k !== is);
    if (k === is || said) b.querySelector('.dot').outerHTML = app.icon(k === is ? 'check' : 'x');
    if (said) b.insertAdjacentHTML('beforeend', `<em>${k === you ? `<i class="you">${t('duelYou')}</i>` : ''}${k === ai ? `<i class="ai">AI ${photo.sure}%</i>` : ''}</em>`);
  }
  box().querySelector('.duel-score').outerHTML = score();
  box().querySelector('.duel-says').innerHTML = `<b>${t(you === is ? (ai === is ? 'duelBoth' : 'duelOnlyYou') : ai === is ? 'duelOnlyAi' : 'duelNone')}</b> ${L(photo.what)}.`;
  box().querySelector('.why-btn').hidden = false;
  box().querySelector('[data-next]').focus({ preventScroll: true });
}

function end() {
  const [you, ai] = [right('you'), right('ai')], same = round.filter(r => r.you === r.ai), n = same.length, ok = same.filter(r => r.ai === r.photo.is).length;
  const secs = x => x.toLocaleString(LOCALE, { maximumFractionDigits: x < 10 ? 1 : 0 }), took = round.reduce((s, r) => s + r.ms, 0) / 1000, all = app.MEASURED.all;
  const mark = (r, who, name) => { const yes = r[who] === r.photo.is; return `<em class="${yes ? 'on' : 'no'}">${app.icon(yes ? 'check' : 'x')}${name}<span class="vh">: ${t(yes ? 'duelRight' : 'duelWrong')}</span></em>`; };
  look('over');
  box().innerHTML = `
    <div class="duel-end"><h3 tabindex="-1">${t(you > ai ? 'duelWon' : you < ai ? 'duelLost' : 'duelDraw')}</h3>${score()}
      ${n ? `<p>${t(n === ok ? 'duelSameAll' : 'duelSame', { n, ok })}</p>` : ''}<p>${t('duelWhy')}</p>
      <p>${speed ? t('duelTime', { you: secs(took), ai: secs(speed * ROUND) }) : t('duelTimeYou', { you: secs(took) })}</p>
      <button type="button" class="btn primary" data-again>${app.icon('refresh')}${t('duelAgain')}</button></div>
    <ol class="duel-all">${round.map((r, i) => `<li><button type="button" data-i="${i}"><img src="${src(r.photo)}" alt=""><b>${L(r.photo.what)}</b>
      <span>${mark(r, 'you', t('duelYou'))}${mark(r, 'ai', 'AI')}</span></button></li>`).join('')}</ol>
    <div class="duel-from"><p class="hint">${t('duelFrom', { n: photos.length, all: all.photos, ok: photos.filter(p => p.ai === p.is).length, share: Math.round(all.right / all.photos * 100) })}</p>
      <details><summary>${t('duelBy')}</summary><p class="hint">${round.map(({ photo: p }) => `<a href="${p.from}" target="_blank" rel="noopener">${app.esc(p.title)}</a> (${app.esc(p.by)})`).join(', ')}. <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>, ${t('duelBy2')}</p></details></div>`;
  box().querySelectorAll('[data-i]').forEach(b => { b.onclick = () => show(+b.dataset.i); });
  box().querySelector('[data-again]').onclick = start;
  box().querySelector('h3').focus({ preventScroll: true });
  body.scrollTop = 0;
}
