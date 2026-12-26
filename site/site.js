// Landing page: language, theme, live totals and the small interactions. Loaded in <head> so the language is set before first paint.

// Same localStorage keys as the app, so the choice carries over when it opens.
// The English address /en/ chooses English, for this page and the app.
if (location.pathname.startsWith('/en/')) localStorage.lang = 'en';
const setLang = () => {
  document.documentElement.lang = document.documentElement.dataset.lang = localStorage.lang ?? 'el'; // Greek unless the visitor switches
};
setLang();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Number pop in: the digits of a number rise one after another once it scrolls into view.
const popObserver = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('popped');
  popObserver.unobserve(e.target);
}), { threshold: .6 });
function popNumber(el, text = el.textContent) {
  el.innerHTML = `<span class="vh">${text}</span><span aria-hidden="true">${[...text].map((ch, i) => `<span class="pop-digit" style="--i:${i}">${ch}</span>`).join('')}</span>`; // a screen reader says the number, not its digits
  el.classList.remove('popped');
  popObserver.observe(el);
}

// Toast: one line at the bottom, gone after a moment.
let toastTimer;
function toast(text) {
  const el = document.querySelector('#toast');
  el.querySelector('span').textContent = text;
  el.showPopover?.();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidePopover?.(), 2600);
}
const say = (el, en) => (document.documentElement.lang === 'el' ? el : en);
// What only a screen reader says: the pictures' descriptions (data-alt is the other language's) and the buttons without words.
let described = location.pathname.startsWith('/en/') ? 'en' : 'el';
function describe() {
  if (described !== document.documentElement.lang) for (const img of document.querySelectorAll('[data-alt]')) [img.alt, img.dataset.alt] = [img.dataset.alt, img.alt];
  described = document.documentElement.lang;
  for (const b of document.querySelectorAll('.btn.icon:not(#lang)')) b.setAttribute('aria-label', say(b.dataset.tipEl, b.dataset.tipEn));
  const title = document.querySelector('title[data-en]'); // the name on the browser's tab, and of the file when somebody prints
  if (title) title.text = say(title.dataset.el ??= title.text, title.dataset.en);
}

