// node test/kit.test.mjs: what the Smart Monitoring Kit's board sends becomes the right numbers
import assert from 'node:assert/strict';

globalThis.localStorage = {};
globalThis.document = { documentElement: {}, querySelector: () => ({}) };
globalThis.navigator ??= {};
const { readings, splitter, stand } = await import('../src/kit.js');

for (const [line, want] of [
  ['temp:18.4 ph:8.05 mv:1410', { temp: 18.4, ph: 8.05 }], // our own programs
  ['temp:18.4                      ', { temp: 18.4 }], // MakeCode fills its lines up with spaces
  ['Temperature (C): 18,4; pH = 8,05', { temp: 18.4, ph: 8.05 }],
  ['Θερμοκρασία: 18.4', { temp: 18.4 }],
  ['{"temp": 18.4, "ph": 8}', { temp: 18.4, ph: 8 }],
  ['t=-1.5', { temp: -1.5 }],
  ['temp:-127.0 ph:7.9', { ph: 7.9 }], // the thermometer does not answer
  ['temp:85.0', {}], // or has only just started
  ['temp:nan ph:', {}],
  ['light 12, count 7, alphabet 3', {}], // numbers with another name
  ['Hello!', {}],
]) assert.deepEqual(readings(line), want, line);

const lines = [], take = splitter(line => lines.push(line));
for (const part of ['te', 'mp:18', '.4\r', '\nph:8.05\n\nte', 'mp:18.5']) take(part);
assert.deepEqual(lines, ['temp:18.4', 'ph:8.05'], 'whole lines only: the last one is still on its way');

assert.deepEqual(stand([18.4], .2), { value: 18.4, steady: false }, 'one number is not steady yet');
assert.deepEqual(stand([25, 21, 18.5, 18.4, 18.4, 18.5, 18.4, 18.5, 18.4, 18.4], .2), { value: 18.4, steady: true });
assert.equal(stand([18.4, 18.4, 40, 18.4, 18.4], .2).value, 18.4, 'one odd number does not count');

console.log('kit: ok');
