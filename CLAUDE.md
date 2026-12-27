# BlueGuardian AI

A school project against beach litter. Website only: no desktop apps.

- `site/` is the landing page at blueguardianai.gr. `site/poster.html` is the printable A4 poster.
- `src/` is the web app, served at `/app/`. The AI (CLIP, onnxruntime-web) runs in the browser, in a thread of its own (`src/ai/worker.js`).
- `src/ai/classes.json` holds the AI's categories: 12 descriptions each, in English (what the AI compares photos with) and Greek (what people read). After changing one, run `npm run prepare-model` and then `npm run measure-ai`: keep the change only if the AI is right at least as often. The README quotes the result.
- `src/ai/nothing.json` is the same for "something else" (neither a beach nor litter). `measure-ai` also writes `src/ai/measured.json`, which the app shows.
- `src/demo/` holds the example beach's photos, and `read.json`: what the AI sees in them, so the example is there before the AI has been downloaded. After changing a photo: `npm run build:web`, then `npm run read-example`.
- `src/present.js` is the presentation: slides from the app's own data with a list to jump to any of them, also as a PDF (the browser prints `#slides`) and running by themselves. Its link is `app/#present`; `app/#present-twin` starts at a slide, and that is where a reload goes on. `src/preset/greece.json` is its map of Greece, so it needs no internet. The app's maps have it too, while their pictures do not come (`outline()` in `src/app.js`). `scripts/build-greece.py` makes it from Copernicus Sentinel-2 data, with every island from 1.5 km² on (free outlines lack many, Kastellorizo too); the borders are Natural Earth's.
- `src/poster.js` is the poster for a stand: one A3 sheet from the presentation's data (`slideData()` in `src/app.js`) and parts. Its button is on the Data page. The words must fit with the wide letters of some computers too: the two beaches get the height that is left.
- `src/model.js` draws the 3D Lab models with WebGL, from the printable files in `src/lab/` (`src/stl.js` reads them), for the Lab page and the presentation. Without WebGL the model's photo stays.
- `src/ideas-data.js` has the Lab's 12 designs and, in `SOURCES`, how each kind of litter usually gets to the sea and which design stops it there. `showWays()` in `src/ideas.js` shows that for a beach on the Lab page (link: `app/#ways`), and there is a slide about it. The pieces' pictures are in `src/img/litter.webp`, a row for each kind in the order of `SOURCES`.
- `scripts/litter.mjs` draws that picture and the beach of the welcome window (`src/img/beach.webp`, and `beach-litter.webp`, which is swept off it) with the Digital Twin's own code: `npm run build:web && node scripts/litter.mjs`. By hand, after changing the order of `SOURCES`, `src/shapes.js` or `src/shore.js`.
- `src/twin.js` is the Digital Twin: a beach in miniature as it was at each visit, on its own page and on a slide. `src/shore.js` draws it with WebGL. `src/shapes.js` has the things on it and decides what lies where (no DOM: `test/twin.test.mjs`). `src/gl.js` is what `src/shore.js` and `src/model.js` share. Without WebGL the beach is drawn flat, from above. Only what was counted may lie on the sand; the year ahead is an estimate, and its pieces are see-through.
- `src/plan.js` works out how fast litter comes back to a beach (a straight line through its own counts), when it is over the EU limit again and how often to clean it (no DOM: `test/plan.test.mjs`). `src/ahead.js` shows it: a slider with a chart next to the twin, and on a slide (link: `app/#plan`). It is always called an estimate.
- `src/sea.js` says how warm the sea usually is at a place and in a month: for the twin, the temperature chart and the visit form. It also says how warm every year since 1980 was: a stripe each (`stripes()` in `src/charts.js`) on the dashboard, in the window of a beach and on a slide, and the same in HTML on the website and its data page (`warming()` in `scripts/build-web.mjs`). Its data, `src/preset/sea.json`, comes from Copernicus (ERA5): `scripts/build-sea.py`.
- `scripts/ar.mjs` makes two more files of every 3D Lab model during the build, with which a phone shows it on a real table: a `.glb` for Android (Scene Viewer) and a `.usdz` for iPhones (AR Quick Look). The button for it is `onTable()` in `src/model.js`. No test here has a real phone: try one after changing this.
- `src/space.js` shows the coast from space, in 2017 and in 2026, with a line to drag between the two photos: the twin goes up to them and comes down again, the presentation has them on a slide (link: `app/#space`), and so has the website, for the coast around the school. `scripts/build-space.py` takes the photos from Copernicus Sentinel-2 into `src/space/`; `src/preset/space.json` says where and when each was taken.
- `src/charts.js` draws the charts as SVG, for the dashboard, the comparison and the printed report. The smoke test fails if a chart's texts overlap or run out of it.
- `src/why.js` shows what the AI sees in a photo and why (`src/ai/scan.js` cuts the photo into pieces). `src/live.js` is the live camera.
- `src/duel.js` is "You or the AI?": a visitor and the AI sort the same ten photos. It opens from the AI page, the slide about how often the AI is right, and the website (link: `app/#duel`). Its 24 photos are among the 405 of `measure-ai`: `scripts/duel.json` says which, who took them and what they show, and `scripts/duel.mjs` cuts them and writes `src/duel/`, with what the AI sees in them: `npm run build:web && node scripts/duel.mjs`, by hand, after changing one or the AI's descriptions. The AI must be right on them about as often as on all 405: `test/duel.test.mjs`.
- `src/kit.js` takes the readings of the Smart Monitoring Kit straight into a visit, and onto their slide of the presentation, over USB (Web Serial) or Bluetooth. Its table `SENSORS` says what a kit may measure and how a board may call it; each has its field in the visit's form. The programs for its boards are in `src/kit/`. The smoke test uses a pretend board: try a real one after changing it.
- `address()` in `src/app.js` writes the browser's address and its history: a step for every page somebody goes to. The browser's "back" (`popstate`) closes the window on top, turns the presentation one slide back, or goes to the page before. Who writes the address elsewhere keeps `history.state`. Try a change with the real button, not with `history.back()`: browsers treat the two differently.
- `inside` in `src/model.js`: a link in a chat has opened the app in the small browser of another app (Messenger, Instagram). What is recorded there never reaches Chrome or Safari, so the visit form, the dashboard and the Data page advise to open the app there. No test here has such an app.
- `src/count.js` is counting on the beach, from the visit's form: a picture for every kind of litter, one press for every piece. The numbers stand in the form's own fields. Its pictures are those of the ways (`src/img/litter.webp`).
- Groups of a class bring a visit each, often of the same beach and day. `together()` in `src/stats.js` finds them, and the Visits page asks whether they have shared the same 100 metres. Then `united()` makes one visit of them, with the sum: its `parts` say of which, so that their copies do not come back. `same` on a visit: each of them has counted all of it, and the last one counts.
- `uncopied()` in `src/app.js`: visits exist only on their device, so the dashboard mentions those that are in no backup, or were changed since. `localStorage.autoCopy`: a backup comes by itself after every visit.
- The AI reads photos while people use the app. `photoRead()` in `src/app.js` draws only what says something about that photo, `put()` only the parts of a box that have changed, and `analyzeAll()` waits while a finger or the mouse button is down: a button that comes anew between pressing and letting go loses the press.
- `src/exif.js` reads when and where a photo was taken, and `fillFromPhotos()` in `src/app.js` puts it into the visit's form. The stored photo no longer has it.
- `src/heic.js` opens the photos. An iPhone's HEIC opens only in Safari: elsewhere libheif does it, in `src/heic-worker.js`.
- `src/card.js` draws the pictures to share: a beach of the community map, or the result of an action.
- `src/sw.js` keeps the app, the AI and the pictures for use without internet. The build writes its file lists. It also receives the photos that somebody sends to the installed app from an Android phone's gallery ("Share", `share_target` in `src/manifest.webmanifest`): they open in a visit. The smoke test sends them with a form; no test here has a real phone.
- `src/theme.js` runs before everything else, on every page: the theme, `src/older.js` for older browsers, and a new try when a file of the page did not arrive (after three, the app says so: `.no-start`). It must stay in the language of 2018.
- `src/older.js` helps browsers from before the summer of 2024 (an iPhone 8, Windows 7): it puts simpler styles in the place of what they do not know, and brings the functions they lack. Only they get it (`src/theme.js`). Use new CSS as before, but `test/older.test.mjs` says when it has to learn something. From Chrome 104, Firefox 104 and Safari 15.4 on; the AI from Firefox 114 and Safari 16.4 on.
- `supabase/` holds the shared community map: the `share` edge function and the `shared_visits` table.
- `scripts/build-web.mjs` builds everything into `dist/web`. It also:
  - fills the `<!--@name-->` spots in `site/index.html`,
  - writes `/en/`, the English copy of the landing page,
  - draws the poster's QR code,
  - cuts the AI model into parts, so an interrupted download can go on.
