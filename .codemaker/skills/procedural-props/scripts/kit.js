// Props kit: geometry helpers for an object built part by part (street furniture, furniture, fittings, set pieces,
// small buildings). Metres, +Y up; the design picks the other axes. A part file fills meshes (mk) with these helpers,
// then calls emit(). build.mjs puts this file, the design's design.js and one part file into each recipe: nothing
// persists between two run_code calls, so every recipe carries its own copy.
// Pure math may use arrow functions. Every function that calls the Spline DSL (emit, useMat) is a `function`
// declaration, called from the top level or from another declaration: inside an arrow function or an array callback
// the DSL calls after the first lose their target, without an error.
const mk = () => ({ verts: [], idx: [], uvs: [] });
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b, k) => [a[0] + b[0] * (k === undefined ? 1 : k), a[1] + b[1] * (k === undefined ? 1 : k), a[2] + b[2] * (k === undefined ? 1 : k)];
const vscale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rad = d => d * Math.PI / 180;

// ---- maps T(p): a part is built in its own frame, then mapped. A map must be a rotation (+ translation): a map that
// swaps two axes mirrors the part and builds it inside out (build.mjs fails a closed mesh with a negative volume).
const axisY = o => p => [o[0] + p[0], o[1] + p[1], o[2] + p[2]];  // local Y along world Y
const axisX = o => p => [o[0] + p[1], o[1] + p[2], o[2] + p[0]];  // local Y along world X
const axisZ = o => p => [o[0] + p[2], o[1] + p[0], o[2] + p[1]];  // local Y along world Z
// yawAt: local frame turned by deg about Y, origin o
const yawAt = (o, deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return p => [o[0] + c * p[0] + s * p[2], o[1] + p[1], o[2] - s * p[0] + c * p[2]]; };
// along: local Y along the unit vector d, origin o (a lathe or a rod pointing anywhere)
const along = (o, d) => { const A = vnorm(d), U = vnorm(vcross(Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], A)), W = vcross(U, A);
  return p => [o[0] + U[0] * p[0] + A[0] * p[1] + W[0] * p[2], o[1] + U[1] * p[0] + A[1] * p[1] + W[1] * p[2], o[2] + U[2] * p[0] + A[2] * p[1] + W[2] * p[2]]; };
const chain = (f, g) => p => g(f(p)); // f first, then g
// mapOk: every helper that takes a map checks it is not a mirror (the build fails a mirrored map: a mirrored part
// merged with good ones would hide in the mesh's total volume)
function mapOk(T, who) {
  if (!T) return;
  const o = T([0, 0, 0]), a = vsub(T([1, 0, 0]), o), b = vsub(T([0, 1, 0]), o), c = vsub(T([0, 0, 1]), o);
  expect(vdot(vcross(a, b), c) > 0, (who || 'a helper') + ' got a mirrored map (determinant < 0): swap two axes back or negate one more');
}

// ---- surfaces ----
// grid: fn(i, j) -> [x, y, z, u, v]; the normal is du x dv (flip reverses it); skip(i, j) leaves a hole
function grid(m, nu, nv, fn, flip, skip) {
  const base = m.verts.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i, j); m.verts.push(p[0], p[1], p[2]); m.uvs.push(p[3] || 0, p[4] || 0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip(i, j)) continue;
    const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) m.idx.push(a, c, b, b, c, d); else m.idx.push(a, b, c, b, d, c);
  }
}
// box: centre c, half sizes h, hard edges, UVs in metres; T maps each point
function box(m, c, h, T) {
  mapOk(T, 'box');
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let a = 0; a < 3; a++) for (let s = -1; s <= 1; s += 2) {
    const b = (a + 1) % 3, d = (a + 2) % 3, base = m.verts.length / 3;
    for (let k = 0; k < 4; k++) {
      const p = [0, 0, 0]; p[a] = c[a] + s * h[a]; p[b] = c[b] + q[k][0] * h[b]; p[d] = c[d] + q[k][1] * h[d];
      const w = T ? T(p) : p; m.verts.push(w[0], w[1], w[2]); m.uvs.push(p[b], p[d]);
    }
    if (s > 0) m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else m.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}
