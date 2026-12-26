// The poster for a stand: the school's result, large, and around it the problem, the AI, the plan and where a solution starts.
// One upright sheet from the slides' data (slideData() in app.js) and their parts (present.js). The browser makes an A3 of it;
// as nearly all of it is drawn, a copy shop can print it as large as A0.
import { t, lang } from './i18n.js';
import { STEPS, beachMap, tested, waves, litter } from './present.js';
import { PLANS, planChart, planSays, bestPlan, paceSays } from './ahead.js';
import { waysHtml } from './ideas.js';
import { kitTile, SENSED } from './kit.js';

const LOCALE = lang === 'el' ? 'el-GR' : 'en-GB', SHARP = [1800, 1160]; // of a beach's picture, in points
const day = d => new Date(d).toLocaleDateString(LOCALE, { dateStyle: 'medium' }), num = v => v.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const short = s => (s.length > 24 ? `${s.slice(0, 23).trimEnd()}…` : s);
const sea = ({ temp, ph }) => [temp != null && `${num(temp)}\u00a0°C`, ph != null && `pH\u00a0${num(ph)}`].filter(Boolean).join('<br>'); // what was measured in the water on that day
const part = (name, kicker, title, body) => `<section class="po-${name}"><p class="po-kicker">${kicker}</p><h3>${title}</h3>${body}</section>`;

function sheet({ greece, refs, own, limit, result, measured, plan: next, kit, ways, sums, school, link, qr }, app) {
  const plan = next?.demo && !result.demo ? null : next; // the example's year has no place next to the school's own result
  const { esc, icon, url } = app, { all } = measured, share = n => Math.round(n / all.photos * 100), weeks = plan && PLANS[bestPlan(plan)], says = plan && planSays(plan, weeks);
  const over = refs.filter(b => b.litter > limit).length, median = refs.map(b => b.litter).sort((a, b) => a - b)[refs.length >> 1];
  return `<article class="poster">
    <header>${waves}<div><p class="po-kicker">${esc(school)}</p><h1>BlueGuardian AI</h1><p>${t('tagline')}</p></div>
      <figure>${qr}<figcaption><b>${t('prNow')}</b>${link}</figcaption></figure></header>
    <section class="po-result ${result.pct < 0 ? 'good' : 'bad'}">
      <h2><b>${result.pct < 0 ? '−' : '+'}${Math.abs(result.pct)}%</b><span>${t('prLess')}<small>${esc(result.site)}${result.demo ? ` · ${t('example')}` : `</small><small class="po-sums">${t('prSoFar')}: ${sums.map(({ n, says }) => `${n}\u00a0${says}`).join(', ')}`}</small></span></h2>
      <div style="--digits:${`${result.top}`.length}">${result.sides.map(s => `<figure class="${s.stage}">${s.photo ? `<img src="${url(s.photo)}" alt="">` : ''}
        <figcaption><b>${s.says}</b><span>${s.name}<small>${day(s.visit.date)}</small></span></figcaption></figure>`).join('')}</div>
      <p class="po-note">${t('prPer100', { limit })} <span></span></p></section>
    <ol>${STEPS.map(([ic, c, key]) => `<li style="--c:var(--c-${c})"><span>${icon(ic)}</span><div><b>${t(key)}</b><p>${t(key + 'Text')}</p></div></li>`).join('')}</ol>
    <div class="po-parts">
      ${part('problem', t('prProblem'), `<b>${over}</b> ${t('prOf', { of: refs.length })}`, `<p>${t('prOver')} ${t('prLimit', { limit, median: `<b>${median}</b>`, times: Math.round(median / limit) })}</p>${greece ? beachMap(greece, refs, own.map(b => ({ ...b, name: short(b.name) })), limit, app, 38) : ''}`)}
      ${part('good', 'BlueVision AI', t('prGood'), `<div class="po-nums"><p><b>${share(all.right)}%</b>${t('prRight')}</p><p><b>${share(all.litter)}%</b>${t('prLitter')}</p></div>${tested(measured, app)}`)}
      ${plan ? part('plan', `${t('planGuess')} · ${esc(plan.name)}`, t('planTitle'), `<p><b>${says.title}.</b> ${says.good ? t('planUnder') : says.text} ${t('poPace', { pace: paceSays(plan.plan) })}</p>${planChart(plan, weeks).draw(440, 180)}`)
        : part('kit', 'Smart Monitoring Kit', t('prKitTitle'), `<p>${t('prKitWhy')}</p><div class="kit-now">${SENSED.filter(k => kit.read[k] != null).slice(0, 2).map(k => kitTile(k, kit.read[k])).join('')}</div><p class="po-note">${esc(kit.from)}</p>`)}
      ${ways ? part('ways', esc(ways.name), t('prWays'), waysHtml({ ...ways.from, ways: ways.from.ways.filter(w => w.models.length).slice(0, 3) })) : ''}
    </div>
    <footer><p>${t('cardSource')}</p><p>${t('prFree')}</p></footer></article>`;
}

// Puts it into this box, ready for the printer.
export async function poster(box, data, app) {
  box.innerHTML = `<style>@page { size: A3; margin: 0; }</style>${sheet(data, app)}`;
  const { beachPictures } = await import('./twin.js'), visits = data.result.sides.map(s => s.visit), places = box.querySelectorAll('.po-result figure');
  const beach = beachPictures(data.twin, visits, ...SHARP);
  box.querySelector('.po-result .po-note span').textContent = beach.says;
  beach.pictures.forEach((picture, i) => {
    const [x, y] = picture.at.buoy, says = sea(visits[i]), from = n => `${((1 - n) * 100).toFixed(1)}%`;
    places[i].insertAdjacentHTML('afterbegin', `<div class="po-beach${picture.matches('canvas') ? '' : ' flat'}">${says ? `<p style="right:${from(x)};bottom:${from(y)}">${says}</p>` : ''}</div>`);
    places[i].firstElementChild.prepend(picture);
  });
  await Promise.all([litter(), ...[...box.querySelectorAll('img')].map(i => i.decode().catch(() => {}))]);
}
