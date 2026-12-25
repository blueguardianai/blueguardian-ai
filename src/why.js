// "What the AI sees": one photo, big, with what the AI sees at every spot of it, its reasons in words,
// and what it learned from the photos the students checked.
import { t, lang } from './i18n.js';
import { predict, reasons } from './ai/predict.js';
import { pieces, spots } from './ai/scan.js';

const $ = s => document.querySelector(s);
const dlg = $('#why'), body = $('#why-body');
dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; // backdrop
const isLitter = c => c?.id === 'plastic' || c?.id === 'other';
const quote = s => (lang === 'el' ? `«${s}»` : `“${s}”`);
const top = xs => xs.indexOf(Math.max(...xs));

// The words of description i of category k; after the four categories comes "something else".
export const words = ({ CLASSES, NOTHING }, { k, i }) => quote((CLASSES[k]?.prompts ?? NOTHING)[i][lang === 'el' ? 1 : 0]);

const read = new WeakMap(); // photo.emb -> the answers of its pieces: opening a photo again needs no second reading
let turn = 0; // a reading that finds another number here stops: the dialog closed or shows another photo

// app: what app.js hands over (see `ai` there). onChange: called after a correction; without it the photo is read-only.
export async function openWhy(photo, app, { onChange, onClose } = {}) {
  const mine = ++turn;
  body.innerHTML = `
    <header class="sheet-head"><h2 id="why-title">${t('seeTitle')}</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${app.icon('x')}</button></header>
    <div class="why">
      <div class="why-photo">${seeHtml(photo, app)}<div class="see-sum" role="status"></div></div>
      <div class="why-text"><p class="busy">${app.busyText()}</p></div>
    </div>`;
  body.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.onclose = () => { turn++; setTimeout(() => dlg.open || (body.innerHTML = ''), 300); onClose?.(); }; // it fades out first
  if (!dlg.open) dlg.showModal();
  try {
    if (!photo.emb) await app.analyze(photo);
    if (mine !== turn) return;
    tell(photo, app, onChange);
    const sum = body.querySelector('.see-sum');
    sum.innerHTML = `<p class="hint busy" data-then="${t('seeScanning')}">${app.busyText(t('seeScanning'))}</p>`; // the example's photos have an answer before the AI is here
    const count = await scan(body.querySelector('.see'), photo, app, () => mine === turn);
    if (count) sum.innerHTML = `<p><b>${saysHtml(count, app)}</b></p>${sharesHtml(count, app)}<p class="hint">${t('seeHow')}</p>`;
  } catch (e) {
    if (mine === turn) body.querySelector('.busy, .see-sum').textContent = app.aiProblem(e);
  }
}

// The answer, its reasons, and what the students' checks changed.
function tell(photo, app, onChange) {
  const { CLASSES, TEXT, cname, percents } = app, box = body.querySelector('.why-text');
  const r = app.classify(photo), none = photo.src && app.isOther(photo.emb), k = CLASSES.findIndex(c => c.id === r.ai);
  const sure = p => Math.round(p * 100), final = CLASSES.find(c => c.id === r.final);
  const why = reasons(photo.emb, none ? [...TEXT.classes, TEXT.nothing] : TEXT.classes);
  const alone = predict(photo.emb, TEXT.classes), near = r.near?.like > .8 && r.near.key !== undefined ? app.checkedPhoto(r.near.key) : null;
  const learned = none ? '' : photo.label && r.ai !== photo.label ? t('seeTaught', { cls: cname(CLASSES[k]) })
    : alone.k !== k ? t('seeBefore', { cls: cname(CLASSES[alone.k]), pct: sure(alone.probs[alone.k]) })
    : r.probs[k] - alone.probs[k] >= .05 ? t('seeSurer', { a: sure(alone.probs[k]), b: sure(r.probs[k]) }) : '';
  box.innerHTML = `
    <div class="verdict big" style="--c:${none ? 'var(--else)' : final.color}"><i class="dot"></i><b>${none ? t('somethingElse') : cname(final)}</b>
      <small>${t(photo.label ? 'isChecked' : 'isGuess')}</small></div>
    ${none ? '' : `<div class="bars"${onChange ? '' : ' inert'}>${app.barsHtml(photo, r.probs)}</div>`}
    <h3>${t('seeWhy')}</h3>
    <p class="hint">${t('seeFits', { n: (none ? [...CLASSES, { prompts: app.NOTHING }] : CLASSES).reduce((n, c) => n + c.prompts.length, 0) })}</p>
    <ul class="why-list">${why.map(w => `
      <li style="--c:${CLASSES[w.k]?.color ?? 'var(--else)'};--w:${sure(w.share)}%"><span>${words(app, w)}</span><b>${sure(w.share)}%</b><i></i></li>`).join('')}</ul>
    ${near ? `<div class="why-near"><img src="${app.url(near)}" alt=""><p>${t('seeNear', { cls: cname(CLASSES[k]) })}</p></div>` : ''}
    ${learned ? `<p class="callout small" style="--c:var(--c-green)"><span class="badge">${app.icon('bulb')}</span><span>${learned}</span></p>` : ''}`;
  if (onChange) app.wireBars(box, photo, () => { onChange(); tell(photo, app, onChange); });
}

