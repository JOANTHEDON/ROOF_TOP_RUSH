// Document part: one cut-out material per sprite part. The part's rect (or its frame loop) is read from the sheet;
// alpha cuts the plane and its shadow; a normal bulged from the silhouette gives it volume; a 12 fps boil, a swing
// about the pivot and a lean of the top give it life. Per-instance phase from world x and y (z scrolls on a treadmill).
KIT.part('sprites', async (kit) => {
  const missing = [];
  for (const s of CFG.sprites.sheets) {
    const tex = await kit.texture(s.slot);
    if (!tex) missing.push(s.slot);
    for (const n of Object.keys(s.parts)) {
      const p = s.parts[n], re = new RegExp('^Sprite ' + s.name + ' ' + n + '( |$)');
      if (!tex) { for (const o of kit.named(re)) spline.updateObject(o.id, { visible: false }); continue; }
      await kit.apply(re, ({ three, t, placed }) => {
        const m = new three.MeshStandardNodeMaterial(), uv = t.uv(), wp = t.modelWorldMatrix.mul(t.vec4(0, 0, 0, 1));
        const ph = t.fract(t.sin(wp.x.mul(12.9898).add(wp.y.mul(4.1))).mul(43758.5453));
        let u0 = t.float(p.rects[0][0]), v0 = t.float(p.rects[0][1]);
        if (p.rects.length > 1) { // a frame loop: every frame has the same size, aligned on the foot by key.mjs
          const fr = t.mod(t.floor(t.time.mul(p.fps).add(ph.mul(p.rects.length))), p.rects.length);
          const pick = (k) => p.rects.reduce((acc, r, i) => acc.add(t.float(1).sub(t.min(t.abs(fr.sub(i)), 1)).mul(r[k])), t.float(0));
          u0 = pick(0); v0 = pick(1);
        }
        const du = p.rects[0][2], dv = p.rects[0][3];
        const at = (q) => t.vec2(q.x.mul(du).add(u0), q.y.mul(dv).add(v0));
        // an unkeyed sheet (s.screen): alpha from the screen colour's dominance, and its spill pulled down
        const comps = (x) => [x.r, x.g, x.b], S = s.screen;
        const weakMax = (x) => S.weak.map((c) => comps(x)[c]).reduce((a, b) => t.max(a, b));
        const alphaOf = (x) => (S ? x.a.mul(t.float(1).sub(t.smoothstep(0.08, 0.22, S.strong.map((c) => comps(x)[c]).reduce((a, b) => t.min(a, b)).sub(weakMax(x))))) : x.a);
        const raw = t.texture(tex, at(uv));
        const s0 = { rgb: S ? t.vec3(...comps(raw).map((v, c) => (S.strong.includes(c) ? t.min(v, weakMax(raw)) : v))) : raw.rgb, a: alphaOf(raw) };
        const rgb = p.gamma === 1 ? s0.rgb : s0.rgb.pow(p.gamma);
        // volume: the alpha gradient at four radii (sheet pixels), clamped to the part so a rect edge is not a rim
        const aT = (dx, dy) => alphaOf(t.texture(tex, at(t.vec2(uv.x.add(dx), uv.y.add(dy)).clamp(0, 1))));
        const grad = (r) => t.vec2(aT(r / p.px[0], 0).sub(aT(-r / p.px[0], 0)), aT(0, r / p.px[1]).sub(aT(0, -r / p.px[1])));
        const g = grad(3).add(grad(6)).add(grad(10)).add(grad(14)).mul(0.55 * p.bulge);
        m.normalNode = t.transformNormalToView(t.normalize(t.vec3(g.x.negate(), g.y.negate(), 1)));
        m.colorNode = rgb; m.emissiveNode = rgb.mul(p.glow); m.roughness = 0.9; m.metalness = 0;
        m.opacityNode = s0.a; m.alphaTest = 0.5; m.side = three.DoubleSide;
        m.maskShadowNode = p.shadow ? s0.a.greaterThan(0.5) : t.float(0).greaterThan(1); // the shadow has the part's shape
        let q = t.positionLocal;
        if (p.boil) { const step = t.floor(t.time.mul(12)).mul(0.37); q = q.add(t.vec3(t.mx_noise_float(t.vec3(uv.mul(2.5), step)), t.mx_noise_float(t.vec3(uv.mul(2.5).add(9.1), step)), 0).mul(p.boil)); }
        if (p.swing) { // about the pivot, which is the plane's origin
          const a = t.sin(t.time.mul(6.2832 * p.hz).add(ph.mul(6.2832))).mul(p.swing / 57.29578), c = t.cos(a), sn = t.sin(a);
          q = t.vec3(q.x.mul(c).sub(q.y.mul(sn)), q.x.mul(sn).add(q.y.mul(c)), q.z);
        }
        if (p.lean) q = q.add(t.vec3(t.sin(t.time.mul(1.1).add(ph.mul(6.2832))).mul(p.lean).mul(uv.y.mul(uv.y)), 0, 0));
        if (p.boil || p.swing || p.lean) m.positionNode = placed(q);
        return m;
      });
    }
  }
  if (missing.length) kit.banner('Sprites hidden until an image is dropped on: ' + missing.join(', '));
});
