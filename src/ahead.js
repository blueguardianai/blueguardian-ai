// The year ahead of a beach, for its page with the Digital Twin and for its slide: how often it is cleaned is up to whoever
// moves the slider, and the words, the chart and (twin.js) the beach itself follow. The maths is in plan.js.
import { t, lang } from './i18n.js';
import { ahead, plot } from './charts.js';
import { calm } from './gl.js';
import { WEEKS, NEVER, year, enough, begins, target, passes, later, calendar } from './plan.js';

const LOCALE = lang === 'el' ? 'el-GR' : 'en-GB', DAY = 864e5;
const show = (v, how = { maximumFractionDigits: 0 }) => v.toLocaleString(LOCALE, how), slope = v => show(v, { maximumSignificantDigits: 3 });
const first = s => s[0].toLocaleUpperCase(LOCALE) + s.slice(1);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const onDay = (d, how = { day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString(LOCALE, how);

export const PLANS = [...WEEKS, NEVER]; // as the slider has them: the further right, the fewer clean-ups
export const planName = weeks => (weeks ? t('every', { n: weeks }) : t('planNone'));
export const paceSays = ({ perDay }) => { const n = Math.round(perDay * 30); return t(n ? 'planPace' : 'planPace0', { n }); };
export const bestPlan = ({ plan, limit }) => PLANS.indexOf(enough(plan, limit) ?? 1);

// The chart of a plan, as plot() takes it: { points, draw(width, height) }. beach: { visits, limit, plan }, the oldest visit first.
export function planChart({ visits, limit, plan }, weeks) {
  const start = +new Date(plan.date), corners = ({ line }) => line.map(([d, n]) => [start + d * DAY, n]), line = corners(year(plan, weeks, limit)), most = line.at(-1)[1];
  const points = visits.filter(o => o.litter != null && o.stage !== 'action' && start - new Date(o.date) < 365 * DAY).slice(-8)
    .map(o => ({ at: +new Date(o.date), value: o.litter, say: `${onDay(o.date, { dateStyle: 'medium' })} · ${show(o.litter)} ${t(o.litter === 1 ? 'item' : 'items')}` }));
  const soon = line.flatMap(([at, n], i) => { // the days of the clean-ups, and the last one
    const after = line[i + 1];
    if (!i || line[i - 1][0] === at || (after && after[0] !== at)) return [];
    return [{ at, value: n, say: after ? t('planDrop', { day: onDay(at, { day: 'numeric', month: 'short' }), a: show(Math.ceil(n)), b: show(after[1]) }) : `${onDay(at, { dateStyle: 'medium' })} · ${show(Math.ceil(n))} ${t('items')}` }];
  });
  const month = ms => { const d = new Date(ms); return d.getMonth() ? d.toLocaleDateString(LOCALE, { month: 'short' }) : `${d.getFullYear()}`; };
  const words = { guess: t('planGuess').toLocaleLowerCase(LOCALE), none: t('planNone'), plan: weeks ? planName(weeks) : `${t('planNone')}: ${show(Math.ceil(most))}` };
  return { points: [...points, ...soon], draw: (width, height) => ahead(points, { soon, plan: line, none: weeks ? corners(year(plan, NEVER, limit)) : null, limit: { value: limit, labels: t('euLimit', { limit }).split(': ') }, words, month, width, height, format: show, name: t('planTitle') }) };
}
// What a plan does to the beach, in words: { good, title, text }. short: for the slide, which has just said on which day the beach
// is over the limit.
export function planSays({ limit, plan }, weeks, short) {
  const { over } = year(plan, weeks, limit), day = onDay(later(plan.date, begins(plan, weeks, limit))), may = target(plan, weeks, limit), most = may && Math.max(1, Math.floor(may)), start = may ? 'Clean' : day === onDay(Date.now()) ? 'Today' : 'First';
  return { good: !over, title: first(planName(weeks)), text: over ? t('planOver', { n: over }) : !weeks ? t('planUnder') : t((short ? 'prPlan' : 'plan') + start, { day, most: most && `${show(most)}\u00a0${t(most === 1 ? 'item' : 'items')}` }) };
}
// The straight line behind it, as in a maths lesson; and when it reaches the limit.
export function planLine({ limit, plan }) {
  const on = passes(plan, limit), days = Math.round((on - new Date(plan.date)) / DAY), a = slope(plan.perDay), b = show(plan.count), rule = `y = ${a}·x + ${b}`.replaceAll(' ', '\u00a0');
  return { rule, on, says: `${t('planLine', { rule, a, b, day: onDay(plan.date) })}${on ? ` ${t('planSolve', { a, b, limit, n: days === 1 ? 1 : show(days), day: onDay(on, { dateStyle: 'long' }) })}` : ''}` };
}

// The card next to the beach. twin: { chosen, choose(i) } from twin.js, i as in PLANS. ways(): to where the litter comes from.
// save(name, text, type): keeps a file.
export function planCard(side, beach, twin, { ways, save }) {
  const { name, limit, plan } = beach, enoughAt = enough(plan, limit);
  side.innerHTML = `<section class="card twin-plan"><h2>${t('planTitle')}</h2>
    <input type="range" min="0" max="${PLANS.length - 1}" aria-label="${t('planSlider')}"><p class="plan-ends" aria-hidden="true"><span>${planName(1)}</span><span>${t('planNever')}</span></p>
    <p class="plan-says"></p><div class="plan-chart"></div><div class="plan-paper"></div>
    <div class="row"><button type="button" class="btn" data-enough>${icon('check')}${enoughAt ? t('planEnough', { every: planName(enoughAt) }) : ''}</button><button type="button" class="btn" data-calendar>${icon('calendar')}${t('planCalendar')}</button></div>
    ${enoughAt === null ? `<p class="callout" style="--c:var(--warm)"><span class="badge">!</span><span>${t('planTooMuch')}</span></p>${ways ? `<button type="button" class="btn" data-ways>${t('twinWays')}${icon('arrow')}</button>` : ''}` : ''}
    <p class="hint">${t(plan.left == null ? 'planHowAll' : 'planHow', { pace: paceSays(plan), pct: show(plan.left * 100) })}</p>
    <details><summary>${t('planMaths')}</summary><p class="hint">${planLine(beach).says}</p></details></section>`;
  const $ = s => side.querySelector(s), range = $('input'), says = $('.plan-says');
  const draw = () => {
    const weeks = PLANS[twin.chosen], { good, title, text } = planSays(beach, weeks), chart = planChart(beach, weeks);
    range.value = twin.chosen;
    range.setAttribute('aria-valuetext', `${title}. ${text}`);
    says.className = `plan-says ${good ? 'good' : 'bad'}`;
    says.innerHTML = `<b>${title}</b><span>${text}</span>`;
    $('[data-enough]').hidden = !enoughAt || weeks === enoughAt;
    $('[data-calendar]').hidden = !weeks;
    plot($('.plan-chart'), chart.draw, chart.points);
    $('.plan-paper').innerHTML = chart.draw(310, 210); // next to the words, on a sheet of paper
  };
  const choose = i => { twin.choose(i); draw(); };
  range.oninput = () => choose(+range.value);
  $('[data-enough]').onclick = () => { choose(PLANS.indexOf(enoughAt)); range.focus(); }; // this button goes away
  $('[data-calendar]').onclick = () => {
    const weeks = PLANS[twin.chosen];
    save(`blueguardian-${weeks}.ics`, calendar({ title: t('planEvent', { site: name }), text: t('planEventText'), weeks, first: later(plan.date, begins(plan, weeks, limit)) }), 'text/calendar');
  };
  $('[data-ways]')?.addEventListener('click', ways);
  draw();
}

// The slide: at first nobody cleans; then the slider goes by itself to the plan that is enough, unless a hand is faster.
export const planSlide = (beach, head) => {
  const { rule, on } = planLine(beach), at = bestPlan(beach);
  return `<section class="ps ps-plan"><div>${head}<p>${t(on > Date.now() ? 'prPlan' : on ? 'prPlanPast' : 'prPlanOver', { pace: paceSays(beach.plan), day: on && onDay(on) })}</p><p class="plan-says"></p></div>
    <div><div class="plan-chart"></div><input type="range" min="0" max="${PLANS.length - 1}" value="${at}" aria-label="${t('planSlider')}"><p class="plan-ends" aria-hidden="true"><span>${planName(1)}</span><span>${t('planNever')}</span></p><p class="ps-source">${t('prPlanNote', { rule })}</p></div></section>`;
};
export function movePlan(el, beach, still = calm.matches) {
  const range = el.querySelector('input'), at = bestPlan(beach), upright = innerHeight > innerWidth && !el.closest('#slides'); // a phone in the hand, not paper
  const draw = i => {
    const { good, title, text } = planSays(beach, PLANS[i], true), says = el.querySelector('.plan-says');
    range.value = i;
    range.style.setProperty('--v', i / (PLANS.length - 1));
    range.setAttribute('aria-valuetext', `${title}. ${text}`);
    says.className = `plan-says ${good ? 'good' : 'bad'}`;
    says.innerHTML = `<b>${title}</b><span>${text}</span>`;
    el.querySelector('.plan-chart').innerHTML = planChart(beach, PLANS[i]).draw(...(upright ? [400, 220] : [500, 310]));
  };
  let i = still ? at : PLANS.length - 1, timer;
  const step = () => { draw(--i); if (i > at) timer = setTimeout(step, 40 + 500 / (i - at + 1)); }; // slower and slower
  draw(i);
  if (i > at) timer = setTimeout(step, 3500);
  range.oninput = () => { clearTimeout(timer); draw(+range.value); };
  for (const kind of ['pointerdown', 'pointerup', 'click']) range.addEventListener(kind, e => e.stopPropagation()); // else the slides would move on
  return () => clearTimeout(timer);
}
