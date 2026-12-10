// Shared runtime of the scene document (compose.mjs puts it first). Plain browser JS, no imports.
// One clock: distance is integrated once from the speed table in CFG.clock; every part reads KIT.state and the shared
// uniforms (U.distance, U.rideTime, U.rush, U.heading) instead of wall time, so a frozen capture freezes every layer.
// Freeze for a capture: window.KIT_FREEZE = 9 (seconds into the speed table); back to live: window.KIT_FREEZE = null.
const KIT = (() => {
  const parts = [];
  const state = { t: 0, dt: 0, d: 0, rideTime: 0, rush: 0, heading: 0, lateral: 0, speed: 0 };
  const kit = { state, U: {}, all: [], byName: {}, three: null, t: null };

  kit.banner = (lines) => {
    let el = document.getElementById('kit-banner');
    if (!el) {
      el = document.createElement('output');
      el.id = 'kit-banner';
      el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;max-width:80vw;background:#402020;color:#fff;font:14px system-ui;padding:8px;white-space:pre-wrap;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent += (el.textContent ? '\n' : '') + [].concat(lines).join('\n');
  };
  kit.part = (name, setup) => parts.push({ name, setup });
  kit.id = (name) => { const o = kit.byName[name]; return o ? o.id : null; };
  kit.named = (re) => kit.all.filter((o) => re.test(o.name));
  kit.texture = async (slot) => { try { const r = await spline.getTexture(slot); return r ? r.texture : null; } catch (e) { return null; } };
  kit.uniform = (name, value = 0) => kit.U[name] || (kit.U[name] = kit.t.uniform(value));

  // TSL helpers handed to every material builder.
  kit.helpers = (three) => {
    const t = three.tsl;
    const col = (hex) => t.color(new three.Color(hex));
    const hash3 = (p) => t.fract(t.sin(t.dot(p, t.vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
    // A position moved in the vertex stage is also written to positionPrevious, or temporal AA ghosts it.
    const placed = (w) => t.Fn((b) => { const q = t.vec3(w).toVar(); if (b && b.needsPreviousData && b.needsPreviousData()) t.positionPrevious.assign(q); return q; })();
    // A plane moved onto a quad just past the near plane, filling the screen: never culled, follows every camera move.
    const unproject = (x, y) => { const v = t.cameraProjectionMatrixInverse.mul(t.vec4(x, y, 0.5, 1)); return v.xyz.div(v.w); };
    const screenQuad = (ndc) => placed(t.cameraWorldMatrix.mul(t.vec4(unproject(ndc.x, ndc.y), 1)).xyz);
    const toNdc = (w) => { const c = t.cameraProjectionMatrix.mul(t.cameraViewMatrix).mul(w); return c.xy.div(c.w); };
    const noShadow = () => t.float(0).greaterThan(1);
    return { three, t, col, hash3, placed, unproject, screenQuad, toNdc, noShadow };
  };

  // One material per rule, set on every object whose name matches; failures are collected, never silent.
  const failures = [];
  kit.material = (build) => spline.createCustomMaterial((three) => build(kit.helpers(three)));
  kit.apply = async (re, build) => {
    const hits = kit.named(re);
    if (!hits.length) return 0;
    try {
      const m = await kit.material(build);
      await Promise.all(hits.map((o) => spline.setMaterial(o.id, m)));
    } catch (e) { failures.push(String(re) + ': ' + (e && e.message || e)); }
    return hits.length;
  };

  // Speed table: cruise, then a rush every `period` seconds, eased in over `up` and out over `down` (seconds into the
  // period). Distance is integrated once into a table, so any time (a frozen one too) gives the same distance.
  kit.pace = (c) => {
    const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    const rushAt = (t) => { const p = ((t % c.period) + c.period) % c.period; return smooth(c.up[0], c.up[1], p) * (1 - smooth(c.down[0], c.down[1], p)); };
    const dt = c.dt || 1 / 60, n = Math.round(c.period / dt), dist = [0];
    for (let i = 0; i < n; i++) dist.push(dist[i] + c.unitSpeed * (c.cruise + (c.rush - c.cruise) * rushAt((i + 0.5) * dt)) * dt);
    return (t) => {
      const k = Math.floor(t / c.period), x = (t - k * c.period) / dt, i = Math.min(n - 1, Math.floor(x)), f = x - i;
      const r = rushAt(t);
      return { d: k * dist[n] + dist[i] + (dist[i + 1] - dist[i]) * f, rush: r, speed: c.unitSpeed * (c.cruise + (c.rush - c.cruise) * r) };
    };
  };

  kit.start = async () => {
    await spline.ready;
    await spline.createCustomMaterial((three) => { kit.three = three; kit.t = three.tsl; return new three.MeshBasicNodeMaterial(); });
    for (const n of ['distance', 'rideTime', 'rush', 'heading']) kit.uniform(n, 0);
    kit.all = await spline.getAllObjects();
    for (const o of kit.all) if (!kit.byName[o.name]) kit.byName[o.name] = o;
    for (const o of kit.named(/^Texture Slots$/)) spline.updateObject(o.id, { visible: false });
    const ticks = [];
    for (const p of parts) {
      try { const tick = await p.setup(kit); if (tick) ticks.push([p.name, tick]); }
      catch (e) { failures.push(p.name + ': ' + (e && e.message || e)); }
    }
    if (failures.length) kit.banner(['Scene document:'].concat(failures.slice(0, 8)));
    const at = kit.pace(CFG.clock);
    const t0 = performance.now();
    let last = null;
    const frame = (now) => {
      const live = typeof window.KIT_FREEZE !== 'number';
      state.t = live ? (now - t0) / 1000 : window.KIT_FREEZE;
      state.dt = last === null ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const r = at(state.t);
      state.d = r.d; state.rush = r.rush; state.speed = r.speed; state.rideTime = r.d / CFG.clock.unitSpeed;
      kit.U.distance.value = state.d; kit.U.rideTime.value = state.rideTime; kit.U.rush.value = state.rush;
      for (const [name, tick] of ticks) {
        try { tick(state); } catch (e) { kit.banner(name + ' stopped: ' + (e && e.message || e)); return; }
      }
      kit.U.heading.value = state.heading;
      requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', () => { last = null; });
    requestAnimationFrame(frame);
  };
  return kit;
})();
