// node test/older.test.mjs
// src/older.js puts simpler styles in the place of what an older browser does not know. Here the real stylesheets go through
// it for a browser that knows nothing of it: nothing new may be left, no rule may get lost and the colours must be the same.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const OLDER = read('src/older.js');

// The part of a page that it needs. knows(property, value): what this browser can do.
function browser(knows = () => false) {
  const page = vm.createContext({
    CSS: { supports: knows }, HTMLElement: class {}, Element: class { matches() {} }, MutationObserver: class { observe() {} }, addEventListener() {}, document: {},
    CanvasGradient: class { addColorStop() {} }, CanvasRenderingContext2D: class { set fillStyle(colour) { this.now = colour; } get fillStyle() { return this.now; } },
  });
  vm.runInContext('var window = globalThis; delete Map.groupBy; delete Array.prototype.toSorted; delete Array.prototype.toReversed;', page);
  vm.runInContext(OLDER.replace(/\}\n$/, 'window.translate = translate;\n}'), page);
  return page;
}
const { translate } = browser(), one = (css, how = translate) => how(` a { ${css} }`, '').match(/ a \{ (.*?) \}/)[1];

// The real ones
const plain = css => css.replace(/\/\*[^]*?\*\//g, ''), count = (css, c) => css.split(c).length;
for (const [file, css] of [['src/style.css', read('src/style.css')], ['site/site.css', read('site/site.css')], ['site/poster.html', read('site/poster.html').match(/<style>([^]*?)<\/style>/)[1]]]) {
  assert.doesNotMatch(plain(css), /@supports[^{]*:has\(/, `${file}: :has() needs no @supports, older.js brings it`);
  const out = translate(css, 'https://x.gr/app/');
  for (const what of [/oklch\([^)]*\)/, /color-mix\([^;]*/, /light-dark\([^;]*/, /\bin okl[^;]*/, /:has\([^{]*/, /@container[^{]*/, /\dcq\w+/, /\d[sld]vh/, /:popover-open/, /overflow(?:-x)?: clip/, /undefined|NaN/])
    assert.equal(out.match(what)?.[0], undefined, `${file}: an older browser does not know this`);
  for (const [open, shut] of ['{}', '()', '[]']) assert.equal(count(out, open), count(out, shut), `${file}: a ${open} without its ${shut}`);
  assert.ok(count(out, '{') >= count(plain(css), '{'), `${file}: a rule got lost`);
  for (const [, to] of out.matchAll(/url\(([^)]{0,60})/g)) assert.match(to, /^["']?(https:\/\/x\.gr\/app\/[^"']|data:|#)/, `${file}: a picture whose address is wrong now`);
}

// Colours: what the browsers show for the same ones
assert.equal(one('color: oklch(0.62796 0.25768 29.2339)'), 'color: rgba(255, 0, 0, 1)');
assert.equal(one('color: oklch(1 0 0 / .5)'), 'color: rgba(255, 255, 255, 0.5)');
assert.equal(one('color: color-mix(in oklab, black, white)'), 'color: rgba(99, 99, 99, 1)');
assert.equal(one('color: color-mix(in oklch, oklch(0.62796 0.25768 29.2339) 30%, transparent)'), 'color: rgba(255, 0, 0, 0.3)');
assert.equal(one('background: color-mix(in oklab, var(--c) 8%, var(--surface))'), 'background: var(--surface)', 'nobody knows --c: the larger part');
assert.equal(one('background: color-mix(in oklab, var(--c) 8%, transparent)'), 'background: rgba(118, 130, 150, 8%)');
assert.equal(one('background: linear-gradient(in oklab, red, blue), radial-gradient(circle at 50% 38% in oklch, red, blue)'), 'background: linear-gradient(red, blue), radial-gradient(circle at 50% 38%, red, blue)');

// Light and dark: --light and --dark are switched wherever the page says which look it has
const both = translate(':root { color-scheme: only light; --a: light-dark(oklch(1 0 0), oklch(0 0 0)); --b: color-mix(in oklab, var(--a) 50%, black); }\n[data-theme="dark"] { color-scheme: dark; }', '');
assert.match(both, /--a: var\(--light, rgba\(255, 255, 255, 1\)\) var\(--dark, rgba\(0, 0, 0, 1\)\)/);
assert.match(both, /--b: var\(--light, rgba\(99, 99, 99, 1\)\) var\(--dark, rgba\(0, 0, 0, 1\)\)/, 'a mix of known colours');
assert.match(both, /\{ color-scheme: dark; --light:  ; --dark: initial ; --a: .* --b: .*\}/, 'the colours are said again where the look changes');

assert.doesNotMatch(translate(':root { --a: light-dark(oklch(1 0 0), oklch(0 0 0)); }\n@media (prefers-contrast: more) {\n  .b { top: 0; }\n  :root { --a: light-dark(oklch(0 0 0), oklch(1 0 0)); }\n}\n.c { color-scheme: dark; }', '').match(/\.c \{.*/)[0],
  /--light, rgba\(0/, 'what counts for somebody who wants a high contrast, for everybody');

// Boxes and menus
assert.match(translate('.b:has(> i, .x) .c { top: 0; }', ''), / \.b\.has-\d+ \.c \{ top: 0; \}/);
assert.equal(one('width: max(100cqw, 150cqh)'), 'width: max(100vw, 150vh)');
assert.match(translate('@container (max-width: 480px) { a { top: 0; } }\n@container (min-height: 350px) or ((min-height: 285px) and (max-width: 330px)) { b { top: 0; } }', ''), /@media \(max-width: 520px\) \{ a [^]*@media not all \{ b/);
assert.match(translate('@keyframes a { to { mask-position: 0 0; } }', ''), /-webkit-mask-position: 0 0; mask-position: 0 0/);
assert.match(translate('@font-face { src: url(fonts/a.woff2); } a { background: url("data:image/svg+xml,x"); } b { background: url("img/a.webp") 0 / 2px; }', 'https://x.gr/'), /url\(https:\/\/x\.gr\/fonts\/a\.woff2\).*url\("data:.*url\("https:\/\/x\.gr\/img\/a\.webp"\) 0/s);

// A browser that only does not know light-dark() keeps everything else as it is
const newer = browser((what, value = '') => !value.includes('light-dark')).translate;
assert.equal(one('color: light-dark(oklch(1 0 0), red); background: color-mix(in oklab, red, blue)', newer), 'color: var(--light, oklch(1 0 0)) var(--dark, red); background: color-mix(in oklab, red, blue)');

// The functions that the app uses
const get = code => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, browser()));
assert.deepEqual(get('[...Map.groupBy([1, 2, 3], n => n % 2)]'), [[1, [1, 3]], [0, [2]]]);
assert.deepEqual(get('[[3, 1, 2].toSorted(), [3, 1, 2].toReversed()]'), [[1, 2, 3], [2, 1, 3]]);
assert.equal(get('(() => { const g = new CanvasRenderingContext2D(); g.fillStyle = "oklch(1 0 0)"; return g.fillStyle; })()'), 'rgba(255, 255, 255, 1)');

// The oldest browsers must be able to read both files, or they cannot even say that they are too old
for (const file of ['src/older.js', 'src/theme.js'])
  assert.equal(plain(read(file)).replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '').match(/\?\?|\?\.(?=[\w[(])|\|\|=|&&=|\.(?:at|replaceAll|flat|flatMap|matchAll|allSettled)\(|catch \{|\d_\d/)?.[0], undefined, `${file}: newer than 2018`);

console.log('older: ok');
