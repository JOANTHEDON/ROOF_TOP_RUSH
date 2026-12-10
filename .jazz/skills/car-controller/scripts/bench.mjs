// Offline bench for the driving model: runs sim.mjs through a set of manoeuvres and prints one ok / FAIL line each.
// The model is pure JavaScript, so a whole test session costs a fraction of a second: tune here, in a loop, and keep
// Play for what only Play shows (the rig, the camera, the feel under real keys).
//
//   node bench.mjs [config.json] [--set key=value ...] [--quiet] [--json] [--only name,name] [--mutate name]
//
// config.json: { "sim": { ...settings }, "targets": { "<test>": [min, max] } }  (both optional)
// --mutate injects a known bug and must make the bench fail (run it once per new check):
//   noAssist, noKinematic, noGuard, flipSteer, noCircle
import { readFileSync } from 'node:fs';
import { createSim, DEFAULTS, G } from './sim.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes('--' + name);
const value = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--set', '--only', '--mutate'].includes(args[i - 1])) && a.endsWith('.json'));
const config = file ? JSON.parse(readFileSync(file, 'utf8')) : {};
const settings = { ...(config.sim || {}) };
for (let i = 0; i < args.length; i++) if (args[i] === '--set') { const [k, v] = args[i + 1].split('='); settings[k] = Number(v); }
const mutate = value('mutate');
if (mutate === 'noAssist') settings.steerAssist = 0;
if (mutate === 'noKinematic') { settings.kinematicBelowKmh = 0.01; settings.dynamicAboveKmh = 0.02; }
if (mutate === 'noCircle') { settings.combinedFloor = 1; settings.tractionControl = 0; }
if (mutate === 'noGuard') settings.stability = 0, settings.gripRearBias = 0.9;
if (mutate === 'lockedHandbrake') settings.handbrakeGrip = 0, settings.yawRateLimit = 0, settings.driftMaxDeg = 170;
const only = value('only') ? value('only').split(',') : null;
const DEG = 180 / Math.PI, KMH = 3.6;

// What a rear-drive GT does, and what a keyboard needs. Override per car in config.targets.
const TARGETS = {
  'launch 0-100 km/h (s)': [2.8, 4.6],
  'launch 0-200 km/h (s)': [8, 16],
  'top speed (km/h)': [0.93 * (settings.topSpeedKmh || DEFAULTS.topSpeedKmh), 1.03 * (settings.topSpeedKmh || DEFAULTS.topSpeedKmh)],
  'brake 100-0 km/h (m)': [28, 40],
  'brake 100-0 yaw drift (deg)': [0, 1],
  'skidpad 60 km/h, full key (g)': [0.95, 1.4],
  'skidpad 120 km/h, full key (g)': [0.95, 1.5],
  'skidpad 200 km/h, full key (g)': [0.95, 1.8],
  'skidpad worst slip angle (deg)': [0, 8],
  'step steer 100 km/h: yaw rise (s)': [0.1, 0.45],
  'step steer 100 km/h: yaw overshoot (%)': [0, 30],
  'key release 100 km/h: straight again (s)': [0.2, 1.2],
  'slalom 90 km/h: worst slip angle (deg)': [0, 9],
  'slalom 90 km/h: lateral swing (m)': [3, 80],
  'lift-off in a corner: worst slip angle (deg)': [0, 10],
  'full power in a corner: worst slip angle (deg)': [0, 14],
  'full power in a slow corner, electronics off: slip angle (deg)': [12, 180],
  'full brake in a corner: worst slip angle (deg)': [0, 12],
  'handbrake tap 80 km/h: peak slip angle (deg)': [18, 60],
  'handbrake tap: heading change (deg)': [10, 150],
  'handbrake tap: straight again (s)': [0.3, 3],
  'handbrake tap: speed kept (%)': [45, 95],
  'drift held with power: slip angle (deg)': [10, 60],
  'drift held: seconds before a spin': [4, 99],
  'drift held: opposite lock shown (deg)': [8, 40],
  'drift, throttle lifted: straight again (s)': [0.2, 2.5],
  'top speed, key tap: worst slip angle (deg)': [0, 3],
  'walking pace full lock: turning radius error (%)': [-12, 12],
  'walking pace: yaw rate jitter (deg/s)': [0, 0.5],
  'crawl 3 km/h: yaw rate jitter (deg/s)': [0, 0.5],
  'at rest after a stop: residual speed (m/s)': [0, 0],
  'reverse: top speed (km/h)': [15, 1.05 * (settings.reverseKmh || DEFAULTS.reverseKmh)],
  'reverse with left key: heading turns (deg)': [-400, -5],
  'forward key while reversing: stops within (s)': [0.2, 4],
  '240 Hz against 120 Hz: 0-100 difference (%)': [-3, 3],
  '240 Hz against 120 Hz: skidpad difference (%)': [-4, 4],
  '60 Hz against 120 Hz: skidpad difference (%)': [-8, 8],
  'random keys 120 s: finite and bounded': [1, 1],
  ...(config.targets || {}),
};

