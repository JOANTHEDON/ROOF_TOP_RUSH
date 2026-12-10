// run_code 2 of 4: the grass, every ring, copies included (8 near, 3 far, 2 horizon). Paste as is.
select('Meadow Ground'); // guard: throws in any file but the meadow's (the bridge edits the focused file)
const FLORA_BOUNDS = 15000;
function floraRibbons(count, blades, seg) {
  const V = [], UV = [], I = [];
  for (let id = 0; id < count * blades; id++) {
    const b = V.length / 3;
    for (let k = 0; k <= seg; k++) { V.push(0, 0, 0, 0, 0, 0); UV.push(id + 0.25, k / seg, id + 0.75, k / seg); }
    for (let k = 0; k < seg; k++) { const a = b + 2 * k; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  V[0] = -FLORA_BOUNDS; V[1] = -1500; V[2] = -FLORA_BOUNDS; V[3] = FLORA_BOUNDS; V[4] = 1500; V[5] = FLORA_BOUNDS;
  return { V, UV, I };
}
const RINGS = [['Flora Grass ', 740, 10, 3, 8], ['Flora Far Grass ', 3700, 4, 1, 3], ['Flora Horizon Grass ', 7400, 2, 1, 2]];
for (let r = 0; r < RINGS.length; r++) {
  const [name, count, blades, seg, copies] = RINGS[r], M = floraRibbons(count, blades, seg);
  customMesh({ vertices: M.V, indices: M.I, uvs: M.UV });
  position({ x: 0, y: 0, z: 0 }); rename(name + '1'); shading({ side: 'double' }); hide();
  for (let n = 2; n <= copies; n++) { select(name + '1'); duplicate(); rename(name + n); position({ x: 0, y: 0, z: 0 }); }
}
