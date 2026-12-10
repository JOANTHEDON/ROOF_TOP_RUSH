// Offline check of the scene side: runs the built document against a stand-in for the bridge and proves, frame by
// frame, that the rig holds together while the car drives. No Spline needed; it takes a second.
//
//   node check.mjs                          the two built-in rigs
//   node check.mjs <fixture.json>           your car: { "car": <car.json content>, "scene": { "<name>": { parent?, position, rotation?, scale? } } }
//   node check.mjs ... --doc car.html       check that exact document instead of a fresh build (and that no TEMP line is left: --final)
//   node check.mjs --mutate <bug>           must fail: wheelsLean, calipersSpin, noBumpStop, eulerOrder, smokeAtRest, puffsNoClock, puffsThrownBack, dustAtAnySpeed,
//                                           brakeAllOrNothing, ridersLeftBehind, flameOnBrake, flameSlow, noFireball, noStab, noAfterfire,
//                                           fireballInShowroom, sparksAnywhere, soundBeforeGesture, engineFlat,
//                                           squealAlways, engineInShowroom, audioNeverStops, popsOffBeat, muteDeaf, roadAtRest, loopsStall, lateBuffer,
//                                           kickWeak, pullLinear, keysWaitForClick, keysWhileTyping
//   node check.mjs ... --tape drive.json    also writes down everything the document asked of the audio during a drive made for
//                                           listening (launch, lift, braking, slides): open listen.html on it to render and hear it
//
// What it proves at every frame of a scripted drive (launch, slalom, handbrake, braking, reverse):
//   rest      before any key, a frame writes back exactly the pose the scene had
//   wheels    every wheel centre stays at its height and under its corner of the car; its axle stays level
//   stills    parts marked "still" do not spin: they only follow the steering
//   body      the body never comes down on a wheel by more than the travel
//   path      the car's centre is where the model says, and followers moved by the same amount
//   camera    the camera looks at the car from a sane distance; it pulls back along its speed curve and comes in visibly under braking
//   effects   tyre marks are laid by a slide, tyre-wide, on the ground, wiped in the showroom; brake lamps get their glow,
//             as bright as the car brakes hard, dark again once released, with a halo that stays on its lamp
//   vfx       smoke and dust come from a pool made at load; a puff is born under a tyre that slides (never at rest, never
//             below the dust's speed), stamped with the clock its material reads, folded to a point; one write a frame at most;
//             sparks only where the body is pushed past a bump stop at speed; flames at the pipes under power, lit within
//             0.06 s, none under braking, riding on the body; every burst throws a fireball, a stab of the throttle bursts
//   sound     no audio object before a key press or a click, one context and no new node afterwards; the engine's loops are
//             all worked out early in the drive, and every loop heard plays at the speed that makes its revs the car's; the squeal sounds only with the slide that makes smoke, the scrape only where sparks fly, one pop for each
//             burst of the exhaust, the road and the wind only when moving; the mute key and a lost focus silence it; back in the showroom
//             every voice is at zero and the audio clock is stopped
//   marks     ground marks stay on the world's grid, around the car, and hide again in the showroom
//   restore   leaving the drive puts every object back
//   keys      a driving key takes the wheel from the showroom and the pause (never from a text field), Esc goes back
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDocument, soundSettings, DEFAULT_VFX, DEFAULT_EFFECTS, DEFAULT_CAMERA } from './emit.mjs';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const mutate = opt('mutate'), docFile = opt('doc'), tapeFile = opt('tape'), fixtureFile = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--doc' && args[i - 1] !== '--tape');
const D = Math.PI / 180;

// The same matrix conventions as the scene: Euler XYZ in degrees, R = Rx * Ry * Rz.
const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
const rx = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)], ry = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)], rz = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const euler = (e) => (mutate === 'eulerOrder' ? mul(mul(rz(e.z * D), ry(e.y * D)), rx(e.x * D)) : mul(mul(rx(e.x * D), ry(e.y * D)), rz(e.z * D)));
const flip = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const app = (a, v) => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a);
const matGap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

const FIXTURES = [
  { name: 'nose +x, wheel groups left rotated in the scene, calipers inside them', car: {
      sim: { steerLockDeg: 28 },
      rig: { root: 'GT', forward: '+x', ground: 'Floor', wheels: { frontLeft: 'W FL', frontRight: 'W FR', rearLeft: 'W RL', rearRight: 'W RR' },
        still: { frontLeft: ['Cal FL'], frontRight: ['Cal FR'], rearLeft: ['Cal RL'], rearRight: ['Cal RR'] }, follow: ['Floor'], followAndTurn: ['Blob'], marks: { every: 5 }, spokes: 6 },
      camera: { name: 'Cam' }, effects: { brakeLights: { parts: ['Lamp'] } }, vfx: { dust: { fromKmh: 40 }, sparks: { fromKmh: 20 }, exhaust: { at: [[0.7, 0.3, -0.2], [0.7, 0.3, 0.2]] } } },
    scene: {
      GT: { position: [0, 63.7, 0] }, Lamp: { parent: 'GT', position: [-220, 10, 0] }, Floor: { position: [-1, -7, 1], rotation: [-90, 0, 0] }, Sun: { position: [160, 435, -285], rotation: [-55, 30, 0] }, Blob: { position: [0, -7.09, 0] },
      Cam: { position: [1122, 370.6, -691.8], rotation: [-154.41, 54.66, 158.66] },
      'W FL': { parent: 'GT', position: [142.7, -32.2, -101], rotation: [0, -9, 0] }, 'W FR': { parent: 'GT', position: [142.7, -32.2, 101], rotation: [0, -9, 0] },
      'W RL': { parent: 'GT', position: [-155.7, -31.9, -100.9] }, 'W RR': { parent: 'GT', position: [-155.7, -31.9, 100.9] },
      'Cal FL': { parent: 'W FL', position: [-118.7, -38.3, 91.3] }, 'Cal FR': { parent: 'W FR', position: [-118.7, -38.3, -91.3] },
      'Cal RL': { parent: 'W RL', position: [150, -38, 95], rotation: [0, 0, 20] }, 'Cal RR': { parent: 'W RR', position: [150, -38, -95], rotation: [10, 0, 0] } } },
  { name: 'nose +z, car parked at an angle away from the origin, custom materials refused, no Web Audio', refuseMaterials: true, noAudio: true, car: {
      sim: { massKg: 1100, powerKw: 150, topSpeedKmh: 220 },
      rig: { root: 'Car', forward: '+z', ground: 'Ground', wheels: { frontLeft: 'FL', frontRight: 'FR', rearLeft: 'RL', rearRight: 'RR' }, follow: ['Key'] }, // 'Key' stands for any follower
      camera: { name: 'Chase' } },
    scene: {
      Car: { position: [500, 20, 300], rotation: [0, 40, 0] }, Ground: { position: [0, 0, 0] }, Key: { position: [900, 800, 100] }, Chase: { position: [-300, 260, -500] },
      FL: { parent: 'Car', position: [78, 13, 128] }, FR: { parent: 'Car', position: [-78, 13, 128] }, RL: { parent: 'Car', position: [78, 13, -128] }, RR: { parent: 'Car', position: [-78, 13, -128] } } },
];
// The same parked-at-an-angle car where custom materials are taken, with a lamp and a pipe: what rides on the body must
// find its place whatever way the nose points.
FIXTURES.push({ ...FIXTURES[1], name: 'nose +z, car parked at an angle, a lamp and a pipe riding on the body', refuseMaterials: false, noAudio: false,
  car: { ...FIXTURES[1].car, effects: { brakeLights: { parts: ['Tail'] } }, vfx: { sparks: { fromKmh: 20 }, exhaust: { at: [[0.6, 0.3, 0]] } } }, scene: { ...FIXTURES[1].scene, Tail: { parent: 'Car', position: [0, 30, -220] } } });
if (fixtureFile) { const f = JSON.parse(readFileSync(fixtureFile, 'utf8')); FIXTURES.length = 0; FIXTURES.push({ name: fixtureFile, car: f.car, scene: f.scene }); }

