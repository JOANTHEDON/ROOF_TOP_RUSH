// Scene builders for the meadow, to paste into Spline's run_code (one step per call) and to require from Node
// (scripts/check_meadow.mjs compares them with the document).
//
// What a flora vertex carries in its uv (the document's shaders read exactly this):
//   grass ribbons ('Flora Grass N', 'Flora Far Grass N', 'Flora Horizon Grass N'):
//       uv.x = blade number + 0.25 (left edge) / 0.75 (right edge), uv.y = 0 (root) .. 1 (tip); `seg` segments a blade
//   flower stems ('Flora Flower Stems N'): the same, one segment a flower
//   flower heads ('Flora Flower Heads N'): a quad a flower, uv.x = flower number + 0.25 / 0.75, uv.y = 2 / 3
// A heads mesh and a stems mesh with the same N hold the SAME flowers (same count, same numbering).
//
// Every vertex sits at the origin except the first two, which spread the bounding box over the whole world: the shader
// places every plant, but the renderer culls a mesh by its geometry's bounds, and a zero-size box at the origin
// disappears as soon as the origin leaves the view.

// ---- the ground: keep meadowNum and meadowHill identical to references/meadow-document.html (the offline check
// compares them). meadowHill is written with node-style methods so the document runs the same code as TSL.
function meadowNum(v) {
  const n = (a) => (typeof a === 'number' ? a : a.v), W = meadowNum;
  return { v, add: (a) => W(v + n(a)), sub: (a) => W(v - n(a)), mul: (a) => W(v * n(a)), div: (a) => W(v / n(a)),
    sin: () => W(Math.sin(v)), cos: () => W(Math.cos(v)), exp: () => W(Math.exp(v)), sqrt: () => W(Math.sqrt(v)), abs: () => W(Math.abs(v)) };
}
function meadowHill(x, z) {
  const bump = (cx, cz, s, a) => { const dx = x.sub(cx), dz = z.sub(cz); return dx.mul(dx).add(dz.mul(dz)).div(-s * s).exp().mul(a); };
  return x.mul(0.00042).add(0.7).sin().mul(z.mul(0.00037).sub(0.4).cos()).mul(200)
    .add(x.mul(0.6).add(z.mul(0.8)).mul(0.00071).add(1.9).sin().mul(120))
    .add(x.mul(-0.7).add(z.mul(0.5)).mul(0.0013).add(0.3).sin().mul(60))
    .add(bump(2600, -1400, 1400, 180)).add(bump(-2300, 2600, 1200, -140)).add(440);
}
const meadowHillY = (x, z) => meadowHill(meadowNum(x), meadowNum(z)).v;
// a heightfield of meadowHill, `half` wide each way, nseg x nseg quads ((nseg + 1)^2 vertices: 240 -> 58 081, under 60 000).
// Keep half / nseg equal to the document's MEADOW_GROUND: in an infinite world the shader shifts this grid by whole cells.
function meadowGroundMesh(half = 11000, nseg = 240) {
  const V = [], I = [], C = nseg + 1;
  for (let j = 0; j <= nseg; j++) for (let i = 0; i <= nseg; i++) {
    const x = -half + (2 * half * i) / nseg, z = -half + (2 * half * j) / nseg;
    V.push(x, meadowHillY(x, z), z);
  }
  for (let j = 0; j < nseg; j++) for (let i = 0; i < nseg; i++) { const a = j * C + i; I.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
  return { V, I };
}
const FLORA_BOUNDS = 15000; // half the world the flora bounding boxes cover (wider than the ground)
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
// the motes: one quad a mote, uv.x = corner (0 / 1) + 2 x the mote's number, uv.y = 0 / 1 (n = the document's MEADOW_MOTES.n)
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
// The meshes, each at most 60 000 vertices (the counts must match the document's FLORA_BLADES / FLORA_FAR.blades /
// FLORA_HORIZON.blades / FLORA_GROUP):
const FLORA_MESHES = {
  near: () => floraRibbons(740, 10, 3), // 740 tufts of 10 three-segment blades: 59 200 vertices
  far: () => floraRibbons(3700, 4, 1), // 3 700 tufts of 4 blades: 59 200
  horizon: () => floraRibbons(7400, 2, 1), // 7 400 tufts of 2 blades: 59 200
  stems: () => floraRibbons(2450, 6, 1), // 2 450 groups of 6 flowers: 58 800
  heads: () => floraHeads(2450, 6), // the same flowers: 58 800
};

// ======================================== run_code recipes ========================================
// The scene is built by the four ready-to-paste calls in recipes/ (1-ground, 2-grass, 3-flowers-motes-group,
// 4-camera-sun). They carry copies of the functions above: keep them identical (check_meadow.mjs runs the recipes
// against a stand-in DSL and compares what they build with these functions and the document).

if (typeof module !== 'undefined') module.exports = { meadowMotes, meadowHill, meadowNum, meadowHillY, meadowGroundMesh, floraRibbons, floraHeads, FLORA_MESHES, FLORA_BOUNDS };
