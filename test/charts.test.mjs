// node test/charts.test.mjs: the charts draw what the numbers say
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ahead, columns, dumbbell, fitting, line, strip, stripes, ticks } from '../src/charts.js';

const nums = (svg, tag, attr) => [...svg.matchAll(new RegExp(`<${tag}[^>]* ${attr}="(-?[\\d.]+)"`, 'g'))].map(m => +m[1]);
const used = new Set(); // the names of the charts' parts
const fine = svg => { // closed, and no number went missing on the way
  for (const [, names] of svg.matchAll(/ class="([^"]+)"/g)) names.split(' ').forEach(name => name.startsWith('ch') || used.add(name));
  assert.match(svg, /^<svg .*<\/svg>$/s);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|null/);
};

assert.deepEqual(ticks(0, 341, 4), [0, 100, 200, 300]);
assert.deepEqual(ticks(7.86, 8.34, 3), [8, 8.2]);
assert.deepEqual(ticks(14.1, 26.9, 3), [15, 20, 25]);
assert.deepEqual(fitting([0, 20, 40, 60, 80], 45), [1, 4], 'the last label always shows');

// Columns: as tall as their value, nothing for a zero, a line for the action, the EU limit at its height.
const pts = [[200, 'a'], [100, 'b'], [null, 'action'], [0, 'c'], [50, '<d>']].map(([value, say]) => ({ value, mark: value === null, say, labels: [say, ''] }));
const svg = columns(pts, { width: 500, height: 200, limit: { value: 20, labels: ['EU limit', '20'] }, name: 'Litter' });
fine(svg);
const tops = [...svg.matchAll(/class="mark" d="M[\d.]+ (\d+)V[\d.]+Q[\d.]+ ([\d.]+)/g)].map(m => m[1] - m[2]);
assert.equal(tops.length, 3, 'a zero has no column');
assert.ok(Math.abs(tops[0] / tops[1] - 2) < .02 && Math.abs(tops[0] / tops[2] - 4) < .04, `heights ${tops}`);
assert.equal(svg.match(/<path class="event"/g).length, 1);
assert.match(svg, /aria-label="Litter\. a, b, c, &lt;d>\. EU limit 20"/, 'read aloud, and a name cannot inject markup');
assert.doesNotMatch(svg, /<d>/);
fine(columns(Array.from({ length: 60 }, (_, i) => ({ value: i * 37, say: `${i}`, labels: [`${i} Jan`, ''] })), { width: 300 })); // too many for a number on each
fine(columns([{ value: 0, say: '0', labels: ['1 Jan', '2026'] }], { width: 300 }));

// Lines: points at their true distance in time; the usual range is always in view.
const day = 864e5, l = line([[0, 8.1], [10, 8.0], [40, 8.05]].map(([d, value]) => ({ at: d * day, value, label: `${d}`, say: `${value}` })), { width: 400, band: { from: 7.9, to: 8.3, label: 'usual' } });
fine(l);
const xs = nums(l, 'circle', 'cx');
assert.ok(Math.abs((xs[2] - xs[0]) / (xs[1] - xs[0]) - 4) < .02, 'ten and forty days');
const band = svg => svg.match(/class="band" d="M([^Z]+)Z"/)[1].split('L').map(p => p.split(' ').map(Number)), rows = list => [Math.min(...list.map(p => p[1])), Math.max(...list.map(p => p[1]))];
const [high, low] = rows(band(l));
assert.ok(nums(l, 'circle', 'cy').every(cy => cy > high && cy < low), 'these values are inside the usual range');
fine(line([{ at: 5, value: 20, label: 'x', say: 'x' }], { width: 200 })); // one visit
// With a range the axis is given: 0 at the bottom, 10 at the top, 5 in the middle.
const fixed = line([0, 10, 5].map((value, at) => ({ at, value, label: `${at}`, say: `${value}` })), { width: 200, height: 118, range: [0, 10], band: { from: 5, to: 10, label: 'goal' } });
fine(fixed);
assert.deepEqual(nums(fixed, 'circle', 'cy'), [96, 14, 55]);
assert.deepEqual(rows(band(fixed)), [14, 55], 'the goal is the upper half');
// What is usual can change with the season: the band follows it, from edge to edge.
const warm = at => ({ from: 14 + at / day / 10, to: 16 + at / day / 10 }), season = line([0, 100].map(d => ({ at: d * day, value: 15 + d / 10, label: `${d}`, say: `${d}` })), { width: 400, band: { at: warm, label: 'usual' } }), edge = band(season);
fine(season);
assert.ok(edge.length > 20 && edge.every(([x, y]) => x >= 0 && x <= 400 && y >= 0 && y <= 132));
assert.ok(edge[0][1] - edge[edge.length / 2 - 1][1] > 60, 'it climbs with the sea');
fine(line([{ at: 3 * day, value: 15, label: 'x', say: 'x' }], { width: 200, band: { at: warm, label: 'usual' } })); // one visit

// The stripes: a year each from edge to edge, blue to red as it got warmer, and words that lie neither on each other nor on the line.
const warmer = Array.from({ length: 46 }, (_, i) => ({ value: 18 + i / 20 + (i % 3) / 8, label: `${1980 + i}`, say: `${1980 + i}` })), sea = width => stripes(warmer, { width, then: 18.3, now: 20.2, format: v => `${v} °C`, name: 'The sea' });
for (const width of [250, 340, 480, 640]) {
  const s = sea(width), looks = [...s.matchAll(/class="pt s(\d+)"/g)].map(m => +m[1]), names = [...s.matchAll(/x="([\d.]+)"[^>]*>(\d{4})<\/text>/g)].map(m => [+m[1], m[2]]);
  fine(s);
  assert.ok(looks.length === 46 && looks[0] < 2 && looks[45] > 8 && Math.max(...looks) === 10, looks.join(' '));
  assert.ok(Math.abs(nums(s, 'rect', 'x').at(-1) + nums(s, 'rect', 'width').at(-1) - width) < .2, 'up to the edge');
  assert.ok(names.length > 2 && names[0][1] === '1980' && names.at(-1)[1] === '2025' && names.every(([x], i) => !i || x - names[i - 1][0] > 30), `${width}: ${names.join(' ')}`);
  const [then, now] = [...s.matchAll(/ y="([\d.]+)"[^>]* class="value"/g)].map(m => +m[1]), line = s.match(/class="path" d="M([^"]+)"/)[1].split('L').map(p => +p.split(' ')[1]);
  assert.ok(then < Math.min(...line.slice(0, 13)) && now > Math.max(...line.slice(-13)) && now < 76, 'the numbers are clear of the line');
}
assert.match(sea(480), /aria-label="The sea\. 18\.3 °C → 20\.2 °C"/);

// The year ahead: the counts, the plan's line in three colours (below the limit, over it, and the clean-ups), and the line without them.
const plan = [[0, 10], [40, 30], [40, 5], [70, 20], [100, 35]].map(([d, n]) => [d * day, n]), say = v => ({ value: v, say: `${v}` });
const year = (none, width = 600, more = {}) => ahead([{ at: -50 * day, ...say(40) }, { at: 0, ...say(10) }], { soon: [{ at: 40 * day, ...say(30) }, { at: 100 * day, ...say(35) }], plan, none, limit: { value: 20, labels: ['EU limit', '20'] },
  words: { guess: 'estimate', plan: 'every 6 weeks', none: 'never' }, month: ms => `${new Date(ms).getMonth() + 1}`, width, name: 'Plan', ...more });
const y1 = year([[0, 10], [100 * day, 60]]), parts = (svg, kind) => (svg.match(new RegExp(`<path class="${kind}" d="([^"]+)"`))?.[1] ?? '').split('M').filter(Boolean).map(p => p.split('L').map(q => q.split(' ').map(Number)));
fine(y1);
fine(year(null));
fine(year([[0, 10], [100 * day, 5000]], 300)); // far more than the rest: its line leaves the picture at the top
const all = [...y1.matchAll(/<path class="path" d="([^"]+)"/g)].map(m => m[1]), red = parts(y1, 'over'), green = parts(y1, 'event'), at20 = +y1.match(/class="limit" d="M[\d.]+ ([\d.]+)H/)[1];
assert.equal(all.length, 2, 'what was counted, and the rises below the limit');
assert.equal(red.length, 2);
assert.ok(red.flat().every(([, v]) => v <= at20 + .1) && red.every(p => Math.abs(Math.max(...p.map(q => q[1])) - at20) < .2), 'red begins at the limit and stays above it');
assert.equal(green.length, 1);
assert.ok(green[0][0][0] === green[0][1][0] && green[0][1][1] > green[0][0][1], 'a clean-up goes straight down');
assert.equal(year(null).match(/class="none"/), null);
assert.equal(y1.match(/class="pt"/g).length, 4, 'every count and every clean-up can be asked for its number');
const flown = parts(year([[0, 10], [100 * day, 5000]]), 'none')[0];
assert.ok(flown[1][1] >= 33.9 && flown[1][0] < 600, 'not out of the picture');

