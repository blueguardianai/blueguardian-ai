// node test/events.test.mjs
// Two traps that look right in the code and go wrong only sometimes.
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

for (const file of [...list('src/', '.js'), ...list('site/', '.html'), 'site/site.js', 'scripts/build-web.mjs']) {
  const code = fs.readFileSync(new URL(file, root), 'utf8');
  assert.deepEqual(code.match(risky), null, `${file}: a handler that can give back false`);
  assert.deepEqual(code.match(first), null, `${file}: an observer that reads only the first piece of news`);
}

console.log('events: ok');
