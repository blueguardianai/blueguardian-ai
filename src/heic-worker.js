// The thread in which heic.js opens a photo. In: the photo (Blob). Out: its pixels (ImageData), or { error }.
onmessage = async ({ data: photo }) => {
  try {
    const { heif } = await (await fetch('./offline.json')).json(); // where the decoder is
    importScripts(heif + 'libheif.js');
    const { HeifDecoder } = await libheif({ locateFile: name => new URL(heif + name, location).href });
    const bytes = new Uint8Array(await photo.arrayBuffer()), images = new HeifDecoder().decode(bytes), image = images.find(i => i.is_primary()) ?? images[0];
    const pixels = new ImageData(image.get_width(), image.get_height());
    await new Promise((done, no) => image.display(pixels, ok => (ok ? done() : no(new Error('this HEIC is broken')))));
    if (new TextDecoder('latin1').decode(bytes.subarray(0, 1e5)).includes([...'Display P3'].join('\0'))) toSrgb(pixels.data);
    postMessage(pixels, [pixels.data.buffer]);
  } catch (e) { postMessage({ error: e.message }); }
};

// iPhones write the colours of their own screen, Display P3. Read as the web's (sRGB) they would look pale.
function toSrgb(d) {
  const light = Float32Array.from({ length: 256 }, (_, i) => (i > 10 ? ((i / 255 + .055) / 1.055) ** 2.4 : i / 255 / 12.92));
  const level = Uint8ClampedArray.from({ length: 4097 }, (_, i) => 255 * (i > 12 ? 1.055 * (i / 4096) ** (1 / 2.4) - .055 : 12.92 * i / 4096));
  const put = (i, x) => { d[i] = level[x < 0 ? 0 : x > 1 ? 4096 : Math.round(x * 4096)]; };
  for (let i = 0; i < d.length; i += 4) {
    const r = light[d[i]], g = light[d[i + 1]], b = light[d[i + 2]];
    put(i, 1.22494 * r - .22494 * g);
    put(i + 1, 1.04206 * g - .04206 * r);
    put(i + 2, 1.09827 * b - .01964 * r - .07864 * g);
  }
}
