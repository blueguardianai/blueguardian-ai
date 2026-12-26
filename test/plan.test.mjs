// node test/plan.test.mjs
import assert from 'node:assert/strict';
import { pace, passes, year, enough, begins, target, later, calendar, NEVER, WEEKS } from '../src/plan.js';

const DAY = 864e5, start = Date.UTC(2026, 0, 1), at = day => new Date(start + day * DAY).toISOString();
const visits = (...list) => list.map(([day, stage, litter]) => ({ date: at(day), stage, litter }));
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

// The example beach: 24, 35 and 46 pieces before the clean-up, 7 after it. 22 more in 85 days.
const example = visits([0, 'monitor', 24], [42, 'monitor', 35], [85, 'before', 46], [100, 'action', null], [116, 'after', 7]);
let p = pace(example, start + 116 * DAY);
near(p.perDay, 22 / 85);
assert.equal(p.days, 85);
assert.equal(p.count, 7);
near(p.left, 7 / 46);
near((passes(p, 20) - start) / DAY, 116 + 13 / (22 / 85), 1e-3); // 50 days later
assert.equal(enough(p, 20, start + 116 * DAY), 9); // weeks: a clean-up leaves 3 of 20, and 3 + 63 × 0.26 is below 20, 3 + 70 × 0.26 is not
assert.equal(year(p, 9, 20, start + 116 * DAY).over, 0);
assert.equal(year(p, 10, 20, start + 116 * DAY).over, 21);
assert.deepEqual([year(p, NEVER, 20, start + 116 * DAY).most, year(p, NEVER, 20, start + 116 * DAY).over], [102, 315]);

// What a clean-up took away says nothing about how fast litter comes back; neither does a count on the day of the action.
assert.equal(pace(visits([0, 'before', 50], [30, 'after', 5]), start + 30 * DAY), null);
assert.equal(pace(visits([0, 'before', 50], [10, 'action', 80], [30, 'after', 5]), start + 30 * DAY), null);
near(pace(visits([0, 'before', 50], [10, 'action', 80], [30, 'after', 5], [60, 'monitor', 20]), start + 60 * DAY).perDay, .5);
near(pace(visits([0, 'before', 50], [30, 'after', 5], [60, 'after', 11]), start + 60 * DAY).perDay, .2); // looked at twice after one clean-up
assert.equal(pace(visits([0, 'before', 50], [30, 'after', 11], [60, 'after', 5]), start + 60 * DAY), null); // cleaned once more

// Cleaned since the last count: how much lies there now, nobody knows before it is counted again. That day may have a count of its own, of what was picked up.
const soFar = [[0, 'monitor', 10], [50, 'monitor', 60]];
for (const day of [[51, 'action', null], [51, 'action', 58], [51, 'after', null]]) assert.equal(pace(visits(...soFar, day), start + 51 * DAY), null);
assert.equal(pace(visits(...soFar, [51, 'action', null], [51.1, 'after', 6]), start + 52 * DAY).count, 6);
near(pace(visits(...soFar, [51, 'action', null], [80, 'monitor', 25]), start + 80 * DAY).perDay, 1);

// How much a clean-up leaves: from the last one that left less than there was before. After a storm there may be more.
near(pace(visits([0, 'before', 50], [10, 'after', 5], [40, 'monitor', 20], [41, 'before', 20], [50, 'after', 90], [80, 'monitor', 99]), start + 80 * DAY).left, .1);
assert.equal(pace(visits([0, 'before', 20], [10, 'after', 90], [40, 'monitor', 99]), start + 40 * DAY).left, null);
assert.equal(pace(visits([0, 'before', 20], [10, 'after', 0], [40, 'monitor', 9]), start + 40 * DAY).left, 0);

// Too short, fewer pieces than before, nothing counted, or too long ago: no estimate.
assert.equal(pace(visits([0, 'monitor', 5], [10, 'monitor', 25]), start + 10 * DAY), null);
assert.equal(pace(visits([0, 'monitor', 25], [30, 'monitor', 5]), start + 30 * DAY), null);
assert.equal(pace(visits([0, 'monitor', null], [30, 'monitor', null]), start), null);
assert.equal(pace([], start), null);
assert.equal(pace(visits([0, 'monitor', 5], [30, 'monitor', 25]), start + 500 * DAY), null);
near(pace(visits([0, 'monitor', 30], [20, 'monitor', 20], [60, 'monitor', 60]), start + 60 * DAY).perDay, .5); // up and down: what is left of it

