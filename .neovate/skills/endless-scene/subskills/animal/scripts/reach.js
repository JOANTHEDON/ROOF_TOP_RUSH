// Probe: for each leg, the range of toe x (on the ground, horse frame) where the leg reaches its locked hoof.
const fs = require('fs'); const { makeGait } = require('./gait.js'), { GAITS } = require('./gaits.js');
const RIG = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const HG = makeGait(RIG, GAITS);
for (const k of ['LF', 'RF', 'LH', 'RH']) {
  const ok = [];
  for (let x = -1.6; x <= 1.8; x += 0.02) {
    const st = HG.state(), W = { x: 0, z: 0, yaw: 0 }; HG.update(st, 1 / 60, W);
    const Q = st.legs[k]; Q.lock = [x, 0, HG.LEGS[k].toe0[2]]; Q.stance = true; st.drop = 0;
    for (let i = 0; i < 3; i++) HG.pose(st, W); // pose with the lock (no clock step: nothing lifts)
    const Q2 = st.legs[k]; if (Q2.reach <= 1) ok.push(+x.toFixed(2));
  }
  const rest = HG.LEGS[k].toe0[0];
  console.log(k, 'rest toe x', rest.toFixed(3), 'reachable toe x', ok.length ? ok[0] + ' .. ' + ok[ok.length - 1] : 'none', ok.length ? 'centre ' + ((ok[0] + ok[ok.length - 1]) / 2).toFixed(2) + ' width ' + (ok[ok.length - 1] - ok[0]).toFixed(2) : '');
}
