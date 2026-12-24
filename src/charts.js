// The app's charts, drawn as SVG: sharp on a projector and on paper, coloured by style.css in light and dark.
// columns(), line(), strip() and dumbbell() return the SVG for a width in pixels, so a report can print them as they are.
// plot() puts one in the page, draws it again when its box changes, and shows the values under the pointer.
// Pure functions except plot(): tested in test/charts.test.mjs.

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const n1 = n => Math.round(n * 10) / 10;
const text = (x, y, s, cls = '', anchor = 'middle') => `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${anchor}"${cls && ` class="${cls}"`}>${esc(s)}</text>`;
const wide = (s, px = 7.6) => String(s).length * px; // about how wide a text is at 12px, rather too much than too little
const cut = (s, px) => (wide(s) <= px ? s : `${String(s).slice(0, Math.max(1, Math.floor(px / 7.6) - 1)).trimEnd()}…`);
const open = (kind, w, h, say) => `<svg class="ch ch-${kind}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(say)}">`;
const sayAll = (name, points) => `${name}. ${points.filter(p => p.value != null).map(p => p.say).join(', ')}`;

// Round numbers for an axis from a to b, about n of them: steps of 1, 2 or 5 times a power of ten.
export function ticks(a, b, n = 4) {
  const raw = (b - a) / n || 1, pow = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw * .999);
  const out = [];
  for (let k = Math.ceil(a / step - 1e-9); k * step <= b + step * 1e-9; k++) out.push(+(k * step).toFixed(10));
  return out;
}

// Which labels fit side by side: always the last one, then every one that keeps `gap` pixels. xs: their places, ascending.
export function fitting(xs, gap) {
  const out = [];
  for (let i = xs.length - 1; i >= 0; i--) if (!out.length || xs[out[0]] - xs[i] >= gap) out.unshift(i);
  return out;
}

// One column per point: { labels: [day, stage or year], value, say }. A point with `mark` has no count but a line
// through the chart (the day of the action); one with neither is left out. limit: { value, labels: [name, number] }.
export function columns(points, { width, height = 200, limit, format = String, name = '' }) {
  points = points.filter(p => p.value != null || p.mark);
  const values = points.map(p => p.value ?? 0), top = 22, bottom = height - 36, right = width - (limit ? 58 : 4);
  const labelled = right / points.length >= Math.max(...values.map(v => wide(format(v)))) + 6; // a number on every column needs no axis
  const max = Math.max(...values, limit?.value ?? 0, 1), axis = labelled ? [] : ticks(0, max, 4);
  const left = labelled ? 0 : wide(format(axis.at(-1))) + 8, slot = (right - left) / points.length, bar = Math.min(28, slot * .62);
  const y = v => bottom - v / max * (bottom - top), x = i => left + slot * (i + .5), last = points.length - 1, best = values.indexOf(Math.max(...values));
  const clash = last !== best && x(last) - x(best) < 44 && Math.abs(y(values[last]) - y(values[best])) < 16; // two numbers in one place
  const numbered = i => labelled || i === last || (i === best && !clash), days = points.map((_, i) => Math.max(x(i), 22)); // the first date stays inside
  const col = (v, cx) => {
    const h = bottom - y(v), r = Math.min(4, h, bar / 2), x0 = n1(cx - bar / 2), x1 = n1(cx + bar / 2), y0 = n1(y(v));
    return h < .5 ? '' : `<path class="mark" d="M${x0} ${bottom}V${n1(y0 + r)}Q${x0} ${y0} ${n1(x0 + r)} ${y0}H${n1(x1 - r)}Q${x1} ${y0} ${x1} ${n1(y0 + r)}V${bottom}Z"/>`;
  };
  return open('columns', width, height, sayAll(name, points) + (limit ? `. ${limit.labels.join(' ')}` : ''))
    + axis.map(v => `<path class="grid" d="M${left} ${n1(y(v))}H${n1(right)}"/>${text(left - 8, y(v) + 4, format(v), '', 'end')}`).join('')
    + `<path class="base" d="M${left} ${bottom}H${n1(right)}"/>`
    + (limit ? `<path class="limit" d="M${left} ${n1(y(limit.value))}H${n1(right)}"/>${limit.labels.map((s, i) => text(right + 6, Math.min(y(limit.value), bottom - 13) + 4 + (i - (limit.labels.length - 1) / 2) * 14, s, i ? 'strong' : '', 'start')).join('')}` : '')
    + points.map((p, i) => `<g class="pt" data-i="${i}" style="--i:${i}">${p.mark ? `<path class="event" d="M${n1(x(i))} ${top - 8}V${bottom}"/><circle class="event" cx="${n1(x(i))}" cy="${top - 8}" r="4"/>` : col(p.value, x(i))}${
      !p.mark && numbered(i) ? text(Math.min(x(i), right + 4 - wide(format(p.value), 8.4) / 2), y(p.value) - 6, format(p.value), 'value') : ''}</g>`).join('')
    + fitting(days, 46).map(i => points[i].labels.map((s, l) => s && text(days[i], bottom + 16 + l * 14, s, l && points[i].stage ? 'strong' : '')).join('')).join('')
    + '</svg>';
}

