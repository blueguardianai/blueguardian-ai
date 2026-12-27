// Assembles the static website into dist/web:
//   /        the landing page (site/)
//   /app/    the app (src/), with its libraries and the browser AI model
// Upload the folder to any static host. It needs no server code and holds no secrets.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { shades } from '../src/charts.js';
import { decades, through } from '../src/sea.js';
import { readStl, printed } from '../src/stl.js';
import { mesh, light, glb, usdz } from './ar.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist/web');
const cp = (from, to) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
cp('site', '.');
cp('src', 'app');
for (const f of ['icon.png', 'icon-maskable.png', 'favicon.png']) cp(`build/${f}`, `build/${f}`); // maskable: for Android's round shapes; favicon: transparent, cropped
// The install card shows the README's pictures of the app.
const card = JSON.parse(fs.readFileSync(path.join(root, 'src/manifest.webmanifest'), 'utf8'));
for (const { src } of card.screenshots) cp(`.github/assets/${path.basename(src)}`, src.slice(3));
for (const f of ['leaflet.js', 'leaflet.css', 'images']) cp(`node_modules/leaflet/dist/${f}`, `app/vendor/leaflet/${f}`);
cp('node_modules/qrcode-generator/qrcode.js', 'app/vendor/qrcode.js');

// The AI. The addresses carry the runtime's version and the model's fingerprint, so a stored file is never out of date,
// and the model is cut into parts, so a download that stops halfway goes on from there. The app reads the list from offline.json.
const sizeOf = f => fs.statSync(path.join(out, 'app', f)).size;
const runtime = `vendor/ort-${JSON.parse(fs.readFileSync(path.join(root, 'node_modules/onnxruntime-web/package.json'), 'utf8')).version}/`;
const runtimeFiles = ['ort.wasm.bundle.min.mjs', 'ort-wasm-simd-threaded.wasm'].map(f => runtime + f);
for (const f of runtimeFiles) cp(`node_modules/onnxruntime-web/dist/${path.basename(f)}`, `app/${f}`);
// Opens iPhone photos (heic.js) where the browser cannot. LGPL: a file of its own, as its authors made it, with its licence.
const heif = `vendor/heif-${JSON.parse(fs.readFileSync(path.join(root, 'node_modules/libheif-js/package.json'), 'utf8')).version}/`;
for (const f of ['libheif.js', 'libheif.wasm', 'LICENSE']) cp(`node_modules/libheif-js/libheif-wasm/${f}`, `app/${heif}${f}`);
const onnx = fs.readFileSync(path.join(root, 'models/vision-web.onnx')), PART = 8 << 20;
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 12);
const modelDir = `models/${fingerprint(onnx)}/`;
fs.mkdirSync(path.join(out, 'app', modelDir), { recursive: true });
const model = Array.from({ length: Math.ceil(onnx.length / PART) }, (_, i) => {
  const file = `${modelDir}${String(i).padStart(2, '0')}.bin`;
  fs.writeFileSync(path.join(out, 'app', file), onnx.subarray(i * PART, (i + 1) * PART));
  return [file, sizeOf(file)];
});

// src/index.html points at node_modules for local dev; the website loads the copies above.
const page = path.join(out, 'app/index.html'), silent = html => html.replaceAll('<svg class="i', '<svg aria-hidden="true" class="i'); // a screen reader passes over the icons
fs.writeFileSync(page, silent(fs.readFileSync(page, 'utf8'))
  .replaceAll('../node_modules/leaflet/dist/', 'vendor/leaflet/')
  .replaceAll('../node_modules/qrcode-generator/', 'vendor/'));

// The 3D Lab's models as a phone puts them on a table, in their colours: a .glb for Android, a .usdz for iPhones.
const { PROTOTYPES, ROLES, METERS, EVENTS, MODES, LEVELS, origins } = await import('../src/ideas-data.js');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
fs.mkdirSync(path.join(out, 'app/ar'));
for (const p of PROTOTYPES) {
  const model = readStl(new Uint8Array(fs.readFileSync(path.join(root, `src/lab/${p.id}.stl`))).buffer), print = mesh(model, printed(model.size).scale);
  const color = light(...css.match(new RegExp(`--c-${p.c}: +light-dark\\(oklch\\(([\\d. ]+)\\)`))[1].split(' ').map(Number));
  for (const [kind, write] of Object.entries({ glb, usdz })) fs.writeFileSync(path.join(out, `app/ar/${p.id}.${kind}`), write(print, p.name[1], color));
}

