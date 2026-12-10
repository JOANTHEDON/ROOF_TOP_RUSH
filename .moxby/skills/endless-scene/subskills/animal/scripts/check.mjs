// Offline check with Node only (no packages): the gait route on the example horse (sim.js: 0 slip, FK == IK, no
// shake) and the document block against a mock bridge (test_driver.js: load check and its mutation cases).
// The block here is assembled like build_block.py but with the solver unminified (build_block.py needs esbuild).
// usage: node scripts/check.mjs [rig.json]   (default: scripts/examples/horse_rig.json)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rigPath = path.resolve(process.argv[2] || path.join(here, 'examples/horse_rig.json'));
const failures = [];
const run = (label, args) => {
  try { const out = execFileSync(process.execPath, args, { cwd: here, encoding: 'utf8' }); if (!/\bPASS\s*$/.test(out)) failures.push(label + ': no PASS\n' + out); }
  catch (e) { failures.push(label + ' failed\n' + String(e.stdout || '') + String(e.stderr || '')); }
};

run('sim.js (gait route)', [path.join(here, 'sim.js'), rigPath]);

const rig = JSON.parse(readFileSync(rigPath, 'utf8'));
const R = { joints: rig.joints, bones: rig.bones.map((b) => ({ name: b.name, head: b.head, parent: b.parent })) };
let g = readFileSync(path.join(here, 'gaits.js'), 'utf8');
g = g.slice(g.indexOf('const GAITS'), g.indexOf('if (typeof module')).trim().replace(/;\s*$/, '');
const gait = readFileSync(path.join(here, 'gait.js'), 'utf8').replace("if (typeof module !== 'undefined') module.exports = { makeGait };", '');
const block = "      const gaitFreeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') gaitFreeze(v); return Object.freeze(o); };\n"
  + "      const GAIT_RIG = gaitFreeze(JSON.parse('" + JSON.stringify(R) + "'));\n"
  + g.split('\n').map((l) => (l.trim() ? '      ' + l : l)).join('\n').replace('const GAITS = {', 'const GAITS = gaitFreeze({') + ');\n'
  + gait + '\n' + readFileSync(path.join(here, 'driver.js'), 'utf8');
const tmp = mkdtempSync(path.join(tmpdir(), 'gait-check-'));
try {
  writeFileSync(path.join(tmp, 'block.js'), block);
  execFileSync(process.execPath, ['--check', path.join(tmp, 'block.js')]);
  run('test_driver.js (document block)', [path.join(here, 'test_driver.js'), path.join(tmp, 'block.js'), rigPath]);
} catch (e) { failures.push('block does not parse\n' + String(e.stderr || e)); }
finally { rmSync(tmp, { recursive: true, force: true }); }

if (failures.length) { console.error(failures.map((f) => 'FAIL ' + f).join('\n')); process.exit(1); }
console.log('ok: gait route and document block (' + rig.bones.length + ' bones)\nPASS');