// beam: a box whose side faces all carry v along its longest axis (wood grain runs with the timber)
function beam(m, c, h, T) {
  const n0 = m.uvs.length, L = h.indexOf(Math.max(h[0], h[1], h[2]));
  box(m, c, h, T);
  for (let a = 0; a < 3; a++) if ((a + 1) % 3 === L) for (let k = 0; k < 8; k++) {
    const q = n0 + (a * 8 + k) * 2, u = m.uvs[q]; m.uvs[q] = m.uvs[q + 1]; m.uvs[q + 1] = u;
  }
}
// obox: a box with its own axes (u, v, w unit and orthogonal, right-handed), half sizes h along them: a clip on a
// slanted arm, a brace, a roof slab. Grain (v of the UVs) along the longest side.
function obox(m, c, u, v, w, h) {
  const n = vnorm, U = n(u), V = n(v), W = n(w);
  beam(m, [0, 0, 0], h, p => [c[0] + U[0] * p[0] + V[0] * p[1] + W[0] * p[2], c[1] + U[1] * p[0] + V[1] * p[1] + W[1] * p[2], c[2] + U[2] * p[0] + V[2] * p[1] + W[2] * p[2]]);
}
// rbox: a box with rounded edges and corners (radius r <= every half size, q segments per quarter): cushions,
// housings, lamp heads, stone blocks. One smooth mesh, its flat faces stay flat.
function rbox(m, c, h, r, q, T) {
  mapOk(T, 'rbox'); q = q || 3; T = T || (p => p);
  const hi = [h[0] - r, h[1] - r, h[2] - r], lat = [], lon = [], rows = [];
  for (let k = 0; k <= q; k++) lat.push([k * Math.PI / 2 / q, 1]);
  for (let k = q; k <= 2 * q; k++) lat.push([k * Math.PI / 2 / q, -1]);
  for (let Q = 0; Q < 4; Q++) { const mid = Q * Math.PI / 2 + Math.PI / 4; for (let k = 0; k <= q; k++) lon.push([Q * Math.PI / 2 + k * Math.PI / 2 / q, Math.cos(mid) > 0 ? 1 : -1, Math.sin(mid) > 0 ? 1 : -1]); }
  const base = m.verts.length / 3, w = lon.length;
  for (let i = 0; i < lat.length; i++) for (let j = 0; j < w; j++) {
    const ph = lat[i][0], th = lon[j][0], nr = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
    const p = [c[0] + lon[j][1] * hi[0] + nr[0] * r, c[1] + lat[i][1] * hi[1] + nr[1] * r, c[2] + lon[j][2] * hi[2] + nr[2] * r], t = T(p);
    m.verts.push(t[0], t[1], t[2]); m.uvs.push(Math.abs(nr[0]) > Math.abs(nr[2]) ? p[2] : p[0], p[1]);
  }
  for (let i = 0; i < lat.length - 1; i++) for (let j = 0; j < w; j++) {
    const j1 = (j + 1) % w, a = base + i * w + j, b = base + i * w + j1, c2 = base + (i + 1) * w + j, d = base + (i + 1) * w + j1;
    m.idx.push(a, b, c2, b, d, c2);
  }
  for (let s = -1; s <= 1; s += 2) { // the flat caps inside the corner rings
    const y = c[1] + s * h[1], b0 = m.verts.length / 3, cc = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const k of cc) { const p = [c[0] + k[0] * hi[0], y, c[2] + k[1] * hi[2]], t = T(p); m.verts.push(t[0], t[1], t[2]); m.uvs.push(p[0], p[2]); }
    if (s > 0) m.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); else m.idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  }
}
// rev: profile [s, r, smooth?] turned round local Y (s along Y). Open profiles run bottom to top, closed loops
// counter-clockwise with r to the right and s up. Knots are creases unless flagged smooth. facet: flat sides.
// A waisted part (a spool, a baluster, a lamp throat) is a profile, never a hull. u runs round, v along the profile.
function rev(m, prof, segs, T, facet) {
  mapOk(T, 'rev'); T = T || (p => p);
  const rings = [], strips = []; let len = 0, rmax = 0;
  prof.forEach((p, j) => {
    if (j) len += Math.hypot(p[0] - prof[j - 1][0], p[1] - prof[j - 1][1]);
    rmax = Math.max(rmax, p[1]); rings.push([p[0], p[1], len]);
    if (j) strips.push(rings.length - 2);
    if (j && j < prof.length - 1 && !p[2]) rings.push([p[0], p[1], len]);
  });
  const pt = (rg, i) => { const a = i / segs * Math.PI * 2; return T([rg[1] * Math.cos(a), rg[0], rg[1] * Math.sin(a)]); };
  const put = (rg, i) => { const w = pt(rg, i); m.verts.push(w[0], w[1], w[2]); m.uvs.push(i / segs * 6.2832 * rmax, rg[2]); };
  if (facet) {
    for (const k of strips) for (let i = 0; i < segs; i++) {
      const base = m.verts.length / 3; put(rings[k], i); put(rings[k], i + 1); put(rings[k + 1], i); put(rings[k + 1], i + 1);
      if (rings[k][1] > 0) m.idx.push(base, base + 2, base + 1);
      if (rings[k + 1][1] > 0) m.idx.push(base + 1, base + 2, base + 3);
    }
    return;
  }
  const base = m.verts.length / 3, w = segs + 1;
  for (const rg of rings) for (let i = 0; i <= segs; i++) put(rg, i);
  for (const k of strips) for (let i = 0; i < segs; i++) {
    const a = base + k * w + i, b = a + 1, c = a + w, d = c + 1;
    if (rings[k][1] > 0) m.idx.push(a, c, b);
    if (rings[k + 1][1] > 0) m.idx.push(b, c, d);
  }
}
// rod: a plain cylinder of radius r from a to b, capped (bolts, rungs, posts, pins)
function rod(m, a, b, r, segs) {
  const d = vsub(b, a), L = vlen(d);
  rev(m, [[0, 0], [0, r], [L, r], [L, 0]], segs || 10, along(a, d));
}
// tube: round section along a polyline; r is a number or f(0..1); closed joins the ends, else capped.
// Frames are carried along the line (parallel transport): no twist at a bend.
function tube(m, pts, r, segs, closed) {
  const n = pts.length, base = m.verts.length / 3, w = segs + 1; let nrm = null, len = 0;
  for (let k = 0; k < n; k++) {
    const prev = pts[k ? k - 1 : (closed ? n - 1 : 0)], next = pts[k < n - 1 ? k + 1 : (closed ? 0 : n - 1)];
    const t = vnorm(vsub(next, prev));
    if (!nrm) nrm = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    nrm = vnorm(vadd(nrm, t, -vdot(nrm, t)));
    const bin = vcross(t, nrm), rk = typeof r === 'function' ? r(k / (n - 1)) : r;
    if (k) { const d = vsub(pts[k], pts[k - 1]); len += Math.hypot(d[0], d[1], d[2]); }
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * Math.PI * 2, ca = Math.cos(a) * rk, sa = Math.sin(a) * rk;
      m.verts.push(pts[k][0] + nrm[0] * ca + bin[0] * sa, pts[k][1] + nrm[1] * ca + bin[1] * sa, pts[k][2] + nrm[2] * ca + bin[2] * sa);
      m.uvs.push(i / segs * 6.2832 * rk, len);
    }
  }
  const rows = closed ? n : n - 1;
  for (let k = 0; k < rows; k++) for (let i = 0; i < segs; i++) {
    const a = base + k * w + i, b = a + 1, c = base + ((k + 1) % n) * w + i, d = c + 1; m.idx.push(a, b, c, b, d, c);
  }
  if (closed) return;
  for (let e = 0; e < 2; e++) {
    const cv = m.verts.length / 3, ring = base + (e ? n - 1 : 0) * w, p = pts[e ? n - 1 : 0];
    m.verts.push(p[0], p[1], p[2]); m.uvs.push(0, 0);
    for (let i = 0; i < segs; i++) { if (e) m.idx.push(cv, ring + i, ring + i + 1); else m.idx.push(cv, ring + i + 1, ring + i); }
  }
}
// ribbon: rectangular section along a polyline, width w along wdir, thickness t (number or f(0..1)), hard edges
// (straps, flat bars, leaf springs, gutters seen edge on)
function ribbon(m, pts, wdir, w, t) {
  const n = pts.length, sec = [];
  for (let k = 0; k < n; k++) {
    const tan = vnorm(vsub(pts[Math.min(k + 1, n - 1)], pts[Math.max(k - 1, 0)])), nr = vnorm(vcross(tan, wdir));
    const hw = w / 2, ht = (typeof t === 'function' ? t(k / (n - 1)) : t) / 2;
    sec.push([[-hw, -ht], [hw, -ht], [hw, ht], [-hw, ht]].map(q => vadd(vadd(pts[k], wdir, q[0]), nr, q[1])));
  }
  for (let f = 0; f < 4; f++) grid(m, 1, n - 1, (i, j) => { const p = sec[j][(f + i) % 4]; return [p[0], p[1], p[2], i * (f % 2 ? 1 : w), j * 0.05]; });
  for (let e = 0; e < 2; e++) {
    const base = m.verts.length / 3, s = sec[e ? n - 1 : 0], order = e ? [0, 1, 2, 3] : [0, 3, 2, 1];
    for (const k of order) { m.verts.push(s[k][0], s[k][1], s[k][2]); m.uvs.push(0, 0); }
    m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
// saddle: a curved plate hugging a cylinder (a pole, a pipe): radius R + lift inside, thickness t, from angle a0 to a1
// (degrees round the axis, 0 = the frame's local +Z) and from s0 to s1 along it. T maps the cylinder's frame (axis =
// local Y). A flat flange on a curved body floats at its edges: use a saddle (or a pad) once the sagitta
// R - sqrt(R^2 - a^2) of the flange's half width a passes about 0.15 of the mesh's smallest visible step.
function saddle(m, R, a0, a1, s0, s1, lift, t, segs, T) {
  mapOk(T, 'saddle'); T = T || (p => p); const ri = R + lift, ro = ri + t, n = segs || 8;
  const P = (r, a, s) => { const q = rad(a); return T([r * Math.sin(q), s, r * Math.cos(q)]); };
  const face = (fn, flip) => grid(m, n, 1, (i, j) => { const p = fn(i / n, j); return [p[0], p[1], p[2], i / n * (a1 - a0) / 57.3 * ro, j]; }, flip);
  face((u, j) => P(ro, a0 + (a1 - a0) * u, j ? s1 : s0), true);
  face((u, j) => P(ri, a0 + (a1 - a0) * u, j ? s1 : s0), false);
  face((u, j) => P(ri + (ro - ri) * j, a0 + (a1 - a0) * u, s1), true);
  face((u, j) => P(ri + (ro - ri) * j, a0 + (a1 - a0) * u, s0), false);
  for (const [a, flip] of [[a0, false], [a1, true]]) grid(m, 1, 1, (i, j) => { const p = P(i ? ro : ri, a, j ? s1 : s0); return [p[0], p[1], p[2], i * t, j]; }, flip);
}
// prism: a flat outline [[u, v], ...] (counter-clockwise, simple, no holes) extruded by depth along local Z, centred;
// T maps (u, v, z). Gable ends, signs, brackets, steps, table tops, a chair's side frame. Caps by ear clipping.
function prism(m, outline, depth, T) {
  mapOk(T, 'prism'); T = T || (p => p); const n = outline.length, hz = depth / 2;
  let area = 0; for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const O = area < 0 ? outline.slice().reverse() : outline, tris = earcut2(O);
  for (const s of [-1, 1]) {
    const base = m.verts.length / 3;
    for (const p of O) { const w = T([p[0], p[1], s * hz]); m.verts.push(w[0], w[1], w[2]); m.uvs.push(p[0], p[1]); }
    for (const t of tris) { if (s > 0) m.idx.push(base + t[0], base + t[1], base + t[2]); else m.idx.push(base + t[0], base + t[2], base + t[1]); }
  }
  let run = 0;
  for (let i = 0; i < n; i++) {
    const a = O[i], b = O[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), base = m.verts.length / 3;
    for (const [p, z, u] of [[a, -hz, run], [b, -hz, run + L], [b, hz, run + L], [a, hz, run]]) { const w = T([p[0], p[1], z]); m.verts.push(w[0], w[1], w[2]); m.uvs.push(u, z); }
    m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); run += L;
  }
}
// earcut2: triangles [i, j, k] of a simple counter-clockwise polygon (ear clipping, O(n^2): fine for outlines)
function earcut2(P) {
  const idx = P.map((_, i) => i), out = [], cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      if (cross(P[i0], P[i1], P[i2]) <= 1e-12) continue;
      let ear = true;
      for (const j of idx) if (j !== i0 && j !== i1 && j !== i2 && inside(P[j], P[i0], P[i1], P[i2])) { ear = false; break; }
      if (!ear) continue;
      out.push([i0, i1, i2]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break; // not simple: what is left stays open (the check reports the open edges)
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}
// wall: a wall of length L (local X), height H (local Y), thickness t (local Z, centred), with rectangular openings
// [{ x0, x1, y0, y1 }] (doors reach y0 = 0). Solid cells between the openings' edges are boxes: the reveals (the
// faces inside an opening) come for free. Frames, sills and glass are separate parts set in the reveal.
function wall(m, L, H, t, openings, T) {
  const xs = [0, L], ys = [0, H];
  for (const o of openings || []) { xs.push(o.x0, o.x1); ys.push(o.y0, o.y1); }
  const X = [...new Set(xs)].sort((a, b) => a - b), Y = [...new Set(ys)].sort((a, b) => a - b);
  const open = (x, y) => (openings || []).some(o => x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1);
  for (let j = 0; j < Y.length - 1; j++) {
    let i = 0;
    while (i < X.length - 1) { // merge the solid cells of a row into one box
      const ym = (Y[j] + Y[j + 1]) / 2;
      if (open((X[i] + X[i + 1]) / 2, ym)) { i++; continue; }
      let k = i; while (k + 1 < X.length - 1 && !open((X[k + 1] + X[k + 2]) / 2, ym)) k++;
      beam(m, [(X[i] + X[k + 1]) / 2, ym, 0], [(X[k + 1] - X[i]) / 2, (Y[j + 1] - Y[j]) / 2, t / 2], T);
      i = k + 1;
    }
  }
}
// gable: a pitched roof over a footprint of length L (local X) and span S (local Z, centred), eaves at local y = 0,
// pitch in degrees, overhang o at the eaves and the gables, slab thickness t. Two slabs meeting at the ridge.
function gable(m, L, S, pitch, o, t, T) {
  mapOk(T, 'gable'); T = T || (p => p); const a = rad(pitch), run = S / 2 + o, slope = run / Math.cos(a);
  for (const s of [-1, 1]) {
    const down = vnorm([0, -Math.sin(a), s * Math.cos(a)]), nrm = vnorm([0, Math.cos(a), s * Math.sin(a)]);
    const ridge = [L / 2, (S / 2) * Math.tan(a), 0], c = vadd(vadd(ridge, down, slope / 2), nrm, t / 2);
    const u = [1, 0, 0], tmp = mk();
    obox(tmp, c, u, nrm, vcross(u, nrm), [L / 2 + o, t / 2, slope / 2]);
    copyAt(m, tmp, T);
  }
}
// ---- paths (lists of points for tube, ribbon, rod chains) ----
const bez = (P0, P1, P2, P3, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), d = t ** 3;
  o.push([a * P0[0] + b * P1[0] + c * P2[0] + d * P3[0], a * P0[1] + b * P1[1] + c * P2[1] + d * P3[1], a * P0[2] + b * P1[2] + c * P2[2] + d * P3[2]]); } return o; };
