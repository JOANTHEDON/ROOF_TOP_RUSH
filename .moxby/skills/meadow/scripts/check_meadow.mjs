// Offline checks of a meadow document, run before every send to Spline (no browser, no capture budget):
//   - the script parses;
//   - the ground function in the document is the one scripts/build_scene.js builds the mesh from, and the mesh
//     (linear between its vertices) stays within the plants' sink of it;
//   - the path distance the shaders use (no atan) agrees with the true distance near the path;
//   - nothing grows on the path, and the meadow is whole over most of the ground;
//   - the ground mesh settings match the builder's grid (the infinite ground shifts it by whole cells);
//   - the camera's lookAt -> Euler conversion points the camera where it should;
//   - every positionNode goes through tslPlaced (TAA, floating origin), a flower head's shadow is masked, no window
//     is centred on tsl.cameraPosition;
//   - the mesh builders match the document's blade / flower counts and stay under 60 000 vertices;
//   - with --final: no `TEMP` line is left.
// Usage: node scripts/check_meadow.mjs [path/to/document.html] [--final]     (exit code 1 on failure)
// Mutation-test it once after changing it: break one thing on purpose (MEADOW_LANE, the ground function) and see it fail.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const here = new URL('.', import.meta.url).pathname;
const B = createRequire(import.meta.url)('./build_scene.js');
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || here + '../references/meadow-document.html';
const doc = fs.readFileSync(file, 'utf8');
const src = doc.slice(doc.indexOf('<script>') + 8, doc.lastIndexOf('</script>'));
const fails = [], want = (ok, m) => { if (!ok) fails.push(m); };
try { new Function(src); } catch (e) { console.log('FAIL\nthe script does not parse: ' + e.message); process.exit(1); }
const body = src.slice(0, src.indexOf('// ---------------- Boot'));
const L = new Function('document', 'spline', body + `\nreturn { meadowHillY, meadowNum, meadowLaneDist, meadowDensity, MEADOW_WORLD, MEADOW_GROUND, MEADOW_PATH,
  meadowPathAt, MEADOW_MOTES, MEADOW_SHADOW, MEADOW_STATE, meadowShadowSnap, FLORA_TILE, FLORA_SINK, FLORA_BLADES, FLORA_FAR, FLORA_HORIZON, FLORA_GROUP, meadowLookEuler,
  meadowCell: typeof meadowCell === 'undefined' ? null : meadowCell, FLORA_CLUMP: typeof FLORA_CLUMP === 'undefined' ? null : FLORA_CLUMP,
  MEADOW_WIND: typeof MEADOW_WIND === 'undefined' ? null : MEADOW_WIND, meadowRate: typeof meadowRate === 'undefined' ? null : meadowRate,
  meadowTerrain: typeof meadowTerrain === 'undefined' ? null : meadowTerrain,
  meadowHillLap: typeof meadowHillLap === 'undefined' ? null : meadowHillLap,
  meadowKinds: typeof meadowKinds === 'undefined' ? null : meadowKinds, MEADOW_SPECIES: typeof MEADOW_SPECIES === 'undefined' ? null : MEADOW_SPECIES,
  MEADOW_DRAW: typeof MEADOW_DRAW === 'undefined' ? null : MEADOW_DRAW, MEADOW_ARCHETYPES: typeof MEADOW_ARCHETYPES === 'undefined' ? null : MEADOW_ARCHETYPES,
  MEADOW_LANE: typeof MEADOW_LANE === 'undefined' ? null : MEADOW_LANE, MEADOW_FIELDS: typeof MEADOW_FIELDS === 'undefined' ? null : MEADOW_FIELDS,
  meadowField: typeof meadowField === 'undefined' ? null : meadowField, meadowLaneBands: typeof meadowLaneBands === 'undefined' ? null : meadowLaneBands,
  FLORA_EDGE: typeof FLORA_EDGE === 'undefined' ? null : FLORA_EDGE, FLORA_AHEAD: typeof FLORA_AHEAD === 'undefined' ? null : FLORA_AHEAD };`)({ getElementById: () => null }, {});
let sd = 3; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

