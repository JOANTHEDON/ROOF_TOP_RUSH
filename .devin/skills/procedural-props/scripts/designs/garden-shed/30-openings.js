// The door (planks, ledges and a Z brace, strap hinges, a latch) on its hinge, so it can swing; the windows set in
// their reveals: frame, glazing bars, glass, a sill that sticks out past the wall.
function windowIn(frame, glass, o, T) {
  const f = 0.05, d = 0.06, x0 = o.x0, x1 = o.x1, y0 = o.y0, y1 = o.y1, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  const at = (c, h) => beam(frame, c, h, T);
  at([xm, y1 - f / 2, 0], [(x1 - x0) / 2, f / 2, d / 2]); at([xm, y0 + f / 2, 0], [(x1 - x0) / 2, f / 2, d / 2]);
  at([x0 + f / 2, ym, 0], [f / 2, (y1 - y0) / 2 - f, d / 2]); at([x1 - f / 2, ym, 0], [f / 2, (y1 - y0) / 2 - f, d / 2]);
  at([xm, ym, 0.005], [0.012, (y1 - y0) / 2 - f, 0.015]); at([xm, ym, 0.005], [(x1 - x0) / 2 - f, 0.012, 0.015]);
  beam(frame, [xm, y0 - 0.02, B.t / 2], [(x1 - x0) / 2 + 0.05, 0.02, B.t / 2 + 0.05], T); // the sill
  box(glass, [xm, ym, -0.005], [(x1 - x0) / 2 - f + 0.004, (y1 - y0) / 2 - f + 0.004, 0.003], T);
}
function openings() {
  const door = mk(), iron = mk(), frame = mk(), glass = mk(), g = 0.004, o = DOOR, dw = o.x1 - o.x0 - 2 * g, dh = o.y1 - o.y0 - 0.01;
  // the door in front-wall coordinates, its hinge on the left edge, in the middle of the wall's thickness
  for (let k = 0; k < 4; k++) beam(door, [o.x0 + g + dw * (k + 0.5) / 4, 0.01 + dh / 2, 0], [dw / 8 - 0.002, dh / 2, 0.016], FRONT);
  for (const y of [0.25, dh - 0.25]) beam(door, [o.x0 + g + dw / 2, y, 0.03], [dw / 2 - 0.02, 0.05, 0.014], FRONT);
  const up = vnorm([dw - 0.08, dh - 0.6, 0]);
  obox(door, FRONT([o.x0 + g + dw / 2, dh / 2, 0.03]), up, [0, 0, 1], vcross(up, [0, 0, 1]), [Math.hypot(dw - 0.08, dh - 0.6) / 2 - 0.02, 0.012, 0.045]);
  for (const y of [0.25, dh - 0.25]) box(iron, [o.x0 + 0.2, y, 0.05], [0.18, 0.018, 0.004], FRONT);   // strap hinges
  box(iron, [o.x1 - 0.1, 1.0, 0.05], [0.03, 0.06, 0.004], FRONT);                                    // latch plate
  rod(iron, FRONT([o.x1 - 0.1, 1.0, 0.054]), FRONT([o.x1 - 0.1, 1.0, 0.1]), 0.009, 8);                 // knob stem
  windowIn(frame, glass, WIN_FRONT, FRONT);
  windowIn(frame, glass, WIN_SIDE, RIGHT);
  emit('Door', 'Timber', door, FRONT([o.x0, 0, 0]), 'Door');
  emit('Door ironwork', 'Iron', iron, FRONT([o.x0, 0, 0]), 'Door');
  emit('Window frames', 'Trim', frame, null, 'Windows');
  emit('Window glass', 'Glass', glass, null, 'Windows');
}
openings();
