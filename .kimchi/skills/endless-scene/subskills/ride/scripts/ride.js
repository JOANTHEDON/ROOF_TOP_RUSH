// Document part: scroll the road surface, recycle the bank pieces, sway the tufts, wander the hero anchor.
// Sets KIT.state.lateral and .heading (degrees) for the parts after it (horizon, speed-fx).
KIT.part('ride', async (kit) => {
  const R = CFG.ride, P = R.piece, LOOP = P * R.pieces, letters = 'ABCDEFGH';
  const banks = [];
  for (const side of ['L', 'R']) for (let k = 0; k < R.pieces; k++) {
    const id = kit.id('Bank ' + side + ' ' + letters[k]);
    if (!id) throw new Error('missing Bank ' + side + ' ' + letters[k] + ': run the ride recipes first');
    banks.push([id, k]);
  }
  const anchor = kit.id('Hero Anchor');
  const U = kit.U;

  // Road: the surface scrolls by the distance ridden (uv.y is the distance ahead), so the strip itself never moves.
  await kit.apply(/^Ride Road$/, ({ three, t, col }) => {
    const m = new three.MeshStandardNodeMaterial(), uv = t.uv(), q = uv.y.add(U.distance);
    const grain = t.mx_noise_float(t.vec3(uv.x.mul(R.roadWidth * 0.2), q.mul(0.2), 0)).mul(0.5).add(0.5);
    const blotch = t.mx_noise_float(t.vec3(uv.x.mul(3), q.mul(0.01), 4)).mul(0.5).add(0.5);
    const edge = t.smoothstep(0.012, 0.0, t.min(uv.x.sub(0.07).abs(), uv.x.sub(0.93).abs()));
    const dash = t.step(t.fract(q.div(R.dash)), 0.45).mul(t.smoothstep(0.012, 0.0, uv.x.sub(0.5).abs()));
    m.colorNode = t.mix(col(R.palette.road).mul(t.float(0.82).add(grain.mul(0.12)).add(blotch.mul(0.1))), col(R.palette.mark), edge.add(dash).min(1));
    m.roughness = 0.92; m.metalness = 0;
    return m;
  });

  // Tufts: blades sway in the vertex stage; the phase comes from the local position, which scrolls with the piece.
  // Lit with an up normal: a double-sided blade with its own normal goes black where that normal faces away.
  await kit.apply(/^Tufts [LR] [A-H]$/, ({ three, t, col, placed }) => {
    const m = new three.MeshStandardNodeMaterial(), uv = t.uv(), p = t.positionLocal, v = uv.y;
    const ph = p.x.mul(0.045).add(p.z.mul(0.03)), bend = v.mul(v).mul(R.dressing.sway);
    const sway = t.vec3(t.sin(t.time.mul(1.3).add(ph)).add(t.sin(t.time.mul(2.9).add(ph.mul(2.3))).mul(0.3)), 0, t.cos(t.time.mul(1.1).add(ph)).mul(0.5));
    m.positionNode = placed(p.add(sway.mul(bend)));
    m.colorNode = t.mix(col(R.palette.tuft).mul(0.55), col(R.palette.tuft).mul(1.25), v.pow(1.3));
    m.emissiveNode = col(R.palette.tuft).mul(0.08);
    m.normalNode = t.transformNormalToView(t.vec3(0, 1, 0));
    m.roughness = 0.95; m.side = three.DoubleSide;
    return m;
  });

  const W = R.wander, S = CFG.clock.unitSpeed;
  const wander = (rt) => W.a1 * Math.sin(rt * W.f1) + W.a2 * Math.sin(rt * W.f2 + W.p2);
  return (s) => {
    for (const [id, k] of banks) spline.updateObject(id, { position: { x: 0, y: 0, z: R.zFront + ((k * P + s.d) % LOOP) } });
    const x = wander(s.rideTime), vx = (wander(s.rideTime + 0.01) - wander(s.rideTime - 0.01)) / 0.02;
    s.lateral = x;
    s.heading = Math.atan2(-vx, S) * 57.29578; // travelling -z, a drift toward +x is a negative yaw
    if (anchor) spline.updateObject(anchor, { position: { x, y: R.heroY, z: R.heroZ }, rotation: { x: 0, y: s.heading, z: s.heading * R.lean * (1 + s.rush) } });
  };
});
