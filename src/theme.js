// Classic script in <head>: sets the theme before first paint so the page never flashes.
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  document.documentElement.dataset.theme = localStorage.theme ?? (systemDark.matches ? 'dark' : 'light');
};
systemDark.addEventListener('change', applyTheme);
applyTheme();

// Instant theme switch: the colours flip in one frame. Transitions are off for that frame (.theme-now),
// so nothing fades over at its own speed.
const switchTheme = change => {
  const root = document.documentElement;
  root.classList.add('theme-now');
  change();
  getComputedStyle(root).color; // apply the new colours while transitions are still off
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-now')));
};
