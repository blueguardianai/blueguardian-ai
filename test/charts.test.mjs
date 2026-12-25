// node test/charts.test.mjs: the charts draw what the numbers say
import assert from 'node:assert/strict';
import { columns, dumbbell, fitting, line, strip, ticks } from '../src/charts.js';

const nums = (svg, tag, attr) => [...svg.matchAll(new RegExp(`<${tag}[^>]* ${attr}="(-?[\\d.]+)"`, 'g'))].map(m => +m[1]);
const fine = svg => { // closed, and no number went missing on the way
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
console.log('charts: ok');
