// Service worker: the app opens and works without internet, and the students' photos are served at userdata/<name>.
// What it keeps, by cache:
//   photos         the students' photos (platform-web.js puts them there); nothing here ever deletes them
//   app-<version>  the page and its code, all from one build. An older build goes only once the new one is complete
//   ai             the AI model and its runtime: their addresses change whenever they do, so they are never out of date
//   media          the pictures: shown from here at once, then refreshed for the next time
//   sent           photos on their way from the phone's gallery into a visit
const BUILD = { version: 'dev', app: [], ai: [], media: [] }; // filled in by build-web.mjs; ai and media: [address, bytes]

const here = path => new URL(path, location.href).href;
const PAGE = here('./'), SHELL = 'app-' + BUILD.version;
const ai = new Set(BUILD.ai.map(([url]) => here(url))), media = new Set(BUILD.media.map(([url]) => here(url)));

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// The page asks for this once it is up, so a first visit does not wait for the whole app to arrive.
self.addEventListener('message', e => {
  if (e.data === 'keep') e.waitUntil(keep());
  if (e.data === 'claim') e.waitUntil(self.clients.claim()); // a reload with Shift leaves the page without us
});

let keeping;
const keep = () => keeping ??= store().finally(() => { keeping = null; });
async function store() {
  const shell = await caches.open(SHELL);
  if (!(await shell.match(PAGE))) {
    const page = await fetch(PAGE, { cache: 'no-cache' });
    if (!page.ok || !(await page.clone().text()).includes(BUILD.version)) return; // a newer build is out: its own service worker keeps it
    await shell.addAll(BUILD.app.map(here));
    await shell.put(PAGE, page); // last: a build with its page is complete
  }
  for (const name of await caches.keys()) {
    if (name === 'shell-v1') await cutModel(await caches.open(name)).catch(() => {});
    if (!['photos', 'ai', 'media', 'sent', SHELL].includes(name)) await caches.delete(name);
  }
  for (const [name, files] of [['ai', ai], ['media', media]]) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) if (!files.has(req.url)) await cache.delete(req);
  }
}

// The model used to be one file. Cut up the stored one, so nobody downloads it twice. (Safe to delete after the summer of 2027.)
async function cutModel(old) {
  const blob = await (await old.match(here('models/vision-web.onnx')))?.blob();
  const parts = BUILD.ai.filter(([url]) => url.startsWith('models/')), cache = await caches.open('ai');
  if (!blob || blob.size !== parts.reduce((n, [, bytes]) => n + bytes, 0)) return;
  let at = 0;
  for (const [url, bytes] of parts) await cache.put(here(url), new Response(blob.slice(at, at += bytes)));
}

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method === 'POST' && request.url === here('sent')) return e.respondWith(sent(request));
  if (request.method !== 'GET' || url.origin !== location.origin) return; // map tiles and the community go straight to the network
  if (url.pathname.includes('/userdata/'))
    e.respondWith(caches.open('photos').then(c => c.match(url.href)).then(r => r ?? new Response('', { status: 404 })));
  else if (request.destination === 'worker') e.respondWith(file(e).then(isolated));
  else if (request.mode !== 'navigate') e.respondWith(file(e));
  else if ([PAGE, here('index.html')].includes(url.origin + url.pathname)) e.respondWith(page(request));
});

// "Share" in the gallery of an Android phone on which the app is installed (share_target in manifest.webmanifest): the photos arrive
// as a form. They wait here until the page takes them, sent() in platform-web.js.
async function sent(request) {
  try {
    const photos = (await request.formData()).getAll('photos'), cache = await caches.open('sent');
    for (const photo of photos) if (photo.size) await cache.put(here('sent/' + crypto.randomUUID()), new Response(photo));
  } catch {} // no room left: they are still in the gallery, and the app opens all the same
  return Response.redirect(PAGE, 303);
}

// With these two headers a browser lets the AI use several processor cores: 3 times faster. The web host does not send
// them, so they are added here, to the page and to its workers. Safari ignores them and stays with one core.
function isolated(res) {
  if (!res.ok) return res;
  const headers = new Headers(res.headers);
  headers.set('cross-origin-opener-policy', 'same-origin');
  headers.set('cross-origin-embedder-policy', 'credentialless'); // map tiles and shared photos still load
  return new Response(res.body, { status: res.status, headers });
}

// The page itself: the newest from the network, so updates arrive at once. No answer within 3 seconds: the stored one.
async function page(request) {
  const kept = await caches.match(PAGE), fresh = fetch(request, { cache: 'no-cache' });
  if (!kept) return isolated(await fresh);
  return isolated(await Promise.race([fresh, new Promise(r => setTimeout(r, 3000))]).then(r => (r?.ok ? r : kept), () => kept));
}

async function file(e) {
  const { request } = e, kept = await caches.match(request), cache = ai.has(request.url) ? 'ai' : media.has(request.url) ? 'media' : null;
  if (kept && cache !== 'media') return kept;
  const fresh = fetch(request).then(res => {
    if (res.ok && cache) {
      const copy = res.clone();
      e.waitUntil(caches.open(cache).then(c => c.put(request, copy)).catch(() => {})); // no room left: it still works online
    }
    return res;
  });
  if (!kept) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return kept;
}
