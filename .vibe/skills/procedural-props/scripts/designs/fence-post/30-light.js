// The light post's extras (every few posts): a mast out of the collar's cap, a filleted lamp housing (SDF, a throat
// flowing into the mast, a hood lip over the lens) and the red lens dome.
function housingF(x, y, z) {
  const q = L2(x, z);
  let d = cyl(q, y, 0.036, 3.065, 3.150, 0.009);
  d = smin(d, cyl(q, y, FK.mastR + 0.002, 3.0, 3.08, 0.002), 0.014);
  const lip = Math.max(cyl(q, y, 0.041, 3.146, 3.165, 0.004), 0.030 - q);
  return smin(d, lip, 0.004);
}
function light() {
  const mast = mk(), housing = mk(), lens = mk(), L = FK.lens, prof = [[L.y0, 0], [L.y0, L.r], [L.y1, L.r, 1]];
  rev(mast, [[FK.mast[0], 0], [FK.mast[0], FK.mastR], [FK.mast[1], FK.mastR], [FK.mast[1], 0]], 10);
  sdf(housing, housingF, [-0.056, 2.99, -0.056], [0.056, 3.18, 0.056], 0.004);
  for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; prof.push([L.y1 + L.r * Math.sin(a), L.r * Math.cos(a), 1]); }
  rev(lens, prof, 16);
  emit('Mast', 'Steel', mast, null, 'Light');
  emit('Housing', 'Steel', housing, null, 'Light', { decimate: 0.08 });
  emit('Lens', 'Lens', lens, null, 'Light');
}
light();