const results = [];
function record(name, got) {
  if (only && !only.some((o) => name.includes(o))) return;
  const range = TARGETS[name];
  if (!range) throw new Error('bench: no target for "' + name + '"');
  const ok = Number.isFinite(got) && got >= range[0] && got <= range[1];
  results.push({ name, got, range, ok });
}

// Run a manoeuvre: keys(t, out, sim) returns { drive, steer, handbrake }; watch(t, out) is called after each step.
function run(seconds, keys, watch, hz = 120, start) {
  const sim = createSim(settings), dt = 1 / hz;
  if (mutate === 'flipSteer') { const real = sim.step; sim.step = (d, i) => real(d, { ...i, steer: -(i.steer || 0) }); }
  if (start) start(sim);
  const steps = Math.round(seconds * hz);
  for (let i = 0; i < steps; i++) { const t = i * dt, out = sim.step(dt, keys(t, sim.out, sim)); if (watch && watch(t + dt, out, sim) === false) break; }
  return sim;
}
// Put the car at a speed, in the right gear, before a manoeuvre.
const rolling = (kmh) => (sim) => { const v = kmh / KMH; sim.state.velLong = v; sim.state.rearWheelSpeed = v; let g = 1; while (g < sim.SET.gears && v / sim.CAR.gearSpeeds[g - 1] > 0.8) g++; sim.state.gear = g; };
// A driver's right foot holding a speed (analog on purpose: it isolates the steering from the throttle keys).
const hold = (kmh) => (out) => Math.max(-1, Math.min(1, (kmh / KMH - out.velLong) * 0.6 + 0.12));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function launch(hz = 120) {
  let t100 = NaN, t200 = NaN;
  run(40, () => ({ drive: 1 }), (t, o) => { if (Number.isNaN(t100) && o.speed * KMH >= 100) t100 = t; if (Number.isNaN(t200) && o.speed * KMH >= 200) { t200 = t; return false; } }, hz);
  return { t100, t200 };
}
function skidpad(kmh, hz = 120) {
  let worst = 0, sum = 0, n = 0;
  const speedKey = hold(kmh);
  run(14, (t, o) => ({ drive: speedKey(o), steer: t > 1 ? 1 : 0 }), (t, o) => { if (t > 8) { sum += Math.abs(o.accelLat); n++; } if (t > 1) worst = Math.max(worst, Math.abs(o.slipAngle) * DEG); }, hz, rolling(kmh));
  return { g: sum / n, worst };
}

