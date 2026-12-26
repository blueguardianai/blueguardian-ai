// Takes the README's pictures again, from today's app, in both languages: .github/assets/. For TILES see chrome.mjs.
//   npm run build:web && npm run pictures           (all of them; or name some: npm run pictures -- banner compare)
// The banner, and the picture GitHub shows when somebody shares a link to the project (social-preview.png: upload it by
// hand after a change, Settings, General, Social preview), are put together from the Digital Twin's beach and a phone.
import fs from 'node:fs';
import { inApp, sleep, start } from './chrome.mjs';

const OUT = '.github/assets/', only = process.argv.slice(2), wanted = name => !only.length || only.some(o => name.startsWith(o));
const SCREENS = { '': { width: 1280, height: 800, scale: 1.5 }, 'm-': { width: 390, height: 844, scale: 2, mobile: true } };

// What to press before each picture. to(): scrolls something to the top of the page.
const to = (s, gap) => `(() => { const m = $('main'); m.scrollTop += $('${s}').getBoundingClientRect().top - m.getBoundingClientRect().top - ${gap}; })()`;
const tab = name => `$('.tab[data-tab=${name}]').click()`;
const why = [tab('ai'), `$('#ai-grid .why-btn').click()`, { until: `$('#why .see-bar')` }];
const paper = { width: 794, height: 496, scale: 2.4 }, large = { width: 1200, height: 750, scale: 1.6 }; // the upper half of a printed A4 page, and of the poster
const PICTURES = {
  '': {
    dash: [tab('dashboard'), to('#dashboard .grid2', 24), 2500],
    ai: [tab('ai'), to('#ai-grid', 76)],
    why,
    compare: [`$('#why').close()`, tab('compare')],
    twin: [{ calm: true }, tab('twin'), { until: `$('.twin-facts .card')` }, `$('[data-visit="2"]').click()`, 1500], // a sea that moves is drawn coarser on a computer without a graphics card
    plan: [`$('.twin-days .soon').click()`, { until: `$('.twin-plan .plan-chart svg')` }, 2500],
    space: [`$('.twin-up').click()`, { until: `$('.twin-view.up') && !$('.twin-view.flying')` }, 500],
    community: [{ calm: false }, tab('community'), { until: `$$('#com-map path.pin').length > 60` }, 3500],
    game: [`app.Math.random = () => .3`, tab('ideas'), `$('[data-sub=game]').click()`, 900, `$('.game-start').click()`, 1500],
    lab: [tab('ideas'), `$('[data-sub=lab]').click()`, `$('#lab-view [data-model=river-gate]').click()`, { until: `$('#model .turn.ready') && +$('#model input').value > $('#model input').max * .34` }],
    present: [`$('#model').close()`, `$('#present-open').click()`, { until: `$('#present').open` }, 500, `$('#present').dispatchEvent(new app.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`, 3500],
    report: [`$('#present').close()`, tab('compare'), `app.print = () => { app.document.body.style.padding = '26px 38px'; }`, `$('#cmp-report').click()`, { until: `app.document.body.style.padding` }, { paper }],
    poster: [`['afterprint', 'keydown'].forEach(what => app.dispatchEvent(new app.Event(what)))`, `app.print = () => { app.document.body.style.padding = 0; }`, `$('#poster-go').click()`, { until: `app.document.body.style.padding === '0px'` }, { paper: large }],
  },
  'm-': {
    dash: [tab('dashboard'), 2500],
    observations: [tab('observations'), `$('#new-obs').click()`, 700, `$('#obs-count').click()`, 500, // counting on the beach, with pictures
      `Object.entries({ butts: 9, pieces: 3, foam: 1, caps: 4, wrappers: 2, bags: 1, bottles: 3, cups: 1 }).forEach(([k, n]) => { while (n--) $('.count-one[data-k=' + k + ']').click(); })`],
    ai: [`$('#count').close()`, `$('#obs-cancel').click()`, `$('#ask-ok').click()`, tab('ai'), to('#ai-grid', 68)],
    compare: [tab('compare')],
    why, // for the banner only
  },
};

const pages = {}, shots = {};
const chrome = await start({ port: 8821, debug: 9361, pages });
let failed = 0;
try {
  for (const lang of ['el', 'en']) {
    for (const [kind, screen] of Object.entries(SCREENS)) {
      const page = await chrome.openTab({ ...screen, lang, readOnly: true }), { app, until, example } = inApp(page);
      await page.send('Storage.clearDataForOrigin', { origin: chrome.origin, storageTypes: 'all' }); // the example in this language, not the one from before
      await page.send('Page.navigate', { url: `${chrome.origin}/app/` });
      await example();
      for (const [name, steps] of Object.entries(PICTURES[kind])) {
        for (const step of steps) {
          if (typeof step === 'number') await sleep(step);
          else if (step.until) await until(name, step.until);
          else if (step.paper) await print(page, step.paper);
          else if (step.calm != null) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: step.calm ? 'reduce' : '' }] });
          else await app(step);
          await sleep(400);
        }
        await sleep(900);
        shots[`${kind}${name}-${lang}`] = await shoot(page, `${kind}${name}-${lang}.jpg`, kind + name !== 'm-why');
      }
      page.close();
    }
    await poster(`banner-${lang}`, lang, 1280, 440, 1.6); // GitHub shows it 1012 wide
  }
  await poster('social-preview', 'el', 1280, 640, 1);
} catch (e) { console.error(e); failed = 1; }
await chrome.stop();
process.exit(failed);

