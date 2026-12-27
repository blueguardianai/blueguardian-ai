<a href="https://blueguardianai.gr/"><img src=".github/assets/banner-en.png" alt="BlueGuardian AI: from knowledge to action, for cleaner seas"></a>

<div align="center">

[![Build](https://img.shields.io/github/actions/workflow/status/blueguardianai/blueguardian-ai/release.yml?style=flat-square&label=build)](https://github.com/blueguardianai/blueguardian-ai/actions/workflows/release.yml)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fblueguardianai.gr&style=flat-square&label=blueguardianai.gr)](https://blueguardianai.gr/)
[![MIT](https://img.shields.io/github/license/blueguardianai/blueguardian-ai?style=flat-square&color=0b5cad&label=license)](LICENSE)

### [Open in the browser →](https://blueguardianai.gr/app/)

Works on any computer, tablet or phone. Free, no account, nothing to install.


[Website](https://blueguardianai.gr/en/) ·
[Video](https://blueguardianai.gr/en/#app) ·
[Privacy](https://blueguardianai.gr/privacy.html) ·
[Ελληνικά](README.md)

</div>

## What it does

| | |
|---|---|
| **Visits** | Each trip to the beach: a spot on the map, the date, water temperature, pH, litter count and photos. On the beach you count with pictures: one press for every piece. If the groups of a class share the 100 metres among them, their visits become one. If the photos know when and where they were taken, they fill in the form. An iPhone's photos (HEIC) open in every browser too. |
| **Smart Monitoring Kit** | The Arduino or the micro:bit connects by USB or Bluetooth, and the readings go into the visit by themselves, or show live in the presentation: temperature and pH and, with the sensors for them, salinity, turbidity, light and sound. A micro:bit V2 on its own already measures light and sound. The programs for both boards are in [`src/kit/`](src/kit/). |
| **BlueVision AI** | Sorts every photo into Clean Beach, Plastic Waste, Other Waste or Natural Materials, and always shows how confident it is. A picture from any website can be tried at once, with copy and paste. |
| **Live camera** | Point the camera at something and the AI says what it sees, several times a second, on the device itself. If it is wrong, press the right category and it learns on the spot. |
| **You or the AI?** | A visitor and the AI sort the same ten photos, and at the end it shows who got more of them right. They are among those we measured the AI with. |
| **Why?** | For every photo the AI shows at which spots it sees litter, and which descriptions the photo fits. |
| **People decide** | Students check the predictions. Every correction becomes an example, and similar photos update straight away. |
| **Before / After** | Puts the state before, the day of the action and the state after side by side, and works out the difference. The result also comes as a picture, ready to be shared. |
| **Digital Twin** | Every beach in miniature, in 3D. On the sand lies what was counted, kind by kind, and from visit to visit you see what the sea brought and what your clean-up took away. Next to it: the kit's readings, how warm the sea usually is there (Copernicus) and what the AI saw. The 65 Greek reference beaches have one too. From the beach it goes up to the satellite: the same coast in 2017 and in 2026, in two real photos by Copernicus Sentinel-2 with a line to drag. |
| **How often to clean?** | From a beach's own counts it works out how fast litter comes back, when the beach goes over the EU limit again and how often a clean-up is enough. Move the slider and see the year ahead, in the chart and on the sand: always as an estimate. The clean-ups can go into your calendar. |
| **Dashboard** | A high-resolution satellite map, charts per beach with the EU limit, a comparison with 65 Greek beaches, how the sea there has warmed since 1980 (Copernicus), and findings in plain language. |
| **Presentation** | The project in full-screen slides, made from your own data: the problem on a map, the AI and the kit live, the result of your action. For a class, an event or a jury, with or without internet; a presentation clicker turns the slides. For the questions afterwards you can go straight to any slide. It also comes as a PDF, and at a stand the slides change by themselves. A little before, one press tries the AI, the camera and the rest on your computer. To rehearse there are about twenty questions you may be asked, with short answers. |
| **3D Innovation Lab** | Design prototypes in Tinkercad for a 3D printer (12 projects, such as the Smart River Gate, Floating Waste Collector and Smart Coastal Station) and track the cycle: design, build, test, measure, improve. It starts from the data: where the litter of each beach comes from (food and drink, smoking, fishing…) and which prototype stops it on its way. Turn every model in 3D with a finger and watch it being printed, layer by layer. A phone puts it on your own table, as big as the print. |
| **Save Symphonia Bay** | A strategy game for the classroom: four roles, few resources and 16 event cards. Three sizes (Mini 5, Classic 8, Big 12 rounds) and three difficulty levels. Data helps, but people decide. At the end you see how the bay did in every round and what each decision changed. |
| **Quiz** | Ten questions about litter in the sea, some of them from the data of the Greek beaches. At the end, what is worth remembering. |
| **Community** | If you want, you share a visit under your school's name. Every shared visit appears on one common map. If you correct it later, you can update it there too, or take it down. |
| **Report and poster** | A printable PDF report per beach, with charts, findings, before/after and a QR code that opens a new visit there. Litter counts are compared with 65 Greek beaches from the EMODnet and MIO-ECSDE & HELMEPA surveys. For your stand there is also an A3 poster with your result: the beach before and after, the problem, the AI and the next step. |
| **For everyone** | In Greek and in English, on phones and computers. It also works with the keyboard alone, with large letters and with the contrast themes of Windows. The buttons, charts and pictures have descriptions for people who listen to the screen instead of looking at it. |
| **Open data** | Export every visit to CSV, and back everything up to one file. |

### On your phone

<table align="center"><tr><td align="center"><img src=".github/assets/m-dash-en.jpg" width="190" alt="Dashboard"><br><sub><b>Dashboard</b></sub></td><td align="center"><img src=".github/assets/m-ai-en.jpg" width="190" alt="BlueVision AI"><br><sub><b>BlueVision AI</b></sub></td><td align="center"><img src=".github/assets/m-compare-en.jpg" width="190" alt="Before / After"><br><sub><b>Before / After</b></sub></td><td align="center"><img src=".github/assets/m-observations-en.jpg" width="190" alt="Counting on the beach: a picture for every kind of litter, and how many were counted"><br><sub><b>Counting on the beach</b></sub></td></tr></table>

### On your computer

<img src=".github/assets/dash-en.jpg" alt="Dashboard: findings in plain language, a map and charts">

<table>
<tr><td align="center" width="50%"><img src=".github/assets/twin-en.jpg" alt="Digital Twin: a beach in miniature with the litter that was counted there, the team's buoy and a satellite, and next to it the kinds of litter"><br><sub><b>Digital Twin</b></sub></td><td align="center" width="50%"><img src=".github/assets/plan-en.jpg" alt="The same beach in a year: the litter we expect on the sand, and next to it how often a clean-up is enough"><br><sub><b>How often to clean?</b></sub></td></tr>
<tr><td align="center" width="50%"><img src=".github/assets/space-en.jpg" alt="The coast from Faliro to Voula from a satellite, on the left as it was in 2017 and on the right as it is in 2026"><br><sub><b>The same coast from space, 2017 and 2026</b></sub></td><td align="center" width="50%"><img src=".github/assets/compare-en.jpg" alt="Before, Action, After comparison"><br><sub><b>Before / After</b></sub></td></tr>
<tr><td align="center" width="50%"><img src=".github/assets/ai-en.jpg" alt="BlueVision AI: photos with a confidence per category"><br><sub><b>BlueVision AI</b></sub></td><td align="center" width="50%"><img src=".github/assets/why-en.jpg" alt="At which spots of the photo it sees litter, and which descriptions the photo fits"><br><sub><b>What the AI sees, and why</b></sub></td></tr>
<tr><td align="center" width="50%"><img src=".github/assets/community-en.jpg" alt="A map with 65 Greek reference beaches"><br><sub><b>Community</b></sub></td><td align="center" width="50%"><img src=".github/assets/present-en.jpg" alt="A slide with the problem on the map of Greece"><br><sub><b>Presentation</b></sub></td></tr>
<tr><td align="center" width="50%"><img src=".github/assets/poster-en.jpg" alt="The top of the poster: 85% less litter, and the beach in miniature before and after the action"><br><sub><b>A poster for your stand</b></sub></td><td align="center" width="50%"><img src=".github/assets/report-en.jpg" alt="The top of the printed report: 85% less litter, with a QR code for the next visit"><br><sub><b>Printed report</b></sub></td></tr>
<tr><td align="center" width="50%"><img src=".github/assets/lab-en.jpg" alt="The Smart River Gate in 3D while it is being printed, layer by layer"><br><sub><b>3D Innovation Lab</b></sub></td><td align="center" width="50%"><img src=".github/assets/game-en.jpg" alt="An event card of the game and the four roles"><br><sub><b>Save Symphonia Bay</b></sub></td></tr>
</table>

## How it works

1. **Observe.** Go to the beach and photograph what you find on the shore.
2. **Measure.** Note the water temperature, pH and how much litter you counted.
3. **Understand.** The AI sorts the photos and the dashboard shows what changes over time.
4. **Act and measure again.** After your action, record again and compare.

On first launch the app offers an example beach and a four-step guide.

## Your data

- Everything stays on your device, in the browser.
- There are no accounts. The AI runs locally.
- Only what you choose is shared, with the "Share" button. See [exactly what, and how to remove it](https://blueguardianai.gr/privacy.html).
- Only the pictures of the maps load from the internet (OpenStreetMap and Esri). Without a connection the maps have the outline of Greece.
- On an Android phone, install the app from the browser's menu: then "Share" in the gallery sends photos straight into a visit.
- The "Data" page makes a backup file, moves your data to another device and brings the visits from a whole class's phones together on one computer.
- Your visits exist only on your device. The app reminds you of those that are in no backup yet and, if you like, keeps one by itself after every visit.
- Older phones and computers work too, with a browser from 2022 or later: Chrome or Edge 104, Firefox 104, Safari 15.4. The AI needs Firefox 114 or Safari 16.4 (2023).
- On an iPhone, an iPad and in Safari on a Mac, the browser may delete what a page has stored if you do not open it for 7 days. Add the app to the home screen before your first visit, or keep a copy: the app reminds you.

## The AI

BlueVision AI is built on CLIP, a pretrained model that compares images with text descriptions.
Nothing was trained from scratch: each category is defined by 12 descriptions in [`src/ai/classes.json`](src/ai/classes.json).

When a student corrects a photo, it is stored as an example.
In later predictions, photos that look like the example lean towards its category ([`src/ai/predict.js`](src/ai/predict.js)).

**How often is it right?** On 405 public photos ([Open Images](https://storage.googleapis.com/openimages/web/index.html)) it finds the right category for 372 (92%), and for 396 (98%) whether there is litter or not. The same photos in the finished app: 378 right in Chrome, 376 in WebKit (Safari's engine) and 370 in Firefox.
Every photo was sorted by eye before the AI answered. 60 of them were not used at all while the descriptions were being written: on those it was right 56 times.
`npm run measure-ai` repeats the measurement, and the app shows the result on its AI page.

| The photo shows | Right | Otherwise the AI said |
|---|---|---|
| Clean beach | 83 of 84 | plastic 1 |
| Plastic | 80 of 91 | other waste 11 |
| Other waste | 101 of 112 | plastic 10, natural materials 1 |
| Natural materials | 108 of 118 | plastic 4, clean beach 3, other waste 3 |

The model is CLIP ViT-B/32 (quantized, 89 MB). It downloads on first use and then runs in the browser.
It has read the example's photos beforehand ([`src/demo/read.json`](src/demo/read.json)), so the example is there at once.

The AI makes mistakes, especially on photos with many objects. That is why human checking is part of the app and not optional.

## For developers

<details>
<summary>Build, layout and releasing</summary>

A static website, with no server code of its own. Secret keys live in Supabase, never in the repository.

```sh
npm install
npm run prepare-model   # downloads the model once (models/ and src/ai/text-embeds-web.json)
npm run web             # builds dist/web and serves it at http://localhost:8080
npm test                # the maths (AI, charts, saving, the game) and the texts in both languages
npm run check           # tries the built website and app in a real Chrome
npm run measure-ai      # counts how often the AI is right, on 405 public photos
npm run pictures        # takes this page's pictures again from today's app
npm run record          # films the website's video again (needs ffmpeg)
```

| Folder | Contents |
|---|---|
| `src/` | The app. `app.js` UI, `i18n.js` texts, `charts.js` charts, `count.js` counting with pictures, `live.js` live camera, `why.js` what the AI sees, `duel.js` "You or the AI?", `model.js` the 3D models, `twin.js` the Digital Twin, `plan.js` how often a beach needs a clean-up, `space.js` the coast from space, `present.js` presentation, `poster.js` poster, `kit.js` the Smart Monitoring Kit, `card.js` pictures to share, `platform-web.js` storage and AI in the browser. |
| `src/ai/` | The AI: descriptions, prediction, and its own thread (`worker.js`). |
| `src/sw.js` | The service worker (photos, offline use). |
| `src/cloud.js`, `supabase/` | The community: client, database schema, and the function that checks every share. |
| `site/` | The website: landing page, data on the Greek beaches, teachers' pack, poster, privacy. |
| `lab3d/` | The 3D prototypes of the 3D Innovation Lab. |
| `scripts/`, `test/` | Model preparation, the build, the checks, the video and the pictures. |

**Publishing:** every push to `main` is tested, built, checked in Chrome and then published. If something fails, the version before it stays online.

</details>

## The team

BlueGuardian AI is a project by the **BlueGuardian AI** student team of the **3rd Junior High School of Argyroupoli**, Greece.

Maps: [OpenStreetMap](https://www.openstreetmap.org/copyright).
Satellite imagery: Esri, Maxar, Earthstar Geographics.
Sea temperatures, the usual ones and every year since 1980: contains modified Copernicus Climate Change Service information 1980–2025 ([ERA5](https://doi.org/10.24381/cds.adbb2d47), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The stripes are an idea of the [University of Reading](https://www.reading.ac.uk/en/planet/climate-resources/climate-stripes). Photos from space, and the outline of Greece: contain modified Copernicus Sentinel data 2017, 2026 ([Sentinel-2](https://sentiwiki.copernicus.eu/web/s2-mission)). Its borders: [Natural Earth](https://www.naturalearthdata.com/), public domain.
Model: OpenAI's [CLIP](https://github.com/openai/CLIP), in ONNX form from [Transformers.js](https://github.com/huggingface/transformers.js).
iPhone photos (HEIC): [libheif](https://github.com/strukturag/libheif) (LGPL), built by [libheif-js](https://github.com/catdad-experiments/libheif-js).

## License

Open source under the [MIT](LICENSE) license. Contact: BlueGuardianAI@gmail.com
