// The app's storage and AI `api`, implemented in the browser.
// Everything stays on the device: data in IndexedDB, photos in Cache Storage (served back by sw.js),
// and the AI runs in a thread of the page (ai/worker.js).
// A cloud backend would be a third implementation of this same object.
'use strict'; // without it, Safari 16 does not find `waiting` in the functions below
if (!window.api) {
  let idb;
  const open = () => idb ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('blueguardian', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // An iPhone can lose the connection to the database while the app is in the background (webkit.org/b/197050): once more with a new one.
  const withDb = async job => {
    try { return await job(await open()); }
    catch (e) {
      if (e?.name === 'QuotaExceededError') throw e;
      idb = null;
      return job(await open());
    }
  };
  const kv = (mode, fn) => withDb(db => new Promise((resolve, reject) => {
    const tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv'));
    if (mode === 'readwrite') tx.commit?.(); // do not wait for the page: it may be closing
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));

  // Browsers inside chat apps, and some private windows, have no service worker to serve the photos.
  // There the photos live in IndexedDB too, and are shown through blob: addresses made when the app starts.
  let sw = navigator.serviceWorker;
  const blobs = new Map();
  const showBlob = (name, bytes) => blobs.set(name, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
  const photoUrl = name => blobs.get(name) ?? new URL('userdata/' + encodeURIComponent(name), location.href).href;
  const photos = async () => caches.open('photos');

  // The AI's program needs SIMD, which Safari knows since 16.4 (2023). Asked with a tiny program that uses it.
  const canAi = WebAssembly.validate(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11));
  // The AI's thread starts with the first photo. Answers come back by number.
  const waiting = new Map();
  let worker, asked = 0, started;
  function startWorker() {
    started = false;
    worker = new Worker('./ai/worker.js', { type: 'module', name: localStorage.aiThreads ?? '' });
    worker.onerror = e => stopWorker(e.message || 'the AI did not start');
    worker.onmessage = ({ data }) => {
      if ('progress' in data) {
        started ||= data.progress === null;
        return dispatchEvent(new CustomEvent('ai-progress', { detail: data.progress }));
      }
      if (data.error && !started) { // with several cores something can go wrong that one core does not mind: the next try uses one
        if (crossOriginIsolated && !/fetch|load|import/i.test(data.error)) localStorage.aiThreads = 1;
        return stopWorker(data.error);
      }
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) reject(new Error(data.error)); else resolve(data.emb);
    };
  }
  function stopWorker(why) { // the next photo starts it again
    for (const { reject } of waiting.values()) reject(new Error(why));
    waiting.clear();
    worker.terminate();
    worker = null;
  }

  // What the AI and the pictures consist of: { runtime, model, ai, media }, files as [address, bytes]. Written by build-web.mjs.
  const lists = async () => ({ ...await (await fetch('./offline.json')).json(), ...(!canAi && { ai: [] }) });
  const missing = async files => {
    const kept = await Promise.all(files.map(([url]) => caches.match(url)));
    return files.filter((_, i) => !kept[i]);
  };

  window.api = {
    platform: 'web',
    textEmbeds: './ai/text-embeds-web.json',
    photoUrl,
    // Photos are served by the service worker, so the page must wait until it is in control.
    ready: (async () => {
      // Registering fails without internet (the one already here goes on) and where the browser forbids it.
      await sw?.register('./sw.js').catch(async () => { if (!(await sw.getRegistration())?.active) sw = null; });
      // One that never gets going (a very slow connection, a browser that blocks it) must not keep the page waiting.
      const active = (sw && await Promise.race([sw.ready, new Promise(r => setTimeout(r, 8000))]))?.active;
      const loose = (await kv('readonly', s => s.getAllKeys())).filter(k => k.startsWith('photo:'));
      const bytes = key => kv('readonly', s => s.get(key));
      if (!active) {
        sw = null;
        for (const key of loose) showBlob(key.slice(6), await bytes(key));
        const cache = await photos().catch(() => null);
        for (const req of await cache?.keys() ?? []) showBlob(decodeURIComponent(req.url.split('/').pop()), await (await cache.match(req)).arrayBuffer());
        return;
      }
      for (const key of loose) { // photos from a visit without it move to where it finds them
        await (await photos()).put(photoUrl(key.slice(6)), new Response(await bytes(key), { headers: { 'content-type': 'image/jpeg' } }));
        await kv('readwrite', s => s.delete(key));
      }
      if (!sw.controller) { // the first visit, or a reload with Shift
        const control = new Promise(r => sw.addEventListener('controllerchange', r, { once: true }));
        active.postMessage('claim');
        await control;
      }
      // Keep the app for use without internet, once the page has had time to load. Again when an update takes over.
      const keep = () => sw.controller?.postMessage('keep');
      setTimeout(keep, 2000);
      sw.addEventListener('controllerchange', keep);
    })(),
    // Without internet: how many bytes are still missing here, or null where the app cannot work offline at all.
    offline: async () => {
      if (!sw) return null;
      const { ai, media } = await lists(), left = async files => (await missing(files)).reduce((n, [, bytes]) => n + bytes, 0);
      return { app: !!(await caches.match('./')), ai: await left(ai), media: await left(media) };
    },
    // Downloads what is missing; sw.js keeps each file as it passes. Parts that are here already are skipped.
    getReady: async onProgress => {
      sw.controller?.postMessage('keep');
      const { ai, media } = await lists(), all = [...ai, ...media], todo = await missing(all);
      const total = todo.reduce((n, [, bytes]) => n + bytes, 0);
      let got = 0, next = 0;
      const line = async () => {
        while (next < todo.length) {
          const [url, bytes] = todo[next++], res = await fetch(url);
          if (!res.ok) throw new Error('download failed: ' + res.status);
          await res.arrayBuffer();
          onProgress((got += bytes) / total);
        }
      };
      await Promise.all([line(), line(), line()]);
      for (let i = 0; (await missing(all)).length; i++) { // the last ones may still be on their way to the disk
        if (i > 100) throw new DOMException('not stored', 'QuotaExceededError');
        await new Promise(r => setTimeout(r, 100));
      }
    },
    loadDb: async () => (await kv('readonly', s => s.get('db'))) ?? null,
    // Hands `next` what is stored and writes what it returns, in one transaction: no other tab can write in between.
    // Resolves once it is really saved, rejects if it is not (a full disk).
    updateDb: next => withDb(db => new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite'), store = tx.objectStore('kv');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('not saved'));
      store.get('db').onsuccess = e => {
        try { store.put(next(e.target.result ?? null), 'db'); tx.commit?.(); }
        catch (err) { reject(err); try { tx.abort(); } catch {} } // already over
      };
    })),
    // The visit form as it is being filled in, so a closed page or a phone that ran out of memory loses nothing.
    loadDraft: async () => (await kv('readonly', s => s.get('draft'))) ?? null,
    saveDraft: draft => kv('readwrite', s => (draft ? s.put(draft, 'draft') : s.delete('draft'))),
    savePhoto: async (bytes, ext) => {
      const name = crypto.randomUUID() + ext;
      if (sw) await (await photos()).put(photoUrl(name), new Response(bytes, { headers: { 'content-type': 'image/jpeg' } }));
      else { await kv('readwrite', s => s.put(bytes, 'photo:' + name)); showBlob(name, bytes); }
      return name;
    },
    removePhotos: async names => {
      const cache = sw && await photos();
      await Promise.all(names.map(n => (sw ? cache.delete(photoUrl(n)) : kv('readwrite', s => s.delete('photo:' + n)))));
    },
    // The photos that somebody has sent to the app from the phone's gallery (sw.js): each comes once.
    sent: async () => {
      if (!sw || !await caches.has('sent')) return [];
      const cache = await caches.open('sent'), photos = await Promise.all((await cache.keys()).map(async req => (await cache.match(req)).blob()));
      await caches.delete('sent');
      return photos;
    },
    // Everything people put into the app, gone from this device. The app itself, the AI and the pictures stay.
    forget: async () => {
      await kv('readwrite', s => s.clear());
      for (const name of ['photos', 'sent']) await window.caches?.delete(name);
    },
    canAi,
    // A photo (Blob) or a camera frame (ImageBitmap, handed over) in, its embedding out.
    embed: image => new Promise((resolve, reject) => {
      if (!canAi) return reject(new Error('no SIMD')); // before 100 MB are downloaded for nothing
      if (!worker) startWorker();
      waiting.set(++asked, { resolve, reject });
      worker.postMessage({ id: asked, image }, image instanceof ImageBitmap ? [image] : []);
    }),
    saveFile: async (name, text, type = '') => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return true;
    },
  };
}