// catmull: a smooth line through the given points, n samples per segment
const catmull = (cp, n) => { const P = [vadd(cp[0], vsub(cp[0], cp[1]))].concat(cp, [vadd(cp[cp.length - 1], vsub(cp[cp.length - 1], cp[cp.length - 2]))]), o = [];
  for (let s = 1; s < P.length - 2; s++) for (let i = 0; i < n; i++) { const t = i / n, t2 = t * t, t3 = t2 * t, a = P[s - 1], b = P[s], c = P[s + 1], d = P[s + 2];
    o.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3))); }
  o.push(cp[cp.length - 1]); return o; };
// catenary: a hanging line (cable, chain, rope, festoon) from a to b sagging by sag metres at mid-span
const catenary = (a, b, sag, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, p = lerp3(a, b, t); p[1] -= 4 * sag * t * (1 - t); o.push(p); } return o; };
// bendRadius: the tightest bend of a path (metres). A rod or pipe bent tighter than about 2.6 of its radius reads as
// kinked: check it with expect(bendRadius(path) >= 2.6 * r, '...').
const bendRadius = pts => { let r = 1e9; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i], c = pts[i + 1];
  const A = vlen(vsub(b, c)), B = vlen(vsub(a, c)), C = vlen(vsub(a, b)), ar = vlen(vcross(vsub(b, a), vsub(c, a))) / 2; if (ar > 1e-12) r = Math.min(r, A * B * C / (4 * ar)); } return r; };
