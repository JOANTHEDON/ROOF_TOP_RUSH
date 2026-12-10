// The plinth, the four walls with their openings, the gable triangles, the corner trims and the step.
function shell() {
  const plinth = mk(), walls = mk(), trims = mk(), W = B.W, D = B.D, t = B.t;
  beam(plinth, [0, B.base / 2, 0], [W / 2 + 0.05, B.base / 2, D / 2 + 0.05]);
  box(plinth, [-0.5 + 0.0, 0.06, D / 2 + 0.05 + 0.22], [0.5, 0.06, 0.22]); // the step in front of the door
  wall(walls, W, B.H, t, [DOOR, WIN_FRONT], FRONT);
  wall(walls, W, B.H, t, [], BACK);
  wall(walls, D - 2 * t, B.H, t, [WIN_SIDE], RIGHT);
  wall(walls, D - 2 * t, B.H, t, [], LEFT);
  const tri = [[0, 0], [D, 0], [D / 2, ROOF.rise]];
  prism(walls, tri, t, p => [W / 2 - t / 2 + p[2], B.base + B.H + p[1], D / 2 - p[0]]);
  prism(walls, tri, t, p => [-W / 2 + t / 2 - p[2], B.base + B.H + p[1], -D / 2 + p[0]]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(trims, [sx * (W / 2 + 0.04), B.base + (B.H - 0.055) / 2, sz * (D / 2 + 0.04)], [0.045, (B.H - 0.055) / 2, 0.045]); // stops under the eaves
  emit('Plinth', 'Concrete', plinth, null, 'Shell');
  emit('Walls', 'Timber', walls, null, 'Shell');
  emit('Corner trims', 'Trim', trims, null, 'Shell');
}
shell();