// the ground: the document's function against the builder's, and the mesh against the function
let fnOff = 0; for (let n = 0; n < 2000; n++) { const x = (rnd() * 2 - 1) * 1e5, z = (rnd() * 2 - 1) * 1e5; fnOff = Math.max(fnOff, Math.abs(L.meadowHillY(x, z) - B.meadowHillY(x, z))); }
want(fnOff < 1e-9, `meadowHill differs between the document and build_scene.js (by ${fnOff.toFixed(2)})`);
const step = (2 * L.MEADOW_GROUND.half) / L.MEADOW_GROUND.nseg;
let meshOff = 0;
for (let n = 0; n < 20000; n++) { // a point inside a grid cell, against the cell's triangle (the mesh is linear there)
  const x = (rnd() * 2 - 1) * 9000, z = (rnd() * 2 - 1) * 9000, i = Math.floor(x / step), j = Math.floor(z / step), u = x / step - i, v = z / step - j;
  const h = (a, b) => L.meadowHillY(a * step, b * step);
  const lin = u + v <= 1 ? h(i, j) + (h(i + 1, j) - h(i, j)) * u + (h(i, j + 1) - h(i, j)) * v : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - u) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - v);
  meshOff = Math.max(meshOff, L.meadowHillY(x, z) - lin); // plants stand on the function: they float where it rises over the mesh
}
want(meshOff < L.FLORA_SINK, `the ground mesh sags ${meshOff.toFixed(2)} under the ground function (FLORA_SINK ${L.FLORA_SINK}): plants float; refine the mesh or smooth the relief`);
const G0 = B.meadowGroundMesh(L.MEADOW_GROUND.half, 4);
want(Math.abs(G0.V[0] + L.MEADOW_GROUND.half) < 1e-9, 'the builder grid does not start at -MEADOW_GROUND.half');

// the path distance (no atan) against the true distance to a fine polyline of the path: first-order, so it is
// exact on the path and drifts by up to ~15 % at the meadow's edge (the edge then wobbles a little, which reads as natural)
const poly = []; for (let n = 0; n < 6000; n++) poly.push(L.meadowPathAt((n / 6000) * 2 * Math.PI));
let laneBad = 0, laneWorst = 0, tested = 0;
for (let n = 0; n < 6000 && tested < 1500; n++) {
  const [px, pz] = poly[Math.floor(rnd() * poly.length)], x = px + (rnd() * 2 - 1) * 700, z = pz + (rnd() * 2 - 1) * 700;
  let d = 1e9; for (const [qx, qz] of poly) d = Math.min(d, Math.hypot(qx - x, qz - z));
  if (d > 450) continue; tested++; // (the band where the path decides the density: MEADOW_LANE)
  const a = L.meadowLaneDist(L.meadowNum(x), L.meadowNum(z)).v, err = Math.abs(a - d);
  laneWorst = Math.max(laneWorst, err); if (err > 0.16 * d + 6) laneBad++;
}
want(laneBad === 0, `meadowLaneDist is off the true path distance at ${laneBad} of ${tested} spots (worst ${laneWorst.toFixed(1)})`);
let onPath = 0; for (const [x, z] of poly) onPath = Math.max(onPath, L.meadowDensity(x, z));
want(onPath < 0.02, `meadow on the path (density ${onPath.toFixed(2)})`);
let whole = 0; for (let n = 0; n < 4000; n++) { const x = (rnd() * 2 - 1) * 9000, z = (rnd() * 2 - 1) * 9000; if (L.meadowDensity(x, z) > 0.9) whole++; }
want(whole > 3000, `the meadow is whole on only ${whole} of 4000 spots`);

// the path's bands (meadowLaneBands): the packed core as wide as asked along the whole path, its edge irregular,
// the meadow growing in after the loose margin, and float32 (the GPU) drawing the same edge as JS
let laneNote = '';
if (L.meadowLaneBands) {
  const K = L.MEADOW_LANE, N = L.meadowNum, f = Math.fround;
  const F32 = (v) => { const n = (a) => (typeof a === 'number' ? f(a) : a.v); v = f(v);
    return { v, add: (a) => F32(v + n(a)), sub: (a) => F32(v - n(a)), mul: (a) => F32(v * n(a)), div: (a) => F32(v / n(a)), sin: () => F32(Math.sin(v)), cos: () => F32(Math.cos(v)),
      sqrt: () => F32(Math.sqrt(v)), abs: () => F32(Math.abs(v)), clamp: (a, b) => F32(Math.min(n(b), Math.max(n(a), v))) }; };
  let ls = 7; const lrnd = () => ((ls = (ls * 16807) % 2147483647) / 2147483647); // its own sequence: the other tests keep their points
  let wSum = 0, wMin = 1e9, wMax = 0, jag = 0, off = 0;
  for (let n = 0; n < 3000; n++) {
    const [x, z] = poly[n * 2], b = L.meadowLaneBands(N(x), N(z)), w = 2 * b.edge.v; wSum += w; wMin = Math.min(wMin, w); wMax = Math.max(wMax, w);
    const [x2, z2] = poly[(n * 2 + 1) % poly.length]; jag = Math.max(jag, Math.abs(L.meadowLaneBands(N(x2), N(z2)).edge.v - b.edge.v));
    const px = x + (lrnd() * 2 - 1) * 120, pz = z + (lrnd() * 2 - 1) * 120;
    off = Math.max(off, Math.abs(L.meadowLaneBands(N(px), N(pz)).dens.v - L.meadowLaneBands(F32(px), F32(pz)).dens.v));
  }
  const mean = wSum / 3000, margin = K.margin;
  want(mean > 2 * K.core[0] && mean < 2 * K.core[1], `the path's core is ${mean.toFixed(0)} wide on average (MEADOW_LANE.core asks ${2 * K.core[0]} to ${2 * K.core[1]})`);
  want(jag > 1, 'the path\'s edge is a smooth curve: no wobble (MEADOW_LANE.wobble)');
  want(off < 0.02, `meadowLaneBands: float32 differs from JS by ${off.toFixed(3)} in density (the grass and the ground would disagree on the edge)`);
  const b0 = L.meadowLaneBands(N(poly[0][0] + 1), N(poly[0][1])), gap = b0.grows.v - b0.edge.v;
  want(gap >= margin[0] - 1e-6 && gap <= margin[1] + 1e-6, `the loose margin is ${gap.toFixed(1)} (MEADOW_LANE.margin ${margin})`);
  laneNote = `; path core ${wMin.toFixed(0)} to ${wMax.toFixed(0)} wide (mean ${mean.toFixed(0)}), float32 off ${off.toFixed(4)}`;
}

