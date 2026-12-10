// Compose a scene from the sub-skills' parts: numbered run_code recipes plus ONE document driven by one clock.
// usage: node scripts/compose.mjs scene.json out-folder [--merge existing.html]
//   scene.json: shared `clock`, `camera`, `fog`, then one block per part used: `ride`, `horizon`, `sprites`, `speedFx`
//   (see scripts/example-scene.json). --merge appends the document's script to an existing one (the road's
//   ride.html, or the file's current document) instead of writing a new page.
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hex, num, root, source, vec3 } from './lib.mjs';

// Order matters: the ride part sets heading and lateral before the far layers and the camera read them.
export const PARTS = [
  ['ride', 'subskills/ride/scripts/ride.mjs'],
  ['horizon', 'subskills/horizon/scripts/horizon.mjs'],
  ['sprites', 'subskills/sprites/scripts/sprites.mjs'],
  ['speedFx', 'subskills/speed-fx/scripts/speed-fx.mjs'],
];

export function validateShared(scene) {
  const c = scene.clock;
  assert(c, 'clock: missing');
  num(c.unitSpeed, 0.01, 1e5, 'clock.unitSpeed (scene units per second at pace 1)');
  num(c.period, 2, 600, 'clock.period'); num(c.cruise, 0, 50, 'clock.cruise'); num(c.rush, c.cruise, 50, 'clock.rush');
  for (const k of ['up', 'down']) assert(Array.isArray(c[k]) && c[k].length === 2 && c[k][0] < c[k][1] && c[k][0] >= 0 && c[k][1] <= c.period, 'clock.' + k + ': [start, end] inside the period');
  assert(c.up[1] <= c.down[0], 'clock: the rush must end (down) after it starts (up)');
  const cam = scene.camera;
  assert(cam && typeof cam.name === 'string', 'camera.name');
  vec3(cam.eye, 'camera.eye'); vec3(cam.aim, 'camera.aim');
  num(cam.fov, 10, 120, 'camera.fov (vertical, degrees)'); num(cam.aspect, 0.3, 4, 'camera.aspect (delivery width / height)');
  const f = scene.fog;
  assert(f, 'fog: missing'); hex(f.color, 'fog.color'); num(f.near, 0, 1e6, 'fog.near'); num(f.far, f.near + 1, 1e7, 'fog.far');
}

export async function compose(scene, { merge = null, base = process.cwd() } = {}) {
  validateShared(scene);
  const used = PARTS.filter(([k]) => scene[k]);
  assert(used.length, 'scene.json uses no part (ride, horizon, sprites, speedFx)');
  const mods = [], resolved = { clock: scene.clock, camera: scene.camera, fog: scene.fog };
  for (const [k, rel] of used) {
    const mod = await import(pathToFileURL(path.join(root, rel)));
    resolved[k] = await mod.resolve(scene[k], resolved, base);
    mods.push([k, mod, resolved[k]]);
  }
  for (const [, mod, cfg] of mods) mod.validate(cfg, resolved); // parts check each other (a card inside the pool)
  const outputs = [];
  for (const [k, mod, cfg] of mods) {
    for (const [label, code] of mod.recipes(cfg, resolved)) {
      outputs.push([String(outputs.length + 1).padStart(2, '0') + '-' + k + '-' + label + '.js', code]);
    }
  }
  const body = ['const CFG = ' + JSON.stringify(resolved) + ';', source('scripts/kit.js')];
  for (const [, mod, cfg] of mods) body.push(mod.part(cfg, resolved));
  body.push("KIT.start().catch((e) => KIT.banner('Scene document failed: ' + (e && e.message || e)));");
  // One block: its const names cannot collide with another script of the same document (the road's CFG).
  const script = '<script>\n{\n' + body.join('\n') + '\n}\n</script>';
  new Function(body.join('\n')); // syntax check before anything is sent
  let html;
  if (merge) {
    assert(merge.includes('</body>'), 'merge: the document has no </body>');
    assert(!merge.includes('const KIT ='), 'merge: this document already holds a composed scene');
    const at = merge.lastIndexOf('</body>'); // not String.replace: it would read the $' in the script as a pattern
    html = merge.slice(0, at) + script + '\n' + merge.slice(at);
  } else {
    html = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;pointer-events:none}</style></head><body>\n' + script + '\n</body></html>';
  }
  outputs.push(['scene.html', html]);
  return outputs;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), mi = args.indexOf('--merge');
  const merge = mi >= 0 ? await readFile(args.splice(mi, 2)[1], 'utf8') : null;
  const [file, dest] = args;
  if (!file || !dest) throw new Error('usage: node scripts/compose.mjs scene.json out-folder [--merge existing.html]');
  const outputs = await compose(JSON.parse(await readFile(file, 'utf8')), { merge, base: path.dirname(path.resolve(file)) });
  await mkdir(dest, { recursive: true });
  if ((await readdir(dest)).length) throw new Error('choose an empty output folder');
  for (const [name, body] of outputs) await writeFile(path.join(dest, name), body, { flag: 'wx' });
  console.log(outputs.length - 1 + ' recipes and scene.html written to ' + dest + ': run the recipes in order, then set the document');
}
