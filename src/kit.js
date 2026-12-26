// The Smart Monitoring Kit, live: an Arduino or a micro:bit on a USB cable (Web Serial), or without one (Web Bluetooth),
// sends what its sensors read, and the numbers go into the visit. The board writes lines in which every number has its
// name, like "temp:18.4 ph:8.05". src/kit/ has a program for both boards; any other that writes such lines works too.
// Nothing leaves the device.
import { t, lang } from './i18n.js';

const $ = s => document.querySelector(s);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// says: what a board may call it. Then what can be true of it, how little its number moves once it has settled (live: light and
// sound never settle), the scale it is shown on, and where on it the sea usually is, or what its two ends mean.
export const SENSORS = {
  temp: { says: /t(?:emp(?:erature)?)?|θερμ\p{L}*/u, from: -5, to: 45, calm: 0.2, digits: 1, name: 'waterTemp', unit: '\u00a0°C', scale: [0, 40], sea: [15, 27] },
  ph: { says: /ph/u, from: 0, to: 14, calm: 0.05, digits: 2, name: 'fPh', unit: '', scale: [4, 10], sea: [7.9, 8.3] },
  salt: { says: /salt|salinity|αλατ\p{L}*/u, from: 0, to: 60, calm: 0.5, digits: 1, name: 'kitSalt', unit: '\u00a0‰', scale: [0, 50], sea: [31, 39] },
  turb: { says: /turb(?:idity)?|θολ\p{L}*/u, from: 0, to: 100, calm: 3, digits: 0, name: 'kitTurb', unit: '%', scale: [0, 100], ends: ['kitClear', 'kitCloudy'] },
  light: { says: /light(?: level)?|φως|φωτ(?:ισμ|ειν)\p{L}*/u, from: 0, to: 100, live: true, digits: 0, name: 'kitLight', unit: '%', scale: [0, 100], ends: ['kitDark', 'kitBright'] },
  sound: { says: /sound(?: level)?|noise|[ήη]χο\p{L}*|θ[όο]ρυβ\p{L}*/u, from: 0, to: 100, live: true, digits: 0, name: 'kitSound', unit: '%', scale: [0, 100], ends: ['kitQuiet', 'kitLoud'] },
};
export const SENSED = Object.keys(SENSORS);
let pattern; // made when a kit talks: an iPhone from before 2023 cannot read `(?<!`, and has no kit
const said = () => pattern ??= new RegExp(`(?<!\\p{L})(?:${SENSED.map(k => `(?<${k}>${SENSORS[k].says.source})`).join('|')})["'\\s]*(?:\\([^)]*\\))?\\s*[:=]?\\s*(?<n>-?\\d+(?:[.,]\\d+)?)`, 'giu');

