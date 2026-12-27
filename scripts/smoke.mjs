// Pre-deploy check: serves dist/web, opens the website and the app in headless Chrome (desktop and phone width)
// and fails if a page throws, scrolls sideways, the app's tabs or community list come up empty, a beach sheet does not open,
// the AI does not answer on the example photos, cannot say where the litter is, does not learn from the live camera
// (Chrome plays a moving test picture as the camera), a slide of the presentation is broken, on the screen or as a PDF, or
// the card for installing the app is. Then it tries to lose a student's work: Esc in a half-filled form, a closed photo
// picker, a reload, two open tabs, a full disk, a broken photo in a backup. Last, it switches the server off: the app and
// the AI must still work. In between, every page is tried at twelve widths: nothing may stick out. And in a browser that
// says it is an older one: it gets the same colours, through older.js.
// Run after `npm run build:web`: npm run check
import fs from 'node:fs';
import { sleep, start } from './chrome.mjs';
import { exif } from '../test/exif-photo.mjs';

const { origin: ORIGIN, server, openTab: newTab, stop } = await start({ port: 8799, debug: 9339, flags: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const failures = [];
const LIMIT = 180; // seconds for one step: whatever waits longer has failed, and says so
async function openTab(label, width) {
  const tab = await newTab({ width, mobile: width < 600, on: (method, { exceptionDetails: d, entry }) => {
    if (method === 'Log.entryAdded' && entry.source === 'security' && entry.level === 'error') failures.push(`${label}: ${entry.text}`); // its own Content-Security-Policy stops something
    if (method !== 'Runtime.exceptionThrown') return;
    const url = d.url || d.stackTrace?.callFrames?.[0]?.url || '';
    if (!url || url.startsWith(ORIGIN)) failures.push(`${label}: ${d.exception?.description ?? d.text}`); // not third-party scripts
  } });
  await tab.send('Log.enable');
  if (width < 600) await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); // a phone
  const ask = expression => {
    let late;
    return Promise.race([tab.js(expression), new Promise((_, no) => { late = setTimeout(() => no(new Error(`no answer in ${LIMIT} seconds`)), LIMIT * 1000); })]).finally(() => clearTimeout(late));
  };
  const js = expression => ask(expression).catch(e => { failures.push(`${label}: ${e.message}, at ${expression.slice(0, 100)}`); });
  const expect = async (what, expression) => { // false is a failure; so is a text, which says more about it
    const v = await ask(expression).catch(e => e.message);
    if (!v || typeof v === 'string') failures.push(`${label}: ${what}${v ? ` (${v})` : ''}`);
  };
  return { ...tab, js, expect };
}

// A real key, as the keyboard sends it: it goes to whatever has the focus.
const press = async (tab, key, code) => { for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await sleep(500); };
// The browser's own "back", as its button does it. Unlike history.back(), it does not listen to the page while it is on its way.
async function back({ send }) {
  const { result: { currentIndex, entries } } = await send('Page.getNavigationHistory');
  await send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
  await sleep(900);
}
// A real double click in the middle of something.
async function twice({ send, js }, what) {
  const [x, y] = await js(`(() => { const e = document.querySelector('${what}'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  for (const clickCount of [1, 2]) {
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
    await sleep(120);
  }
  await sleep(600);
}
// A click on this link does what links do: nothing on its way up cancels it.
const works = link => `(() => { let off; addEventListener('click', e => { off = e.defaultPrevented; e.preventDefault(); }, { once: true }); document.querySelector('${link}').click(); return off === false; })()`;
// Waits up to 30 seconds for something to become true.
const until = condition => `new Promise(async done => { for (let i = 0; i < 150; i++) { try { if (${condition}) return done(true); } catch { /* what it asks about is not there yet */ } await new Promise(r => setTimeout(r, 200)); } done(false); })`;

async function check(page, width, steps) {
  const { send, js, expect, close } = await openTab(`${page} @${width}px`, width);
  await send('Page.navigate', { url: ORIGIN + page });
  await sleep(3000);
  await js('(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } scrollTo(0, 0); })()');
  await expect('the page scrolls sideways', 'document.documentElement.scrollWidth <= innerWidth');
  for (const [what, expression, wait = 600] of steps) {
    if (typeof expression === 'function') await expression({ send, js, expect }); else if (what) await expect(what, expression); else await js(expression);
    await sleep(wait);
  }
  close();
}

// From the smallest phone to a projector: on no page may anything stick out at the side, or a button's words not fit in it.
// In the browser's own scrolling boxes (wide tables, the map) that is fine. The example beach is there from the checks before.
const sticksOut = `(() => {
  const main = document.querySelector('.page.active') ?? document.body, right = Math.min(innerWidth, (document.querySelector('main') ?? main).getBoundingClientRect().right), wrong = [];
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page scrolls sideways');
  const lost = [...document.querySelectorAll('.side button')].filter(b => b.checkVisibility() && (b.getBoundingClientRect().top < -1 || b.getBoundingClientRect().bottom > innerHeight + 1));
  if (lost.length) wrong.push('cut off the menu: ' + lost.map(b => b.id || b.dataset.tab).join(' '));
  if (document.querySelector('.page.active')) for (const e of main.querySelectorAll('*')) {
    const box = e.getBoundingClientRect();
    if (!box.width || e.closest('.map, svg, details:not([open])') || getComputedStyle(e).position === 'fixed') continue;
    let p = e.parentElement;
    while (p !== main && (p.matches('.card') || !/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX))) p = p.parentElement;
    if ((p === main && box.right > right + 1) || (e.matches('button, h1, h2, h3, th, td') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'))
      wrong.push(e.tagName.toLowerCase() + '.' + e.className + ' "' + e.textContent.trim().slice(0, 30) + '"');
  }
  for (const map of main.querySelectorAll('.map')) { // its buttons and its legend stand clear of each other
    const parts = [...map.querySelectorAll('.leaflet-control-zoom, .map-tools, .map-switch, .map-legend, .leaflet-control-attribution')].filter(e => e.checkVisibility()).map(e => [e.className.split(' ')[0], e.getBoundingClientRect()]);
    parts.forEach(([a, x], i) => parts.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom) wrong.push('on the map: ' + a + ' over ' + b); }));
  }
  // The website: words that leave the card they stand on, which is the nearest box with a border or a colour.
  const texts = document.querySelector('.page.active') ? null : document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
  while (texts?.nextNode()) {
    const text = texts.currentNode;
    let card = text.parentElement;
    if (!text.data.trim() || !card.checkVisibility() || card.closest('svg, .vh, [inert]')) continue;
    for (let s; card !== document.body && (s = getComputedStyle(card)).borderLeftWidth === '0px' && s.backgroundColor === 'rgba(0, 0, 0, 0)';) card = card.parentElement;
    range.selectNodeContents(text);
    const box = card.getBoundingClientRect();
    if ([...range.getClientRects()].some(r => r.width && (r.right > box.right + 1 || r.left < box.left - 1))) wrong.push('"' + text.data.trim().slice(0, 30) + '"');
  }
  return wrong.slice(0, 3).join(', ');
})()`;
// What nobody can see must not lie over the page and catch the clicks: a message whose time is over, say.
const inTheWay = `(() => {
  for (const a of document.getAnimations()) try { a.finish(); } catch {} // still fading in, or without an end
  return [...document.querySelectorAll('body *')].filter(e => {
    if (getComputedStyle(e).opacity !== '0' || e.matches('input')) return false;
    const box = e.getBoundingClientRect(), at = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
    if (e.popover && box.width && e.querySelector('a, button')) return true; // closed, and the Tab key still finds what is in it
    return box.width > 12 && box.height > 12 && at && e.contains(at);
  }).map(e => e.tagName.toLowerCase() + '#' + e.id + '.' + e.className).slice(0, 3).join(', ');
})()`;
// What a screen reader is given: every button, field and picture has a name, in the language of the page.
async function nameless(send, lang) {
  const wrong = [];
  for (const { ignored, role, name, backendDOMNodeId } of (await send('Accessibility.getFullAXTree')).result.nodes) {
    const said = name?.value.trim() ?? '';
    if (ignored || !/^(button|link|textbox|combobox\w*|slider|spinbutton|checkbox|radio|image|dialog|region|heading|DisclosureTriangle)$/i.test(role?.value) || (said && !(lang === 'el' && /^(zoom|close|play)\b/i.test(said)))) continue;
    const { nodeName, attributes = [] } = (await send('DOM.describeNode', { backendNodeId: backendDOMNodeId })).result?.node ?? {};
    wrong.push(`${role.value} "${said}" <${nodeName} ${attributes.slice(0, 6).join(' ').slice(0, 80)}>`);
  }
  return wrong.slice(0, 3).join(', ');
}
async function screen(send, width, height = 800) { // a phone's screen is touched, held sideways too: buttons are bigger there
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setTouchEmulationEnabled', { enabled: Math.min(width, height) < 450 });
  await sleep(100);
}
async function checkWidths() {
  for (const [page, lang] of [['/', 'el'], ['/en/', 'en'], ['/teachers.html', 'el'], ['/privacy.html', 'el'], ['/data.html', 'el'], ['/poster.html', 'el'], ['/app/', 'en'], ['/app/', 'el']]) {
    const { send, js, close } = await openTab(page, 1280);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.lang = '${lang}'` });
    await send('Page.navigate', { url: ORIGIN + page });
    await sleep(1500);
    const greek = await js("[...document.images].filter(i => /[α-ω]/i.test(i.alt)).length");
    if ({ '/': !greek, '/en/': greek }[page]) failures.push(`${page}: the pictures are described in the wrong language`);
    // Where a finger may press next to a small button (style.css): it sticks out on purpose.
    if (page === '/app/') await js("document.head.append(Object.assign(document.createElement('style'), { textContent: ':is(.photo .x, .why-btn, .clear, .link)::after { display: none }' }))");
    for (const tab of page === '/app/' ? await js("[...document.querySelectorAll('.tab[data-tab]')].map(b => b.dataset.tab)") : ['']) {
      if (tab) await js(`document.querySelector('.tab[data-tab=${tab}]').click(); new Promise(r => setTimeout(r, 500)).then(() => document.querySelectorAll('.page.active details').forEach(d => d.open = true))`);
      const dumb = await nameless(send, lang);
      if (dumb) failures.push(`${page}${tab} (${lang}): a screen reader has no name for something (${dumb})`);
      // The last three are low: a phone held sideways, a laptop with everything enlarged, an old projector.
      for (const [width, height = 800] of [[320], [360], [414], [600], [768], [820], [900], [1024], [1180], [1366], [1600], [1920], [844, 390], [1093, 500], [800, 600]]) {
        await screen(send, width, height);
        const wrong = await js(sticksOut), over = await js(inTheWay);
        if (wrong) failures.push(`${page}${tab} (${lang}) @${width}x${height}: something does not fit (${wrong})`);
        if (over) failures.push(`${page}${tab} (${lang}) @${width}x${height}: something invisible is in the way (${over})`);
      }
    }
    if (page === '/app/') await checkWindows({ send, js }, lang);
    close();
  }
}

// The same for the app's windows, each opened as people do: nothing runs out of one or slides sideways in it. On a low screen
// (a small phone, or one held sideways) everything in it is there or can be scrolled to.
const windowSticksOut = id => `(() => {
  for (const a of document.getAnimations()) try { a.finish(); } catch {} // on its way to a new place, or without an end
  const dlg = document.querySelector('#${id}'), wrong = [], frame = dlg.getBoundingClientRect();
  if (!dlg.open) return 'it did not open';
  if (dlg.querySelector('.why > :last-child')?.getBoundingClientRect().top > frame.bottom - 24) wrong.push('its words are out of sight, below the picture');
  for (const e of dlg.querySelectorAll('*')) {
    const box = e.getBoundingClientRect(), s = getComputedStyle(e), fold = e.parentElement.closest('details')?.getBoundingClientRect() ?? frame; // it cuts off what runs out of it
    if (!box.width || s.clipPath !== 'none' || e.closest('.map, svg, details:not([open])')) continue;
    const words = e.matches('button, .btn, h2, h3, li > b') && s.display !== 'inline';
    let up = e.parentElement;
    while (up !== dlg && !/auto|scroll/.test(getComputedStyle(up).overflowY)) up = up.parentElement;
    const beyond = up === dlg ? box.top < frame.top - 1 || box.bottom > frame.bottom + 1 : !up.scrollTop && box.top < up.getBoundingClientRect().top - 1; // above the top of a box that scrolls
    if (matchMedia('(pointer: coarse)').matches && e.matches('input:not([type=range]), select, textarea') && parseFloat(s.fontSize) < 16) wrong.push('an iPhone zooms in on the field ' + (e.name || e.id));
    if (beyond && e.matches('button, a, input, p, li, h2, h3, small')) wrong.push('out of reach: "' + (e.textContent.trim() || e.id).slice(0, 30) + '"');
    if (box.right > Math.min(frame.right, fold.right) + 1 || box.left < Math.max(frame.left, fold.left) - 1 || (e.scrollWidth > e.clientWidth + 1 && (words || /auto|scroll/.test(s.overflowX))))
      wrong.push(e.tagName.toLowerCase() + '#' + e.id + '.' + e.className + ' "' + e.textContent.trim().slice(0, 30) + '"');
  }
  return wrong.slice(0, 3).join(', ');
})()`;
async function checkWindows({ send, js }, lang) {
  const tab = name => `document.querySelector('.tab[data-tab=${name}]').click(); await pause(500);`, hit = what => `document.querySelector('${what}').click(); await pause(500);`;
  const visit = `${tab('observations')} ${hit('#obs-list .obs:has(.example)')} document.querySelectorAll('#obs-dialog details').forEach(d => d.open = true);`;
  const duel = `${tab('ai')} ${hit('#duel-open')} const answer = () => document.querySelector('#duel .quiz-opt').click(); for (let i = 0; i < 50 && !document.querySelector('#duel .quiz-opt'); i++) await pause(100);`; // after an answer, and its result
  const windows = [['obs-dialog', visit], ['ask', visit + hit('#obs-delete')], ['kit', visit + hit('#obs-kit')], ['count', visit + hit('#obs-count')], ['live', visit + hit('#obs-live') + "for (let i = 0; i < 150 && document.querySelector('#live').matches('.waiting'); i++) await pause(200);"], ['why', visit + hit('#obs-photos .why-btn')],
    ['share-dialog', `if (!document.querySelector('[data-share]')) { ${hit('#new-obs')} document.querySelector('#obs-form').elements.site.value = 'Check Zero'; ${hit('#obs-form [type=submit]')} } ${tab('observations')} ${hit('[data-share]')}`],
    ['beach', tab('community') + hit('.beach-card')], ['card', hit('.beach-card') + hit('#beach [data-card]')], ['model', tab('ideas') + hit('[data-model]')], ['card', `${tab('compare')} const beach = document.querySelector('#cmp-site'); beach.value = 'Symphonia Bay'; beach.dispatchEvent(new Event('change', { bubbles: true })); await pause(300); ${hit('#cmp-card')}`], ['tour', hit('#guide-open')],
    ['duel', duel + "answer();"], ['duel', duel + "while (document.querySelector('#duel .quiz-opt')) { answer(); document.querySelector('#duel [data-next]').click(); }"]];
  for (const [id, open] of windows) {
    await screen(send, 390);
    await js(`(async () => { const pause = ms => new Promise(r => setTimeout(r, ms)); ${open} })()`);
    await js(until(`document.querySelector('#${id}').open`)); // a picture takes a moment
    const dumb = await nameless(send, lang);
    if (dumb) failures.push(`/app/ window ${id} (${lang}): a screen reader has no name for something (${dumb})`);
    for (const [width, height] of [[320, 480], [390, 800], [600, 800], [844, 390], [1180, 800]]) {
      await screen(send, width, height);
      const wrong = await js(windowSticksOut(id));
      if (wrong) failures.push(`/app/ window ${id} (${lang}) @${width}x${height}: something does not fit (${wrong})`);
    }
    await js(`(async () => { // the one on top first; a form that was not touched closes without a question
      for (const d of [...document.querySelectorAll('dialog[open]')].reverse()) { if (d.id === 'obs-dialog') document.querySelector('#obs-cancel').click(); else d.close(); await new Promise(r => setTimeout(r, 100)); }
    })()`);
  }
}

