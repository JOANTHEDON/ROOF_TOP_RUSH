// run_code body: one far card per H.cards entry, centred on the camera so a yaw turns it about the eye, plus an
// image slot ('Tex <name>') per card in the 'Texture Slots' group. The user drops each image on its slot plane.
if (select((o) => o.name === 'Horizon ' + H.cards[0].name).length) throw new Error('Horizon cards already present.');
const E = CAM.eye;
for (let n = 0; n < H.cards.length; n++) {
  const c = H.cards[n];
  const vertices = [], uvs = [], indices = [];
  for (let i = 0; i <= c.segments; i++) {
    const f = i / c.segments;
    let x, z;
    if (c.arc) { // left to right as seen from the camera: the first column is at the largest yaw
      const a = (c.yaw + c.need - 2 * c.need * f) / DEG;
      x = -Math.sin(a) * c.distance; z = -Math.cos(a) * c.distance;
    } else {
      const a = c.yaw / DEG, w = c.length * (f - 0.5);
      x = -Math.sin(a) * c.distance + Math.cos(a) * w; z = -Math.cos(a) * c.distance - Math.sin(a) * w;
    }
    vertices.push(x, E[1] + c.low, z, x, E[1] + c.high, z);
    uvs.push(c.tiles * f, 0, c.tiles * f, 1);
    if (i) { const a = 2 * i - 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  customMesh({ vertices, uvs, indices });
  rename('Horizon ' + c.name);
  position({ x: E[0], y: 0, z: E[2] });
  color(c.kind === 'sky' ? c.sky : c.far);
  shading({ category: 'lambert' });
  shadows({ cast: false, receive: false });
}
textureSlots(H.cards.map((c) => c.slot), [E[0], -400, E[2] - 60]); // under the ground
report({ cards: H.cards.map((c) => c.name + ': ' + c.tiles + ' tile(s), ' + (c.arc ? 'arc' : 'flat')) });