// the meadow's profile (MEADOW_PROFILE): every species it names exists, has what its archetype needs, sits in a role
// its archetype can fill, and is drawn by MEADOW_DRAW; a smaller profile is valid too, and a broken one is reported
let speciesNote = '';
if (L.meadowKinds) {
  const K = L.meadowKinds();
  for (const p of K.problems) fails.push('profile: ' + p);
  for (const x of K.kinds) want(L.MEADOW_DRAW && typeof L.MEADOW_DRAW[x.sp.kind] === 'function', `${x.name}: no MEADOW_DRAW.${x.sp.kind}`);
  for (const a of Object.keys(L.MEADOW_ARCHETYPES)) want(typeof L.MEADOW_DRAW[a] === 'function', `archetype ${a} has no MEADOW_DRAW function`);
  want(Object.isFrozen(L.MEADOW_SPECIES) && Object.values(L.MEADOW_SPECIES).every((sp) => Object.isFrozen(sp) && Object.values(sp).every((v) => typeof v !== 'object' || Object.isFrozen(v))), 'MEADOW_SPECIES is not frozen all the way down');
  const small = L.meadowKinds({ drifts: [['daisy', 0], ['poppy', -0.1], ['cornflower', 0]], ears: null, tall: [] });
  want(small.problems.length === 0 && small.kinds.length === 3 && small.ear === -1, 'a profile of 3 drifts and no ears / tall is refused: ' + small.problems.join('; '));
  const broken = [L.meadowKinds({ drifts: [['nosuch', 0]] }), L.meadowKinds({ drifts: [['thistle', 0]], ears: 'daisy' }), L.meadowKinds({ drifts: [] })];
  want(broken.every((k) => k.problems.length > 0), 'a broken profile (unknown species, wrong role, no drifts) is not reported');
  speciesNote = `; profile ok (${K.kinds.length} species: ${K.kinds.map((x) => x.name).join(', ')})`;
}

