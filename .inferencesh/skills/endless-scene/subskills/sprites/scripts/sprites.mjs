// Sprites part for scripts/compose.mjs: cut-out planes from keyed sheets (layout tables from key.mjs), each plane's
// origin on its pivot (the foot by default) so it turns about it; hero parts under the hero anchor, scattered
// copies parented to the ride's bank pieces.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { num, rngSource, root, source } from '../../../scripts/lib.mjs';
import { screenChannels } from './key.mjs';

const PART = { at: [0, 0, 0], pivot: 'foot', swing: 0, hz: 0.8, lean: 0, fps: 0, boil: 0.1, bulge: 1, glow: 0.2, gamma: 1, shadow: true };

export function resolve(cfg, scene, base = process.cwd()) {
  const sheets = (cfg.sheets || []).map((s0) => {
    let lay = s0.layout;
    if (typeof lay === 'string') {
      const file = [path.resolve(base, lay), path.join(root, lay)].find(existsSync);
      assert(file, 'sprites sheet ' + s0.name + ': layout not found: ' + lay);
      lay = JSON.parse(readFileSync(file, 'utf8'));
    }
    const parts = {};
    for (const [n, p0] of Object.entries(s0.parts || {})) {
      const p = { ...PART, ...p0 }, l = lay && lay.parts && lay.parts[n];
      assert(l, 'sprites sheet ' + s0.name + ': part "' + n + '" is not in its layout (names: ' + Object.keys((lay && lay.parts) || {}).join(', ') + ')');
      const k = s0.unitsPerPixel, piv = p.pivot === 'foot' ? l.foot : p.pivot === 'centre' ? [0.5, 0.5] : p.pivot;
      parts[n] = { ...p, rects: l.rects, px: l.size, size: [l.size[0] * k, l.size[1] * k], pivot: piv };
    }
    // chroma: the sheet was not keyed on disk (an image generated inside Spline): key it in the shader
    const screen = s0.chroma ? screenChannels(s0.chroma) : null;
    return { slot: 'Tex ' + s0.name, parent: null, scatter: null, ...s0, layout: undefined, parts, screen };
  });
  return { sheets };
}

export function validate(c, scene) {
  assert(c.sheets.length, 'sprites.sheets: at least one sheet');
  const names = new Set();
  for (const s of c.sheets) {
    assert(/^[A-Z][\w]*$/.test(s.name) && !names.has(s.name), 'sprites sheet name: unique, one word, capital first: ' + s.name); names.add(s.name);
    num(s.unitsPerPixel, 1e-5, 1e3, s.name + '.unitsPerPixel');
    assert(Object.keys(s.parts).length, s.name + ': no parts');
    for (const [n, p] of Object.entries(s.parts)) {
      assert(/^[A-Z]\w*$/.test(n), s.name + ': part names are one word with a capital first (they end object names): ' + n);
      assert(p.rects.length >= 1 && p.rects.length <= 8, s.name + ' ' + n + ': 1 to 8 frames');
      for (const r of p.rects) assert(r.length === 4 && r.every((v) => v >= 0 && v <= 1) && r[0] + r[2] <= 1.0001 && r[1] + r[3] <= 1.0001, s.name + ' ' + n + ': rects inside the sheet');
      assert(p.pivot.length === 2 && p.pivot.every((v) => v >= 0 && v <= 1), s.name + ' ' + n + ': pivot [u, v] inside the part');
      num(p.swing, 0, 45, n + '.swing (degrees)'); num(p.hz, 0, 10, n + '.hz'); num(p.lean, 0, p.size[1], n + '.lean');
      num(p.fps, 0, 24, n + '.fps'); num(p.boil, 0, p.size[0] * 0.05, n + '.boil'); num(p.bulge, 0, 3, n + '.bulge');
      if (p.rects.length > 1) assert(p.fps > 0, s.name + ' ' + n + ': several frames need fps > 0');
    }
    if (s.parent) assert(s.parent === 'Hero Anchor' ? !!scene.ride : true, s.name + ': "Hero Anchor" comes from the ride part');
    if (s.scatter) {
      assert(scene.ride, s.name + ': scatter puts copies on the ride\'s bank pieces: add the ride part');
      const sc = s.scatter, r = scene.ride;
      assert(Number.isInteger(sc.perPiece) && sc.perPiece > 0 && sc.perPiece * r.pieces * 2 <= 400, s.name + '.scatter.perPiece: 1 to ' + Math.floor(400 / r.pieces / 2));
      assert(Array.isArray(sc.x) && sc.x[0] >= r.roadWidth / 2 + r.dressing.verge && sc.x[1] > sc.x[0] && sc.x[1] <= r.roadWidth / 2 + r.bankWidth, s.name + '.scatter.x: [near, far] off the road, on the banks');
      for (const n of sc.parts) assert(s.parts[n], s.name + '.scatter.parts: unknown part ' + n);
    }
  }
}

export function recipes(c, scene) {
  const head = 'const SP = ' + JSON.stringify(c) + ';\nconst CAM = ' + JSON.stringify(scene.camera) + ';\n' + rngSource + '\n'
    + (scene.ride ? 'const R = ' + JSON.stringify(scene.ride) + ";\nconst STEP = 'none';\n" + source('subskills/ride/scripts/build.js') : 'const R = null;\n');
  return [['planes', head + source('scripts/slots.js') + source('subskills/sprites/scripts/build.js')]];
}

export const part = () => source('subskills/sprites/scripts/sprites.js');
