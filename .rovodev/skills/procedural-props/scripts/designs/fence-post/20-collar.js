// The outrigger collar: one filleted casting (sleeve over the post top, a domed cap, two arm sockets blended in with a
// 15 mm fillet, a clamp boss). A loft or primitives cannot make the concave fillets: it is a signed distance field,
// meshed at 5 mm and decimated to about a tenth in 98-decimate.js.
function collarF(x, y, z) {
  const P = FK.pivot, q = L2(x, z);
  let d = cyl(q, y, 0.041, 2.25, 2.44, 0.010);
  d = smin(d, cyl(q, y, 0.034, 2.40, 2.468, 0.013), 0.012);
  for (let sg = -1; sg <= 1; sg += 2) { const D = armDir(sg); d = smin(d, capsule(x, y, z, P, vadd(P, D, FK.socket), 0.023), 0.015); }
  return smin(d, cyl(L2(y - 2.33, z), -x, 0.0095, 0.030, 0.053, 0.003), 0.006);
}
function collar() {
  const m = mk();
  sdf(m, collarF, [-0.075, 2.21, -0.115], [0.068, 2.535, 0.115], 0.005);
  emit('Collar', 'Steel', m, null, 'Post', { decimate: 0.08 });
}
collar();
