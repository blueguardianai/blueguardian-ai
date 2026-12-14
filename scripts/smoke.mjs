// Pre-deploy check: serves dist/web, opens the website and the app in headless Chrome (desktop and phone width)
// and fails if a page throws, scrolls sideways, the app's tabs or community list come up empty, or a beach sheet does not open.
// Run after `npm run build:web`: npm run check
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 8799, DEBUG = 9339, ORIGIN = `http://127.0.0.1:${PORT}`;
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
if (!chrome) throw new Error('No Chrome or Chromium found: set CHROME to its path');

const server = spawn('python3', ['-m', 'http.server', PORT, '-b', '127.0.0.1', '-d', 'dist/web'], { stdio: 'ignore' });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`,
  `--remote-debugging-port=${DEBUG}`, ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', detached: true }); // own process group: its helpers stop with it
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = async code => {
  server.kill();
  if (browser.exitCode === null) { process.kill(-browser.pid); await new Promise(r => browser.once('exit', r)); } // Chrome writes its profile until it is gone
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} // a leftover temp folder must not fail the check
  process.exit(code);
};

for (let i = 0; ; i++) { // wait for both to answer
  try { await fetch(`http://127.0.0.1:${DEBUG}/json/version`); await fetch(ORIGIN); break; }
  catch { if (i > 50) { console.error('Chrome or the web server did not start'); await done(1); } await sleep(200); }
}

const failures = [];
async function check(page, width, steps) {
  const label = `${page} @${width}px`;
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
  const js = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.result?.value;
  const expect = async (what, expression) => { if (!(await js(expression))) failures.push(`${label}: ${what}`); };

  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  await send('Page.navigate', { url: ORIGIN + page });
  await sleep(3000);
  await js('(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } scrollTo(0, 0); })()');
  await expect('the page scrolls sideways', 'document.documentElement.scrollWidth <= innerWidth');
  for (const [what, expression, wait = 600] of steps) {
    if (what) await expect(what, expression); else await js(expression);
    await sleep(wait);
  }
  ws.close();
}

await check('/', 1440, []);
await check('/', 390, []);
await check('/privacy.html', 390, []);
const app = [
  [null, "document.querySelector('#welcome-demo')?.click()", 4000],
  // The intro and the tour come only on a first visit; the 390px run reuses the 1440px run's storage.
  ['the tour did not start after the intro', "!document.querySelector('#welcome-demo') || document.querySelector('#tour').open", 0],
  [null, "document.querySelector('#welcome-demo') && document.querySelector('#tour-next').click()", 500],
  ['the tour did not move on', "!document.querySelector('#welcome-demo') || document.querySelector('#tour-card .kicker').textContent.startsWith('2')", 0],
  [null, "document.querySelector('#tour').open && document.querySelector('#tour-end').click()", 400],
  ['no tabs', "document.querySelectorAll('.tab').length > 0", 0],
  [null, "(async () => { for (const b of document.querySelectorAll('.tab')) { b.click(); await new Promise(r => setTimeout(r, 500)); } })()"],
  [null, "document.querySelector('[data-tab=community]').click()", 6000],
  ['the community list is empty', "document.querySelectorAll('#com-list .beach-card').length > 0", 0],
  [null, "document.querySelector('#com-list .beach-card').click()", 800],
  ['the beach sheet did not open', "document.querySelector('#beach').open && !!document.querySelector('#beach-body .b-hero')", 0],
  [null, "document.querySelector('#beach').close()", 300],
  ['the page scrolls sideways after the tabs', 'document.documentElement.scrollWidth <= innerWidth', 0],
];
await check('/app/', 1440, app);
await check('/app/', 390, app);

if (failures.length) { console.error(`check: ${failures.length} problem(s)\n` + failures.join('\n')); await done(1); }
console.log('check: ok');
await done(0);