- `lab3d/` holds the 3D Innovation Lab models as Sculta scripts. `node lab3d/build.mjs` renders each into `src/img/lab-<id>.jpg` (Blender) and exports `src/lab/<id>.stl`. Run it by hand after changing a model; it is not part of the website build.
- `scripts/record.mjs` (`npm run record`) films the website's demo video from the real app, in both languages. Run it by hand after changing how the app looks. `scripts/chrome.mjs` is the headless Chrome that it, the pictures and the check share.
- `scripts/pictures.mjs` (`npm run pictures`) takes the READMEs' pictures, their banner and GitHub's social preview from the real app into `.github/assets/`. The card for installing the app (`src/manifest.webmanifest`) shows five of them. By hand, like the video. Somebody then has to upload the social preview in GitHub's settings.
- `scripts/build-presets.py` rebuilds `src/preset/beaches.json`, the community map's reference beaches. Sources: EMODnet litter, NOAA OISST sea temperature, Copernicus pH.

## Rules

- **No person names.** Name the school and the team only: 3ο Γυμνάσιο Αργυρούπολης / 3rd Junior High School of Argyroupoli. No student, teacher or event names.
- **Never mention "Sea Symphony".** It was an old project. The game is called "Save Symphonia Bay".
- **Greek and English everywhere.** The app's text goes in `src/i18n.js`. The site's text goes in `<span lang="el">` / `<span lang="en">` pairs.
- **The landing page follows the team's idea deck** (BlueGuardianIDEA.pptx, not in the repo): one section per slide.
- **Colours:**
  - Use OKLCH for palettes, for colour-to-colour gradients and for mixes with `transparent`.
  - Use OKLab for mixes with white, black or the neutral `--bg` / `--surface` / `--text`: an OKLCH mix there turns pink.
  - Every neutral has hue 255.
  - The maps' pins and the AI's categories (`classes.json`) must differ for every kind of colour blindness and in grey, on a black-and-white printer: `test/eyes.test.mjs` says when two look alike.
  - A projector in a bright room shows black as grey. So the quieter words and lines of the slides (`#present`) are stronger than a page's, and L or a button there changes to the light theme, which reads better then.
  - Windows' contrast themes (`forced-colors`) replace all colours. An empty mark that says something only with its colour is an `<i>`: those keep it. Anything else needs a rule at the end of `src/style.css`.
- Dates for people go through `dated()` in `src/i18n.js`: its words stay in one line.
- A browser that translates a page changes `<html lang>` and puts every text into `<font>`s of its own. So nothing may be decided by words read from the page, and every `<option>` needs a `value`.
- Safari: no test here runs it. Its engine may leave a page empty after `document.startViewTransition()`, and draw a layer with `mix-blend-mode` as if it had none, so that it covers what lies under it. `test/events.test.mjs` watches both.
- Do not add a like button, avatar hover effects or confetti. The team turned them down.

## Check, then deploy

Run all three before every commit, and fix any failure:

```sh
npm test            # the maths (AI, charts, saving, the game) and the texts in both languages
npm run build:web   # build dist/web
npm run check       # headless Chrome smoke test of the built site and app
```

`npm run web` builds the site and serves it at http://localhost:8080.

A push to `main` deploys. The GitHub Actions `release` workflow tests, builds, runs the check, then publishes to blueguardianai.gr. So push only when the team asks.
