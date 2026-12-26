// node test/texts.test.mjs
// The app's texts (src/i18n.js) and the website's: nothing missing, nothing forgotten in one language.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const list = (dir, ends) => fs.readdirSync(new URL('../' + dir, import.meta.url)).filter(f => f.endsWith(ends)).map(f => dir + f);
const source = read('src/i18n.js'), table = source.slice(source.indexOf('const T = {'), source.indexOf('\n};') + 3);
const T = new Function(table + 'return T')();
const pages = ['src/index.html', ...list('site/', '.html')], code = list('src/', '.js').filter(f => f !== 'src/i18n.js');

// No name twice: the second text would silently take the first one's place.
const names = [...table.matchAll(/^  (\w+): \[/gm)].map(m => m[1]);
assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], 'src/i18n.js: a name that is there twice');
assert.ok(names.length > 600, 'src/i18n.js: the names were not found');

// Both languages are there and fill in the same things.
const holes = s => [...new Set(s.match(/\{\w+\}/g))].sort().join();
for (const [key, row] of Object.entries(T)) {
  assert.ok(row.length === 2 && row.every(s => typeof s === 'string' && s.trim()), `${key}: needs [Greek, English]`);
  assert.equal(holes(row[0]), holes(row[1]), `${key}: the two languages fill in different things`);
}

// The first of a month has an article of its own in Greek.
const t = new Function('T', 'lang', `${source.match(/^export (const t = [^]*?;)\n/m)[1]} return t;`)(T, 'el');
assert.match(t('planSolve', { day: '1 Μαΐου 2027' }), /γύρω στην 1η\u00a0Μαΐου 2027\.$/);
assert.match(t('planSolve', { day: '21 Μαΐου 2027' }), /γύρω στις 21 Μαΐου 2027\.$/);

// Every text that is asked for exists. t('stage_' + x): at least one starts like that.
const known = key => assert.ok(key in T, `src/i18n.js has no "${key}"`);
for (const [, key] of read('src/index.html').matchAll(/ data-t(?:-[a-z-]+)?="([^"]+)"/g)) known(key);
const all = code.map(read).join('\n');
for (const [, key, plus] of all.matchAll(/\bt\('(\w+)'( \+)?/g)) plus ? assert.ok(Object.keys(T).some(k => k.startsWith(key)), `src/i18n.js has nothing like "${key}…"`) : known(key);

// Every window tells a screen reader its name: a text, or a title that is in the page or comes from a script.
for (const [dialog] of read('src/index.html').matchAll(/<dialog[^>]*>/g)) {
  const title = / aria-labelledby="([^"]+)"/.exec(dialog)?.[1];
  assert.ok(title ? (read('src/index.html') + all).includes(`id="${title}"`) : dialog.includes(' data-t-aria-label="'), `${dialog} has no name`);
}

// A Latin letter inside a Greek word looks right, but a screen reader and a search stumble over it.
const mixed = s => s.replace(/\\n|\\u00a0/g, ' ').match(/[\p{Script=Greek}]+[A-Za-z]+|[A-Za-z]+[\p{Script=Greek}]+/u)?.[0];
for (const path of ['src/i18n.js', 'src/ideas-data.js', 'src/ai/classes.json', 'src/ai/nothing.json', 'README.md', ...pages]) assert.equal(mixed(read(path)), undefined, `${path}: a word with letters of both alphabets`);

// On the website every Greek text has its English one next to it.
for (const path of pages.slice(1)) {
  const html = read(path), n = lang => html.match(new RegExp(`<(?!html)[^>]* lang="${lang}"`, 'g'))?.length ?? 0;
  assert.equal(n('el'), n('en'), `${path}: as many texts in Greek as in English`);
  for (const [img, alt] of html.matchAll(/<img[^>]* alt="([^"]+)"[^>]*>/g)) assert.match(img, / data-alt="[A-Z][^"]+"/, `${path}: the picture "${alt}" is not described in English`);
}

console.log('texts: ok');
