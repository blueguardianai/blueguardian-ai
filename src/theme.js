// Classic script in <head>: sets the theme before first paint so the page never flashes.
const systemDark = matchMedia('(prefers-color-scheme: dark)');
// The phone's own bar over the page has the page's colour. By itself it would only follow the phone's look.
const themeBars = [...document.querySelectorAll('meta[name="theme-color"]')], barColours = themeBars.map(bar => bar.content); // light, dark
const applyTheme = () => {
  const theme = document.documentElement.dataset.theme = localStorage.theme || (systemDark.matches ? 'dark' : 'light');
  themeBars.forEach(bar => { bar.content = barColours[theme === 'dark' ? 1 : 0]; });
};
systemDark.addEventListener('change', applyTheme);
applyTheme();

// A browser from before the summer of 2024 does not know everything that the pages use: older.js helps it. What these two
// lines ask for came last: the first in Chrome 123 and Safari 17.5, the second in Firefox 127.
if (!(window.CSS && CSS.supports('color', 'light-dark(red, red)') && CSS.supports('background-image', 'linear-gradient(in oklab, red, red)'))) {
  document.write(`<script src="${document.currentScript.src.replace('theme.js', 'older.js')}"></script>`);
}

// On a weak connection a file of the page may not arrive, and without it the app does not start at all. So the page fetches itself
// again, up to three times, and then says so (.no-start in the app). A font does not matter, nor a file from elsewhere, like the visitor counter that ad blockers stop.
let failed = false;
addEventListener('error', e => {
  const { tagName, src, href, rel } = e.target, style = rel === 'stylesheet', root = document.documentElement, tries = +sessionStorage.tries || 0;
  if (failed || !style && tagName !== 'SCRIPT' || !(src || href).startsWith(location.origin)) return;
  failed = true;
  if (tries > 2) return root.classList.add('failed');
  sessionStorage.tries = tries + 1;
  setTimeout(() => { if (style || !root.classList.contains('started')) location.reload(); }, 500 + 1000 * tries);
}, true);
addEventListener('load', () => { if (!failed) sessionStorage.removeItem('tries'); });

// On an iPhone a button shows that it is pressed (:active) only on a page that listens for fingers. And there, before iOS 18.3,
// a finger beside an open menu does not close it.
document.addEventListener('touchstart', e => {
  for (const menu of document.querySelectorAll('[popover]:not([popover=manual])')) {
    if (menu.matches(':popover-open') && !menu.contains(e.target) && !e.target.closest(`[popovertarget="${menu.id}"]`)) menu.hidePopover();
  }
}, { passive: true });
// Two fingers have enlarged the page (.closer): then one finger moves it, also over what it otherwise swipes.
if (window.visualViewport) visualViewport.addEventListener('resize', () => document.documentElement.classList.toggle('closer', visualViewport.scale > 1.05));

// Instant theme switch: the colours flip in one frame. Transitions are off for that frame (.theme-now),
// so nothing fades over at its own speed.
const switchTheme = change => {
  const root = document.documentElement;
  root.classList.add('theme-now');
  change();
  getComputedStyle(root).color; // apply the new colours while transitions are still off
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-now')));
};