// The numbers of the counts can be read: not on a dot, on the numbers of the axis or on the limit's line, also when a school's first
// visits lie close together at the left end. [day, count] each; the plan: a clean-up when it reaches 20, then one every 40 days.
const boxes = svg => [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)"(?: class="([^"]+)")?>([^<]+)</g)].map(([, x, y, anchor, kind = '', s]) => {
  const w = s.length * (kind.startsWith('value') ? 8.4 : 7.6), left = +x - { start: 0, middle: .5, end: 1 }[anchor] * w;
  return { s, value: kind.startsWith('value'), left, right: left + w, top: +y - 10, bottom: +y };
});
const apart = (a, b) => a.right <= b.left + .5 || b.right <= a.left + .5 || a.bottom <= b.top + .5 || b.bottom <= a.top + .5;
for (const list of [[[-30, 142], [-22, 6], [-9, 11], [0, 15]], [[-37, 90], [-17, 142], [-11, 14], [0, 18]], [[-59, 12], [-29, 17], [0, 19]], [[-24, 1141], [-3, 2683], [0, 2648]], [[-49, 60], [-44, 80], [-42, 3], [-19, 9], [0, 18]], [[-18, 4], [0, 9]], [[0, 7]], [[-20, 0], [0, 3]]])
  for (const width of [300, 420, 640]) {
    const now = list.at(-1)[1], first = Math.max(0, (20 - now) / .4), corners = [[0, now], ...(first ? [[first, 20]] : [])], svg = () => ahead(list.map(([d, n]) => ({ at: d * day, ...say(n) })), { soon: [], plan: corners.map(([d, n]) => [d * day, n]), none: [[0, now], [365 * day, now + 365 * .4]],
      limit: { value: 20, labels: ['EU limit', '20'] }, words: { guess: 'estimate', plan: 'every 5 weeks', none: 'never' }, month: ms => `${new Date(ms).getMonth() + 1}`, width });
    for (let d = first; d < 365; d += 40) corners.push([d, 0], [Math.min(365, d + 40), 16]);
    const chart = svg(), all = boxes(chart), numbers = all.filter(b => b.value), marks = [...chart.matchAll(/class="mark" cx="([\d.]+)" cy="([\d.]+)"/g)].map(m => ({ left: m[1] - 4, right: +m[1] + 4, top: m[2] - 4, bottom: +m[2] + 4 }));
    fine(chart);
    assert.ok(numbers.some(b => b.s === `${now}`), `the last count has its number: ${list}`);
    for (const n of numbers) for (const b of [...all.filter(b => b !== n), ...marks]) assert.ok(apart(n, b), `${width} px, ${JSON.stringify(list)}: ${n.s} lies on ${b.s ?? 'a dot'}`);
  }
