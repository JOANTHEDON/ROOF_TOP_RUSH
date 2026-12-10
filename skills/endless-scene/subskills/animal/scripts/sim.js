// Offline check of the gait solver: drives one horse along a test route (stand, walk, trot, gallop, a turn at the
// gallop, stop) at 60 Hz and measures what Play will show: hoof slip while on the ground (drawn toe vs its world lock),
// reach misses, forced lifts, stride vs distance, and FK == IK. Dumps poses for the Blender bench.
// node sim.js rig.json [poses.json] [--fail-slip=0.01]
const fs = require('fs'), path = require('path');
const { makeGait } = require('./gait.js'), { GAITS } = require('./gaits.js');
const RIG = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
const failSlip = +((process.argv.find((a) => a.startsWith('--fail-slip=')) || '=0.01').split('=')[1]);
const HG = makeGait(RIG, GAITS), st = HG.state();
const dt = 1 / 60;
// route: [duration s, target speed m/s, yaw rate rad/s]
// route: [duration s, target speed m/s, yaw rate rad/s, crab rad]; crab = the body carried sideways of its heading, as a
// hitched animal is when its pole or shaft swings (a coach turning: up to 75 degrees at a walk with full lock)
const ROUTE = [[1.5, 0, 0], [5, 1.5, 0], [5, 3.8, 0], [6, 9, 0], [3, 9, 0.35], [3, 11, 0], [4, 4, -0.2], [3, 1.5, 0, 0.9], [3, 4, 0.3, 0.45], [5, 0, 0], [3, 0, 0]];
const W = { x: 0, z: 0, yaw: 0 }; let v = 0, t = 0;
const legStats = {}; for (const k in HG.LEGS) legStats[k] = { slip: 0, lands: [], lastStance: true };
const seg = []; let reachMax = 0, needFrames = 0, fkErr = 0, dropMax = 0;
// shake: the largest frame-to-frame second difference of the trunk height and the head's pitch (gait changes included)
const hist = []; let shakeY = 0, shakeNod = 0, shakeAt = '';
const dumps = {}; const want = { walk: [5.0, 1 / 0.84], trot: [10.5, 1 / 1.40], gallop: [16.5, 1 / 1.95], stand: [40.0, 0.15] };
for (const [dur, vt, yr, crab = 0] of ROUTE) {
  const rec = { vt, yr, gaits: {}, f: 0, S: 0, n: 0 };
  for (let k = 0; k < Math.round(dur / dt); k++) {
    v += Math.max(-4, Math.min(3.6, (vt - v) * 2)) * dt; // the coach's own accel / brake limits
    W.yaw += yr * dt; W.x += Math.cos(W.yaw + crab) * v * dt; W.z -= Math.sin(W.yaw + crab) * v * dt; t += dt;
    const o = HG.update(st, dt, { ...W });
    rec.gaits[st.gait] = (rec.gaits[st.gait] || 0) + 1; rec.f += st.f; rec.S += st.S; rec.n++;
    dropMax = Math.max(dropMax, st.drop);
    hist.push([o.root[1], Math.atan2(o.D.Head[1][0], o.D.Head[0][0]) * 180 / Math.PI]);
    if (hist.length > 2) { const [a2, a1, a0] = hist.slice(-3), dy = Math.abs(a0[0] - 2 * a1[0] + a2[0]), dn = Math.abs(a0[1] - 2 * a1[1] + a2[1]); if (dy > shakeY) { shakeY = dy; shakeAt = t.toFixed(2) + ' ' + st.gait; } shakeNod = Math.max(shakeNod, dn); }
    const fk = HG.fkHeads(o);
    for (const kk in HG.LEGS) {
      const Q = st.legs[kk], L = legStats[kk];
      const drawn = HG.toWorld(W, fk.toes[kk]);
      fkErr = Math.max(fkErr, Math.hypot(...o.pts[kk].toe.map((x, i) => x - fk.toes[kk][i])));
      reachMax = Math.max(reachMax, Q.reach);
      if (Q.stance && L.lastStance) { const s = Math.hypot(drawn[0] - Q.lock[0], drawn[1] - Q.lock[1], drawn[2] - Q.lock[2]); if (s > L.slip) { L.slip = s; L.slipAt = t.toFixed(2) + ' ' + st.gait; } }
      if (Q.stance && !L.lastStance) L.lands.push([t, Q.lock.slice(), st.gait, st.S]);
      L.lastStance = Q.stance;
    }
    if (st.drop > 0.001) needFrames++;
    for (const g in want) if (!dumps[g] && t >= want[g][0]) dumps[g] = { t0: t, frames: [] };
    for (const g in dumps) { const d = dumps[g]; if (d.frames.length < 8 && t >= d.t0 + d.frames.length * (want[g][1] || 0.25) / 8) d.frames.push({ t: +t.toFixed(3), gait: st.gait, D: o.D, root: o.root, v: st.v }); }
  }
  seg.push(rec);
}
console.log('segments (target v, yaw rate -> gait frames, mean cadence Hz, mean stride m):');
for (const r of seg) console.log(`  v ${r.vt} yr ${r.yr}: ${JSON.stringify(r.gaits)} f ${(r.f / r.n).toFixed(2)} S ${(r.S / r.n).toFixed(2)}`);
let worst = 0;
for (const k in legStats) {
  const L = legStats[k]; worst = Math.max(worst, L.slip);
  // stride check: distance between consecutive landings of the same hoof, against the stride the clock asked for
  const errs = [];
  for (let i = 1; i < L.lands.length; i++) { const [t0, p0] = L.lands[i - 1], [t1, p1, g, S] = L.lands[i]; if (g === L.lands[i - 1][2] && S > 0.5) errs.push(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / S - 1); }
  const mean = errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : 0;
  console.log(`  ${k}: max slip ${(L.slip * 1000).toFixed(2)} mm (${L.slipAt || '-'}), ${L.lands.length} landings, landing spacing / stride - 1: mean ${(mean * 100).toFixed(1)} %`);
}
console.log(`steps ${st.stats.steps}, forced lifts ${st.stats.forced}, reach max ${reachMax.toFixed(3)}, frames with trunk lowered ${needFrames}, drop max ${(dropMax * 100).toFixed(1)} cm, FK vs IK toe ${(fkErr * 1000).toFixed(3)} mm`);
console.log('forced lifts by gait/leg', JSON.stringify(st.stats.forcedBy || {}));
console.log(`shake: trunk ${(shakeY * 1000).toFixed(2)} mm per frame^2 (${shakeAt}), head ${shakeNod.toFixed(3)} deg per frame^2 (limits 10 mm, 3 deg)`);
if (out) fs.writeFileSync(out, JSON.stringify(dumps));
if (worst > failSlip || fkErr > 1e-4 || shakeY > 0.01 || shakeNod > 3) { console.log('FAIL: slip ' + (worst * 1000).toFixed(1) + ' mm, FK mismatch or shake'); process.exit(1); }
console.log('PASS');