// Over the limit already: no day on which it passes it, and the first clean-up is today. How well one cleans was never measured: all of it.
p = pace(visits([0, 'monitor', 10], [50, 'monitor', 60]), start + 50 * DAY);
assert.equal(passes(p, 20), null);
assert.equal(p.left, null);
assert.deepEqual(year(p, 2, 20, start + 50 * DAY).line.slice(0, 4), [[0, 60], [0, 0], [14, 14], [14, 0]]);
assert.equal(year(p, 2, 20, start + 50 * DAY).most, 14);
assert.equal(enough(p, 20, start + 50 * DAY), 2);
assert.equal(year(p, 3, 20, start + 50 * DAY).over, 17); // 17 times 21 days in the year, each a day too long
// Counted a while ago: it has gone on since then. What was before today does not count, and nobody can clean in the past.
assert.deepEqual(year(p, NEVER, 20, start + 60 * DAY), { line: [[0, 60], [375, 435]], most: 435, over: 365 });
assert.deepEqual(year(p, 2, 20, start + 60 * DAY).line.slice(0, 5), [[0, 60], [10, 70], [10, 0], [24, 14], [24, 0]]);
const slow = { count: 7, date: at(0), perDay: .25, left: .5 };
assert.deepEqual(year(slow, 7, 20, start + 14 * DAY).line.slice(0, 4), [[0, 7], [49, 19.25], [49, 9.625], [98, 21.875]]); // seven weeks after the last count, not after today
assert.deepEqual(year(slow, 1, 20, start + 14 * DAY).line.slice(0, 4), [[0, 7], [14, 10.5], [14, 5.25], [21, 7]]); // that day is over: today

// The first clean-up comes before the beach is over the limit, and on one that is far over it already it is a thorough one. So how
// often to clean depends on how fast litter comes, not on how much lies there today: that only says when to begin.
for (const left of [null, .15]) for (const count of [0, 7, 19, 20, 21, 60, 421, 5000]) {
  const beach = { count, date: at(0), perDay: .12, left }, weeks = enough(beach, 20, start);
  assert.equal(weeks, Math.floor(20 * (1 - (left ?? 0)) / .12 / 7), `${count} pieces, ${left} stay`);
  near(begins(beach, weeks, 20, start), Math.min(weeks * 7, Math.max(0, (20 - count) / .12)));
  if (left && count > 21) near(target(beach, weeks, 20, start), 3.2); else assert.equal(target(beach, weeks, 20, start), null);
}
const dirty = { count: 421, date: at(0), perDay: .12, left: .15 };
[[1, 19.16], [9, 12.44], [20, 3.2]].forEach(([weeks, most]) => near(target(dirty, weeks, 20, start), most)); // the sooner the next one comes, the more it may leave
assert.equal(target(dirty, 21, 20, start), null); // too seldom: then it is over the limit again and again, and every clean-up is like the last one
assert.deepEqual(year(dirty, 21, 20, start).line.slice(0, 2).map(([d, n]) => [d, +n.toFixed(2)]), [[0, 421], [0, 63.15]]);
assert.deepEqual([0, 19, 60, 5000].map(count => enough({ count, date: at(0), perDay: .12, left: .6 }, 20, start)), [10, 9, 9, 9]); // from 0 on it takes 10 weeks more than a year to reach it
assert.deepEqual(year({ count: 421, date: at(0), perDay: 1, left: .15 }, 2, 20, start).line.slice(0, 4), [[0, 421], [0, 6], [14, 20], [14, 3]]);
near(begins(slow, 7, 20, start + 14 * DAY), 49);
near(begins(slow, 8, 20, start + 14 * DAY), 52); // 7 + 52 × 0.25 = 20
near(begins(slow, 8, 20, start + 60 * DAY), 60); // over by then: today

// So slow that nobody has to clean; so fast that once a week is not enough; and a clean-up that takes nothing away.
assert.equal(enough({ count: 2, date: at(0), perDay: .04, left: .1 }, 20, start), NEVER);
assert.equal(enough({ count: 2, date: at(0), perDay: 4, left: .1 }, 20, start), null);
assert.equal(enough({ count: 2, date: at(0), perDay: 1, left: 1 }, 20, start), null);
// Every plan with more clean-ups than are enough is good too, the next one with fewer is not. The line never goes back in time.
for (const count of [0, 7, 19, 30]) for (const perDay of [.05, .26, 1.4]) for (const left of [0, .15, .6, null]) {
  const most = [...WEEKS].map(w => year({ count, date: at(0), perDay, left }, w, 20, start));
  const w = enough({ count, date: at(0), perDay, left }, 20, start);
  if (w !== NEVER) most.forEach((y, i) => assert.ok(i < (w ?? 0) ? !y.over && y.most <= 20 : i > (w ?? 0) || w === 26 || y.over, `${count} ${perDay} ${left}: ${i + 1} weeks`));
  for (const { line, most: m } of most) { assert.equal(line.at(-1)[0], 365); assert.ok(line.every(([d, n], i) => n <= Math.max(m, count) + 1e-6 && (!i || d >= line[i - 1][0]))); }
}

// The calendar: every seven weeks, eight times; no line is longer than 75 bytes, and nothing in the text ends its line.
const file = calendar({ title: 'Καθαρισμός παραλίας: Symphonia Bay, δεξιά; και αριστερά', text: 'Μετρήστε πριν και μετά.\nhttps://blueguardianai.gr/app/', weeks: 7, first: later(at(0), 49), now: start });
assert.ok(file.includes('\r\nDTSTART;VALUE=DATE:20260219\r\n') && file.includes('RRULE:FREQ=WEEKLY;INTERVAL=7;COUNT=8') && file.includes('DTSTAMP:20260101T000000Z'));
assert.ok(file.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75));
assert.ok(file.replaceAll('\r\n ', '').includes('SUMMARY:Καθαρισμός παραλίας: Symphonia Bay\\, δεξιά\\; και αριστερά\r\n'));
assert.ok(file.replaceAll('\r\n ', '').includes('μετά.\\nhttps:'));
console.log('plan: ok');
