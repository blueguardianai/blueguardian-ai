// Pre-deploy check: serves dist/web, opens the website and the app in headless Chrome (desktop and phone width)
// and fails if a page throws, scrolls sideways, the app's tabs or community list come up empty, a beach sheet does not open,
// the AI does not answer on the example photos, cannot say where the litter is, does not learn from the live camera
// (Chrome plays a moving test picture as the camera), or a slide of the presentation is broken. Then it tries to lose a
// student's work: Esc in a half-filled form, a closed photo picker, a reload, two open tabs. Last, it switches the
// server off: the app and the AI must still work. In between, every page is tried at ten widths: nothing may stick out.
// Run after `npm run build:web`: npm run check
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const PORT = 8799, DEBUG = 9339, ORIGIN = `http://127.0.0.1:${PORT}`;
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
if (!chrome) throw new Error('No Chrome or Chromium found: set CHROME to its path');

// Answers like the live server: compressed, so content-length is not the size a page receives.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };
const gzipped = new Map(), gzip = file => gzipped.get(file) ?? gzipped.set(file, promisify(zlib.gzip)(fs.readFileSync(file), { level: 1 })).get(file);
const server = http.createServer(async (req, res) => {
  let file = path.join('dist/web', decodeURIComponent(new URL(req.url, ORIGIN).pathname));
  if (file.endsWith('/')) file += 'index.html';
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  const type = TYPES[path.extname(file)], body = type ? await gzip(file) : fs.readFileSync(file);
  res.writeHead(200, { 'content-type': type ?? 'application/octet-stream', 'content-length': body.length, ...(type && { 'content-encoding': 'gzip' }) }).end(body);
}).listen(PORT, '127.0.0.1');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`,
  `--remote-debugging-port=${DEBUG}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', detached: true }); // own process group: its helpers stop with it
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = async code => {
  server.close();
  if (browser.exitCode === null) { process.kill(-browser.pid); await new Promise(r => browser.once('exit', r)); } // Chrome writes its profile until it is gone
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} // a leftover temp folder must not fail the check
  process.exit(code);
};

for (let i = 0; ; i++) { // wait for both to answer: up to a minute and a half, a computer that just started is slow
  try { await fetch(`http://127.0.0.1:${DEBUG}/json/version`); await fetch(ORIGIN); break; }
  catch {
    if (i > 450 || browser.exitCode !== null) { console.error(`Chrome ${browser.exitCode === null ? 'or the web server did not start' : `stopped with code ${browser.exitCode}`}`); await done(1); }
    await sleep(200);
  }
}

