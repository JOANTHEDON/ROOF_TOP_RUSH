// Document part: far cards, unlit, out of the fog (their bottom fades into the fog colour instead), turned with the
// heading and drifted a bounded amount. An empty slot gets a procedural stand-in, so the scene runs before the images.
KIT.part('horizon', async (kit) => {
  const cards = [];
  for (const c of CFG.horizon.cards) {
    const id = kit.id('Horizon ' + c.name);
    if (!id) throw new Error('missing Horizon ' + c.name + ': run the horizon recipe first');
    const tex = await kit.texture(c.slot);
    if (tex && c.tiles > 1) { tex.wrapS = kit.three.RepeatWrapping; tex.needsUpdate = true; }
    await kit.apply(new RegExp('^Horizon ' + c.name + '$'), ({ three, t, col }) => {
      const m = new three.MeshBasicNodeMaterial(), uv = t.uv(), v = uv.y, fog = col(CFG.fog.color);
      const ground = t.smoothstep(0, c.fade, v); // 0 at the card's foot: the fog colour, no hard line
      if (c.kind === 'sky') {
        const g = t.smoothstep(0.15, 0.9, v);
        let rgb = t.mix(fog, col(c.sky), g);
        if (tex) { // the image as detail, divided by its own mean (top mip): the gradient keeps the colours
          const s = t.texture(tex, uv), mean = t.texture(tex, t.vec2(0.5, 0.5)).level(12);
          const lum = (x) => t.dot(x.rgb, t.vec3(0.299, 0.587, 0.114));
          rgb = rgb.mul(t.mix(t.float(1), lum(s).div(lum(mean).max(0.02)).clamp(0.4, 1.8), g.mul(0.5).add(0.15)));
        }
        m.colorNode = t.mix(fog, rgb, ground);
      } else if (tex) {
        const s = t.texture(tex, uv), rgb = c.gamma === 1 ? s.rgb : s.rgb.pow(c.gamma);
        m.colorNode = t.mix(fog, rgb, ground);
        m.opacityNode = s.a;
        m.alphaTest = 0.02;
      } else { // stand-in ridge line until an image is placed on the slot
        const x = uv.x.mul(6.2832 / c.tiles);
        const ridge = t.float(0.42).add(t.mx_noise_float(t.vec3(x.mul(2), 0, 1)).mul(0.2)).add(t.mx_noise_float(t.vec3(x.mul(9), 0, 2)).mul(0.06));
        m.colorNode = t.mix(fog, col(c.far), ground.mul(0.85));
        m.opacityNode = t.smoothstep(ridge, ridge.sub(0.01), v);
        m.alphaTest = 0.5;
      }
      m.transparent = true; m.depthWrite = false; m.fog = false; m.side = three.DoubleSide;
      m.maskShadowNode = t.float(0).greaterThan(1);
      return m;
    });
    cards.push([id, c]);
  }
  const E = CFG.camera.eye;
  return (s) => {
    for (const [id, c] of cards) {
      if (!c.follow && !c.drift) continue;
      const dx = Math.max(-c.maxDrift, Math.min(c.maxDrift, s.lateral * c.drift));
      spline.updateObject(id, { position: { x: E[0] + dx, y: 0, z: E[2] }, rotation: { x: 0, y: s.heading * c.follow, z: 0 } });
    }
  };
});
