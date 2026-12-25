// node test/kit.test.mjs: what the Smart Monitoring Kit's board sends becomes the right numbers
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.localStorage = {};
globalThis.document = { documentElement: {}, querySelector: () => ({}) };
globalThis.navigator ??= {};
const { readings, splitter, stand, SENSED, SENSORS } = await import('../src/kit.js');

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
  ['temp:21.8 ph:7.52 mv:1408 salt:37.5 mv:1931 turb:17 mv:3910', { temp: 21.8, ph: 7.52, salt: 37.5, turb: 17 }],
  ['light:63 sound:6', { light: 63, sound: 6 }],
  ['Light level = 63; Noise = 6; Turbidity (%): 17; Salinity: 37,5 ‰', { light: 63, sound: 6, turb: 17, salt: 37.5 }],
  ['Φως: 63, Ήχος: 6, Θολερότητα: 17%, Αλατότητα: 37,5 ‰, ΘΟΡΥΒΟΣ 7', { light: 63, sound: 7, turb: 17, salt: 37.5 }],
  ['light:640 sound:-3 salt:75', {}], // not percent, and more salt than any sea
  ['hour 12, count 7, alphabet 3, flight 5, φωτογραφία 5', {}], // numbers with another name
  ['Hello!', {}],
]) assert.deepEqual(readings(line), want, line);

const lines = [], take = splitter(line => lines.push(line));
for (const part of ['te', 'mp:18', '.4\r', '\nph:8.05\n\nte', 'mp:18.5']) take(part);
assert.deepEqual(lines, ['temp:18.4', 'ph:8.05'], 'whole lines only: the last one is still on its way');

assert.deepEqual(stand([18.4], .2), { value: 18.4, steady: false }, 'one number is not steady yet');
assert.deepEqual(stand([25, 21, 18.5, 18.4, 18.4, 18.5, 18.4, 18.5, 18.4, 18.4], .2), { value: 18.4, steady: true });
assert.equal(stand([18.4, 18.4, 40, 18.4, 18.4], .2).value, 18.4, 'one odd number does not count');

// Everything that a kit may measure has its field in the visit's form, with the same limits.
const html = fs.readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
for (const k of SENSED) {
  const field = html.match(new RegExp(`<input name="${k}"[^>]*>`))?.[0] ?? '', of = a => Number(field.match(new RegExp(` ${a}="([^"]+)"`))?.[1]);
  assert.deepEqual([of('min'), of('max'), of('step')], [SENSORS[k].from, SENSORS[k].to, Number((10 ** -SENSORS[k].digits).toFixed(2))], `the visit's field for "${k}"`);
}

console.log('kit: ok');
