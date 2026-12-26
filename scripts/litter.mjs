// Pictures that the Digital Twin's own code draws. By hand, after changing something in src/shapes.js or src/shore.js:
//   npm run build:web && node scripts/litter.mjs
// - src/img/litter.webp: every kind of litter that has a known way to the sea (SOURCES in src/ideas-data.js, a row for
//   each), in five looks: small on the Lab page and on a slide, large in the window for counting (src/count.js).
// - src/img/beach.webp: a clean beach, for the welcome window. src/img/beach-litter.webp has only what lay there before, to
//   put on top of it.
import fs from 'node:fs';
import { sleep, start } from './chrome.mjs';

const OUT = 'src/img/', chrome = await start({ port: 8823, debug: 9363 });
let failed = 0;
try {
  const page = await chrome.openTab({ width: 800, readOnly: true });
  await page.send('Page.navigate', { url: `${chrome.origin}/app/` });
  await sleep(1500);
  const pictures = await page.js(`(async () => {
    const { shore } = await import('/app/shore.js'), { SOURCES } = await import('/app/ideas-data.js');
    const W = 972, H = 730, beach = shore(() => {}), before = { butts: 13, caps: 8, bottles: 6, bags: 4, cups: 4, straws: 4, cans: 3, wrappers: 4 };
    beach.show([{ litter: 46, items: before }, { litter: 0 }], 'Symphonia Bay', 1);
    beach.space(true);
    const [full, clean] = [0, 1].map(i => { // a little higher than the picture, for the empty edge over and under the beach is cut off
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
      c.getContext('2d').drawImage(beach.photo(i, W, 816, { tilt: .58 }), 0, -65);
      return c;
    });
    const [a, b] = [full, clean].map(c => c.getContext('2d').getImageData(0, 0, W, H).data), keep = new Uint8Array(W * H), FAR = 3;
    for (let y = FAR; y < H - FAR; y++) for (let x = FAR; x < W - FAR; x++) {
      const i = (y * W + x) * 4;
      if ([0, 1, 2, 3].some(k => Math.abs(a[i + k] - b[i + k]) > 5)) for (let dy = -FAR; dy <= FAR; dy++) keep.fill(1, (y + dy) * W + x - FAR, (y + dy) * W + x + FAR + 1);
    }
    const only = full.getContext('2d').getImageData(0, 0, W, H);
    keep.forEach((k, i) => { if (!k) only.data[i * 4 + 3] = 0; });
    full.getContext('2d').putImageData(only, 0, 0);

    const SIZE = 192, kinds = SOURCES.flatMap(s => s.kinds), sheet = Object.assign(document.createElement('canvas'), { width: SIZE * 5, height: SIZE * kinds.length }), pen = sheet.getContext('2d');
    for (let look = 0; look < 5; look++) {
      const all = beach.icons(kinds, SIZE, look);
      for (const [row, k] of kinds.entries()) {
        const img = Object.assign(new Image(), { src: all[k] });
        await img.decode();
        pen.drawImage(img, look * SIZE, row * SIZE);
      }
    }
    return { litter: sheet.toDataURL('image/webp', .86), beach: clean.toDataURL('image/webp', .82), 'beach-litter': full.toDataURL('image/webp', .82) };
  })()`);
  for (const [name, url] of Object.entries(pictures)) {
    const file = `${OUT}${name}.webp`;
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(file, `${(fs.statSync(file).size / 1e3).toFixed(0)} KB`);
  }
} catch (e) { console.error(e); failed = 1; }
await chrome.stop();
process.exit(failed);
