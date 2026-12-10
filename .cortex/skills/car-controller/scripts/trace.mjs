// Trace one scripted run of the driving model: a table of the car's state every --every seconds.
//   node trace.mjs [config.json] --kmh 80 --keys "0:d1;1:d1,s1,h;1.6:d1,s1" [--seconds 6] [--every 0.2] [--set key=value]
// keys: "time:state" entries; d<-1..1> drive, s<-1..1> steer (left positive), h handbrake; a state holds until the next.
import { readFileSync } from 'node:fs';
import { createSim } from './sim.mjs';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const file = args.find((a) => a.endsWith('.json')), settings = file ? { ...(JSON.parse(readFileSync(file, 'utf8')).sim || {}) } : {};
for (let i = 0; i < args.length; i++) if (args[i] === '--set') { const [k, v] = args[i + 1].split('='); settings[k] = Number(v); }
const plan = opt('keys', '0:d1').split(';').map((e) => { const [t, s] = e.split(':'); const k = { t: +t, drive: 0, steer: 0, handbrake: false };
  for (const p of (s || '').split(',')) { if (p[0] === 'd') k.drive = +p.slice(1); if (p[0] === 's') k.steer = +p.slice(1); if (p === 'h') k.handbrake = true; } return k; });
const sim = createSim(settings), kmh = +opt('kmh', 0), seconds = +opt('seconds', 6), every = +opt('every', 0.2), DEG = 180 / Math.PI;
if (kmh) { const v = kmh / 3.6; sim.state.velLong = v; sim.state.rearWheelSpeed = v; let g = 1; while (g < sim.SET.gears && v / sim.CAR.gearSpeeds[g - 1] > 0.8) g++; sim.state.gear = g; }
console.log('    t   km/h  gear   rpm  thr  brk  steer  slip   yaw   yawRate  gLong  gLat  slideF slideR spin lock  roll pitch');
const f = (v, w, d = 1) => v.toFixed(d).padStart(w);
for (let i = 0, next = 0; i < seconds * 120; i++) {
  const t = i / 120, keys = plan.filter((k) => k.t <= t).pop() || plan[0], o = sim.step(1 / 120, keys);
  if (t >= next - 1e-9) { next += every; console.log(f(t, 5) + f(o.speed * 3.6, 7) + f(o.gear * o.direction, 5, 0) + f(o.rpm, 7, 0) + f(o.throttle, 5) + f(o.brake, 5) + f(o.steer * DEG, 7) + f(o.slipAngle * DEG, 6) + f(o.yaw * DEG, 7) + f(o.yawRate * DEG, 8) + f(o.accelLong, 7, 2) + f(o.accelLat, 6, 2) + f(o.slideFront, 7, 2) + f(o.slideRear, 7, 2) + f(o.wheelSpin, 5, 2) + f(o.locked, 4, 0) + f(o.roll * DEG, 7) + f(o.pitch * DEG, 6)); }
}
