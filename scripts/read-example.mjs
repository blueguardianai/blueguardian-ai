// What the AI sees in the example's photos, read by the app's own AI: src/demo/read.json. With it the example is there at
// once, without waiting for the AI's download. By hand, after changing one of these photos (npm run check says so):
//   npm run build:web && npm run read-example
import fs from 'node:fs';
import { inApp, start } from './chrome.mjs';

const chrome = await start({ port: 8823, debug: 9363 }), read = {};
const page = await chrome.openTab({ width: 1280 }), { app, until } = inApp(page);
await page.send('Page.navigate', { url: `${chrome.origin}/app/` });
await until('the app', `$('#welcome')?.open`);
for (const name of fs.readdirSync('src/demo').filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)))
  read[name] = await app(`Array.from(await api.embed(await (await fetch('demo/${name}.jpg')).blob()), x => Math.round(x * 1e4) / 1e4)`);
await chrome.stop();
fs.writeFileSync('src/demo/read.json', JSON.stringify(read) + '\n');
console.log(`OK: ${Object.keys(read).length} photos -> src/demo/read.json`);
