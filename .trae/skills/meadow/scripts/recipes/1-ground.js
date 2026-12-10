// run_code 1 of 4: the ground. Paste as is. After it, the result must say 'Scene now has' one more object than
// before: if not, the bridge edited another open file.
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
function meadowGroundMesh(half = 11000, nseg = 240) {
  const V = [], I = [], C = nseg + 1;
  for (let j = 0; j <= nseg; j++) for (let i = 0; i <= nseg; i++) {
    const x = -half + (2 * half * i) / nseg, z = -half + (2 * half * j) / nseg;
    V.push(x, meadowHillY(x, z), z);
  }
  for (let j = 0; j < nseg; j++) for (let i = 0; i < nseg; i++) { const a = j * C + i; I.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
  return { V, I };
}
const G = meadowGroundMesh();
customMesh({ vertices: G.V, indices: G.I });
position({ x: 0, y: 0, z: 0 });
rename('Meadow Ground');
color('#5d7a3e');
shading({ category: 'physical', roughness: 0.95, metalness: 0 });