// --- The manoeuvres -------------------------------------------------------------------------------------------------
{
  const a = launch();
  record('launch 0-100 km/h (s)', a.t100); record('launch 0-200 km/h (s)', a.t200);
  let top = 0; run(90, () => ({ drive: 1 }), (t, o) => { top = Math.max(top, o.speed * KMH); }, 120, rolling(200));
  record('top speed (km/h)', top);
}
{
  let x0 = 0, dist = NaN, yaw = 0;
  run(8, () => ({ drive: -1 }), (t, o, sim) => { if (t < 0.01) x0 = o.x; yaw = Math.max(yaw, Math.abs(o.yaw) * DEG); if (o.speed < 0.05 || sim.state.direction < 0) { dist = o.x - x0; return false; } }, 120, rolling(100));
  record('brake 100-0 km/h (m)', dist); record('brake 100-0 yaw drift (deg)', yaw);
}
{
  let worst = 0;
  for (const kmh of [60, 120, 200]) { const r = skidpad(kmh); record('skidpad ' + kmh + ' km/h, full key (g)', r.g); worst = Math.max(worst, r.worst); }
  record('skidpad worst slip angle (deg)', worst);
}
{
  // Step steer: full key at 100 km/h. Rise time to 90 % of the settled yaw rate, and how far it overshoots.
  const trace = [], speedKey = hold(100);
  run(5, (t, o) => ({ drive: speedKey(o), steer: t > 0.5 ? 1 : 0 }), (t, o) => { trace.push([t, o.yawRate]); }, 120, rolling(100));
  const settled = trace.filter(([t]) => t > 3.5).reduce((s, [, r]) => s + r, 0) / trace.filter(([t]) => t > 3.5).length;
  const rise = trace.find(([t, r]) => t > 0.5 && r >= 0.9 * settled);
  const peak = Math.max(...trace.map(([, r]) => r));
  record('step steer 100 km/h: yaw rise (s)', rise ? rise[0] - 0.5 : NaN);
  record('step steer 100 km/h: yaw overshoot (%)', (peak / settled - 1) * 100);
  // Then let go of the key: how long until the car runs straight again (yaw rate under 1 deg/s for good).
  let last = 0; const speedKey2 = hold(100);
  run(8, (t, o) => ({ drive: speedKey2(o), steer: t < 3 ? 1 : 0 }), (t, o) => { if (t > 3 && Math.abs(o.yawRate) * DEG > 1) last = t; }, 120, rolling(100));
  record('key release 100 km/h: straight again (s)', last - 3);
}
{
  // Slalom with keys only: left and right for 0.8 s each.
  let worst = 0, lo = 0, hi = 0; const speedKey = hold(90);
  run(9, (t, o) => ({ drive: speedKey(o), steer: t < 1 ? 0 : Math.floor((t - 1) / 0.8) % 2 ? -1 : 1 }), (t, o) => { worst = Math.max(worst, Math.abs(o.slipAngle) * DEG); lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); }, 120, rolling(90));
  record('slalom 90 km/h: worst slip angle (deg)', worst); record('slalom 90 km/h: lateral swing (m)', hi - lo);
}
{
  // Mid-corner upsets, keys only: lift, floor it, stand on the brakes.
  const upset = (after, kmh = 80, off = false) => { let worst = 0; const speedKey = hold(kmh), keep = { ...settings };
    if (off) Object.assign(settings, { tractionControl: 0, stability: 0, yawRateLimit: 0 });
    run(9, (t, o) => ({ drive: t < 4 ? speedKey(o) : after, steer: 1 }), (t, o) => { if (o.direction < 0) return false; if (t > 4 && o.speed > 5) worst = Math.max(worst, Math.abs(o.slipAngle) * DEG); }, 120, rolling(kmh));
    for (const k of Object.keys(settings)) delete settings[k]; Object.assign(settings, keep); return worst; };
  record('lift-off in a corner: worst slip angle (deg)', upset(0));
  record('full power in a corner: worst slip angle (deg)', upset(1));
  record('full power in a slow corner, electronics off: slip angle (deg)', upset(1, 40, true));
  record('full brake in a corner: worst slip angle (deg)', upset(-1));
}
{
  // Handbrake tap: 80 km/h, left key and handbrake for 0.45 s, then everything released.
  let peak = 0, last = 1.45, yaw0 = 0, yaw1 = 0, kept = 0; const speedKey0 = hold(80);
  run(8, (t, o) => ({ drive: t < 1 ? speedKey0(o) : 0, steer: t > 1 && t < 1.45 ? 1 : 0, handbrake: t > 1 && t < 1.45 }), (t, o) => {
    if (t <= 1) yaw0 = o.yaw; yaw1 = o.yaw; if (t > 1) peak = Math.max(peak, Math.abs(o.slipAngle) * DEG);
    if (t > 1.45 && (Math.abs(o.slipAngle) * DEG > 5 || Math.abs(o.yawRate) * DEG > 3)) { last = t; kept = o.speed; } }, 120, rolling(80));
  record('handbrake tap 80 km/h: peak slip angle (deg)', peak);
  record('handbrake tap: heading change (deg)', (yaw1 - yaw0) * DEG);
  record('handbrake tap: straight again (s)', last - 1.45);
  record('handbrake tap: speed kept (%)', (kept / (80 / KMH)) * 100);
  // Drift: start the same way, then hold the left key and the throttle with traction control as set.
  let sum = 0, n = 0, spunAt = 99, lock = 0;
  run(9, (t) => ({ drive: 1, steer: t > 1 ? 1 : 0, handbrake: t > 1 && t < 1.6 }), (t, o) => {
    if (t > 3 && t < 7) { sum += Math.abs(o.slipAngle) * DEG; lock -= o.steer * DEG; n++; } if (t > 1.6 && Math.abs(o.slipAngle) * DEG > 85 && spunAt === 99) spunAt = t - 1.6; }, 120, rolling(80));
  record('drift held with power: slip angle (deg)', sum / n); record('drift held: seconds before a spin', spunAt); record('drift held: opposite lock shown (deg)', lock / n);
  let straight = 5; run(10, (t) => ({ drive: t < 5 ? 1 : 0, steer: t > 1 && t < 5 ? 1 : 0, handbrake: t > 1 && t < 1.6 }), (t, o) => { if (t > 5 && (Math.abs(o.slipAngle) * DEG > 4 || Math.abs(o.yawRate) * DEG > 3)) straight = t; }, 120, rolling(80));
  record('drift, throttle lifted: straight again (s)', straight - 5);
}
{
  // At top speed a 0.15 s tap on a key must not unsettle the car.
  let worst = 0; const top = (settings.topSpeedKmh || DEFAULTS.topSpeedKmh) * 0.9;
  run(6, (t) => ({ drive: 1, steer: t > 1 && t < 1.15 ? 1 : 0 }), (t, o) => { worst = Math.max(worst, Math.abs(o.slipAngle) * DEG); }, 120, rolling(top));
  record('top speed, key tap: worst slip angle (deg)', worst);
}
{
  // Walking pace: the turning circle is the geometric one, and nothing jitters.
  const rates = []; let sim0;
  sim0 = run(20, (t, o) => ({ drive: o.velLong < 2 ? 0.3 : 0, steer: 1 }), (t, o) => { if (t > 10) rates.push(o.yawRate / Math.max(o.velLong, 0.1)); });
  const curvature = rates.reduce((s, r) => s + r, 0) / rates.length, radius = 1 / curvature, ideal = sim0.SET.wheelbase / Math.tan(sim0.CAR.steerLock);
  record('walking pace full lock: turning radius error (%)', (radius / ideal - 1) * 100);
  const yawRates = []; run(12, (t, o) => ({ drive: o.velLong < 3 ? 0.4 : 0, steer: 0.5 }), (t, o) => { if (t > 6) yawRates.push(o.yawRate * DEG); });
  let jitter = 0; for (let i = 2; i < yawRates.length; i++) jitter = Math.max(jitter, Math.abs(yawRates[i] - 2 * yawRates[i - 1] + yawRates[i - 2]));
  record('walking pace: yaw rate jitter (deg/s)', jitter);
  const crawl = []; run(12, (t, o) => ({ drive: o.velLong < 0.8 ? 0.25 : 0, steer: 0.5 }), (t, o) => { if (t > 6) crawl.push(o.yawRate * DEG); });
  let crawlJitter = 0; for (let i = 2; i < crawl.length; i++) crawlJitter = Math.max(crawlJitter, Math.abs(crawl[i] - 2 * crawl[i - 1] + crawl[i - 2]));
  record('crawl 3 km/h: yaw rate jitter (deg/s)', crawlJitter);
  // Stop on the handbrake (the brake key would select reverse once stopped), then let go of everything.
  let residual = 0; run(14, (t) => ({ drive: t < 2 ? 1 : 0, steer: 0.3, handbrake: t > 2 && t < 11 }), (t, o) => { if (t > 12) residual = Math.max(residual, o.speed + Math.abs(o.yawRate)); });
  record('at rest after a stop: residual speed (m/s)', residual);
}
{
  let top = 0, yaw = 0;
  run(12, (t) => ({ drive: -1, steer: t > 6 ? 1 : 0 }), (t, o) => { top = Math.max(top, -o.velLong * KMH); yaw = o.yaw * DEG; });
  record('reverse: top speed (km/h)', top); record('reverse with left key: heading turns (deg)', yaw);
  let stopped = NaN; run(12, (t) => ({ drive: t < 5 ? -1 : 1 }), (t, o) => { if (t > 5 && Number.isNaN(stopped) && o.velLong >= 0) stopped = t - 5; });
  record('forward key while reversing: stops within (s)', stopped);
}
{
  const a = launch(120), b = launch(240);
  record('240 Hz against 120 Hz: 0-100 difference (%)', (b.t100 / a.t100 - 1) * 100);
  const s1 = skidpad(120, 120), s2 = skidpad(120, 240), s3 = skidpad(120, 60);
  record('240 Hz against 120 Hz: skidpad difference (%)', (s2.g / s1.g - 1) * 100);
  record('60 Hz against 120 Hz: skidpad difference (%)', (s3.g / s1.g - 1) * 100);
}
{
  // Fuzz: random keys held for random times. Everything stays finite, the speed stays under the top speed.
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let keys = { drive: 0, steer: 0, handbrake: false }, until = 0, ok = 1;
  const top = (settings.topSpeedKmh || DEFAULTS.topSpeedKmh) / KMH * 1.06;
  run(120, (t) => { if (t >= until) { keys = { drive: [-1, 0, 1, 1][Math.floor(rnd() * 4)], steer: [-1, 0, 1][Math.floor(rnd() * 3)], handbrake: rnd() < 0.15 }; until = t + 0.1 + rnd() * 2; } return keys; },
    (t, o) => { for (const v of [o.x, o.y, o.yaw, o.speed, o.yawRate, o.roll, o.pitch, o.steer, o.rpm]) if (!Number.isFinite(v)) ok = 0; if (o.speed > top || Math.abs(o.yawRate) > 6) ok = 0; });
  record('random keys 120 s: finite and bounded', ok);
}

// --- Report ---------------------------------------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
if (flag('json')) console.log(JSON.stringify(Object.fromEntries(results.map((r) => [r.name, Number.isFinite(r.got) ? +r.got.toFixed(3) : null]))));
else {
  for (const r of results) if (!flag('quiet') || !r.ok) console.log((r.ok ? 'ok   ' : 'FAIL ') + r.name.padEnd(62) + String(Number.isFinite(r.got) ? +r.got.toFixed(2) : r.got).padStart(8) + '   [' + r.range[0] + ' .. ' + +r.range[1].toFixed(1) + ']');
  console.log((failed.length ? 'FAIL ' : 'ok   ') + (results.length - failed.length) + ' / ' + results.length + ' manoeuvres in range' + (mutate ? '  (mutation: ' + mutate + ')' : ''));
}
process.exit(failed.length ? 1 : 0);
