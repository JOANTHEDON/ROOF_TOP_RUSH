// A wall lamp between the door and the window: a back plate, an arm, a turned lantern with a lit glass.
function lamp() {
  const iron = mk(), lit = mk(), y = 1.75, z0 = B.D / 2;
  const wx = -0.05, top = B.base + y;
  box(iron, [wx, top, z0 + 0.008], [0.05, 0.08, 0.008]);
  tube(iron, [[wx, top + 0.03, z0 + 0.016], [wx, top + 0.05, z0 + 0.12], [wx, top + 0.02, z0 + 0.2]], 0.01, 8);
  const T = axisY([wx, top - 0.2, z0 + 0.2]);
  rev(iron, [[0, 0], [0, 0.05], [0.02, 0.055], [0.03, 0.045], [0.03, 0]], 12, T);                 // the base
  rev(iron, [[0.15, 0], [0.15, 0.07], [0.2, 0.02], [0.215, 0.01], [0.22, 0]], 12, T);               // the hood
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) * Math.PI / 2; rod(iron, T([0.04 * Math.cos(a), 0.03, 0.04 * Math.sin(a)]), T([0.04 * Math.cos(a), 0.15, 0.04 * Math.sin(a)]), 0.005, 6); }
  rev(lit, [[0.03, 0], [0.03, 0.036], [0.15, 0.036], [0.15, 0]], 12, T);                          // the lit glass between the posts
  emit('Lamp', 'Iron', iron, null, 'Lamp');
  emit('Lamp glass', 'Lamp', lit, null, 'Lamp');
}
lamp();
