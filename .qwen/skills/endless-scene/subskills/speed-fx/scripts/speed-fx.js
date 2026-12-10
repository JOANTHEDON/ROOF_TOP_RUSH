// Document part: speed lines and film grain on screen planes, and the camera rig (push, rush pose, bank, shake,
// automatic cuts with an eased swing, a zoom punch and an impact). Everything reads the shared clock, so the lines,
// the camera and the world rise and fall together. window.KIT_CUT(-1 | 0 | 1) cuts to a shot by hand.
KIT.part('speedFx', async (kit) => {
  const F = CFG.speedFx, U = kit.U, burst = kit.uniform('burst', 0), focusX = kit.uniform('focusX', 0);
  const L = F.lines, G = F.grain;

  if (L) await kit.apply(/^Speed Lines$/, ({ three, t, col, hash3, screenQuad, unproject, toNdc }) => {
    const m = new three.MeshBasicNodeMaterial(), uv = t.uv(), ndc = uv.mul(2).sub(1);
    m.positionNode = screenQuad(ndc);
    const corner = unproject(1, 1), asp = corner.x.div(corner.y);
    // strands radiate from the road's vanishing point, and keep clear of the hero and of the sky band
    const fc = toNdc(t.vec4(focusX.mul(0.3).add(L.focus[0]), L.focus[1], L.focus[2], 1)), fr = toNdc(t.vec4(focusX.add(L.clear[0]), L.clear[1], L.clear[2], 1));
    const q = ndc.sub(fc).mul(t.vec2(asp, 1)), r = t.length(q);
    const step = t.floor(t.time.mul(L.fps)), cell = t.atan(q.y, q.x).div(6.2832).add(0.5).mul(L.strands), id = t.floor(cell);
    const h1 = hash3(t.vec3(id, step, 1)), h2 = hash3(t.vec3(id, step, 2)), h3 = hash3(t.vec3(id, step, 3));
    const on = t.step(h1, U.rush.mul(0.6).add(burst.mul(0.5)).add(L.base)); // h1 in [0, 1): a threshold of 0 shows none
    const across = t.fract(cell).sub(0.5).add(t.mx_noise_float(t.vec3(r.mul(5), id, step.mul(0.3))).mul(0.16)).abs();
    const w = h2.mul(0.26).add(0.08), core = t.smoothstep(w, w.mul(0.3), across), line = core.add(t.smoothstep(w.mul(2.6), w, across).mul(0.12));
    const r0 = h3.mul(0.35).add(t.float(0.55).sub(U.rush.mul(0.15))), along = t.smoothstep(r0, r0.add(0.3), r);
    const seg = t.fract(r.mul(h1.mul(0.8).add(0.7)).sub(t.time.mul(U.rush.mul(2.2).add(0.4))).add(h3.mul(7)));
    const dash = t.smoothstep(0, 0.06, seg).mul(t.smoothstep(0.7, 0.45, seg));
    const sky = t.smoothstep(0.02, 0.25, q.y).mul(t.smoothstep(1.35, 0.85, q.x.abs())).max(t.smoothstep(1 - 2 * L.skyTop - 0.15, 1 - 2 * L.skyTop + 0.2, ndc.y));
    const clear = t.smoothstep(L.clearRadius * 0.7, L.clearRadius * 1.25, t.length(ndc.sub(fr).mul(t.vec2(asp.mul(1.6), 0.8))));
    m.colorNode = t.mix(col(L.edge), col(L.color), core);
    m.opacityNode = line.min(1).mul(along).mul(dash).mul(on).mul(sky.oneMinus()).mul(clear).mul(U.rush.mul(0.7).add(burst.mul(0.8)).add(L.base).min(1));
    m.transparent = true; m.depthWrite = false; m.depthTest = false; m.fog = false; m.side = three.DoubleSide;
    m.maskShadowNode = t.float(0).greaterThan(1);
    return m;
  });

  if (G) await kit.apply(/^Film Grain$/, ({ three, t, col, hash3, screenQuad }) => {
    const m = new three.MeshBasicNodeMaterial(), uv = t.uv(), ndc = uv.mul(2).sub(1);
    m.positionNode = screenQuad(ndc);
    // grain cells of `cell` px or more, redrawn at `fps`: finer or every-frame grain is averaged away by temporal AA
    const px = t.screenCoordinate.xy, step = t.floor(t.time.mul(G.fps));
    const sp = hash3(t.vec3(t.floor(px.div(G.cell)), step)).sub(0.5);
    const vig = t.smoothstep(0.75, 1.45, t.length(ndc.mul(t.vec2(0.9, 1))));
    const light = sp.max(0).mul(0.1 * G.amount), dark = sp.negate().max(0).mul(0.12 * G.amount).add(vig.mul(G.vignette));
    const a = light.add(dark).min(0.6);
    m.colorNode = t.mix(col(G.dark), col(G.light), light.div(a.max(0.0001))); m.opacityNode = a;
    m.transparent = true; m.depthWrite = false; m.depthTest = false; m.fog = false; m.side = three.DoubleSide;
    m.maskShadowNode = t.float(0).greaterThan(1);
    return m;
  });

  const C = F.camera, X = F.cuts, cam = kit.id(CFG.camera.name);
  if (!cam) throw new Error('missing camera ' + CFG.camera.name);
  const lookEuler = (e, tg) => { // XYZ Euler of a camera at e looking at tg, no roll (the camera looks down -z)
    const z = [e[0] - tg[0], e[1] - tg[1], e[2] - tg[2]], zl = Math.hypot(...z); z.forEach((v, i) => (z[i] = v / zl));
    const x = [z[2], 0, -z[0]], xl = Math.hypot(...x); x.forEach((v, i) => (x[i] = v / xl));
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return { x: Math.atan2(-z[1], z[2]) * 57.29578, y: Math.asin(Math.max(-1, Math.min(1, z[0]))) * 57.29578, z: Math.atan2(-y[0], x[0]) * 57.29578 };
  };
  const swing = (q, yaw) => { // yaw about +y around the cut pivot
    const P = X.pivot, x = q[0] - P[0], z = q[2] - P[2], c = Math.cos(yaw), s = Math.sin(yaw);
    return [x * c + z * s + P[0], q[1], -x * s + z * c + P[2]];
  };
  const between = (r) => r[0] + Math.random() * (r[1] - r[0]);
  const cine = { shot: 0, from: 0, to: 0, t0: -10, impact: -10, dur: X.dur, fast: true, next: 6, hold: 0 };
  const cut = (shot, now, rush) => {
    if (shot === cine.shot) return;
    cine.fast = rush > X.fastRush; cine.dur = cine.fast ? X.dur : X.slowDur;
    cine.from = cine.yaw || 0; cine.to = shot * X.side; cine.shot = shot; cine.t0 = now;
    cine.impact = cine.fast ? now + cine.dur * 0.45 : -10; // the impact lands mid-swing, where a sprite view would swap
  };
  window.KIT_CUT = (shot) => cut(Math.max(-1, Math.min(1, shot | 0)), kit.state.t, kit.state.rush);
  const dir = CFG.camera.aim.map((v, i) => v - CFG.camera.eye[i]), dl = Math.hypot(...dir);
  const hl = Math.hypot(dir[0], dir[2]), fwd = [dir[0] / hl, 0, dir[2] / hl], right = [-fwd[2], 0, fwd[0]]; // any travel direction

  return (s) => {
    const now = s.t, rush = s.rush;
    if (X.auto) { // fast cuts only while racing; back behind the hero when the rush fades
      if (cine.shot === 0 && now > cine.next && rush > X.fastRush) { cut(Math.random() < 0.5 ? -1 : 1, now, rush); cine.hold = now + between(X.hold); }
      else if (cine.shot !== 0 && (now > cine.hold || rush < 0.3)) { cut(0, now, rush); cine.next = now + between(X.gap); }
    }
    const u = Math.min(1, Math.max(0, (now - cine.t0) / cine.dur)), ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    cine.yaw = cine.from + (cine.to - cine.from) * ease;
    const push = C.push[0] * 0.5 * (1 - Math.cos(2 * Math.PI * now / C.push[1]));
    const base = CFG.camera.eye.map((v, i) => v + dir[i] / dl * push);
    const eye = swing(base, cine.yaw), aim = swing(CFG.camera.aim, cine.yaw);
    // rush pose: farther back (rushCloser <= 0), a little lower, looking a little down; a shake that grows with the rush
    const sh = rush * C.shake * (Math.sin(now * 23.1) + 0.6 * Math.sin(now * 37.7 + 1));
    const side = rush * C.shake * 0.7 * Math.sin(now * 29.3);
    eye[1] += -C.rushDrop * rush + sh;
    for (const i of [0, 2]) eye[i] += fwd[i] * C.rushCloser * rush + right[i] * side;
    aim[1] += -dl * Math.tan(C.rushPitch * rush / 57.29578);
    // the cut: a zoom punch toward the pivot mid-swing, an impact shake that dies in ~0.5 s, a burst of lines
    const ia = now - cine.impact, imp = ia >= 0 && ia < 1.2 ? Math.exp(-ia * 6) : 0, punch = cine.fast && u < 1 ? Math.sin(Math.PI * u) * X.punch : 0;
    const P = X.pivot, toP = [P[0] - eye[0], P[1] - eye[1], P[2] - eye[2]], tl = Math.hypot(...toP);
    for (let i = 0; i < 3; i++) eye[i] += toP[i] / tl * punch;
    for (const i of [0, 2]) eye[i] += right[i] * imp * 1.6 * Math.sin(now * 41);
    eye[1] += imp * 1.2 * Math.sin(now * 53 + 1);
    burst.value = ia >= 0 && ia < 1.5 ? Math.exp(-ia * 3.5) : 0;
    focusX.value = s.lateral;
    const rot = lookEuler(eye, aim);
    rot.z += -s.heading * (C.bank + C.rushBank * rush) + imp * 2.2 * Math.sin(now * 37);
    spline.updateObject(cam, { position: { x: eye[0], y: eye[1], z: eye[2] }, rotation: rot });
  };
});
