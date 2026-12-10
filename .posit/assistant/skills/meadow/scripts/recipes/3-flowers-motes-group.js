// run_code 3 of 4: the flowers (heads + stems, 2 sets), the motes, and the group. Paste as is (MEADOW_MOTES.n: 300).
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
function floraHeads(groups, group) {
  const V = [], UV = [], I = [];
  for (let id = 0; id < groups * group; id++) {
    const h = V.length / 3;
    V.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); UV.push(id + 0.25, 2, id + 0.75, 2, id + 0.75, 3, id + 0.25, 3);
    I.push(h, h + 1, h + 2, h, h + 2, h + 3);
  }
  V[0] = -FLORA_BOUNDS; V[1] = -1500; V[2] = -FLORA_BOUNDS; V[3] = FLORA_BOUNDS; V[4] = 1500; V[5] = FLORA_BOUNDS;
  return { V, UV, I };
}
function meadowMotes(n) {
  const V = [], UV = [], I = [];
  for (let id = 0; id < n; id++) {
    const b = V.length / 3;
    V.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); UV.push(2 * id, 0, 2 * id + 1, 0, 2 * id + 1, 1, 2 * id, 1);
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  V[0] = -FLORA_BOUNDS; V[1] = -1500; V[2] = -FLORA_BOUNDS; V[3] = FLORA_BOUNDS; V[4] = 1500; V[5] = FLORA_BOUNDS;
  return { V, UV, I };
}
const S = floraRibbons(2450, 6, 1), H = floraHeads(2450, 6), MO = meadowMotes(300);
const PARTS = [['Flora Flower Stems ', S, 2], ['Flora Flower Heads ', H, 2]];
for (let p = 0; p < PARTS.length; p++) {
  const [name, M, copies] = PARTS[p];
  customMesh({ vertices: M.V, indices: M.I, uvs: M.UV });
  position({ x: 0, y: 0, z: 0 }); rename(name + '1'); shading({ side: 'double' }); hide();
  for (let n = 2; n <= copies; n++) { select(name + '1'); duplicate(); rename(name + n); position({ x: 0, y: 0, z: 0 }); }
}
customMesh({ vertices: MO.V, indices: MO.I, uvs: MO.UV });
position({ x: 0, y: 0, z: 0 }); rename('Meadow Motes'); shading({ side: 'double' }); shadows(false); hide();
select(o => o.name.startsWith('Flora ') || o.name === 'Meadow Motes');
group();
rename('Meadow Flora');