addEventListener('DOMContentLoaded', () => {
  describe();
  // Language: the page's text swaps with a short cross-fade.
  document.querySelector('#lang').onclick = () => {
    localStorage.lang = document.documentElement.lang === 'el' ? 'en' : 'el';
    const speak = () => { setLang(); describe(); };
    document.startViewTransition && !reduced.matches && !navigator.vendor.startsWith('Apple') ? document.startViewTransition(speak) : speak(); // Safari: see show() in the app
  };
  const swap = document.querySelector('#theme .swap');
  const syncTheme = () => swap.classList.toggle('on', document.documentElement.dataset.theme === 'dark');
  document.querySelector('#theme').onclick = () => switchTheme(() => {
    localStorage.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    syncTheme();
  });
  systemDark.addEventListener('change', syncTheme); // theme.js follows the system; keep the icon in step
  syncTheme();

  // Phone menu: close it once a link is followed (anchor links stay on the page).
  const menu = document.querySelector('#menu');
  menu.onclick = e => { if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover(); };

  document.querySelectorAll('[data-pop]').forEach(el => popNumber(el));

  // The demo video: a picture with a big button until somebody plays it, and again at its end or in another language.
  const film = document.querySelector('.shot.video'), films = [...film?.querySelectorAll('video') ?? []];
  for (const v of films) {
    const on = playing => { film.classList.toggle('on', playing); v.controls = playing; };
    const reset = () => { on(false); v.load(); }; // back to its first picture
    on(false);
    v.onplay = () => on(true);
    v.onended = reset;
    new IntersectionObserver(() => { if (!v.offsetParent && v.currentTime) reset(); }).observe(v);
  }
  if (film) {
    film.querySelector('.play').hidden = false;
    film.onclick = () => film.classList.contains('on') || films.find(v => v.offsetParent).play().catch(() => {});
  }

  // Our coast from space: the line between the two photos follows the pointer or the arrow keys, and shows once by itself what it does.
  const space = document.querySelector('.space-photos');
  if (space) {
    const range = space.querySelector('input');
    const to = x => { space.getAnimations().forEach(a => a instanceof CSSTransition || a.cancel()); space.style.setProperty('--split', x); range.value = x * 100; };
    const at = e => { const r = space.getBoundingClientRect(); to(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); };
    range.oninput = () => to(range.value / 100);
    let from = null; // where the finger or the mouse was pressed
    space.onpointerdown = e => { if (!e.button) { space.setPointerCapture(e.pointerId); from = e.isPrimary ? e.clientX : null; } }; // a second finger: they enlarge the photos
    space.onpointermove = e => {
      if (from == null || (e.pointerType === 'touch' && Math.abs(e.clientX - from) < 8)) return; // a finger that goes up or down scrolls the page
      from = -Infinity;
      space.classList.add('held');
      at(e);
    };
    space.onpointerup = space.onpointercancel = () => { from = null; space.classList.remove('held'); };
    space.onclick = e => { if (e.detail) at(e); }; // a press or a tap calls the line; the finger of somebody who scrolls does not
    const seen = new IntersectionObserver(async news => { // a slow computer gets several at once
      if (!news.some(e => e.isIntersecting)) return;
      seen.disconnect();
      await Promise.all([...space.querySelectorAll('img')].map(i => i.decode())).catch(() => { space.hidden = true; });
      if (!reduced.matches && !space.style.getPropertyValue('--split')) space.animate([.57, .94, .94, .06, .06, .57].map((x, i) => ({ '--split': x, offset: [0, .25, .35, .68, .78, 1][i], easing: 'ease-in-out' })), 6000);
    }, { threshold: .6 });
    seen.observe(space);
  }

  // Tooltips: after one has been shown, the next ones skip the delay for a short while.
  let shownAt = 0, warmTimer;
  addEventListener('pointerover', e => { if (e.target.closest('[data-tip-el]')) shownAt = performance.now(); });
  addEventListener('pointerout', e => {
    if (!e.target.closest('[data-tip-el]') || performance.now() - shownAt < 500) return; // left before it showed
    document.documentElement.classList.add('tips-warm');
    clearTimeout(warmTimer);
    warmTimer = setTimeout(() => document.documentElement.classList.remove('tips-warm'), 600);
  });

  // 3D tilt: up to 7 degrees towards the pointer.
  document.querySelectorAll('[data-tilt]').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.classList.add('tilting');
      el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 14}deg`);
      el.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 14}deg`);
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('tilting'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
  });

  // Share: the plus melts into three buttons (the goo filter is on only while they move, so focus rings stay sharp).
  // Not "share-toggle": ad blockers have a list that hides everything of that name.
  const share = document.querySelector('#share'), toggle = document.querySelector('#share-plus'), opts = document.querySelector('#share-opts');
  const url = 'https://blueguardianai.gr/';
  let moveTimer;
  if (share) toggle.onclick = () => {
    const open = share.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
    opts.inert = !open;
    share.classList.add('moving');
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => share.classList.remove('moving'), 650);
  };
  if (share) {
  document.querySelector('#share-native').hidden = !navigator.share;
  document.querySelector('#share-native').onclick = () => navigator.share({ title: 'BlueGuardian AI', url }).catch(() => {});
  document.querySelector('#share-copy').onclick = async e => {
    const sw = e.currentTarget.querySelector('.swap');
    try { await navigator.clipboard.writeText(url); } catch { return toast(url); }
    sw.classList.add('on'); // the link icon blurs into a tick that draws itself
    toast(say('Ο σύνδεσμος αντιγράφηκε', 'Link copied'));
    setTimeout(() => sw.classList.remove('on'), 1800);
  };
  }

  // Total views from GoatCounter's public counter. Shown from 50 views on; hidden if blocked or unavailable.
  const views = document.querySelector('#views');
  if (views) fetch('https://blueguardianai.goatcounter.com/counter/TOTAL.json')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => { if (+d.count.replace(/\D/g, '') < 50) return; views.querySelector('b').textContent = d.count; views.hidden = false; })
    .catch(() => {});

  // Live totals from the community database (same public, read-only key as the app). Only public visits are readable.
  // Skeletons shimmer until the answer arrives; then each number pops in.
  // ponytail: counts the first 1000 rows (the API's page size); switch to a count query past that.
  const stats = document.querySelector('.stats');
  if (stats) fetch('https://anrguxneshfmtueyhqgb.supabase.co/rest/v1/shared_visits?select=school,site,litter&limit=1000',
    { headers: { apikey: 'sb_publishable_FbjzC1UmCZttwFs2uW6yxQ_sCQb4nRE' } })
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(rows => {
      rows = rows.filter(r => r.school !== 'Preset'); // reference beaches from a published survey, not school visits
      const key = s => s.trim().toLowerCase();
      const totals = {
        visits: rows.length,
        schools: new Set(rows.map(r => key(r.school))).size,
        beaches: new Set(rows.map(r => key(r.school) + '|' + key(r.site))).size,
        litter: rows.reduce((n, r) => n + (r.litter ?? 0), 0),
      };
      for (const [k, v] of Object.entries(totals)) {
        const dd = document.querySelector(`[data-stat="${k}"]`);
        dd.classList.remove('skel');
        popNumber(dd, v.toLocaleString('en-US').replace(/,/g, '\u202f')); // a narrow space is right in both languages
      }
      // Nothing shared yet: an invitation instead of a row of zeros.
      stats.hidden = !rows.length;
      document.querySelector('#stats-empty').hidden = rows.length > 0;
      document.querySelector('#stats-empty').classList.add('revealed');
    })
    .catch(() => { stats.hidden = true; });
});
