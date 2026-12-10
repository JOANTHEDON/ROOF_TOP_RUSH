// Procedural quadruped gait (walk, trot, gallop), measured on a horse. Pure maths (no Spline): runs in Node for tests and in the HTML document.
// Frame of everything: the animal's own (glTF / Spline local) axes, metres: x forward, y up, z = the animal's right.
// World positions are given per frame as { x, z, yaw } (yaw about +y, forward = (cos yaw, 0, -sin yaw)).
// Each hoof is LOCKED in the world while it is on the ground and the leg reaches it by IK, so a hoof cannot slide
// whatever the speed, the turn or a gait change; the clock only decides when a hoof lifts and where it lands.
// Output per bone: D = world rotation in the horse frame (every bone of the GLB has identity rest), and the Root head.
function makeGait(RIG, GAITS) {
  // ---------- small linear algebra (3x3 as row arrays) ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1));
  const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const mv = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const mT = (A) => [0, 1, 2].map((i) => [A[0][i], A[1][i], A[2][i]]);
  const I3 = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const axisAngle = (n, t) => { // Rodrigues
    const [x, y, z] = unit(n), c = Math.cos(t), s = Math.sin(t), C = 1 - c;
    return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
  };
  const rotTo = (a, b) => { // minimal rotation taking unit a to unit b
    const c = cross(a, b), s = len(c), d = dot(a, b);
    if (s < 1e-9) return d > 0 ? I3() : axisAngle(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]), Math.PI);
    return axisAngle(c, Math.atan2(s, d));
  };
  const Rx = (t) => axisAngle([1, 0, 0], t), Rz = (t) => axisAngle([0, 0, 1], t), Ry = (t) => axisAngle([0, 1, 0], t);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t), frac = (x) => x - Math.floor(x), deg = Math.PI / 180;

  // ---------- rest data ----------
  const J = RIG.joints, BONES = RIG.bones, byName = {};
  for (const b of BONES) byName[b.name] = b;
  const head = (n) => J[byName[n].head];
  const LEGS = {
    LF: { side: 'L', fore: true, chain: ['ScapL', 'HumerusL', 'RadiusL', 'FCannonL', 'FPasternL', 'FHoofL'], pts: ['ScapL', 'ShoulderL', 'ElbowL', 'CarpusL', 'FFetlockL', 'FCoffinL', 'FToeL'] },
    RF: { side: 'R', fore: true, chain: ['ScapR', 'HumerusR', 'RadiusR', 'FCannonR', 'FPasternR', 'FHoofR'], pts: ['ScapR', 'ShoulderR', 'ElbowR', 'CarpusR', 'FFetlockR', 'FCoffinR', 'FToeR'] },
    LH: { side: 'L', fore: false, chain: ['FemurL', 'TibiaL', 'HCannonL', 'HPasternL', 'HHoofL'], pts: ['HipL', 'StifleL', 'HockL', 'HFetlockL', 'HCoffinL', 'HToeL'] },
    RH: { side: 'R', fore: false, chain: ['FemurR', 'TibiaR', 'HCannonR', 'HPasternR', 'HHoofR'], pts: ['HipR', 'StifleR', 'HockR', 'HFetlockR', 'HCoffinR', 'HToeR'] },
  };
  const ang2 = (v) => Math.atan2(v[1], v[0]); // angle in the sagittal (x, y) plane
  for (const k in LEGS) {
    const L = LEGS[k], P = L.pts.map((n) => J[n]);
    L.rest = P; L.len = P.slice(1).map((p, i) => len(sub(p, P[i])));
    L.toe0 = P[P.length - 1];
    if (L.fore) {
      const [A, B, C, D, E] = P, u1 = sub(D, C), u2 = sub(E, D);
      L.k0 = ang2(u2) - ang2(u1); // carpus bend at rest (forward positive: the cannon behind the forearm's line)
      L.k0 = Math.atan2(Math.sin(L.k0), Math.cos(L.k0));
    } else {
      const [A, B, C, D] = P, u = unit(sub(B, A)), c = unit(sub(D, C));
      L.d0 = Math.atan2(Math.sin(ang2(c) - ang2(u)), Math.cos(ang2(c) - ang2(u))); // cannon vs femur (pantograph offset)
      const [lf, lt, lc] = L.len, re = lf + lc * Math.cos(L.d0), im = lc * Math.sin(L.d0);
      L.m = Math.hypot(re, im); L.g = Math.atan2(im, re);
    }
  }
  const SIDE_Z = { L: -1, R: 1 }; // glTF z = the animal's right
  // tail chain (Tail1..TailN): each segment's rest direction and its rest angle from hanging straight down (+ = back)
  const TAILS = BONES.filter((b) => /^Tail\d+$/.test(b.name)).map((b) => b.name).sort((p, q) => +p.slice(4) - +q.slice(4));
  const TAIL0 = TAILS.map((n, i) => {
    const d = unit(sub(i + 1 < TAILS.length ? head(TAILS[i + 1]) : J.TailEnd, head(n)));
    return { dir: d, a: Math.atan2(-d[0], -d[1]) };
  });
  const ROOT0 = head('Root');

  // ---------- gait parameters (blended) ----------
  const GN = Object.keys(GAITS);
  const pick = (v) => { // target gait for a speed (m/s), with hysteresis handled by the caller
    let g = GN[0];
    for (const n of GN) if (v >= GAITS[n].from) g = n;
    return g;
  };
  function blendParams(w) {
    const P = {};
    const num = ['f0', 'f1', 'beta', 'stMax', 'hFore', 'hHind', 'heave', 'heaveN', 'heavePh', 'pitch', 'pitchPh', 'nod', 'nodN', 'nodPh', 'carpus', 'hoofFlex', 'drop', 'tail', 'tailLift', 'neckUp', 'vFrom', 'vTo'];
    for (const k of num) P[k] = 0;
    const off = { LF: [0, 0], RF: [0, 0], LH: [0, 0], RH: [0, 0] };
    for (const n of GN) {
      const g = GAITS[n], a = w[n] || 0;
      if (!a) continue;
      for (const k of num) P[k] += a * g[k];
      for (const leg in off) { off[leg][0] += a * Math.cos(2 * Math.PI * g.off[leg]); off[leg][1] += a * Math.sin(2 * Math.PI * g.off[leg]); }
    }
    P.off = {};
    for (const leg in off) P.off[leg] = frac(Math.atan2(off[leg][1], off[leg][0]) / (2 * Math.PI));
    return P;
  }

  // ---------- state ----------
  function state() {
    const st = { phase: 0, t: 0, v: 0, gait: GN[0], w: {}, still: 0, world: null, legs: {}, drop: 0, tailA: null, tailL: null, stats: { slipMax: 0, reachMiss: 0, forced: 0, steps: 0 } };
    for (const n of GN) st.w[n] = n === GN[0] ? 1 : 0;
    for (const k in LEGS) st.legs[k] = { stance: true, lock: null, s: 0, from: null, to: null, pPrev: 0, settle: false, reach: 1 };
    return st;
  }
  const toWorld = (W, p) => { const c = Math.cos(W.yaw), s = Math.sin(W.yaw); return [W.x + p[0] * c + p[2] * s, p[1], W.z - p[0] * s + p[2] * c]; };
  const toLocal = (W, q) => { const c = Math.cos(W.yaw), s = Math.sin(W.yaw), dx = q[0] - W.x, dz = q[2] - W.z; return [dx * c - dz * s, q[1], dx * s + dz * c]; };

  // ---------- one step: advance the clock, lift / land hooves ----------
  function step(st, dt, W) {
    if (!st.world) { // first frame: every hoof locked where it stands
      st.world = { ...W };
      for (const k in LEGS) st.legs[k].lock = toWorld(W, [LEGS[k].toe0[0], 0, LEGS[k].toe0[2]]);
    }
    const P0 = st.world, c = Math.cos(W.yaw), s = Math.sin(W.yaw);
    const vel = ((W.x - P0.x) * c - (W.z - P0.z) * s) / Math.max(dt, 1e-4); // forward speed of this horse
    st.world = { ...W };
    st.v = lerp(st.v, vel, 1 - Math.exp(-dt * 8)); st.t += dt;
    st.drop *= Math.exp(-dt * 2); // the trunk rises back when no leg needs it lower
    const v = Math.abs(st.v);
    // gait choice with hysteresis, then blend weights move towards it (0.5 s)
    const want = pick(v), cur = st.gait;
    if (want !== cur) { const g = GAITS[want], h = 0.25; if ((v > g.from + h && GN.indexOf(want) > GN.indexOf(cur)) || (v < GAITS[cur].from - h && GN.indexOf(want) < GN.indexOf(cur))) st.gait = want; }
    for (const n of GN) st.w[n] = lerp(st.w[n], n === st.gait ? 1 : 0, 1 - Math.exp(-dt / 0.18));
    const G = st.P = blendParams(st.w);
    // each leg's offset moves to the current gait's along the shortest way round the cycle, at a bounded pace: the
    // weighted mean of two nearly opposite offsets (trot 0.03, gallop 0.50) is undefined mid-blend and jumped 0.15
    // of a cycle per frame
    st.off = st.off || { ...GAITS[st.gait].off };
    for (const leg in st.off) {
      const want = GAITS[st.gait].off[leg], d = want - st.off[leg], w = d - Math.round(d);
      st.off[leg] = frac(st.off[leg] + w * (1 - Math.exp(-dt / 0.3)));
    }
    G.off = st.off;
    // cadence (Hz) grows with speed inside a gait; stride = v / cadence
    const tSpeed = clamp((v - G.vFrom) / Math.max(G.vTo - G.vFrom, 0.1), 0, 1);
    const f = lerp(G.f0, G.f1, tSpeed) * Math.min(1, v / 0.35); // slower steps when nearly still
    const S = v / Math.max(f, 1e-3);
    st.S = S; st.f = f;
    // duty factor shortens if the stance would outreach the legs
    const beta = Math.min(G.beta, S > 0.01 ? Math.min(G.stMax, CAL.stMax) / S : G.beta);
    st.beta = beta;
    const dph = f * dt; st.phase += dph;
    st.still = v < 0.12 ? st.still + dt : 0;
    const moving = v >= 0.12;
    for (const k in LEGS) {
      const L = LEGS[k], Q = st.legs[k], p = frac(st.phase - G.off[k]);
      const nx = L.fore ? CAL.fore.centre : CAL.hind.centre;
      const land = [nx + (moving ? beta * S / 2 : 0), 0, L.toe0[2]];
      if (Q.stance) {
        const local = toLocal(W, Q.lock);
        const behind = nx - local[0] > Math.max(beta * S / 2, 0.05) + 0.12; // over-stretched behind: lift now
        // dragged sideways (a turn swings the body over its hooves) or left ahead (braking): step it, as a horse
        // side-steps, before the leg runs out of reach
        const wide = Math.abs(local[2] - L.toe0[2]) > 0.13 || local[0] - nx > Math.max(beta * S / 2, 0.05) + 0.2;
        // lift once the clock is past this hoof's stance (not 'crossed this frame': beta moves with the speed and the
        // gait blend, and a jump of beta over p would keep the hoof down until it is dragged)
        const crossed = moving && p >= beta && p < beta + 0.35 && Q.age > 0.05;
        const settle = !moving && st.still > 0.35 && Math.hypot(local[0] - L.toe0[0], local[2] - L.toe0[2]) > 0.06 && !Object.values(st.legs).some((o) => !o.stance);
        if (crossed || behind || wide || settle) {
          Q.stance = false; Q.s = 0; Q.from = toLocal(W, Q.lock); Q.settle = settle; Q.to = settle ? [L.toe0[0], 0, L.toe0[2]] : land; st.stats.steps++; // swing starts in the horse's frame
          // the swing ends when this hoof's clock reaches touchdown (p = 1), wherever it started: an early or late lift
          // is absorbed in one step instead of shifting the leg for good
          Q.ph0 = st.phase; Q.phEnd = st.phase + Math.max(1 - p, 0.5 * (1 - beta));
          if ((behind || wide) && !crossed) { st.stats.forced++; (st.stats.forcedBy = st.stats.forcedBy || {})[st.gait + ' ' + k] = ((st.stats.forcedBy || {})[st.gait + ' ' + k] || 0) + 1; }
        }
      } else {
        if (moving && !Q.settle) {
          if (p >= beta && p < 1) Q.phEnd = st.phase + (1 - p);     // follow the clock (offsets move during a gait change)
          Q.s = clamp((st.phase - Q.ph0) / Math.max(Q.phEnd - Q.ph0, 1e-3), Q.s, 1);
        } else Q.s += dt / 0.35;
        Q.to = Q.settle ? [L.toe0[0], 0, L.toe0[2]] : land;
        if (Q.s >= 1) { Q.s = 1; Q.stance = true; Q.lock = toWorld(W, Q.to); Q.settle = false; Q.age = 0; }
      }
      Q.pPrev = p; Q.age = (Q.age || 0) + dt;
    }
  }

  // ---------- pose: trunk, neck, tail, then leg IK ----------
  function pose(st, W) {
    const G = st.P, out = {}, pts = {};
    const ph = 2 * Math.PI * frac(st.phase), amp = Math.min(1, st.v / 0.6); // bob counts are whole numbers: frac keeps the angle small
    // each gait's own bobs, blended by weight: never blend a bob COUNT (it multiplies the phase, so a count going
    // from 2 to 1 sweeps the bob through many cycles within the 0.2 s blend: the trunk shook at trot <-> gallop)
    let heave = 0, pitch = 0, nod = 0;
    for (const n of GN) {
      const g = GAITS[n], w = st.w[n] || 0;
      if (w < 1e-4) continue;
      heave += w * g.heave * Math.cos(g.heaveN * ph - g.heavePh * 2 * Math.PI);
      pitch += w * g.pitch * deg * Math.sin(ph - g.pitchPh * 2 * Math.PI);
      nod += w * g.nod * deg * Math.sin(g.nodN * ph - g.nodPh * 2 * Math.PI);
    }
    heave *= amp; pitch *= amp; nod *= amp;
    // trunk lowers if a stance leg cannot reach (damped, capped)
    const root = add(ROOT0, [0, heave - st.drop, 0]);
    const Rt = mm(Rz(pitch), I3());
    const D = {};
    D.Root = Rt; D.Back = Rt; D.Pelvis = mm(Rt, Rz(-0.3 * pitch)); D.Chest = mm(Rt, Rz(0.2 * pitch));
    const neck = (G.neckUp + 0) * deg;
    D.Neck1 = mm(D.Chest, Rz(-0.4 * nod + neck * 0.5)); D.Neck2 = mm(D.Neck1, Rz(-0.3 * nod + neck * 0.5)); D.Head = mm(D.Neck2, Rz(-0.3 * nod - neck));
    // tail: the hair streams back with the airflow (it grows with speed squared), is carried higher by the gait, a wave
    // runs down it and the tip lags the root. Angles from hanging straight down, in the pelvis frame (+ = back / up).
    // (A first version turned the tail FORWARD with a positive lift: at the gallop its end swung 0.5 m under the horse.)
    const dt = st.dtLast || 1 / 60, vv = Math.abs(st.v), wind = vv * vv / (vv * vv + 36), nT = TAILS.length;
    st.tailA = st.tailA || TAIL0.map((t) => t.a); st.tailL = st.tailL || TAIL0.map(() => 0);
    const ff = 1.2 + 3.3 * wind; // flutter, Hz
    for (let i = 0; i < nT; i++) {
      const u = nT > 1 ? i / (nT - 1) : 0, wave = 2 * Math.PI * ff * st.t;
      const stream = lerp(TAIL0[i].a, (55 + 30 * u) * deg, wind), carry = amp * G.tailLift * deg * (1 - 0.6 * u);
      // only the slow part lags (a 0.3 s lag on a 3.5 Hz flutter left 15 % of it: the tail end moved 2 cm sideways)
      const k = 1 - Math.exp(-dt / (0.06 + 0.05 * i)); // the tip follows later than the root
      st.tailA[i] += (stream + carry - st.tailA[i]) * k;
      st.tailL[i] = wind * (5 + 20 * u) * deg * Math.sin(0.77 * wave - 2.8 * Math.PI * u + 1.3) + amp * G.tail * deg * (0.4 + 0.6 * u) * Math.sin(ph + 0.8 - 1.5 * u);
      st.tailV = st.tailV || []; st.tailV[i] = wind * (4 + 12 * u) * deg * Math.sin(wave - 2.4 * Math.PI * u);
    }
    for (let i = 0; i < nT; i++) {
      const a = st.tailA[i] + st.tailV[i], l = st.tailL[i], want = [-Math.sin(a) * Math.cos(l), -Math.cos(a) * Math.cos(l), Math.sin(l)];
      D[TAILS[i]] = mm(rotTo(mv(D.Pelvis, TAIL0[i].dir), mv(D.Pelvis, want)), D.Pelvis);
    }
    // positions of the trunk bones' heads (FK from the rest offsets)
    const H = {}; H.Root = root;
    const fk = (n) => { const b = byName[n], p = b.parent; H[n] = add(H[p], mv(D[p], sub(head(n), head(p)))); };
    for (const n of ['Back', 'Pelvis', 'Chest', 'Neck1', 'Neck2', 'Head'].concat(TAILS)) fk(n);
    const lat = mv(Rt, [0, 0, 1]), fwd = mv(Rt, [1, 0, 0]);
    let need = 0;
    for (const k in LEGS) {
      const L = LEGS[k], Q = st.legs[k], P = L.rest, l = L.len;
      // hoof target (toe contact point) and hoof pitch
      let G0, th = 0, drop = 0;
      if (Q.stance) {
        G0 = toLocal(W, Q.lock);
        const p = frac(st.phase - G.off[k]), bt = st.beta || G.beta, q = clamp(p / Math.max(bt, 0.05), 0, 1);
        drop = G.drop * deg * Math.sin(Math.PI * q) * amp;               // fetlock sinks under load
        th = -G.hoofFlex * 0.35 * deg * smooth(clamp((q - 0.8) / 0.2, 0, 1)) * amp; // breakover: heel lifts about the toe
      } else {
        const a = Q.from, b = Q.to, e = smooth(Q.s);
        const hgt = (L.fore ? G.hFore : G.hHind) * Math.sin(Math.PI * Math.pow(Q.s, 0.8)) * (Q.settle ? 0.6 : 1);
        G0 = [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + hgt, lerp(a[2], b[2], e)];
        th = -G.hoofFlex * deg * Math.sin(Math.PI * Math.min(1, Q.s * 1.15)) * (Q.settle ? 0.6 : 1);
      }
      const Dh = Rz(th), Dp = Rz(th * (Q.stance ? 1 : 0.55) + drop); // + drop: the pastern lies flatter, the fetlock sinks
      const nP = P.length;
      const toe = G0, coffin = add(toe, mv(Dh, sub(P[nP - 2], P[nP - 1]))), fet = add(coffin, mv(Dp, sub(P[nP - 3], P[nP - 2])));
      const Dpar = L.fore ? D.Chest : D.Pelvis, parN = L.fore ? 'Chest' : 'Pelvis';
      const A = add(H[parN], mv(Dpar, sub(P[0], head(parN))));
      const out3 = [];
      if (L.fore) {
        // scapula swings about its top with the leg; then shoulder-elbow-fetlock is a two-bone chain whose lower bone
        // is the forearm + cannon (carpus locked in stance, folding forward in the swing)
        const restAE = sub(P[4], P[0]), nowAE = sub(fet, A);
        const legAng = ang2(mv(mT(Rt), nowAE)) - ang2(restAE);
        const kap = Q.stance ? L.k0 : lerp(L.k0, -G.carpus * deg, Math.sin(Math.PI * Math.min(1, Q.s * 1.1))); // the cannon folds back
        const lce = Math.sqrt(l[2] * l[2] + l[3] * l[3] + 2 * l[2] * l[3] * Math.cos(kap)), alpha = Math.atan2(l[3] * Math.sin(kap), l[2] + l[3] * Math.cos(kap));
        // the scapula follows the leg (half its swing); when the hoof is out of the arm's reach it turns further, up to
        // lining up with the hoof (a horse reaches forward with its shoulder blade)
        const Bof = (ps) => add(A, mv(mm(axisAngle(lat, ps), Rt), sub(P[1], P[0])));
        const reachB = (l[1] + lce) * 0.995;
        let psi = clamp(0.55 * legAng, -22 * deg, 22 * deg);
        if (Q.stance && len(sub(fet, Bof(psi))) > reachB) {
          const a0 = mv(Rt, sub(P[1], P[0])), a1 = sub(fet, A); // psi that lines the blade up with the hoof: closest B
          let lo = psi, hi = clamp(Math.atan2(dot(cross(a0, a1), lat), dot(a0, a1)), -50 * deg, 50 * deg);
          for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (len(sub(fet, Bof(m))) > reachB) lo = m; else hi = m; }
          psi = hi;
        }
        const B = Bof(psi);
        const BE = sub(fet, B), d0 = len(BE), dmax = (l[1] + lce) * 0.999, d = clamp(d0, Math.abs(l[1] - lce) + 1e-4, dmax);
        if (d0 > dmax && Q.stance) need = Math.max(need, d0 - dmax);
        const n = unit(cross(unit(BE), fwd)), cb = clamp((l[1] * l[1] + d * d - lce * lce) / (2 * l[1] * d), -1, 1);
        const C = add(B, mul(mv(axisAngle(n, -Math.acos(cb)), unit(BE)), l[1]));
        const Et = add(B, mul(unit(BE), d)); // where the chain actually ends (the target, unless out of reach)
        const Dd = add(C, mul(mv(axisAngle(n, -alpha), unit(sub(Et, C))), l[2])); // forearm = chord turned back by alpha
        out3.push(A, B, C, Dd, Et);
        Q.reach = d0 / dmax;
      } else {
        // pantograph: the cannon stays at its rest angle to the femur (reciprocal apparatus), so hip -> fetlock is a
        // two-bone chain: (femur + cannon) as one virtual bone of length m, then the tibia
        const AD = sub(fet, A), d0 = len(AD), dmax = (L.m + l[1]) * 0.999, d = clamp(d0, Math.abs(L.m - l[1]) + 1e-4, dmax);
        if (d0 > dmax && Q.stance) need = Math.max(need, d0 - dmax);
        const n = unit(cross(unit(AD), fwd)), cb = clamp((L.m * L.m + d * d - l[1] * l[1]) / (2 * L.m * d), -1, 1);
        const v1 = mv(axisAngle(n, Math.acos(cb)), unit(AD)), Pv = add(A, mul(v1, L.m));
        const u = mv(axisAngle(n, -L.g), v1), B = add(A, mul(u, l[0]));
        const Et = add(A, mul(unit(AD), d));
        const w = unit(sub(Et, Pv)), C = add(B, mul(w, l[1]));
        out3.push(A, B, C, Et);
        Q.reach = d0 / dmax;
      }
      // rotations: each bone turns its rest direction onto its new direction (twist taken from the trunk)
      const chainPts = out3.concat([]);
      const nUp = chainPts.length; // upper points end at the fetlock
      for (let i = 0; i < nUp - 1; i++) {
        const name = L.chain[i], r = unit(sub(P[i + 1], P[i])), now = unit(sub(chainPts[i + 1], chainPts[i]));
        D[name] = mm(rotTo(mv(Rt, r), now), Rt);
      }
      // pastern and hoof: from the fetlock actually reached (if the leg is short of its target the hoof follows it)
      const off = sub(chainPts[nUp - 1], fet);
      D[L.chain[nUp - 1]] = Dp; D[L.chain[nUp]] = Dh;
      pts[k] = { A, toe: add(toe, off), want: toe, fet: chainPts[nUp - 1] };
    }
    // a stance leg out of reach: lower the trunk in this same frame and solve again (at most 3 times, 9 cm)
    if (need > 1e-4 && (st.iter || 0) < 3 && st.drop < 0.09) { st.iter = (st.iter || 0) + 1; st.drop = Math.min(0.09, st.drop + need * 1.25); return pose(st, W); }
    st.iter = 0;
    out.D = D; out.root = root; out.pts = pts;
    return out;
  }
  // calibration: for each leg, the toe positions (on the ground, standing height) the leg can reach; the stance is
  // centred in that range and never longer than 70 % of it. Computed from the rig, so another horse mesh adapts.
  const CAL = { fore: { centre: 0.5, width: 1 }, hind: { centre: -0.5, width: 1 }, stMax: 1, legs: {} };
  {
    const ranges = {};
    for (const k in LEGS) {
      const ok = [], st = state(), W = { x: 0, z: 0, yaw: 0 };
      step(st, 1 / 60, W);
      for (let x = -2; x <= 2; x += 0.01) {
        st.legs[k].lock = [x, 0, LEGS[k].toe0[2]]; st.legs[k].stance = true; st.drop = 0;
        pose(st, W); if (st.legs[k].reach <= 1) ok.push(x);
      }
      ranges[k] = ok.length ? [ok[0], ok[ok.length - 1]] : [LEGS[k].toe0[0], LEGS[k].toe0[0]];
      CAL.legs[k] = ranges[k].map((v) => +v.toFixed(3));
    }
    for (const [key, a, b2] of [['fore', 'LF', 'RF'], ['hind', 'LH', 'RH']]) {
      const lo = Math.max(ranges[a][0], ranges[b2][0]), hi = Math.min(ranges[a][1], ranges[b2][1]);
      CAL[key] = { centre: (lo + hi) / 2, width: hi - lo };
    }
    CAL.stMax = 0.7 * Math.min(CAL.fore.width, CAL.hind.width);
  }
  function update(st, dt, W) { st.dtLast = dt; step(st, dt, W); return pose(st, W); }
  // FK of every bone head from the D's (what Spline will draw): for tests
  function fkHeads(o) {
    const Hh = { Root: o.root };
    for (const b of BONES) if (b.parent) Hh[b.name] = add(Hh[b.parent], mv(o.D[b.parent], sub(head(b.name), head(b.parent))));
    const tips = {};
    for (const k in LEGS) { const L = LEGS[k], last = L.chain[L.chain.length - 1], P = L.rest; tips[k] = add(Hh[last], mv(o.D[last], sub(P[P.length - 1], P[P.length - 2]))); }
    return { heads: Hh, toes: tips };
  }
  return { CAL, state, update, step, pose, fkHeads, LEGS, toWorld, toLocal, BONES, mm, mT, mv };
}
if (typeof module !== 'undefined') module.exports = { makeGait };
