// Node check of a built block (build_block.py output) against a mock bridge: load check, units, mutation cases
// (a missing animal, a missing bone, wrong units must each raise the banner) and sane patches while it moves.
// node test_driver.js block.js rig.json [unitsPerMetreInTheGlb=259.3]
const fs = require('fs');
const block = fs.readFileSync(process.argv[2], 'utf8'), RIG = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const uGlb = +(process.argv[4] || 259.3);
const names = [...block.matchAll(/name: '([^']+)', bone: '([^']+)'/g)].map((m) => [m[1], m[2]]);
async function run(mut) {
  const objs = {}, sent = [], logs = [];
  names.forEach(([n, pre], i) => {
    if (mut === 'noanimal' && i === names.length - 1) return;
    objs[n] = { id: n, position: { x: 0, y: 0, z: 0 } };
    for (const b of RIG.bones) {
      if (mut === 'nobone' && b.name === 'TibiaL') continue;
      const h = RIG.joints[b.head], p = b.parent ? RIG.joints[RIG.bones.find((x) => x.name === b.parent).head] : [0, 0, 0];
      const k = mut === 'units' && b.name === 'FemurL' ? uGlb * 1.1 : uGlb;
      objs[pre + b.name] = { id: pre + b.name, position: { x: (h[0] - p[0]) * k, y: (h[1] - p[1]) * k, z: (h[2] - p[2]) * k } };
    }
  });
  const spline = { findObjectByName: async (n) => objs[n] || null, updateObject: (id, p) => sent.push([id, p]) };
  const els = {}; const document = { getElementById: (i) => els[i] || null, createElement: () => ({ style: {} }), body: { appendChild: (e) => { els.alert = e; } } };
  const window = { GAIT_LAB: true };
  const f = new Function('spline', 'document', 'beacon', 'GAIT_UNIT', 'window', 'return (async () => {\n' + block + '\n return { gaitRt, gaitStep }; })();');
  const { gaitRt, gaitStep } = await f(spline, document, (t) => logs.push(t), 50, window);
  // a group carrying the animals side by side: speeds up to 9 m/s, then turns at 0.3 rad/s (moves along its heading)
  let x = 0, z = 0, v = 0, yaw = 0;
  for (let i = 0; i < 60 * 14; i++) {
    v = Math.min(9 * 50, v + 2 * 50 / 60); yaw += i > 500 ? 0.3 / 60 : 0; x += Math.cos(yaw) * v / 60; z -= Math.sin(yaw) * v / 60;
    gaitStep(1 / 60, (d) => { const lz = names.findIndex((n) => n[0] === d.name) * 40 - 20; return { local: { x: 0, y: 0, z: lz, yaw: 0 }, world: { x: x + lz * Math.sin(yaw), z: z + lz * Math.cos(yaw), yaw } }; });
  }
  const bad = sent.filter(([, p]) => /NaN|null/.test(JSON.stringify(p)));
  const slips = logs.filter((l) => / slip /.test(l)).map((l) => +l.match(/slip ([\d.]+)/)[1]);
  return { ok: gaitRt.ok, problems: gaitRt.problems, banner: !!els.alert, patches: sent.length, badPatches: bad.length, maxSlipMm: Math.max(0, ...slips), lines: logs.filter((l) => /integrity|ok,|gallop/.test(l)).slice(0, 3) };
}
(async () => {
  const base = await run(null); console.log('normal', JSON.stringify(base));
  let fail = !base.ok || base.badPatches || base.banner || base.maxSlipMm > 1;
  for (const m of ['noanimal', 'nobone', 'units']) { const r = await run(m); console.log(m, JSON.stringify({ ok: r.ok, banner: r.banner, problems: r.problems })); if (r.ok || !r.banner) fail = true; }
  console.log(fail ? 'FAIL' : 'PASS'); process.exit(fail ? 1 : 0);
})();
