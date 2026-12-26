// Classic script in <head>: sets the theme before first paint so the page never flashes.
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  document.documentElement.dataset.theme = localStorage.theme || (systemDark.matches ? 'dark' : 'light');
};
systemDark.addEventListener('change', applyTheme);
applyTheme();

// A browser from before the summer of 2024 does not know everything that the pages use: older.js helps it. What these two
// lines ask for came last: the first in Chrome 123 and Safari 17.5, the second in Firefox 127.
if (!(window.CSS && CSS.supports('color', 'light-dark(red, red)') && CSS.supports('background-image', 'linear-gradient(in oklab, red, red)'))) {
  document.write(`<script src="${document.currentScript.src.replace('theme.js', 'older.js')}"></script>`);
}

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
