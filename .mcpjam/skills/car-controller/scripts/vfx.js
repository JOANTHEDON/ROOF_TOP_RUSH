// ===== 5. SMOKE, DUST, SPARKS AND FLAMES ==============================================================================
// Tyre smoke where a tyre slides, spins or is held locked, dust lifted behind the rear wheels at speed, sparks where
// the body meets the road, and flames at the exhausts under power. Like section 4 this READS the car (`car.out`, its
// pose, its body, where each wheel meets the ground) and never writes to it. Each effect has its entry in
// SETTINGS.vfx and is left out when that entry is false.
// A puff is one quad of a mesh made ONCE at load: making an object while driving takes about 0.2 s. The four corners
// of a quad sit on the same point, and the material opens them toward the camera, then grows, lifts and fades the
// puff from its age. So a puff costs one write when it is born and nothing afterwards: no scene write per frame.
// Both effects need a custom material; where those are refused (viewer embeds) they are left out and the car drives
// the same.
function startVfx(car) {
  const VFX = SETTINGS.vfx, out = car.out, UNIT = car.unit;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const DEAD = -1e6, LEVELS = 15, STEPS = 32, FASTEST = 40; // a birth time no clock reaches; how finely a puff's strength and its starting velocity are stored; the fastest start, m/s
  if (VFX.smoke) tyreSmoke(VFX.smoke);
  if (VFX.dust) wheelDust(VFX.dust);
  if (VFX.sparks) scrapeSparks(VFX.sparks);
  if (VFX.exhaust) exhaustFlames(VFX.exhaust);

  // --- A pool of puffs ----------------------------------------------------------------------------------------------
  // What a quad stores: its birth place in x and z, its birth TIME in y (the ground's height is known, so y is free),
  // and in its uv the corner (0 or 1 each way) plus twice a whole number: on u the velocity it starts with (a share
  // of the car's, which it loses in half a second: smoke is dragged along before it hangs), on v its strength level.
  // Everything else (size, lift, drift, look) is worked out in the material from those and from one clock. Quads 0
  // and 1 are never used: they stay far away on each side, so the mesh's bounds are wide and it is not culled
  // wherever the car goes.
  async function makePuffs(name, P, look) { // look: another material for the same pool (the sparks); it must set pool.clock
    const count = Math.max(8, Math.round(P.puffs)) + 2, pool = { clock: null, next: 2, live: 0, changed: false };
    const material = await spline.createCustomMaterial(look ? (three) => look(three, pool) : (three) => {
      const T = three.tsl, m = new three.MeshBasicNodeMaterial(), born = T.positionGeometry || T.attribute('position', 'vec3'), corner = T.uv();
      // Worked out once per corner and carried across the quad. A dice roll must not be redone per pixel: it would sparkle.
      const carried = (node) => (T.varying ? T.varying(node) : node.toVarying ? node.toVarying() : node);
      const dice = (n) => T.fract(T.sin(born.x.mul(0.0131).add(born.z.mul(0.0173)).add(born.y.mul(7.31)).add(n * 1.7)).mul(43758.5453));
      pool.clock = T.uniform(0);
      const level = T.floor(corner.y.mul(0.5)), start = T.floor(corner.x.mul(0.5)), across = corner.x.sub(start.mul(2)).sub(0.5), upward = corner.y.sub(level.mul(2)).sub(0.5);
      const age = pool.clock.sub(born.y), life = dice(1).mul(0.6).add(0.7).mul(P.life), spent = T.clamp(age.div(life), 0, 1);
      const alive = T.step(0, age).mul(T.step(age, life)); // a dead quad stays folded to a point: nothing is drawn
      const size = T.mix(T.float(P.size[0]), T.float(P.size[1]), T.pow(spent, 0.6)).mul(dice(2).mul(0.4).add(0.8)).mul(UNIT).mul(alive);
      const thrown = T.vec2(start.sub(T.floor(start.div(STEPS)).mul(STEPS)), T.floor(start.div(STEPS))).div(STEPS - 1).sub(0.5).mul(2 * FASTEST * UNIT * 0.45).mul(T.float(1).sub(T.exp(age.div(-0.45)))); // how far its starting velocity takes it
      const drift = T.vec2(dice(3).sub(0.5), dice(4).sub(0.5)).mul(P.spread * UNIT).mul(age).add(thrown).mul(alive); // a dead quad does not wander off
      // The centre stays 0.42 of the size above the ground: the soft rim reaches the floor, the body does not cut into it.
      const lift = age.mul(alive).mul(P.rise * UNIT).mul(T.float(1).sub(spent.mul(0.5))).add(size.mul(0.42)).add(car.groundHeight);
      const centre = T.vec3(born.x.add(drift.x), lift, born.z.add(drift.y));
      const toCamera = T.cameraPosition.sub(centre), far = T.length(toCamera), facing = toCamera.div(far);
      const right = T.normalize(T.cross(T.vec3(0, 1, 0), facing)), top = T.cross(facing, right);
      m.positionNode = centre.add(right.mul(across.mul(size))).add(top.mul(upward.mul(size)));
      m.castShadowPositionNode = T.vec3(0, 0, 0); // no shadow: in the shadow pass the camera is the light, and the quads would turn to it
      // A puff within 1.5 m of the camera is not drawn, and comes in up to 4 m: the chase camera drives through its own trail.
      const gain = level.add(1).div(LEVELS + 1).mul(T.smoothstep(1.5 * UNIT, 4 * UNIT, far));
      const kept = carried(T.vec3(spent, dice(5), gain)), turn = kept.y.mul(6.2832);
      // The shape: three soft lobes turned by the puff's own dice roll, so that no two puffs match and none is a disc.
      const p = T.vec2(across, upward).mul(2);
      const lobe = (i) => { const d = p.sub(T.vec2(T.cos(turn.add(i * 2.0944)), T.sin(turn.add(i * 2.0944))).mul(0.3)), b = T.clamp(T.float(1).sub(T.dot(d, d).div(0.46)), 0, 1); return b.mul(b); };
      const body = T.clamp(lobe(0).add(lobe(1)).add(lobe(2)), 0, 1);
      const fade = T.smoothstep(0, 0.04, kept.x).mul(T.pow(T.float(1).sub(kept.x), 1.5)); // in at once, out slowly
      // Lit from above and dark underneath: white smoke on a pale floor only shows by its shaded side.
      m.colorNode = T.mix(T.vec3(...rgb(P.shade)), T.vec3(...rgb(P.colour)), T.clamp(p.y.mul(0.45).add(0.5).add(body.sub(0.5).mul(0.25)), 0, 1));
      m.opacityNode = body.mul(fade).mul(kept.z).mul(P.strength);
      m.transparent = true; m.depthWrite = false; m.side = three.DoubleSide; // a transparent material that writes depth would hide the puffs behind it
      return m;
    });
    const vertices = new Float32Array(count * 12), uvs = new Float32Array(count * 8), normals = new Float32Array(count * 12), indices = [];
    const fold = (q, x, z, when, level, start) => { for (let c = 0; c < 4; c++) { vertices[q * 12 + c * 3] = x; vertices[q * 12 + c * 3 + 1] = when; vertices[q * 12 + c * 3 + 2] = z; uvs[q * 8 + c * 2] = c % 2 + 2 * start; uvs[q * 8 + c * 2 + 1] = (c >> 1) + 2 * level; } };
    const step = (v) => Math.round((Math.min(1, Math.max(-1, v / FASTEST)) / 2 + 0.5) * (STEPS - 1)); // a velocity, m/s, as one of 32 steps
    for (let q = 0; q < count; q++) { fold(q, q % 2 ? 1e6 : -1e6, q % 2 ? 1e6 : -1e6, DEAD, 0, 0); for (let c = 0; c < 4; c++) normals[q * 12 + c * 3 + 1] = 1; indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2); }
    const made = await spline.createObject('CustomMesh', { name, position: { x: 0, y: 0, z: 0 }, vertices, uvs, normals, indices, material });
    pool.puff = (x, z, when, strength, vx, vz) => { // the oldest puff is reused when the pool is full
      fold(pool.next, x, z, when, Math.round(Math.min(1, Math.max(0, strength)) * LEVELS), step(vx) + STEPS * step(vz));
      pool.next = pool.next + 1 < count ? pool.next + 1 : 2; pool.live++; pool.changed = true;
    };
    pool.wipe = () => { if (!pool.live) return; for (let q = 2; q < count; q++) fold(q, q % 2 ? 1e6 : -1e6, q % 2 ? 1e6 : -1e6, DEAD, 0, 0); pool.live = 0; pool.next = 2; pool.changed = true; };
    pool.send = (now) => { pool.clock.value = now; if (pool.changed) { pool.changed = false; spline.updateObject(made.id, { geometry: { vertices, uvs } }); } }; // one write a frame at most, and only when a puff was born
    return pool;
  }
  // What each wheel owes: puffs are born at a steady rate along the path the wheel has covered since the last frame,
  // not in a clump where the frame happens to find it.
  function emitter(pool, P, where) { // where: another birth place than the tyre's contact, as (wheel) => [x, y, z]
    const wheels = [0, 1, 2, 3].map(() => ({ owed: 0, last: null }));
    return (wheel, strength, rate, now, dt) => {
      const w = wheels[wheel];
      if (strength <= 0) { w.last = null; w.owed = 0; return; }
      const here = where ? where(wheel) : car.wheelContact(wheel).place, from = w.last && Math.hypot(here[0] - w.last[0], here[2] - w.last[2]) < 3 * UNIT ? w.last : here; // never across a jump (restart)
      w.last = here; w.owed += rate * dt;
      while (w.owed >= 1) {
        w.owed -= 1;
        const along = Math.random(), aside = (Math.random() - 0.5) * P.scatter * UNIT, to = Math.random() * 6.2832;
        pool.puff(from[0] + (here[0] - from[0]) * along + Math.cos(to) * aside, from[2] + (here[2] - from[2]) * along + Math.sin(to) * aside, now - dt * (1 - along), strength, car.pose.velocity[0] * P.carry, car.pose.velocity[2] * P.carry);
      }
    };
  }

  // --- Tyre smoke ---------------------------------------------------------------------------------------------------
  // A tyre smokes when it slides sideways, when the handbrake holds it while the car still moves, or when it spins
  // faster than the road (that one needs no road speed: a launch smokes on the spot). Below `from` nothing shows;
  // from there to a full slide the smoke gets denser and thicker. A tyre that slides faster burns more rubber: the
  // rate grows with the speed (it doubles at 90 km/h), or the trail thins out as the car goes faster.
  async function tyreSmoke(S) {
    let pool;
    try { pool = await makePuffs('Car tyre smoke', S); } catch (e) { console.warn('Car controller: no tyre smoke (' + (e && e.message) + ')'); return; } // custom materials are refused in viewer embeds
    const emit = emitter(pool, S);
    let now = 0;
    car.eachFrame((dt, driving) => {
      now += dt;
      if (car.pose.atRest) pool.wipe(); // back in the showroom: clear the air
      else if (driving) {
        const moving = Math.min(1, out.speed / 3); // a slide makes smoke only while the ground passes under the tyre
        for (let wheel = 0; wheel < 4; wheel++) {
          const slide = wheel < 2 ? out.slideFront * moving : Math.max(out.slideRear * moving, out.locked * moving, out.wheelSpin);
          const heat = Math.min(1, Math.max(0, (slide - S.from) / (1 - S.from)));
          emit(wheel, heat, S.rate * (0.3 + 0.7 * heat) * (1 + out.speed / 25), now, dt);
        }
      }
      pool.send(now);
    });
  }

  // --- Dust behind the wheels ---------------------------------------------------------------------------------------
  // Above `fromKmh` the rear wheels lift a low haze that follows the car for a moment, then hangs, so the car pulls
  // a trail whose length says how fast it goes. It comes in gently with the speed. A pale, stronger setting reads as
  // spray on a wet road; a warm, faint one as dust.
  async function wheelDust(D) {
    let pool;
    try { pool = await makePuffs('Car wheel dust', D); } catch (e) { console.warn('Car controller: no wheel dust (' + (e && e.message) + ')'); return; }
    const emit = emitter(pool, D);
    let now = 0;
    car.eachFrame((dt, driving) => {
      now += dt;
      if (car.pose.atRest) pool.wipe();
      else if (driving) {
        const start = D.fromKmh / 3.6, rush = Math.min(1, Math.max(0, (out.speed - start) / Math.max(car.topSpeed - start, 1)));
        for (let wheel = 2; wheel < 4; wheel++) emit(wheel, Math.min(1, rush * 2.5), D.rate, now, dt);
      }
      pool.send(now);
    });
  }

  // --- Sparks -------------------------------------------------------------------------------------------------------
  // Where the body is pushed past its bump stop over a wheel (`car.body.pressed` above 1: hard braking pitches the
  // nose down, a hard corner rolls the outside sill down) and the car is fast enough, the underside touches the road
  // and throws sparks. They are born under the body next to that wheel, `ahead` of a front wheel or behind a rear one, leave
  // with most of the car's speed, a kick sideways and upward, fall, bounce once and die. Same pool as the puffs,
  // another material: a spark is a thin streak laid along its own velocity and turned toward the camera. It is
  // not added to what is behind it: on a pale floor an added orange clips to white. Its whole flight is worked out in the material from its birth: one write when it is born.
  async function scrapeSparks(S) {
    const look = (three, pool) => {
      const T = three.tsl, m = new three.MeshBasicNodeMaterial(), born = T.positionGeometry || T.attribute('position', 'vec3'), corner = T.uv();
      const carried = (node) => (T.varying ? T.varying(node) : node.toVarying ? node.toVarying() : node);
      const dice = (n) => T.fract(T.sin(born.x.mul(0.0131).add(born.z.mul(0.0173)).add(born.y.mul(7.31)).add(n * 1.7)).mul(43758.5453));
      pool.clock = T.uniform(0);
      const level = T.floor(corner.y.mul(0.5)), start = T.floor(corner.x.mul(0.5)), along = corner.x.sub(start.mul(2)).sub(0.5), across = corner.y.sub(level.mul(2)).sub(0.5);
      const age = pool.clock.sub(born.y), life = dice(1).mul(0.7).add(0.5).mul(S.life), spent = T.clamp(age.div(life), 0, 1), alive = T.step(0, age).mul(T.step(age, life));
      // Metres and seconds from here. The velocity it leaves with: a share of the car's, a kick sideways, a kick upward.
      const given = T.vec2(start.sub(T.floor(start.div(STEPS)).mul(STEPS)), T.floor(start.div(STEPS))).div(STEPS - 1).sub(0.5).mul(2 * FASTEST);
      const flat = given.mul(dice(2).mul(0.45).add(0.55)).add(T.vec2(dice(3).sub(0.5), dice(4).sub(0.5)).mul(2 * S.spread)), up = dice(5).mul(0.7).add(0.3).mul(S.up);
      // One bounce: it lands after 2 up / g, leaves again with 0.4 of its upward speed and 0.6 of the rest.
      const landing = up.mul(2 / 9.81), first = T.min(age, landing), second = T.max(age.sub(landing), 0), landed = T.step(landing, age);
      const height = T.max(up.mul(first).sub(first.mul(first).mul(4.905)), 0).add(T.max(up.mul(0.4).mul(second).sub(second.mul(second).mul(4.905)), 0));
      const gone = flat.mul(first.add(second.mul(0.6)));
      const centre = T.vec3(born.x.add(gone.x.mul(UNIT).mul(alive)), height.add(0.02).mul(UNIT).add(car.groundHeight), born.z.add(gone.y.mul(UNIT).mul(alive)));
      const slowed = T.mix(T.float(1), T.float(0.6), landed), climb = T.mix(up.sub(first.mul(9.81)), up.mul(0.4).sub(second.mul(9.81)), landed);
      const velocity = T.vec3(flat.x.mul(slowed), climb, flat.y.mul(slowed)), speed = T.length(velocity), heading = velocity.div(T.max(speed, 0.01));
      const side = T.normalize(T.cross(heading, T.cameraPosition.sub(centre)));
      const long = T.max(speed.mul(S.streak), 0.04).mul(UNIT).mul(alive), thick = T.float(S.width * UNIT).mul(T.float(1).sub(spent.mul(0.6))).mul(alive); // a dead quad stays folded to a point
      m.positionNode = centre.add(heading.mul(along.mul(long))).add(side.mul(across.mul(thick)));
      m.castShadowPositionNode = T.vec3(0, 0, 0);
      const kept = carried(T.vec2(spent, level.add(1).div(LEVELS + 1)));
      // Bright at the head, fading along the tail and across; white-hot when born, an ember before it dies.
      const body = T.smoothstep(-0.5, 0.35, along).mul(T.float(1).sub(T.smoothstep(0.2, 0.5, T.abs(across))));
      m.colorNode = T.mix(T.vec3(...rgb(S.colour)), T.vec3(...rgb(S.ember)), T.smoothstep(0.1, 0.75, kept.x));
      m.opacityNode = body.mul(T.pow(T.float(1).sub(kept.x), 0.8)).mul(kept.y.mul(0.5).add(0.5)).mul(S.strength);
      m.transparent = true; m.depthWrite = false; m.side = three.DoubleSide;
      return m;
    };
    let pool;
    try { pool = await makePuffs('Car sparks', { puffs: S.sparks }, look); } catch (e) { console.warn('Car controller: no sparks (' + (e && e.message) + ')'); return; }
    const emit = emitter(pool, S, (wheel) => { // under the body, toward the bumper and the middle of the car from that wheel
      const contact = car.wheelContact(wheel), along = (wheel < 2 ? 1 : -1) * S.ahead * UNIT, inward = (wheel % 2 ? -1 : 1) * S.inboard * UNIT;
      return [contact.place[0] + car.pose.heading[0] * along + contact.axle[0] * inward, contact.place[1], contact.place[2] + car.pose.heading[2] * along + contact.axle[2] * inward];
    });
    let now = 0;
    car.eachFrame((dt, driving) => {
      now += dt;
      if (car.pose.atRest) pool.wipe();
      else if (driving) {
        const start = S.fromKmh / 3.6, rush = Math.min(1, Math.max(0, (out.speed - start) / start)); // none at fromKmh, all of it at twice that
        for (let wheel = 0; wheel < 4; wheel++) {
          const press = car.body.pressed[wheel], hard = rush * Math.min(1, Math.max(0, (press - S.from) / S.over));
          emit(wheel, hard, S.rate * (0.4 + 0.6 * hard), now, dt);
        }
      }
      pool.send(now);
    });
  }

  // --- Exhaust flames -----------------------------------------------------------------------------------------------
  // A flame at each point of `at` ([behind the rear axle, above the ground, right of the centre line], metres), as
  // long as the engine pushes: it grows with the throttle and the revs, and it answers at once: it is lit within a few
  // hundredths of a second, and its length and brightness jump about like a fire (a new random value 24 times a
  // second, not a smooth wave: a wave reads as a lamp). A BURST is a small explosion of unburnt fuel at the pipe: at
  // each gear change, when the throttle is stabbed open from nearly closed, and as a crackle for a moment when the
  // throttle is lifted at high revs. Each burst throws a fireball: a white flash, an orange ball that swells and
  // drifts back from the pipe, turns deep red and is gone in a fifth of a second; the last two can be in the air at
  // once. Jet and bursts light the floor under the pipes (a warm glow, `glow`).
  // One mesh made at load, its quads folded or opened by the material: per pipe two crossed blades along the jet
  // (what a side view shows), a disc turned to the camera at the pipe (what the chase camera shows: seen along its
  // axis a flame is a disc) and two fireballs turned to the camera; one glow on the floor. Drawn over what is behind
  // it, not added to it: on a pale floor an added flame clips to white. It rides on the body (`car.rides`) and its
  // whole look comes from shader values (the power, a clock, the flicker, the birth and size of the two fireballs):
  // no scene write per frame. A quad stores its pipe's place in all four corners; its uv carries the corner (u 0..1
  // along, v -1..1 across) plus twice the kind of quad on u.
  // What the exhaust does is worked out here once and TOLD to the sections after this one in `car.signals.exhaust`:
  // how hard it burns (`power`, 0..1), how many bursts it has made so far (`bursts`) and how strong the last one was
  // (`strength`, 0..1). The sound pops on each burst. It is told even with no pipe to draw (`at` empty) and where
  // custom materials are refused: the bursts are still heard.
  async function exhaustFlames(E) {
    const flame = { power: null, clock: null, flick: null, slots: null, level: 0, pop: 0, crackle: 0, peak: 0, shifting: 0, floor: 1, time: 0, last: -1, jolt: 1, joltIn: 0, next: 0 };
    const balls = [{ born: -9, size: 0 }, { born: -9, size: 0 }]; // the last two fireballs: a new one takes the older one's place
    const said = car.signals.exhaust = { power: 0, bursts: 0, strength: 0 };
    // One burst a frame at most: the sound pops once for each, and two told in one frame would be heard as one.
    const burst = (strength) => { if (flame.last === flame.time) return; flame.last = flame.time; flame.pop = Math.max(flame.pop, strength); said.bursts++; said.strength = strength; const ball = balls[flame.next]; flame.next = 1 - flame.next; ball.born = flame.time; ball.size = strength; };
    car.eachFrame((dt, driving) => {
      flame.time += dt;
      const idle = car.settings.idleRpm, revs = Math.min(1, Math.max(0, (out.rpm - idle) / (car.settings.redlineRpm - idle)));
      const push = driving && out.direction > 0 ? Math.max(0, (out.throttle - E.from) / (1 - E.from)) * (0.35 + 0.65 * revs) : 0;
      if (driving && out.shifting && !flame.shifting) burst(1); // a gear change: one burst
      // Lifted at high revs: afterfire for a moment. The throttle closes over a few frames, so what it was is the
      // highest it has been lately (that high sinks at 2 per second), not its value one frame ago.
      if (driving && flame.peak > 0.6 && out.throttle < 0.2 && revs > 0.5) { flame.crackle = 0.7; flame.peak = 0; burst(0.75 + Math.random() * 0.2); } // the first crack at once, the loudest
      flame.peak = Math.max(out.throttle, flame.peak - dt * 2);
      // A stab: the throttle opened by more than 0.6 above the lowest it was a moment ago (that low creeps up at 2 per
      // second, so a slow squeeze never counts). The throttle itself opens in a seventh of a second.
      if (driving && out.direction > 0 && out.throttle - flame.floor > 0.6) { burst(0.55); flame.floor = out.throttle; }
      flame.floor = Math.min(out.throttle, flame.floor + dt * 2);
      flame.shifting = out.shifting;
      if (flame.crackle > 0) { flame.crackle -= dt; if (driving && Math.random() < dt * 11) burst(0.35 + Math.random() * 0.35); } // then smaller cracks
      if ((flame.joltIn -= dt) <= 0) { flame.joltIn = 1 / 24; flame.jolt = 0.78 + Math.random() * 0.44; }
      flame.pop *= Math.exp(-dt / E.pop);
      const want = driving ? Math.max(push, flame.pop) : 0;
      flame.level += (want - flame.level) * (1 - Math.exp(-(want > flame.level ? 45 : 14) * dt));
      said.power = flame.level < 0.002 ? 0 : flame.level;
      if (!driving) for (const ball of balls) ball.size = 0; // back in the showroom: no fireball left in the air
      if (flame.power) {
        flame.power.value = said.power; flame.clock.value = flame.time; flame.flick.value = flame.jolt;
        balls.forEach((ball, i) => { flame.slots[i].born.value = ball.born; flame.slots[i].size.value = ball.size; });
      }
    });
    if (!E.at.length) return; // no pipe given: nothing to draw
    // The pipes in the car's frame, from the rear wheels' contacts: the car stands at rest at load.
    const left = car.wheelContact(2), right = car.wheelContact(3), nose = car.pose.heading;
    const pipes = E.at.map(([back, up, aside]) => car.inCar([(left.place[0] + right.place[0]) / 2 - nose[0] * back * UNIT + right.axle[0] * aside * UNIT, car.groundHeight + up * UNIT, (left.place[2] + right.place[2]) / 2 - nose[2] * back * UNIT + right.axle[2] * aside * UNIT]));
    const between = [0, 1, 2].map((k) => pipes.reduce((sum, p) => sum + p[k], 0) / pipes.length);
    let made;
    try {
      const material = await spline.createCustomMaterial((three) => {
        const T = three.tsl, m = new three.MeshBasicNodeMaterial(), place = car.rides(T), pipe = T.positionGeometry || T.attribute('position', 'vec3'), corner = T.uv();
        flame.power = T.uniform(0); flame.clock = T.uniform(0);
        flame.slots = balls.map(() => ({ born: T.uniform(-9), size: T.uniform(0) })); flame.flick = T.uniform(1);
        const kind = T.floor(corner.x.mul(0.5)), along = corner.x.sub(kind.mul(2)), across = corner.y, one = T.float(1);
        const is = (n) => one.sub(T.step(0.5, T.abs(kind.sub(n)))); // 1 on quads of kind n, 0 on the others
        const blade = is(0).add(is(1)), upright = is(1), disc = is(2), ball = is(3).add(is(4)), glow = is(5);
        const radius = E.radius * UNIT, own = pipe.z.mul(0.37).add(pipe.y.mul(0.11)); // each pipe flickers on its own
        const toCamera = (centre) => { const facing = T.normalize(T.cameraPosition.sub(centre)), level = T.normalize(T.cross(T.vec3(0, 1, 0), facing)); return [level, T.cross(facing, level)]; };
        // The fireball of this quad (kind 3: the first slot, kind 4: the second): how old, how strong, how far through its life.
        const second = is(4), born = T.mix(flame.slots[0].born, flame.slots[1].born, second), size = T.mix(flame.slots[0].size, flame.slots[1].size, second);
        const age = flame.clock.sub(born), life = size.mul(0.18).add(0.12), spent = T.clamp(age.div(life), 0, 1), alive = T.step(0, age).mul(T.step(age, life)).mul(T.step(0.01, size));
        const swell = one.sub(T.exp(age.div(-0.04))), reach = E.ball * UNIT;
        // How bright the bursts are right now, both slots: a flash that dies in a few hundredths, a glow in a tenth.
        const lit = (slot, within) => { const a = flame.clock.sub(slot.born); return T.step(0, a).mul(slot.size).mul(T.exp(a.div(-within))); };
        const flash = T.max(lit(flame.slots[0], 0.03), lit(flame.slots[1], 0.03)), burning = T.max(lit(flame.slots[0], 0.09), lit(flame.slots[1], 0.09));
        // Where each kind of quad goes.
        const long = flame.power.mul(0.75).add(0.25).mul(E.length * UNIT).mul(flame.flick);
        const wide = along.mul(1.5).add(1).mul(radius).mul(across);
        const jet = place(pipe.add(T.vec3(along.mul(long).mul(-1), upright.mul(wide), one.sub(upright).mul(wide)))); // the nose is +x: the jet leaves along -x
        const mouth = place(pipe.add(T.vec3(-0.4 * radius, 0, 0))), [mouthLevel, mouthTop] = toCamera(mouth);
        const spread = flame.power.mul(1.6).add(2.2).add(flash.mul(2.5)).mul(radius);
        const atMouth = mouth.add(mouthLevel.mul(along.mul(2).sub(1).mul(spread))).add(mouthTop.mul(across.mul(spread)));
        const centre = place(pipe.add(T.vec3(swell.mul(0.35).add(one.sub(T.exp(age.div(-0.07))).mul(0.9)).mul(reach).mul(size).mul(-1).sub(0.5 * radius), swell.mul(0.2).mul(reach).mul(size), 0)));
        const [ballLevel, ballTop] = toCamera(centre), r = swell.mul(0.7).add(0.3).mul(reach).mul(size).mul(alive); // folded to a point when there is no fireball
        const inBall = centre.add(ballLevel.mul(along.mul(2).sub(1).mul(r))).add(ballTop.mul(across.mul(r)));
        const glowAt = place(pipe.add(T.vec3(-0.35 * E.length * UNIT, 0, 0))), glowSize = E.length * UNIT * 1.1;
        const onFloor = T.vec3(glowAt.x.add(along.mul(2).sub(1).mul(glowSize)), T.float(car.groundHeight + 0.01 * UNIT), glowAt.z.add(across.mul(glowSize)));
        m.positionNode = jet.mul(blade).add(atMouth.mul(disc)).add(inBall.mul(ball)).add(onFloor.mul(glow));
        m.castShadowPositionNode = T.vec3(0, 0, 0);
        // The blades: a tongue that tapers, with a ragged edge that runs down the jet and bright knots near the pipe.
        const run = flame.clock.mul(-58).add(own), ragged = T.sin(along.mul(15).add(run).add(across.mul(3))).mul(0.5).add(T.sin(along.mul(33).add(run.mul(1.45))).mul(0.25));
        const tongue = T.smoothstep(1, 0.15, T.abs(across).add(ragged.mul(0.2).mul(along))).mul(T.pow(one.sub(along), 1.3)).mul(T.smoothstep(0, 0.05, along));
        const knots = T.pow(T.max(T.sin(along.mul(21).sub(0.4)), 0), 4).mul(one.sub(T.abs(across))).mul(one.sub(along)).mul(0.7).add(1);
        const heat = tongue.mul(knots), bladeCore = T.smoothstep(0.4, 1, heat.mul(one.sub(T.abs(across).mul(0.7))));
        // The disc: a hot spot at the pipe that swells with the power and flashes white at each burst.
        const far = along.mul(2).sub(1).mul(along.mul(2).sub(1)).add(across.mul(across)), spot = T.exp(far.mul(-3.5)).mul(one.sub(T.smoothstep(0.8, 1, far))).mul(flame.flick.mul(0.35).add(0.65));
        const jetColour = T.mix(T.vec3(...rgb(E.colour)), T.vec3(...rgb(E.core)), T.clamp(T.mix(bladeCore, T.exp(far.mul(-7)).add(flash), disc), 0, 1));
        const jetOpacity = T.clamp(T.mix(heat.mul(1.3), spot.mul(1.2), disc), 0, 1).mul(T.smoothstep(0, 0.12, T.max(flame.power, flash.mul(disc)))).mul(T.max(flame.power.mul(0.4).add(0.6).mul(flame.flick.mul(0.3).add(0.7)), flash.mul(disc)));
        // A fireball: three lumps round the centre (where, from the burst's own dice roll) that drift apart as it
        // swells, their rims boiling with waves that run in three directions; puffy inside, hottest at the centre;
        // white for its first instant, then yellow, orange, and deep red as it burns out.
        const p = T.vec2(along.mul(2).sub(1), across), seed = T.fract(born.mul(7.31).add(own)).mul(6.2832);
        const way = (k) => T.vec2(T.cos(seed.add(k * 2.0944)), T.sin(seed.add(k * 2.0944)));
        const boil = [0, 1, 2].reduce((sum, k) => sum.add(T.sin(T.dot(p, way(k)).mul(5.3 + 2.1 * k).add(seed.mul(1 + k)).add(age.mul(17 + 7 * k))).mul(0.09 - 0.02 * k)), T.float(1));
        const lump = (k) => T.length(p.sub(way(k + 0.37).mul(swell.mul(0.22).add(0.12)))).div(T.float(0.62 - 0.05 * k));
        const d = T.min(T.min(lump(0), lump(1)), T.min(lump(2), T.length(p).div(0.7))).div(boil);
        const puff = T.sin(p.x.mul(8).add(age.mul(12)).add(seed)).mul(T.sin(p.y.mul(7).sub(age.mul(16)).add(seed.mul(1.3)))).mul(0.3).add(0.7);
        const fire = T.clamp(one.sub(d.mul(0.85)).mul(puff).mul(T.float(1.25).sub(spent)).mul(1.6), 0, 1);
        const ballColour = T.mix(T.mix(T.mix(T.vec3(...rgb(E.ember)), T.vec3(...rgb(E.colour)), T.smoothstep(0.05, 0.45, fire)), T.vec3(1, 0.86, 0.5), T.smoothstep(0.5, 0.85, fire)), T.vec3(...rgb(E.core)), T.clamp(T.exp(age.div(-0.025)).mul(one.sub(d)).mul(1.5), 0, 1));
        const ballOpacity = one.sub(T.smoothstep(0.62, 1, d)).mul(T.pow(one.sub(spent), 1.2)).mul(T.smoothstep(0, 0.12, fire.add(0.05))).mul(1.15);
        // The glow on the floor: round, soft, as strong as the jet and brighter while a fireball burns.
        const g = across.mul(across).add(along.mul(2).sub(1).mul(along.mul(2).sub(1))), glowOpacity = T.exp(g.mul(-4)).mul(one.sub(T.smoothstep(0.8, 1, g))).mul(T.max(flame.power.mul(0.4).mul(flame.flick), burning)).mul(E.glow * 0.7);
        m.colorNode = jetColour.mul(blade.add(disc)).add(ballColour.mul(ball)).add(T.vec3(...rgb(E.colour)).mul(glow));
        m.opacityNode = T.clamp(jetOpacity.mul(blade.add(disc)).add(ballOpacity.mul(ball)).add(glowOpacity.mul(glow)), 0, 1).mul(E.strength);
        m.transparent = true; m.depthWrite = false; m.side = three.DoubleSide;
        return m;
      });
      // Quads 0 and 1 sit far away on each side: the mesh's bounds stay wide and it is not culled wherever the car goes.
      // Then three per pipe (blade, upright blade, disc), two fireballs per pipe, and the glow on the floor.
      const jets = pipes.length * 3, count = 2 + jets + pipes.length * 2 + 1, vertices = new Float32Array(count * 12), uvs = new Float32Array(count * 8), normals = new Float32Array(count * 12), indices = [];
      for (let q = 0; q < count; q++) {
        const n = q - 2 - jets, at = q < 2 ? [q ? 1e6 : -1e6, 0, q ? 1e6 : -1e6] : q < 2 + jets ? pipes[Math.floor((q - 2) / 3)] : q < count - 1 ? pipes[Math.floor(n / 2)] : between;
        const kind = q < 2 ? 0 : q < 2 + jets ? (q - 2) % 3 : q < count - 1 ? 3 + n % 2 : 5;
        for (let c = 0; c < 4; c++) { vertices.set(at, q * 12 + c * 3); normals[q * 12 + c * 3 + 1] = 1; uvs[q * 8 + c * 2] = c % 2 + 2 * kind; uvs[q * 8 + c * 2 + 1] = (c >> 1) * 2 - 1; }
        indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2);
      }
      made = await spline.createObject('CustomMesh', { name: 'Car exhaust flame', position: { x: 0, y: 0, z: 0 }, vertices, uvs, normals, indices, material });
    } catch (e) { console.warn('Car controller: no exhaust flames (' + (e && e.message) + ')'); }
  }
}