// ---- whole meshes ----
function mirZ(m) {
  const o = mk();
  for (let k = 0; k < m.verts.length; k += 3) o.verts.push(m.verts[k], m.verts[k + 1], -m.verts[k + 2]);
  o.uvs = m.uvs.slice();
  for (let k = 0; k < m.idx.length; k += 3) o.idx.push(m.idx[k], m.idx[k + 2], m.idx[k + 1]);
  return o;
}
function mirX(m) {
  const o = mk();
  for (let k = 0; k < m.verts.length; k += 3) o.verts.push(-m.verts[k], m.verts[k + 1], m.verts[k + 2]);
  o.uvs = m.uvs.slice();
  for (let k = 0; k < m.idx.length; k += 3) o.idx.push(m.idx[k], m.idx[k + 2], m.idx[k + 1]);
  return o;
}
function join(m, o) {
  const b = m.verts.length / 3;
  for (const v of o.verts) m.verts.push(v);
  for (const v of o.uvs) m.uvs.push(v);
  for (const v of o.idx) m.idx.push(v + b);
  return m;
}
// copyAt: the same part placed again by a map (a row of balusters, four legs): geometry is computed once
function copyAt(m, part, T) {
  mapOk(T, 'copyAt');
  const o = mk(); o.uvs = part.uvs.slice(); o.idx = part.idx.slice();
  for (let k = 0; k < part.verts.length; k += 3) { const p = T([part.verts[k], part.verts[k + 1], part.verts[k + 2]]); o.verts.push(p[0], p[1], p[2]); }
  return join(m, o);
}
// sdf: a filleted casting from a signed distance F(x, y, z) in metres, meshed by surface nets over the box lo..hi
// at cell h (needs mesher.js and sdf-lib.js: build.mjs adds them to any recipe that calls sdf). Keep 2 h of empty
// margin round the shape, fillets k >= 3 h, nothing thinner than 2 h. Cost: about one loop iteration per cell
// (run_code stops at 1,000,000 per call) and 0.4 to 0.7 ms per output vertex: the build counts both.
var SDF_CELLS = 0;
function sdf(m, F, lo, hi, h) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1); SDF_CELLS += n[0] * n[1] * n[2];
  const r = MESHC(F, lo, hi, h, 0, 1e9), base = m.verts.length / 3;
  for (let i = 0; i < r.vertices.length; i += 3) {
    const p = [r.vertices[i], r.vertices[i + 1], r.vertices[i + 2]], nr = [r.normals[i], r.normals[i + 1], r.normals[i + 2]];
    m.verts.push(p[0], p[1], p[2]); m.uvs.push(Math.abs(nr[0]) > Math.abs(nr[2]) ? p[2] : p[0], Math.abs(nr[1]) > 0.7 ? p[2] : p[1]);
  }
  for (const v of r.indices) m.idx.push(v + base);
}
// expect: a design's own check (a clearance, a bend radius, a seat height): fails the offline build, silent in Spline
function expect(ok, msg) { if (!ok && typeof partFail === 'function') partFail(msg); }
// ---- into the scene ----
// emit: one named mesh with its shared material. at: the mesh's own origin in metres (a door's hinge, a lid's
// axle, the base of a post), so it can turn about it. group: the assembly it belongs to (one group per name).
// opt: { decimate: 0.3 } decimates it in a later call (sdf castings), { below: true } lets it go under the ground.
// AT (units) and UNIT come from build.mjs; PREFIX and MATERIALS from the design's design.js.
var EMITTED = 0;
function emit(name, mat, m, at, group, opt) {
  EMITTED++;
  const o = at || [0, 0, 0], W = [];
  for (let k = 0; k < m.verts.length; k += 3) W.push((m.verts[k] - o[0]) * UNIT, (m.verts[k + 1] - o[1]) * UNIT, (m.verts[k + 2] - o[2]) * UNIT);
  customMesh({ vertices: W, indices: m.idx, uvs: m.uvs });
  position({ x: AT[0] + o[0] * UNIT, y: AT[1] + o[1] * UNIT, z: AT[2] + o[2] * UNIT });
  useMat(mat); rename(PREFIX + name);
  if (typeof partInfo === 'function') partInfo(group || '', opt || {}); // only build.mjs defines it
}
// The first mesh that asks for a material creates the shared asset; the others link to it. MATERIALS entries:
// { color, roughness, metalness } (physical) or { color, emissive: true } (a lens, a lit window).
function useMat(key) {
  const name = PREFIX + key, m = MATERIALS[key];
  try { applyMaterial(name); return; } catch (e) { }
  color(m.color);
  if (m.emissive) shading({ category: 'phong', emissive: m.color }); else shading({ category: 'physical', roughness: m.roughness, metalness: m.metalness });
  createMaterial(name);
}
