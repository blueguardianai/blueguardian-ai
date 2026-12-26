// node test/events.test.mjs
// Traps that look right in the code and go wrong only sometimes, or only in Safari.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url), list = (dir, ends) => fs.readdirSync(new URL(dir, root)).filter(f => f.endsWith(ends)).map(f => dir + f);
// x.onclick = e => a && b() gives back false whenever a is false, and the browser takes that as "do not do it": a link in the
// window opens nothing, a file is not saved, the Tab key stays where it is. Such a handler needs braces: e => { if (a) b(); }
const risky = /\.on[a-z]+ = (?:async )?(?:\w+|\([^)]*\)) => (?!\{)[^;\n]*(?:&&|\.toggle\()[^\n]*/g;
assert.equal('dlg.onclick = e => e.target === dlg && dlg.close();'.match(risky)?.length, 1);
assert.equal('dlg.onclick = e => { if (e.target === dlg && open) dlg.close(); };'.match(risky), null);
// An observer may bring several pieces of news at once: on a slow computer "not to be seen" and "to be seen" come together.
// Whoever looks only at the first, ([e]) => ..., then leaves the Digital Twin asleep.
const first = /new \w+Observer\((?:async )?\(\[[^\n]*/g;
assert.equal('new IntersectionObserver(([e]) => { seen = e.isIntersecting; })'.match(first)?.length, 1);
assert.equal('new IntersectionObserver(news => { seen = news.at(-1).isIntersecting; })'.match(first), null);
// Safari's engine may leave a page empty for good after document.startViewTransition(): it has to do without the soft change.
const soft = /^(?!.*navigator\.vendor).*document\.startViewTransition\(.*$/gm;
assert.equal('if (!again) document.startViewTransition(swap);'.match(soft)?.length, 1);
// And it may draw a layer with mix-blend-mode as if it had none: a tint over a map then covers all of it. Over the card's plain
// colour, as under the game's banner, nothing is lost.
const blend = /^(?!.*\.banner-art).*mix-blend-mode: (?!normal).*$/gm;
assert.equal('.map::after { mix-blend-mode: multiply; }'.match(blend)?.length, 1);
assert.deepEqual(fs.readFileSync(new URL('src/style.css', root), 'utf8').match(blend), null, 'src/style.css: a layer that may cover what lies under it in Safari');

// An entry of a list without a value of its own has its text as the value, and a browser that translates the page changes that text.
const nameless = /<option(?![^>]* value=)[^>]*>/g;
assert.equal('<option>${esc(n)}</option>'.match(nameless)?.length, 1);
assert.equal('<option data-t="x" value="a">A</option>'.match(nameless), null);

for (const file of [...list('src/', '.js'), ...list('src/', '.html'), ...list('site/', '.html'), 'site/site.js', 'scripts/build-web.mjs']) {
  const code = fs.readFileSync(new URL(file, root), 'utf8');
  assert.deepEqual(code.match(risky), null, `${file}: a handler that can give back false`);
  assert.deepEqual(code.match(first), null, `${file}: an observer that reads only the first piece of news`);
  assert.deepEqual(code.match(soft), null, `${file}: a soft page change in Safari too`);
  assert.deepEqual(code.match(nameless), null, `${file}: an entry of a list without a value`);
}

console.log('events: ok');
