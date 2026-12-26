// Live camera: the AI reads what is inside the frame, several times a second, on this device. Nothing is recorded.
// A press on the right category teaches it at once: it knows that object again, until the app closes.
import { t } from './i18n.js';
import { predict, reasons, dot } from './ai/predict.js';
import { openWhy, words } from './why.js';

const $ = s => document.querySelector(s);
const dlg = $('#live'), video = $('#live-video'), finder = $('#live-finder');
let lessons = []; // what was taught here: { emb, k }
let app, stream, shots = [];
let turn = 0; // a reading that finds another number here stops
let view = null; // what the AI sees now: the last few pictures together, so the answer does not flicker

export const canLive = !!navigator.mediaDevices?.getUserMedia;
export const cameraProblem = e => t(e.name === 'NotAllowedError' ? 'camDenied' : e.name === 'NotReadableError' ? 'camBusy' : 'camNone');

// The screen stays on while someone presents or shows something to the camera. The browser lets go of it whenever the
// page is hidden, so it is asked again when the page is back.
let wanted = 0, lock;
const holdScreen = async () => {
  if (!wanted || document.visibilityState !== 'visible') return;
  lock = await navigator.wakeLock?.request('screen').catch(() => null);
  if (!wanted) lock?.release();
};
document.addEventListener('visibilitychange', holdScreen);
export function stayAwake(on) {
  wanted += on ? 1 : -1;
  if (on) holdScreen();
  else if (!wanted) lock?.release();
}

// a: what app.js hands over (see `ai` there); a.keep(photos) gets the pictures that were taken.
export function openLive(a) {
  app = a;
  shots = [];
  showShots();
  $('#live-bars').innerHTML = [...app.CLASSES.map(c => [app.cname(c), c.color]), [t('somethingElse'), 'var(--else)']].map(([name, color], k) => `
    <button type="button" class="bar" data-k="${k}" style="--c:${color};--w:0%" title="${t('correct', { cls: name })}"><i class="dot"></i><span>${name}</span><i class="track"><i></i></i><b></b></button>`).join('');
  $('#live-bars').querySelectorAll('button').forEach(b => b.onclick = () => teach(+b.dataset.k));
  dlg.classList.toggle('taught', lessons.length > 0);
  dlg.showModal();
  stayAwake(true);
  start();
}

async function start() {
  stop();
  const mine = turn;
  $('#live-note').textContent = '';
  say(null);
  try {
    const size = { width: { ideal: 1280 }, height: { ideal: 720 } }, chosen = localStorage.camera;
    const media = await navigator.mediaDevices.getUserMedia({ video: { ...size, ...(chosen ? { deviceId: { ideal: chosen } } : { facingMode: 'environment' }) } });
    if (mine !== turn) return media.getTracks().forEach(track => track.stop()); // closed while the browser was asking
    stream = media;
    media.getVideoTracks()[0].onended = start; // its cable came out, or another program took it: another camera goes on, or it is said
    // A camera that faces the person shows a mirror image, as everywhere. Only on screen: the AI reads the real one.
    video.classList.toggle('mirror', media.getVideoTracks()[0].getSettings().facingMode !== 'environment');
    video.srcObject = media;
    await video.play();
    $('#live-flip').hidden = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').length < 2;
  } catch (e) {
    if (mine !== turn) return;
    $('#live-note').textContent = cameraProblem(e);
    $('#live-busy').textContent = ''; // there is nothing to analyse
    return;
  }
  if (mine === turn) look();
}
function stop() {
  turn++;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
}

// The part of the camera's picture inside the frame. The video fills its box (object-fit: cover) and the frame is in the middle of it.
function square() {
  const { videoWidth: w, videoHeight: h } = video, box = video.getBoundingClientRect();
  if (!w || !box.width) return null;
  const size = Math.round(Math.min(w, h, finder.offsetWidth / Math.max(box.width / w, box.height / h)));
  return [Math.round((w - size) / 2), Math.round((h - size) / 2), size, size];
}

async function look() {
  const mine = ++turn;
  for (let last = 0, pace = 0; mine === turn;) {
    const at = performance.now(), cut = square();
    if (cut) {
      let emb;
      try { emb = await api.embed(await createImageBitmap(video, ...cut)); }
      catch (e) {
        if (mine === turn) $('#live-note').textContent = app.aiProblem(e);
        return;
      }
      if (mine !== turn) return;
      // Blend with the last views, unless the camera now shows something else.
      const mix = view && dot(view, emb) > .85 ? emb.map((x, i) => x + 1.5 * view[i]) : emb, n = Math.hypot(...mix);
      view = Array.from(mix, x => x / n);
      if (last) pace = pace ? pace * .8 + (at - last) * .2 : at - last;
      last = at;
      say(view, pace);
    }
    await new Promise(r => setTimeout(r, Math.max(30, 160 - (performance.now() - at)))); // six times a second is plenty
  }
}

