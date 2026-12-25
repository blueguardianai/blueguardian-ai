// Pictures to share: a beach of the community map, or what a clean-up achieved. 1080 × 1350, the size Instagram and Viber
// show whole. They are drawn here, on the device, and shown in a window first: from there they are shared or saved.
import { t } from './i18n.js';

const $ = s => document.querySelector(s);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const W = 1080, H = 1350, P = 84;
const BRAND = 'oklch(0.40 0.15 258)', INK = 'oklch(0.24 0.03 255)', MUTED = 'oklch(0.48 0.025 255)', WHITE = 'oklch(1 0 0)';
const TONE = { good: 'oklch(0.50 0.14 150)', warm: 'oklch(0.60 0.16 55)', bad: 'oklch(0.52 0.19 22)' };

// An empty card with the project's name on top and its address at the bottom, and what draws on it.
async function blank(top = 78) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = canvas.getContext('2d');
  const family = getComputedStyle(document.body).fontFamily;
  const picture = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const [logo] = await Promise.all([picture('../build/favicon.png').catch(() => null), document.fonts.ready]);
  const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const width = (s, size, weight) => { g.font = `${weight} ${size}px ${family}`; return g.measureText(s).width; };
  const text = (s, x, y, size, weight, color, max = W - 2 * P) => { // shrinks to fit one line
    while (width(s, size, weight) > max && size > 20) size -= 2;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  const wrap = (s, size, weight, max) => { // no more lines than it needs, and no word alone on the last one
    const cut = room => s.split(' ').reduce((all, word) => {
      const longer = `${all.at(-1)} ${word}`.trim();
      return all.at(-1) && width(longer, size, weight) > room ? [...all, word] : [...all.slice(0, -1), longer];
    }, ['']);
    let all = cut(max);
    for (let room = max - 20; room > max / 2 && cut(room).length === all.length; room -= 20) all = cut(room);
    return all;
  };
  const lines = (s, x, y, size, weight, color, max) => { // gives back where the last one stands
    const all = wrap(s, size, weight, max);
    all.forEach((line, i) => text(line, x, y + i * size * 1.25, size, weight, color, max));
    return y + (all.length - 1) * size * 1.25;
  };
  const heading = (s, x, y, size, max) => { // on one line, or on two smaller ones: y is where the last one stands
    if (width(s, size * .7, 800) <= max) return text(s, x, y, size, 800, INK, max);
    size *= .6;
    while (wrap(s, size, 800, max).length > 2 && size > 20) size -= 2;
    lines(s, x, y - (wrap(s, size, 800, max).length - 1) * size * 1.25, size, 800, INK, max);
  };
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, 'oklch(0.98 0.015 240)');
  sky.addColorStop(1, 'oklch(0.90 0.05 235)');
  box(0, 0, W, H, 0, sky);
  if (logo) g.drawImage(logo, P, top, 84, 84 * (logo.naturalHeight / logo.naturalWidth));
  text('BlueGuardian AI', P + 104, top + 58, 44, 800, BRAND);
  text('blueguardianai.gr', P, H - 60, 40, 800, BRAND);
  return { canvas, g, box, width, text, lines, heading, picture };
}

// A beach of the map: its number, what that means, and up to ten records before it. bars: [{ value, tone, label }], oldest first.
export async function beachPicture({ name, area, number, tone, when, means, bars, from }) {
  const { canvas, g, box, width, text, lines, heading } = await blank();
  heading(name, P, 300, 84, W - 2 * P);
  text(area, P, 366, 42, 500, MUTED);
  box(P - 24, 410, W - 2 * P + 48, 430, 40, WHITE);
  text(number, P + 10, 606, 210, 800, TONE[tone], W - 2 * P - 20);
  text(when, P + 16, 676, 36, 500, MUTED, W - 2 * P - 16);
  lines(means, P + 16, 748, 36, 700, INK, W - 2 * P - 16);
  if (bars.length > 1) {
    text(t('historyTitle'), P, 912, 38, 700, INK);
    const top = Math.max(...bars.map(b => b.value)), slot = (W - 2 * P) / bars.length, base = 1118;
    const every = Math.ceil((Math.max(...bars.map(b => width(b.label, 24, 600))) + 14) / slot); // so many dates that they would touch: every second one
    g.textAlign = 'center';
    bars.forEach((b, i) => {
      const h = Math.max(8, b.value / top * 170), x = P + i * slot + slot * .18;
      box(x, base - h, slot * .64, h, 10, TONE[b.tone]);
      if ((bars.length - 1 - i) % every === 0) text(b.label, x + slot * .32, base + 40, 26, 600, MUTED, slot * every - 14);
    });
    g.textAlign = 'start';
  }
  text(from, P, H - 116, 32, 600, MUTED);
  return canvas;
}

