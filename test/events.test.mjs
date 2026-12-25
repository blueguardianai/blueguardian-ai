// node test/events.test.mjs
// x.onclick = e => a && b() gives back false whenever a is false, and the browser takes that as "do not do it": a link in the
// window opens nothing, a file is not saved, the Tab key stays where it is. Such a handler needs braces: e => { if (a) b(); }
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url), list = (dir, ends) => fs.readdirSync(new URL(dir, root)).filter(f => f.endsWith(ends)).map(f => dir + f);
const risky = /\.on[a-z]+ = (?:async )?(?:\w+|\([^)]*\)) => (?!\{)[^;\n]*(?:&&|\.toggle\()[^\n]*/g;
assert.equal('dlg.onclick = e => e.target === dlg && dlg.close();'.match(risky)?.length, 1);
assert.equal('dlg.onclick = e => { if (e.target === dlg && open) dlg.close(); };'.match(risky), null);

for (const file of [...list('src/', '.js'), ...list('site/', '.html'), 'scripts/build-web.mjs'])
  assert.deepEqual(fs.readFileSync(new URL(file, root), 'utf8').match(risky), null, `${file}: a handler that can give back false`);

console.log('events: ok');
