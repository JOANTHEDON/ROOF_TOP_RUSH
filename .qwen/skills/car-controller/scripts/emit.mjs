// Builds the scene's HTML document: settings + the driving model (sim.mjs) + the scene side (runtime.js), one
// self-contained file to send with set_html_content (it is what the editor's Code tab shows).
//
//   node emit.mjs <car.json> [--out car.html] [--lab lab.js]
//
// car.json: { "sim": {...}, "rig": {...}, "camera": {...}, "keys": {...}, "effects": {...}, "vfx": {...}, "sound": {...} };
// anything left out takes the defaults below. "effects": false leaves section 4 (effects.js) out of the document, "vfx": false
// leaves section 5 (vfx.js) out, "sound": false leaves section 6 (sound.js) out; one effect or one voice set to false leaves
// that one out.
// --lab inlines a test block where runtime.js says /*LAB*/ (every line of it marked // TEMP); never ship that build.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createSim } from './sim.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const DEFAULT_RIG = {
  root: 'Car', // the group that holds the whole car; it must stand upright at scale 1
  forward: '+x', // which of the root's own axes is the nose: +x, -x, +z or -z
  unitsPerMetre: 100,
  ground: 'Ground', // any object whose height is the ground's
  wheels: { frontLeft: 'Wheel FL', frontRight: 'Wheel FR', rearLeft: 'Wheel RL', rearRight: 'Wheel RR' }, // groups, direct children of the root, pivot at the wheel centre
  still: {}, // per wheel, parts inside the wheel group that must not spin: { frontLeft: ['Caliper FL'], ... }
  follow: [], // objects that move with the car without turning: an endless floor. Never a directional light: it aims at the scene's origin, so moving it swings the light and the ground goes dark
  followAndTurn: [], // objects that move and turn with it: a baked contact shadow
  spokes: 5, // spokes of a wheel (or repeats of its pattern): what is drawn never turns fast enough to look still or reversed; never less than the real count, 0 draws the true angle
  marks: null, // a world-fixed grid drawn on a plain floor so that motion shows: { every: 5 } metres (optional reach: 40, width: 0.05, colour: '#9a9aa0')
  travel: 0.03, // metres the body may come down on a wheel before the arch meets the tyre
  bodyPivotHeight: 0.12, // metres above the ground of the point the body leans about
};
export const DEFAULT_CAMERA = {
  name: 'Camera', // the Play camera, at the page root, with the file's play controls off
  distance: 1.7, // chase distance, as a multiple of the showroom distance (the lens is not readable)
  pullBack: 0.35, // extra distance at top speed, same unit: back, never closer
  pullCurve: 0.5, // the pull-back follows (speed / top speed) to this power: under 1 it already shows at road speeds (0.5: about two thirds of it at 120 km/h)
  heightDeg: 11, // how high the camera sits, as an angle seen from the car
  lookHeight: 0.6, // metres above the ground of the point it looks at
  followVelocity: 0.55, // 0 stays behind the nose, 1 behind the direction of travel
  turnRate: 4.5, // per second: how fast it swings round
  leadTime: 0.12, // it looks this many seconds ahead of the car
  leadMax: 6, // metres
  kick: 1, // metres the camera falls back per g of acceleration and comes in under braking (clamped at 1.2 g): 0.25 was invisible
  kickRate: 2, // per second: how fast the kick follows the acceleration (slower reads as a dolly, not a jolt)
  breathe: [0.04, 13], // a slow drift along the view distance, [metres, period in seconds]; [0, 13] turns it off
  tiltDegPerG: 1, // degrees it leans into a corner per g
  shake: 0.012, // metres of tremble at top speed (it grows with the square of the speed)
};
export const DEFAULT_EFFECTS = {
  brakeLights: { parts: [], colour: '#ff6a4a', strength: 0.85, dim: 0.45, rise: 30, fall: 9, floor: 0.3, fullG: 1.2, halo: 0.22, haloRunning: 0.1, haloBraking: 0.9 }, // floor: how bright a brake just on is (0..1), full at fullG of deceleration; halo: how far the bloom reaches round the lamp, metres (0: none), and how strong it is while driving and under full braking; parts: names of the outermost lamp meshes seen lit from behind the car, the lens when there is one (none: no brake lights); colour: hotter than the lamp's own; dim: how much the lamp is veiled while driving with the brake released; rise and fall per second
  skid: { width: 0.28, from: 0.35, length: 90, colour: '#111114', strength: 0.55 }, // tyre marks: tread width (m), how much slide starts a mark (0..1), metres kept per wheel
  speedLines: { fromKmh: 110, strands: 46, colour: '#ffffff', strength: 0.5, clear: 0.42, focus: [0.5, 0.42], vignette: 0.22 }, // clear: radius kept free around the focus (share of the frame's short side); focus: where the road vanishes on screen
};
// Sizes in metres, times in seconds. size: a puff's width when it is born and when it dies; rise and spread: metres per
// second upward and sideways; rate: puffs per second and per wheel (the smoke's doubles at 90 km/h); scatter: how far from the tyre's contact a puff may be
// born; carry: the share of the car's velocity a puff starts with (it loses it in half a second); shade and colour: its
// underside and its lit top (on a pale floor the shade is what shows); strength: its opacity at most; puffs: how many
// may be in the air at once (the pool made at load). Sparks and flames have their own lines below.
export const DEFAULT_VFX = {
  smoke: { from: 0.35, rate: 26, size: [0.7, 2.8], life: 1.9, rise: 0.7, spread: 0.5, scatter: 0.25, carry: 0.45, colour: '#f6f6f8', shade: '#7d828d', strength: 0.45, puffs: 260 }, // from: how much slide starts the smoke (0..1), as for the tyre marks
  dust: { fromKmh: 70, rate: 30, size: [0.5, 1.6], life: 0.9, rise: 0.45, spread: 0.6, scatter: 0.2, carry: 0.55, colour: '#d8d2c6', shade: '#8d8576', strength: 0.42, puffs: 96 }, // pale and stronger reads as spray on a wet road
  sparks: { fromKmh: 90, from: 1.12, over: 0.25, rate: 130, sparks: 260, life: 0.8, up: 3, spread: 3, scatter: 0.3, carry: 0.7, ahead: 0.55, inboard: 0.3, streak: 0.022, width: 0.022, colour: '#ffc45a', ember: '#ff4a12', strength: 1 }, // from: how far the body must be pushed over a wheel, in travels (1: just on its bump stop), and `over` more for all of them; none at fromKmh, all of them at twice that; rate: sparks per second and per corner; up, spread: the kick upward and sideways, m/s; ahead, inboard: where under the body they are born, from the wheel; streak: seconds of its own flight a spark is drawn over
  exhaust: { at: [], radius: 0.05, length: 0.9, from: 0.25, pop: 0.22, ball: 0.45, glow: 0.8, colour: '#ff6410', ember: '#8a1a06', core: '#dcecff', strength: 1 }, // at: one [behind the rear axle, above the ground, right of the centre line] per pipe, metres (none: no flames); radius of a pipe and length of a flame at full power, metres; from: the throttle that lights it (0..1); pop: how long a burst lengthens the jet, seconds; ball: the reach of a full burst's fireball, metres (it swells to 0.7 of it); glow: how strongly the jet and the bursts light the floor (0: no glow); colour, ember, core: the flame, a fireball burning out, the white heart
};
// Every sound is synthesised in the page (section 6): no audio file. volume: the master level (0..1); muteKey: the LETTER that
// turns the sound off and on (read with event.key, unlike the driving keys: where it sits does not matter). Each voice has its
// own `volume` (its level in the mix, before the master) and is left out when set to false.
export const DEFAULT_SOUND = {
  volume: 0.7,
  muteKey: 'm',
  room: 0.15, // how much of the small shared reverberation is heard (0..1)
  engine: { volume: 0.5, cylinders: 8, rough: 0.5, burble: 0.7, pipe: 380, idle: 0.4, intake: 0.5, block: 0.3 }, // cylinders: sets the pitch at given revs (the firing rate); rough: how unlike each other firings and cycles are (0..1); burble: how uneven the two banks are, the lope of a V8 (0 smooth); pipe: the exhaust's resonance, hertz (lower: deeper); idle: the level off the throttle, as a share of full load; intake: the intake's roar under load (0..1); block: the block's thump and valve ticks (0..1)
  shift: { volume: 0.5, blip: 0.1 }, // the thump of a gear going in; blip: how far the revs jump on the way down a gear (0.1: 10 %)
  squeal: { volume: 0.5, from: 0.35, pitch: 820, tone: 0.6 }, // from: how much slide starts it (0..1); left out, it is the smoke's own threshold (vfx.smoke.from): sound and smoke start together; pitch: hertz; tone: 1 all whistle, 0 all hiss
  road: { volume: 0.35 }, // the tyres rolling on the road: a roar and the tread's hum that follow the speed
  brake: { volume: 0.2 }, // pads on discs: a soft rush under the pedal
  scrape: { volume: 0.6, fromKmh: 90, from: 1.12, over: 0.25 }, // the body on the road, where the sparks fly; fromKmh, from, over: left out, they are the sparks' own (vfx.sparks)
  pops: { volume: 0.6 }, // two to four cracks for each burst of the exhaust flames (vfx.exhaust): with no exhaust there, nothing pops
  wind: { volume: 0.5, fromKmh: 60 }, // silent below fromKmh, then growing with the square of the speed, gusting left and right
};
const DEFAULT_KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], restart: ['KeyR'], exit: ['Escape'],
  takeOver: true, // a driving key starts the drive from the showroom or the pause, like the Drive / Resume click
};
// The sound's settings as the document will hold them: the car's own over the defaults, and the thresholds that what is
// seen and what is heard share (smoke and squeal, sparks and scrape) unless the car's file says otherwise.
export function soundSettings(car, vfx) {
  const given = car.sound || {}, sound = {};
  for (const k of Object.keys(given)) if (!(k in DEFAULT_SOUND)) throw new Error('emit: unknown sound setting "' + k + '"');
  for (const name of Object.keys(DEFAULT_SOUND)) {
    const standard = DEFAULT_SOUND[name];
    if (typeof standard !== 'object') { sound[name] = given[name] === undefined ? standard : given[name]; continue; }
    if (given[name] === false) { sound[name] = false; continue; }
    for (const k of Object.keys(given[name] || {})) if (!(k in standard)) throw new Error('emit: unknown sound.' + name + ' setting "' + k + '"');
    sound[name] = { ...standard, ...(given[name] || {}) };
    for (const [k, v] of Object.entries(sound[name])) if (!(typeof v === 'number' && Number.isFinite(v) && v >= 0)) throw new Error('emit: sound.' + name + '.' + k + ' must be a number, 0 or more');
  }
  const shared = (voice, effect, names) => { for (const k of names) if (sound[voice] && vfx && vfx[effect] && (given[voice] || {})[k] === undefined) sound[voice][k] = vfx[effect][k]; };
  shared('squeal', 'smoke', ['from']); shared('scrape', 'sparks', ['fromKmh', 'from', 'over']);
  if (!(typeof sound.volume === 'number' && sound.volume >= 0 && sound.volume <= 1)) throw new Error('emit: sound.volume must be a number from 0 to 1');
  if (typeof sound.muteKey !== 'string' || sound.muteKey.length !== 1) throw new Error('emit: sound.muteKey must be one letter');
  if (!(typeof sound.room === 'number' && sound.room >= 0 && sound.room <= 1)) throw new Error('emit: sound.room must be a number from 0 to 1');
  return sound;
}
export function buildDocument(car, labText) {
const known = (given, defaults, what) => { for (const k of Object.keys(given || {})) if (!(k in defaults)) throw new Error('emit: unknown ' + what + ' setting "' + k + '"'); return { ...defaults, ...(given || {}) }; };
const settings = { sim: car.sim || {}, rig: known(car.rig, DEFAULT_RIG, 'rig'), camera: known(car.camera, DEFAULT_CAMERA, 'camera'), keys: known(car.keys, DEFAULT_KEYS, 'keys') };
const withEffects = car.effects !== false;
if (withEffects) {
  known(car.effects, DEFAULT_EFFECTS, 'effects');
  settings.effects = {};
  for (const name of Object.keys(DEFAULT_EFFECTS)) settings.effects[name] = car.effects && car.effects[name] === false ? false : known((car.effects || {})[name], DEFAULT_EFFECTS[name], 'effects.' + name);
}
const withVfx = car.vfx !== false;
if (withVfx) {
  known(car.vfx, DEFAULT_VFX, 'vfx');
  settings.vfx = {};
  for (const name of Object.keys(DEFAULT_VFX)) settings.vfx[name] = car.vfx && car.vfx[name] === false ? false : known((car.vfx || {})[name], DEFAULT_VFX[name], 'vfx.' + name);
}
const withSound = car.sound !== false;
if (withSound) settings.sound = soundSettings(car, settings.vfx);
createSim(settings.sim); // throws here, not in Play, on an unknown or bad model setting

const freeze = (o) => JSON.stringify(o, null, 2).replace(/"([A-Za-z_][A-Za-z0-9_]*)":/g, '$1:').replace(/\n/g, '\n  ');
const model = readFileSync(join(here, 'sim.mjs'), 'utf8').replace(/^export /gm, '');
let scene = readFileSync(join(here, 'runtime.js'), 'utf8');
const effects = (withEffects ? '\n' + readFileSync(join(here, 'effects.js'), 'utf8') : '') + (withVfx ? '\n' + readFileSync(join(here, 'vfx.js'), 'utf8') : '') + (withSound ? '\n' + readFileSync(join(here, 'sound.js'), 'utf8') : '');
// A lab file may have two parts, split by a line holding ==BOOT==: what runs first in the script (error hooks), then what
// runs once the car is ready (where runtime.js says /*LAB*/, with the rig's own names in scope).
const [labHead, labBoot] = (labText || '').includes('==BOOT==') ? labText.split(/^.*==BOOT==.*\n/m) : ['', labText || ''];
scene = scene.replace('  /*LAB*/\n', labBoot);

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  /* The page stays transparent: only these elements are drawn over the scene. */
  #car-stage { position: fixed; inset: 0; cursor: grab; }
${withEffects ? '  #car-fx { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }\n' : ''}  #car-hud { position: fixed; left: 20px; bottom: 18px; display: none; pointer-events: none; font: 600 13px/1 system-ui, sans-serif; color: #1c1d21; letter-spacing: .02em; }
  #car-speed { font-size: 34px; font-variant-numeric: tabular-nums; }
  #car-gear { margin-left: 12px; opacity: .6; }
  #car-gate { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); text-align: center; font: 13px/1.4 system-ui, sans-serif; color: #1c1d21; }
  #car-go { font: 600 14px system-ui, sans-serif; padding: 10px 24px; border: 0; border-radius: 999px; background: #1c1d21; color: #fff; cursor: pointer; }
  #car-hint { margin-top: 8px; opacity: .65; }
  #car-banner { position: fixed; left: 0; right: 0; top: 0; display: none; padding: 10px 16px; background: #b3261e; color: #fff; font: 13px/1.4 system-ui, sans-serif; }
</style>
</head>
<body>
<div id="car-stage"></div>
${withEffects ? '<canvas id="car-fx"></canvas>\n' : ''}<div id="car-hud"><span id="car-speed">0</span> km/h<span id="car-gear">N</span></div>
<div id="car-gate"><button id="car-go">Drive</button><div id="car-hint"></div></div>
<div id="car-banner"></div>
<script>
${labHead}// ===== 1. SETTINGS ====================================================================================================
// Read-only. sim: the car and how it drives (every key is explained in section 2). rig: the names of the scene's
// objects. camera: the chase camera. keys: physical key positions (event.code).${withEffects ? ' effects: section 4.' : ''}${withVfx ? ' vfx: section 5.' : ''}${withSound ? ' sound: section 6.' : ''}
const lock = (settings) => { for (const value of Object.values(settings)) if (value && typeof value === 'object') lock(value); return Object.freeze(settings); };
const SETTINGS = lock({
  sim: ${freeze(settings.sim)},
  rig: ${freeze(settings.rig)},
  camera: ${freeze(settings.camera)},
  keys: ${freeze(settings.keys)},${withEffects ? '\n  effects: ' + freeze(settings.effects) + ',' : ''}${withVfx ? '\n  vfx: ' + freeze(settings.vfx) + ',' : ''}${withSound ? '\n  sound: ' + freeze(settings.sound) + ',' : ''}
});

// ===== 2. THE DRIVING MODEL ===========================================================================================
${model}
${scene}${effects}</script>
</body>
</html>
`;
return html;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const file = args.find((a) => a.endsWith('.json'));
if (!file) { console.error('usage: node emit.mjs <car.json> [--out car.html] [--lab lab.js]'); process.exit(2); }
const lab = opt('lab'), html = buildDocument(JSON.parse(readFileSync(file, 'utf8')), lab ? readFileSync(lab, 'utf8') : '');
const outFile = opt('out');
if (outFile) { writeFileSync(outFile, html); console.log('ok   ' + outFile + '  ' + html.length + ' bytes' + (lab ? '  (LAB build: not for delivery)' : '')); } else process.stdout.write(html);
}
