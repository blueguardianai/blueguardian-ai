// BlueVision AI in a thread of its own, so the page stays smooth while it reads photos.
// In:  { id, image }  a photo (Blob) or a camera frame (ImageBitmap)
// Out: { id, emb }    the 512 numbers that describe it (a vector of length 1), or { id, error }
//      { progress }   0 to 1 while the model downloads, null when it is ready
const APP = new URL('..', import.meta.url);

// CLIP image preprocessing (openai/clip-vit-*): 224x224, these mean/std per channel.
const SIZE = 224;
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const STD = [0.26862954, 0.26130258, 0.27577711];
const canvas = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });

async function pixels(image) {
  const full = image instanceof Blob ? await createImageBitmap(image) : image; // applies EXIF rotation
  const s = SIZE / Math.min(full.width, full.height);
  const w = Math.round(full.width * s), h = Math.round(full.height * s);
  const small = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  canvas.clearRect(0, 0, SIZE, SIZE);
  canvas.drawImage(small, Math.round((SIZE - w) / 2), Math.round((SIZE - h) / 2)); // center crop
  full.close();
  small.close();
  const d = canvas.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) out[c * n + i] = (d[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  return out;
}

// The model comes in parts that sw.js keeps one by one: a download that stopped halfway goes on from there.
// Sizes come from the build: a server may compress, and then content-length is not the size of what arrives.
async function download(parts) {
  const total = parts.reduce((n, [, bytes]) => n + bytes, 0), buf = new Uint8Array(total);
  const here = async () => (await Promise.all(parts.map(([url]) => caches.match(new URL(url, APP))))).every(Boolean);
  const kept = await here().catch(() => false); // on this device already: takes no time worth showing
  let got = 0, next = 0, start = 0;
  const line = async () => {
    while (next < parts.length) {
      const [url, bytes] = parts[next++];
      let at = start;
      const end = start += bytes;
      const res = await fetch(new URL(url, APP));
      if (!res.ok) throw new Error('model download failed: ' + res.status);
      for (const reader = res.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf.set(value, at);
        at += value.length;
        got += value.length;
        if (!kept) postMessage({ progress: got / total });
      }
      if (at !== end) throw new Error('model download incomplete');
    }
  };
  await Promise.all([line(), line(), line()]);
  return buf;
}

let ort;
async function load() {
  const { runtime, model, ai } = await (await fetch(new URL('offline.json' + new URL(import.meta.url).search, APP))).json(); // same ?v= as this file
  ort = await import(new URL(runtime + 'ort.wasm.bundle.min.mjs', APP));
  // The program that runs the model comes along with it, so 100% is all of it.
  const program = ai.find(([url]) => url.endsWith('.wasm')), all = await download([...model, program]), end = all.length - program[1];
  ort.env.wasm.wasmBinary = all.slice(end); // a copy: the runtime never lets go of it, and a part of `all` would hold all 100 MB
  ort.env.wasm.numThreads = +self.name || (self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency) : 1); // see sw.js, isolated()
  const session = await ort.InferenceSession.create(all.subarray(0, end));
  all.buffer.transfer?.(0); // the runtime has its own copy: free these 100 MB now, not when the browser next tidies up
  postMessage({ progress: null });
  return session;
}

// One photo at a time: the runtime cannot run two at once.
let session, queue = Promise.resolve();
onmessage = ({ data: { id, image } }) => {
  queue = queue.then(async () => {
    try {
      const s = await (session ??= load()); // if this fails the page starts a new thread; what was downloaded is kept
      const { image_embeds } = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', await pixels(image), [1, 3, SIZE, SIZE]) });
      const n = Math.hypot(...image_embeds.data);
      postMessage({ id, emb: image_embeds.data.map(x => x / n) });
    } catch (e) { postMessage({ id, error: e.message }); }
  });
};
