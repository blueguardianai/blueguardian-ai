// Assembles the static website into dist/web:
//   /        the landing page (site/)
//   /app/    the app (src/), with its libraries and the browser AI model
// Upload the folder to any static host. It needs no server code and holds no secrets.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist/web');
const cp = (from, to) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
cp('site', '.');
cp('src', 'app');
cp('build/icon.png', 'build/icon.png');
cp('build/favicon.png', 'build/favicon.png'); // transparent, cropped tab icon
for (const f of ['leaflet.js', 'leaflet.css', 'images']) cp(`node_modules/leaflet/dist/${f}`, `app/vendor/leaflet/${f}`);
cp('node_modules/chart.js/dist/chart.umd.min.js', 'app/vendor/chart.umd.min.js');
cp('node_modules/qrcode-generator/qrcode.js', 'app/vendor/qrcode.js');
for (const f of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  cp(`node_modules/onnxruntime-web/dist/${f}`, `app/vendor/ort/${f}`);
cp('models/vision-web.onnx', 'app/models/vision-web.onnx');

// src/index.html points at node_modules for local dev; the website loads the copies above.
const page = path.join(out, 'app/index.html');
fs.writeFileSync(page, fs.readFileSync(page, 'utf8')
  .replaceAll('../node_modules/leaflet/dist/', 'vendor/leaflet/')
  .replaceAll('../node_modules/chart.js/dist/', 'vendor/')
  .replaceAll('../node_modules/qrcode-generator/', 'vendor/'));

// The website's Solutions part (#lab, #game) shows every Lab project and event card from the app's own data:
// index.html marks each spot with <!--@name-->.
const { PROTOTYPES, ROLES, METERS, EVENTS, MODES, LEVELS } = await import('../src/ideas-data.js');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const t = ([el, en]) => `<span lang="el">${esc(el)}</span><span lang="en">${esc(en)}</span>`;
const meter = Object.fromEntries(METERS.map(([k, name, c]) => [k, { name, c }]));
const coins = n => t(n === 1 ? ['1 νόμισμα', '1 coin'] : [`${n} νομίσματα`, `${n} coins`]);
const fx = (effects, cost = 0) => [
  cost && `<span class="coin">${cost > 0 ? '−' : '+'}${coins(Math.abs(cost))}</span>`,
  ...Object.entries(effects).map(([k, v]) => `<span style="--c:var(--${meter[k].c})">${v > 0 ? '+' : '−'}${Math.abs(v)} ${t(meter[k].name)}</span>`),
].filter(Boolean).join('');
const KINDS = [['all', ['Όλα', 'All']], ['litter', ['Απορρίμματα', 'Litter']], ['data', ['Μετρήσεις', 'Measurements']], ['life', ['Θαλάσσια ζωή', 'Sea life']]];
const rounds = Object.values(MODES).map(m => m.rounds);
const parts = {
  'lab-filter': KINDS.map(([k, name]) => `<label><input type="radio" name="lab-kind" value="${k}"${k === 'all' ? ' checked' : ''}>${t(name)}<small>${PROTOTYPES.filter(p => k === 'all' || p.kind === k).length}</small></label>`).join(''),
  lab: PROTOTYPES.map(p => `<li class="${p.kind}" style="--c:var(--${p.c})"><b>${esc(p.name[1])}<small lang="el">${esc(p.name[0])}</small></b>
          <img src="app/img/lab-${p.id}.jpg" width="1120" height="700" loading="lazy" alt="">
          <p>${t(p.does)}</p>
          <details><summary>${t(['Πώς το φτιάχνουμε και το δοκιμάζουμε', 'How we make and test it'])}</summary><p>${t(p.make)}</p><p>${t(p.test)}</p></details></li>`).join('\n        '),
  'game-stats': [[EVENTS.length, ['κάρτες γεγονότων', 'event cards']], [ROLES.length, ['ρόλοι', 'roles']], [METERS.length, ['δείκτες', 'indicators']],
    [`${Math.min(...rounds)}–${Math.max(...rounds)}`, ['γύροι', 'rounds']], [Object.keys(LEVELS).length, ['επίπεδα δυσκολίας', 'difficulty levels']]]
    .map(([n, label]) => `<li><b data-pop>${n}</b>${t(label)}</li>`).join(''),
  roles: ROLES.map(r => `<li data-tilt style="--c:var(--${r.c})"><img src="app/img/role-${r.n}.jpg" width="640" height="500" loading="lazy" alt=""><b>${t(r.name)}</b><span>${t(r.why)}</span></li>`).join('\n        '),
  inds: METERS.map(([k, name, c]) => `<li style="--c:var(--${c})"><img src="app/img/ind-${k}.svg" width="24" height="24" alt="">${t(name)}</li>`).join(''),
  deck: EVENTS.map(e => `<li><button type="button" data-tilt popovertarget="ev-${e.id}"><img src="app/img/ev-${e.id}.jpg" width="480" height="480" loading="lazy" alt="">${t(e.title)}</button>
          <div popover id="ev-${e.id}" class="ev-card"><img src="app/img/ev-${e.id}.jpg" width="480" height="480" loading="lazy" alt="">
            <h3>${t(e.title)}</h3><p>${t(e.text)}</p>${Object.keys(e.hit).length ? `<p class="fx"><small>${t(['Μόλις τραβηχτεί:', 'When drawn:'])}</small>${fx(e.hit)}</p>` : ''}
            <ol>${e.options.map(o => `<li><b>${t(o.text)}</b><p class="fx">${fx(o.fx, o.cost) || t(['Καμία αλλαγή', 'No change'])}</p></li>`).join('')}</ol>
            <button type="button" class="btn" popovertarget="ev-${e.id}" popovertargetaction="hide">${t(['Κλείσιμο', 'Close'])}</button></div></li>`).join('\n        '),
};
// Reference beaches: the preset rows of the community map, longest bar first.
const REGION_EL = { 'Corinthian Gulf': 'Κορινθιακός Κόλπος', 'Evoikos Gulf': 'Ευβοϊκός Κόλπος', 'Saronic Gulf': 'Σαρωνικός Κόλπος',
  'Hersonissos, Crete': 'Χερσόνησος, Κρήτη', 'Heraklion, Crete': 'Ηράκλειο, Κρήτη', 'Agios Nikolaos, Crete': 'Άγιος Νικόλαος, Κρήτη' };
// The landing chart shows the 2018 study (kind "study"); the rest of the reference surveys are counted below it.
const presets = JSON.parse(fs.readFileSync('src/preset/beaches.json', 'utf8'));
const beaches = presets.filter(b => b.kind === 'study').sort((a, b) => b.litter - a.litter);
const years = presets.map(b => +b.visited_at.slice(0, 4));
const raw = ([el, en]) => `<span lang="el">${el}</span><span lang="en">${en}</span>`; // trusted text with a link
parts['beaches-more'] = raw([`Στην εφαρμογή θα βρείτε ${new Set(presets.map(b => b.site)).size} παραλίες με ${presets.length} καταγραφές από το ${Math.min(...years)} έως το ${Math.max(...years)} (EMODnet, MIO-ECSDE και HELMEPA), με θερμοκρασία θάλασσας και pH. <a class="link" href="app/#community">Δείτε τον κοινό χάρτη</a>.`,
  `In the app you will find ${new Set(presets.map(b => b.site)).size} beaches with ${presets.length} records from ${Math.min(...years)} to ${Math.max(...years)} (EMODnet, MIO-ECSDE and HELMEPA), with sea temperature and pH. <a class="link" href="app/#community">See the common map</a>.`]);
parts.beaches = beaches.map(b => {
  const [, en, el, region] = b.site.match(/^(.+?) \((.+?)\), (.+)$/);
  const photo = b.shared_photos[0]?.path;
  const c = b.litter > 300 ? 'red' : b.litter >= 100 ? 'orange' : 'green'; // the app's map legend
  return `<li style="--c:var(--${c});--v:${(b.litter / beaches[0].litter).toFixed(3)}">${photo ? `<img src="app/${esc(photo)}" width="56" height="56" loading="lazy" alt="">` : '<span class="ph"><svg class="i"><use href="#i-waves"/></svg></span>'}
          <span><b>${t([el, en])}</b><small>${t([REGION_EL[region] ?? region, region])}</small></span><span class="bar"><i></i><b data-pop>${b.litter}</b></span></li>`;
}).join('\n          ');
const home = path.join(out, 'index.html');
fs.writeFileSync(home, fs.readFileSync(home, 'utf8').replace(/<!--@([\w-]+)-->/g, (_, k) => {
  if (!(k in parts)) throw new Error(`index.html: no build part named ${k}`);
  return parts[k];
}));

// Not-found page: the privacy page's frame with a short message. GitHub Pages serves it at any
// depth, so every local link is made absolute.
const privacy = fs.readFileSync(path.join(out, 'privacy.html'), 'utf8');
fs.writeFileSync(path.join(out, '404.html'), privacy
  .replace(/<title>.*<\/title>/, '<title>404 · BlueGuardian AI</title>')
  .replace(/<main[\s\S]*<\/main>/, `<main class="prose">
    <section>
      <h1><span lang="el">Η σελίδα δεν βρέθηκε</span><span lang="en">Page not found</span></h1>
      <p><span lang="el">Ο σύνδεσμος μπορεί να είναι παλιός ή να έχει λάθος.</span><span lang="en">The link may be old or mistyped.</span></p>
      <p style="display:flex;flex-wrap:wrap;gap:10px;margin-top:24px"><a class="btn primary" href="/"><span lang="el">Αρχική σελίδα</span><span lang="en">Home page</span></a> <a class="btn" href="/app/"><span lang="el">Άνοιγμα εφαρμογής</span><span lang="en">Open the app</span></a></p>
    </section>
  </main>`)
  .replace(/(href|src)="(?!https?:|#|mailto:|\/)(\.\/)?/g, '$1="/'));

// Printable A4 poster (poster.html): its QR code, to the home page, drawn here as one SVG path.
const { default: qrcode } = await import('qrcode-generator');
const qr = qrcode(0, 'M');
qr.addData('https://blueguardianai.gr/');
qr.make();
const n = qr.getModuleCount();
const cells = Array.from({ length: n * n }, (_, i) => qr.isDark(Math.floor(i / n), i % n) ? `M${i % n} ${Math.floor(i / n)}h1v1h-1z` : '').join('');
const poster = path.join(out, 'poster.html');
fs.writeFileSync(poster, fs.readFileSync(poster, 'utf8').replace('<!--@qr-->',
  `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="QR: blueguardianai.gr"><path fill="oklch(0.24 0.03 255)" d="${cells}"/></svg>`));

// English address /en/: the same page with English first and English titles, so search engines and
// link previews show it in English. Every local link is made absolute, as on the not-found page.
const must = (s, re, to) => {
  if (!re.test(s)) throw new Error(`en/index.html: ${re} not found`);
  return s.replace(re, to);
};
const enText = 'From knowledge to action for cleaner seas. A student ecosystem of the 3rd Junior High School of Argyroupoli.';
const enAlt = 'BlueGuardian AI: students, a beach and the app that recognizes litter';
let en = must(fs.readFileSync(home, 'utf8'), /<html lang="el">/, '<html lang="en">');
en = must(en, /(<link rel="canonical" href=")[^"]*"/, '$1https://blueguardianai.gr/en/"');
for (const [k, v] of Object.entries({
  description: 'BlueGuardian AI: a student ecosystem from observation to action. Photos, sensors, AI and Copernicus for cleaner seas.',
  'og:description': enText, 'twitter:description': enText, 'og:image:alt': enAlt, 'twitter:image:alt': enAlt,
  'og:url': 'https://blueguardianai.gr/en/', 'og:locale': 'en_US', 'og:locale:alternate': 'el_GR',
})) en = must(en, new RegExp(`(<meta (?:name|property)="${k}" content=")[^"]*"`), `$1${v}"`);
fs.mkdirSync(path.join(out, 'en'));
fs.writeFileSync(path.join(out, 'en/index.html'), en.replace(/(href|src|poster)="(?!https?:|#|mailto:|data:|\/)(\.\/)?/g, '$1="/'));

// Browsers keep site files for up to 10 minutes; a build stamp in the URL makes every deploy load fresh.
const version = Date.now().toString(36);
for (const f of ['index.html', 'en/index.html', 'privacy.html', '404.html', 'poster.html']) {
  const file = path.join(out, f);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/(site\.css|site\.js|app\/theme\.js)"/g, `$1?v=${version}"`));
}
// The app's files too: Cloudflare tells browsers to keep scripts and styles for 4 hours.
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/"(style\.css|app\.js|theme\.js|platform-web\.js)"/g, `"$1?v=${version}"`));
for (const f of fs.readdirSync(path.join(out, 'app'), { recursive: true }).filter(f => f.endsWith('.js') && !f.startsWith('vendor'))) {
  const file = path.join(out, 'app', f);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/(['"])(\.\.?\/[\w/.-]+\.js)\1/g, `$1$2?v=${version}$1`));
}

const size = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .reduce((n, e) => n + (e.isFile() ? fs.statSync(path.join(e.parentPath, e.name)).size : 0), 0);
console.log(`dist/web: ${(size(out) / 1e6).toFixed(0)} MB`);