async function print({ send }, { width, height, scale }) { // the page looks as it would on paper
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
}

async function shoot(page, file, keep = true) {
  const png = file.endsWith('png');
  const { result } = await page.send('Page.captureScreenshot', png ? { format: 'png' } : { format: 'jpeg', quality: 84 });
  if (keep && wanted(file)) {
    fs.writeFileSync(OUT + file, Buffer.from(result.data, 'base64'));
    console.log(file, `${(fs.statSync(OUT + file).size / 1e3).toFixed(0)} KB`);
  }
  return `data:image/${png ? 'png' : 'jpeg'};base64,${result.data}`;
}

async function poster(name, lang, width, height, scale) {
  const say = (el, en) => (lang === 'el' ? el : en), round = name.startsWith('banner');
  pages['/poster.html'] = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${name}</title>
<style>
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; border-radius: ${round ? 28 : 0}px; color: #fff; font-family: system-ui, sans-serif;
    background: radial-gradient(760px 480px at 18% -10% in oklch, oklch(0.6 0.17 248), transparent), linear-gradient(in oklch, oklch(0.33 0.12 256), oklch(0.21 0.08 258)); }
  .sea { position: absolute; inset: auto 0 0; width: 100%; height: 45%; fill: oklch(0.6 0.15 245 / .2); }
  .say { position: absolute; left: 64px; top: 0; bottom: 0; width: 620px; display: flex; flex-direction: column; justify-content: center; align-items: start; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 22px; font-weight: 650; }
  .name img { width: 58px; }
  h1 { margin-top: 20px; font-size: 53px; line-height: 1.06; font-weight: 760; letter-spacing: -.035em; }
  h1 b { font-weight: inherit; color: oklch(0.9 0.12 195); }
  p { margin-top: 16px; font-size: 19.5px; line-height: 1.45; color: oklch(0.91 0.04 235); }
  ul { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; padding: 0; list-style: none; font-size: 14.5px; font-weight: 600; }
  li { padding: 6px 14px; border-radius: 99px; background: oklch(1 0 0 / .13); box-shadow: inset 0 0 0 1px oklch(1 0 0 / .18); }
  .beach { position: absolute; left: ${round ? 626 : 600}px; top: ${round ? 4 : 62}px; width: ${round ? 560 : 640}px; }
  .phone { position: absolute; left: ${round ? 1082 : 1066}px; top: ${round ? 146 : 236}px; width: 172px; border-radius: 27px; border: 6px solid oklch(0.14 0.02 258); box-shadow: 0 0 0 1px oklch(1 0 0 / .16), 0 30px 60px -10px oklch(0.1 0.06 258 / .9); }
</style>
<svg class="sea" viewBox="0 0 1800 200" preserveAspectRatio="none"><path d="M0 90C200 20 400 20 600 90S1000 160 1200 90S1600 20 1800 90V200H0Z"/><path d="M0 130C200 80 400 80 600 130S1000 180 1200 130S1600 80 1800 130V200H0Z"/></svg>
<div class="say">
  <div class="name"><img src="/build/favicon.png" alt="">BlueGuardian AI</div>
  <h1>${say('Από τη γνώση<br>στη δράση, για πιο<br><b>καθαρές θάλασσες.</b>', 'From knowledge<br>to action, for<br><b>cleaner seas.</b>')}</h1>
  <p>${say('Καταγράψτε μια παραλία. Η AI βρίσκει τα απορρίμματα.<br>Μετρήστε τι άλλαξε ο καθαρισμός σας.', 'Record a beach. The AI finds the litter.<br>Measure what your clean-up changed.')}</p>
  <ul>${say(['Δωρεάν', 'Χωρίς λογαριασμό', 'Και χωρίς ίντερνετ', 'Ελληνικά / English'], ['Free, in the browser', 'No account', 'Works offline', 'Ελληνικά / English']).map(s => `<li>${s}</li>`).join('')}</ul>
</div>
<img class="beach" src="/app/img/beach.webp" alt=""><img class="beach" src="/app/img/beach-litter.webp" alt=""><img class="phone" src="${shots[`m-why-${lang}`]}" alt="">`;
  const page = await chrome.openTab({ width, height, scale });
  await page.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); // around the round corners
  await page.send('Page.navigate', { url: `${chrome.origin}/poster.html` });
  await sleep(2500);
  await shoot(page, `${name}.png`);
  page.close();
}
