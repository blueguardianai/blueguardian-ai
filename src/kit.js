// The Smart Monitoring Kit, live: an Arduino or a micro:bit on a USB cable (Web Serial), or without one (Web Bluetooth),
// sends what its sensors read, and the numbers go into the visit. The board writes lines in which every number has its
// name, like "temp:18.4 ph:8.05". src/kit/ has a program for both boards; any other that writes such lines works too.
// Nothing leaves the device.
import { t, lang } from './i18n.js';

const $ = s => document.querySelector(s);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// What can be true of the sea, and how little a number moves once it has settled.
const SENSORS = {
  temp: { from: -5, to: 45, calm: 0.2, digits: 1, name: 'waterTemp', unit: ' °C' },
  ph: { from: 0, to: 14, calm: 0.05, digits: 2, name: 'fPh', unit: '' },
};

// The numbers that a line names. What cannot be true is left out: with -127 or 85 °C a DS18B20 says that something is wrong.
export function readings(line) {
  const found = {};
  for (const [, name, value] of line.matchAll(/(?<!\p{L})(t(?:emp(?:erature)?)?|θερμ\p{L}*|ph)["'\s]*(?:\([^)]*\))?\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)/giu)) {
    const key = /^ph$/i.test(name) ? 'ph' : 'temp', n = Number(value.replace(',', '.'));
    if (n >= SENSORS[key].from && n <= SENSORS[key].to) found[key] = n;
  }
  return found;
}

// Text arrives in pieces of any length: `each` gets whole lines.
export function splitter(each) {
  let rest = '';
  return text => {
    const all = (rest + text).split(/[\r\n]+/);
    rest = all.pop().slice(-200);
    all.filter(Boolean).forEach(each);
  };
}

// Where a sensor stands: the middle one of its last five numbers, so one odd number does not count, and whether it has settled.
export function stand(list, calm) {
  const last = list.slice(-8);
  return { value: list.slice(-5).sort((a, b) => a - b)[Math.min(5, list.length) >> 1], steady: last.length === 8 && Math.max(...last) - Math.min(...last) <= calm };
}

// ---------- the two ways in ----------

let turn = 0; // closing the window, or another try, ends the connection before it
let hang = () => {}, ended; // ended: that one has let go of its port

// A micro:bit talks at 115200, most programs for an Arduino at 9600: where one gives nothing readable, the other is tried.
async function readUsb(port, mine, heard) {
  const speeds = port.getInfo().usbVendorId === 0x0d28 ? [115200, 9600] : [9600, 115200];
  let understood = false;
  for (let i = 0; mine === turn && !understood; i++) {
    await port.open({ baudRate: speeds[i % 2] });
    const until = performance.now() + 7000; // an Arduino starts again when its port opens, which takes it 2 seconds
    const words = new TextDecoder(), take = splitter(line => { understood = heard(line) || understood; });
    while (port.readable && mine === turn && (understood || performance.now() < until)) {
      const reader = port.readable.getReader();
      hang = () => reader.cancel().catch(() => {});
      const patience = setTimeout(() => understood || hang(), until - performance.now());
      try { for (let part; !(part = await reader.read()).done;) take(words.decode(part.value, { stream: true })); }
      catch {} // noise on the line: the port goes on. After a pulled cable it has nothing to read any more
      clearTimeout(patience);
      reader.releaseLock();
    }
    const pulled = !port.readable;
    await port.close().catch(() => {});
    if (pulled) return;
  }
}

const UART = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', HM10 = 0xffe0; // the micro:bit's own service; the small modules for an Arduino
async function readBluetooth(board, mine, heard) {
  const gone = new Promise(r => board.addEventListener('gattserverdisconnected', r, { once: true }));
  hang = () => board.gatt.disconnect();
  const server = await board.gatt.connect();
  if (mine !== turn) return board.gatt.disconnect();
  const [service] = await server.getPrimaryServices();
  const sends = (await service.getCharacteristics()).find(c => c.properties.notify || c.properties.indicate);
  const words = new TextDecoder(), take = splitter(heard);
  sends.addEventListener('characteristicvaluechanged', () => take(words.decode(sends.value, { stream: true })));
  await sends.startNotifications();
  await gone;
}

const WAYS = {
  usb: { there: !!navigator.serial, icon: 'plug', name: 'kitUsb', read: readUsb, ask: () => navigator.serial.requestPort() },
  bluetooth: { there: !!navigator.bluetooth, icon: 'bluetooth', name: 'kitBt', read: readBluetooth, ask: () => navigator.bluetooth.requestDevice({
    filters: [{ namePrefix: 'BBC micro:bit' }, { services: [UART] }, { services: [HM10] }], optionalServices: [UART, HM10] }) },
};
export const canKit = Object.values(WAYS).some(w => w.there);

// ---------- the window ----------

const dlg = $('#kit'), body = $('#kit-body');
let lists, use, painting;
const numbers = () => Object.keys(SENSORS).filter(k => lists[k].length);
const say = key => { if (body.dataset.says !== key) $('#kit-note').textContent = (body.dataset.says = key) && t(key); }; // once: it is read aloud

// use({ temp, ph }): gets the numbers when somebody takes them over.
export function openKit(then) {
  use = then;
  lists = { temp: [], ph: [] };
  delete body.dataset.says;
  body.innerHTML = `
    <header class="sheet-head"><h2 id="kit-title">Smart Monitoring Kit</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${icon('x')}</button></header>
    <div class="tiles" id="kit-now"></div>
    <p id="kit-note" role="status"></p>
    <div class="row">${Object.entries(WAYS).filter(([, w]) => w.there).map(([k, w]) => `<button type="button" class="btn primary" data-way="${k}">${icon(w.icon)}${t(w.name)}</button>`).join('')}
      <button type="button" class="btn primary" data-use hidden>${icon('check')}${t('liveDone')}</button></div>
    <details><summary>${t('kitCode')}</summary>
      <p class="hint">${t('kitCodeText')}</p>
      <div class="row"><a class="btn" href="kit/blueguardian-kit.ino" download>${icon('download')}Arduino</a>
        <a class="btn" href="kit/blueguardian-kit-microbit.ts" download>${icon('download')}micro:bit</a></div></details>`;
  say('kitText');
  body.querySelector('[data-close]').onclick = () => dlg.close();
  body.querySelectorAll('[data-way]').forEach(b => b.onclick = () => connect(WAYS[b.dataset.way]));
  body.querySelector('[data-use]').onclick = () => {
    use(Object.fromEntries(numbers().map(k => [k, Number(stand(lists[k], 0).value.toFixed(SENSORS[k].digits))])));
    dlg.close();
  };
  dlg.showModal();
}
dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; // backdrop
dlg.onclose = () => { turn++; hang(); };

const odd = () => { // nothing that names a number: the program is what is missing
  say('kitOdd');
  body.querySelector('details').open = true;
};
const ways = on => { // while a board is connected there is nothing to choose
  body.querySelectorAll('[data-way]').forEach(b => { b.hidden = !on; });
};
async function connect(way) {
  const mine = ++turn;
  hang();
  const board = await way.ask().catch(() => null); // the browser shows its own list: closing it is not an error
  await ended;
  if (!board || mine !== turn) return;
  lists = { temp: [], ph: [] };
  ways(false);
  paint();
  say('kitWait');
  const patience = setTimeout(() => mine === turn && !numbers().length && odd(), 16000); // by then both speeds had their time
  const talk = way.read(board, mine, line => {
    if (mine !== turn) return false;
    const found = readings(line);
    for (const k in found) { lists[k].push(found[k]); lists[k] = lists[k].slice(-90); }
    painting ??= requestAnimationFrame(paint);
    return Object.keys(found).length > 0;
  });
  ended = talk.catch(() => {});
  try {
    await talk;
    if (mine === turn) say('kitLost');
  } catch (e) {
    console.error(e);
    if (mine === turn) e.name === 'NotFoundError' ? odd() : say('kitBusy'); // a micro:bit that sends nothing; a board that another program holds
  }
  clearTimeout(patience);
  if (mine === turn) ways(true);
}

// The last minute and a half as a thin curve. Its height is never less than five steps of noise, so a still number looks still.
function curve(list, calm) {
  const low = Math.min(...list), high = Math.max(...list), room = Math.max(high - low, calm * 5);
  return `<svg viewBox="0 0 89 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${list.map((v, i) => `${i + 90 - list.length},${(15 - (v - (low + high) / 2) / room * 26).toFixed(1)}`).join(' ')}"/></svg>`;
}
function paint() {
  painting = null;
  const now = numbers().map(k => [k, SENSORS[k], stand(lists[k], SENSORS[k].calm)]);
  $('#kit-now').innerHTML = now.map(([k, s, { value, steady }]) => `
    <div class="tile"><span>${t(s.name)}</span>
      <b>${value.toLocaleString(lang === 'el' ? 'el-GR' : 'en-GB', { minimumFractionDigits: s.digits, maximumFractionDigits: s.digits })}<small>${s.unit}</small>${steady ? icon('check') : ''}</b>${curve(lists[k], s.calm)}</div>`).join('');
  body.querySelector('[data-use]').hidden = !now.length;
  if (now.length && body.dataset.says !== 'kitLost') say(now.every(([, , { steady }]) => steady) ? 'kitSteady' : 'kitSettling');
}
