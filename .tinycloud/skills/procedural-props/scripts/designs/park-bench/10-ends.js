// The cast ends: capsules for each member, smooth-unioned (fillets at every joint), flattened to the casting's
// thickness, with round feet. Meshed once at 6 mm, the second end is the same mesh copied by a map.
function endF(x, y, z) {
  let d = 1e9;
  for (const m of MEMBERS) d = smin(d, capsule(x, y, z, [0, m[0][1], m[0][0]], [0, m[1][1], m[1][0]], BEN.bar), 0.02);
  for (const fz of [0.20, -0.22]) d = smin(d, cyl(L2(x, z - fz), y, 0.035, 0, 0.025, 0.006), 0.015);
  return smax(d, Math.abs(x) - BEN.endT / 2, 0.006);
}
function ends() {
  const one = mk(), both = mk();
  sdf(one, endF, [-0.03, -0.02, -0.33], [0.03, 0.86, 0.29], 0.006);
  copyAt(both, one, p => [p[0] - BEN.endX, p[1], p[2]]);
  copyAt(both, one, p => [p[0] + BEN.endX, p[1], p[2]]);
  emit('Ends', 'Iron', both, null, 'Bench', { decimate: 0.3, below: true }); // the feet's fillet dips 5 mm under the ground
}
ends();
