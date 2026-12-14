// Builds the 3D Innovation Lab models: for each lab3d/<id>.sculta,
//   src/img/lab-<id>.jpg   a render in its test setup (Blender, lab3d/render.py)
//   src/lab/<id>.stl       one printable solid, in millimetres (opens in Tinkercad and in slicers)
// Needs Sculta (https://github.com/wrong-nebula/sculta; set SCULTA to its binary) and Blender.
// Not part of the website build: run it after changing a model, then commit what it writes.
//   node lab3d/build.mjs [id ...]
// In a model, parts named scene_* are only scenery for the render, and the line `# render: {...}`
// holds the render options (see render.py).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const sculta = process.env.SCULTA ?? path.join(os.homedir(), 'sculta/target/release/sculta');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab3d-'));
fs.mkdirSync(path.join(root, 'src/lab'), { recursive: true });
const only = process.argv.slice(2);
const ids = fs.readdirSync(path.join(root, 'lab3d')).filter(f => f.endsWith('.sculta')).map(f => f.slice(0, -7))
  .filter(id => !only.length || only.includes(id));

for (const id of ids) {
  const file = path.join(root, 'lab3d', `${id}.sculta`);
  const code = fs.readFileSync(file, 'utf8');
  const opt = /^# render: (\{.*\})$/m.exec(code)?.[1] ?? '{}';
  const run = (args, input) => execFileSync(sculta, args, { input, encoding: 'utf8' });

  // The scene with materials, for the render.
  const glb = path.join(tmp, `${id}.glb`);
  const scene = run(['eval', '--strict', '--scene', '--out', glb, file]);

  // The printable solid: every part that is not scenery, joined into one.
  const all = [...scene.matchAll(/^- (\w+): V=/gm)].map(m => m[1]);
  const parts = all.filter(p => !p.startsWith('scene_'));
  const print = `${code}\n_all = union([${parts.join(', ')}])\n${all.map(p => `del("${p}")`).join('\n')}\nprint_${id.replace(/-/g, '_')} = _all\n`;
  const report = run(['eval', '--strict', '--out', path.join(root, 'src/lab', `${id}.stl`)], print);
  console.log(id, report.split('\n').find(l => l.includes('WT=')).trim().replace(/ tags:.*/, ''));

  execFileSync('blender', ['-b', '--factory-startup', '--python', path.join(root, 'lab3d/render.py'), '--',
    glb, path.join(root, 'src/img', `lab-${id}.jpg`), opt], { stdio: ['ignore', 'ignore', 'inherit'] });
}
fs.rmSync(tmp, { recursive: true, force: true });
