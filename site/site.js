// Landing page: language, theme, live totals. Loaded in <head> so the language is set before first paint.

// Same localStorage keys as the app, so the choice carries over when it opens.
const setLang = () => {
  document.documentElement.lang = localStorage.lang ?? 'el'; // Greek unless the visitor switches
};
setLang();

addEventListener('DOMContentLoaded', () => {
  document.querySelector('#lang').onclick = () => {
    localStorage.lang = document.documentElement.lang === 'el' ? 'en' : 'el';
    setLang();
  };
  const swap = document.querySelector('#theme .swap');
  const syncTheme = () => swap.classList.toggle('on', document.documentElement.dataset.theme === 'dark');
  document.querySelector('#theme').onclick = e => revealTheme(e.currentTarget, () => {
    localStorage.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    syncTheme();
  });
  systemDark.addEventListener('change', syncTheme); // theme.js follows the system; keep the icon in step
  syncTheme();

  // Phone menu: close it once a link is followed (anchor links stay on the page).
  const menu = document.querySelector('#menu');
  menu.onclick = e => { if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover(); };

  // Total views from GoatCounter's public counter. Shown from 50 views on; hidden if blocked or unavailable.
  const views = document.querySelector('#views');
  if (views) fetch('https://blueguardianai.goatcounter.com/counter/TOTAL.json')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => { if (+d.count.replace(/\D/g, '') < 50) return; views.querySelector('b').textContent = d.count; views.hidden = false; })
    .catch(() => {});

  // Live totals from the community database (same public, read-only key as the app). Only public visits are readable.
  // ponytail: counts the first 1000 rows (the API's page size); switch to a count query past that.
  fetch('https://anrguxneshfmtueyhqgb.supabase.co/rest/v1/shared_visits?select=school,site,litter&limit=1000',
    { headers: { apikey: 'sb_publishable_FbjzC1UmCZttwFs2uW6yxQ_sCQb4nRE' } })
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(rows => {
      rows = rows.filter(r => r.school !== 'Preset'); // reference beaches from a published survey, not school visits
      const key = s => s.trim().toLowerCase();
      const stats = {
        visits: rows.length,
        schools: new Set(rows.map(r => key(r.school))).size,
        beaches: new Set(rows.map(r => key(r.school) + '|' + key(r.site))).size,
        litter: rows.reduce((n, r) => n + (r.litter ?? 0), 0),
      };
      for (const [k, v] of Object.entries(stats)) document.querySelector(`[data-stat="${k}"]`).textContent = v.toLocaleString('el-GR');
      // Nothing shared yet: an invitation instead of a row of zeros.
      document.querySelector('.stats').hidden = !rows.length;
      document.querySelector('#stats-empty').hidden = rows.length > 0;
    })
    .catch(() => {});

});
