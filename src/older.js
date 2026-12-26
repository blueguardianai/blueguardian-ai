// For browsers from before the summer of 2024 only (theme.js asks for it): an iPhone 8 or X, a computer with Windows 7. They
// do not know everything that the stylesheets and the scripts use, and would show a page without colours and boxes. Here they
// get something simpler in its place. Every part looks first whether the browser needs it. test/older.test.mjs tries it.
// Written in the JavaScript of 2018: the oldest ones must be able to read it, too, and to say that they are too old.
'use strict';
{ // what is named here stays here: the page has other scripts
  const can = (...what) => CSS.supports(...what), popovers = 'showPopover' in HTMLElement.prototype; // before it gets them below

  // ---------- the stylesheet ----------

  // name(a, b) becomes what make([a, b]) gives back, those inside others first.
  function eachCall(css, name, make) {
    let out = '', at = 0;
    for (let i; (i = css.indexOf(`${name}(`, at)) >= 0;) {
      const parts = [];
      let from = i + name.length + 1, k = from;
      for (let deep = 1; deep && k < css.length; k++) {
        if (css[k] === '(') deep++;
        if (css[k] === ')') deep--;
        if (!deep || (deep === 1 && css[k] === ',')) { parts.push(eachCall(css.slice(from, k), name, make).trim()); from = k + 1; }
      }
      out += css.slice(at, i) + make(parts);
      at = k;
    }
    return out + css.slice(at);
  }

  // oklch(0.5 0.16 250 / .5): how light it is, its a and b (OKLab), and how solid. And that in red, green and blue.
  function lab(colour) {
    const [l, c, h, , solid] = colour.split(/\s+/).map(parseFloat);
    return [l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180), solid === undefined ? 1 : solid];
  }
  function rgba([l, a, b, solid]) {
    const [x, y, z] = [l + .3963377774 * a + .2158037573 * b, l - .1055613458 * a - .0638541728 * b, l - .0894841775 * a - 1.291485548 * b].map(v => v ** 3);
    const light = [4.0767416621 * x - 3.3077115913 * y + .2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - .3413193965 * z, -.0041960863 * x - .7034186147 * y + 1.707614701 * z];
    return `rgba(${light.map(v => Math.round(255 * Math.min(1, Math.max(0, v > .0031308 ? 1.055 * v ** (1 / 2.4) - .055 : 12.92 * v)))).join(', ')}, ${+solid.toFixed(3)})`;
  }
  const plainly = css => eachCall(css, 'oklch', ([colour]) => rgba(lab(colour)));

  // a:has(b) becomes a.has-0: Firefox before 121 cannot look inside an element, so this script does and gives it the class.
  const has = [];
  function named(css) {
    for (let i; (i = css.indexOf(':has(')) >= 0;) {
      let from = i, to = i + 5;
      for (let deep = 0; from && (deep || !/[{};,]/.test(css[from - 1])); from--) deep += css[from - 1] === ')' ? 1 : css[from - 1] === '(' ? -1 : 0;
      for (let deep = 1; deep && to < css.length; to++) deep += css[to] === '(' ? 1 : css[to] === ')' ? -1 : 0;
      const who = css.slice(from, i).trim(), what = css.slice(i + 5, to - 1).replace(/(^|, *)(?=[>+~])/g, '$1:scope ');
      let k = has.findIndex(one => one.who === who && one.what === what);
      if (k < 0) k = has.push({ who, what }) - 1;
      css = `${css.slice(0, i)}.has-${k}${css.slice(to)}`;
    }
    return css;
  }
  const look = () => has.forEach(({ who, what }, k) => {
    for (const el of document.querySelectorAll(who)) if (!el.querySelector(what) === el.classList.contains(`has-${k}`)) el.classList.toggle(`has-${k}`);
  });
  if (!can('selector(:has(a))')) {
    let due;
    const soon = () => { due = due || requestAnimationFrame(() => { due = 0; look(); }); };
    new MutationObserver(soon).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    for (const type of ['input', 'change', 'focusin', 'focusout']) addEventListener(type, soon, true);
    addEventListener('beforeprint', look); // the report is on the page only now
  }

  // A whole stylesheet, for this browser. base: the folder it comes from.
  function translate(css, base) {
    css = css.replace(/\/\*[^]*?\*\//g, '').replace(/url\((["']?)(?!["']?(?:data:|#|\/|https?:))/g, `url($1${base}`);
    const root = () => (css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').match(/:root \{[^}]*\}/g) || []).join(''), tokens = { transparent: [0, 0, 0, 0], white: [1, 0, 0, 1], black: [0, 0, 0, 1] };
    for (const said of root().match(/--[\w-]+:[^;]*/g) || []) tokens[`var(${said.split(':')[0]})`] = said.slice(said.indexOf(':') + 1).trim();
    // What a colour is in the light or in the dark look (0, 1). Nothing, if its place on the page decides: var(--c).
    const known = (colour, look) => {
      const one = eachCall(colour, 'light-dark', both => both[look]);
      if (/^oklch\([^)]*\)$/.test(one)) return lab(one.slice(6, -1));
      return typeof tokens[one] === 'string' ? known(tokens[one], look) : tokens[one];
    };
    css = css.replace(/color-mix\(in oklch/g, 'color-mix(in oklab'); // blue mixed with transparent in OKLCH is pink in Chrome 111 to 116
    if (!can('color', 'color-mix(in oklab, red, red)')) css = eachCall(css, 'color-mix', ([, ...two]) => {
      const [[one, much], [other, rest]] = two.map(part => /^(.*?\)|\w+)(?:\s+(.+))?$/.exec(part).slice(1)), share = much ? parseFloat(much) / 100 : rest ? 1 - parseFloat(rest) / 100 : .5;
      const looks = [0, 1].map(look => {
        const a = known(one, look), b = known(other, look), solid = a && b && a[3] * share + b[3] * (1 - share);
        return solid >= 0 && rgba([0, 1, 2].map(i => (a[i] * a[3] * share + b[i] * b[3] * (1 - share)) / solid).concat(solid));
      });
      if (looks[0]) return looks[0] === looks[1] ? looks[0] : `light-dark(${looks})`;
      if (other === 'transparent' && !(share >= .6)) return `rgba(118, 130, 150, ${much || .5})`; // of an unknown colour: a grey that shines through
      return share < .5 ? other : one; // the larger part alone
    });
    if (!can('color', 'light-dark(red, red)')) {
      // --light and --dark: one is nothing, so that the colour after it counts, the other is empty. Where they change, all colours are said again.
      const both = text => eachCall(text, 'light-dark', ([light, dark]) => `var(--light, ${light}) var(--dark, ${dark})`), all = (both(root()).match(/--[\w-]+:\s*var\(--light,[^;]*;/g) || []).join(' ');
      css = both(css).replace(/color-scheme: (?:only )?(light|dark);/g, (_, now) => `color-scheme: ${now}; --light: ${now === 'light' ? 'initial' : ''} ; --dark: ${now === 'dark' ? 'initial' : ''} ; ${all}`);
    }
    if (!can('background-image', 'linear-gradient(in oklab, red, red)')) css = css.replace(/(gradient\([^(),]*?)\s*\bin okl(?:ab|ch)(,\s*)/g, (_, start, comma) => start + (start.slice(-1) === '(' ? '' : comma));
    if (!can('color', 'oklch(0 0 0)')) css = plainly(css);
    if (!can('mask-image', 'none')) css = css.replace(/([\s;{])(mask(?:-image|-position)?:[^;}]*)/g, '$1-webkit-$2; $2');
    if (!can('container-type', 'inline-size')) css = css.replace(/@container \(max-width: (\d+)px\)/g, (_, px) => `@media (max-width: ${+px + 40}px)`)
      .replace(/@container \([^{]*height[^{]*/g, '@media not all ') // how high a box is, nothing else can ask: without these rules
      .replace(/(\d)cq(h|min)?[wi]?\b/g, (_, n, side) => `${n}v${side || 'w'}`);
    if (!can('height', '1svh')) css = css.replace(/(\d)[sld]vh\b/g, '$1vh');
    if (!can('overflow', 'clip')) css = css.replace(/(overflow(?:-x)?): clip/g, '$1: hidden');
    if (!can('width', 'calc(cos(0deg) * 1px)')) css += [0, 1, 2, 3, 4, 5, 6].map(i => { // the website's seven steps around a circle
      const [left, top] = [Math.cos, Math.sin].map(to => 50 + 37 * to((i / 7 - .25) * 2 * Math.PI));
      return `.ring li:nth-child(${i + 1}) { left: ${left.toFixed(2)}%; top: ${top.toFixed(2)}%; }`;
    }).join(' ');
    if (!can('selector(:has(a))')) css = named(css);
    if (!can('grid-template-columns', 'subgrid')) css += '.bar { grid-template-columns: 11px 11em 1fr 4.8ch; column-gap: 8px; } .o-row, .o-limit { grid-template-columns: 4em minmax(0, 1fr) 44px; column-gap: 12px; }';
    if (popovers) return css;
    return `:where([popover]) { position: fixed; inset: 0; z-index: 9999; width: fit-content; height: fit-content; margin: auto; overflow: auto; }
      :where([popover]:not(.popover-open)) { display: none; } ${css.replace(/:popover-open/g, '.popover-open')}
      .ev-card.popover-open { -webkit-mask: none; mask: none; box-shadow: 0 0 0 100vmax rgba(8, 16, 32, .5); }
      .nav nav.popover-open, #more.popover-open { background: var(--overlay); }`;
  }

  // The page's stylesheet, as soon as the browser has read the line that asks for it.
  new MutationObserver((_, watch) => {
    const link = document.querySelector('link[href*="style.css"], link[href*="site.css"]'), root = document.documentElement;
    if (!link) return;
    watch.disconnect();
    const put = css => {
      const style = Object.assign(document.createElement('style'), { className: 'older' });
      style.textContent = translate(css, link.href.replace(/[^/]*$/, ''));
      link.parentNode.replaceChild(style, link);
    };
    const now = new XMLHttpRequest();
    now.open('GET', link.href, false); // the page waits for it: nobody sees it without its colours
    try {
      now.send();
      put(now.responseText);
    } catch (e) { // without internet, Safari does not get it this way
      root.style.visibility = 'hidden';
      const show = () => { root.style.visibility = ''; };
      fetch(link.href).then(r => r.text()).then(put).then(show, show);
    }
  }).observe(document, { childList: true, subtree: true });
  // The poster has its styles in the page.
  addEventListener('DOMContentLoaded', () => { for (const style of document.querySelectorAll('style:not(.older)')) style.textContent = translate(style.textContent, ''); });
  // Colours that the scripts write into the page: style="--c: oklch(...)".
  if (!can('color', 'oklch(0 0 0)')) new MutationObserver(changes => {
    for (const place of new Set(changes.map(c => c.target))) for (const el of [place, ...place.querySelectorAll('[style*="oklch("]')]) {
      const style = el.getAttribute && el.getAttribute('style');
      if (style && style.includes('oklch(')) el.setAttribute('style', plainly(style));
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });

  // ---------- what the scripts use ----------

  const give = (to, name, value) => { if (!to[name]) Object.defineProperty(to, name, { value, configurable: true, writable: true }); };
  give(Map, 'groupBy', (list, key) => {
    const groups = new Map();
    for (const one of list) { const k = key(one); if (groups.has(k)) groups.get(k).push(one); else groups.set(k, [one]); }
    return groups;
  });
  give(Array.prototype, 'toSorted', function (by) { return [...this].sort(by); });
  give(Array.prototype, 'toReversed', function () { return [...this].reverse(); });
  give(window, 'OffscreenCanvas', function (width, height) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.convertToBlob = ({ type, quality } = {}) => new Promise(done => canvas.toBlob(done, type, quality));
    return canvas;
  });
  give(CanvasRenderingContext2D.prototype, 'roundRect', function (x, y, w, h, r) { // the pictures to share (card.js)
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  });
  if (!can('color', 'oklch(0 0 0)')) { // the same pictures
    const known = colour => (typeof colour === 'string' ? plainly(colour) : colour);
    const { addColorStop } = CanvasGradient.prototype, { prototype } = CanvasRenderingContext2D, fill = Object.getOwnPropertyDescriptor(prototype, 'fillStyle');
    CanvasGradient.prototype.addColorStop = function (at, colour) { addColorStop.call(this, at, known(colour)); };
    Object.defineProperty(prototype, 'fillStyle', { configurable: true, get: fill.get, set(colour) { fill.set.call(this, known(colour)); } });
  }

  // What opens over the page: the menus, the event cards and the messages.
  if (!popovers) {
    const { matches } = Element.prototype, all = () => document.querySelectorAll('[popover]:not([popover=manual]).popover-open');
    Element.prototype.matches = function (selector) { return matches.call(this, selector.replace(':popover-open', '.popover-open')); };
    HTMLElement.prototype.hidePopover = function () { this.classList.remove('popover-open'); };
    HTMLElement.prototype.showPopover = function () {
      if (this.getAttribute('popover') === 'manual') ([...document.querySelectorAll('dialog[open]')].pop() || document.body).appendChild(this); // a message stands over the open window
      this.offsetWidth; // it is in its new place before it opens: so it slides in
      this.classList.add('popover-open');
    };
    addEventListener('close', e => { for (const message of e.target.querySelectorAll('[popover=manual]')) document.body.appendChild(message); }, true);
    addEventListener('click', e => { // on its button, or beside it
      const button = e.target.closest('[popovertarget]'), its = button && document.getElementById(button.getAttribute('popovertarget'));
      const open = its && !its.classList.contains('popover-open') && button.getAttribute('popovertargetaction') !== 'hide';
      for (const other of all()) if (other === its || !other.contains(e.target)) other.hidePopover();
      if (open) its.showPopover();
    }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape') for (const one of all()) one.hidePopover(); });
  }

  // ---------- too old ----------

  // Without these the app does not start, or things lie in the wrong places: Chrome before 104, Firefox before 104, Safari before 15.4.
  if (!Array.prototype.findLast || !window.structuredClone || !can('translate', 'none')) addEventListener('DOMContentLoaded', () => {
    const note = document.createElement('p'), english = (localStorage.lang || document.documentElement.lang) === 'en';
    note.style.cssText = 'position: relative; z-index: 9999; margin: 0; padding: 14px 18px; font: 17px/1.4 sans-serif; color: #111; background: #ffe08a;';
    note.textContent = english ? 'This browser is too old for BlueGuardian AI. Please update it, or open the page on another device.'
      : 'Αυτός ο browser είναι πολύ παλιός για το BlueGuardian AI. Ενημερώστε τον ή ανοίξτε τη σελίδα σε άλλη συσκευή.';
    document.body.insertBefore(note, document.body.firstChild);
  });
}