// A browser from before the summer of 2024, as far as a new one can play it: it says that it knows none of the new styles, and
// has none of the new functions. Then older.js does its work, and everything must have the colours that it has in a new one.
const OLDER = `CSS.supports = what => what === 'translate'; // it is not too old
  for (const [from, name] of [[Map, 'groupBy'], [Array.prototype, 'toSorted'], [Array.prototype, 'toReversed'], [window, 'OffscreenCanvas'], [HTMLElement.prototype, 'showPopover'], [HTMLElement.prototype, 'hidePopover']]) delete from[name];`;
const colours = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const seen = colour => { g.clearRect(0, 0, 1, 1); g.fillStyle = colour; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; };
  return ['body', 'h1', 'h2', 'p', 'a', 'button', '.btn', '.btn.primary', '.card', '.tab', 'footer:not(dialog *)'].flatMap(what => {
    const e = document.querySelector((document.querySelector('.page.active') && !/body|tab|footer/.test(what) ? '.page.active ' : '') + what);
    return e ? ['color', 'backgroundColor', 'borderTopColor'].map(part => [what + ' ' + part, seen(getComputedStyle(e)[part])]) : [];
  });
})()`;
// For a page that loads itself again: `now` does something in it, `comes` asks from out here until it is true.
function loading({ send, expect }) {
  const now = async expression => (await send('Runtime.evaluate', { expression, userGesture: true })).result?.result?.value;
  const comes = async (what, condition) => {
    for (let i = 0; i < 100 && await now(`!!(${condition})`) !== true; i++) await sleep(200);
    await expect(what, condition);
  };
  return { now, comes };
}
// A weak connection: a file of the app does not arrive. The page fetches itself again; if that does not help either, it says so.
async function checkWeakLine() {
  const tab = await openTab('/app/ on a weak connection', 1280), { send, close } = tab, { now, comes } = loading(tab), lost = urls => send('Network.setBlockedURLs', { urls });
  await send('Network.enable');
  await send('Network.setBypassServiceWorker', { bypass: true });
  await lost(['*/app/charts.js*']);
  await send('Page.navigate', { url: ORIGIN + '/app/#twin' });
  await sleep(400);
  await lost([]);
  await comes('a file that did not arrive once stops the app', "document.documentElement.matches('.started') && document.readyState === 'complete' && !sessionStorage.tries");
  await lost(['*/app/charts.js*']);
  await now('location.reload()');
  await comes('nobody is told that the app cannot open', "!!document.querySelector('.failed .no-start .btn')?.checkVisibility({ visibilityProperty: true })");
  await lost(['*/app/shapes.js*']);
  await now("document.querySelector('.no-start .btn').click()");
  await comes('"Try again" does not open the app', "document.documentElement.matches('.started')");
  await now("document.querySelector('.tab[data-tab=twin]').click()");
  await comes('nobody is told that the twin did not arrive', "!!document.querySelector('#twin-again')?.checkVisibility()");
  await lost([]);
  await now("document.querySelector('#twin-again').click()");
  await comes('the twin does not come when it is asked for again', "!!document.querySelector('#twin-box canvas')");
  close();
}
// "Share" in the gallery of an Android phone sends photos to the installed app as a form (manifest.webmanifest, sw.js). Here a page sends it.
async function checkSent() {
  const tab = await openTab('photos from the gallery', 390), { now, comes } = loading(tab);
  await tab.send('Page.navigate', { url: ORIGIN + '/app/' });
  await comes('the app does not open', "document.documentElement.matches('.started') && navigator.serviceWorker.controller");
  await now(`(async () => {
    const { share_target: { action, method, enctype, params: { files: [{ name }] } } } = await (await fetch('manifest.webmanifest')).json();
    const form = document.createElement('form'), field = document.createElement('input'), photos = new DataTransfer();
    for (const n of ['plastic_1', 'clean_1']) photos.items.add(new File([await (await fetch('demo/' + n + '.jpg')).blob()], n + '.jpg', { type: 'image/jpeg' }));
    Object.assign(field, { type: 'file', name, multiple: true }).files = photos.files;
    Object.assign(form, { action, method, enctype }).append(field);
    document.body.append(form);
    window.old = true;
    form.submit();
  })()`);
  await comes('photos from the gallery do not open in a visit, where they can be seen', `!window.old && document.querySelector('#obs-dialog').open && document.querySelectorAll('#obs-photos img').length === 2 &&
    document.querySelector('#obs-photos').getBoundingClientRect().top < innerHeight - 100`);
  await now("document.querySelector('#obs-cancel').click()");
  await comes('nobody asks before photos from the gallery are thrown away', "document.querySelector('#ask').open");
  await now("document.querySelector('#ask-ok').click(); setTimeout(() => { window.old = true; location.reload(); }, 800)");
  await comes('photos from the gallery come twice', "!window.old && document.documentElement.matches('.started') && !document.querySelector('#obs-dialog').open");
  tab.close();
}
// The page that was asked for is there, and no colour is on its way to another one: a slow computer needs more than half a second.
const settled = tab => `document.querySelector('#${tab}').matches('.active') && !document.getAnimations().some(a => a instanceof CSSTransition && a.playState === 'running')`;
async function checkOlder() {
  for (const page of ['/', '/data.html', '/app/']) for (const theme of ['light', 'dark']) {
    const both = [];
    for (const older of [false, true]) {
      const { send, js, expect, close } = await openTab(`${page} (${theme})${older ? ' in an older browser' : ''}`, 1280);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.theme = '${theme}'; ${older ? OLDER : ''}` });
      await send('Page.navigate', { url: ORIGIN + page });
      await sleep(1500);
      await expect(older ? 'older.js does not help' : 'older.js is there for nothing', `!!document.querySelector('style.older') === ${older}`);
      if (page === '/app/') {
        await js(until("document.documentElement.matches('.started')"));
        await js("document.querySelectorAll('dialog[open]').forEach(d => d.close())");
        for (const tab of await js("[...document.querySelectorAll('.tab[data-tab]')].map(b => b.dataset.tab)")) {
          await js(`document.querySelector('.tab[data-tab=${tab}]').click()`);
          await sleep(500);
          await js(until(settled(tab)));
          (both[+older] ??= []).push(...(await js(colours)).map(([what, colour]) => [`${tab}: ${what}`, colour]));
        }
      } else both.push(await js(colours));
      close();
    }
    const wrong = both[0].filter(([, colour], i) => colour.some((c, k) => Math.abs(c - both[1][i][1][k]) > 4)).map(([what]) => what);
    if (wrong.length) failures.push(`${page} (${theme}) in an older browser: other colours (${wrong.slice(0, 5).join(', ')})`);
  }
}

