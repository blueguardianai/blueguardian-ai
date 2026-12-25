// Draws src/img/litter.webp: every kind of litter that has a known way to the sea (SOURCES in src/ideas-data.js, a row for
// each), in five looks. The Digital Twin's own code draws them. By hand, after changing a piece in src/shapes.js:
//   npm run build:web && node scripts/litter.mjs
import fs from 'node:fs';
import { sleep, start } from './chrome.mjs';

const OUT = 'src/img/litter.webp', chrome = await start({ port: 8823, debug: 9363 });
let failed = 0;
try {
  const page = await chrome.openTab({ width: 800, readOnly: true });
  await page.send('Page.navigate', { url: `${chrome.origin}/app/` });
  await sleep(1500);
  const url = await page.js(`(async () => {
    const { shore } = await import('/app/shore.js'), { SOURCES } = await import('/app/ideas-data.js');
    const kinds = SOURCES.flatMap(s => s.kinds), beach = shore(() => {}), sheet = Object.assign(document.createElement('canvas'), { width: 96 * 5, height: 96 * kinds.length }), pen = sheet.getContext('2d');
    for (let look = 0; look < 5; look++) {
      const all = beach.icons(kinds, 96, look);
      for (const [row, k] of kinds.entries()) {
        const img = Object.assign(new Image(), { src: all[k] });
        await img.decode();
        pen.drawImage(img, look * 96, row * 96);
      }
    }
    return sheet.toDataURL('image/webp', .86);
  })()`);
  fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
  console.log(OUT, `${(fs.statSync(OUT).size / 1e3).toFixed(0)} KB`);
} catch (e) { console.error(e); failed = 1; }
await chrome.stop();
process.exit(failed);