// What a clean-up achieved: the beach before and after it, the change in one number, and both counts on one scale.
// sides: before and after, each { name, value, label, photo }.
export async function resultPicture({ name, sub, number, tone, says, means, sides, limit }) {
  const { canvas, g, box, width, text, lines, heading, picture } = await blank(50), M = 60, wide = W - 2 * M;
  heading(name, M + 24, 240, 76, wide - 48);
  text(sub, M + 24, 294, 36, 550, MUTED, wide - 48);
  const photos = await Promise.all(sides.map(s => s.photo && picture(s.photo).catch(() => null))), both = photos.every(Boolean);
  if (both) sides.forEach((s, i) => { // filled, not squeezed
    const w = (wide - 20) / 2, h = 340, x = M + i * (w + 20), y = 326, img = photos[i], k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, 36);
    g.clip();
    g.drawImage(img, x + (w - img.naturalWidth * k) / 2, y + (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    g.restore();
    box(x + 18, y + h - 76, width(s.name, 32, 700) + 44, 58, 29, 'oklch(0.2 0.03 255 / .78)');
    text(s.name, x + 40, y + h - 36, 32, 700, WHITE);
  });
  const y = both ? 686 : 400, k = both ? 1 : 1.4, left = M + 44, inner = wide - 88; // the white card; without photos all of it is bigger
  box(M, y, wide, 520 * k, 40, WHITE);
  text(number, M + 36, y + 172 * k, 190 * k, 800, TONE[tone], inner);
  text(says, left, y + 238 * k, 44 * k, 700, INK, inner);
  const first = lines(means, left, y + 290 * k, 32 * k, 550, MUTED, inner) + 36 * k;
  const top = Math.max(...sides.map(s => s.value), limit.value, 1), longest = (what, size, weight) => Math.max(...sides.map(s => width(s[what], size, weight)));
  const from = left + longest('name', 32 * k, 650) + 28 * k, room = left + inner - longest('label', 36 * k, 800) - 20 * k - from;
  sides.forEach((s, i) => {
    const at = first + i * 62 * k, long = Math.max(12, s.value / top * room);
    text(s.name, left, at + 33 * k, 32 * k, 650, INK);
    box(from, at, room, 44 * k, 14, 'oklch(0.95 0.008 255)');
    box(from, at, long, 44 * k, 14, i ? TONE[tone] : 'oklch(0.62 0.015 255)');
    text(s.label, from + room + 20 * k, at + 34 * k, 36 * k, 800, INK);
  });
  const x = from + limit.value / top * room, end = width(limit.label, 26 * k, 600); // the EU limit, across both
  g.strokeStyle = INK;
  g.lineWidth = 3 * k;
  g.setLineDash([9 * k, 7 * k]);
  g.beginPath();
  g.moveTo(x, first - 10 * k);
  g.lineTo(x, first + 118 * k);
  g.stroke();
  g.setLineDash([]);
  text(limit.label, x + 12 * k + end > from + room ? x - 12 * k - end : x + 12 * k, first + 136 * k, 26 * k, 600, MUTED);
  return canvas;
}

// ---------- the window ----------

const dlg = $('#card'), body = $('#card-body');
let url;
dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; // backdrop
dlg.onclose = () => setTimeout(() => { if (!dlg.open) { body.innerHTML = ''; URL.revokeObjectURL(url); } }, 300); // it fades out first

// says: the picture in words, for who cannot see it.
export async function openCard(canvas, name, says) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .92));
  const file = new File([blob], `blueguardian-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.jpg`, { type: 'image/jpeg' });
  const can = navigator.canShare?.({ files: [file] }); // phones, and some computers: their own share menu
  url = URL.createObjectURL(blob);
  body.innerHTML = `
    <header class="sheet-head"><h2 id="card-title">${t('shareImage')}</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${icon('x')}</button></header>
    <img src="${url}" width="${W}" height="${H}">
    <div class="row">${can ? `<button type="button" class="btn primary" data-send>${icon('share')}${t('share')}</button>` : ''}
      <a class="btn${can ? '' : ' primary'}" download>${icon('download')}${t('cardSave')}</a></div>`;
  body.querySelector('img').alt = says;
  Object.assign(body.querySelector('a'), { href: url, download: file.name });
  body.querySelector('[data-close]').onclick = () => dlg.close();
  if (can) body.querySelector('[data-send]').onclick = () => navigator.share({ files: [file], title: name }).catch(() => {}); // closing the menu is not an error
  dlg.showModal();
  body.scrollTop = 0;
}