// Runs after the app checks, in the same browser profile: the example beach is already there.
async function checkSaving() {
  const app = ORIGIN + '/app/', one = await openTab('saving, tab 1', 1280), two = await openTab('saving, tab 2', 1280);
  const type = (tab, name, value) => tab.js(`(f => { f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('#obs-form').elements[${JSON.stringify(name)}])`);
  const stored = `new Promise(ok => { const q = indexedDB.open('blueguardian', 1); q.onsuccess = () => { const r = q.result.transaction('kv').objectStore('kv').get('db'); r.onsuccess = () => { q.result.close(); ok(r.result.observations); }; }; })`;
  const saved = `${stored}.then(all => all.map(o => o.site))`;
  const submit = "document.querySelector('#obs-form [type=submit]').click()";
  for (const tab of [one, two]) { await tab.send('Page.navigate', { url: app }); await sleep(2500); }

  await one.send('Page.bringToFront');
  await one.js("document.querySelector('#new-obs').click()");
  await type(one, 'site', 'Check One');
  await one.js("document.querySelector('#file-photos').dispatchEvent(new Event('cancel', { bubbles: true }))"); // the photo picker closed without a photo
  await press(one, 'Escape', 27);
  await one.expect('Esc closed a half-filled visit without asking', "document.querySelector('#ask').open && document.querySelector('#obs-dialog').open");
  await one.js("document.querySelector('#ask-no').click()");
  await sleep(600);
  await one.send('Page.reload');
  await sleep(2500);
  await one.expect('a reload lost the half-filled visit', "document.querySelector('#obs-dialog').open && document.querySelector('[name=site]').value === 'Check One'");
  await one.js(submit);
  await sleep(500);

  await two.send('Page.bringToFront');
  await two.js("document.querySelector('#new-obs').click()");
  await type(two, 'site', 'Check Two');
  await two.js(submit + '; location.reload()'); // saving and leaving in the same moment
  await sleep(2500);
  await two.expect('a visit was lost with two tabs open or a quick reload', `${saved}.then(s => s.includes('Check One') && s.includes('Check Two'))`);
  await one.expect('the first tab does not show what the second one saved', "(document.querySelector('.tab[data-tab=observations]').click(), new Promise(r => setTimeout(() => r(document.querySelector('#obs-list').textContent.includes('Check Two')), 800)))");
  await one.send('Page.bringToFront');
  await one.js("document.querySelector('#obs-list .obs-open').focus()");
  await press(one, 'Tab', 9);
  await one.expect('the Tab key does not get past a visit', "document.activeElement !== document.querySelector('#obs-list .obs-open')");

  // A visit that is saved before the AI has read its photo, and a backup in which one of two photos is broken. The photo
  // knows its day and its spot: they fill the form, and the next time the beach's name too.
  await one.send('Page.bringToFront');
  await one.js(`(async () => {
    const jpg = await (await fetch('demo/plastic_2.jpg')).blob(), url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(jpg); });
    const give = (id, file) => { const input = document.querySelector(id), list = new DataTransfer(); list.items.add(file); input.files = list.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
    give('#file-restore', new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id: 'check', site: 'Check Three', date: '2026-05-05T10:00', photos: [{ file: 'a' }, { file: 'b' }] }] },
      photos: { a: 'data:image/jpeg;base64,AAAA', b: url } })], 'backup.json'));
    const form = document.querySelector('#obs-form').elements, photo = new File([jpg.slice(0, 2), new Uint8Array(${JSON.stringify([...exif()])}), jpg.slice(2)], 'photo.jpg', { type: 'image/jpeg' });
    const add = async () => { give('#file-photos', photo); while (!document.querySelector('#obs-photos .photo') || document.querySelector('#obs-form [type=submit]').disabled) await new Promise(r => setTimeout(r, 20)); };
    document.querySelector('#new-obs').click();
    form.site.value = 'Check Four';
    await add();
    ${submit};
    await new Promise(r => setTimeout(r, 600));
    document.querySelector('#new-obs').click();
    await add();
    window.filled = [form.site.value, form.date.value, document.querySelector('#obs-loc').textContent].join(' ');
    document.querySelector('#obs-cancel').click();
    document.querySelector('#ask-ok').click();
    document.querySelector('.tab[data-tab=ai]').click();
  })()`);
  await one.expect('the time and place in a photo do not fill the form', "filled === 'Check Four 2026-06-12T10:32 37.903428, 23.715' || filled");
  const card = site => `[...document.querySelectorAll('.page.active :is(.photo, .obs)')].find(c => c.textContent.includes('${site}'))`;
  await one.expect('a photo saved before the AI had read it gets no answer', until(`${card('Check Four')}?.querySelector('.verdict')`));
  // An iPhone's photo, which this browser cannot open by itself; and a file that is no photo.
  const quick = bytes => `(() => { const input = document.querySelector('#quick-file'), list = new DataTransfer(); list.items.add(new File([Uint8Array.from(atob('${bytes}'), c => c.charCodeAt())], 'IMG_0412.HEIC'));
    input.files = list.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`;
  await one.js(quick(fs.readFileSync('test/photo.heic', 'base64')));
  await one.expect('an iPhone photo (HEIC) gets no answer', until("document.querySelector('#quick-result .verdict')"));
  await one.js(quick('AAAAGGZ0eXBoZWljAAAAAA=='));
  await one.expect('a file that is no photo is not refused', until("!document.querySelector('#quick-result').firstChild && document.querySelector('#toast.bad:popover-open')"));
  // A picture that was copied on a website is pasted on whatever page is open; another one is dropped beside the box. With a visit open
  // they go into that visit, and words stay words.
  await one.expect('a pasted or dropped photo goes nowhere, or to the wrong place', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), photo = new DataTransfer(), words = new DataTransfer(), said = [];
    const until = async ok => { for (let i = 0; i < 50 && !ok(); i++) await pause(200); return ok(); }, tell = (at, type, data) => { const e = new (type === 'paste' ? ClipboardEvent : DragEvent)(type, { [type === 'paste' ? 'clipboardData' : 'dataTransfer']: data, bubbles: true, cancelable: true }); at.dispatchEvent(e); return e.defaultPrevented; };
    photo.items.add(new File([await (await fetch('demo/plastic_2.jpg')).blob()], 'image.jpg', { type: 'image/jpeg' }));
    words.items.add('words', 'text/plain');
    for (const [page, type] of [['compare', 'paste'], ['dashboard', 'drop']]) {
      $('#quick-result').replaceChildren();
      $('.tab[data-tab=' + page + ']').click();
      await pause(500);
      said.push(type === 'paste' || tell($('main'), 'dragover', photo), tell($('main'), type, photo), await until(() => $('#ai').classList.contains('active') && $('#quick-result .photo')));
    }
    $('#new-obs').click();
    await pause(400);
    said.push(!tell($('#obs-form').notes, 'paste', words), tell($('#obs-form').notes, 'paste', photo), await until(() => document.querySelectorAll('#obs-photos .photo').length === 1));
    $('#obs-cancel').click();
    await pause(300);
    $('#ask-ok').click();
    await pause(400);
    return said.every(Boolean) || said.map(Boolean).join();
  })()`);
  await one.js("document.querySelector('.tab[data-tab=observations]').click()");
  await sleep(500);
  await one.expect('a backup with one broken photo is not restored', `${card('Check Three')}?.querySelectorAll('.thumbs img').length === 1`);

  // Three photos that take their time, and "Save" pressed before they are in: it waits, and none is missing.
  await one.expect('a visit is saved before all of its photos are in', `(async () => {
    const real = createImageBitmap, input = document.querySelector('#file-photos'), list = new DataTransfer(), save = document.querySelector('#obs-form [type=submit]'), pause = ms => new Promise(r => setTimeout(r, ms));
    const jpg = await (await fetch('demo/clean_1.jpg')).blob();
    for (const name of ['a', 'b', 'c']) list.items.add(new File([jpg], name + '.jpg', { type: 'image/jpeg' }));
    window.createImageBitmap = async (...x) => { await pause(300); return real(...x); };
    document.querySelector('#new-obs').click();
    document.querySelector('#obs-form').elements.site.value = 'Check Six';
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await pause(100);
    save.click();
    await pause(100);
    const waits = document.querySelector('#obs-dialog').open && /3/.test(save.textContent);
    for (let i = 0; i < 50 && save.disabled; i++) await pause(100);
    window.createImageBitmap = real;
    save.click();
    await pause(600);
    const visit = (await api.loadDb()).observations.find(o => o.site === 'Check Six');
    return (waits && visit?.photos.length === 3) || save.textContent + ', ' + visit?.photos.length + ' photos';
  })()`);

  // Other data than the example's: few pieces before and after, so that the EU limit is at the end of the bars (its words stand
  // before the line), and a last visit without a count and without a place (on the map the beach keeps its place, and the colour of its last count).
  await one.expect('a beach with few pieces, or with a visit without a count and a place, is not shown right', `(async () => {
    const pause = ms => new Promise(r => setTimeout(r, ms)), tab = name => document.querySelector('.tab[data-tab=' + name + ']').click(), green = () => document.querySelectorAll('#map .pin.good').length;
    tab('dashboard');
    await pause(700);
    const before = green(), input = document.querySelector('#file-restore'), list = new DataTransfer();
    const visit = (day, stage, litter) => ({ id: 'few' + day, site: 'Check Few', date: '2026-06-' + day + 'T10:00', stage, litter, ...(litter && { lat: 37.86, lon: 23.75 }), photos: [] });
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [visit('02', 'before', 18), visit('05', 'action', 13), visit('09', 'after', 5), visit('20', 'monitor', null)] } })], 'few.json'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await pause(900);
    const pins = green() - before, site = document.querySelector('#cmp-site');
    tab('compare');
    await pause(500);
    site.value = 'Check Few';
    site.dispatchEvent(new Event('change'));
    await pause(500);
    const words = document.createRange();
    words.selectNodeContents(document.querySelector('.o-limit small'));
    const gap = Math.round(document.querySelector('.o-limit > i > i').getBoundingClientRect().left - words.getBoundingClientRect().right);
    return (pins === 1 && gap > 2 && gap < 14) || pins + ' green pins more, the words of the limit end ' + gap + ' px before its line';
  })()`);
  // What the school has done so far: a finding, an answer to rehearse, and the last slide, all without the example. Picked up is
  // what a clean-up has a number for, and the form asks for it.
  await one.expect('what was done so far is not told right', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), own = (await api.loadDb()).observations.filter(o => !o.demo), form = $('#obs-form');
    const all = [own.length, new Set(own.map(o => o.site)).size, own.flatMap(o => o.photos).length, 13].join();
    $('.tab[data-tab=dashboard]').click();
    await pause(500);
    const found = [...document.querySelectorAll('#insights li')].some(li => /\\b13\\b/.test(li.textContent)), beach = $('#dash-site');
    beach.value = 'Check Few';
    beach.dispatchEvent(new Event('change'));
    await pause(300);
    const drawn = [...document.querySelectorAll('#chart-litter .pt')].map(p => (p.querySelector('.event') ? 'line' : p.textContent.match(/\\d+/)[0])).join(), twin = $('#twin-site'); // no column for what was picked up
    $('.tab[data-tab=twin]').click();
    await pause(500);
    twin.value = 'own:Check Few';
    twin.dispatchEvent(new Event('change'));
    await pause(500);
    const row = [...document.querySelectorAll('.twin-days button:not(.soon) b')].map(b => b.firstChild?.data ?? '-').join();
    $('#new-obs').click();
    const words = ['before', 'action'].map(stage => { form.stage.value = stage; form.stage.onchange(); return $('#litter-help').textContent; });
    $('#obs-cancel').click();
    $('.tab[data-tab=data]').click();
    await pause(500);
    const answer = $('#asked p').textContent.match(/\\d+/g)?.join();
    $('#asked [data-slide=end]').click();
    for (let i = 0; i < 60 && !$('#present .ps-end'); i++) await pause(250);
    const slide = [...document.querySelectorAll('#present .ps-sums b')].map(b => b.textContent).join();
    $('#present').close();
    await pause(500);
    return found && drawn === '18,line,5' && row === '18,-,5,-' && answer === all && slide === all && words[0].length > 40 && words[1].length > 40 && words[0] !== words[1] || [found, drawn, row, all, answer, slide, ...words].join(' | ');
  })()`);

  // A visit that was not finished. Closed without an answer, it waits on the dashboard; once it was discarded, nothing asks about it
  // any more.
  await one.expect('an unfinished visit is lost, or still asked about after it was discarded', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), form = $('#obs-form'), banner = $('#draft-banner'), said = [];
    $('.tab[data-tab=dashboard]').click();
    await pause(500);
    $('#new-obs').click();
    form.site.value = 'Check Draft';
    form.site.dispatchEvent(new Event('input', { bubbles: true }));
    $('#obs-dialog').close(); // as Esc does when it is pressed again and again
    await pause(400);
    said.push(!banner.hidden, (await api.loadDraft())?.draft.site);
    $('#draft-open').click();
    await pause(400);
    said.push(form.site.value);
    $('#obs-cancel').click();
    await pause(300);
    $('#ask-ok').click();
    await pause(400);
    said.push(!$('#obs-dialog').open, banner.hidden, !await api.loadDraft());
    return said.join() === 'true,Check Draft,Check Draft,true,true,true' || said.join();
  })()`);

  // Many people double-click everything, or hold a key down for a moment. The second click, or the second Enter, must not press what
  // the first one has brought up or uncovered. `presses` counts what gets through.
  const enter = autoRepeat => one.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat }), up = () => one.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await one.send('Page.bringToFront');
  await one.js("window.presses = 0, document.addEventListener('click', e => { if (e.target.closest('button')) presses++; }), document.querySelector('.tab[data-tab=observations]').click()");
  await sleep(600);
  await twice(one, '#new-obs');
  // With a mouse the cursor stands in the first field. Without one it does not: on a phone the keyboard would cover the form.
  await one.expect('a double click on "New visit" is not one press, or the cursor is in the wrong place', "presses === 2 && document.querySelector('#obs-dialog').open && document.activeElement === (matchMedia('(hover: hover)').matches ? document.querySelector('#obs-form').site : document.querySelector('#obs-dialog .dlg-body')) || `${presses} ${document.activeElement.name ?? document.activeElement.className}`");
  await one.js("document.querySelector('#obs-form').site.value = 'Check Twice'");
  await twice(one, '#obs-form [type=submit]');
  await one.expect('a double click on "Save" presses what lies behind', "(async () => presses === 3 && !document.querySelector('#obs-dialog').open && !await api.loadDraft() && (await api.loadDb()).observations.filter(o => o.site === 'Check Twice').length === 1 || `${presses}`)()");
  await one.js("document.querySelector('#new-obs').focus()");
  await enter(false);
  await up();
  await sleep(500);
  await one.js("document.querySelector('#obs-form').site.focus(), document.querySelector('#obs-form').site.value = 'Check Held'");
  await enter(false);
  for (let i = 0; i < 12; i++) { await sleep(40); await enter(true); }
  await up();
  await sleep(500);
  await one.expect('Enter held down opens the next visit', "(async () => !document.querySelector('#obs-dialog').open && (await api.loadDb()).observations.filter(o => o.site === 'Check Held').length === 1)()");
  await one.js("document.querySelector('.tab[data-tab=dashboard]').click()");
  await sleep(600);
  await twice(one, '#present-open');
  await one.expect('a double click on "Present" skips the first slide', "document.querySelector('#present').open && document.querySelector('#present-at').textContent.startsWith('1 ') || document.querySelector('#present-at').textContent");
  await one.js("document.querySelector('#present').close()");
  await sleep(400);

  // Nobody has chosen a beach yet: each page opens with one that has what it shows, not simply with the one visited last. That one has no
  // numbers here: chosen by hand, its card says so. The findings begin with the newest result.
  await one.expect('a page opens with a beach that has nothing to show there', `(async () => {
    const list = new DataTransfer(), input = document.querySelector('#file-restore'), pause = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), out = [];
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id: 'bare', site: 'Check Bare', date: new Date(Date.now() + 36e5).toISOString().slice(0, 16), notes: 'only looked', photos: [] }] }, photos: {} })], 'backup.json'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await pause(700);
    sessionStorage.removeItem('site');
    sessionStorage.removeItem('twin');
    for (const [page, choice] of [['dashboard', '#dash-site'], ['compare', '#cmp-site'], ['twin', '#twin-site']]) {
      $('.tab[data-tab=' + page + ']').click();
      await pause(1500);
      out.push($(choice).options[0].text === 'Check Bare' && $(choice).value.replace('own:', ''));
    }
    const { rounds, complete, change } = await import('./stats.js?v=' + $('script[type=module]').src.split('?v=')[1]), db = (await api.loadDb()).observations;
    const at = site => db.filter(o => o.site === site).sort((a, b) => a.date.localeCompare(b.date));
    $('.tab[data-tab=dashboard]').click();
    await pause(700);
    const empty = $('#charts-empty').hidden, first = $('#insights li').innerText;
    $('#dash-site').value = 'Check Bare';
    $('#dash-site').dispatchEvent(new Event('change'));
    await pause(300);
    const says = !$('#charts-empty').hidden && $('#charts-empty').textContent.length > 40 && $('#chart-litter').hidden;
    $('.tab[data-tab=observations]').click();
    await pause(500);
    ${card('Check Bare')}.click();
    await pause(300);
    $('#obs-delete').click();
    $('#ask-ok').click();
    await pause(500);
    return (at(out[0]).some(o => o.litter != null) && rounds(at(out[1])).some(r => complete(r) && change(r.before.litter, r.after.litter)) && at(out[2]).some(o => o.litter != null)
      && empty && says && first.startsWith(out[1] + ':') && !(await api.loadDb()).observations.some(o => o.site === 'Check Bare')) || JSON.stringify([out, empty, says, first]);
  })()`);

  // The first steps are all done: the card says so once. The next time the dashboard begins with the numbers.
  await one.expect('the card of the first steps stays for ever, or never says that all is done', `(async () => {
    const pause = ms => new Promise(r => setTimeout(r, ms)), tab = async name => { document.querySelector('.tab[data-tab=' + name + ']').click(); await pause(700); }, guide = document.querySelector('#guide'), out = [];
    const look = async () => { await tab('observations'); await tab('dashboard'); out.push(guide.hidden ? '-' : guide.querySelector('small').textContent); };
    localStorage.removeItem('guide');
    await look();
    const photo = await (await fetch('demo/clean_1.jpg')).blob(), url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(photo); });
    const list = new DataTransfer(), input = document.querySelector('#file-restore'); // the step still missing: a photo that somebody has checked
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id: 'seen', site: 'Check Seen', date: '2026-05-04T10:00', photos: [{ file: 'x', label: 'clean' }] }] }, photos: { x: url } })], 'backup.json'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await pause(900);
    await look();
    sessionStorage.removeItem('guide'); // another window, another day
    await look();
    await tab('observations');
    ${card('Check Seen')}.click();
    await pause(300);
    document.querySelector('#obs-delete').click();
    document.querySelector('#ask-ok').click();
    await pause(500);
    return out.join() === '3/4,4/4,-' || out.join();
  })()`);

  // Somebody at the stand types a word without an end, and somebody has shared a visit from another continent. No page gets wider, on a phone
  // and on a computer, and the public map still shows Greece.
  await one.js(`(async () => {
    const list = new DataTransfer(), input = document.querySelector('#file-restore'), real = fetch, day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 16);
    const visits = [['before', 9, 80], ['after', 0, 7]].map(([stage, n, litter]) => ({ id: 'endless ' + stage, site: 'Endless' + 'W'.repeat(60), stage, date: day(n), litter, temp: 19, notes: 'w'.repeat(400), photos: [] }));
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: visits }, photos: {} })], 'backup.json'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const far = { id: 'far', site: 'Far' + 'W'.repeat(70), school: 'W'.repeat(80), notes: 'w'.repeat(500), lat: -33.9, lon: 151.3, visited_at: '2026-05-04T10:00:00+00:00', stage: 'monitor', temp: 20, ph: 8, litter: 90000, counts: {}, items: {}, shared_photos: [] };
    window.fetch = (url, o) => (String(url).includes('shared_visits') ? Promise.resolve(new Response(JSON.stringify([far]))) : real(url, o));
    window.usual = () => { window.fetch = real; localStorage.removeItem('schoolVisits'); };
    await new Promise(r => setTimeout(r, 700));
  })()`);
  for (const width of [390, 1440]) {
    await screen(one.send, width);
    await one.expect('a word without an end makes a page wider, or a visit from far away spoils the map, @' + width + 'px', `(async () => {
      const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), wrong = [], wide = (what, e) => { if (e.scrollWidth > e.clientWidth + 1) wrong.push(what + ' is ' + e.scrollWidth + ' px wide'); };
      sessionStorage.removeItem('site');
      sessionStorage.removeItem('twin');
      for (const b of document.querySelectorAll('.tab[data-tab]')) {
        b.click();
        await pause(b.dataset.tab === 'community' ? 2500 : 700);
        wide(b.dataset.tab, $('main'));
        if (b.dataset.tab === 'dashboard' && !$('#insights li').textContent.startsWith('Endless')) wrong.push('it is not the first finding');
        if (b.dataset.tab !== 'community') continue;
        const map = $('#com-map').getBoundingClientRect(), pins = [...document.querySelectorAll('#com-map .pin')].map(p => p.getBoundingClientRect()).filter(p => p.left > map.left && p.right < map.right && p.top > map.top && p.bottom < map.bottom);
        const high = (Math.max(...pins.map(p => p.top)) - Math.min(...pins.map(p => p.top))) / map.height;
        if (pins.length < 60 || high < .4) wrong.push(pins.length + ' pins on ' + high.toFixed(2) + ' of the map');
        $('.beach-card').click();
        await pause(500);
        if (!$('#beach-title').textContent.startsWith('Far')) wrong.push('its window is not there');
        wide('its window', $('#beach-body'));
        $('#beach').close();
        await pause(300);
      }
      return !wrong.length || wrong.join(', ');
    })()`);
  }
  await one.js(`(async () => {
    const pause = ms => new Promise(r => setTimeout(r, ms));
    usual();
    document.querySelector('.tab[data-tab=observations]').click();
    await pause(500);
    for (let i = 0; i < 2; i++) {
      ${card('Endless')}.click();
      await pause(300);
      document.querySelector('#obs-delete').click();
      document.querySelector('#ask-ok').click();
      await pause(500);
    }
  })()`);

  // The table for Excel: in Greek with ";" between the cells and a decimal comma, or all of it lands in one column. And a
  // shared visit that is deleted without internet: its public copy goes as soon as there is a connection again.
  await one.js(`(async () => {
    const list = new DataTransfer(), input = document.querySelector('#file-restore'), save = api.saveFile;
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id: 'shared', site: 'Check Seven', date: '2026-05-06T10:00', temp: 18.4, notes: 'one; "two"', photos: [], shared: { id: 'copy', key: 'key' } }, { id: 'long', site: 'Check Nine', date: '2026-05-07T10:00', notes: 'x'.repeat(600), photos: [] }, { id: 'wrong', site: 'Check Ten', date: '2026-05-08T10:00', litter: 70, photos: [], shared: { id: 'first', key: 'mine' } }] } })], 'backup.json'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 600));
    api.saveFile = async (name, text) => { window.csv = text; };
    document.querySelector('#export').click();
    await new Promise(r => setTimeout(r, 200));
    api.saveFile = save;
  })()`);
  await one.expect('the table for Excel is not right', `(rows => {
    const sep = document.documentElement.lang === 'el' ? ';' : ',', row = rows.find(r => r.startsWith('Check Seven'));
    return (rows[0].split(sep).length > 10 && row.includes(sep + (sep === ';' ? '18,4' : '18.4') + sep) && row.includes('2026-05-06 10:00') && row.endsWith('"one; ""two"""') && !csv.includes('Symphonia')) || rows[0] + ' / ' + row;
  })(csv.split('\\r\\n'))`);
  await one.expect('the public copy of a deleted visit stays', `(async () => {
    const real = fetch, asked = [], pause = ms => new Promise(r => setTimeout(r, ms));
    let up = false;
    window.fetch = async (url, o) => {
      if (!String(url).includes('/functions/')) return real(url, o);
      if (!up) throw new TypeError('Failed to fetch');
      asked.push(JSON.parse(o.body));
      return new Response('{}');
    };
    document.querySelector('.tab[data-tab=observations]').click();
    await pause(500);
    ${card('Check Seven')}.click();
    await pause(300);
    document.querySelector('#obs-delete').click();
    document.querySelector('#ask-ok').click();
    await pause(500);
    const kept = localStorage.leaving;
    up = true;
    dispatchEvent(new Event('online'));
    await pause(500);
    window.fetch = real;
    return (kept.includes('copy') && asked.length === 1 && asked[0].action === 'delete' && asked[0].editKey === 'key' && localStorage.leaving === '[]') || JSON.stringify([kept, asked, localStorage.leaving]);
  })()`);

  // A shared visit is corrected: the map gets the new one, then the old one goes.
  await one.expect('the map keeps the old numbers of a corrected visit', `(async () => {
    const real = fetch, asked = [], pause = ms => new Promise(r => setTimeout(r, ms)), button = () => ${card('Check Ten')}.querySelector('[data-share], [data-unshare]');
    window.fetch = async (url, o) => {
      if (!String(url).includes('/functions/')) return real(url, o);
      asked.push(JSON.parse(o.body));
      return new Response(asked.length === 1 ? '{"id":"second","photos":"none"}' : '{}');
    };
    const before = !!button().dataset.unshare;
    ${card('Check Ten')}.click();
    await pause(300);
    document.querySelector('#obs-form').elements.litter.value = 7;
    document.querySelector('#obs-form [type=submit]').click();
    await pause(400);
    const between = !!button().dataset.share;
    button().click();
    await pause(300);
    document.querySelector('#share-form').elements.school.value = 'Check';
    document.querySelector('#share-send').click();
    for (let i = 0; i < 30 && asked.length < 2; i++) await pause(100);
    await pause(1500);
    window.fetch = real;
    return (before && between && !!button().dataset.unshare && asked[0].visit.litter === 7 && asked[1]?.action === 'delete' && asked[1].id === 'first' && asked[1].editKey === 'mine') || JSON.stringify([before, between, asked]);
  })()`);

  // The map takes notes of 500 characters: longer ones are shortened. And what it refuses is not blamed on the connection.
  await one.expect('long notes cannot be shared, or a refusal has the wrong reason', `(async () => {
    const real = fetch, form = document.querySelector('#share-form').elements, note = document.querySelector('#share-note'), pause = ms => new Promise(r => setTimeout(r, ms));
    let sent;
    window.fetch = async (url, o) => {
      if (!String(url).includes('/functions/')) return real(url, o);
      sent = JSON.parse(o.body).visit;
      return new Response('{"error":"bad_date"}', { status: 400 });
    };
    document.querySelector('[data-share=long]').click();
    await pause(300);
    form.school.value = 'Check';
    document.querySelector('#share-send').click();
    for (let i = 0; i < 30 && !sent; i++) await pause(100);
    await pause(200);
    window.fetch = real;
    const says = note.textContent;
    document.querySelector('#share-cancel').click();
    return (sent.notes.length === 500 && sent.notes.endsWith('x…') && says && !/σύνδεση|connection/.test(says)) || sent.notes.length + ' characters, ' + says;
  })()`);
  await one.expect('a visit can be in the year 26', `(date => {
    document.querySelector('#new-obs').click();
    const good = date.checkValidity();
    date.value = '0026-06-12T10:00';
    const bad = date.checkValidity();
    document.querySelector('#obs-cancel').click();
    return good && !bad;
  })(document.querySelector('#obs-form').elements.date)`);

  // The backup, as a phone's share menu gets it, adds nothing on a device that has it all: also not the example, under other names.
  await one.expect('a visit is there twice after a backup from another device', `(async () => {
    const wait = async ready => { for (let i = 0; i < 100 && !ready(); i++) await new Promise(r => setTimeout(r, 100)); }, note = document.querySelector('#restore-note');
    navigator.share = async ({ files }) => { window.sent = files[0]; };
    document.querySelector('#send').click();
    await wait(() => window.sent);
    const backup = JSON.parse(await sent.text()), photos = Object.keys(backup.photos).length, before = (await ${saved}).length;
    for (const o of backup.db.observations) if (o.demo) o.id = 'other-' + o.id;
    const list = new DataTransfer(), input = document.querySelector('#file-restore');
    list.items.add(new File([JSON.stringify(backup)], sent.name));
    note.textContent = '';
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(() => note.textContent);
    await new Promise(r => setTimeout(r, 500));
    const after = (await ${saved}).length;
    return (photos > 8 && after === before) || photos + ' photos, ' + before + ' and ' + after + ' visits, ' + note.textContent;
  })()`);
  // A class brings one from each phone: all of them at once, dropped anywhere. A file that is something else stops none of them.
  await one.expect('of three files dropped at once, the two backups are not added', `(async () => {
    const note = document.querySelector('#restore-note'), list = new DataTransfer();
    for (const id of ['phone-a', 'phone-b']) list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id, site: 'Check Spelt', date: new Date().toISOString().slice(0, 16), litter: 9 }] } })], id + '.txt'));
    list.items.add(new File(['{}'], 'other.json'));
    note.textContent = '';
    document.querySelector('.tab[data-tab=observations]').click();
    await new Promise(r => setTimeout(r, 900));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: list }));
    for (let i = 0; i < 100 && !note.textContent; i++) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 900));
    const there = (await ${saved}).filter(s => s === 'Check Spelt').length, { top, bottom } = note.getBoundingClientRect();
    return (there === 2 && /2.*(1|Ένα|One)/.test(note.textContent) && top > 0 && bottom < innerHeight) || there + ' visits, "' + note.textContent + '" at ' + Math.round(top);
  })()`);
  // One name for a beach that two groups have spelled in two ways: the new one goes to its other visits too, if somebody wants that.
  await one.expect('a new name of a beach does not reach its other visits', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms));
    $('.tab[data-tab=observations]').click();
    await pause(900);
    [...document.querySelectorAll('#obs-list .obs-open')].find(b => b.textContent.includes('Check Spelt')).click();
    await pause(700);
    $('#obs-form').elements.site.value = 'Check Spelled';
    ${submit};
    await pause(900);
    if (!$('#ask').open) return 'nobody asks';
    $('#ask-ok').click();
    await pause(900);
    const names = await ${saved};
    return (names.filter(s => s === 'Check Spelled').length === 2 && !names.includes('Check Spelt')) || names.join(', ');
  })()`);
  // The two groups have shared the 100 metres of that beach: one visit says what both found. It can be undone, and their copies bring
  // nothing new afterwards. A third one has counted all of it again: nobody is asked twice about that.
  await one.expect('the counts of several groups do not become one', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), out = [], all = async () => (await ${stored}).filter(o => o.site.startsWith('Check Spel')), [{ date }] = await all();
    const look = async () => { await pause(700); out.push((await all()).map(o => o.litter).join('+') + ' ' + ($('[data-unite] b + b')?.textContent.match(/\\d+/) ?? '-')); }, press = async what => { $(what)?.click(); await look(); };
    const add = async (...visits) => {
      const list = new DataTransfer(), note = $('#restore-note');
      for (const [id, litter] of visits) list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id, site: 'Check Spelled', date, litter }] } })], id + '.txt'));
      note.textContent = '';
      document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: list }));
      for (let i = 0; i < 100 && !note.textContent; i++) await pause(100);
    };
    await press('.tab[data-tab=observations]');
    await press('[data-unite] .primary');
    await press('#unite-undo');
    await press('[data-unite] .primary');
    await add(['phone-a', 9], ['phone-b', 9]);
    out.push($('#restore-see').hidden);
    await add(['phone-c', 4]);
    await press('#restore-see');
    await press('[data-unite] .btn:not(.primary)');
    return out.join(', ') === '9+9 18, 18 -, 9+9 18, 18 -, true, 18+4 22, 18+4 -' || out.join(', ');
  })()`);
  // While the AI reads photos the page shows what it finds. Never between pressing and letting go, or the press is lost; and a card that has
  // nothing to do with the photo stays the same one.
  await one.expect('a press is lost while the AI reads a photo', `(async () => {
    const pause = ms => new Promise(r => setTimeout(r, ms)), list = new DataTransfer(), input = document.querySelector('#file-restore'), jpg = await (await fetch('demo/plastic_2.jpg')).blob();
    const a = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(jpg); }), find = site => [...document.querySelectorAll('#obs-list .obs')].find(c => c.textContent.includes(site));
    const wait = async ok => { for (let i = 0; i < 200 && !await ok(); i++) await pause(50); };
    list.items.add(new File([JSON.stringify({ app: 'blueguardian', db: { observations: [{ id: 'check-read', site: 'Check Read', date: new Date().toISOString().slice(0, 16), photos: [{ file: 'a' }] }] }, photos: { a } })], 'read.txt'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(() => find('Check Read'));
    const other = find('Check Spelled'), button = find('Check Read').querySelector('[data-share]');
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1 }));
    await wait(async () => (await ${stored}).find(o => o.id === 'check-read').photos[0].emb);
    await pause(500);
    const held = button.isConnected;
    button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await wait(() => !button.isConnected);
    return (held && !button.isConnected && other.isConnected) || [held, !button.isConnected, other.isConnected].join();
  })()`);
  // A menu that was closed is no problem, but one that refuses the file is: then it is saved, to be sent by hand.
  await one.expect('a backup that cannot be sent is not saved as a file either', `(async () => {
    const files = [], save = api.saveFile;
    api.saveFile = async name => files.push(name);
    for (const why of ['AbortError', 'DataError']) {
      navigator.share = async () => { throw new DOMException('no', why); };
      document.querySelector('#send').click();
      for (let i = 0; i < 40 && !files.some(f => f.endsWith('.json')); i++) await new Promise(r => setTimeout(r, 100));
      files.push(why);
    }
    api.saveFile = save;
    return (files[0] === 'AbortError' && files[1].endsWith('.json') && files[2] === 'DataError') || files.join();
  })()`);

  // Visits exist only on this device: every browser's dashboard says so until they are in a copy. One press more, and a copy comes by
  // itself after every visit. Whoever changes a visit after its copy hears about it again.
  const banner = "document.querySelector('#copy-banner')", listed = "document.querySelector('.tab[data-tab=observations]').click()", home = "document.querySelector('.tab[data-tab=dashboard]').click()";
  await one.js(`(() => { delete localStorage.copied; window.copies = []; api.saveFile = async (name, text) => copies.push(JSON.parse(text).db.observations); ${home}; })()`);
  await one.expect('nobody says that the visits exist only here', until(`!${banner}.hidden && ${banner}.checkVisibility()`));
  await one.js("document.querySelector('#copy-each').click()");
  await one.expect('a copy does not count', until(`copies.length === 1 && ${banner}.hidden`));
  await one.js("document.querySelector('#new-obs').click()");
  await type(one, 'site', 'Check Copy');
  await one.js(submit);
  await one.expect('no copy comes by itself after a visit', until(`copies.length === 2 && copies[1].some(o => o.site === 'Check Copy') && ${banner}.hidden && document.querySelector('#backup-each').checked`));
  await one.js("document.querySelector('#backup-each').click()");
  await one.js(listed);
  await sleep(700);
  await one.js(`${card('Check Copy')}.click()`);
  await type(one, 'notes', 'changed after the copy');
  await one.js(submit);
  await one.js(home);
  await one.expect('a visit that was changed after its copy counts as copied, or copies still come', until(`!${banner}.hidden && copies.length === 2 && !localStorage.autoCopy`));

  // An iPhone, or Safari on a Mac, deletes visits after 7 days: the dashboard says so until they are in a copy.
  await one.send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(navigator, 'vendor', { get: () => 'Apple Computer, Inc.' })" });
  await one.js('delete localStorage.copied'); // the copy from the step before
  await one.send('Page.reload');
  await sleep(2500);
  await one.expect('nobody says that this browser deletes visits after a week, or a copy does not count', `(async () => {
    const banner = document.querySelector('#copy-banner'), wait = () => new Promise(r => setTimeout(r, 1000)), seen = [];
    document.querySelector('.tab[data-tab=dashboard]').click();
    api.saveFile = async () => true;
    await wait();
    seen.push(banner.hidden);
    document.querySelector('#copy-now').click();
    await wait();
    seen.push(banner.hidden);
    return seen.join() === 'false,true' || seen.join();
  })()`);

  // An iPhone loses the connection to the database while the app is in the background: the app opens a new one.
  await one.js(`(() => {
    const real = IDBDatabase.prototype.transaction;
    let lost;
    IDBDatabase.prototype.transaction = function (...x) {
      lost ??= this;
      if (this === lost) throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
      return real.apply(this, x);
    };
    document.querySelector('#new-obs').click();
  })()`);
  await type(one, 'site', 'Check Eight');
  await one.js(submit);
  await sleep(500);
  await one.expect('a visit is not saved after the connection to the database was lost', `${saved}.then(s => s.includes('Check Eight'))`);

  // The disk is full: what could not be saved comes back with the next start.
  await one.js("api.updateDb = async () => { throw new DOMException('full', 'QuotaExceededError'); }, document.querySelector('#new-obs').click()");
  await type(one, 'site', 'Check Five');
  await one.js(submit);
  await sleep(500);
  await one.send('Page.reload');
  await sleep(2500);
  await one.expect('a visit was lost because the disk was full', `${saved}.then(s => s.includes('Check Five'))`);
  for (const tab of [one, two]) tab.close();
}

// After the others: the profile has visited the app before and read photos with the AI, so everything must be stored.
async function checkOffline() {
  const tab = await openTab('without internet', 390);
  await tab.send('Page.navigate', { url: ORIGIN + '/app/' });
  await tab.js(`new Promise(async done => { for (let i = 0; i < 60; i++) { const o = await window.api?.offline().catch(() => null); if (o?.app && !o.ai) break; await new Promise(r => setTimeout(r, 500)); } done(); })`);
  server.close();
  server.closeAllConnections();
  await tab.send('Network.enable');
  await tab.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); // the maps' servers too
  await tab.send('Page.reload');
  await sleep(4000);
  await tab.expect('the app does not open', "document.querySelectorAll('#tiles .tile').length === 4");
  await tab.expect('the map has no outline of Greece', "(() => { const land = document.querySelector('#map.rough .leaflet-outline-pane:not([hidden]) .land'); return land?.getBoundingClientRect().width > 100; })()");
  await tab.expect('the AI does not answer', "fetch('demo/plastic_1.jpg').then(r => r.blob()).catch(() => new Promise(r => { const c = document.createElement('canvas'); c.width = c.height = 300; c.toBlob(r); })).then(api.embed).then(e => e.length === 512, () => false)");
  // Last of all: "Delete everything" leaves nothing of what people put in, and the app starts like the first time.
  await tab.js("document.querySelector('#wipe').click()");
  await sleep(500);
  await tab.js("document.querySelector('#ask-ok').click()");
  await sleep(4000);
  await tab.expect('something is left after deleting everything', `(async () => {
    const left = [await api.loadDb() && 'the visits', await api.loadDraft() && 'the form', await caches.has('photos') && (await (await caches.open('photos')).keys()).length && 'photos', localStorage.school && 'the school'].filter(Boolean);
    return document.querySelector('#welcome').open ? !left.length || left.join(', ') : 'no welcome window';
  })()`);
  tab.close();
}

await check('/', 1440, [
  ['the coast from space is not right', `(async () => {
    const space = document.querySelector('.space-photos'), photos = [...space.querySelectorAll('img')], x = () => +getComputedStyle(space).getPropertyValue('--split');
    space.scrollIntoView({ block: 'center', behavior: 'instant' });
    await Promise.all(photos.map(p => p.decode()));
    const r = space.getBoundingClientRect(), wait = ms => new Promise(r => setTimeout(r, ms));
    space.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: r.left + r.width * .25, clientY: r.top + 50 }));
    await wait(500);
    const pressed = x(), range = space.querySelector('input');
    range.value = 80;
    range.dispatchEvent(new Event('input'));
    await wait(500);
    return Math.abs(pressed - .25) < .01 && Math.abs(x() - .8) < .01 || 'the line is at ' + pressed + ', then at ' + x();
  })()`, 0],
  ['the sea since 1980 is not there', `(() => {
    const box = document.querySelector('.warming .stripes > div'), all = [...box.querySelectorAll('i')].map(i => i.getBoundingClientRect().width), out = [...document.querySelectorAll('.warming :is(b, p span)')].filter(e => { const r = e.getBoundingClientRect(), b = box.getBoundingClientRect(); return r.width && (r.left < b.left - 1 || r.right > b.right + 1); });
    return all.length > 40 && Math.min(...all) > 5 && !out.length || all.length + ' stripes; outside: ' + out.map(e => e.textContent).join(', ');
  })()`, 0],
  ['the circles of the share button lie on each other', `(async () => {
    const plus = document.querySelector('#share-plus');
    plus.click();
    await new Promise(r => setTimeout(r, 1000));
    const at = [plus, ...document.querySelectorAll('#share-opts > :not([hidden])')].map(b => b.getBoundingClientRect());
    return at.every((a, i) => at.slice(i + 1).every(b => Math.hypot(a.x - b.x, a.y - b.y) > 50)) || at.map(r => Math.round(r.x) + ' ' + Math.round(r.y)).join(', ');
  })()`, 0],
]);
await check('/', 390, []);
await check('/privacy.html', 390, [
  ['the language button does not change the page and its name', `(async () => {
    const seen = [];
    for (let i = 0; i < 2; i++) { // and back: the next checks go on in Greek
      document.querySelector('#lang').click();
      await new Promise(r => setTimeout(r, 700));
      seen.push(document.title.split(' ')[0] + ' ' + document.querySelector('h1').innerText.trim().split(' ')[0]);
    }
    return seen.join() === 'Privacy Privacy,Απόρρητο Απόρρητο' || seen.join();
  })()`, 0],
  // A browser that translates the page changes its lang: every sentence must still stand there once.
  ['a translated page shows both languages, or none', `(() => {
    const html = document.documentElement, was = html.lang, seen = to => { html.lang = to; return ['el', 'en'].filter(l => [...document.querySelectorAll('body [lang=' + l + ']')].some(e => e.checkVisibility())).join('+'); };
    const all = ['de', 'en', 'el'].map(seen).join();
    html.dataset.lang = 'en';
    const other = ['de', 'el'].map(seen).join();
    html.lang = html.dataset.lang = was;
    return all === 'el,en,el' && other === 'en,el' || all + ' ' + other;
  })()`, 0],
]);
// The charts in a part of the page: each is there, and no text runs over another one or out of its chart.
const charts = (box, n) => `(() => {
  const all = [...document.querySelectorAll('${box} svg.ch')], wrong = [];
  if (all.length !== ${n}) return all.length + ' charts, not ${n}';
  for (const svg of all) {
    const name = svg.getAttribute('class').split('-')[1], frame = svg.getBoundingClientRect(), texts = [...svg.querySelectorAll('text')].map(t => [t.textContent, t.getBoundingClientRect()]);
    if (!svg.querySelector('.mark, .gap, .pt')) wrong.push(name + ': empty');
    texts.forEach(([s, a], i) => {
      if (a.left < frame.left - 1 || a.right > frame.right + 1) wrong.push(name + ': "' + s + '" runs out');
      for (const [z, b] of texts.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 4 && b.top < a.bottom - 4) wrong.push(name + ': "' + s + '" on "' + z + '"');
    });
  }
  return wrong.join(', ') || true;
})()`;
// A pretend board of the Smart Monitoring Kit on the USB port: at the first speed it gives only noise, at the second its
// lines, in pieces. warm: somebody is holding the thermometer. all: it has six sensors, not two.
const board = `const wait = async (what, s) => { for (let i = 0; i < s * 10; i++) { if (what()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
    let speed, timer, stream, n = 0, line = []; // line: what is still to come of it
    const next = () => { if (!line.length) line = port.warm ? ['temp:' + n++ % 20 + '\\n'] : port.all ? ['temp:18.4 ph:8.05 salt:38.5 ', 'turb:10\\r\\nlight:6', '3 sound:20\\r\\n'] : ['temp:18', '.4 ph:8.0', '5\\r\\n']; return line.shift(); };
    const port = {
      getInfo: () => ({}),
      open: async o => { speed = o.baudRate; port.isOpen = true; },
      close: async () => { port.isOpen = false; },
      get readable() {
        return stream ??= new ReadableStream({
          start(to) { timer = setInterval(() => to.enqueue(new TextEncoder().encode(speed !== 115200 ? '\\u0001x~\\n' : next())), 40); },
          cancel() { clearInterval(timer); [stream, line] = [null, []]; },
        });
      },
    };`;
const app = [
  [null, "(() => { const read = api.embed; window.first = !!document.querySelector('#welcome-demo'); window.reads = 0; api.embed = x => { reads++; return read(x); }; document.querySelector('#welcome-demo')?.click(); })()", 4000],
  // The example begins with its numbers, the first finding too. Only then come the steps for those who begin.
  ['the example does not begin with its numbers', `(() => {
    const at = ['#tiles', '#insights li', '#guide'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top));
    return !first || at[0] > 0 && at[0] < innerHeight / 2 && at[1] < innerHeight - 90 && at[2] > at[1] + 300 || at.join();
  })()`, 0],
  // The intro and the tour come only on a first visit; the 390px run reuses the 1440px run's storage.
  [null, "document.querySelector('.tab[data-tab=ai]').click()", 500],
  ['the example has no answers from the AI', until("document.querySelectorAll('#ai-grid .verdict').length >= 8"), 0],
  ['the AI reads photos that it knows', "reads === (first ? 1 : 0) || reads + ' times'", 0], // the one: it gets ready for the visitor's own
  ['the AI does not see in the example what demo/read.json says (npm run read-example)', `(async () => {
    for (const [name, emb] of Object.entries(await (await fetch('demo/read.json')).json())) {
      const like = (await api.embed(await (await fetch('demo/' + name + '.jpg')).blob())).reduce((n, x, i) => n + x * emb[i], 0);
      if (like < .99) return name + ' ' + like;
    }
    return true;
  })()`, 0],
  ['the tour did not start after the intro', "!document.querySelector('#welcome-demo') || document.querySelector('#tour').open", 0],
  [null, "document.querySelector('#welcome-demo') && document.querySelector('#tour-next').click()", 500],
  ['the tour did not move on', "!document.querySelector('#welcome-demo') || document.querySelector('#tour-card .kicker').textContent.startsWith('2')", 0],
  [null, "document.querySelector('#tour').open && document.querySelector('#tour-end').click()", 400],
  // What the AI sees: a dot for every spot, the reasons in words, and a correction that shows on the card too.
  [null, "document.querySelector('[data-filter=all]').click(), document.querySelector('#ai-grid .why-btn').click()", 0],
  ['the AI does not say where it sees litter', until("document.querySelector('.see-bar') && document.querySelectorAll('.see-dots .on').length === document.querySelectorAll('.see-dots i').length"), 0],
  ['the AI gives no reasons', "document.querySelectorAll('.why-list li').length === 3", 0],
  ['a correction in the big view does not reach the photo', "(() => { const label = () => document.querySelectorAll('#ai-grid .bar.active').length, before = label(); document.querySelector('#why .bar').click(); const after = label(); document.querySelector('#why .bar').click(); return Math.abs(after - before) === 1 && label() === before; })()", 0],
  [null, "document.querySelector('#why').close()", 300],
  // "You or the AI?": ten different photos, one wrong answer, what the AI saw in one of them, and the result.
  [null, "document.querySelector('#duel-open').click()", 0],
  ['"You or the AI?" does not count right', `(async () => {
    const $ = s => document.querySelector(s), pause = ms => new Promise(r => setTimeout(r, ms)), photos = await (await fetch('duel/photos.json')).json(), seen = new Set();
    for (let i = 0; i < 50 && !$('#duel .quiz-opt'); i++) await pause(100);
    let ai = 0, why = 0;
    for (let i = 0; i < 10; i++) {
      const photo = photos.find(p => $('.duel-photo img').src.endsWith(p.id + '.webp')), keys = [...document.querySelectorAll('#duel .quiz-opt')].map(b => b.dataset.k);
      seen.add(photo.id);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: String((keys.indexOf(photo.is) + (i === 3)) % 4 + 1), bubbles: true }));
      ai += !!$('#duel .right .ai');
      if (i === 5) { $('#duel .why-btn').click(); await pause(300); why = document.querySelectorAll('#why .why-list li').length; $('#why').close(); }
      $('#duel [data-next]').click();
    }
    const says = [...document.querySelectorAll('#duel .duel-end .duel-score em')].map(e => e.textContent).join();
    return says === '9,' + ai && seen.size === 10 && why === 3 && document.querySelectorAll('.duel-all li').length === 10 || [says, ai, seen.size, why].join(' | ');
  })()`, 0],
  ['the AI does not see in the photos of "You or the AI?" what src/duel/photos.json says (node scripts/duel.mjs)', `(async () => {
    for (const { id, emb } of (await (await fetch('duel/photos.json')).json()).filter((p, i) => i % 5 === 0)) {
      const like = (await api.embed(await (await fetch('duel/' + id + '.webp')).blob())).reduce((n, x, i) => n + x * emb[i], 0);
      if (like < .99) return id + ' ' + like;
    }
    return true;
  })()`, 0],
  [null, "document.querySelector('#duel').close()", 300],
  // The live camera: it answers, learns what it is told, and a photo taken there ends up in a visit.
  [null, "document.querySelector('#live-open').click()", 0],
  ['the live camera does not answer', until("!document.querySelector('#live').classList.contains('waiting') && document.querySelector('#live-name').textContent"), 0],
  ['the camera does not go on after its cable came out', `(async () => {
    const devices = navigator.mediaDevices, video = document.querySelector('#live-video'), was = video.srcObject, note = document.querySelector('#live-note');
    devices.getUserMedia = async () => { throw new DOMException('', 'NotFoundError'); };
    was.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    await new Promise(r => setTimeout(r, 300));
    const said = note.textContent;
    delete devices.getUserMedia; // the real one is there again
    devices.dispatchEvent(new Event('devicechange'));
    for (let i = 0; i < 100 && !(video.srcObject !== was && video.srcObject.active); i++) await new Promise(r => setTimeout(r, 100));
    return said.length > 10 && !note.textContent && video.srcObject !== was && !was.active || [said, note.textContent, video.srcObject === was, was.active].join(' | ');
  })()`, 0],
  ['the camera does not answer after its cable came out', until("!document.querySelector('#live').classList.contains('waiting') && document.querySelector('#live-name').textContent"), 0],
  // It says what it was told at once, and still says so a second later. A few tries: a camera needs a moment for a steady picture.
  ['the AI does not learn from the live camera', `(async () => {
    const bars = [...document.querySelectorAll('#live-bars button')], other = bars.find(b => !b.classList.contains('active')), knows = () => other.classList.contains('active');
    for (let i = 0; i < 8; i++) {
      other.click();
      if (!knows()) return false;
      await new Promise(r => setTimeout(r, 1000));
      if (knows()) return true;
    }
    return false;
  })()`, 0],
  [null, "document.querySelector('#live-shoot').click()", 500],
  [null, "document.querySelector('#live-done').click()", 1500],
  ['a photo from the live camera did not reach a visit', "document.querySelector('#obs-dialog').open && document.querySelectorAll('#obs-dialog .photo').length === 1", 0],
  ['the camera stays on', "!document.querySelector('#live-video').srcObject", 0],
  [null, "document.querySelector('#obs-cancel')?.click()", 500],
  [null, "document.querySelector('#ask').open && document.querySelector('#ask-ok').click()", 500],
  // The presentation: every slide has a title and its pictures, fits the screen, and the AI reads a photo in it.
  [null, "document.querySelector('[data-tab=dashboard]').click(), document.querySelector('#present-open').click()", 0],
  ['the presentation does not open', until("document.querySelector('#present[open] .ps-title')"), 0],
  ['a slide of the presentation is broken', `(async () => {
    const at = () => document.querySelector('#present-at').textContent.split(' / ').map(Number), wrong = [], seen = [];
    for (let i = 1, n = at()[1]; i <= n; i++) {
      const slide = document.querySelector('#present .ps');
      seen.push(slide.className);
      for (const [which, what] of [['.ps-see', '.see-bar'], ['.ps-twin', '.twin-view canvas']]) if (slide.matches(which)) for (let j = 0; j < 100 && !slide.querySelector(what); j++) await new Promise(r => setTimeout(r, 300));
      slide.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch {} }); // the waves never end
      await Promise.all([...slide.querySelectorAll('img')].map(img => img.decode().catch(() => wrong.push(i + ': picture ' + img.src))));
      if (at()[0] !== i || !slide.querySelector('h1, h2')?.textContent.trim()) wrong.push(i + ': no title');
      if (slide.scrollWidth > slide.clientWidth + 1 || (innerWidth > 1000 && slide.scrollHeight > slide.clientHeight + 1)) wrong.push(i + ': does not fit');
      if (slide.matches('.ps-see') && !slide.querySelector('.see-bar')) wrong.push(i + ': the AI does not read the photo');
      if (slide.matches('.ps-twin') && !slide.querySelector('.twin-view canvas')) wrong.push(i + ': no digital twin');
      if (i < n) document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    }
    for (const what of ['ps-warm', 'ps-space', 'ps-plan', 'ps-ways']) if (!seen.some(c => c.includes(what))) wrong.push('no ' + what);
    return wrong.join(', ') || !!document.querySelector('#present .ps-qr svg');
  })()`, 0],
  // In a window that is wider than a slide (without the full screen, or a phone held sideways) it stands in the middle, whole.
  [null, async ({ send, js, expect }) => {
    const [own, high] = await js('[innerWidth, innerHeight]'), size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    for (const [width, height] of [[1280, 593], [932, 430]]) {
      await size(width, height);
      await expect(`a slide does not fit in a low window (${width}x${height})`, `(async () => {
        const go = key => document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })), wrong = [];
        go('Home');
        for (let was = '', now; (now = document.querySelector('#present-at').textContent) !== was; was = now, go('ArrowRight')) {
          const slide = document.querySelector('#present .ps');
          slide.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch {} });
          if (slide.scrollHeight > slide.clientHeight + 1 || slide.scrollWidth > slide.clientWidth + 1) wrong.push(now);
        }
        return wrong.join(', ') || true;
      })()`);
    }
    await size(320, 568);
    await expect('the buttons of the presentation do not fit on the narrowest phone', "(r => r.left >= 0 && r.right <= innerWidth || `from ${r.left} to ${r.right}`)(document.querySelector('.ps-bar').getBoundingClientRect())");
    await size(own, high);
  }, 300],
  // The number of the slide opens the list of all of them: its rows lead there, the keys move in it, and Esc closes only the list.
  ['the list of all slides does not lead to them', `(async () => {
    const $ = s => document.querySelector(s), wrong = [], n = +$('#present-at').textContent.split(' / ')[1];
    const key = k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    $('#present-at').click();
    const rows = [...document.querySelectorAll('#present-list button')];
    if (rows.length !== n || new Set(rows.map(b => b.textContent.slice(2))).size !== n || rows.some(b => b.textContent.length < 6)) wrong.push('its names: ' + rows.map(b => b.textContent).join(' | '));
    if (document.activeElement !== rows[n - 1]) wrong.push('it does not say where we are');
    key('ArrowDown');
    if (document.activeElement !== rows[0]) wrong.push('the keys do not move in it');
    rows[5].click();
    if (!$('#present-list').hidden || !$('#present-at').textContent.startsWith('6 ')) wrong.push('it does not lead to slide 6');
    if (!document.activeElement.matches('#present .ps[aria-label]')) wrong.push('a screen reader is not told which slide has come');
    $('#present-at').click();
    key('Escape');
    if (!$('#present-list').hidden || !$('#present').open) wrong.push('Esc does more than close it');
    return wrong.join(', ') || true;
  })()`, 0],
  // For a bright room: L (also with Greek letters on) and its button change the look, and the slide stays. A phone's own bar goes with it.
  ['L or its button does not change the look of the slides', `(() => {
    const $ = s => document.querySelector(s), seen = [], look = () => seen.push(document.documentElement.dataset.theme + { '#f6f8fb': 'light', '#0e141b': 'dark' }[$('meta[name=theme-color]').content]), had = localStorage.theme, at = $('#present-at').textContent;
    look();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'λ', code: 'KeyL', bubbles: true, cancelable: true }));
    look();
    $('#present-look').click();
    look();
    if (!had) delete localStorage.theme;
    return new Set(seen).size === 2 && seen.every(s => /^(light|dark)\\1$/.test(s)) && seen[0] === seen[2] && $('#present-at').textContent === at && !document.activeElement.closest('.ps-bar') || [...seen, at, $('#present-at').textContent].join();
  })()`, 0],
  // The camera of slide 5: "next" on a clicker closes it and goes on.
  [null, "document.querySelector('#present-at').click(), document.querySelectorAll('#present-list button')[4].click(), document.querySelector('#present .ps-live [data-main]').click()", 0],
  ['the camera does not open in the presentation', until("document.querySelector('#live[open] #live-video').srcObject"), 0],
  ['a clicker does not go on from the open camera', `(() => {
    document.querySelector('#live-close').dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    return !document.querySelector('#live').open && document.querySelector('#present').open && document.querySelector('#present-at').textContent.startsWith('6 ');
  })()`, 0],
  // Two fingers sideways on a trackpad: one slide, however long it rolls on, and never the browser's "back".
  ['a swipe on a trackpad does not turn one page', `(async () => {
    const at = () => parseInt(document.querySelector('#present-at').textContent), was = at(), said = [];
    const swipe = by => { for (let i = 0; i < 9; i++) said.push(document.querySelector('#present-stage').firstElementChild.dispatchEvent(new WheelEvent('wheel', { deltaX: by, deltaY: 3, bubbles: true, cancelable: true }))); return at(); };
    const there = swipe(25);
    await new Promise(r => setTimeout(r, 400));
    const back = swipe(-25), kept = getComputedStyle(document.documentElement).overscrollBehaviorX;
    return there === was + 1 && back === was && !said.includes(true) && kept === 'none' || [was, there, back, said, kept].join(', ');
  })()`, 0],
  // A finger that goes sideways turns the slide, on an upright phone too. Two enlarge it, and then one only moves the view.
  [null, async ({ send, js, expect }) => {
    if (!await js("matchMedia('(pointer: coarse)').matches")) return;
    await js('Element.prototype.requestFullscreen = async () => {}, 1'); // a real press would bring it: once back from there, a finger scrolls nothing in this browser without a window
    const seen = [], look = async () => seen.push(await js("parseInt(document.querySelector('#present-at').textContent) + (document.documentElement.classList.contains('closer') ? ' closer' : '')"));
    const fingers = async (...ways) => { // each from x to x
      for (let i = 0; i <= 10; i++) await send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: ways.map(([from, to], id) => ({ x: from + (to - from) * i / 10, y: 330, id })) }), await sleep(16);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(900);
      await look();
    };
    await look();
    await fingers([300, 110]);
    await fingers([90, 280]);
    await fingers([170, 60], [220, 330]);
    await fingers([250, 130]);
    await fingers([20, 170], [370, 220]);
    const at = +seen[0];
    await expect('fingers do not turn or enlarge a slide', JSON.stringify(seen.join() === [at, at + 1, at, at + ' closer', at + ' closer', at].join() || seen.join(', ')));
  }, 0],
  // The browser's "back", by a wrong press in the middle of the show: the slide before.
  [null, async tab => {
    const at = () => tab.js("document.querySelector('#present').open && parseInt(document.querySelector('#present-at').textContent)"), was = await at();
    await back(tab);
    const now = await at();
    await tab.expect('"back" does not turn the presentation one slide back', JSON.stringify(was > 1 && now === was - 1 || `from ${was} to ${now}`));
  }, 0],
  // In Windows' contrast themes: the slides stay as they are, what is chosen is marked, and what speaks with its colour keeps it.
  [null, async ({ send, expect }) => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    await expect('a contrast theme takes something away', `(() => {
      const wrong = [], look = (s, what) => [...document.querySelectorAll(s)].map(e => getComputedStyle(e)[what].replace(/^rgba\\((.*), 0\\)$/, 'rgb($1)')); // see-through: the theme's background
      if (look('#present', 'backgroundImage')[0] === 'none') wrong.push('the background of the slides');
      if (new Set(look('#insights .dot', 'backgroundColor')).size < 2) wrong.push('the colours of the dots');
      const [tab] = look('.tab.active', 'backgroundColor'), [other] = look('.tab:not(.active)', 'backgroundColor');
      if (tab === other || tab === look('.tab.active', 'color')[0]) wrong.push('which page is open');
      if (look('.map-switch .active', 'backgroundColor')[0] === look('.map-switch button:not(.active)', 'backgroundColor')[0]) wrong.push('which map is chosen');
      return wrong.join(', ') || true;
    })()`, 0);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: '' }] });
  }, 0],
  // As a PDF: a page for every slide but the camera's, and nothing on it cut off (the photos from space are, by their frames).
  // By itself: the next slide comes.
  [null, "window.print = () => { window.printed = document.title; }, document.querySelector('#present-pdf').click()", 0],
  ['the slides do not get ready for paper', until('window.printed'), 0],
  [null, async ({ send, js, expect }) => {
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await sleep(300);
    await expect('a slide does not fit on its page', `[...document.querySelectorAll('#slides .ps')].flatMap((s, i) => { const b = s.getBoundingClientRect();
      return [...s.querySelectorAll('h1, h2, p, li, figcaption, svg, img, canvas')].some(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.ps-sea, .space-pic') && (r.bottom > b.bottom + 1 || r.top < b.top - 1 || r.right > b.right + 1); }) ? [i + 1] : []; }).join(', ') || true`);
    await send('Emulation.setEmulatedMedia', { media: '' });
    const { result } = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true }), slides = await js("+document.querySelector('#present-at').textContent.split(' / ')[1]");
    const pages = Buffer.from(result.data, 'base64').toString('latin1').match(/\/Type\s*\/Page\b/g).length;
    if (pages !== slides - 1) failures.push(`the PDF of the ${slides} slides has ${pages} pages`);
  }, 0],
  [null, "document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })), document.querySelector('#present-auto').click()", 0],
  ['the slides do not change by themselves', until("document.querySelector('#present-at').textContent.startsWith('2 ')"), 0],
  // Its slide about the kit: the button connects the board, then the keys still move the slides, and the next slide lets go of
  // its port. Back on it, the board connects by itself: it was allowed before.
  ['the kit is not live on its slide', `(async () => {
    ${board}
    const slide = () => document.querySelector('#present .ps-kit'), go = key => document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    const live = async () => await wait(() => slide().querySelectorAll('.tile .i').length === 2, 20) && [...slide().querySelectorAll('.tile b')].map(b => parseFloat(b.innerText.replace(',', '.'))).join(' ') === '18.4 8.05';
    port.getInfo = () => ({ usbVendorId: 0x0d28 });
    Object.assign(window, { kit: { port, slide, live, wait } });
    navigator.serial.requestPort = async () => port;
    document.querySelector('#present-auto').click();
    go('Home');
    for (let i = 0; i < 12 && !slide(); i++) go('ArrowRight');
    slide().querySelector('[data-way=usb]').focus();
    document.activeElement.click();
    return await live() || slide().innerText;
  })()`, 0],
  [null, tab => press(tab, 'ArrowRight', 39), 0],
  ['the keys do not move the slides any more once the kit is connected', "!kit.slide()", 0],
  ['the next slide does not let go of the kit', "kit.wait(() => !kit.port.isOpen, 5)", 0],
  [null, tab => tab.js("navigator.serial.getPorts = async () => [kit.port]").then(() => press(tab, 'ArrowLeft', 37)), 0],
  ['a kit that was allowed before does not connect by itself', "kit.live()", 0],
  ['six sensors do not fit on their slide', `(async () => {
    kit.port.all = true;
    const s = kit.slide(), page = s.getBoundingClientRect(), tiles = () => [...s.querySelectorAll('.tile')];
    if (!await kit.wait(() => tiles().length === 6 && s.querySelectorAll('.tile .i').length === 4, 10)) return s.innerText; // light and sound never settle
    const out = [...tiles(), ...s.querySelectorAll('.tile *, p, button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.bottom > page.bottom + 1 || r.right > page.right + 1 || r.left < page.left - 1); });
    const over = tiles().filter(e => e.scrollWidth > e.clientWidth + 1);
    kit.port.all = false;
    return [...out, ...over].map(e => e.innerText || e.tagName).join(', ') || true;
  })()`, 0],
  // By itself the slide goes on after 5 seconds, but not while a number moves: somebody is warming the sensor in the hand.
  ['the slides leave somebody who is holding the sensor', `(async () => {
    kit.port.warm = true;
    document.querySelector('#present-auto').click();
    await new Promise(r => setTimeout(r, 7000));
    kit.port.warm = false;
    return !!kit.slide() && await kit.wait(() => !kit.slide(), 12);
  })()`, 0],
  [null, "(delete navigator.serial.getPorts, delete navigator.serial.requestPort)", 0],
  [null, "document.querySelector('#present-close').click()", 600],
  ['the presentation does not end', "!document.querySelector('#present').open && !document.fullscreenElement && !document.querySelector('#present .ps')", 0],
  // "Ready to present?" tries everything here: the AI answers, the pretend camera opens, and nothing is left waiting.
  [null, "document.querySelector('.tab[data-tab=data]').click(), document.querySelector('#check-go').click()", 500],
  ['what a jury may ask is not all there, or not open on paper', `(() => {
    dispatchEvent(new Event('beforeprint'));
    const all = [...document.querySelectorAll('#asked details')], says = d => d.querySelector('p').textContent, fine = d => d.open && says(d).length > 60 && !/[{}]|NaN|undefined/.test(d.textContent);
    return all.length === 21 && all.every(fine) && /\\d.*\\d/.test(says(all[0])) || all.length + ': ' + all.filter(d => !fine(d)).map(d => d.textContent).join(' / ');
  })()`, 0],
  [null, async ({ send, expect }) => {
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await expect('of the Data page more than the questions gets onto paper, or its end fades out', `(() => {
      const main = getComputedStyle(document.querySelector('main')), cards = [...document.querySelectorAll('#data .card')].filter(c => c.checkVisibility());
      return main.maskImage === 'none' && cards.length === 1 && !!cards[0].querySelector('#asked') || main.maskImage + ', ' + cards.length + ' cards';
    })()`);
    await send('Emulation.setEmulatedMedia', { media: '' });
  }, 0],
  ['the check before a presentation does not get to its end', until("document.querySelectorAll('#check-list .ok, #check-list .no').length >= 6 && document.querySelectorAll('#check-list .ok').length >= 4"), 0],
  // The poster for a stand: one A3 with the result, two beaches and four more parts, none of them cut off. The next press takes it away.
  [null, "window.printed = '', window.print = () => { window.printed = document.title; }, document.querySelector('#poster-go').click()", 0],
  ['the poster does not get ready for paper', until('window.printed'), 0],
  [null, async ({ send, expect }) => {
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await sleep(300);
    await expect('the poster is not right', `(() => {
      const s = document.querySelector('.poster'), all = q => [...s.querySelectorAll(q)], box = e => e.getBoundingClientRect(), wrong = [], paper = new OffscreenCanvas(40, 26).getContext('2d');
      if (Math.abs(box(s).height / box(s).width - 1.414) > .005) wrong.push('not the shape of an A3');
      if (!s.querySelector('h2').innerText.includes('−85%') || all('.po-result figcaption b').map(b => b.textContent).join() !== '46,7' || all('.po-parts > section').length !== 4 || all('.po-problem circle').length < 60) wrong.push('not complete: ' + s.innerText);
      for (const c of all('canvas')) { paper.clearRect(0, 0, 40, 26); paper.drawImage(c, 0, 0, 40, 26); if (paper.getImageData(0, 0, 40, 26).data.filter((v, i) => i % 4 === 3 && v > 250).length < 300) wrong.push('an empty beach'); }
      if (all('canvas').length !== 2) wrong.push(all('canvas').length + ' beaches');
      for (const e of all('h1, h2, h3, p, b, li, footer, figcaption, img, canvas, .way-model, .ch, header svg:not(.ps-sea svg)')) {
        const r = box(e), b = box(e.parentElement.closest('.po-parts > section, .po-result figure, .poster'));
        if (r.width && (r.left < b.left - 1 || r.top < b.top - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 1 || (e.innerText && e.scrollWidth > e.clientWidth + 1 && e.clientWidth))) wrong.push('cut off: ' + e.tagName + ' ' + (e.innerText ?? '').slice(0, 40));
      }
      return wrong.join(', ') || true;
    })()`);
    await send('Emulation.setEmulatedMedia', { media: '' });
    const { result } = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true }), pdf = Buffer.from(result.data, 'base64').toString('latin1');
    const pages = pdf.match(/\/Type\s*\/Page\b/g).length, size = pdf.match(/MediaBox\s*\[([^\]]*)/)[1];
    if (pages !== 1 || !/^0 0 84\d\S* 119\d/.test(size)) failures.push(`the poster's PDF has ${pages} pages of ${size}`);
  }, 0],
  ['the poster stays in the page after the print', "(dispatchEvent(new Event('afterprint')), dispatchEvent(new Event('pointerdown')), !document.querySelector('.poster'))", 0],
  // A 3D Lab model: it is there, all of it once the print is done, and the slider takes layers off again.
  // Before it, where the litter comes from: the dashboard's finding leads to the beach's own ways, then those of all measured beaches.
  ['the ways from the litter to a solution are not right', `(async () => {
    const $ = s => document.querySelector(s), wrong = [], until = async (f, what) => { for (let i = 0; i < 80; i++) { if (f()) return; await new Promise(r => setTimeout(r, 100)); } wrong.push(what); };
    const strips = () => [...document.querySelectorAll('#ways .way-sand')], share = s => parseInt(s.previousElementSibling.querySelector('b').textContent), wide = s => s.getBoundingClientRect().width;
    $('.tab[data-tab=dashboard]').click();
    await until(() => $('#insights [data-go=ideas]'), 'no finding about it');
    $('#insights [data-go=ideas]')?.click();
    await until(() => $('#ideas.active #way-site')?.value.startsWith('own:') && $('#ways').getBoundingClientRect().top < 90, 'the finding does not lead to it');
    if (!strips()[0].previousElementSibling.querySelector('small')) wrong.push('nothing to compare with');
    $('#way-site').value = 'all';
    $('#way-site').dispatchEvent(new Event('change'));
    await until(() => strips().length === 5, 'not all ways');
    const [a, b] = strips(), pictures = new Image();
    if (Math.abs(wide(b) / wide(a) - share(b) / share(a)) > .04) wrong.push('the strips are not as long as their shares');
    if (Math.abs(a.children.length * 2 - share(a)) > 1) wrong.push(a.children.length + ' pictures for ' + share(a) + '%');
    pictures.src = getComputedStyle(a.firstElementChild, '::before').backgroundImage.slice(5, -2);
    await pictures.decode().catch(() => {});
    if (pictures.naturalWidth !== 960) wrong.push('no pictures');
    $('#ways [data-model=drain-filter]').click();
    await until(() => $('#model[open]')?.dataset.link === '#model-drain-filter', 'a solution does not open');
    $('#model [data-close]').click();
    return wrong.join(', ') || true;
  })()`, 500],
  [null, "document.querySelector('[data-tab=ideas]').click(), document.querySelector('[data-sub=lab]').click()", 300],
  [null, "document.querySelector('#lab-view [data-model=turtle-guard]').click()", 0],
  ['the 3D model does not appear', until("document.querySelector('#model[open] .turn.ready canvas') && document.querySelector('#model output').textContent"), 0],
  ['the 3D model is not drawn', `(async () => {
    const slide = document.querySelector('#model input'), view = document.querySelector('#model canvas'), paper = new OffscreenCanvas(200, 160).getContext('2d');
    const full = n => new Promise(done => { // how much of the picture is the model, at layer n
      slide.value = n;
      slide.dispatchEvent(new Event('input'));
      requestAnimationFrame(() => { paper.clearRect(0, 0, 200, 160); paper.drawImage(view, 0, 0, 200, 160); done(paper.getImageData(0, 0, 200, 160).data.filter((v, i) => i % 4 === 3 && v === 255).length); });
    });
    const half = await full(slide.max / 2), all = await full(slide.max);
    return (half > 300 && all > half * 1.2) || half + ' and ' + all;
  })()`, 0],
  ['the file of a 3D model cannot be downloaded', works('#model a[download]'), 0],
  ['no QR code brings the 3D model to a phone', "document.querySelectorAll('#model .on-table svg path').length === 1", 0],
  [null, "document.querySelector('#model [data-close]').click()", 500],
  // The charts on the dashboard and next to the result, and the printed report made of them.
  ['a chart on the dashboard is wrong', charts('#charts', 5), 0],
  ['the dashboard does not show how the sea has warmed', "document.querySelectorAll('#chart-sea rect').length > 40 && /\\+1,\\d\\s°C/.test(document.querySelector('#chart-sea figcaption').textContent)", 0],
  ['the temperature chart does not say what is usual there', "!!document.querySelector('#chart-temp .band') && !document.querySelector('#chart-temp small').hidden", 0],
  [null, "document.querySelector('.tab[data-tab=compare]').click()", 800],
  ['a chart of the comparison is wrong', charts('#cmp', 1), 0],
  ['the report is not complete', `new Promise(done => {
    window.print = () => { const r = document.querySelector('#report'); done(!!r.querySelector('.outcome .o-num') && r.querySelectorAll('.pair img').length === 2 && r.querySelectorAll('svg.ch').length === 5 && r.querySelectorAll('tbody tr').length === 5); dispatchEvent(new Event('afterprint')); };
    document.querySelector('#cmp-report').click();
    setTimeout(() => done('nothing to print'), 9000);
  })`, 0],
  // The same result as a picture to share: whole, with the photos on it, and ready to be saved.
  [null, "document.querySelector('#cmp-card').click()", 0],
  ['the picture to share did not come', until("document.querySelector('#card[open] img')?.naturalHeight === 1350"), 0],
  ['the picture to share is not right', `(() => {
    const img = document.querySelector('#card img'), g = Object.assign(document.createElement('canvas'), { width: 54, height: 18 }).getContext('2d'), colours = new Set();
    g.drawImage(img, 60, 350, 960, 360, 0, 0, 54, 18); // where the two photos are
    g.getImageData(0, 0, 54, 18).data.forEach((v, i, all) => i % 4 || colours.add(all.slice(i, i + 3).map(c => c >> 4).join()));
    return (colours.size > 60 && img.alt.includes('−85%') && document.querySelector('#card a').download === 'blueguardian-symphonia-bay.jpg') || colours.size + ' colours, ' + img.alt;
  })()`, 0],
  ['the picture to share cannot be saved', works('#card a[download]'), 0],
  [null, "document.querySelector('#card [data-close]').click()", 500],
  // The Digital Twin: the beach is drawn, the litter on it follows the visits, a kind can stand out, and a printer gets a picture.
  [null, "document.querySelector('#cmp-twin').click()", 0],
  ['the digital twin does not appear', until("document.querySelector('.page.active .twin-view canvas') && document.querySelector('.twin-facts .card')"), 0],
  ['the digital twin is not right', `(async () => {
    const wait = s => new Promise(r => setTimeout(r, s * 1000)), $ = s => document.querySelector('#twin ' + s), all = s => [...document.querySelectorAll('#twin ' + s)], wrong = [];
    const paper = new OffscreenCanvas(240, 160).getContext('2d', { willReadFrequently: true });
    const read = from => { paper.clearRect(0, 0, 240, 160); paper.drawImage(from, 0, 0, 240, 160); return paper.getImageData(0, 0, 240, 160).data; };
    const look = () => { dispatchEvent(new Event('beforeprint')); return read($('.twin-paper')); }, other = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 60), 0);
    const visit = async (i, number, kinds) => {
      $('[data-visit="' + i + '"]').click();
      await wait(6); // the pieces fly
      if ($('.twin-num b').textContent !== number || all('[data-kind]').length !== kinds) wrong.push('visit ' + i + ': ' + $('.twin-num').innerText + ', ' + all('[data-kind]').length + ' kinds');
      return look();
    };
    $('.twin-view canvas').dispatchEvent(new KeyboardEvent('keydown', { key: '-', bubbles: true })); // now it stands still
    const full = data => data.filter((v, i) => i % 4 === 3 && v === 255).length > 8000;
    let drawn = false; // on the screen itself a picture can be read only in the moment it is drawn
    for (let i = 0; i < 100 && !drawn; i++) await new Promise(r => {
      $('.twin-view canvas').dispatchEvent(new PointerEvent('pointercancel')); // wakes it: on a slow computer it draws only now and then, and then after our look
      requestAnimationFrame(() => { drawn = full(read($('.twin-view canvas'))); r(); });
    });
    if (!drawn) wrong.push('it is empty');
    const before = await visit(2, '46', 7), waves = other(before, look()), after = await visit(4, '7', 3);
    if (!full(before) || !full(after)) wrong.push('nothing for the printer');
    if (other(before, after) < waves * 1.5 + 300) wrong.push('the litter stays: ' + other(before, after) + ', the waves alone ' + waves);
    const chips = all('.twin-chip').map(c => c.getBoundingClientRect()), frame = $('.twin-view').getBoundingClientRect();
    if (chips.some(c => !c.width || c.left < frame.left || c.right > frame.right || c.top < frame.top || c.bottom > frame.bottom)) wrong.push('a label is outside the picture');
    for (const img of all('.twin-kinds img')) { await img.decode(); if (!read(img).some((v, i) => i % 4 === 3 && v)) wrong.push('an empty little picture'); }
    $('[data-kind]').click();
    if ($('[data-kind]').getAttribute('aria-pressed') !== 'true') wrong.push('no kind stands out');
    $('#twin-site').value = [...$('#twin-site').options].at(-1).value;
    $('#twin-site').dispatchEvent(new Event('change'));
    await wait(1.5);
    if (!($('.twin-num b').textContent.length && $('.twin-facts').innerText.includes('EMODnet'))) wrong.push('no beach of the common map');
    return wrong.join(', ') || true;
  })()`, 0],
  // From the beach up to the satellite (pressed left of its chip), where the line between the two photos moves, on to another beach, and down again.
  ['the view from space is not right', `(async () => {
    const $ = s => document.querySelector('#twin ' + s), wrong = [], until = async (f, what) => { for (let i = 0; i < 80; i++) { if (f()) return; await new Promise(r => setTimeout(r, 100)); } wrong.push(what); };
    const photos = () => [...document.querySelectorAll('#twin .space img')], x = () => +getComputedStyle($('.space')).getPropertyValue('--split');
    const canvas = $('.twin-view canvas'), chip = $('.twin-chip[data-at=sky]').getBoundingClientRect(), y = chip.top + chip.height / 2;
    const mouse = (kind, on, x) => on.dispatchEvent(new PointerEvent(kind, { clientX: x, clientY: y, bubbles: true }));
    let far = chip.left;
    for (let i = 0; i < 60 && canvas.style.cursor !== 'pointer'; i++) mouse('pointermove', canvas, far -= 3);
    if ($('.twin-tip').hidden) wrong.push('the satellite is not found');
    mouse('pointerdown', $('.twin-view'), far);
    mouse('pointerup', canvas, far);
    await until(() => $('.twin-view.up'), 'it does not go up');
    if (photos().length !== 2 || photos().some(p => p.naturalWidth < 700) || photos()[0].src === photos()[1].src) wrong.push('photos: ' + photos().map(p => p.src + ' ' + p.naturalWidth));
    if (!$('.twin-facts').innerText.includes('Sentinel')) wrong.push('no word about the photos');
    const r = $('.space').getBoundingClientRect(), spot = $('.space-spot').getBoundingClientRect();
    if (spot.left < r.left || spot.left > r.right || spot.top < r.top || spot.top > r.bottom) wrong.push('the beach is outside the picture');
    $('.space').dispatchEvent(new MouseEvent('click', { detail: 1, clientX: r.left + r.width * .3, clientY: r.top + 90 }));
    await until(() => Math.abs(x() - .3) < .01, 'the line does not come');
    $('.space input').value = 90;
    $('.space input').dispatchEvent(new Event('input'));
    await until(() => Math.abs(x() - .9) < .01, 'the line does not move');
    const sel = $('#twin-site'), first = photos()[0].src;
    sel.value = [...sel.options].at(-3).value;
    sel.dispatchEvent(new Event('change'));
    await until(() => $('.twin-view.up') && photos()[0]?.src !== first && photos()[0]?.naturalWidth, 'the next beach is not seen from space');
    $('[data-visit]').click();
    await until(() => !$('.twin-view.up') && !$('.twin-view.flying') && $('.twin-view canvas').clientWidth, 'it does not come down');
    if (!$('.twin-facts').innerText.includes('EMODnet')) wrong.push('no facts about the visit');
    return wrong.join(', ') || true;
  })()`, 0],
  [null, async ({ send, expect }) => { // on paper it stands there at once, without fading in
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await expect('the digital twin is not on paper', "(() => { dispatchEvent(new Event('beforeprint')); const s = getComputedStyle(document.querySelector('.twin-paper')); return s.display === 'block' && s.opacity === '1' || s.display + ', opacity ' + s.opacity; })()");
    await send('Emulation.setEmulatedMedia', { media: '' });
  }, 0],
  // The year ahead, from the finding on the dashboard: the slider says how often it is cleaned; the words, the chart and the beach follow.
  [null, "document.querySelector('.tab[data-tab=dashboard]').click()", 700],
  [null, "document.querySelector('#insights [data-go=twin]').click()", 0],
  ['the finding does not lead to the year ahead', until("document.querySelector('.page.active .twin-plan .plan-chart svg') && document.querySelector('.twin-days .soon[aria-pressed=true]')"), 0],
  ['the year ahead is not right', `(async () => {
    const $ = s => document.querySelector('#twin ' + s), wrong = [], wait = s => new Promise(r => setTimeout(r, s * 1000)), slider = $('.twin-plan input');
    const says = () => [$('.twin-num b').textContent, $('.twin-eu').classList.contains('good') ? 'good' : 'bad', $('.plan-says').classList.contains('good') ? 'good' : 'bad', $('.plan-says b').textContent].join(' ');
    const move = v => { slider.value = v; slider.dispatchEvent(new Event('input', { bubbles: true })); return says(); };
    const sand = () => { dispatchEvent(new Event('beforeprint')); return $('.twin-paper').getContext('2d').getImageData(0, 0, 1600, 900).data; };
    if (!/^20 good good .*9/.test(says())) wrong.push('enough: ' + says());
    await wait(4);
    const clean = sand();
    if (!/^10[4-7] bad bad /.test(move(26))) wrong.push('never: ' + says()); // it depends on the hour, and on summer time between two counts
    if ($('.plan-chart').querySelectorAll('.none').length || !$('.plan-chart .over')) wrong.push('the chart does not follow');
    await wait(4);
    const full = sand(), other = clean.reduce((n, v, i) => n + (Math.abs(v - full[i]) > 60), 0);
    if (other < 9000) wrong.push('the beach does not follow: ' + other);
    if (!/^4 good good /.test(move(0))) wrong.push('every week: ' + says());
    $('[data-enough]').click();
    if (!/^20 good good .*9/.test(says()) || !$('[data-enough]').hidden) wrong.push('back to enough: ' + says());
    let file;
    const make = URL.createObjectURL;
    URL.createObjectURL = b => { file = b; return make.call(URL, b); };
    $('[data-calendar]').click();
    URL.createObjectURL = make;
    if (!(await file?.text())?.includes('RRULE:FREQ=WEEKLY;INTERVAL=9;') || file.type !== 'text/calendar') wrong.push('the calendar');
    $('[data-visit="4"]').click();
    if ($('.twin-plan') || $('.twin-num b').textContent.length > 3 || !$('.twin-facts .card')) wrong.push('it does not come back to the visits');
    return wrong.join(', ') || true;
  })()`, 0],
  // A visit's form says what the thermometer will probably show there.
  [null, "document.querySelector('.tab[data-tab=observations]').click()", 700],
  [null, "document.querySelector('#obs-list .obs').click()", 300],
  ['the form does not know how warm the sea usually is there', "/\\d.*Copernicus/.test(document.querySelector('#temp-help').textContent) || document.querySelector('#temp-help').textContent", 0],
  [null, "document.querySelector('#obs-cancel').click()", 400],
  // The Smart Monitoring Kit: the numbers of the board must reach the visit, and closing the window must let go of its port.
  ['the readings of the kit do not reach the visit', `(async () => {
    ${board}
    port.all = true;
    navigator.serial.requestPort = async () => port;
    const form = document.querySelector('#obs-form'), kit = document.querySelector('#kit'), use = () => kit.querySelector('[data-use]');
    document.querySelector('#new-obs').click();
    document.querySelector('#obs-kit').click();
    kit.querySelector('[data-way=usb]').click();
    if (!await wait(() => use() && !use().hidden && kit.querySelectorAll('.tile .i').length === 6, 20)) return 'no steady numbers: ' + kit.innerText;
    kit.querySelector('summary').click();
    if (!kit.querySelector('details').open) return 'the program for the board does not open';
    use().click();
    if (!await wait(() => !port.isOpen, 5)) return 'the port stayed open';
    const got = [...form.querySelectorAll('.form [type=number][min]:not([name^=it_], [name=litter])')].map(i => i.value).join(' ');
    return got === '18.4 8.05 38.5 10 63 20' && document.querySelector('#obs-more').open || got;
  })()`, 0],
  ['Save says nothing about a wrong number in a closed fold', `(async () => {
    const form = document.querySelector('#obs-form'), fold = document.querySelector('#obs-items');
    form.site.value = 'Kit Beach';
    form.it_caps.value = 2.5;
    fold.open = false;
    form.querySelector('[type=submit]').click();
    await new Promise(r => setTimeout(r, 900));
    if (!fold.open || document.activeElement !== form.it_caps) return false;
    form.it_caps.value = '';
    form.querySelector('[type=submit]').click();
    return true;
  })()`, 900],
  ['the readings of the kit are not in the saved visit', "/18[,.]4\\s°C.*8[,.]05.*38[,.]5\\s‰.*10%.*63%.*20%/s.test([...document.querySelectorAll('#obs-list .obs')].find(o => o.innerText.includes('Kit Beach'))?.innerText) || document.querySelector('#obs-list').innerText", 0],
  [null, "[...document.querySelectorAll('#obs-list .obs')].find(o => o.innerText.includes('Kit Beach')).click()", 300],
  [null, "document.querySelector('#obs-delete').click(), document.querySelector('#ask-ok').click()", 600],
  ['counting with pictures', `(async () => {
    const fields = document.querySelector('#obs-form').elements, count = document.querySelector('#count'), pause = ms => new Promise(r => setTimeout(r, ms));
    const press = (kind, times) => { for (let i = 0; i < times; i++) count.querySelector('[data-k=' + kind + ']').click(); }, undo = () => count.querySelector('.count-undo').click(), sum = () => count.querySelector('.count-sum').innerText;
    document.querySelector('#new-obs').click();
    fields.site.value = 'Count Beach';
    fields.litter.value = 46;
    document.querySelector('#obs-count').click();
    const kinds = [...count.querySelectorAll('.count-one')], dumb = kinds.filter(b => !b.innerText.trim() || /^ct_|^it_/.test(b.innerText + b.title));
    if (kinds.length !== 19 || dumb.length) return kinds.length + ' kinds, without a name: ' + dumb.length;
    if (!count.querySelector('.count-undo').disabled) return 'there is something to undo before anything was counted';
    press('caps', 1), undo();
    if (fields.litter.value !== '46' || fields.litter.readOnly) return 'the total that was typed is lost: ' + fields.litter.value;
    press('butts', 14), press('caps', 6);
    const clean = count.querySelector('.good') && sum();
    press('cans', 2), undo();
    if (!clean || !count.querySelector('.warm') || !/^21 /.test(sum().replace(/\\s+/g, ' '))) return 'the total: ' + clean + ', then ' + sum();
    if (document.querySelector('.count-grid').scrollWidth > document.querySelector('.count-grid').clientWidth) return 'the pictures are wider than the window';
    count.querySelector('[data-close]').click();
    await pause(500);
    if (count.open || !document.querySelector('#obs-items').open || fields.litter.value !== '21') return 'the form after it: ' + fields.litter.value;
    document.querySelector('#obs-form [type=submit]').click();
    return true;
  })()`, 900],
  ['what was counted with pictures is not in the saved visit', "/21 \\S+ .*14 .*6 .*1/s.test([...document.querySelectorAll('#obs-list .obs')].find(o => o.innerText.includes('Count Beach'))?.innerText.replace(/\\s+/g, ' ')) || document.querySelector('#obs-list').innerText", 0],
  [null, "[...document.querySelectorAll('#obs-list .obs')].find(o => o.innerText.includes('Count Beach')).click()", 300],
  [null, "document.querySelector('#obs-delete').click(), document.querySelector('#ask-ok').click()", 600],
  // Every page opens and shows something. On a phone every button of the bar has its name, and the last pages are behind "More".
  ['a page is missing', `(async () => {
    const wrong = [];
    for (const b of document.querySelectorAll('.tab[data-tab]')) {
      if (!b.getClientRects().length) document.querySelector('#more-open').click();
      if (!b.getClientRects().length || !b.innerText.trim()) wrong.push(b.dataset.tab + ': no way there');
      b.click();
      await new Promise(r => setTimeout(r, 500));
      if (document.querySelector('.page.active')?.id !== b.dataset.tab || !document.querySelector('.page.active h1').innerText) wrong.push(b.dataset.tab);
      if (document.querySelector('#more').matches(':popover-open')) wrong.push(b.dataset.tab + ': the menu stays open');
      if (document.querySelector('main').scrollTop) wrong.push(b.dataset.tab + ': opens in the middle');
      document.querySelector('main').scrollTop = 200;
    }
    return wrong.join(', ') || true;
  })()`, 0],
  ['a finger beside the open menu does not close it', `(async () => { // iPhones before iOS 18.3 do not do so by themselves
    const menu = document.querySelector('#more'), button = document.querySelector('#more-open'), finger = at => at.dispatchEvent(new Event('touchstart', { bubbles: true }));
    if (!button.getClientRects().length) return true; // no such menu on a wide screen
    button.click();
    finger(menu.querySelector('.tab')), finger(button);
    const stays = menu.matches(':popover-open');
    finger(document.querySelector('.page.active h1'));
    return stays && !menu.matches(':popover-open');
  })()`, 300],
  ['the button of the open page does not go to its top at once', `(() => {
    const main = document.querySelector('main'); let changes = 0;
    document.startViewTransition = change => { changes++; change(); return { ready: Promise.resolve() }; };
    main.scrollTop = 200;
    document.querySelector('.tab.active').click();
    delete document.startViewTransition;
    return changes === 0 && main.scrollTop === 0;
  })()`, 0],
  [null, "document.querySelector('[data-tab=community]').click()", 6000],
  ['the community list is empty', "document.querySelectorAll('#com-list .beach-card').length > 0", 0],
  // A map does not hold up whoever wants to go on: one finger scrolls the page, two move the map, and the wheel zooms only a map that the
  // mouse has moved over, not one that came under it.
  [null, async ({ send, js, expect }) => {
    const map = "document.querySelector('#com-map')";
    const look = () => js(`(() => { const box = ${map}.getBoundingClientRect(), pin = ${map}.querySelector('.pin').getBoundingClientRect();
      return { page: Math.round(document.querySelector('main').scrollTop), pin: Math.round(pin.x - box.x) + ',' + Math.round(pin.y - box.y), x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`);
    const says = (what, right, ...seen) => expect(what, JSON.stringify(right || seen.map(s => `page ${s.page}, pin ${s.pin}`).join(' -> ')));
    if (await js("matchMedia('(pointer: coarse)').matches")) {
      await js(`${map}.scrollIntoView({ block: 'center', behavior: 'instant' })`);
      await sleep(1500);
      const { x, y } = await look(), fingers = (type, ...at) => send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
      const move = async (by, ...from) => {
        for (let i = 0; i <= 10; i++) await fingers(i ? 'touchMove' : 'touchStart', ...from.map(([x, y]) => [x, y + by * i / 10])), await sleep(16);
        await fingers('touchEnd');
        await sleep(1200);
        return look();
      };
      const a = await look(), b = await move(-90, [x, y]), c = await move(60, [x - 40, b.y], [x + 40, b.y]);
      await says('one finger on a map does not scroll the page, or moves the map', b.page > a.page && b.pin === a.pin, a, b);
      await says('two fingers on a map do not move it, or scroll the page', c.page === b.page && c.pin !== b.pin, b, c);
    } else {
      const wheel = deltaY => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 800, y: 450, deltaX: 0, deltaY }), mouse = x => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: 450 });
      await js("document.querySelector('main').scrollTop = 700");
      await sleep(300);
      await mouse(790), await mouse(800);
      for (let i = 0; i < 20 && !await js("!!document.elementFromPoint(800, 450)?.closest('#com-map')"); i++) await wheel(-60), await sleep(150);
      await sleep(900);
      const a = await look();
      await wheel(-30);
      await sleep(900);
      const b = await look();
      await mouse(806), await wheel(-120);
      await sleep(1200);
      const c = await look();
      await says('the wheel does not scroll on when a map comes under the mouse', b.page < a.page && b.pin === a.pin, a, b);
      await says('the wheel does not zoom a map that the mouse has moved over', c.page === b.page && c.pin !== b.pin, b, c);
    }
    await js("document.querySelector('main').scrollTop = 0");
  }, 300],
  [null, "document.querySelector('#com-list .beach-card').click()", 800],
  ['the beach sheet did not open', "document.querySelector('#beach').open && !!document.querySelector('#beach-body .b-hero') && document.querySelectorAll('#beach-body .b-sea rect').length > 40", 0],
  [null, "document.querySelector('#beach [data-card]').click()", 0],
  ['the picture of a beach did not come', until("document.querySelector('#card[open] img')?.naturalHeight === 1350"), 0],
  [null, "document.querySelector('#card').close(); document.querySelector('#beach').close()", 300],
  // "Back" closes the window on top, and only then goes to the page before: to the place where it was left.
  [null, async tab => {
    const seen = [], look = () => tab.js("[location.hash, document.querySelector('.page.active').id, document.querySelector('dialog[open]')?.id ?? '-', document.querySelector('main').scrollTop > 150].join(' ')");
    await tab.js("document.querySelector('main').scrollTop = 200; document.querySelector('#com-list .beach-card').click()");
    await sleep(600);
    seen.push(await look());
    await back(tab);
    seen.push(await look());
    await tab.js("document.querySelector('.tab[data-tab=data]').click()");
    await sleep(900);
    seen.push(await look());
    await back(tab);
    seen.push(await look());
    const right = ['#community community beach true', '#community community - true', '#data data - false', '#community community - true'];
    await tab.expect('"back" does not close a window, or does not go to the page before', JSON.stringify(seen.join() === right.join() || seen.join(' -> ')));
    const { result: { entries } } = await tab.send('Page.getNavigationHistory'), titles = entries.slice(-2).map(e => e.title).join();
    const names = await tab.js("['community', 'data'].map(p => 'BlueGuardian AI · ' + document.querySelector(`.tab[data-tab=${p}] span`).textContent).join()");
    await tab.expect('the browser\'s list behind "back" does not name the pages', JSON.stringify(titles === names || titles));
    // On a phone the keyboard's own key puts the keyboard away. It must not save a visit that has only a name yet.
    if (!await tab.js("matchMedia('(pointer: coarse)').matches")) return;
    await tab.js("document.querySelector('#new-obs').click(), document.querySelector('#obs-form [name=site]').focus()");
    await tab.send('Input.insertText', { text: 'Check Key' });
    for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r' }) });
    await sleep(500);
    await tab.expect("the key of a phone's keyboard saves the visit, or leaves the keyboard open", "document.querySelector('#obs-dialog').open && document.activeElement !== document.querySelector('#obs-form [name=site]')");
    await tab.js("document.querySelector('#obs-cancel').click()");
    await sleep(500);
    await tab.js("document.querySelector('#ask[open] #ask-ok').click()");
  }, 600],
  ['the page scrolls sideways after the tabs', 'document.documentElement.scrollWidth <= innerWidth', 0],
  // The game and the quiz: a reload in the middle, then on to the end.
  [null, "document.querySelector('.tab[data-tab=ideas]').click(), document.querySelector('[data-sub=game]').click(), document.querySelector('.game-start').click()", 300],
  ['the marker of a switch does not come to its button', until("parseFloat(getComputedStyle(document.querySelector('#ideas-seg'), '::before').translate) === document.querySelector('[data-sub=game].active').offsetLeft"), 0],
  ['the next round of the game is not in view, or the keyboard does not go on there', `(() => {
    document.querySelector('.choice:enabled').click();
    document.querySelector('#game-next').click();
    sessionStorage.check = document.querySelector('#game-view').innerText;
    const { top, bottom } = document.querySelector('.round').getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight && document.activeElement.matches('#game-view h2');
  })()`, 0],
  [null, 'window.before = true, location.reload()', 2500],
  ['a reload ends the running game', "!window.before && document.querySelector('#game-view').innerText === sessionStorage.check", 0],
  ['the game does not come to its end', "(() => { for (let i = 0; i < 40 && !document.querySelector('.end'); i++) document.querySelector('#game-next, .choice:enabled').click(); return !!document.querySelector('.end #game-again'); })()", 300],
  ['a chart of the game is wrong', charts('#game-view', 4), 0],
  [null, "document.querySelector('[data-sub=quiz]').click()", 300],
  ['the quiz does not come to its end, or not with what was missed, or it does not say in words what was right', `(async () => {
    const $ = s => document.querySelector(s);
    let silent = 0;
    for (let i = 0; i < 40 && !$('.quiz-end'); i++) {
      $('#quiz-start, #quiz-again, #quiz-next, .quiz-opt:enabled').click();
      await new Promise(r => setTimeout(r, 40));
      if ($('.quiz-why.wrong') && !$('.quiz-why').textContent.includes($('.quiz-opt.right').textContent.trim())) silent++;
    }
    return +$('.quiz-score b').textContent + document.querySelectorAll('.quiz-missed li').length === 10 && !silent;
  })()`, 0],
  // The other language, and back: the same page each time.
  ...[1, 2].flatMap(() => [
    [null, "document.querySelector('.tab[data-tab=compare]').click()", 500],
    [null, "window.before = true, document.querySelector('#lang').click()", 2500],
    ['the other language does not come back to the same page', "!window.before && document.querySelector('.page.active').id === 'compare'", 0],
  ]),
];
// The welcome window: its words end where its buttons begin, and the beach in its first picture is clean in the end.
const welcome = [
  ['the welcome window has an empty strip, or more in it than it shows', `(() => {
    const page = document.querySelector('.slide.on'), free = page.getBoundingClientRect().bottom - page.lastElementChild.getBoundingClientRect().bottom;
    return page.scrollHeight <= page.clientHeight && free < 10 || free + ' px';
  })()`, 0],
  ['the beach of the welcome window does not get clean', until("[...document.querySelectorAll('.art-beach')].every(img => img.naturalWidth) && getComputedStyle(document.querySelector('.ready > .art-beach + .art-beach')).opacity === '0'"), 0],
];
await check('/app/#present', 1440, [ // from the website, on a first visit
  ['the link to the presentation does not open it', until("document.querySelector('#present').open && !document.querySelector('#welcome').open"), 0],
  // The start button of a clicker is F5: it must not load the page anew. And when that happens, the same slide is there again.
  ['F5 interrupts the presentation', "document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true, cancelable: true })) === false", 0],
  [null, ({ send }) => send('Page.bringToFront'), 0], // only a tab in front may fill the screen
  [null, "for (const key of ['ArrowRight', 'ArrowRight']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))", 0],
  ['the address does not say which slide is on', "location.hash === '#present-idea'", 0],
  ['the first press does not fill the screen', until('document.fullscreenElement'), 0],
  [null, 'location.reload()', 3000],
  ['a reload ends the presentation', until("document.querySelector('#present').open && document.querySelector('#present-at').textContent.startsWith('3 ') && !document.querySelector('#welcome').open"), 0],
  [null, "document.querySelector('#present').close()", 600],
  ['no welcome after the presentation', "document.querySelector('#welcome').open && !location.hash", 0],
  ...welcome,
]);
await check('/app/#twin', 390, [ // a page: the welcome waits until they go to another one
  ['the link to the digital twin does not show it', until("document.querySelector('.twin-facts .card') && !document.querySelector('dialog[open]')"), 0],
  [null, "document.querySelector('.tab[data-tab=dashboard]').click()", 1500],
  ['no welcome after the digital twin', "document.querySelector('#welcome').open", 0],
  ...welcome,
]);
await check('/app/#plan', 390, [
  ['the link to the year ahead does not show it', until("document.querySelector('.twin-plan .plan-chart svg') && document.querySelector('.twin-num b').textContent === '20' && !document.querySelector('dialog[open]')"), 0],
]);
await check('/app/#twin', 1180, [ // a graphics card that says no at first: the beach is drawn flat, and in 3D as soon as it answers
  [null, async ({ send }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ let no = 2; const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind === 'webgl2' && no-- > 0 ? null : get.call(this, kind, ...more); }; }` });
    await send('Page.reload');
    await sleep(1500);
  }],
  ['a beach that was drawn flat at first does not come back in 3D', until("document.querySelector('#twin .twin-view canvas')"), 0],
]);
await check('/app/#space', 1440, [
  ['the link to the view from space does not show it', until("document.querySelector('.twin-view.up .space img')?.naturalWidth && !document.querySelector('dialog[open]')"), 0],
  // Its photos do not come, as without internet: then it shows the beach, and the presentation has no slide about them.
  [null, async ({ send }) => {
    await send('Network.enable');
    await send('Network.setBypassServiceWorker', { bypass: true });
    await send('Network.setBlockedURLs', { urls: ['*/space/*.avif*'] });
    await send('Page.reload');
  }, 1500],
  ['without its photos the view from space does not come down', until("document.querySelector('.twin-up')?.hidden && document.querySelector('.twin-view:not(.up, .flying) canvas')"), 0],
  [null, "document.querySelector('#present-open').click()", 0],
  ['the presentation does not open without the photos from space', until("document.querySelector('#present[open] .ps-title')"), 0],
  ['a slide without its photos from space', `(() => {
    const [, n] = document.querySelector('#present-at').textContent.split(' / ');
    for (let i = 0; i < n; i++) { if (document.querySelector('#present .ps-space')) return false; document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); }
    return true;
  })()`, 0],
]);
await check('/app/', 1440, app);
await check('/app/', 390, app);
await check('/app/#community', 1920, [ // on a projector: the map beside its list, both on the first screen, and the search moves both
  ['the map is not beside its list', until(`(() => {
    const [map, card] = ['#com-map', '.beach-card'].map(s => document.querySelector(s)?.getBoundingClientRect());
    return card && map.right < card.left && Math.max(map.bottom, card.bottom) < innerHeight;
  })()`), 0],
  ['the map does not show what the search has found', `(async () => {
    const search = document.querySelector('#com-search'), many = what => document.querySelectorAll(what).length;
    const type = async text => { search.value = text; search.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 800)); return many('#com-map .pin'); };
    const few = await type('Χίος'), cards = many('.beach-card');
    return few > 1 && few === cards && await type('') > few * 5;
  })()`, 0],
]);
await check('/app/#live', 390, [
  ['the link to the live camera does not open it', until("document.querySelector('#live').open"), 0],
  [null, "document.querySelector('#live').close()", 300],
  [null, "location.hash !== '#live' && (location.hash = 'model-river-gate')", 2500], // closed, and another link while the app is open
  ['a link does not work while the app is open', until("document.querySelector('#model').open"), 0],
  // On an Android phone the model also stands on a real table: the button opens Google's viewer, with a file that is there.
  [null, async ({ send }) => {
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    await send('Page.reload');
  }, 2500],
  ['the 3D model does not come onto a table', `(async () => {
    let link;
    addEventListener('click', e => { if (e.target.href) { link = e.target.href; e.preventDefault(); } }, true); // no phone here to follow it
    document.querySelector('#model [data-table]').click();
    const file = await fetch(decodeURIComponent(link.match(/^intent:.*[?&]file=([^&#]+)/)[1]));
    return (file.ok && await file.text()).startsWith('glTF');
  })()`, 0],
  // Opened from a chat, in the small browser inside that app: a visit recorded there may get lost, and the form says so.
  [null, async ({ send }) => {
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/464.0;]' });
    await send('Page.reload');
  }, 2500],
  ['inside another app the form does not say so', `(() => {
    document.querySelector('#model').close();
    document.querySelector('#new-obs').click();
    const note = document.querySelector('#obs-inside'), said = note.checkVisibility() && note.textContent.includes('Chrome');
    document.querySelector('#obs-cancel').click();
    return said;
  })()`, 300],
  // The install card: Chrome finds no mistake in it, and every picture is there, as big as the card says.
  [null, async ({ send, expect }) => {
    for (const { message } of (await send('Page.getAppManifest')).result.errors) failures.push(`the install card: ${message}`);
    await expect('a picture of the install card is wrong', `(async () => {
      const { href } = document.querySelector('link[rel=manifest]'), card = await (await fetch(href)).json(), wrong = [];
      for (const { src, sizes } of [...card.icons, ...card.screenshots]) {
        const img = new Image();
        img.src = new URL(src, href);
        await img.decode().catch(() => {});
        if (img.naturalWidth + 'x' + img.naturalHeight !== sizes) wrong.push(src);
      }
      return wrong.join(', ') || true;
    })()`);
  }, 0],
]);
await checkWidths();
await checkOlder();
await checkWeakLine();
await checkSent();
await checkSaving();
await checkOffline();

await stop();
if (failures.length) { console.error(`check: ${failures.length} problem(s)\n` + failures.join('\n')); process.exit(1); }
console.log('check: ok');
process.exit(0);
