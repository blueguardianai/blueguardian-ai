// node test/game.test.mjs: Save Symphonia Bay can always go on, and its review at the end tells what really happened
import assert from 'node:assert/strict';
import { EVENTS, INCOME, LEVELS, METERS, MODES, ROLES, change, course } from '../src/ideas-data.js';

const keys = METERS.map(([k]) => k);
for (const e of EVENTS) {
  assert.equal(e.options.length, 2, `${e.id}: two decisions`);
  assert.ok(Math.min(...e.options.map(o => o.cost)) <= INCOME, `${e.id}: even a team without coins can afford one of them`);
  for (const fx of [e.hit, ...e.options.map(o => o.fx)]) for (const k in fx) assert.ok(keys.includes(k), `${e.id}: ${k}`);
}
assert.equal(new Set(EVENTS.map(e => e.id)).size, EVENTS.length);
assert.ok(Object.values(MODES).every(m => m.rounds <= EVENTS.length), 'enough cards');

const m = { ocean: 9, bio: 1 };
change(m, { ocean: 3, bio: -2 });
assert.deepEqual(m, { ocean: 10, bio: 0 }, 'from 0 to 10');

// Random games, played as the app plays them: the review ends where the game did.
let seed = 7;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const ends = { lost: 0, whole: 0 };
for (let i = 0; i < 600; i++) {
  const mode = Object.values(MODES)[i % 3], level = Object.values(LEVELS)[i % 9 / 3 | 0], start = mode.start + level.start;
  const deck = EVENTS.map(e => [random(), e.id]).sort((a, b) => a[0] - b[0]).slice(0, mode.rounds).map(([, id]) => id);
  const now = Object.fromEntries(keys.map(k => [k, start])), log = [], lost = () => keys.some(k => now[k] === 0);
  let coins = mode.coins + level.coins, round = 0;
  for (;; round++) {
    const card = EVENTS.find(e => e.id === deck[round]);
    if (round) coins += INCOME;
    change(now, card.hit);
    if (lost()) break;
    const can = [0, 1].filter(k => card.options[k].cost <= coins);
    assert.ok(can.length, `round ${round + 1}: a decision for ${coins} coins`);
    log.push(can[Math.floor(random() * can.length)]);
    coins -= card.options[log.at(-1)].cost;
    change(now, card.options[log.at(-1)].fx);
    if (lost() || round === deck.length - 1) break;
  }
  const all = course({ deck, log, round, start });
  assert.equal(all.length, round + 2, 'the start and every round');
  assert.deepEqual(all[0], Object.fromEntries(keys.map(k => [k, start])));
  assert.deepEqual(all.at(-1), now);
  for (const r of ROLES) assert.ok(Number.isFinite(r.score(EVENTS[i % 16].options[0].fx, 1, now)), 'every role has an opinion');
  ends[lost() ? 'lost' : 'whole']++;
}
assert.ok(ends.lost > 50 && ends.whole > 50, `both ends were tried: ${JSON.stringify(ends)}`);
console.log('game: ok');