// The website's Solutions part (#lab, #game) shows every Lab project and event card from the app's own data:
// index.html marks each spot with <!--@name-->.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const t = ([el, en]) => `<span lang="el">${esc(el)}</span><span lang="en">${esc(en)}</span>`;
// A long Greek word may be cut on a narrow card, with a hyphen, at the syllable that begins nearest to its middle.
const VOWELS = 'αεηιουωάέήίόύώϊϋΐΰ', soft = html => html.replace(/[\u0370-\u03ff]{13,}/g, word => {
  const cuts = [...word.matchAll(new RegExp(`(?<=[${VOWELS}])(?=[^${VOWELS}][${VOWELS}])`, 'g'))].map(m => m.index), far = i => Math.abs(i - word.length / 2);
  const at = cuts.reduce((best, i) => far(i) < far(best) ? i : best, 0);
  return at ? `${word.slice(0, at)}&shy;${word.slice(at)}` : word;
});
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
  lab: PROTOTYPES.map(p => `<li class="${p.kind}" style="--c:var(--${p.c})"><b role="heading" aria-level="4">${esc(p.name[1])}<small lang="el">${esc(p.name[0])}</small></b>
          <a class="see-3d" href="app/#model-${p.id}"><img src="app/img/lab-${p.id}.jpg" width="1120" height="700" loading="lazy" alt=""><span><svg class="i"><use href="#i-cube"/></svg>${t(['Δείτε το σε 3D', 'See it in 3D'])}<span class="vh">: ${esc(p.name[1])}</span></span></a>
          <p>${t(p.does)}</p>
          <details><summary>${t(['Πώς το φτιάχνουμε και το δοκιμάζουμε', 'How we make and test it'])}</summary><p>${t(p.make)}</p><p>${t(p.test)}</p>
          <p><a href="app/lab/${p.id}.stl" download="blueguardian-${p.id}.stl">${t(['Κατεβάστε το μοντέλο 3D (STL) και ανοίξτε το στο Tinkercad', 'Download the 3D model (STL) and open it in Tinkercad'])}</a></p></details></li>`).join('\n        '),
  'game-stats': [[EVENTS.length, ['κάρτες γεγονότων', 'event cards']], [ROLES.length, ['ρόλοι', 'roles']], [METERS.length, ['δείκτες', 'indicators']],
    [`${Math.min(...rounds)}–${Math.max(...rounds)}`, ['γύροι', 'rounds']], [Object.keys(LEVELS).length, ['επίπεδα δυσκολίας', 'difficulty levels']]]
    .map(([n, label]) => `<li><b data-pop>${n}</b>${t(label)}</li>`).join(''),
  roles: ROLES.map(r => `<li data-tilt style="--c:var(--${r.c})"><img src="app/img/role-${r.n}.jpg" width="640" height="500" loading="lazy" alt=""><b>${t(r.name)}</b><span>${t(r.why)}</span></li>`).join('\n        '),
  inds: METERS.map(([k, name, c]) => `<li style="--c:var(--${c})"><img src="app/img/ind-${k}.svg" width="24" height="24" alt="">${t(name)}</li>`).join(''),
  deck: EVENTS.map(e => `<li><button type="button" data-tilt popovertarget="ev-${e.id}"><img src="app/img/ev-${e.id}.jpg" width="480" height="480" loading="lazy" alt="">${soft(t(e.title))}</button>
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
parts['beaches-more'] = raw([`Στην εφαρμογή θα βρείτε ${new Set(presets.map(b => b.site)).size} παραλίες με ${presets.length} καταγραφές από το ${Math.min(...years)} έως το ${Math.max(...years)} (EMODnet, MIO-ECSDE και HELMEPA), με θερμοκρασία θάλασσας και pH. <a class="link" href="app/#community">Δείτε τον κοινό χάρτη</a> ή <a class="link" href="data.html">τι λένε τα δεδομένα</a>.`,
  `In the app you will find ${new Set(presets.map(b => b.site)).size} beaches with ${presets.length} records from ${Math.min(...years)} to ${Math.max(...years)} (EMODnet, MIO-ECSDE and HELMEPA), with sea temperature and pH. <a class="link" href="app/#community">See the common map</a> or <a class="link" href="data.html">what the data says</a>.`]);
// How often the AI is right, as npm run measure-ai found it.
const { all: tested } = JSON.parse(fs.readFileSync('src/ai/measured.json', 'utf8')), of100 = n => Math.round(n / tested.photos * 100);
parts.measured = raw([`Πόσο σωστά απαντά; Το μετρήσαμε σε <b>${tested.photos} δημόσιες φωτογραφίες</b>: στο <b>${of100(tested.right)}%</b> βρήκε τη σωστή κατηγορία, και στο <b>${of100(tested.litter)}%</b> αν υπάρχουν απορρίμματα ή όχι.`,
  `How often is it right? We measured it on <b>${tested.photos} public photos</b>: for <b>${of100(tested.right)}%</b> it found the right category, and for <b>${of100(tested.litter)}%</b> whether there is litter or not.`]);
parts['measured-faq'] = raw([`Σε ${tested.photos} δημόσιες φωτογραφίες βρήκε τη σωστή κατηγορία στο ${of100(tested.right)}%.`, `On ${tested.photos} public photos it found the right category for ${of100(tested.right)}%.`]);
const colour = n => (n > 300 ? 'red' : n > 20 ? 'orange' : 'green'); // as on the app's map: green is what the EU calls a clean beach
parts.beaches = beaches.map(b => {
  const [, en, el, region] = b.site.match(/^(.+?) \((.+?)\), (.+)$/);
  const photo = b.shared_photos[0]?.path;
  return `<li style="--c:var(--${colour(b.litter)});--v:${(b.litter / beaches[0].litter).toFixed(3)}">${photo ? `<img src="app/${esc(photo)}" width="56" height="56" loading="lazy" alt="">` : '<span class="ph"><svg class="i"><use href="#i-waves"/></svg></span>'}
          <span><b>${t([el, en])}</b><small>${t([REGION_EL[region] ?? region, region])}</small></span><span class="bar"><i></i><b data-pop>${b.litter}</b></span></li>`;
}).join('\n          ');
// How the sea has warmed since 1980 (src/preset/sea.json): a stripe a year, in the colours of the app's chart (stripes() in
// src/charts.js). Here they are HTML, so that the words keep their size on a phone; only the line over them is a drawing.
const sea = JSON.parse(fs.readFileSync('src/preset/sea.json', 'utf8')), warmest = [...css.matchAll(/\.ch \.s\d+ \{ fill: (oklch\([^)]+\))/g)].map(m => m[1]);
const comma = x => String(x).replace('.', ','), degrees = (v, sign = '') => t([`${sign}${comma(v.toFixed(1))} °C`, `${sign}${v.toFixed(1)} °C`]); // decimals in Greek
const warming = years => {
  const { then, now } = decades(years), n = years.length, lo = Math.min(...years), up = v => 8 + (v - lo) / (Math.max(...years) - lo) * 84, line = `<path d="M${years.map((v, i) => `${i + .5} ${(100 - up(v)).toFixed(1)}`).join('L')}"/>`;
  return `<div class="stripes" aria-hidden="true"><div>${shades(years).map(s => `<i style="--c:${warmest[s]}"></i>`).join('')}<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none">${line}${line}</svg>
          <b style="bottom:${up(Math.max(...years.slice(0, 13))).toFixed(1)}%">${degrees(then)}</b><b style="top:${(100 - up(Math.min(...years.slice(-13)))).toFixed(1)}%">${degrees(now)}</b></div>
          <p>${years.map((_, i) => (i % 10 && i < n - 1 ? '' : `<span style="left:${((i + .5) / n * 100).toFixed(1)}%">${sea.since + i}</span>`)).join('')}</p></div>`;
};
const ours = through(sea, 37.905, 23.715), last = sea.since + ours.years.length - 1; // the coast next to the school
parts.warming = `<figcaption><div><h3>${t(['Η θάλασσά μας ζεσταίνεται', 'Our sea is getting warmer'])}</h3>
          <p>${t([`Κάθε λωρίδα είναι ένας χρόνος, από το ${sea.since} ως το ${last}: μπλε όταν η θάλασσα κοντά στην ακτή μας ήταν πιο κρύα από τον μέσο όρο, κόκκινη όταν ήταν πιο ζεστή. Τη δεκαετία του ${sea.since} είχε κατά μέσο όρο ${comma(ours.then.toFixed(1))} °C, τα τελευταία δέκα χρόνια ${comma(ours.now.toFixed(1))} °C. Στην εφαρμογή θα το δείτε για κάθε παραλία.`,
    `Every stripe is a year, from ${sea.since} to ${last}: blue when the sea near our coast was colder than the average, red when it was warmer. In the ${sea.since}s it was ${ours.then.toFixed(1)} °C on average, in the last ten years ${ours.now.toFixed(1)} °C. In the app you can see this for every beach.`])}</p></div>
          <p><b>${degrees(ours.more, '+')}</b>${t([`από τη δεκαετία του ${sea.since}`, `since the ${sea.since}s`])}</p></figcaption>
        ${warming(ours.years)}`;
// Data story (data.html): what the reference surveys say about Greek beaches. Every number is computed here.
// Item and material names come from the app's own strings.
const names = Object.fromEntries([...fs.readFileSync('src/i18n.js', 'utf8').matchAll(/\b((?:it|mat)_\w+): \['([^']*)', '([^']*)'\]/g)].map(m => [m[1], [m[2], m[3]]]));
const pct = (x, of) => `${Math.round((x / of) * 100)}%`;
const median = xs => { const v = [...xs].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
const sites = Map.groupBy(presets, r => r.site);
const latest = [...sites.values()].map(rs => rs.reduce((a, b) => (b.visited_at > a.visited_at ? b : a)));
const over = latest.filter(r => r.litter > 20).length;
const sumOf = (key, of = presets) => of.reduce((acc, r) => { for (const [k, x] of Object.entries(r[key] ?? {})) acc[k] = (acc[k] ?? 0) + x; return acc; }, {});
const itemSum = sumOf('items'), itemAll = Object.values(itemSum).reduce((a, b) => a + b, 0);
const withItems = presets.filter(r => r.items).length;
const from = origins([...sites.values()].map(rs => sumOf('items', rs))); // the same as in the app: every beach counts the same
const topItems = Object.entries(itemSum).filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1]).slice(0, 10);
const matSum = sumOf('materials'), matAll = Object.values(matSum).reduce((a, b) => a + b, 0);
const mats = Object.entries(matSum).sort((a, b) => b[1] - a[1]);
const ranked = [...latest].sort((a, b) => b.litter - a.litter);
const yearsOf = Map.groupBy(presets, r => r.visited_at.slice(0, 4));
const yearRows = [...yearsOf.entries()].sort().map(([y, rs]) => [y, median(rs.map(r => r.litter)), rs.length]);
const temps = presets.map(r => r.temp).filter(x => x != null), phs = presets.map(r => r.ph).filter(x => x != null);
const seas = latest.map(r => through(sea, r.lat, r.lon)), together = sea.years.map((_, i) => seas.reduce((sum, s) => sum + s.years[i], 0) / seas.length), mores = seas.map(s => s.more), decade = decades(together);
const hottest = [...new Set(seas.map(s => sea.since + s.years.indexOf(Math.max(...s.years))))]; // the warmest year of each beach: at all of them the same one
const name = r => r.name ?? [r.site, r.site], area = r => r.area ?? ['', ''];
const bars = (rows, max, cls = '', unit = '') => `<ul class="bars ${cls}">${rows.map(([label, x, note = '', c]) => `
      <li style="--v:${(x / max).toFixed(3)}${c ? `;--c:var(--${c})` : ''}"><span>${label}</span><i></i><b>${x.toLocaleString('en-US').replace(/,/g, '\u202f')}${unit}</b>${note ? `<small>${note}</small>` : ''}</li>`).join('')}</ul>`;
const beachRow = r => [`${t(name(r))} <small>${t(area(r))}, ${r.visited_at.slice(0, 4)}</small>`, r.litter, '', colour(r.litter)];
const [y0, y1] = [Math.min(...years), Math.max(...years)];
const mid = median(latest.map(r => r.litter));
parts.story = `
    <section>
      <h1>${t(['Τι λένε τα δεδομένα για τις ελληνικές παραλίες', 'What the data says about Greek beaches'])}</h1>
      <p class="lead">${t([`${presets.length} δημοσιευμένες καταγραφές απορριμμάτων σε ${sites.size} ελληνικές παραλίες, από το ${y0} έως το ${y1}. Όλοι οι αριθμοί είναι αντικείμενα ανά 100 m ακτής.`,
        `${presets.length} published litter records on ${sites.size} Greek beaches, from ${y0} to ${y1}. Every number is items per 100 m of shore.`])}</p>
      <div class="facts">
        <p><b>${over}/${sites.size}</b>${t(['παραλίες πάνω από το όριο της ΕΕ (20 ανά 100 m) στην τελευταία τους μέτρηση', 'beaches above the EU limit (20 per 100 m) at their latest record'])}</p>
        <p><b>${mid}</b>${t([`αντικείμενα σε μια τυπική παραλία (διάμεσος), ${Math.round(mid / 20)} φορές το όριο`, `items on a typical beach (the median), ${Math.round(mid / 20)} times the limit`])}</p>
        <p><b>${pct(itemSum.butts, itemAll)}</b>${t(['όλων των αντικειμένων είναι αποτσίγαρα', 'of all items are cigarette butts'])}</p>
        <p><b>${pct(matSum.plastic, matAll)}</b>${t(['είναι πλαστικό', 'is plastic'])}</p>
      </div>
    </section>
    <section>
      <h2>${t(['Τι βρίσκουμε', 'What we find'])}</h2>
      <p>${t([`Τα 10 πιο συχνά αντικείμενα: μέσος όρος ανά 100 m στις ${withItems} καταγραφές που τα μετρούν ένα ένα.`, `The 10 most common items: average per 100 m over the ${withItems} records that count them one by one.`])}</p>
      <div class="plot">${bars(topItems.map(([k, x]) => [t(names['it_' + k] ?? [k, k]), Math.round(x / withItems)]), topItems[0][1] / withItems)}</div>
    </section>
    <section>
      <h2>${t(['Από πού έρχονται', 'Where it comes from'])}</h2>
      <p>${t([`Κάθε είδος έχει έναν συνηθισμένο δρόμο ως την παραλία. Εδώ είναι ο μέσος όρος ${from.beaches} παραλιών: κάθε παραλία μετρά το ίδιο, όσο βρώμικη κι αν είναι. Για το υπόλοιπο ${pct(from.other, 1)} ο δρόμος δεν είναι γνωστός.`,
        `Each type has a usual way to the beach. This is the average of ${from.beaches} beaches: each counts the same, however dirty it is. For the other ${pct(from.other, 1)} the way is unknown.`])}</p>
      <div class="plot">${bars(from.ways.map(s => [t(s.name), Math.round(s.share * 100), t(s.way)]), from.ways[0].share * 100, '', '%')}</div>
      <p class="ctas"><a class="btn" href="app/#ways">${t(['Τι μπορεί να τα σταματήσει', 'What can stop it'])}</a></p>
    </section>
    <section>
      <h2>${t(['Από τι είναι φτιαγμένα', 'What they are made of'])}</h2>
      <div class="plot"><div class="mats" aria-hidden="true">${mats.map(([k, x]) => `<i class="m-${k}" style="flex:${(x / matAll).toFixed(4)}"></i>`).join('')}</div>
      <ul class="legend">${mats.filter(([, x]) => x / matAll >= 0.005).map(([k, x]) => `<li><i class="m-${k}"></i>${t(names['mat_' + k] ?? [k, k])} <b>${pct(x, matAll)}</b></li>`).join('')}</ul></div>
      <p>${t(['Το πλαστικό δεν εξαφανίζεται: σπάει σε όλο και μικρότερα κομμάτια, τα μικροπλαστικά, που τα τρώνε τα ψάρια.', 'Plastic does not go away: it breaks into ever smaller pieces, microplastics, which fish eat.'])}</p>
    </section>
    <section>
      <h2>${t(['Οι πιο βρώμικες και οι πιο καθαρές', 'The dirtiest and the cleanest'])}</h2>
      <p>${t(['Η τελευταία μέτρηση κάθε παραλίας. Πράσινο: έως 20, το όριο της ΕΕ. Πορτοκαλί: έως 300. Κόκκινο: περισσότερα.',
        'The latest record of each beach. Green: up to 20, the EU limit. Orange: up to 300. Red: more.'])}</p>
      <div class="plot two">
        <div><h3>${t(['Πιο πολλά απορρίμματα', 'Most litter'])}</h3>${bars(ranked.slice(0, 5).map(beachRow), ranked[0].litter)}</div>
        <div><h3>${t(['Πιο λίγα απορρίμματα', 'Least litter'])}</h3>${bars(ranked.slice(-5).reverse().map(beachRow), Math.max(...ranked.slice(-5).map(r => r.litter)))}</div>
      </div>
    </section>
    <section>
      <h2>${t(['Χρονιά με τη χρονιά', 'Year by year'])}</h2>
      <p>${t(['Η τυπική (διάμεση) καταγραφή κάθε χρονιάς. Κάθε χρονιά μετρήθηκαν άλλες παραλίες, οπότε δεν είναι τάση: δείχνει όμως ότι το πρόβλημα δεν έφυγε.',
        'The typical (median) record of each year. Different beaches were counted each year, so this is not a trend: it does show that the problem has not gone away.'])}</p>
      <div class="plot">${bars(yearRows.map(([y, m, n]) => [y, m, t([`${n} καταγραφές`, `${n} records`])]), Math.max(...yearRows.map(r => r[1])), 'years')}</div>
    </section>
    <section>
      <h2>${t(['Η θάλασσα ζεσταίνεται', 'The sea is getting warmer'])}</h2>
      <p>${t([`Κάθε λωρίδα είναι ένας χρόνος, από το ${sea.since} ως το ${last}: η μέση θερμοκρασία της θάλασσας στις ${sites.size} παραλίες. Τη δεκαετία του ${sea.since} είχε ${comma(decade.then.toFixed(1))} °C, τα τελευταία δέκα χρόνια ${comma(decade.now.toFixed(1))} °C. Έχει ζεσταθεί σε κάθε παραλία, από ${comma(Math.min(...mores).toFixed(1))} έως ${comma(Math.max(...mores).toFixed(1))} °C${hottest.length === 1 ? `, και σε όλες ο πιο ζεστός χρόνος ήταν το ${hottest[0]}` : ''}.`,
        `Every stripe is a year, from ${sea.since} to ${last}: the average temperature of the sea at the ${sites.size} beaches. In the ${sea.since}s it was ${decade.then.toFixed(1)} °C, in the last ten years ${decade.now.toFixed(1)} °C. It has warmed at every beach, by ${Math.min(...mores).toFixed(1)} to ${Math.max(...mores).toFixed(1)} °C${hottest.length === 1 ? `, and at all of them ${hottest[0]} was the warmest year` : ''}.`])}</p>
      <div class="plot">${warming(together)}</div>
    </section>
    <section class="words">
      <h2>${t(['Θερμοκρασία και pH', 'Temperature and pH'])}</h2>
      <p>${t([`Τις μέρες των καταγραφών η θάλασσα είχε από ${comma(Math.min(...temps).toFixed(1))} έως ${comma(Math.max(...temps).toFixed(1))} °C και pH γύρω στο ${comma(median(phs.map(x => x * 100)) / 100)}. Η θάλασσα απορροφά διοξείδιο του άνθρακα από τον αέρα και το pH της πέφτει σιγά σιγά: η οξίνιση των ωκεανών.`,
        `On the days of the records the sea was ${Math.min(...temps).toFixed(1)} to ${Math.max(...temps).toFixed(1)} °C, with a pH of about ${median(phs.map(x => x * 100)) / 100}. The sea absorbs carbon dioxide from the air and its pH slowly falls: ocean acidification.`])}</p>
    </section>
    <section class="words">
      <h2>${t(['Η δική σας παραλία', 'Your own beach'])}</h2>
      <p>${t(['Μετρήστε 100 m της παραλίας σας ανά είδος, με την εφαρμογή, και δείτε πώς συγκρίνεται με αυτές τις παραλίες.', 'Count 100 m of your own beach by type, with the app, and see how it compares with these beaches.'])}</p>
      <p class="ctas"><a class="btn primary" href="app/#community">${t(['Ο κοινός χάρτης', 'The common map'])}</a> <a class="btn" href="teachers.html">${t(['Για εκπαιδευτικούς', 'For teachers'])}</a></p>
    </section>
    <section class="words">
      <h2>${t(['Πηγές και μέθοδος', 'Sources and method'])}</h2>
      <ul>
        <li>${t(['Απορρίμματα', 'Litter'])}: <a class="link" href="https://emodnet.ec.europa.eu/geonetwork/srv/api/records/7789d2d1-5076-47ab-bf23-c37661a37468">EMODnet Chemistry, Beach litter Mediterranean 2024</a> ${t(['(παρακολούθηση της ΕΕ και εθελοντικοί καθαρισμοί) και', '(EU monitoring and volunteer clean-ups) and'])} <a class="link" href="https://mio-ecsde.org/wp-content/uploads/2019/03/ML-on-Med-beaches_Report_final-2.pdf">MIO-ECSDE & HELMEPA (2019)</a>.</li>
        <li>${t(['Θερμοκρασία θάλασσας: NOAA OISST v2.1, από δορυφόρους, την ημέρα της καταγραφής.', 'Sea temperature: NOAA OISST v2.1, from satellites, on the day of the record.'])}</li>
        <li>${t([`Η θάλασσα από το ${sea.since}: Copernicus`, `The sea since ${sea.since}: Copernicus`])} <a class="link" href="https://doi.org/10.24381/cds.adbb2d47">ERA5</a>, ${t(['στο πιο κοντινό σημείο της θάλασσας, κατά μέσο όρο κάθε χρόνου. Οι λωρίδες είναι ιδέα του', 'at the nearest spot of the sea, as an average of each year. The stripes are an idea of the'])} <a class="link" href="https://www.reading.ac.uk/en/planet/climate-resources/climate-stripes">University of Reading</a>.</li>
        <li>${t(['pH: Copernicus Marine, μηνιαία εκτίμηση για την περιοχή.', 'pH: Copernicus Marine, monthly estimate for the area.'])}</li>
        <li>${t(['Όπου μετρήθηκαν πολλά κομμάτια των 100 m την ίδια μέρα, κρατάμε τον μέσο όρο τους.', 'Where several 100 m sections were counted on the same day, we keep their average.'])}</li>
        <li>${t(['Όριο της ΕΕ για καθαρή παραλία, 20 αντικείμενα ανά 100 m', 'EU limit for a clean beach, 20 items per 100 m'])}: <a class="link" href="https://publications.jrc.ec.europa.eu/repository/handle/JRC121707">JRC (2020), A European threshold value and assessment method for macro litter on coastlines</a>.</li>
      </ul>
    </section>`;
const story = path.join(out, 'data.html');
fs.writeFileSync(story, fs.readFileSync(story, 'utf8').replace('<!--@story-->', parts.story));

// Teacher pack (teachers.html): the worksheet lists the same item types as the app's "Count by type".
const itemKeys = JSON.parse(/const ITEM_KEYS = (\[[^\]]+\])/.exec(fs.readFileSync('src/app.js', 'utf8'))[1].replace(/'/g, '"').replace(/\s+/g, ' '));
const teach = path.join(out, 'teachers.html');
fs.writeFileSync(teach, fs.readFileSync(teach, 'utf8').replace('<!--@worksheet-->',
  itemKeys.map(k => `<tr><th>${t(names['it_' + k])}</th><td></td><td></td></tr>`).join('\n          ')));

const home = path.join(out, 'index.html');
fs.writeFileSync(home, fs.readFileSync(home, 'utf8').replace(/<!--@([\w-]+)-->/g, (_, k) => {
  if (!(k in parts)) throw new Error(`index.html: no build part named ${k}`);
  return parts[k];
}));

// Not-found page: the privacy page's frame with a short message. GitHub Pages serves it at any
// depth, so every local link is made absolute.
const privacy = fs.readFileSync(path.join(out, 'privacy.html'), 'utf8');
fs.writeFileSync(path.join(out, '404.html'), privacy
  .replace(/<title.*<\/title>/, '<title>404 · BlueGuardian AI</title>')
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

// A number and its unit stay on one line: "100 m" gets a space at which a line cannot end. So do "20 ανά 100 m" and
// "γι’ αυτό". Only in the texts: in the 3D code "vec3 m" is something else.
for (const f of ['index.html', 'data.html', 'teachers.html', 'privacy.html', 'app/i18n.js', 'app/quiz.js', 'app/ideas-data.js']) {
  const file = path.join(out, f);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/([\d}]) (m|km|cm|MB|°C|μέτρα|metres)(?!\w)/g, '$1\u00a0$2')
    .replace(/([\d}]) (ανά|per) (?=\d)/g, '$1\u00a0$2\u00a0').replace(/([α-ω]’) (?=[α-ωά-ώ])/g, '$1\u00a0'));
}

// English address /en/: the same page with English first and English titles, so search engines and
// link previews show it in English. Every local link is made absolute, as on the not-found page.
const must = (s, re, to) => {
  if (!re.test(s)) throw new Error(`${re} not found`);
  return s.replace(re, to);
};
const enText = 'From knowledge to action for cleaner seas. A student ecosystem of the 3rd Junior High School of Argyroupoli.';
const enAlt = 'BlueGuardian AI: a sea turtle and seven steps, from Observe to Inspire. 3rd Junior High School of Argyroupoli';
let en = must(fs.readFileSync(home, 'utf8'), /<html lang="el">/, '<html lang="en">');
en = must(en, /(<link rel="canonical" href=")[^"]*"/, '$1https://blueguardianai.gr/en/"');
for (const [k, v] of Object.entries({
  description: 'BlueGuardian AI: a student ecosystem from observation to action. Photos, sensors, AI and Copernicus for cleaner seas.',
  'og:description': enText, 'twitter:description': enText, 'og:image:alt': enAlt, 'twitter:image:alt': enAlt,
  'og:url': 'https://blueguardianai.gr/en/', 'og:locale': 'en_US', 'og:locale:alternate': 'el_GR',
})) en = must(en, new RegExp(`(<meta (?:name|property)="${k}" content=")[^"]*"`), `$1${v}"`);
en = must(en, / alt="([^"]*)" data-alt="([^"]*)"/g, ' alt="$2" data-alt="$1"');
fs.mkdirSync(path.join(out, 'en'));
fs.writeFileSync(path.join(out, 'en/index.html'), en.replace(/(href|src|poster)="(?!https?:|#|mailto:|data:|\/)(\.\/)?/g, '$1="/'));

// Browsers keep site files for up to 10 minutes; a build stamp in the URL makes every deploy load fresh.
const version = Date.now().toString(36);
for (const f of ['index.html', 'en/index.html', 'privacy.html', '404.html', 'poster.html', 'data.html', 'teachers.html']) {
  const file = path.join(out, f);
  fs.writeFileSync(file, silent(fs.readFileSync(file, 'utf8')).replace(/(site\.css|site\.js|app\/theme\.js)"/g, `$1?v=${version}"`)
    .replace(/(video\/demo-\w+\.\w+)"/g, (_, film) => `${film}?v=${fingerprint(fs.readFileSync(path.join(out, film)))}"`)); // big: a new address only for a new film
}
// The app's files too: Cloudflare tells browsers to keep scripts and styles for 4 hours. In the page every local script
// and style, in the scripts every './name.js' or './name.json' (all addresses there are relative to the page).
const code = new Set();
const stamp = (file, re) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(re, (_, start, name, end) => {
  code.add(name);
  return `${start}${name}?v=${version}${end}`;
}));
stamp(page, /((?:src|href)=")([\w/.-]+\.(?:js|css))(")/g);
const scripts = fs.readdirSync(path.join(out, 'app')).filter(f => f.endsWith('.js') && f !== 'sw.js');
for (const f of scripts) stamp(path.join(out, 'app', f), /(['"]\.\/)([\w/.-]+\.(?:js|json))(['"])/g);
code.delete('sw.js');
code.add('older.js'); // theme.js asks for it, with its own version
// The browser finds the modules one inside the other; naming them in the page loads them all at once.
const modules = new Set(scripts.flatMap(f => [...fs.readFileSync(path.join(out, 'app', f), 'utf8').matchAll(/ from '\.\/([^']+)'/g)].map(m => m[1])));
fs.writeFileSync(page, must(fs.readFileSync(page, 'utf8'), /<\/head>/, `${[...modules].map(f => `  <link rel="modulepreload" href="${f}">\n`).join('')}</head>`));

// What the app needs without internet: read by the app (offline.json) and by its service worker (sw.js).
const list = (dir, keep = () => true) => fs.readdirSync(path.join(out, 'app', dir)).filter(keep).map(f => [`${dir}/${f}`, sizeOf(`${dir}/${f}`)]);
const ai = [...model, ...runtimeFiles.map(f => [f, sizeOf(f)])];
const media = [...list('img'), ...list('lab'), ...list('kit'), ...list('demo', f => f.endsWith('.jpg')), ...list('preset', f => f.endsWith('.jpg')), ...list('space'), ...list('duel', f => !f.endsWith('.txt')),
  ...['libheif.js', 'libheif.wasm'].map(f => [heif + f, sizeOf(heif + f)])];
fs.writeFileSync(path.join(out, 'app/offline.json'), JSON.stringify({ runtime, model, heif, ai, media }));
const sw = path.join(out, 'app/sw.js');
fs.writeFileSync(sw, must(fs.readFileSync(sw, 'utf8'), /const BUILD = .*/, `const BUILD = ${JSON.stringify({ version,
  app: [...[...code].map(f => `${f}?v=${version}`), 'manifest.webmanifest', '../build/favicon.png', '../build/icon.png'], ai, media })};`));

const size = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .reduce((n, e) => n + (e.isFile() ? fs.statSync(path.join(e.parentPath, e.name)).size : 0), 0);
console.log(`dist/web: ${(size(out) / 1e6).toFixed(0)} MB`);
