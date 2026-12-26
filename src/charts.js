// The app's charts, drawn as SVG: sharp on a projector and on paper, coloured by style.css in light and dark.
// columns(), line(), stripes(), ahead(), strip() and dumbbell() return the SVG for a width in pixels, so a report can print them as they are.
// plot() puts one in the page, draws it again when its box changes, and shows the values under the pointer.
// Pure functions except plot(): tested in test/charts.test.mjs.

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const n1 = n => Math.round(n * 10) / 10;
const text = (x, y, s, cls = '', anchor = 'middle') => `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${anchor}"${cls && ` class="${cls}"`}>${esc(s)}</text>`;
// How wide a text is in the page's own font: a phone, a Mac and a PC each have theirs. `strong`: the larger numbers (.value).
// Digits count as zeros, because style.css gives them all the same width. Without a page (the tests): about.
const pen = globalThis.document?.createElement('canvas').getContext('2d');
let family;
const wide = (s, strong) => {
  if (!pen) return String(s).length * (strong ? 8.4 : 7.6);
  pen.font = `${strong ? '700 13px' : '600 12px'} ${family ??= getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(String(s).replace(/\d/g, '0')).width;
};
const widest = (list, strong) => Math.max(0, ...list.map(s => wide(s, strong)));
const cut = (s, px) => {
  let n = s.length;
  if (wide(s, true) <= px) return s;
  while (n > 1 && wide(`${s.slice(0, n)}…`, true) > px) n--;
  return `${s.slice(0, n).trimEnd()}…`;
};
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
  const values = points.map(p => p.value ?? 0), top = 22, bottom = height - 36, right = width - (limit ? widest(limit.labels) + 10 : 4);
  const labelled = right / points.length >= widest(values.map(format), true) + 4; // a number on every column needs no axis
  const max = Math.max(...values, limit?.value ?? 0, 1), axis = labelled ? [] : ticks(0, max, 4);
  const left = labelled ? 0 : Math.ceil(widest(axis.map(format)) + 8), slot = (right - left) / points.length, bar = Math.min(28, slot * .62);
  const y = v => bottom - v / max * (bottom - top), x = i => left + slot * (i + .5), last = points.length - 1, best = values.indexOf(Math.max(...values));
  const clash = last !== best && x(last) - x(best) < widest(values.map(format), true) + 4 && Math.abs(y(values[last]) - y(values[best])) < 16; // two numbers in one place
  const numbered = i => labelled || i === last || (i === best && !clash), half = widest(points.flatMap(p => p.labels)) / 2;
  const days = points.map((_, i) => Math.min(Math.max(x(i), half), width - half)); // the first and the last date stay inside
  const col = (v, cx) => {
    const h = bottom - y(v), r = Math.min(4, h, bar / 2), x0 = n1(cx - bar / 2), x1 = n1(cx + bar / 2), y0 = n1(y(v));
    return h < .5 ? '' : `<path class="mark" d="M${x0} ${bottom}V${n1(y0 + r)}Q${x0} ${y0} ${n1(x0 + r)} ${y0}H${n1(x1 - r)}Q${x1} ${y0} ${x1} ${n1(y0 + r)}V${bottom}Z"/>`;
  };
  return open('columns', width, height, sayAll(name, points) + (limit ? `. ${limit.labels.join(' ')}` : ''))
    + axis.map(v => `<path class="grid" d="M${left} ${n1(y(v))}H${n1(right)}"/>${text(left - 8, y(v) + 4, format(v), '', 'end')}`).join('')
    + `<path class="base" d="M${left} ${bottom}H${n1(right)}"/>`
    + (limit ? `<path class="limit" d="M${left} ${n1(y(limit.value))}H${n1(right)}"/>${limit.labels.map((s, i) => text(right + 6, Math.min(y(limit.value), bottom - 13) + 4 + (i - (limit.labels.length - 1) / 2) * 14, s, i ? 'strong' : '', 'start')).join('')}` : '')
    + points.map((p, i) => `<g class="pt" data-i="${i}" style="--i:${i}">${p.mark ? `<path class="event" d="M${n1(x(i))} ${top - 8}V${bottom}"/><circle class="event" cx="${n1(x(i))}" cy="${top - 8}" r="4"/>` : col(p.value, x(i))}${
      !p.mark && numbered(i) ? text(Math.min(x(i), right + 4 - wide(format(p.value), true) / 2), y(p.value) - 6, format(p.value), 'value') : ''}</g>`).join('')
    + fitting(days, 2 * half + 6).map(i => points[i].labels.map((s, l) => s && text(days[i], bottom + 16 + l * 14, s, l && points[i].stage ? 'strong' : '')).join('')).join('')
    + '</svg>';
}

// Values over time, at their true distance: points { at (ms), value, label, say }. band: { from, to, label }, the usual range,
// or { at(ms) => { from, to }, label } where it changes with the season.
// range: [from, to] of the axis, so that several charts can be compared; without it, what the values need.
export function line(points, { width, height = 132, band, range, format = String, name = '' }) {
  points = points.filter(p => p.value != null);
  const values = points.map(p => p.value), top = 14, bottom = height - 22, t0 = points[0]?.at, span = points.at(-1)?.at - t0;
  const parts = band?.at && span ? 40 : 1, usual = band && Array.from({ length: parts + 1 }, (_, i) => [i / parts, band.at ? band.at(t0 + span * i / parts) : band]); // from the left to the right
  let lo = Math.min(...values, ...(usual ?? []).map(([, u]) => u.from)), hi = Math.max(...values, ...(usual ?? []).map(([, u]) => u.to));
  const room = Math.max((hi - lo) * .12, .05);
  [lo, hi] = range ?? [lo - room, hi + room];
  const axis = range ? ticks(lo, hi, 2) : band?.from ? [band.from, band.to] : ticks(lo, hi, 3), half = widest(points.map(p => p.label)) / 2;
  const left = Math.ceil(Math.max(widest(axis.map(format)) + 8, half - 6)), right = width - Math.max(wide(format(points.at(-1)?.value ?? ''), true) + 12, half - 6);
  const y = v => bottom - (v - lo) / (hi - lo) * (bottom - top), edge = side => (([k, u]) => `${n1(k === 0 ? left : k === 1 ? right : left + 6 + k * (right - left - 12))} ${n1(y(u[side]))}`);
  const x = p => (span ? left + 6 + (p.at - t0) / span * (right - left - 12) : (left + right) / 2), xs = points.map(x), last = points.length - 1;
  return open('line', width, height, sayAll(name, points) + (band ? `. ${band.label}` : ''))
    + (band ? `<path class="band" d="M${[...usual.map(edge('to')), ...usual.map(edge('from')).reverse()].join('L')}Z"/>` : '')
    + axis.map(v => `<path class="grid" d="M${left} ${n1(y(v))}H${n1(right)}"/>${text(left - 8, y(v) + 4, format(v), '', 'end')}`).join('')
    + `<path class="path" d="M${points.map((p, i) => `${n1(xs[i])} ${n1(y(p.value))}`).join('L')}"/>`
    + points.map((p, i) => `<g class="pt" data-i="${i}"><circle class="mark" cx="${n1(xs[i])}" cy="${n1(y(p.value))}" r="4.5"/></g>`).join('')
    + (points.length ? text(xs[last] + 10, y(points[last].value) + 4, format(points[last].value), 'value', 'start') : '')
    + fitting(xs, 2 * half + 6).map(i => text(xs[i], bottom + 17, points[i].label)).join('')
    + '</svg>';
}

// How warm each of these is among them: 0 is the coldest colour, 10 the warmest, and 5 their average.
export function shades(values) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length, most = Math.max(...values.map(v => Math.abs(v - mean)));
  return values.map(v => Math.round((v - mean) / most * 5) + 5);
}

// How warm every year was: a stripe each, from the coldest (blue) to the warmest (red), and the line over them says how much.
// points: { value, label, say }. `then` and `now`: the averages of the first ten and of the last ten, as dashes with their number.
// edge: how far the words stay from the sides, where the stripes go up to the edge of a slide.
export function stripes(points, { width, height = 96, edge = 0, then, now, format = String, name = '' }) {
  const values = points.map(p => p.value), looks = shades(values), n = points.length;
  const bottom = height - 20, w = width / n, lo = Math.min(...values), hi = Math.max(...values), y = v => bottom - 8 - (v - lo) / (hi - lo) * (bottom - 16), x = i => n1(i * w), tens = [[then, 0], [now, n - 10]];
  const half = widest([points[0].label]) / 2 + edge, named = points.map((_, i) => i).filter(i => i % 10 === 0 || i === n - 1), mid = named.map(i => Math.min(Math.max((i + .5) * w, half), width - half));
  return open('stripes', width, height, `${name}. ${format(then)} → ${format(now)}`)
    + points.map((p, i) => `<rect class="pt s${looks[i]}" data-i="${i}" style="--i:${i}" x="${x(i)}" width="${n1(x(i + 1) - x(i) + (i < n - 1 ? .5 : 0))}" height="${bottom}"/>`).join('')
    + ['under', 'path'].map(kind => `<path class="${kind}" d="M${points.map((p, i) => `${n1((i + .5) * w)} ${n1(y(p.value))}`).join('L')}"/>`).join('')
    + tens.map(([v, i]) => `<path class="ten" d="M${x(i)} ${n1(y(v))}H${x(i + 10)}"/>`).join('')
    + text(8 + edge, y(Math.max(...values.slice(0, 13))) - 12, format(then), 'value', 'start') // clear of the line: over all that it does there, and under it
    + text(width - 8 - edge, Math.min(y(Math.min(...values.slice(-13))) + 24, bottom - 7), format(now), 'value', 'end')
    + fitting(mid, 2 * (half - edge) + 8).map(k => text(mid[k], height - 4, points[named[k]].label)).join('')
    + '</svg>';
}

// What was counted, and how it goes on with a plan (plan.js): points { at (ms), value, say } and `soon`, the same for the days of
// the clean-ups; `plan`, the corners [ms, count] of its line, and `none`, the line without clean-ups if the plan is another one.
// Rises over the limit are red, clean-ups green. words: { guess, plan, none }; month(ms): its short name.
export function ahead(points, { soon, plan, none, limit, words, month, width, height = 224, format = String, name = '' }) {
  const most = Math.max(limit.value, ...points.map(p => p.value), ...plan.map(p => p[1])), end = (none ?? plan).at(-1), max = Math.min(Math.max(most, end[1]), most * 2.5);
  const top = 34, bottom = height - 24, from = Math.min(plan[0][0], ...points.map(p => p.at)), axis = ticks(0, max, 4);
  const left = Math.ceil(widest(axis.map(format)) + 8), right = width - widest(limit.labels) - 10;
  const x = at => left + (at - from) / (end[0] - from) * (right - left), y = v => bottom - v / max * (bottom - top);
  const path = (kind, lines) => lines.length ? `<path class="${kind}" d="${lines.map(l => `M${l.map(([at, v]) => `${n1(x(at))} ${n1(y(v))}`).join('L')}`).join('')}"/>` : '';
  const rises = [], over = [], falls = [], till = (a, b, v) => [a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0]), v]; // where the line from a to b has the height v
  plan.slice(1).forEach((b, i) => {
    const a = plan[i], cross = till(a, b, limit.value);
    if (a[0] === b[0]) falls.push([a, b]);
    else if (b[1] <= limit.value) rises.push([a, b]);
    else if (a[1] >= limit.value) over.push([a, b]);
    else { rises.push([a, cross]); over.push([cross, b]); }
  });
  const free = none && [none[0], end[1] > max ? till(none[0], end, max) : end], [ex, ey] = free ? [x(free[1][0]), y(free[1][1])] : [];
  // A month every so many, so that the names fit side by side.
  const all = [], first = new Date(from);
  for (let m = 1; ; m++) { const at = +new Date(first.getFullYear(), first.getMonth() + m, 1); if (at > end[0]) break; all.push([at, new Date(at).getMonth()]); }
  const wideM = widest(all.map(([at]) => month(at))) + 12, step = [1, 2, 3, 6].find(k => all.length < 2 || (x(all[1][0]) - x(all[0][0])) * k >= wideM) ?? 12;
  const months = all.filter(([at, m]) => m % step === 0 && x(at) + wideM / 2 - 6 < width), last = points.at(-1), highest = points.reduce((a, b) => (b.value > a.value ? b : a), points[0]);
  const high = Math.min(y(limit.value), y(Math.max(...plan.filter(p => x(p[0]) > right - widest([words.plan]) - 8).map(p => p[1])))) - 7;
  return open('ahead', width, height, `${sayAll(name, points)}. ${words.guess}, ${words.plan}: ${soon.map(p => p.say).join(', ')}. ${limit.labels.join(' ')}`)
    + `<rect class="soon" x="${n1(x(plan[0][0]))}" y="${top - 18}" width="${n1(right - x(plan[0][0]))}" height="${bottom - top + 18}"/>${text(right, top - 24, words.guess, '', 'end')}`
    + axis.map(v => `<path class="grid" d="M${left} ${n1(y(v))}H${n1(right)}"/>${text(left - 8, y(v) + 4, format(v), '', 'end')}`).join('')
    + `<path class="base" d="M${left} ${bottom}H${n1(right)}"/><path class="limit" d="M${left} ${n1(y(limit.value))}H${n1(right)}"/>`
    + limit.labels.map((s, i) => text(right + 6, Math.min(y(limit.value), bottom - 13) + 4 + (i - (limit.labels.length - 1) / 2) * 14, s, i ? 'strong' : '', 'start')).join('')
    + (free ? path('none', [free]) + text(ex - 8, ey - 4, `${words.none}: ${format(Math.ceil(end[1]))}`, 'bad', 'end') : '')
    + path('path', points.length > 1 ? [points.map(p => [p.at, p.value])] : []) + path('path', rises) + path('over', over) + path('event', falls)
    + text(right - 4, high, words.plan, 'strong over', 'end')
    + points.map((p, i) => `<g class="pt" data-i="${i}"><circle class="mark" cx="${n1(x(p.at))}" cy="${n1(y(p.value))}" r="4.5"/>${p === last || p === highest ? text(x(p.at) - (p === last && p !== highest ? 9 : 0), y(p.value) + (p === last && p !== highest ? 5 : -10), format(p.value), 'value', p === last && p !== highest ? 'end' : 'middle') : ''}</g>`).join('')
    + soon.map((p, i) => `<g class="pt" data-i="${points.length + i}"><circle class="ghost" cx="${n1(x(p.at))}" cy="${n1(y(Math.min(p.value, max)))}" r="4.5"/></g>`).join('')
    + months.map(([at]) => `<path class="base" d="M${n1(x(at))} ${bottom}v4"/>${text(x(at), bottom + 18, month(at), new Date(at).getMonth() ? '' : 'strong')}`).join('')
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
  const at = x(own.value), side = at > width * .62 ? 'end' : at < width * .38 ? 'start' : 'middle';
  const after = limit && (own.value < limit.value || x(limit.value) - 5 < wide(limit.labels.join(' '))); // on the side with room
  const room = side === 'end' ? at : side === 'start' ? width - at : 2 * Math.min(at, width - at), count = `: ${format(own.value)}`;
  return open('strip', width, height, `${name}. ${own.label}: ${format(own.value)}${limit ? `. ${limit.labels.join(' ')}` : ''}`)
    + dots.map(([cx, cy, v]) => `<circle class="mark${v < own.value ? ' less' : ''}" cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}"/>`).join('')
    + `<path class="base" d="M${left} ${bottom}H${right}"/>`
    + [1, 10, 100, 1000, 10000].filter(v => v <= max).map(v => text(x(v), height - 5, v === 1 && own.value < 1 ? '0' : format(v), '', v === 1 ? 'start' : 'middle')).join('')
    + (limit ? `<path class="limit" d="M${n1(x(limit.value))} 34V${bottom}"/>${text(x(limit.value) + (after ? 5 : -5), 44, limit.labels.join(' '), '', after ? 'start' : 'end')}` : '')
    + `<path class="own" d="M${n1(at)} 20V${bottom}"/><circle class="own" cx="${n1(at)}" cy="${bottom}" r="${n1(r + 2.5)}"/>${text(at, 14, cut(own.label, room - wide(count, true) - 4) + count, 'value', side)}</svg>`;
}

