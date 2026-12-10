// Five seat slats on the rails, three back slats on the uprights, a carriage-bolt head over each crossing.
function slats() {
  const seat = mk(), back = mk(), bolts = mk(), S = BEN.slat, L = BEN.len / 2, top = BEN.bar + S.t / 2;
  const head = mk(); rev(head, [[0, 0], [0, 0.009], [0.003, 0.008, 1], [0.005, 0.005, 1], [0.006, 0, 1]], 10);
  const railY = z => SEAT_RAIL[0][1] + (z - SEAT_RAIL[0][0]) / (SEAT_RAIL[1][0] - SEAT_RAIL[0][0]) * (SEAT_RAIL[1][1] - SEAT_RAIL[0][1]);
  for (let k = 0; k < 5; k++) {
    const z = 0.2 - k * 0.095, y = railY(z) + top;
    beam(seat, [0, y, z], [L, S.t / 2, S.w / 2 - 0.004]);
    for (const sx of [-1, 1]) copyAt(bolts, head, p => [p[0] + sx * BEN.endX, p[1] + y + S.t / 2, p[2] + z]);
  }
  const a = [0, UPRIGHT[0][1], UPRIGHT[0][0]], b = [0, UPRIGHT[1][1], UPRIGHT[1][0]], d = vnorm(vsub(b, a)), n = vcross([1, 0, 0], d);
  for (const t of [0.42, 0.66, 0.9]) {
    const c = vadd(lerp3(a, b, t), n, top);
    obox(back, c, [1, 0, 0], d, n, [L, S.w / 2 - 0.004, S.t / 2]);
    for (const sx of [-1, 1]) { const h = mk(); copyAt(h, head, p => p); copyAt(bolts, h, chain(along([0, 0, 0], n), p => [p[0] + sx * BEN.endX + c[0], p[1] + c[1] + n[1] * S.t / 2, p[2] + c[2] + n[2] * S.t / 2])); }
  }
  emit('Seat slats', 'Wood', seat, null, 'Bench');
  emit('Back slats', 'Wood', back, null, 'Bench');
  emit('Bolts', 'Iron', bolts, null, 'Bench');
}
slats();