const lines = [];
async function runFixture(fx) {
  const fail = [];
  const html = docFile ? readFileSync(docFile, 'utf8') : buildDocument(fx.car);
  let script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  if (docFile && args.includes('--final') && /TEMP/.test(html)) fail.push('final: a TEMP line is left in the document');
  // Mutations: known bugs that the checks below must catch.
  const swap = (from, to) => { if (script.split(from).length !== 2) throw new Error('mutation: anchor found ' + (script.split(from).length - 1) + ' times, not once: ' + from); script = script.replace(from, to); };
  if (mutate === 'wheelsLean') swap('M3.mul(noseTurn, M3.mul(unlean, turn))', 'M3.mul(noseTurn, turn)');
  if (mutate === 'calipersSpin') swap('M3.rotZ(spin)), w.turn);', 'M3.rotZ(0)), w.turn);');
  if (mutate === 'noBumpStop') swap('rise += lift;', '');
  if (mutate === 'smokeAtRest') swap(': Math.max(out.slideRear * moving, out.locked * moving, out.wheelSpin)', ': Math.max(out.slideRear * moving, out.locked, out.wheelSpin)'); // a held handbrake smokes while the car stands still
  if (mutate === 'puffsNoClock') swap('now - dt * (1 - along)', '0'); // puffs stamped with a time their material never reads as "now"
  if (mutate === 'puffsThrownBack') swap('step(vx) + STEPS * step(vz)', 'step(-vx) + STEPS * step(-vz)'); // smoke leaves against the car's motion
  if (mutate === 'dustAtAnySpeed') swap('Math.max(0, (out.speed - start) / Math.max(car.topSpeed', 'Math.max(0, (out.speed + 1) / Math.max(car.topSpeed');
  if (mutate === 'brakeAllOrNothing') swap('L.floor + (1 - L.floor) * Math.max(0, -out.accelLong) / L.fullG', '1'); // the lamp at full whatever the braking
  if (mutate === 'ridersLeftBehind') swap('tellRiders(); // what rides on the body moves with it', ''); // halo and flames stay where the car started
  if (mutate === 'flameOnBrake') swap('(out.throttle - E.from)', '(out.brake - E.from)');
  if (mutate === 'flameSlow') swap('want > flame.level ? 45 : 14', 'want > flame.level ? 5 : 14'); // the flame eases in like a lamp
  if (mutate === 'noFireball') swap('ball.born = flame.time; ball.size = strength;', ''); // bursts are heard but throw nothing
  if (mutate === 'noStab') swap('out.throttle - flame.floor > 0.6', 'out.throttle - flame.floor > 6');
  if (mutate === 'noAfterfire') swap('flame.peak > 0.6 && out.throttle < 0.2', 'flame.throttle > 0.6 && out.throttle < 0.2'); // the old test: one frame ago, never true with a throttle that closes over a few frames
  if (mutate === 'fireballInShowroom') swap('if (!driving) for (const ball of balls) ball.size = 0;', '');
  if (mutate === 'soundBeforeGesture') swap("window.addEventListener('pointerdown', wake);", 'wake();'); // the audio is made at load: the browser would refuse it
  if (mutate === 'engineFlat') swap('const rate = revs / t.take.rpm;', 'const rate = car.settings.idleRpm / t.take.rpm;'); // every loop at the idle's pitch whatever the revs
  if (mutate === 'roadAtRest') swap('aim(level.gain, driving && v > 0.5 ? R.volume * Math.pow(share, 1.1) * clamp(v - 0.5) : 0, 0.08);', 'aim(level.gain, driving ? R.volume * (0.2 + share) : 0, 0.08);'); // the tyres roar with the car standing still
  if (mutate === 'lateBuffer') swap('player.buffer = b; player.loop = true; player.connect(t.level); player.start(0);', 'player.loop = true; player.connect(t.level); player.start(0); player.buffer = b;'); // the engine silent in Chromium
  if (mutate === 'loopsStall') swap('piece < 24 &&', 'piece < 1 &&'); // the loops are worked out far too slowly
  if (mutate === 'squealAlways') swap('clamp((slide - Q.from) / (1 - Q.from))', 'clamp((slide + 1) / (1 - Q.from))'); // tyres squeal in a straight line
  if (mutate === 'engineInShowroom') swap('aim(level.gain, driving ? E.volume', 'aim(level.gain, true ? E.volume'); // the engine keeps running in the showroom
  if (mutate === 'audioNeverStops') swap('(heard.quiet += dt) > 0.5 &&', 'false &&'); // the audio clock runs on in the showroom
  if (mutate === 'popsOffBeat') swap('if (!said || said.bursts === heard.bursts) return;', 'if (!said || Math.random() > 0.03) return;'); // pops at random, not with the flames
  if (mutate === 'muteDeaf') swap('driving && !heard.muted ? SND.volume : 0', 'driving ? SND.volume : 0');
  if (mutate === 'kickWeak') swap('* CAM.kick * UNIT : 0, CAM.kickRate', '* 0.25 * UNIT : 0, CAM.kickRate'); // the old 0.25 m per g: invisible on screen
  if (mutate === 'pullLinear') swap('speed / (sim.SET.topSpeedKmh / 3.6)), CAM.pullCurve)', 'speed / (sim.SET.topSpeedKmh / 3.6)), 1)'); // the pull-back only shows near top speed
  if (mutate === 'keysWaitForClick') swap("if (!takeOver || !allKeys.includes(e.code) || typing(e)) return; setMode('drive');", 'return;'); // a driving key does nothing until the Drive click
  if (mutate === 'keysWhileTyping') swap('|| typing(e)) return;', ') return;'); // typing in a field of the page starts the car
  if (mutate === 'sparksAnywhere') swap('Math.max(0, (press - S.from) / S.over)', 'Math.max(0, (1 + S.over) / S.over)'); // sparks with the body at rest on its springs

  // A stand-in scene: local transforms and parents, as the bridge gives and takes them.
  const objects = {}, vecOf = (a, d) => { const v = a || d; return { x: v[0], y: v[1], z: v[2] }; };
  for (const [name, o] of Object.entries(fx.scene)) objects[name] = { id: 'id:' + name, name, parent: o.parent || null, position: vecOf(o.position, [0, 0, 0]), rotation: vecOf(o.rotation, [0, 0, 0]), scale: vecOf(o.scale, [1, 1, 1]) };
  const byId = Object.fromEntries(Object.values(objects).map((o) => [o.id, o]));
  const copy = (o) => o && { id: o.id, name: o.name, position: { ...o.position }, rotation: { ...o.rotation }, scale: { ...o.scale } };
  const restCopy = Object.fromEntries(Object.entries(objects).map(([n, o]) => [n, copy(o)]));
  let writes = 0, markWrites = 0;
  const laidQuads = (m) => { const list = []; if (m.vertices) for (let q = 0; q < m.vertices.length / 12; q++) if (Math.abs(m.vertices[q * 12]) < 9e5) list.push(q); return list; };
  const made = [];
  const spline = { ready: Promise.resolve(), findObjectByName: async (n) => copy(objects[n]),
    // A part's shape: a thin bar round its place, as a tail lamp is (in the world, as asked).
    getGeometry: async (n) => { if (!objects[n]) return null; const at = world(n).place, vertices = []; for (const dx of [-0.2, 0.2]) for (const dy of [-1.7, 1.7]) for (const dz of [-0.2, 0.2]) vertices.push(at[0] + dx, at[1] + dy, at[2] + dz); return { vertices }; },
    createObject: async (type, o) => { const m = { id: 'made:' + made.length, name: o.name, type, visible: o.visible !== false, position: { x: 0, y: 0, z: 0, ...o.position }, rotation: { x: 0, y: 0, z: 0 }, made: true, vertices: o.vertices, uvs: o.uvs, material: o.material }; made.push(m); byId[m.id] = m; return { id: m.id, name: m.name }; },
    // A scene that takes custom materials runs each factory against a stand-in for the engine's namespace (any call
    // or property answers), so a typo in one fails here; the other scene refuses them, as a viewer embed does.
    // A uniform keeps the value the document writes to it: the check reads a puff pool's clock there.
    createCustomMaterial: async (factory) => { if (fx.refuseMaterials) throw new Error('custom materials are not available here'); const uniforms = [];
      const any = () => new Proxy(function () {}, { get: (t, k) => (k === 'value' ? 0 : k === Symbol.iterator ? undefined : k === 'uniform' ? uniform : any()), set: () => true, apply: () => any(), construct: () => any() });
      const uniform = (first) => { const kept = { value: first }; uniforms.push(kept); return new Proxy(function () {}, { get: (t, k) => (k === 'value' ? kept.value : k === Symbol.iterator ? undefined : any()), set: (t, k, v) => { if (k === 'value') kept.value = v; return true; }, apply: () => any(), construct: () => any() }); };
      factory(any()); return { custom: true, uniforms }; },
    cloneObject: async (n, o) => { if (!objects[n]) return null; const m = { id: 'made:' + made.length, name: o.name, type: 'clone', of: n, visible: true, position: { ...objects[n].position }, rotation: { ...objects[n].rotation }, made: true }; made.push(m); byId[m.id] = m; return { id: m.id, name: m.name }; },
    setMaterial: async (id, material) => { if (fx.refuseMaterials) throw new Error('custom materials are not available here'); byId[id].glows = true; byId[id].material = material; },
    updateObject: (id, p) => { const o = byId[id]; if (!o) { fail.push('write to an unknown id ' + id); return; } if (!o.made) writes++; else if (!p.geometry) markWrites++; if (p.visible !== undefined) o.visible = p.visible; if (p.geometry) { if (o.vertices && p.geometry.vertices.length !== o.vertices.length) fail.push('pool: a write changed the vertex count of "' + o.name + '"'); o.vertices = p.geometry.vertices; o.uvs = p.geometry.uvs; o.geometryWrites = (o.geometryWrites || 0) + 1; } if (p.position) Object.assign(o.position, p.position); if (p.rotation) Object.assign(o.rotation, p.rotation); for (const v of [...Object.values(o.position), ...Object.values(o.rotation)]) if (!Number.isFinite(v)) fail.push('a non-finite value was written to ' + o.name); } };
  const world = (name) => { const o = objects[name], own = euler(o.rotation), p = [o.position.x, o.position.y, o.position.z]; if (!o.parent) return { turn: own, place: p }; const up = world(o.parent); return { turn: mul(up.turn, own), place: add(up.place, app(up.turn, p)) }; };
  // A stand-in for the browser's audio: every node, every link and every value the document sends is written down;
  // nothing sounds. A value sent with a non-finite number, or an unknown call, fails here as it would in a browser.
  const sounds = { contexts: [] };
  class AudioValue {
    constructor(ctx, owner, name, first) { this.ctx = ctx; this.owner = owner; this.name = name; this.now = first; this.strikes = 0; }
    get value() { return this.now; }
    set value(v) { this.put('value', v); }
    put(how, v, ...rest) { for (const n of [v, ...rest]) if (!Number.isFinite(n)) fail.push('sound: a value that is not a number was sent to the audio (' + this.name + ' ' + how + ' ' + [v, ...rest] + ')'); this.now = v; this.ctx.ops.push(['param', this.owner, this.name, how, v, ...rest]); return this; }
    setValueAtTime(v, t) { return this.put('setValueAtTime', v, t); }
    linearRampToValueAtTime(v, t) { return this.put('linearRampToValueAtTime', v, t); }
    exponentialRampToValueAtTime(v, t) { if (!(v > 0)) fail.push('sound: an exponential ramp was aimed at ' + v); return this.put('exponentialRampToValueAtTime', v, t); }
    setTargetAtTime(v, t, within) { if (!(within > 0)) fail.push('sound: a target was given ' + within + ' s to be reached'); return this.put('setTargetAtTime', v, t, within); }
    cancelScheduledValues(t) { this.strikes++; this.ctx.ops.push(['param', this.owner, this.name, 'cancelScheduledValues', t]); return this; }
  }
  class AudioStandIn {
    constructor() { sounds.contexts.push(this); this.nodes = []; this.ops = []; this.buffers = []; this.state = 'running'; this.sampleRate = 48000; this.born = now; this.destination = this.node('destination', {}); }
    get currentTime() { return (now - this.born) / 1000; }
    node(kind, values, more) { const ctx = this, n = { kind, id: this.nodes.length, connect(to) { ctx.ops.push(to instanceof AudioValue ? ['connect', n.id, to.owner, to.name] : ['connect', n.id, to.id]); return to; }, ...more }; for (const [k, v] of Object.entries(values)) n[k] = new AudioValue(this, n.id, k, v); this.nodes.push(n); return n; }
    createGain() { return this.node('gain', { gain: 1 }); }
    createOscillator() { return this.node('oscillator', { frequency: 440, detune: 0 }, { type: 'sine', start(when) { this.started = [when || 0]; }, setPeriodicWave(wave) { if (!wave || !wave.real) fail.push('sound: an oscillator was given no wave'); this.wave = wave; } }); }
    createBiquadFilter() { return this.node('filter', { frequency: 350, Q: 1, gain: 0, detune: 0 }, { type: 'lowpass' }); }
    createWaveShaper() { return this.node('shaper', {}, { curve: null, oversample: 'none' }); }
    createDynamicsCompressor() { return this.node('compressor', { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
    createBufferSource() { const ctx = this, n = this.node('source', { playbackRate: 1 }, { loop: false, start(when, from) { this.started = [when || 0, from || 0]; } }); let held = null;
      Object.defineProperty(n, 'buffer', { get: () => held, set: (b) => { if (held) fail.push('sound: a player was given a second buffer (a browser refuses it)'); if (n.started && !held) fail.push('sound: a player was given its buffer after it started (Chromium plays it silent)'); held = b; ctx.ops.push(['buffer', n.id, b.id]); } }); return n; }
    createBuffer(channels, length, rate) { if (!(channels >= 1 && length >= 1 && rate >= 3000)) fail.push('sound: a buffer of ' + channels + ' x ' + length + ' at ' + rate + ' Hz'); const data = Array.from({ length: channels }, () => new Float32Array(length));
      const b = { id: this.buffers.length, numberOfChannels: channels, length, sampleRate: rate, getChannelData: (c) => data[c], copyToChannel: (from, c) => { if (from.length !== length) fail.push('sound: a loop copied into a buffer of another length'); data[c].set(from); } }; this.buffers.push(b); return b; }
    createStereoPanner() { return this.node('panner', { pan: 0 }); }
    createDelay(most) { const n = this.node('delay', { delayTime: 0 }); n.most = most; return n; }
    createConvolver() { const ctx = this, n = this.node('convolver', {}, { normalize: true }); let held = null; Object.defineProperty(n, 'buffer', { get: () => held, set: (b) => { held = b; ctx.ops.push(['buffer', n.id, b.id]); } }); return n; }
    createPeriodicWave(real, imag) { if (real.length !== imag.length || real.length < 2 || [...real, ...imag].some((v) => !Number.isFinite(v))) fail.push('sound: a wave with bad harmonics'); return { real: [...real], imag: [...imag] }; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  // A stand-in page.
  const pen = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  const elements = {}, element = () => ({ style: {}, textContent: '', addEventListener() {}, setPointerCapture() {}, getContext: () => pen, clientWidth: 1200, clientHeight: 700, width: 0, height: 0 });
  const doc = { getElementById: (id) => (elements[id] = elements[id] || element()) };
  const listeners = {}, win = { addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, focus() {} };
  if (!fx.noAudio) win.AudioContext = AudioStandIn;
  const fire = (name, e) => { for (const f of listeners[name] || []) f({ repeat: false, preventDefault() {}, ...e }); };
  let tick = null, now = 1000;
  const raf = (f) => { tick = f; };
  new Function('spline', 'document', 'window', 'navigator', 'performance', 'requestAnimationFrame', 'console', script)(spline, doc, win, { language: 'en' }, { now: () => now }, raf, { error: (t) => fail.push('banner: ' + t), log() {}, warn() {} });
  for (let i = 0; i < 20 && !tick; i++) await new Promise((r) => setTimeout(r, 0));
  if (!tick) { fail.push('the document did not start its loop' + (elements['car-banner'] ? ': ' + elements['car-banner'].textContent : '')); return report(fx, fail, 0); }
  const frame = (ms = 1000 / 60) => { now += ms; tick(now); };
  const strips = made.filter((m) => m.name === 'Car tyre mark'), madeAtLoad = made.length;
  // vfx: the puff pools, and what the document's settings say about them.
  const CAM = { ...DEFAULT_CAMERA, ...(fx.car.camera || {}) };
  const VFX = fx.car.vfx === false ? null : Object.fromEntries(Object.keys(DEFAULT_VFX).map((k) => [k, fx.car.vfx && fx.car.vfx[k] === false ? null : { ...DEFAULT_VFX[k], ...((fx.car.vfx || {})[k]) }]));
  const pools = [['smoke', 'Car tyre smoke'], ['dust', 'Car wheel dust'], ['sparks', 'Car sparks']].map(([kind, name]) => ({ kind, name, set: VFX && VFX[kind], mesh: made.find((m) => m.name === name), stamps: null, born: 0, bornSliding: 0, asked: 0, clock: 0, writes: 0 }));
  for (const pool of pools) {
    if (pool.mesh && (!pool.set || fx.refuseMaterials)) fail.push('vfx: "' + pool.name + '" was made though it is ' + (pool.set ? 'without its material' : 'switched off'));
    if (!pool.mesh && pool.set && !fx.refuseMaterials) fail.push('vfx: "' + pool.name + '" was not made at load');
    if (pool.mesh && !(pool.mesh.material && pool.mesh.material.uniforms && pool.mesh.material.uniforms.length === 1)) { fail.push('vfx: "' + pool.name + '" has no clock of its own'); pool.mesh = null; }
    if (pool.mesh) pool.stamps = Float32Array.from({ length: pool.mesh.vertices.length / 12 }, (v, q) => pool.mesh.vertices[q * 12 + 1]);
  }
  const alive = (pool) => { let n = 0; for (let q = 0; q < pool.mesh.vertices.length / 12; q++) if (pool.mesh.vertices[q * 12 + 1] > -1e5) n++; return n; };
  // The puffs born in the frame just drawn: where, when, and whether the car's state asked for them.
  const watchPuffs = (car, unit, handbrake) => {
    const o = car.out, moving = Math.min(1, o.speed / 3), contacts = [0, 1, 2, 3].map((i) => car.wheelContact(i).place);
    for (const pool of pools) {
      if (!pool.mesh) continue;
      const v = pool.mesh.vertices, uv = pool.mesh.uvs, clock = pool.mesh.material.uniforms[0].value, S = pool.set;
      if (!(clock > pool.clock)) fail.push('vfx: the clock of "' + pool.name + '" stopped (' + clock + ')');
      pool.clock = clock;
      if ((pool.mesh.geometryWrites || 0) - pool.writes > 1) fail.push('vfx: "' + pool.name + '" was written ' + ((pool.mesh.geometryWrites || 0) - pool.writes) + ' times in one frame');
      pool.writes = pool.mesh.geometryWrites || 0;
      const hot = pool.kind === 'sparks' ? car.body.pressed.map((press) => press > S.from && o.speed > S.fromKmh / 3.6) : pool.kind === 'smoke' ? [o.slideFront * moving, o.slideFront * moving, Math.max(o.slideRear * moving, o.locked * moving, o.wheelSpin), Math.max(o.slideRear * moving, o.locked * moving, o.wheelSpin)].map((s) => s > S.from) : [false, false, o.speed > S.fromKmh / 3.6, o.speed > S.fromKmh / 3.6];
      if (hot.some(Boolean)) pool.asked++;
      for (const q of [0, 1]) if (Math.abs(v[q * 12]) < 9e5 || v[q * 12 + 1] > -1e5) fail.push('vfx: the two far quads of "' + pool.name + '" were used: its bounds would shrink and the mesh be culled');
      for (let q = 2; q < pool.stamps.length; q++) {
        const when = v[q * 12 + 1];
        if (when === pool.stamps[q]) continue;
        pool.stamps[q] = when;
        if (when < -1e5) continue; // wiped
        pool.born++; if (handbrake) pool.bornSliding++;
        const x = v[q * 12], z = v[q * 12 + 2], level = uv[q * 8 + 1] / 2, start = uv[q * 8] / 2;
        for (let c = 0; c < 4; c++) if (v[q * 12 + c * 3] !== x || v[q * 12 + c * 3 + 1] !== when || v[q * 12 + c * 3 + 2] !== z || uv[q * 8 + c * 2] !== c % 2 + 2 * start || uv[q * 8 + c * 2 + 1] !== (c >> 1) + 2 * level) { fail.push('vfx: a puff of "' + pool.name + '" is not folded to one point with its corners in the uv'); break; }
        if (!Number.isInteger(level) || level < 0 || level > 15) fail.push('vfx: a puff carries the strength level ' + level);
        // Its starting velocity, read back from the uv as the material does: the car's own, times `carry`, to within a step.
        const thrown = [start % 32, Math.floor(start / 32)].map((n) => (n / 31 - 0.5) * 80), want = [car.pose.velocity[0] * S.carry, car.pose.velocity[2] * S.carry];
        if (!Number.isInteger(start) || start < 0 || start > 1023 || Math.hypot(thrown[0] - want[0], thrown[1] - want[1]) > 2.6) fail.push('vfx: a puff starts at ' + thrown.map((n) => n.toFixed(1)) + ' m/s, the car carries it at ' + want.map((n) => n.toFixed(1)));
        if (!(when <= clock + 1e-4 && when >= clock - 0.051)) fail.push('vfx: a puff of "' + pool.name + '" was born at ' + when.toFixed(3) + ' s, its clock says ' + clock.toFixed(3));
        if (!hot.some(Boolean)) fail.push('vfx: ' + pool.kind + ' was born with nothing to raise it (speed ' + o.speed.toFixed(1) + ' m/s, slide ' + o.slideFront.toFixed(2) + ' / ' + o.slideRear.toFixed(2) + ', spin ' + o.wheelSpin.toFixed(2) + ', locked ' + o.locked + ')');
        const reach = (o.speed * 0.05 + S.scatter / 2 + 0.1 + (S.ahead || 0) + (S.inboard || 0)) * unit, near = Math.min(...contacts.map((p, i) => (hot[i] ? Math.hypot(p[0] - x, p[2] - z) : Infinity)));
        if (hot.some(Boolean) && near > reach) fail.push('vfx: a puff of "' + pool.name + '" was born ' + (near / unit).toFixed(2) + ' m from the nearest tyre that raises it');
      }
    }
  };
  // What rides on the body: the brake halo and the exhaust flames. Their first twelve shader values are the body's
  // frame (where it is, then how it is turned); then the halo has its two levels, the flames their power, clock, the
  // birth and size of each of their two fireballs, and their flicker.
  const LAMP = fx.car.effects === false || (fx.car.effects || {}).brakeLights === false ? null : { ...DEFAULT_EFFECTS.brakeLights, ...((fx.car.effects || {}).brakeLights || {}) };
  const halo = { mesh: made.find((m) => m.name === 'Car brake halo'), wanted: !!(LAMP && LAMP.parts.length && LAMP.halo > 0 && !fx.refuseMaterials) };
  const flame = { mesh: made.find((m) => m.name === 'Car exhaust flame'), wanted: !!(VFX && VFX.exhaust && VFX.exhaust.at.length && !fx.refuseMaterials) };
  for (const [what, it] of [['effects: the brake halo', halo], ['vfx: the exhaust flames', flame]]) {
    if (!!it.mesh !== it.wanted) fail.push(what + (it.mesh ? ' was made though it is switched off or without its material' : ' was not made at load'));
    if (it.mesh && !(it.mesh.material && it.mesh.material.uniforms && it.mesh.material.uniforms.length === (it === flame ? 19 : 14))) { fail.push(what + ' does not ride on the body (' + (it.mesh.material && it.mesh.material.uniforms ? it.mesh.material.uniforms.length : 'no') + ' shader values, not ' + (it === flame ? 19 : 14) + ')'); it.mesh = null; }
  }
  const glowCopy = made.find((m) => m.type === 'clone' && m.glows && m.material), lampLevel = () => (glowCopy ? glowCopy.material.uniforms[0].value : 0);
  const ride = { worst: 0, held: 0, free: 0, offBrake: 0, said: '', stuck: 0, full: 0, asked: 0, fired: 0, braked: 0, flameBraking: 0, clock: -1, slow: 0, slowSaid: '', bursts: 0, unthrown: 0, low: 9, lowBursts: 0, stabbed: true, noStab: 0, peak: 0, lifted: 0, noAfterfire: 0 };
  let watchRiders = () => {};
  const rig = fx.car.rig, unit = rig.unitsPerMetre || 100, wheelNames = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'].map((k) => rig.wheels[k]);
  const restWorld = Object.fromEntries(Object.keys(objects).map((n) => [n, world(n)]));
  const same = (n, tol = 1e-6) => { const a = world(n), b = restWorld[n]; return len(sub(a.place, b.place)) < tol * 100 && matGap(a.turn, b.turn) < tol; };

  {
    const noseTurn = ry(({ '+x': 0, '-x': 180, '+z': -90, '-z': 90 }[rig.forward]) * D), probe = [-180, 40, 30]; // a point of the car's frame
    const rides = (mesh, p) => { const u = mesh.material.uniforms.map((x) => x.value); return add(u.slice(0, 3), app(u.slice(3, 12), p)); };
    watchRiders = (car, drive, hand, dt) => {
      const o = car.out, root = world(rig.root), want = add(root.place, app(root.turn, app(noseTurn, probe)));
      for (const it of [halo, flame]) if (it.mesh) ride.worst = Math.max(ride.worst, len(sub(rides(it.mesh, probe), want)));
      // The lamp: once a brake has been on for 0.4 s it sits where the deceleration puts it; 0.8 s after the release it is dark.
      const braking = o.brake > 0.05 || !!o.handbrake; ride.held = braking ? ride.held + dt : 0; ride.free = braking ? 0 : ride.free + dt;
      if (glowCopy && LAMP) {
        const level = lampLevel(), due = Math.min(1, LAMP.floor + (1 - LAMP.floor) * Math.max(0, -o.accelLong) / LAMP.fullG);
        if (ride.held > 0.4 && Math.abs(level - due) > 0.3) { ride.offBrake++; ride.said = 'at ' + level.toFixed(2) + ', the braking asks for ' + due.toFixed(2); }
        if (ride.free > 0.8 && level > 0.03) ride.stuck++;
        if (halo.mesh && Math.abs(halo.mesh.material.uniforms[12].value - level) > 1e-9) fail.push('effects: the halo and the lamp disagree on how hard the car brakes');
      }
      // The flames: lit under full throttle once the revs are up, out under the brakes (after the afterfire has died).
      if (flame.mesh) {
        const power = flame.mesh.material.uniforms[12].value, clock = flame.mesh.material.uniforms[13].value;
        ride.full = drive === 1 && !hand && o.direction > 0 && o.throttle > 0.9 ? ride.full + dt : 0; ride.braked = o.brake > 0.5 && o.throttle < 0.05 ? ride.braked + dt : 0;
        if (ride.full > 0.5 && o.rpm > 4000 && !o.shifting) { ride.asked++; if (power > 0.25) ride.fired++; }
        ride.sinceShift = o.shifting ? 0 : (ride.sinceShift ?? 9) + dt;
        if (ride.braked > 1.5 && ride.sinceShift > 1 && power > 0.05) ride.flameBraking++; // the afterfire of a lift at high revs is over by then, and so is the burst of a gear going down
        if (!(clock > ride.clock)) fail.push('vfx: the clock of the flames stopped'); ride.clock = clock;
        // Quick: 0.06 s after the throttle is full (it opens in a seventh of a second) the flame has most of its length.
        const revs = Math.min(1, Math.max(0, (o.rpm - car.settings.idleRpm) / (car.settings.redlineRpm - car.settings.idleRpm))), due = (o.throttle - VFX.exhaust.from) / (1 - VFX.exhaust.from) * (0.35 + 0.65 * revs);
        if (ride.full >= 0.06 && ride.full < 0.5 && !o.shifting && power < 0.75 * due) { ride.slow++; ride.slowSaid = power.toFixed(2) + ' for ' + due.toFixed(2); }
        // Every burst told to the sound throws a fireball now: a slot born at this clock, as strong as the burst.
        const u = flame.mesh.material.uniforms, told = car.signals.exhaust.bursts;
        if (told > ride.bursts && ![0, 1].some((i) => u[14 + 2 * i].value === clock && u[15 + 2 * i].value === car.signals.exhaust.strength)) ride.unthrown++;
        ride.bursts0 = ride.bursts; ride.bursts = told;
        // A stab of the throttle (closed, then full within 0.3 s, driving forward) makes a burst.
        if (o.throttle < 0.1) { ride.low = 0; ride.lowBursts = told; ride.stabbed = false; } else ride.low += dt;
        if (!ride.stabbed && o.throttle > 0.9) { ride.stabbed = true; if (drive === 1 && o.direction > 0 && ride.low < 0.3 && told === ride.lowBursts) ride.noStab++; }
        // Lifted at high revs (the throttle closes over a few frames): the afterfire cracks at once.
        if (ride.peak > 0.6 && o.throttle < 0.2 && revs > 0.5 && told === ride.bursts0) ride.noAfterfire++;
        if (ride.peak > 0.6 && o.throttle < 0.2) ride.peak = 0;
        ride.peak = Math.max(o.throttle, ride.peak - dt * 2);
      }
    };
    // At rest: the halo's quad stands on its lamp, each flame at its pipe.
    if (halo.mesh) LAMP.parts.forEach((name, i) => { const q = i + 2, at = rides(halo.mesh, [halo.mesh.vertices[q * 12], halo.mesh.vertices[q * 12 + 1], halo.mesh.vertices[q * 12 + 2]]), gap = len(sub(at, world(name).place)); if (gap > 0.01 * unit + 1) fail.push('effects: the halo of "' + name + '" stands ' + gap.toFixed(1) + ' units from it'); });
    if (flame.mesh) {
      const rearMid = [2, 3].map((i) => world(wheelNames[i]).place).reduce((a, b) => [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2]), floor = world(rig.ground).place[1];
      VFX.exhaust.at.forEach(([back, up, aside], i) => { const q = 2 + i * 3, at = rides(flame.mesh, [flame.mesh.vertices[q * 12], flame.mesh.vertices[q * 12 + 1], flame.mesh.vertices[q * 12 + 2]]);
        if (Math.abs(at[1] - floor - up * unit) > 0.01 || Math.abs(Math.hypot(at[0] - rearMid[0], at[2] - rearMid[2]) - Math.hypot(back, aside) * unit) > 0.01) fail.push('vfx: flame ' + i + ' is not at its pipe (' + at.map((n) => n.toFixed(1)) + ')'); });
    }
  }
  // sound: what the document's settings say, and what each frame of the drive must find in the audio.
  const SOUND = fx.car.sound === false ? null : soundSettings(fx.car, VFX && Object.fromEntries(Object.entries(VFX).map(([k, v]) => [k, v || false])));
  const snd = { frames: 0, mute: 0, on: false, nodes: 0, bursts0: 0, offPitch: 0, said: '', squealAsked: 0, squealed: 0, scrapeAsked: 0, scraped: 0, pops: 0, wind: [], road: [] };
  // audio nodes made, the engine's players apart: each is made when its loop is worked out, once
  const nodesMade = (S) => S.context.nodes.length - (S.voices.engine ? S.voices.engine.takes.filter((t) => t.player).length : 0);
  const watchSound = (car) => {
    if (!snd.on) return;
    const S = win.CAR_SOUND, V = S.voices, o = car.out, level = (name) => V[name].level.gain.value;
    if (sounds.contexts.length !== 1) fail.push('sound: ' + sounds.contexts.length + ' audio contexts were made, not one');
    if (nodesMade(S) !== snd.nodes) fail.push('sound: ' + (nodesMade(S) - snd.nodes) + ' audio nodes were made while driving (the engine\'s players apart)');
    if (S.context.state !== 'running') fail.push('sound: the audio clock is stopped while the car drives');
    if (S.master.gain.value !== SOUND.volume) fail.push('sound: the master level is ' + S.master.gain.value + ' while driving, the volume setting says ' + SOUND.volume);
    for (const name of Object.keys(V)) if (!(level(name) >= 0 && level(name) <= 2)) fail.push('sound: the level of "' + name + '" is ' + level(name));
    if (V.engine) { // the pitch IS the revs: every loop heard, at its playback speed, runs at the car's revs (a blip on the way down a gear apart)
      let heardLoops = 0;
      for (const t of V.engine.takes) { if (!(t.level.gain.value > 0)) continue; heardLoops++;
        const runs = t.player ? t.player.playbackRate.value * t.take.rpm : t.take.rpm;
        if (!t.player || !t.player.buffer) fail.push('sound: a loop is heard before it was worked out');
        if (!(runs >= o.rpm * 0.999 && runs <= o.rpm * (1.001 + (SOUND.shift ? SOUND.shift.blip : 0)))) { snd.offPitch++; snd.said = 'a loop made at ' + t.take.rpm.toFixed(0) + ' rpm played to ' + runs.toFixed(0) + ' rpm while the car runs at ' + o.rpm.toFixed(0); } }
      if (heardLoops > 4) fail.push('sound: ' + heardLoops + ' engine loops heard at once (two rungs, two loads at most)');
      if (snd.frames > 120 && !heardLoops) snd.mute++;
      if (!(level('engine') > 0)) fail.push('sound: the engine is silent while the car drives');
    }
    snd.frames++;
    if (V.squeal) { // the same gate as the smoke
      const moving = Math.min(1, o.speed / 3), slide = Math.max(o.slideFront * moving, o.slideRear * moving, o.locked * moving, o.wheelSpin);
      if (slide <= SOUND.squeal.from && level('squeal') !== 0) fail.push('sound: the tyres squeal with nothing sliding (slide ' + slide.toFixed(2) + ', speed ' + o.speed.toFixed(1) + ' m/s)');
      if (slide > SOUND.squeal.from) { snd.squealAsked++; if (level('squeal') > 0) snd.squealed++; }
    }
    if (V.scrape) { // the same gate as the sparks
      const hot = o.speed > SOUND.scrape.fromKmh / 3.6 && car.body.pressed.some((press) => press > SOUND.scrape.from);
      if (!hot && level('scrape') !== 0) fail.push('sound: the body scrapes with nothing pushing it onto the road');
      if (hot) { snd.scrapeAsked++; if (level('scrape') > 0) snd.scraped++; }
    }
    if (V.brake && o.brake === 0 && level('brake') !== 0) fail.push('sound: the brakes are heard with the pedal released');
    if (V.road) { if (o.speed < 0.5 && level('road') !== 0) fail.push('sound: the road is heard with the car at ' + o.speed.toFixed(2) + ' m/s'); snd.road.push([o.speed, level('road')]); }
    if (V.wind) { if (o.speed < SOUND.wind.fromKmh / 3.6 && level('wind') !== 0) fail.push('sound: wind is heard at ' + (o.speed * 3.6).toFixed(0) + ' km/h'); snd.wind.push([o.speed, level('wind')]); }
    if (V.pops) { // one pop for each burst the exhaust has told since the audio started
      const told = car.signals.exhaust ? car.signals.exhaust.bursts - snd.bursts0 : 0, popped = V.pops.level.gain.strikes;
      if (popped !== told) fail.push('sound: ' + popped + ' pops for ' + told + ' bursts of the exhaust');
      snd.pops = popped;
    }
  };
  // rest: a frame with no input writes the scene's own pose back.
  frame(); if (writes) fail.push('rest: the document wrote to the scene before the Drive click');
  win.CAR_AUTO = { drive: 0, steer: 0, handbrake: false }; frame(); frame();
  for (const n of Object.keys(objects)) if (n !== fx.car.camera.name && !same(n, 1e-5)) fail.push('rest: "' + n + '" moved before the car did');
  for (const pool of pools) if (pool.mesh && alive(pool)) fail.push('rest: ' + pool.kind + ' in the air before the car moved');

  // The drive. Geometry of the rest pose, in the world, for the comparisons.
  const car = win.CAR, travel = (rig.travel ?? 0.03) * unit, ground = restWorld[rig.ground].place[1];
  const nose0 = app(restWorld[rig.root].turn, app(ry(({ '+x': 0, '-x': 180, '+z': -90, '-z': 90 }[rig.forward]) * D), [1, 0, 0])), left0 = [nose0[2], 0, -nose0[0]];
  // A drive made for listening, when a tape is asked for: idle, a launch through the gears, a lift, hard braking, a handbrake turn, a slide, a stop.
  const listening = [[1, 0, 0, 0], [7, 1, 0, 0], [1.5, 0, 0, 0], [2.5, -1, 0, 0], [3.5, 1, 0, 0], [1, 1, 1, 1], [2, 1, 0.6, 0], [2.5, 0, 0, 1], [1, 0, 0, 0]];
  const centre0 = car.pose.place.slice(), script2 = tapeFile ? listening : [[1.5, 1, 0, 0], [1.2, 1, 1, 0], [1.2, 1, -1, 0], [0.5, 1, 1, 1], [1.5, 1, 1, 0], [1.5, -1, 0.5, 0], [2.5, -1, -1, 0], [1, 1, 0, 0], [1.2, 1, 0, 0], [4, 0, 0, 1]]; // the last one: handbrake to a stop, then held at rest
  let restarted = false, worst = { height: 0, corner: 0, axle: 0, still: 0, drop: -1e9, path: 0, follow: 0, aim: 0, brake: 0, kickIn: 0, pullShort: 0 }, frames = 0, maxSpeed = 0, maxLean = 0;
  for (const [stretch, [seconds, drive, steer, hand]] of script2.entries()) {
    win.CAR_AUTO = { drive, steer, handbrake: !!hand };
    // sound: the first stretch is driven with no key and no click, and no audio object may exist; then a key is pressed.
    if (stretch === 1) {
      if (sounds.contexts.length || win.CAR_SOUND) fail.push('sound: an audio context was made before any key press or click (a browser refuses it)');
      fire('keydown', { code: 'KeyW', key: 'w' }); fire('keyup', { code: 'KeyW', key: 'w' });
      if (SOUND && !fx.noAudio) { if (!win.CAR_SOUND) fail.push('sound: a key press did not start the audio'); else { snd.on = true; snd.nodes = nodesMade(win.CAR_SOUND); snd.bursts0 = car.signals.exhaust ? car.signals.exhaust.bursts : 0; } }
      else if (sounds.contexts.length || win.CAR_SOUND) fail.push('sound: audio was made though it is ' + (SOUND ? 'not available' : 'switched off'));
    }
    if (!tapeFile && !hand && frames > 200 && !restarted) { restarted = true; for (const f of listeners.keydown || []) f({ code: 'KeyR', key: 'r', repeat: false, preventDefault() {} }); } // a restart in the middle of a slide: the car jumps home
    for (let t = 0; t < seconds; t += 1 / 60) {
      frame(frames % 7 === 3 ? 34 : 1000 / 60); frames++; // an uneven frame now and then, as a real page has
      const o = car.out, yawTurn = ry(car.pose.yaw), centre = car.pose.place, root = world(rig.root);
      maxSpeed = Math.max(maxSpeed, o.speed); maxLean = Math.max(maxLean, Math.abs(o.roll), Math.abs(o.pitch));
      wheelNames.forEach((n, i) => {
        const w = world(n), r = restWorld[n], steerNow = i === 0 ? o.steerLeft : i === 1 ? o.steerRight : 0;
        worst.height = Math.max(worst.height, Math.abs(w.place[1] - r.place[1]));
        worst.corner = Math.max(worst.corner, len(sub(sub(w.place, centre), app(yawTurn, sub(r.place, centre0)))));
        // The axle: the rest pose's cross-car direction, carried by the wheel, must stay level and follow yaw + steer.
        const axle = app(w.turn, app(flip(r.turn), left0)), want = app(ry(car.pose.yaw + steerNow), left0);
        worst.axle = Math.max(worst.axle, len(sub(axle, want)));
        for (const s of (rig.still && rig.still[['frontLeft', 'frontRight', 'rearLeft', 'rearRight'][i]]) || []) {
          const part = world(s), partRest = restWorld[s], swing = ry(car.pose.yaw + steerNow);
          worst.still = Math.max(worst.still, matGap(part.turn, mul(swing, partRest.turn)), len(sub(sub(part.place, w.place), app(swing, sub(partRest.place, r.place)))) / unit);
        }
        // How far the body has come down over this wheel: follow the wheel's rest point as part of the body.
        const bodyPoint = add(root.place, app(root.turn, app(flip(restWorld[rig.root].turn), sub(r.place, restWorld[rig.root].place))));
        worst.drop = Math.max(worst.drop, r.place[1] - bodyPoint[1]);
      });
      const expect = add(centre0, add(nose0.map((v) => v * o.x * unit), left0.map((v) => v * o.y * unit)));
      worst.path = Math.max(worst.path, len(sub(centre, expect)) - o.speed * unit / 110); // drawn up to one step behind the model
      for (const n of rig.follow || []) worst.follow = Math.max(worst.follow, len(sub(sub(world(n).place, restWorld[n].place), sub(centre, centre0))));
      const cam = world(fx.car.camera.name), toCar = sub(centre, cam.place), look = app(cam.turn, [0, 0, -1]), far = len(toCar);
      worst.aim = Math.max(worst.aim, Math.acos(Math.min(1, (toCar[0] * look[0] + toCar[1] * look[1] + toCar[2] * look[2]) / far)) / D);
      if (cam.place[1] < ground + 10) fail.push('camera: under the ground');
      const feelNow = car.camera(), frac = Math.min(1, o.speed / car.topSpeed); // camera feel: back with speed, in under braking
      worst.brake = Math.min(worst.brake, Math.max(-1.2, o.accelLong)); worst.kickIn = Math.min(worst.kickIn, feelNow.kick);
      if (frac > 0.1 && frames > 120) worst.pullShort = Math.max(worst.pullShort, 0.5 * CAM.pullBack * Math.pow(frac, CAM.pullCurve) - feelNow.pull);
      watchPuffs(car, unit, !!hand);
      watchRiders(car, drive, !!hand, frames % 7 === 4 ? 0.034 : 1 / 60);
      watchSound(car);
    }
  }
  // marks: made, shown while the car is away, every one on a line of the world's grid and around the car.
  if (rig.marks) {
    const every = rig.marks.every * unit, centre = car.pose.place;
    if (!made.some((o) => o.name === 'Car ground mark')) fail.push('marks: none were made');
    const seen = new Set();
    for (const m of made.filter((o) => o.name === 'Car ground mark')) {
      const key = Math.round(m.position.x) + ' ' + Math.round(m.position.z) + ' ' + Math.round(m.position.y * 100);
      if (seen.has(key)) { fail.push('marks: two marks lie on the same line'); break; } seen.add(key);
      if (!m.visible) { fail.push('marks: a mark is hidden while the car drives'); break; }
      const across = Math.abs(m.position.x / every - Math.round(m.position.x / every)) + Math.abs(m.position.z / every - Math.round(m.position.z / every));
      if (across > 1e-6) { fail.push('marks: a mark is off the world grid'); break; }
      if (Math.abs(m.position.x - centre[0]) > (rig.marks.reach || 40) * unit + every || Math.abs(m.position.z - centre[2]) > (rig.marks.reach || 40) * unit + every || markWrites > frames * 3) { fail.push('marks: a mark was left behind the car'); break; }
    }
  }
  // effects: tyre marks were laid by the handbrake slide, each quad as wide as a tyre and never across a jump; the
  // brake glow follows its lamp; speed lines and marks never stop the loop.
  if (fx.car.effects !== false) {
    const width = ((fx.car.effects && fx.car.effects.skid && fx.car.effects.skid.width) || 0.28) * unit;
    if (strips.length !== 4) fail.push('effects: ' + strips.length + ' tyre-mark strips were made, not 4');
    const rear = [...laidQuads(strips[2] || {}), ...laidQuads(strips[3] || {})];
    if (!rear.length) fail.push('effects: the handbrake slide left no tyre mark');
    for (const strip of strips) for (const q of laidQuads(strip)) {
      const v = strip.vertices, at = (c) => [v[q * 12 + c * 3], v[q * 12 + c * 3 + 2]], wide = Math.hypot(at(0)[0] - at(1)[0], at(0)[1] - at(1)[1]), long = Math.hypot(at(0)[0] - at(2)[0], at(0)[1] - at(2)[1]);
      if (Math.abs(wide - width) > 0.01 || long > 3.2 * unit || !Number.isFinite(long)) { fail.push('effects: a tyre mark is ' + wide.toFixed(1) + ' wide and ' + long.toFixed(1) + ' long'); break; }
      if (Math.abs(v[q * 12 + 1] - (ground + 0.6)) > 1e-3) { fail.push('effects: a tyre mark is off the ground'); break; }
    }
    const lamps = (fx.car.effects && fx.car.effects.brakeLights && fx.car.effects.brakeLights.parts) || [];
    if (lamps.length && !fx.refuseMaterials && made.filter((m) => m.type === 'clone' && m.glows).length !== lamps.length) fail.push('effects: the brake lamps did not get their glowing copies');
  }
  // vfx: the slides made smoke, the speed made dust, and nothing was created after the load.
  for (const pool of pools) {
    if (!pool.mesh) continue;
    if (pool.kind === 'smoke' && !pool.bornSliding) fail.push('vfx: the handbrake slides made no smoke');
    if (pool.kind === 'dust' && maxSpeed > pool.set.fromKmh / 3.6 + 3 && !pool.born) fail.push('vfx: no dust though the car reached ' + (maxSpeed * 3.6).toFixed(0) + ' km/h');
    if (pool.kind === 'sparks' && pool.asked > 20 && !pool.born) fail.push('vfx: the body was pushed past a bump stop at speed for ' + pool.asked + ' frames and threw no spark');
  }
  if (ride.worst > 0.01) fail.push('riders: what rides on the body is ' + ride.worst.toFixed(2) + ' units from where the body is');
  if (ride.offBrake > 12) fail.push('effects: the brake lamp did not follow the braking for ' + ride.offBrake + ' frames (' + ride.said + ')');
  if (ride.stuck) fail.push('effects: the brake lamp stayed lit ' + ride.stuck + ' frames after the brake was released');
  if (flame.mesh && ride.asked > 10 && ride.fired < 0.8 * ride.asked) fail.push('vfx: a flame burned for ' + ride.fired + ' of the ' + ride.asked + ' frames at full throttle with the revs up');
  if (ride.flameBraking) fail.push('vfx: a flame burned under braking for ' + ride.flameBraking + ' frames');
  if (ride.slow > 2) fail.push('vfx: the flame was slow to light for ' + ride.slow + ' frames after the throttle went full (' + ride.slowSaid + ')');
  if (ride.unthrown) fail.push('vfx: ' + ride.unthrown + ' bursts of the exhaust threw no fireball');
  if (ride.noAfterfire) fail.push('vfx: the throttle was lifted at high revs ' + ride.noAfterfire + ' times with no afterfire');
  if (ride.noStab) fail.push('vfx: the throttle was stabbed open ' + ride.noStab + ' times with no burst');
  if (made.length !== madeAtLoad) fail.push('pool: ' + (made.length - madeAtLoad) + ' objects were created while driving');
  if (maxSpeed < 15) fail.push('path: the car never got going (top ' + maxSpeed.toFixed(1) + ' m/s)');
  if (maxLean < 0.005) fail.push('body: it never leaned or pitched');
  if (worst.height > 0.01) fail.push('wheels: a wheel centre left its height by ' + worst.height.toFixed(3) + ' units');
  if (worst.corner > 0.01) fail.push('wheels: a wheel left its corner of the car by ' + worst.corner.toFixed(3) + ' units');
  if (worst.axle > 1e-4) fail.push('wheels: an axle tilted or missed the steering angle (' + worst.axle.toExponential(1) + ')');
  if (worst.still > 1e-4) fail.push('stills: a part marked still turned with its wheel (' + worst.still.toExponential(1) + ')');
  if (worst.drop > travel + 0.01) fail.push('body: it came down ' + worst.drop.toFixed(2) + ' units on a wheel, travel is ' + travel);
  if (worst.path > 0.5) fail.push('path: the car is ' + worst.path.toFixed(2) + ' units from where the model says');
  if (worst.follow > 0.01) fail.push('path: a follower lags the car by ' + worst.follow.toFixed(3) + ' units');
  if (worst.aim > 25) fail.push('camera: the car is ' + worst.aim.toFixed(0) + ' degrees off the camera axis');
  if (worst.brake < -0.6 && worst.kickIn > 0.5 * worst.brake * CAM.kick) fail.push('camera: braking at ' + (-worst.brake).toFixed(2) + ' g brought it in by only ' + (-worst.kickIn).toFixed(2) + ' m (kick ' + CAM.kick + ' m per g): too weak to read on screen');
  if (worst.pullShort > 0.01) fail.push('camera: the pull-back at speed is ' + worst.pullShort.toFixed(3) + ' of the chase distance short of its curve (pullCurve)');

  // sound: what the drive was owed, then the mute key and a lost focus.
  if (snd.on) {
    const S = win.CAR_SOUND;
    if (snd.mute) fail.push('sound: no engine loop was heard for ' + snd.mute + ' frames of the drive (two seconds in)');
    if (S.ladder && S.ladder.length) { const all = S.ladder.flatMap((r) => r.takes), done = all.filter((t) => t.wave).length; if (done < all.length) fail.push('sound: ' + done + ' of the engine\'s ' + all.length + ' loops were worked out by the end of the drive');
      for (const t of all) if (t.wave && (!(t.wave.left.length > 1000) || t.wave.left.some((v) => !Number.isFinite(v)) || Math.abs(t.rpm / S.ladder.find((r) => r.takes.includes(t)).rpm - 1) > 0.01)) { fail.push('sound: a loop is broken (' + t.rpm + ' rpm, ' + t.wave.left.length + ' samples)'); break; } }
    if (S.voices.road) { const moving = snd.road.filter(([v]) => v > 3).sort((a, b) => a[0] - b[0]); if (moving.length > 10 && !(moving[moving.length - 1][1] > moving[0][1] && moving.every(([, g]) => g > 0))) fail.push('sound: the road does not grow with the speed'); }
    if (snd.offPitch) fail.push('sound: the engine was off its revs for ' + snd.offPitch + ' frames (' + snd.said + ')');
    if (snd.squealAsked > 10 && snd.squealed < snd.squealAsked) fail.push('sound: the tyres slid for ' + snd.squealAsked + ' frames and squealed for ' + snd.squealed);
    if (S.voices.squeal && !tapeFile && !snd.squealAsked) fail.push('sound: the drive never slid a tyre: the squeal was not tried');
    if (snd.scrapeAsked > 10 && snd.scraped < snd.scrapeAsked) fail.push('sound: the body was on the road for ' + snd.scrapeAsked + ' frames and scraped for ' + snd.scraped);
    if (S.voices.wind) { const fast = snd.wind.filter(([v]) => v > SOUND.wind.fromKmh / 3.6 + 2).sort((a, b) => a[0] - b[0]); if (fast.length > 10 && !(fast[fast.length - 1][1] > fast[0][1] && fast.every(([, g]) => g > 0))) fail.push('sound: the wind does not grow with the speed'); }
    fire('keydown', { code: 'Semicolon', key: SOUND.muteKey.toUpperCase() }); frame(); // the letter, wherever the key sits
    if (S.master.gain.value !== 0) fail.push('sound: the mute key left the master level at ' + S.master.gain.value);
    fire('keydown', { code: 'Semicolon', key: SOUND.muteKey }); frame();
    if (S.master.gain.value !== SOUND.volume) fail.push('sound: the mute key, pressed again, did not bring the sound back');
    fire('blur', {}); if (S.master.gain.value !== 0) fail.push('sound: a window that lost the focus still sounds'); frame();
  }
  const taped = snd.on && tapeFile ? win.CAR_SOUND.context : null, tapeSeconds = taped ? taped.currentTime + 0.6 : 0;
  // restore: Esc puts everything back.
  win.CAR_AUTO = null;
  for (const f of listeners.keydown || []) f({ code: 'Escape', key: 'Escape', repeat: false, preventDefault() {} });
  for (let i = 0; i < 600; i++) frame();
  for (const n of Object.keys(objects)) if (!same(n, 1e-5)) fail.push('restore: "' + n + '" is not back in place');
  if (made.some((m) => m.name === 'Car ground mark' && m.visible)) fail.push('restore: ground marks still show in the showroom');
  if (strips.some((m) => laidQuads(m).length)) fail.push('restore: tyre marks are still on the floor in the showroom');
  for (const pool of pools) if (pool.mesh && alive(pool)) fail.push('restore: ' + pool.kind + ' still hangs in the showroom');
  if (lampLevel() > 0.01) fail.push('restore: the brake lamp is still lit in the showroom');
  if (flame.mesh && flame.mesh.material.uniforms[12].value !== 0) fail.push('restore: a flame still burns in the showroom');
  if (flame.mesh && (flame.mesh.material.uniforms[15].value !== 0 || flame.mesh.material.uniforms[17].value !== 0)) fail.push('restore: a fireball is still in the air in the showroom');
  watchRiders(car, 0, false, 1 / 60); if (ride.worst > 0.01) fail.push('restore: what rides on the body did not come back with it');
  if (snd.on) { // sound: silent and stopped, and a click on the page does not wake it while the car stands in the showroom
    const S = win.CAR_SOUND, quiet = () => { if (S.context.state !== 'suspended') fail.push('restore: the audio clock still runs in the showroom'); if (S.master.gain.value !== 0) fail.push('restore: the master level is not zero in the showroom');
      for (const [name, voice] of Object.entries(S.voices)) for (const part of ['level', 'thud']) if (voice[part] && voice[part].gain.value !== 0) fail.push('restore: "' + name + '" still sounds in the showroom (' + voice[part].gain.value + ')'); };
    quiet(); fire('pointerdown', {}); for (let i = 0; i < 60; i++) frame(); quiet();
    if (nodesMade(S) !== snd.nodes) fail.push('sound: audio nodes were made after the load');
    worst.sound = S.context.nodes.length + ' audio nodes, ' + snd.pops + ' pops';
  }
  // keys: back in the showroom, a key that is not a driving key changes nothing, a driving key typed into a field of the
  // page changes nothing, a driving key takes the wheel (the arrows too), Esc goes back; a lost focus pauses and a driving key resumes.
  if (!tapeFile) {
    const keyPress = (code, extra) => { fire('keydown', { code, key: code, ...(extra || {}) }); fire('keyup', { code, key: code }); frame(); };
    keyPress('KeyX'); if (car.mode() !== 'show') fail.push('keys: a key that is not a driving key left the showroom');
    keyPress('KeyW', { target: { tagName: 'INPUT' } }); if (car.mode() !== 'show') fail.push('keys: a driving key typed into a field of the page started the car');
    keyPress('ArrowUp'); if (car.mode() !== 'drive') fail.push('keys: a driving key in the showroom did not take the wheel (it must, like the Drive click)');
    fire('blur', {}); frame(); if (car.mode() !== 'show') fail.push('keys: a lost focus did not pause the drive');
    keyPress('KeyS'); if (car.mode() !== 'drive') fail.push('keys: a driving key did not resume from the pause');
    fire('keydown', { code: 'Escape', key: 'Escape' }); for (let i = 0; i < 600; i++) frame();
    if (car.mode() !== 'show') fail.push('keys: Esc did not go back to the showroom');
    for (const n of Object.keys(objects)) if (!same(n, 1e-5)) { fail.push('keys: after a key drive and Esc, "' + n + '" is not back in place'); break; }
  }
  if (taped) { // everything asked of the audio, for listen.html: the nodes as they ended up, then every link and value in the order they were sent
    const nodes = taped.nodes.map((n) => ({ kind: n.kind, type: n.type, loop: n.loop, oversample: n.oversample, started: n.started, curve: n.curve ? [...n.curve].map((v) => Math.round(v * 1e5) / 1e5) : undefined, most: n.most }));
    // every buffer the document filled, as 16-bit samples (base64), one string per channel
    const buffers = taped.buffers.map((b) => ({ rate: b.sampleRate, channels: Array.from({ length: b.numberOfChannels }, (_, c) => { const d = b.getChannelData(c), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9), pcm = new Int16Array(d.length); for (let i = 0; i < d.length; i++) pcm[i] = Math.round(d[i] / top * 32767); return { scale: top, pcm: Buffer.from(pcm.buffer).toString('base64') }; }) }));
    const voices = Object.fromEntries(Object.entries(win.CAR_SOUND.voices).map(([name, v]) => [name, [v.level.id, ...(v.thud ? [v.thud.id] : [])]]));
    writeFileSync(tapeFile, JSON.stringify({ sampleRate: taped.sampleRate, seconds: tapeSeconds, master: win.CAR_SOUND.master.id, voices, nodes, buffers, ops: taped.ops.filter((op) => op[0] !== 'param' || !(op[5] > tapeSeconds)) }));
    worst.sound += ', tape ' + tapeFile + ' (' + tapeSeconds.toFixed(1) + ' s)';
  }
  worst.puffs = pools.filter((p) => p.mesh).map((p) => p.born + (p.kind === 'sparks' ? ' sparks' : ' ' + p.kind + ' puffs')).join(', ');
  report(fx, fail, frames, worst);
}
function report(fx, fail, frames, worst) {
  lines.push((fail.length ? 'FAIL ' : 'ok   ') + fx.name + (fail.length ? '' : '  (' + frames + ' frames, body down ' + worst.drop.toFixed(2) + ' units at most' + (worst.puffs ? ', ' + worst.puffs : '') + (worst.sound ? ', ' + worst.sound : '') + ')'));
  for (const f of [...new Set(fail)].slice(0, 6)) lines.push('       ' + f);
  if (fail.length) process.exitCode = 1;
}
for (const fx of FIXTURES) await runFixture(fx);
console.log(lines.join('\n') + (mutate ? '\n(mutation: ' + mutate + ')' : ''));