// fields (MEADOW_FIELDS): the sown area is about what share x the inset rectangle asks, float32 draws the same edges
let fieldNote = '';
if (L.meadowField && L.MEADOW_FIELDS) {
  const F = L.MEADOW_FIELDS, N = L.meadowNum, f = Math.fround;
  const F32 = (v) => { const n = (a) => (typeof a === 'number' ? f(a) : a.v); v = f(v);
    return { v, add: (a) => F32(v + n(a)), sub: (a) => F32(v - n(a)), mul: (a) => F32(v * n(a)), div: (a) => F32(v / n(a)), floor: () => F32(Math.floor(v)),
      fract: () => F32(v - Math.floor(v)), abs: () => F32(Math.abs(v)), clamp: (a, b) => F32(Math.min(n(b), Math.max(n(a), v))) }; };
  let fs = 0, sum = 0, off = 0, M = 6000; let fsd = 11; const fr = () => ((fsd = (fsd * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < M; k++) { const x = (fr() * 2 - 1) * 20000, z = (fr() * 2 - 1) * 20000, a = L.meadowField(N(x), N(z)).v; sum += a; if (a > 0.5) fs++;
    off = Math.max(off, Math.abs(a - L.meadowField(F32(x), F32(z)).v)); }
  const want0 = F.share * (1 - 2 * F.margin) ** 2, got = sum / M;
  want(F.share === 0 ? got === 0 : Math.abs(got - want0) < 0.08 + 0.4 * want0, `fields cover ${(100 * got).toFixed(0)} % of the ground, MEADOW_FIELDS asks about ${(100 * want0).toFixed(0)} %`);
  want(off < 0.05, `meadowField: float32 differs from JS by ${off.toFixed(3)}`);
  fieldNote = F.share > 0 ? `; fields ${(100 * got).toFixed(0)} % of the ground` : '';
}

// the camera: at the origin looking at +x, its -Z must point along +x (yaw -90); looking down must pitch it down
const e1 = L.meadowLookEuler([0, 0, 0], [100, 0, 0]), e2 = L.meadowLookEuler([0, 0, 0], [0, -10, -100]);
want(Math.abs(e1.y + 90) < 1e-6 && Math.abs(e1.x) < 1e-6, 'meadowLookEuler: wrong yaw ' + JSON.stringify(e1));
want(e2.x < 0 && Math.abs(e2.y) < 1e-6, 'meadowLookEuler: wrong pitch ' + JSON.stringify(e2));

// TAA, floating origin and shadows
let placed = 0;
src.split('\n').forEach((l, i) => { if (/\.positionNode\s*=/.test(l)) { if (/\.positionNode\s*=\s*tslPlaced\(t, /.test(l)) placed++; else fails.push(`line ${i + 1}: positionNode without tslPlaced`); } });
want(placed >= 3, `only ${placed} materials place their vertices through tslPlaced (ground, grass, flowers expected)`);
want(/function tslPlaced\(t, w\)[\s\S]{0,900}t\.positionPrevious\.assign\(/.test(src), 'tslPlaced no longer assigns tsl.positionPrevious');
src.split('\n').forEach((l, i) => { if (/castShadowPositionNode\s*=/.test(l) && !/meadowLocal\(t, |vec3\(0, 0, 0\)/.test(l)) fails.push(`line ${i + 1}: castShadowPositionNode in world space (wrap it in meadowLocal)`); });
want(/maskShadowNode\s*=/.test(src), 'no maskShadowNode: flower heads would cast their whole quad');
want(!/cameraPosition\.xz/.test(src), 'a window is centred on tsl.cameraPosition: in the shadow pass that is the light, use the MEADOW_U uniforms');

// the meshes against the document's counts
const vtx = (M) => M.V.length / 3;
for (const [k, f] of Object.entries(B.FLORA_MESHES)) want(vtx(f()) <= 60000, `the ${k} mesh has ${vtx(f())} vertices (over 60 000)`);
const blades = (M) => { const u = M.UV, ids = new Set(); for (let k = 0; k < u.length; k += 2) ids.add(Math.floor(u[k])); return ids.size; };
want(blades(B.FLORA_MESHES.near()) % L.FLORA_BLADES === 0, 'near mesh: blade count not a multiple of FLORA_BLADES');
want(blades(B.FLORA_MESHES.far()) % L.FLORA_FAR.blades === 0 && blades(B.FLORA_MESHES.horizon()) % L.FLORA_HORIZON.blades === 0, 'far / horizon meshes do not match their rings\' blade counts');
want(blades(B.FLORA_MESHES.stems()) === blades(B.FLORA_MESHES.heads()) && blades(B.FLORA_MESHES.heads()) % L.FLORA_GROUP === 0, 'flower heads and stems do not hold the same flowers');

{ const M = B.meadowMotes(L.MEADOW_MOTES.n), ids = new Set(); for (let k = 0; k < M.UV.length; k += 2) ids.add(Math.floor(M.UV[k] / 2));
  want(M.V.length / 3 === 4 * L.MEADOW_MOTES.n && ids.size === L.MEADOW_MOTES.n, 'the motes mesh does not hold MEADOW_MOTES.n quads'); }
// the floating origin's jumps: whole shadow texels in the light's own axes (sun from the build_scene.js recipe), and
// the shadow square still covers the near ring when the target is as far from the origin as it gets
{ const d = [0.9077, 0.342, 0.2432], T = L.MEADOW_SHADOW.size / L.MEADOW_SHADOW.res; L.MEADOW_STATE.sun = d;
  let xx = d[2], xz = -d[0]; const l = Math.hypot(xx, xz); xx /= l; xz /= l; const yx = d[1] * xz, yz = -d[1] * xx;
  let off = 0, far = 0; for (let n = 0; n < 500; n++) { const w = [(rnd() * 2 - 1) * 1e5, (rnd() * 2 - 1) * 1e5], s = L.meadowShadowSnap(w), u = (s[0] * xx + s[1] * xz) / T, v = (s[0] * yx + s[1] * yz) / T;
    off = Math.max(off, Math.abs(u - Math.round(u)), Math.abs(v - Math.round(v))); far = Math.max(far, Math.hypot(s[0] - w[0], s[1] - w[1])); }
  want(off < 1e-6 && off >= 0, `meadowShadowSnap: off the texel grid by ${off}`); want(far < 4 * T, `meadowShadowSnap moves the origin ${far.toFixed(1)} from the target`);
  const L2 = new Function('document', 'spline', body + '\nreturn MEADOW_WORLD;')({ getElementById: () => null }, {});
  want(L2.recenter + L.FLORA_TILE * 0.92 + 4 * T < L.MEADOW_SHADOW.size / 2, 'MEADOW_WORLD.recenter too far: the near ring leaves the shadow square'); }
// the run_code recipes (recipes/1..4), run against a stand-in for Spline's DSL: the objects they make, by name and
// count, match the library (build_scene.js) and the document (ground heights, motes, the light's shadow map)
{
  const dir = here + 'recipes/', files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
  const objs = [{ name: 'Directional Light', light: true }], reads = []; let sel = [];
  const one = () => { if (sel.length !== 1) throw new Error(`expected one selected object, got ${sel.length}`); return sel[0]; };
  const named = (n) => objs.filter((o) => o.name.toLowerCase() === String(n).toLowerCase());
  const box = (V) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < V.length; k++) { lo[k % 3] = Math.min(lo[k % 3], V[k]); hi[k % 3] = Math.max(hi[k % 3], V[k]); } return hi.map((h, i) => h - lo[i]); };
  const D = {
    customMesh: (g) => { const o = { name: 'Mesh', mesh: true, V: g.vertices, UV: g.uvs }; objs.push(o); sel = [o]; },
    position: (p) => sel.forEach((o) => (o.pos = p)), rename: (n) => (one().name = n), color() {}, shading() {},
    hide: () => sel.forEach((o) => (o.hidden = true)), shadows: (v) => sel.forEach((o) => (o.shadows = v)),
    select: (f) => { sel = typeof f === 'function' ? objs.filter((o) => f({ name: o.name, isLight: !!o.light, isCamera: !!o.camera, isMesh: !!o.mesh })) : named(f); if (!sel.length) throw new Error('select found nothing: ' + f); },
    duplicate: () => { const c = Object.assign({}, one()); objs.push(c); sel = [c]; },
    group: () => { const g = { name: 'Group', group: true }; sel.forEach((o) => (o.parent = g)); objs.push(g); sel = [g]; },
    add: (type) => { const o = { name: type, camera: /Camera/.test(type) }; objs.push(o); sel = [o]; },
    setPlayCamera() {}, playControls() {}, updateLight: (p) => (D.light = p), background() {}, fog() {}, environment() {}, report() {},
    getGeometry: (n) => { const o = named(n)[0]; if (!o) throw new Error('getGeometry: no ' + n); reads.push([n, box(o.V)]); },
  };
  for (const f of files) { try { new Function(...Object.keys(D), fs.readFileSync(dir + f, 'utf8'))(...Object.values(D)); } catch (e) { fails.push(`recipe ${f}: ${e.message}`); } }
  const verts = (n) => (named(n)[0] && named(n)[0].V ? named(n)[0].V.length / 3 : -1), M = B.FLORA_MESHES, vc = (k) => M[k]().V.length / 3;
  const want1 = (name, v) => want(named(name).length === 1 && verts(name) === v, `recipes: '${name}' missing, duplicated or not ${v} vertices (${verts(name)})`);
  const sets = [['Flora Grass ', 8, vc('near')], ['Flora Far Grass ', 3, vc('far')], ['Flora Horizon Grass ', 2, vc('horizon')], ['Flora Flower Stems ', 2, vc('stems')], ['Flora Flower Heads ', 2, vc('heads')]];
  for (const [n, k, v] of sets) for (let i = 1; i <= k; i++) want1(n + i, v);
  want1('Meadow Motes', L.MEADOW_MOTES.n * 4);
  const flora = objs.filter((o) => o.mesh && (o.name.startsWith('Flora ') || o.name === 'Meadow Motes'));
  const grp = named('Meadow Flora')[0];
  want(flora.length === 18 && grp && flora.every((o) => o.parent === grp && o.hidden), `recipes: ${flora.length} flora meshes, all hidden in 'Meadow Flora' expected 18`);
  want(named('Meadow Motes')[0] && named('Meadow Motes')[0].shadows === false, 'recipes: the motes must not cast shadows');
  const g = named('Meadow Ground')[0];
  if (g) { let off = 0; for (let k = 0; k < g.V.length; k += 3 * 211) off = Math.max(off, Math.abs(g.V[k + 1] - L.meadowHillY(g.V[k], g.V[k + 2]))); want(off < 1e-6, `recipes: the ground is not the document's meadowHill (off by ${off})`); }
  else fails.push('recipes: no Meadow Ground');
  want(named('Meadow Camera').length === 1, 'recipes: no Meadow Camera');
  want(D.light && D.light.size === L.MEADOW_SHADOW.size && D.light.shadowResolution === L.MEADOW_SHADOW.res, 'recipes: the light\'s size / shadowResolution do not match MEADOW_SHADOW');
  want(reads.length === 3 && reads.every(([, b]) => b[0] === 30000 && b[1] === 3000 && b[2] === 30000), 'recipes: the flora bounds read in recipe 4 are not [30000, 3000, 30000]');
  for (const f of files.slice(1)) want(/^select\('Meadow Ground'\);/m.test(fs.readFileSync(dir + f, 'utf8')), `recipe ${f}: no wrong-file guard (select('Meadow Ground') first)`);
}
if (process.argv.includes('--final')) src.split('\n').forEach((l, i) => { if (/\/\/ TEMP\b/.test(l)) fails.push(`line ${i + 1}: TEMP left in the document`); });
// the clump cells (meadowCell): the 3x3 search always finds the nearest centre (against a 5x5 one), and in float32,
// as the GPU computes it, the centres stay inside their cells and the ids spread evenly, far from the origin too. JS
// (float64) and the GPU need not agree on the ids exactly: float32 rounding at large coordinates changes them
let cellNote = '';
if (L.meadowCell) {
  const C = L.FLORA_CLUMP.cell, N = L.meadowNum, f = Math.fround;
  const F32 = (v) => { const n = (a) => (typeof a === 'number' ? f(a) : a.v); v = f(v);
    return { v, add: (a) => F32(v + n(a)), sub: (a) => F32(v - n(a)), mul: (a) => F32(v * n(a)), div: (a) => F32(v / n(a)), sin: () => F32(Math.sin(v)),
      sqrt: () => F32(Math.sqrt(v)), floor: () => F32(Math.floor(v)), fract: () => F32(v - Math.floor(v)), step: (e) => F32(v >= n(e) ? 1 : 0) }; };
  const fr = (x) => x - Math.floor(x), hash = (k) => { const p = fr(k * 0.1031), q = p * (p + 33.33); return fr(q * (q + q)); };
  let wrong = 0, outside = 0; const bins = new Array(10).fill(0);
  for (let n = 0; n < 3000; n++) {
    const x = (rnd() * 2 - 1) * 2e5, z = (rnd() * 2 - 1) * 2e5, c = L.meadowCell(N(x), N(z), C);
    let best = 1e9, bx = 0, bz = 0; const ix = Math.floor(x / C), iz = Math.floor(z / C);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const ax = ix + i, az = iz + j, k = ax * 7.31 + az * 1.97;
      const px = (ax + hash(k) * 0.8 + 0.1) * C, pz = (az + hash(k + 0.613) * 0.8 + 0.1) * C, d = Math.hypot(px - x, pz - z); if (d < best) { best = d; bx = px; bz = pz; } }
    if (Math.hypot(c.x.v - bx, c.z.v - bz) > 1e-6) wrong++;
    const g = L.meadowCell(F32(x), F32(z), C), cx = g.x.v / C, cz = g.z.v / C;
    if (Math.hypot(g.x.v - x, g.z.v - z) > 1.2 * C) outside++;
    if (cx - Math.floor(cx) < 0.09 || cx - Math.floor(cx) > 0.91 || cz - Math.floor(cz) < 0.09 || cz - Math.floor(cz) > 0.91) outside++;
    bins[Math.min(9, Math.floor(g.id.v * 10))]++;
  }
  const spread = Math.max(...bins) / Math.min(...bins);
  want(wrong === 0, `meadowCell: the 3x3 search missed the nearest centre at ${wrong} of 3000 spots`);
  want(outside === 0, `meadowCell in float32: ${outside} centres outside their cell or too far`);
  want(spread < 1.5, `meadowCell in float32: the ids do not spread evenly (bins ${bins.join(' ')})`);
  cellNote = `; clump cells ok (float32 id bins max/min ${spread.toFixed(2)})`;
}
// the wind loops: the clock wraps every MEADOW_WIND.period s, so every rate of time must be a whole number of cycles
// per period. Every `T.mul(` in the document must go through meadowRate, cyc (motes) or tiles (motes' drift), and the
// rates the wind uses must round to whole cycles (a raw rate jumps once per period)
let windNote = '';
if (L.MEADOW_WIND) {
  const W = L.MEADOW_WIND, P = W.period, raw = [...src.matchAll(/T\.mul\(([^)]*)/g)].map((m) => m[1].trim()).filter((a) => !/^(meadowRate\(|cyc\(|tiles\.mul\()/.test(a));
  want(raw.length === 0, `wind: rates of time not loop-safe (use meadowRate): T.mul(${raw.join('), T.mul(')})`);
  const rates = W.waves.map(([len, speed]) => L.meadowRate((2 * Math.PI / len) * speed)).concat([L.meadowRate(W.flutter[0])]);
  const off = Math.max(...rates.map((w) => { const c = (w * P) / (2 * Math.PI); return Math.abs(c - Math.round(c)); }));
  want(off < 1e-6, `wind: meadowRate gives ${off.toFixed(4)} of a cycle off a whole number per period`);
  const speeds = W.waves.map(([len, speed]) => ((L.meadowRate((2 * Math.PI / len) * speed) / (2 * Math.PI / len)) / speed - 1) * 100);
  want(Math.max(...speeds.map(Math.abs)) < 5, `wind: a gust speed moved by ${Math.max(...speeds.map(Math.abs)).toFixed(1)} % when rounded to whole cycles (longer period?)`);
  windNote = `; wind loops every ${P} s (${rates.length} rates, whole cycles)`;
}
// the terrain rules (meadowTerrain): JS (float64) against float32, as the GPU computes it, at sampled points far out;
// the known dip of meadowHill (-2300, 2600) must read as a hollow and its bump (2600, -1400) as a crest; hollows and
// crests must each cover a sensible share of the ground
let rulesNote = '';
if (L.meadowTerrain) {
  const f = Math.fround, N = L.meadowNum;
  const F32 = (v) => { const n = (a) => (typeof a === 'number' ? f(a) : a.v); v = f(v);
    return { v, add: (a) => F32(v + n(a)), sub: (a) => F32(v - n(a)), mul: (a) => F32(v * n(a)), div: (a) => F32(v / n(a)), sin: () => F32(Math.sin(v)),
      cos: () => F32(Math.cos(v)), exp: () => F32(Math.exp(v)), sqrt: () => F32(Math.sqrt(v)), abs: () => F32(Math.abs(v)), clamp: (a, b) => F32(Math.min(n(b), Math.max(n(a), v))) }; };
  let off = 0, hol = 0, rid = 0; const M = 3000;
  for (let k = 0; k < M; k++) {
    const x = (rnd() * 2 - 1) * 2e5, z = (rnd() * 2 - 1) * 2e5, a = L.meadowTerrain(N(x), N(z)), b = L.meadowTerrain(F32(x), F32(z));
    off = Math.max(off, Math.abs(a.hollow.v - b.hollow.v), Math.abs(a.ridge.v - b.ridge.v));
    if (k < 1500) { const c = L.meadowTerrain(N(x / 10), N(z / 10)); if (c.hollow.v > 0.5) hol++; if (c.ridge.v > 0.5) rid++; }
  }
  let lapOff = 0; for (let k = 0; k < 2000; k++) { const x = (rnd() * 2 - 1) * 2e4, z = (rnd() * 2 - 1) * 2e4, e = 30, H = L.meadowHillY;
    const fd = (H(x + e, z) + H(x - e, z) + H(x, z + e) + H(x, z - e) - 4 * H(x, z)) / (e * e); lapOff = Math.max(lapOff, Math.abs(fd - L.meadowHillLap(N(x), N(z)).v)); }
  want(lapOff < 1e-7, `meadowHillLap is not the Laplacian of meadowHill (off by ${lapOff.toExponential(1)}): update it with meadowHill`);
  const dip = L.meadowTerrain(N(-2300), N(2600)), bump = L.meadowTerrain(N(2600), N(-1400));
  want(off < 0.02, `meadowTerrain: float32 differs from JS by ${off.toFixed(3)} (0..1 scale)`);
  want(dip.hollow.v > 0.5 && dip.ridge.v === 0, `meadowTerrain: the dip at (-2300, 2600) is not a hollow (hollow ${dip.hollow.v.toFixed(2)}, ridge ${dip.ridge.v.toFixed(2)})`);
  want(bump.ridge.v > 0.5 && bump.hollow.v === 0, `meadowTerrain: the bump at (2600, -1400) is not a crest (ridge ${bump.ridge.v.toFixed(2)}, hollow ${bump.hollow.v.toFixed(2)})`);
  want(hol / 1500 > 0.03 && hol / 1500 < 0.4 && rid / 1500 > 0.03 && rid / 1500 < 0.4, `meadowTerrain: hollows ${(100 * hol / 1500).toFixed(0)} %, crests ${(100 * rid / 1500).toFixed(0)} % of the ground (expected 3-40 % each)`);
  rulesNote = `; terrain rules ok (float32 off ${off.toFixed(4)}, hollows ${(100 * hol / 1500).toFixed(0)} %, crests ${(100 * rid / 1500).toFixed(0)} %)`;
}
// the rings' coverage: blade area per unit of ground (tufts per area x blades kept x width x length), summed over the
// rings with their cross-fades, along view rays across the frame, walking and orbiting. Each ring is tuned on its own,
// so nothing else ties them: a ring denser than the next shows as a bright band ending in a line (the far ring was
// 6 times denser than the horizon's). The model copies the grass shader's formulas, so it checks they are still there
let coverNote = '';
if (L.FLORA_FAR && L.FLORA_FAR.keep && L.FLORA_EDGE) {
  const lodSrc = 't.mix(t.float(1), t.float(0.5), t.smoothstep(800, 1500, dCam))', keepSrc = 't.clamp(lod.mul(BLADES).sub(nb), 0, 1)';
  want(src.includes(lodSrc) && src.includes(keepSrc) && src.includes('.div(distant ? 1 : t.pow(lod, 0.8))'), 'the grass shader\'s blade count / width no longer match the coverage model in check_meadow.mjs: update both');
  const ss = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); }, mx = (a, b, k) => a + (b - a) * k;
  const o4 = (x, z, h) => Math.pow(x ** 4 + z ** 4, 0.25) / h, F = L.FLORA_FAR, H = L.FLORA_HORIZON, E = L.FLORA_EDGE;
  // tufts per unit of ground: the ring's meshes (8, 3, 2, as the recipes build them) x their blades / blades per tuft
  const rho = { near: (8 * blades(B.FLORA_MESHES.near())) / L.FLORA_BLADES / L.FLORA_TILE ** 2,
    far: (3 * blades(B.FLORA_MESHES.far())) / F.blades / F.tile ** 2, hor: (2 * blades(B.FLORA_MESHES.horizon())) / H.blades / H.tile ** 2 };
  const nearA = (d) => { const lod = mx(1, 0.5, ss(800, 1500, d)); return rho.near * lod * L.FLORA_BLADES * 3.4 * Math.pow(lod, -0.8) * 0.89; }; // 3.4: a fine blade's width; 0.89: the mean clump dome
  const ringA = (R, rh, d) => { const k = ss(R.wideAt[0], R.wideAt[1], d); return rh * R.blades * mx(R.keep[0], R.keep[1], k) * 3.4 * mx(R.wide[0], R.wide[1], k) * R.tall * 0.91; }; // 0.91: dome at d 0.4
  const ray = (th, ahead, d) => { const x = Math.sin(th) * d, z = Math.cos(th) * d, iN = o4(x, z - ahead, L.FLORA_TILE / 2), iF = o4(x, z - F.ahead, F.tile / 2), iH = o4(x, z - H.ahead, H.tile / 2);
    return nearA(d) * (1 - ss(E[0], E[1], iN)) + ringA(F, rho.far, d) * (1 - ss(F.edge[0], F.edge[1], iF)) * ss(E[0], E[1], iN) + ringA(H, rho.hor, d) * (1 - ss(H.edge[0], H.edge[1], iH)) * ss(F.edge[0], F.edge[1], iF); };
  let worst = 1, at = '', end = 1e9;
  for (const ahead of [L.FLORA_AHEAD, L.FLORA_TILE * 0.42]) for (const deg of [0, 15, 28]) { const th = (deg * Math.PI) / 180;
    for (let d = 700; d <= 5500; d += 50) { const a = ray(th, ahead, d), b = ray(th, ahead, d - 300), k = Math.max(a, b) / Math.max(Math.min(a, b), 1e-9); if (k > worst) { worst = k; at = `${d} from the viewer, ${deg} deg off its heading`; } }
    let last = 0; for (let d = 3000; d <= 12000; d += 25) if (ray(th, ahead, d) > 0.002) last = d; end = Math.min(end, last); }
  want(worst < 1.6, `ring coverage jumps x${worst.toFixed(2)} within 300 units (${at}): a band at a ring's edge; balance the rings' wide / keep / tall (references/design.md, Level-of-detail rings)`);
  want(end > 6500, `the grass ends ${end} from the viewer: the fog does not have it yet (fog from 2500 to 9500); widen or push out the horizon ring`);
  coverNote = `; ring coverage ok (worst x${worst.toFixed(2)} in 300 units, grass to ${end})`;
}
console.log(`world: ${L.MEADOW_WORLD.infinite ? 'infinite' : 'bounded'}; mesh sag ${meshOff.toFixed(2)}; path distance worst error ${laneWorst.toFixed(1)} over ${tested} spots; ${placed} placed materials${cellNote}${windNote}${rulesNote}${coverNote}${laneNote}${speciesNote}${fieldNote}`);
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'ok');
process.exit(fails.length ? 1 : 0);
