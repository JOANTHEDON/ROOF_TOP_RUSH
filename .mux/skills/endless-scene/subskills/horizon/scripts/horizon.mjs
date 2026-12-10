// Horizon part for scripts/compose.mjs: far cards (an arc strip around the camera or a flat plane) sized from the
// camera, an image slot per card, and a document part that turns them with the heading. Also a planner:
//   node subskills/horizon/scripts/horizon.mjs scene.json     prints each card's size, coverage and tiling
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEG, hex, hfovDeg, num, pngSize, root, source } from '../../../scripts/lib.mjs';

const CARD = { kind: 'silhouette', arc: true, margin: 1.25, top: 6, sink: 1.5, aspect: 3, fade: 0.18, follow: 0, drift: 0, maxDrift: 0, gamma: 1, far: '#1f4a50', sky: '#123c47' };

// Plan one card. Coverage: at the largest yaw the camera reaches, the card's edge stays out of view:
// yaw + half horizontal fov < the card's half angle (a flat card: atan(half width / distance)).
export function planCard(c, camera, maxYaw) {
  const hfov = hfovDeg(camera.fov, camera.aspect);
  const need = (maxYaw + hfov / 2) * c.margin; // degrees either side of the view axis
  const v = camera.aim.map((x, i) => x - camera.eye[i]);
  const yaw = Math.atan2(-v[0], -v[2]) * DEG;
  const low = -c.distance * Math.tan(c.sink / DEG), high = c.distance * Math.tan(c.top / DEG), height = high - low;
  const length = c.arc ? c.distance * 2 * need / DEG : 2 * c.distance * Math.tan(need / DEG);
  const tiles = c.kind === 'sky' ? Math.max(1, Math.round(length / height)) : Math.max(1, Math.round(length / (height * c.aspect)));
  const stretch = c.kind === 'sky' ? 1 : length / (tiles * height * c.aspect);
  const segments = c.arc ? Math.max(8, Math.ceil(2 * need / 4)) : 1;
  const perView = tiles * hfov / (2 * need); // how many times the image repeats across the frame
  return { ...c, hfov, need, yaw, low, high, height, length, tiles, stretch, segments, perView }; // low, high: units from the eye line
}

export function resolve(cfg, scene, base = process.cwd()) {
  const maxYaw = cfg.maxYaw ?? 10;
  const cards = (cfg.cards || []).map((c0) => {
    const c = { ...CARD, ...c0, slot: c0.slot || 'Tex ' + c0.name };
    if (c0.image) { // the image on disk sets the aspect (the file itself is placed in Spline by the user)
      const file = [path.resolve(base, c0.image), path.join(root, c0.image)].find(existsSync);
      assert(file, 'horizon card ' + c.name + ': image not found: ' + c0.image);
      const s = pngSize(file); c.aspect = s.width / s.height;
    }
    return planCard(c, scene.camera, maxYaw);
  });
  return { maxYaw, cards };
}

export function validate(h, scene) {
  num(h.maxYaw, 0, 80, 'horizon.maxYaw (the largest heading the camera reaches, degrees)');
  assert(h.cards.length, 'horizon.cards: at least one card');
  const names = new Set();
  for (const c of h.cards) {
    assert(/^[A-Za-z][\w -]*$/.test(c.name) && !names.has(c.name), 'horizon card name: unique, letters first: ' + c.name); names.add(c.name);
    assert(['silhouette', 'sky'].includes(c.kind), c.name + ': kind silhouette or sky');
    num(c.distance, 1, 1e7, c.name + '.distance'); num(c.top, 0.1, 80, c.name + '.top (degrees above the eye line)');
    num(c.sink, 0, 30, c.name + '.sink (degrees below the eye line)'); num(c.margin, 1, 2, c.name + '.margin');
    num(c.fade, 0, 0.6, c.name + '.fade'); num(c.follow, 0, 1, c.name + '.follow'); num(c.gamma, 0.3, 3, c.name + '.gamma');
    for (const k of ['far', 'sky']) hex(c[k], c.name + '.' + k);
    if (c.arc) assert(c.need < 170, c.name + ': the camera turns too far for one arc (' + c.need.toFixed(0) + ' deg each side)');
    else assert(c.need < 70, c.name + ': a flat card cannot cover ' + c.need.toFixed(0) + ' deg each side: use "arc": true');
    if (c.kind === 'silhouette') assert(c.perView <= 2.5, c.name + ': the image repeats ' + c.perView.toFixed(1) + ' times across the frame and reads as a pattern (raise top, or use a wider image)');
    if (c.kind === 'silhouette') assert(Math.abs(c.stretch - 1) < 0.2, c.name + ': the image would be stretched x' + c.stretch.toFixed(2) + ' (change top, distance or margin)');
    if (scene.ride) {
      const r = scene.ride, reach = Math.hypot(r.visibleFront + r.piece, r.roadWidth / 2 + r.dressing.verge + r.bankWidth);
      assert(c.distance >= reach, c.name + ': distance ' + c.distance + ' is inside the ride pool (reaches ' + reach.toFixed(0) + '): pool pieces would cross the card');
    }
  }
}

export function recipes(h, scene) {
  const head = 'const H = ' + JSON.stringify(h) + ';\nconst CAM = ' + JSON.stringify(scene.camera) + ';\nconst DEG = 180 / Math.PI;\n';
  return [['cards', head + source('scripts/slots.js') + source('subskills/horizon/scripts/build.js')]];
}

export const part = () => source('subskills/horizon/scripts/horizon.js');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) throw new Error('usage: node subskills/horizon/scripts/horizon.mjs scene.json');
  const scene = JSON.parse(readFileSync(file, 'utf8'));
  const h = resolve(scene.horizon, scene, path.dirname(path.resolve(file)));
  for (const c of h.cards) {
    console.log(c.name + ': ' + (c.arc ? 'arc of ' + (2 * c.need).toFixed(1) + ' deg' : 'flat') + ' at ' + c.distance + ', height ' + c.height.toFixed(0)
      + ' (' + c.low.toFixed(0) + ' to +' + c.high.toFixed(0) + ' around the eye), length ' + c.length.toFixed(0) + ', ' + c.tiles + ' tile(s), ' + c.perView.toFixed(1) + ' across the frame, stretch x' + c.stretch.toFixed(2));
  }
}
