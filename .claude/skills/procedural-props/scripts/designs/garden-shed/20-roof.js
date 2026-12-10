// The roof slabs, the ridge board, the fascia boards, the gutter and a downpipe with a swan-neck bend.
function roof() {
  const slabs = mk(), ridge = mk(), fascia = mk(), zinc = mk(), W = B.W, D = B.D, R = ROOF, a = rad(R.pitch);
  gable(slabs, W, D, R.pitch, R.over, R.t, p => [p[0] - W / 2, B.base + B.H + p[1], p[2]]);
  beam(ridge, [0, B.base + B.H + R.rise + R.t / Math.cos(a), 0], [W / 2 + R.over, 0.03, 0.05]);
  for (const s of [-1, 1]) beam(fascia, [0, R.eaveY - 0.06, s * (D / 2 + R.over + 0.012)], [W / 2 + R.over, 0.07, 0.012]);
  const gy = R.eaveY - 0.1, gz = D / 2 + R.over + 0.07, px = W / 2 + 0.14;
  tube(zinc, [[-W / 2 - R.over, gy, gz], [W / 2 + R.over, gy, gz]], 0.045, 12);
  // the downpipe leaves the gutter, swings back outside the corner trim (x past it), then in to the side wall
  const wx = W / 2 + 0.035, wz = D / 2 - 0.12;
  const pipe = catmull([[px, gy, gz], [px, gy - 0.2, gz], [px, gy - 0.5, wz], [wx, gy - 0.8, wz], [wx, 0.4, wz], [wx + 0.15, 0.22, wz]], 8);
  expect(bendRadius(pipe) >= 2.6 * 0.03, 'the downpipe bends tighter than 2.6 radii: ' + bendRadius(pipe).toFixed(3) + ' m');
  tube(zinc, pipe, 0.03, 10);
  for (const y of [0.7, 1.4]) box(zinc, [W / 2 + 0.017, y, wz], [0.017, 0.012, 0.012]); // clips to the wall
  emit('Roof', 'Roof', slabs, null, 'Roof');
  emit('Ridge', 'Roof', ridge, null, 'Roof');
  emit('Fascia', 'Trim', fascia, null, 'Roof');
  emit('Gutter', 'Zinc', zinc, null, 'Roof');
}
roof();