const nameOf = k => (app.CLASSES[k] ? app.cname(app.CLASSES[k]) : t('somethingElse'));
function say(emb, pace) {
  view = emb;
  dlg.classList.toggle('waiting', !emb);
  $('#live-busy').textContent = emb ? '' : app.busyText();
  if (!emb) return;
  // What was taught here counts in full for a view that is 0.9 alike, and not at all below 0.84. The same object, moved
  // and turned, is about 0.93 alike; two different objects hardly ever reach 0.8.
  const lesson = lessons.map(l => ({ k: l.k, like: dot(l.emb, emb) })).sort((a, b) => b.like - a.like)[0];
  const known = Math.min(1, Math.max(0, ((lesson?.like ?? 0) - .84) / .06));
  const lists = [...app.TEXT.classes, app.TEXT.nothing], answer = predict(emb, lists, app.checked());
  const probs = answer.probs.map((p, i) => p * (1 - known) + (i === lesson?.k) * known), k = probs.indexOf(Math.max(...probs)), pct = app.percents(probs);
  dlg.style.setProperty('--c', app.CLASSES[k]?.color ?? 'var(--else)');
  $('#live-name').textContent = nameOf(k);
  $('#live-pct').textContent = t('liveSure', { pct: pct[k] });
  const best = reasons(emb, lists, 12).find(r => r.k === k);
  $('#live-like').textContent = known > .5 ? t('liveKnows') : answer.k === k && answer.near?.like > .85 ? t('liveNear') : best ? t('liveLike', { what: words(app, best) }) : '';
  $('#live-bars').querySelectorAll('button').forEach((b, i) => {
    b.classList.toggle('active', i === k);
    b.style.setProperty('--w', pct[i] + '%');
    b.lastElementChild.textContent = pct[i] + '%';
  });
  if (pace !== undefined) $('#live-speed').textContent = t(pace ? 'liveSpeed' : 'liveHere', { n: Math.max(1, Math.round(1000 / pace)) });
}

function teach(k) {
  if (!view) return;
  lessons = lessons.filter(l => dot(l.emb, view) < .9); // a second press on the same thing corrects the first
  lessons.push({ emb: view, k });
  dlg.classList.add('taught');
  navigator.vibrate?.(12);
  $('#live-bars').children[k].animate({ background: ['color-mix(in oklch, var(--c) 70%, transparent)', 'color-mix(in oklch, var(--c) 14%, transparent)'] }, 600);
  say(view);
}
// With an object in one hand the keyboard is easier to hit than a button: 1 to 5 teach, the space bar takes a photo.
dlg.onkeydown = e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (/^[1-5]$/.test(e.key)) teach(e.key - 1);
  else if (e.key === ' ') { e.preventDefault(); $('#live-shoot').click(); }
};
$('#live-forget').onclick = () => { lessons = []; dlg.classList.remove('taught'); };

async function snap() {
  const cut = square();
  if (!cut || !stream) return null;
  const canvas = new OffscreenCanvas(cut[2], cut[3]);
  canvas.getContext('2d').drawImage(video, ...cut, 0, 0, cut[2], cut[3]);
  return canvas.convertToBlob({ type: 'image/jpeg', quality: .9 });
}
function showShots() {
  $('#live-done').hidden = !shots.length;
  $('#live-done span').textContent = t('liveDone');
  $('#live-done b').textContent = shots.length;
  const img = $('#live-done img');
  URL.revokeObjectURL(img.src);
  if (shots.length) img.src = URL.createObjectURL(shots.at(-1));
}
$('#live-shoot').onclick = async () => {
  const photo = await snap();
  if (!photo) return;
  shots.push(photo);
  showShots();
  navigator.vibrate?.(12);
  finder.animate({ background: ['oklch(1 0 0 / .85)', 'oklch(1 0 0 / 0)'] }, { duration: 350, easing: 'ease-out' });
};
$('#live-why').onclick = async () => { // the picture stands still while the AI explains it
  const photo = await snap();
  if (!photo || !view) return;
  const src = URL.createObjectURL(photo);
  turn++;
  video.pause();
  openWhy({ src, emb: view }, app, { onClose: () => {
    URL.revokeObjectURL(src);
    if (!dlg.open || !stream) return;
    video.play();
    look();
  } });
};
$('#live-flip').onclick = async () => {
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => d.deviceId);
  const at = cameras.indexOf(stream?.getVideoTracks()[0].getSettings().deviceId);
  localStorage.camera = cameras[(at + 1) % cameras.length];
  start();
};
$('#live-close').onclick = $('#live-done').onclick = () => dlg.close();
dlg.onclose = () => { // pictures that were taken always go to a visit: closing loses nothing
  stop();
  stayAwake(false);
  video.srcObject = null;
  const photos = shots;
  shots = [];
  if (photos.length) app.keep(photos);
};
// The cable is in again.
navigator.mediaDevices?.addEventListener('devicechange', () => dlg.open && !stream && document.visibilityState === 'visible' && start());
// Out of sight the camera is off, so its light goes out too.
document.addEventListener('visibilitychange', () => { if (dlg.open) { if (document.visibilityState === 'visible') start(); else stop(); } });