// Values over time, at their true distance: points { at (ms), value, label, say }. band: { from, to, label }, the usual range.
export function line(points, { width, height = 132, band, format = String, name = '' }) {
  points = points.filter(p => p.value != null);
  const values = points.map(p => p.value), top = 14, bottom = height - 22;
  let lo = Math.min(...values, band?.from ?? Infinity), hi = Math.max(...values, band?.to ?? -Infinity);
  const room = Math.max((hi - lo) * .12, .05);
  [lo, hi] = [lo - room, hi + room];
  const axis = band ? [band.from, band.to] : ticks(lo, hi, 3), left = Math.max(...axis.map(v => wide(format(v)))) + 8, right = width - wide(format(points.at(-1)?.value ?? '')) - 12;
  const y = v => bottom - (v - lo) / (hi - lo) * (bottom - top), t0 = points[0]?.at, span = points.at(-1)?.at - t0;
  const x = p => (span ? left + 6 + (p.at - t0) / span * (right - left - 12) : (left + right) / 2), xs = points.map(x), last = points.length - 1;
  return open('line', width, height, sayAll(name, points) + (band ? `. ${band.label}` : ''))
    + (band ? `<rect class="band" x="${left}" y="${n1(y(band.to))}" width="${n1(right - left)}" height="${n1(y(band.from) - y(band.to))}"/>` : '')
    + axis.map(v => `<path class="grid" d="M${left} ${n1(y(v))}H${n1(right)}"/>${text(left - 8, y(v) + 4, format(v), '', 'end')}`).join('')
    + `<path class="path" d="M${points.map((p, i) => `${n1(xs[i])} ${n1(y(p.value))}`).join('L')}"/>`
    + points.map((p, i) => `<g class="pt" data-i="${i}"><circle class="mark" cx="${n1(xs[i])}" cy="${n1(y(p.value))}" r="4.5"/></g>`).join('')
    + (points.length ? text(xs[last] + 10, y(points[last].value) + 4, format(points[last].value), 'value', 'start') : '')
    + fitting(xs, 48).map(i => text(xs[i], bottom + 17, points[i].label)).join('')
    + '</svg>';
}

// Where one count stands among the others: a dot each, on a scale where every step is ten times more, like items in a sieve.
// own: { value, label }; limit: { value, labels }.
export function strip(values, own, { width, height = 112, limit, format = String, name = '' }) {
  const max = Math.max(...values, own.value, 100), log = v => Math.log10(Math.max(1, v)), left = 8, right = width - 8, bottom = height - 20;
  const r = Math.max(3, Math.min(5, width / 110)), step = 2 * r + 1.5, x = v => left + log(v) / log(max * 1.15) * (right - left);
  const piles = new Map(), dots = [...values].sort((a, b) => a - b).map(v => {
    const slot = Math.round(x(v) / step), up = piles.get(slot) ?? 0;
    piles.set(slot, up + 1);
    return [slot * step, bottom - r - 2 - up * step, v];
  });
  const at = x(own.value), side = at > width * .62 ? 'end' : at < width * .38 ? 'start' : 'middle', under = own.value < limit?.value;
  const room = side === 'end' ? at : side === 'start' ? width - at : 2 * Math.min(at, width - at), count = `: ${format(own.value)}`;
  return open('strip', width, height, `${name}. ${own.label}: ${format(own.value)}${limit ? `. ${limit.labels.join(' ')}` : ''}`)
    + dots.map(([cx, cy, v]) => `<circle class="mark${v < own.value ? ' less' : ''}" cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}"/>`).join('')
    + `<path class="base" d="M${left} ${bottom}H${right}"/>`
    + [1, 10, 100, 1000, 10000].filter(v => v <= max).map(v => text(x(v), height - 5, v === 1 && own.value < 1 ? '0' : format(v), '', v === 1 ? 'start' : 'middle')).join('')
    + (limit ? `<path class="limit" d="M${n1(x(limit.value))} 34V${bottom}"/>${text(x(limit.value) + (under ? 5 : -5), 44, limit.labels.join(' '), '', under ? 'start' : 'end')}` : '')
    + `<path class="own" d="M${n1(at)} 20V${bottom}"/><circle class="own" cx="${n1(at)}" cy="${bottom}" r="${n1(r + 2.5)}"/>${text(at, 14, cut(own.label, room - wide(count)) + count, 'value', side)}</svg>`;
}