const failures = [];
async function openTab(label, width) {
  const tab = await (await fetch(`http://127.0.0.1:${DEBUG}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails, url = d.url || d.stackTrace?.callFrames?.[0]?.url || '';
      if (!url || url.startsWith(ORIGIN)) failures.push(`${label}: ${d.exception?.description ?? d.text}`); // not third-party scripts
    }
  });
  const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  // As if a person had pressed something: without that, Chrome lets Esc close a dialog before the page can ask.
  const js = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })).result.result?.value;
  const expect = async (what, expression) => { // false is a failure; so is a text, which says more about it
    const v = await js(expression);
    if (!v || typeof v === 'string') failures.push(`${label}: ${what}${v ? ` (${v})` : ''}`);
  };

  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  return { send, js, expect, close: () => ws.close() };
}

async function check(page, width, steps) {
  const { send, js, expect, close } = await openTab(`${page} @${width}px`, width);
  await send('Page.navigate', { url: ORIGIN + page });
  await sleep(3000);
  await js('(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } scrollTo(0, 0); })()');
  await expect('the page scrolls sideways', 'document.documentElement.scrollWidth <= innerWidth');
  for (const [what, expression, wait = 600] of steps) {
    if (what) await expect(what, expression); else await js(expression);
    await sleep(wait);
  }
  close();
}

// From the smallest phone to a wide screen: on no page may anything stick out at the side, or a button's words not fit in it.
// In the browser's own scrolling boxes (wide tables, the map) that is fine. The example beach is there from the checks before.
const sticksOut = `(() => {
  const main = document.querySelector('.page.active') ?? document.body, right = Math.min(innerWidth, (document.querySelector('main') ?? main).getBoundingClientRect().right), wrong = [];
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page scrolls sideways');
  if (document.querySelector('.page.active')) for (const e of main.querySelectorAll('*')) {
    const box = e.getBoundingClientRect();
    if (!box.width || e.closest('.map, svg, details:not([open])') || getComputedStyle(e).position === 'fixed') continue;
    let p = e.parentElement;
    while (p !== main && (p.matches('.card') || !/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX))) p = p.parentElement;
    if ((p === main && box.right > right + 1) || (e.matches('button, h1, h2, h3, th, td') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'))
      wrong.push(e.tagName.toLowerCase() + '.' + e.className + ' "' + e.textContent.trim().slice(0, 30) + '"');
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
async function checkWidths() {
  for (const [page, lang] of [['/', 'el'], ['/en/', 'en'], ['/teachers.html', 'el'], ['/privacy.html', 'el'], ['/data.html', 'el'], ['/poster.html', 'el'], ['/app/', 'en'], ['/app/', 'el']]) {
    const { send, js, close } = await openTab(page, 1280);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.lang = '${lang}'` });
    await send('Page.navigate', { url: ORIGIN + page });
    await sleep(1500);
    for (const tab of page === '/app/' ? await js("[...document.querySelectorAll('.tab[data-tab]')].map(b => b.dataset.tab)") : ['']) {
      if (tab) await js(`document.querySelector('.tab[data-tab=${tab}]').click(); new Promise(r => setTimeout(r, 500)).then(() => document.querySelectorAll('.page.active details').forEach(d => d.open = true))`);
      for (const width of [320, 360, 414, 600, 768, 820, 900, 1024, 1180, 1366]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
        await sleep(100);
        const wrong = await js(sticksOut);
        if (wrong) failures.push(`${page}${tab} (${lang}) @${width}px: something does not fit (${wrong})`);
      }
    }
    close();
  }
}

// Runs after the app checks, in the same browser profile: the example beach is already there.
async function checkSaving() {
  const app = ORIGIN + '/app/', one = await openTab('saving, tab 1', 1280), two = await openTab('saving, tab 2', 1280);
  const type = (tab, name, value) => tab.js(`(f => { f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('#obs-form').elements[${JSON.stringify(name)}])`);
  const esc = async tab => { for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(500); };
  const saved = `new Promise(ok => { const q = indexedDB.open('blueguardian', 1); q.onsuccess = () => { const r = q.result.transaction('kv').objectStore('kv').get('db'); r.onsuccess = () => { q.result.close(); ok(r.result.observations.map(o => o.site)); }; }; })`;
  const submit = "document.querySelector('#obs-form [type=submit]').click()";
  for (const tab of [one, two]) { await tab.send('Page.navigate', { url: app }); await sleep(2500); }

  await one.send('Page.bringToFront');
  await one.js("document.querySelector('#new-obs').click()");
  await type(one, 'site', 'Check One');
  await one.js("document.querySelector('#file-photos').dispatchEvent(new Event('cancel', { bubbles: true }))"); // the photo picker closed without a photo
  await esc(one);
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
  for (const tab of [one, two]) tab.close();
}

// After the others: the profile has visited the app before and read photos with the AI, so everything must be stored.
async function checkOffline() {
  const tab = await openTab('without internet', 390);
  await tab.send('Page.navigate', { url: ORIGIN + '/app/' });
  await tab.js(`new Promise(async done => { for (let i = 0; i < 60; i++) { const o = await window.api?.offline().catch(() => null); if (o?.app && !o.ai) break; await new Promise(r => setTimeout(r, 500)); } done(); })`);
  server.close();
  server.closeAllConnections();
  await tab.send('Page.reload');
  await sleep(4000);
  await tab.expect('the app does not open', "document.querySelectorAll('#tiles .tile').length === 4");
  await tab.expect('the AI does not answer', "fetch('demo/plastic_1.jpg').then(r => r.blob()).catch(() => new Promise(r => { const c = document.createElement('canvas'); c.width = c.height = 300; c.toBlob(r); })).then(api.embed).then(e => e.length === 512, () => false)");
  tab.close();
}

await check('/', 1440, []);
await check('/', 390, []);
await check('/privacy.html', 390, []);
// Waits up to 30 seconds for something to become true.
const until = condition => `new Promise(async done => { for (let i = 0; i < 150; i++) { if (${condition}) return done(true); await new Promise(r => setTimeout(r, 200)); } done(false); })`;
// The charts in a part of the page: each is there, and no text runs over another one or out of its chart.
const charts = (box, n) => `(() => {
  const all = [...document.querySelectorAll('${box} svg.ch')], wrong = [];
  if (all.length !== ${n}) return all.length + ' charts, not ${n}';
  for (const svg of all) {
    const name = svg.getAttribute('class').split('-')[1], frame = svg.getBoundingClientRect(), texts = [...svg.querySelectorAll('text')].map(t => [t.textContent, t.getBoundingClientRect()]);
    if (!svg.querySelector('.mark, .gap')) wrong.push(name + ': empty');
    texts.forEach(([s, a], i) => {
      if (a.left < frame.left - 1 || a.right > frame.right + 1) wrong.push(name + ': "' + s + '" runs out');
      for (const [z, b] of texts.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 4 && b.top < a.bottom - 4) wrong.push(name + ': "' + s + '" on "' + z + '"');
    });
  }
  return wrong.join(', ') || true;
})()`;
const app = [
  [null, "document.querySelector('#welcome-demo')?.click()", 4000],
  // The intro and the tour come only on a first visit; the 390px run reuses the 1440px run's storage.
  [null, "document.querySelector('.tab[data-tab=ai]').click()", 500],
  ['the AI did not read the example photos', `new Promise(async done => {
    for (let i = 0; i < 240 && !document.querySelector('.err'); i++) { // up to 2 minutes, or until it reports an error
      if (document.querySelectorAll('#ai-grid .verdict').length >= 8) return done(true);
      await new Promise(r => setTimeout(r, 500));
    }
    done(false);
  })`, 0],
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
  // The live camera: it answers, learns what it is told, and a photo taken there ends up in a visit.
  [null, "document.querySelector('#live-open').click()", 0],
  ['the live camera does not answer', until("!document.querySelector('#live').classList.contains('waiting') && document.querySelector('#live-name').textContent"), 0],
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
    const at = () => document.querySelector('#present-at').textContent.split(' / ').map(Number), wrong = [];
    for (let i = 1, n = at()[1]; i <= n; i++) {
      const slide = document.querySelector('#present .ps');
      if (slide.matches('.ps-see')) for (let j = 0; j < 100 && !slide.querySelector('.see-bar'); j++) await new Promise(r => setTimeout(r, 300));
      slide.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch {} }); // the waves never end
      await Promise.all([...slide.querySelectorAll('img')].map(img => img.decode().catch(() => wrong.push(i + ': picture ' + img.src))));
      if (at()[0] !== i || !slide.querySelector('h1, h2')?.textContent.trim()) wrong.push(i + ': no title');
      if (slide.scrollWidth > slide.clientWidth + 1 || (innerWidth > 1000 && slide.scrollHeight > slide.clientHeight + 1)) wrong.push(i + ': does not fit');
      if (slide.matches('.ps-see') && !slide.querySelector('.see-bar')) wrong.push(i + ': the AI does not read the photo');
      if (i < n) document.querySelector('#present').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    }
    return wrong.join(', ') || !!document.querySelector('#present .ps-qr svg');
  })()`, 0],
  [null, "document.querySelector('#present-close').click()", 600],
  ['the presentation does not end', "!document.querySelector('#present').open && !document.fullscreenElement && !document.querySelector('#present .ps')", 0],
  // The charts on the dashboard and next to the result, and the printed report made of them.
  ['a chart on the dashboard is wrong', charts('#charts', 4), 0],
  [null, "document.querySelector('.tab[data-tab=compare]').click()", 800],
  ['a chart of the comparison is wrong', charts('#cmp', 1), 0],
  ['the report is not complete', `new Promise(done => {
    window.print = () => { const r = document.querySelector('#report'); done(!!r.querySelector('.outcome .o-num') && r.querySelectorAll('.pair img').length === 2 && r.querySelectorAll('svg.ch').length === 5 && r.querySelectorAll('tbody tr').length === 5); dispatchEvent(new Event('afterprint')); };
    document.querySelector('#cmp-report').click();
    setTimeout(() => done('nothing to print'), 9000);
  })`, 0],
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
    }
    return wrong.join(', ') || true;
  })()`, 0],
  [null, "document.querySelector('[data-tab=community]').click()", 6000],
  ['the community list is empty', "document.querySelectorAll('#com-list .beach-card').length > 0", 0],
  [null, "document.querySelector('#com-list .beach-card').click()", 800],
  ['the beach sheet did not open', "document.querySelector('#beach').open && !!document.querySelector('#beach-body .b-hero')", 0],
  [null, "document.querySelector('#beach').close()", 300],
  ['the page scrolls sideways after the tabs', 'document.documentElement.scrollWidth <= innerWidth', 0],
];
await check('/app/#present', 1440, [ // from the website, on a first visit
  ['the link to the presentation does not open it', until("document.querySelector('#present').open && !document.querySelector('#welcome').open"), 0],
  [null, "document.querySelector('#present').close()", 600],
  ['no welcome after the presentation', "document.querySelector('#welcome').open", 0],
]);
await check('/app/', 1440, app);
await check('/app/', 390, app);
await check('/app/#live', 390, [
  ['the link to the live camera does not open it', until("document.querySelector('#live').open"), 0],
  [null, "document.querySelector('#live').close()", 300],
]);
await checkWidths();
await checkSaving();
await checkOffline();

if (failures.length) { console.error(`check: ${failures.length} problem(s)\n` + failures.join('\n')); await done(1); }
console.log('check: ok');
await done(0);