for (const value of [1, 8, 14, 17, 19, 20, 21, 24, 60, 142]) { // and in the columns
  const chart = columns([{ value: 142, labels: ['1', ''], say: '' }, { value, labels: ['2', ''], say: '' }], { width: 420, limit: { value: 20, labels: ['EU limit', '20'] } }), line = +chart.match(/class="limit" d="M[\d.]+ ([\d.]+)H/)[1];
  for (const b of boxes(chart).filter(b => b.value)) assert.ok(b.bottom < line || b.top > line, `${b.s} stands on the limit's line`);
}

// The strip: a dot per beach, further right the more litter, and the own count between the right ones.
const s = strip([5, 20, 200, 2000], { value: 100, label: 'Mine' }, { width: 600, limit: { value: 20, labels: ['EU limit', '20'] } });
fine(s);
const dots = [...s.matchAll(/class="mark( less)?" cx="([\d.]+)"/g)].map(m => +m[2]), own = +s.match(/class="own" cx="([\d.]+)"/)[1];
assert.equal(dots.length, 4);
assert.ok(dots.every((x, i) => !i || x > dots[i - 1]) && dots[1] < own && own < dots[2]);
assert.equal(s.match(/ less/g).length, 2);
fine(strip([5, 9], { value: 0, label: 'Clean' }, { width: 300 }));

const d = dumbbell([{ name: 'Butts', a: 120, b: 30 }, { name: 'Caps', a: 0, b: 8 }], { width: 500, legend: ['Before', 'After'] });
fine(d);
assert.equal(d.match(/class="gap up"/g).length, 1, 'more than before stands out');

// Those names are short. A rule for something else must not catch them: the one for the game's cards, .event, once did, and
// moved the clean-ups to the wrong place in Safari 16.0.
const css = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
const rules = [...css.matchAll(/([^{};]+)\{/g)].flatMap(m => m[1].split(',')).map(rule => rule.trim());
assert.ok(rules.length > 1000 && used.size > 15);
assert.deepEqual(rules.filter(rule => /^(\.[\w-]+)+$/.test(rule) && rule.slice(1).split('.').every(name => used.has(name))), [], 'these rules also catch parts of the charts');
console.log('charts: ok');