// The numbers that a line names. What cannot be true is left out: with -127 or 85 °C a DS18B20 says that something is wrong.
export function readings(line) {
  const found = {};
  for (const { groups } of line.matchAll(said())) {
    const key = SENSED.find(k => groups[k]), n = Number(groups.n.replace(',', '.'));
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

// ---------- what is shown: in a window, or on a slide of the presentation ----------

let body, lists, use, painting, shown = false, asking = false;
const local = (n, digits) => n.toLocaleString(lang === 'el' ? 'el-GR' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const empty = () => Object.fromEntries(SENSED.map(k => [k, []]));
const numbers = () => SENSED.filter(k => lists[k].length);
// Where a sensor's number is now. A visit gets the average of the light and the sound; a slide shows every one of them at once.
const now = k => {
  if (!SENSORS[k].live) return stand(lists[k], SENSORS[k].calm);
  const last = lists[k].slice(use ? -50 : -1);
  return { value: last.reduce((a, b) => a + b) / last.length, steady: !!use && last.length >= 25 };
};
const inWater = k => !SENSORS[k].live, unsettled = () => numbers().filter(k => !now(k).steady);
const note = () => body.querySelector('.kit-note');
const say = (...keys) => { // once: it is read aloud
  if (note().dataset.says === keys.join()) return;
  note().dataset.says = keys.join();
  note().textContent = keys.map(k => t(k)).join(' ');
};

// One number, big, and where it stands on its scale. list: the numbers before it, as a thin curve. here: { from, to, says },
// what is usual at this very place (sea.js), instead of what the sea has anywhere.
export const kitTile = (k, value, { steady, list, here } = {}) => {
  const { name, unit, digits, calm, scale: [low, high], sea: any, ends } = SENSORS[k], sea = here ? [here.from, here.to] : any, at = n => Math.min(1, Math.max(0, (n - low) / (high - low))).toFixed(3);
  return `<div class="tile"><span>${t(name)}</span>
    <b>${local(value, digits)}<small>${unit}</small>${steady ? icon('check') : ''}</b>${list ? curve(list, calm * 5 || high - low) : ''}
    ${ends ? `<p class="kit-scale ends" style="--at:${at(value)}"><i></i>${ends.map(e => `<small>${t(e)}</small>`).join('')}</p>`
      : `<p class="kit-scale" style="--from:${at(sea[0])};--to:${at(sea[1])};--at:${at(value)}"><i></i><small>${here?.says ?? t('kitSea', { from: local(sea[0]), to: local(sea[1]) })}</small></p>`}</div>`;
};

// Fills the places .kit-now, .kit-note and .kit-ways of `box`. then({ temp, ph, … }): gets the numbers when somebody takes them over.
export function showKit(box, then) {
  stopKit();
  [body, use, shown, lists] = [box, then, true, empty()];
  body.querySelector('.kit-ways').innerHTML = Object.entries(WAYS).filter(([, w]) => w.there).map(([k, w]) => `<button type="button" class="btn primary" data-way="${k}">${icon(w.icon)}${t(w.name)}</button>`).join('')
    + (use ? `<button type="button" class="btn primary" data-use hidden>${icon('check')}${t('liveDone')}</button>` : '');
  body.querySelectorAll('[data-way]').forEach(b => b.onclick = () => connect(WAYS[b.dataset.way]));
  if (use) body.querySelector('[data-use]').onclick = () => use(Object.fromEntries(numbers().map(k => [k, Number(now(k).value.toFixed(SENSORS[k].digits))])));
  const mine = turn; // a board that was allowed before and is plugged in: nothing to press
  navigator.serial?.getPorts().then(([port]) => { if (port && mine === turn) connect(WAYS.usb, port); });
}
export function stopKit() {
  shown = talking = false;
  turn++;
  hang();
}
export const kitAsks = () => asking; // the browser's own list of boards is open
const swing = list => Math.max(...list) - Math.min(...list);
export const kitMoves = () => talking && (unsettled().some(inWater) || swing(lists.light.slice(-25)) > 25); // somebody may be holding a sensor, or a hand over the light
navigator.serial?.addEventListener('connect', e => { if (shown && !talking) connect(WAYS.usb, e.target); }); // the cable is back in

const dlg = $('#kit');
export function openKit(then) {
  const all = $('#kit-body');
  all.innerHTML = `
    <header class="sheet-head"><h2 id="kit-title">Smart Monitoring Kit</h2>
      <button type="button" class="btn icon" data-close aria-label="${t('close')}">${icon('x')}</button></header>
    <div class="tiles kit-now"></div>
    <p class="kit-note" role="status"></p>
    <div class="row kit-ways"></div>
    <details><summary>${t('kitCode')}</summary>
      <p class="hint">${t('kitCodeText')}</p>
      <div class="row"><a class="btn" href="kit/blueguardian-kit.ino" download>${icon('download')}Arduino</a>
        <a class="btn" href="kit/blueguardian-kit-microbit.ts" download>${icon('download')}micro:bit</a></div></details>`;
  all.querySelector('[data-close]').onclick = () => dlg.close();
  showKit(all, found => { then(found); dlg.close(); });
  say('kitText');
  dlg.showModal();
}
if (dlg) {
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); }; // backdrop
  dlg.onclose = stopKit;
}

const odd = () => { // nothing that names a number: the program is what is missing, or it is another board
  say('kitOdd');
  ways(true);
  const program = body.querySelector('details');
  if (program) program.open = true;
};
const ways = on => { // while a board is connected there is nothing to choose
  body.querySelectorAll('[data-way]').forEach(b => { b.hidden = !on; });
};
let talking = false;
async function connect(way, known) { // known: a board that needs no asking
  const mine = ++turn;
  hang();
  asking = !known;
  const board = known ?? await way.ask().catch(() => null); // the browser shows its own list: closing it is not an error
  asking = false;
  await ended;
  if (!board || mine !== turn) return;
  lists = empty();
  talking = true;
  ways(false);
  say('kitWait');
  const patience = setTimeout(() => mine === turn && !numbers().length && odd(), 16000); // by then both speeds had their time
  const talk = way.read(board, mine, line => {
    if (mine !== turn) return false;
    const found = readings(line);
    for (const k in found) { lists[k].push(found[k]); lists[k] = lists[k].slice(-90); }
    if (numbers().length) painting ??= requestAnimationFrame(paint);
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
  if (mine === turn) { talking = false; ways(true); }
}

// The last ninety numbers as a thin curve. Its height is never less than `least`, so a still number looks still.
function curve(list, least) {
  const low = Math.min(...list), high = Math.max(...list), room = Math.max(high - low, least);
  return `<svg viewBox="0 0 89 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${list.map((v, i) => `${i + 90 - list.length},${(15 - (v - (low + high) / 2) / room * 26).toFixed(1)}`).join(' ')}"/></svg>`;
}
function paint() {
  painting = null;
  if (!shown || !numbers().length) return; // closed, or connected again, since the number came
  ways(!talking);
  const from = body.querySelector('.kit-from'), waits = unsettled(), play = numbers().filter(k => SENSORS[k].live).map(k => ({ light: 'kitCover', sound: 'kitClap' })[k]); // on a slide everybody can try it
  body.querySelector('.kit-now').innerHTML = numbers().map(k => kitTile(k, now(k).value, { steady: now(k).steady, list: lists[k] })).join('');
  if (use) body.querySelector('[data-use]').hidden = false;
  if (from) { from.textContent = t('kitNow'); from.classList.add('now'); }
  const next = waits.some(inWater) ? ['kitSettling'] : !use && play.length ? play : waits.length ? ['kitMean'] : ['kitSteady'];
  if (note().dataset.says !== 'kitLost') say(...next);
}
