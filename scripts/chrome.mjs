// Serves dist/web and drives it in headless Chrome, without any library: for the check (smoke.mjs), the video (record.mjs)
// and the pictures (pictures.mjs). Set CHROME to the path of a Chrome or Chromium that is not found by itself.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };

// port: the website's, debug: Chrome's. pages: { '/path': html } served next to dist/web.
export async function start({ port, debug, flags = [], pages = {} }) {
  const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(fs.existsSync);
  if (!chrome) throw new Error('No Chrome or Chromium found: set CHROME to its path');
  const origin = `http://127.0.0.1:${port}`;

  // Answers like the live server: compressed, so content-length is not the size a page receives.
  const gzipped = new Map(), gzip = file => gzipped.get(file) ?? gzipped.set(file, promisify(zlib.gzip)(fs.readFileSync(file), { level: 1 })).get(file);
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, origin);
    if (pages[pathname]) return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(pages[pathname]);
    let file = path.join('dist/web', decodeURIComponent(pathname));
    if (file.endsWith(path.sep)) file += 'index.html';
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    const type = TYPES[path.extname(file)], body = type ? await gzip(file) : fs.readFileSync(file);
    res.writeHead(200, { 'content-type': type ?? 'application/octet-stream', 'content-length': body.length, ...(type && { 'content-encoding': 'gzip' }) }).end(body);
  }).listen(port, '127.0.0.1');

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'blueguardian-'));
  const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--hide-scrollbars', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`,
    ...flags, ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', detached: true }); // own process group: its helpers stop with it. swiftshader: the 3D models, without a graphics card
  const stop = async () => {
    server.close();
    server.closeAllConnections();
    if (browser.exitCode === null) { process.kill(-browser.pid); await new Promise(r => browser.once('exit', r)); } // Chrome writes its profile until it is gone
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} // a leftover temp folder must not fail anything
  };
  for (let i = 0; ; i++) { // wait for both to answer: up to a minute and a half, a computer that just started is slow
    try { await fetch(`http://127.0.0.1:${debug}/json/version`); await fetch(origin); break; }
    catch {
      if (i > 450 || browser.exitCode !== null) {
        console.error(`Chrome ${browser.exitCode === null ? 'or the web server did not start' : `stopped with code ${browser.exitCode}`}`);
        await stop();
        process.exit(1);
      }
      await sleep(200);
    }
  }

  // on: gets every event of the tab (method, params, send). lang: the language of the site, the app and the dates.
  // readOnly: nothing can reach the community map from this tab, only what others shared comes in. TILES=<host> then
  // stands in for services.arcgisonline.com, the names on the satellite map, where that one is blocked.
  async function openTab({ width, height = 900, scale = 1, mobile = false, on, lang, readOnly }) {
    const tab = await (await fetch(`http://127.0.0.1:${debug}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const pending = new Map();
    const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
      else if (m.method === 'Fetch.requestPaused') decide(m.params);
      else on?.(m.method, m.params, send);
    });
    async function decide({ requestId, request: { url, method } }) {
      if (/supabase\.co/.test(url)) return send(['GET', 'HEAD', 'OPTIONS'].includes(method) ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId, errorReason: 'Aborted' });
      try {
        const r = await fetch(url.replace('services.arcgisonline.com', process.env.TILES)), type = r.headers.get('content-type') ?? 'image/png';
        send('Fetch.fulfillRequest', { requestId, responseCode: r.status, body: Buffer.from(await r.arrayBuffer()).toString('base64'),
          responseHeaders: [{ name: 'content-type', value: type }, { name: 'access-control-allow-origin', value: '*' }] });
      } catch { send('Fetch.failRequest', { requestId, errorReason: 'Failed' }); }
    }
    // Runs code in the page and gives back its answer; an error in there is an error here.
    // As if a person had pressed something: without that, Chrome lets Esc close a dialog before the page can ask.
    const js = async expression => {
      const { result, error } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }), wrong = result?.exceptionDetails;
      if (error || wrong) throw new Error(error?.message ?? wrong.exception?.description ?? wrong.text);
      return result.result?.value;
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (lang) {
      await send('Emulation.setLocaleOverride', { locale: lang === 'el' ? 'el-GR' : 'en-GB' });
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.lang = '${lang}'` });
    }
    if (readOnly) await send('Fetch.enable', { patterns: [{ urlPattern: '*supabase.co*' }, ...(process.env.TILES ? [{ urlPattern: '*services.arcgisonline.com*' }] : [])] });
    return { send, js, close: () => { send('Page.close'); } };
  }
  return { origin, server, openTab, stop };
}

// Talks to the app in a tab (or in a frame there: `win` is the code that gives its window). app(code) runs code that may
// use $ and $$; until() waits for it to be true; example() presses "Show me an example" and waits for the AI.
export function inApp({ js }, win = 'window') {
  const app = code => js(`(async () => { const app = ${win}, $ = s => app.document.querySelector(s), $$ = s => [...app.document.querySelectorAll(s)]; return (${code}); })()`);
  const until = async (what, code) => {
    for (let i = 0; i < 600; i++) { if (await app(code).catch(() => false)) return; await sleep(200); }
    throw new Error(`waited two minutes for: ${what}. The page says: ${await app('app.document.body.innerText.slice(0, 900)')}`);
  };
  const example = async () => {
    await until('the app', `$('#welcome')?.open`);
    await app(`$('#welcome-demo').click()`);
    await until('the guide', `$('#tour').open`);
    await sleep(500);
    await app(`$('#tour-end').click()`);
    await app(`$('.tab[data-tab=ai]').click()`);
    await until('the AI', `$$('#ai-grid .verdict').length >= 8`);
    await app(`$('.tab[data-tab=dashboard]').click()`);
    await app(`$$('#guide button').find(b => /Απόκρυψη|Hide/.test(b.textContent))?.click()`);
  };
  return { app, until, example };
}