// Before and after for several things, one row each: { name, a, b }. The line is what changed. On a phone the name stands above it.
export function dumbbell(rows, { width, format = String, name = '', legend, row = 26 }) {
  const names = Math.max(...rows.map(r => wide(r.name, 6.8))) + 14, above = names > width * .36, left = above ? 0 : names, right = width - 78;
  if (above) row = 40;
  const top = 24, height = top + rows.length * row;
  const max = Math.max(...rows.flatMap(r => [r.a, r.b]), 1), x = v => left + 6 + v / max * (right - left - 12);
  return open('dumbbell', width, height, `${name}. ${rows.map(r => `${r.name}: ${format(r.a)} → ${format(r.b)}`).join(', ')}`)
    + `<circle class="a" cx="${n1(left + 6)}" cy="8" r="5"/>${text(left + 16, 12, legend[0], '', 'start')}<circle class="b" cx="${n1(left + 34 + wide(legend[0], 6.5))}" cy="8" r="5"/>${text(left + 44 + wide(legend[0], 6.5), 12, legend[1], '', 'start')}`
    + rows.map((r, i) => {
      const y = top + row * (i + (above ? .7 : .5));
      return `<g class="pt">${above ? text(6, y - 12, r.name, 'name', 'start') : text(left - 8, y + 4, r.name, 'name', 'end')}<path class="grid" d="M${n1(left)} ${y}H${n1(right)}"/><path class="gap${r.b > r.a ? ' up' : ''}" d="M${n1(x(r.a))} ${y}H${n1(x(r.b))}"/><circle class="a" cx="${n1(x(r.a))}" cy="${y}" r="5"/><circle class="b" cx="${n1(x(r.b))}" cy="${y}" r="5"/>${text(width, y + 4, `${format(r.a)} → ${format(r.b)}`, 'value', 'end')}</g>`;
    }).join('') + '</svg>';
}

// Puts a chart in `box`. draw(width) returns its SVG; points: the ones it was drawn from, { value, say }, for the tooltip.
const drawn = new WeakMap();
const sizes = globalThis.ResizeObserver && new ResizeObserver(list => list.forEach(e => drawn.get(e.target)?.()));
export function plot(box, draw, points = []) {
  let width;
  const show = () => {
    const w = Math.floor(box.clientWidth);
    if (!w || w === width) return; // a hidden page has no width: it is drawn when it shows
    width = w;
    box.innerHTML = draw(w) + '<output class="ch-tip" hidden></output>';
  };
  drawn.set(box, show);
  sizes.observe(box);
  show();
  points = points.filter(p => p.value != null || p.mark);
  const point = e => {
    const tip = box.querySelector('.ch-tip'), from = box.getBoundingClientRect(), all = [...box.querySelectorAll('.pt[data-i]')];
    const mid = g => { const b = g.getBoundingClientRect(); return b.left + b.width / 2; };
    const near = all.sort((a, b) => Math.abs(mid(a) - e.clientX) - Math.abs(mid(b) - e.clientX))[0], p = points[near?.dataset.i];
    all.forEach(g => g.classList.toggle('on', g === near));
    if (!p) return;
    tip.textContent = p.say;
    tip.hidden = false;
    const x = mid(near) - from.left, half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(half, x), from.width - half)}px`;
    tip.style.top = `${Math.max(0, near.getBoundingClientRect().top - from.top - tip.offsetHeight - 6)}px`;
  };
  if (points.length) {
    box.onpointermove = box.onpointerdown = point;
    box.onpointerleave = () => { box.querySelector('.ch-tip').hidden = true; box.querySelectorAll('.pt.on').forEach(g => g.classList.remove('on')); };
  }
}