// Before and after for several things, one row each: { name, a, b }. The line is what changed. On a phone the name stands above it.
export function dumbbell(rows, { width, format = String, name = '', legend, row = 26 }) {
  const names = widest(rows.map(r => r.name)) + 10, above = names > width * .36, left = above ? 0 : names, says = r => `${format(r.a)} → ${format(r.b)}`;
  const right = width - widest(rows.map(says), true) - 10;
  if (above) row = 40;
  const top = 24, height = top + rows.length * row;
  const max = Math.max(...rows.flatMap(r => [r.a, r.b]), 1), x = v => left + 6 + v / max * (right - left - 12);
  return open('dumbbell', width, height, `${name}. ${rows.map(r => `${r.name}: ${says(r)}`).join(', ')}`)
    + `<circle class="a" cx="${n1(left + 6)}" cy="8" r="5"/>${text(left + 16, 12, legend[0], '', 'start')}<circle class="b" cx="${n1(left + 34 + wide(legend[0]))}" cy="8" r="5"/>${text(left + 44 + wide(legend[0]), 12, legend[1], '', 'start')}`
    + rows.map((r, i) => {
      const y = top + row * (i + (above ? .7 : .5));
      return `<g class="pt">${above ? text(6, y - 12, r.name, 'name', 'start') : text(left - 8, y + 4, r.name, 'name', 'end')}<path class="grid" d="M${n1(left)} ${y}H${n1(right)}"/><path class="gap${r.b > r.a ? ' up' : ''}" d="M${n1(x(r.a))} ${y}H${n1(x(r.b))}"/><circle class="a" cx="${n1(x(r.a))}" cy="${y}" r="5"/><circle class="b" cx="${n1(x(r.b))}" cy="${y}" r="5"/>${text(width, y + 4, says(r), 'value', 'end')}</g>`;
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