export const seeHtml = (photo, app) => `<figure class="see"><img src="${app.url(photo)}" alt=""><div class="see-dots" aria-hidden="true"></div><i class="see-frame" hidden></i></figure>`;
const total = count => count.reduce((a, b) => a + b);
// "Litter at 12 of the 35 spots", and the share of everything the AI saw: a bar with its legend.
export function saysHtml(count, { CLASSES }) {
  const litter = CLASSES.reduce((n, c, k) => n + isLitter(c) * count[k], 0);
  return litter ? t('seeLitter', { n: litter, of: total(count) }) : t('seeNoLitter');
}
export function sharesHtml(count, { CLASSES, cname, percents }) {
  const pct = percents(count.map(n => n / total(count))), seen = [...count.keys()].filter(k => count[k]);
  const color = k => CLASSES[k]?.color ?? 'var(--else)';
  return `<div class="see-bar">${seen.map(k => `<i style="--c:${color(k)};flex:${count[k]}"></i>`).join('')}</div>
    <ul class="legend">${seen.map(k => `<li style="--c:${color(k)}"><i class="dot"></i>${CLASSES[k] ? cname(CLASSES[k]) : t('somethingElse')} <b>${pct[k]}%</b></li>`).join('')}</ul>`;
}

// Reads the photo in a seeHtml() figure piece by piece; a dot per spot shows the answer there. A press on the photo hides
// the dots. go() turns false once nobody looks at it any more. Returns how many spots each category got.
export async function scan(figure, photo, app, go) {
  const { CLASSES, TEXT } = app, five = [...TEXT.classes, TEXT.nothing];
  const bmp = await createImageBitmap(await (await fetch(app.url(photo))).blob()), grid = pieces(bmp.width, bmp.height);
  if (!go()) return bmp.close();
  if (!read.has(photo.emb)) read.set(photo.emb, []);
  const answers = read.get(photo.emb), dots = figure.querySelector('.see-dots'), frame = figure.querySelector('.see-frame');
  figure.style.setProperty('--ratio', bmp.width / bmp.height);
  dots.style.cssText = `--cols:${grid.cols};--rows:${grid.rows}`;
  dots.innerHTML = '<i></i>'.repeat(grid.cols * grid.rows);
  figure.onclick = () => { figure.classList.toggle('bare'); };
  let best;
  const draw = () => {
    best = spots(grid, answers).map(p => p && { k: top(p), p: Math.max(...p) });
    best.forEach((s, at) => {
      if (!s) return;
      dots.children[at].className = isLitter(CLASSES[s.k]) ? 'on' : 'on ring';
      dots.children[at].style.cssText = `--c:${CLASSES[s.k]?.color ?? 'var(--else)'};--s:${(.35 + .65 * s.p).toFixed(2)}`;
    });
  };
  draw();
  for (let i = answers.length; i < grid.list.length; i++) {
    const p = grid.list[i], pct = (x, of) => `${(x / of * 100).toFixed(2)}%`;
    frame.hidden = false;
    frame.style.cssText = `left:${pct(p.x, bmp.width)};top:${pct(p.y, bmp.height)};width:${pct(p.w, bmp.width)};height:${pct(p.h, bmp.height)}`;
    const emb = await api.embed(await createImageBitmap(bmp, ...[p.x, p.y, p.w, p.h].map(Math.round)));
    if (!go()) return bmp.close();
    answers.push(predict(emb, five).probs);
    draw();
  }
  bmp.close();
  frame.hidden = true;
  return five.map((_, k) => best.filter(s => s.k === k).length);
}
