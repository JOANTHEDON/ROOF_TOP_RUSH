// ===== 3. THE SCENE RIG, THE KEYS, THE CAMERA =========================================================================
// Everything below talks to the scene through the `spline` bridge. It reads the car as it stands at load (the rest
// pose) and only ever writes transforms: nothing in the file is changed, and Esc puts every object back.

// 3x3 rotation matrices, row-major arrays of nine. The scene's Euler order is XYZ (R = Rx * Ry * Rz), in degrees.
const M3 = {
  mul(a, b) { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
  flip(a) { return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]; }, // transpose = inverse of a rotation
  apply(a, v) { return [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]]; },
  fromEuler(e) { const d = Math.PI / 180; return M3.mul(M3.mul(M3.rotX(e.x * d), M3.rotY(e.y * d)), M3.rotZ(e.z * d)); },
  toEuler(m) {
    const d = 180 / Math.PI, y = Math.asin(Math.max(-1, Math.min(1, m[2])));
    // Only the last 0.001 degree before the pole takes the short form: a wider band drops the body's lean each time the
    // car's heading crosses it (the wheels jump by half a unit for a frame).
    return Math.abs(m[2]) < 1 - 1e-10 ? { x: Math.atan2(-m[5], m[8]) * d, y: y * d, z: Math.atan2(-m[1], m[0]) * d } : { x: Math.atan2(m[7], m[4]) * d, y: y * d, z: 0 };
  },
  lookFrom(pos, at) { // orientation of a camera at pos looking at `at` (a camera looks down its own -Z)
    let z = [pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]]; const zl = Math.hypot(z[0], z[1], z[2]) || 1; z = [z[0] / zl, z[1] / zl, z[2] / zl];
    let x = [z[2], 0, -z[0]]; const xl = Math.hypot(x[0], x[2]) || 1; x = [x[0] / xl, 0, x[2] / xl];
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  },
};
const vec = (p) => [p.x, p.y, p.z], xyz = (v) => ({ x: v[0], y: v[1], z: v[2] });
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

function showProblem(text) {
  const el = document.getElementById('car-banner');
  el.textContent = 'Car controller: ' + text; el.style.display = 'block';
  console.error('Car controller: ' + text);
}

async function startCar() {
  await spline.ready;
  const RIG = SETTINGS.rig, CAM = SETTINGS.camera, UNIT = RIG.unitsPerMetre;
  const WHEELS = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'];
  const problems = [];
  const find = async (name) => {
    const o = await spline.findObjectByName(name);
    if (!o || o.name !== name) { problems.push('no object named "' + name + '"'); return null; }
    return o;
  };

  // --- Read the rest pose -----------------------------------------------------------------------------------------
  const root = await find(RIG.root), ground = await find(RIG.ground), camera = await find(CAM.name);
  const wheelObjects = [], stillObjects = [], followers = [], turners = [];
  for (const key of WHEELS) {
    wheelObjects.push(await find(RIG.wheels[key]));
    const list = [];
    for (const name of (RIG.still && RIG.still[key]) || []) list.push(await find(name));
    stillObjects.push(list);
  }
  for (const name of RIG.follow || []) followers.push(await find(name));
  for (const name of RIG.followAndTurn || []) turners.push(await find(name));
  if (problems.length) return showProblem(problems.join('; ') + '. Check the names in SETTINGS.rig.');

  // The car's own frame: nose +X, up +Y, right +Z. `noseTurn` takes it to the root's local axes.
  const noseTurn = M3.rotY(({ '+x': 0, '-x': 180, '+z': -90, '-z': 90 }[RIG.forward] || 0) * Math.PI / 180);
  const rootRest = M3.fromEuler(root.rotation), carToWorld = M3.mul(rootRest, noseTurn), toCar = M3.flip(noseTurn);
  const rest = {
    rootPosition: vec(root.position),
    wheels: wheelObjects.map((o) => ({ id: o.id, place: M3.apply(toCar, vec(o.position)), turn: M3.mul(toCar, M3.fromEuler(o.rotation)) })),
    stills: stillObjects.map((list) => list.map((o) => ({ id: o.id, place: vec(o.position), turn: M3.fromEuler(o.rotation), euler: o.rotation }))),
    followers: followers.map((o) => ({ id: o.id, place: vec(o.position) })),
    turners: turners.map((o) => ({ id: o.id, place: vec(o.position), turn: M3.fromEuler(o.rotation), euler: o.rotation })),
    camera: { id: camera.id, place: vec(camera.position), euler: camera.rotation },
  };

  // --- Measure the car on the rig, and compare with what the settings say -------------------------------------------
  // Wheelbase, track and wheel radius come from where the wheel groups really are. A typed value that disagrees
  // stops the load: a model fed a wheelbase the scene does not have steers a car that is not the one on screen.
  const [fl, fr, rl, rr] = rest.wheels.map((w) => w.place);
  const groundLocal = (ground.position.y - root.position.y); // the ground's height in the car's frame
  const measured = {
    wheelbase: ((fl[0] + fr[0]) / 2 - (rl[0] + rr[0]) / 2) / UNIT,
    track: (Math.abs(fr[2] - fl[2]) + Math.abs(rr[2] - rl[2])) / 2 / UNIT,
    wheelRadius: ((fl[1] + fr[1] + rl[1] + rr[1]) / 4 - groundLocal) / UNIT,
  };
  if (Math.abs(root.scale.x - 1) > 0.001 || Math.abs(rootRest[4] - 1) > 0.001) problems.push('the car root must stand upright at scale 1');
  if (!(measured.wheelbase > 1 && measured.wheelbase < 6)) problems.push('front wheels are not ahead of the rear ones along ' + RIG.forward + ' (wheelbase ' + measured.wheelbase.toFixed(2) + ' m): check rig.forward and unitsPerMetre');
  if (!(fl[2] < 0 && fr[2] > 0 && rl[2] < 0 && rr[2] > 0)) problems.push('left and right wheels are swapped (left is at the driver\'s left, looking forward)');
  if (!(measured.wheelRadius > 0.15 && measured.wheelRadius < 0.8)) problems.push('wheel centres are ' + measured.wheelRadius.toFixed(2) + ' m above "' + RIG.ground + '": a wheel group\'s pivot must be the wheel centre');
  for (const key of ['wheelbase', 'track', 'wheelRadius']) {
    const typed = SETTINGS.sim[key];
    if (typed !== undefined && Math.abs(typed / measured[key] - 1) > 0.04) problems.push('SETTINGS.sim.' + key + ' is ' + typed + ' m but the scene measures ' + measured[key].toFixed(3) + ' m');
  }
  if (problems.length) return showProblem(problems.join('; ') + '.');

  // How far the body may come down on a wheel before the arch meets the tyre caps the lean and the pitch.
  const leanCap = Math.atan(RIG.travel / (measured.track / 2)) * 180 / Math.PI, pitchCap = Math.atan(RIG.travel / (measured.wheelbase / 2)) * 180 / Math.PI;
  let sim;
  try {
    sim = createSim({ rollMaxDeg: leanCap, pitchMaxDeg: pitchCap, ...SETTINGS.sim, ...measured });
    for (let i = 0; i < 120; i++) sim.step(1 / 120, { drive: 1, steer: 0.3 });
    if (!(sim.out.speed > 1 && Number.isFinite(sim.out.yaw))) throw new Error('the model does not move the car (speed ' + sim.out.speed + ' after one second at full throttle)');
    sim.reset();
  } catch (e) { return showProblem(e.message); }
  const out = sim.out;

  // Computed geometry, in scene units and in the car's frame. Never mixed with the settings.
  const geo = {
    centre: [(fl[0] + fr[0]) / 2 - sim.CAR.cgToFront * UNIT, 0, 0], // the centre of mass, the point the model moves
    pivot: [(fl[0] + fr[0]) / 2 - sim.CAR.cgToFront * UNIT, groundLocal + RIG.bodyPivotHeight * UNIT, 0], // the body leans about it
    travel: RIG.travel * UNIT,
  };
  const centreRestWorld = add3(rest.rootPosition, M3.apply(carToWorld, geo.centre));

  // --- Write the car --------------------------------------------------------------------------------------------------
  // The root takes the yaw AND the body's lean, pitch and heave; each wheel group, a child of the root, is given the
  // inverse of that lean so that the tyres stay flat on the ground. No "body" group is needed in the scene.
  const pose = { place: centreRestWorld, yaw: 0, heading: M3.apply(carToWorld, [1, 0, 0]), velocity: [0, 0, 0], atRest: true };
  // Where the BODY is. A point of the car's frame (scene units, nose along +x, up along +y) stands at
  // origin + turn * point: it leans, pitches and heaves with the body. `pressed` says how much of its travel the body
  // has used over each wheel (1: on the bump stop; more: how far past it the lean would have gone). A material rides on the body through `rides`: twelve shader values
  // kept current here, so that what it draws follows the car with no scene write.
  const body = { origin: rest.rootPosition.slice(), turn: carToWorld.slice(), pressed: [0, 0, 0, 0] }, riders = [];
  function tellRiders() { for (const ride of riders) { for (let k = 0; k < 3; k++) ride[k].value = body.origin[k]; for (let k = 0; k < 9; k++) ride[3 + k].value = body.turn[k]; } }
  function rides(T) { // T: the engine's shader namespace. Returns (a point of the car's frame, as a node) -> where it is in the world
    const ride = Array.from({ length: 12 }, () => T.uniform(0)); riders.push(ride); tellRiders();
    return (point) => T.vec3(ride[0], ride[1], ride[2]).add(T.vec3(ride[3], ride[6], ride[9]).mul(point.x)).add(T.vec3(ride[4], ride[7], ride[10]).mul(point.y)).add(T.vec3(ride[5], ride[8], ride[11]).mul(point.z));
  }
  const inCar = (worldPoint) => M3.apply(M3.flip(carToWorld), sub3(worldPoint, rest.rootPosition)); // a point of the scene AT REST, in the car's frame
  // What the wheels show. Filmed frame by frame, a wheel that turns by about one spoke spacing per frame seems to
  // stand still or to run backwards (from 60 km/h or so). `rig.spokes` caps what is drawn at 0.4 of a spacing per
  // frame: always forwards, at any frame rate. The model keeps the true angle; 0 draws it as it is.
  const shownSpin = [0, 0, 0, 0], spinBefore = [0, 0, 0, 0], spinCap = RIG.spokes > 0 ? 0.4 * 2 * Math.PI / RIG.spokes : 0;
  function turnWheels() {
    for (let i = 0; i < 4; i++) {
      const turned = out.spin[i] - spinBefore[i]; spinBefore[i] = out.spin[i];
      shownSpin[i] = (shownSpin[i] + (spinCap ? spinCap * Math.tanh(turned / spinCap) : turned)) % (2 * Math.PI);
    }
  }
  function writeCar(x, y, yaw) {
    const lean = M3.mul(M3.rotZ(out.pitch), M3.rotX(out.roll)), unlean = M3.flip(lean);
    // Bump stops: where lean and pitch would push the body further down on a wheel than its travel, lift the body.
    let rise = out.heave * UNIT, lift = 0;
    for (const w of rest.wheels) { const arm = sub3(w.place, geo.pivot), down = arm[1] - M3.apply(lean, arm)[1] - rise; if (down - geo.travel > lift) lift = down - geo.travel; }
    rise += lift;
    for (let i = 0; i < 4; i++) { const arm = sub3(rest.wheels[i].place, geo.pivot); body.pressed[i] = Math.max(0, (arm[1] - M3.apply(lean, arm)[1] - rise + lift) / geo.travel); } // what the lean asks for, before the bump stop answers
    const nowToWorld = M3.mul(M3.rotY(yaw), carToWorld);
    const centre = add3(centreRestWorld, M3.apply(carToWorld, [x * UNIT, 0, -y * UNIT]));
    const origin = sub3(centre, M3.apply(nowToWorld, geo.centre)); // where the root would be without lean
    const shift = add3(sub3(geo.pivot, M3.apply(lean, geo.pivot)), [0, rise, 0]);
    body.origin = add3(origin, M3.apply(nowToWorld, shift)); body.turn = M3.mul(nowToWorld, lean);
    spline.updateObject(root.id, { position: xyz(body.origin), rotation: M3.toEuler(M3.mul(body.turn, toCar)) });
    tellRiders(); // what rides on the body moves with it
    for (let i = 0; i < 4; i++) {
      const w = rest.wheels[i], steer = i === 0 ? out.steerLeft : i === 1 ? out.steerRight : 0, spin = shownSpin[i];
      // The axle is the car's own cross axis, whatever rotation the wheel group was left with in the scene.
      const turn = M3.mul(M3.mul(M3.rotY(steer), M3.rotZ(-spin)), w.turn);
      const place = add3(M3.apply(unlean, sub3(sub3(w.place, geo.pivot), [0, rise, 0])), geo.pivot);
      spline.updateObject(w.id, { position: xyz(M3.apply(noseTurn, place)), rotation: M3.toEuler(M3.mul(noseTurn, M3.mul(unlean, turn))) });
      // Parts inside a wheel group that must not spin (brake calipers) are turned back by the same angle.
      if (rest.stills[i].length) {
        const back = M3.mul(M3.mul(M3.flip(w.turn), M3.rotZ(spin)), w.turn);
        for (const s of rest.stills[i]) spline.updateObject(s.id, { position: xyz(M3.apply(back, s.place)), rotation: M3.toEuler(M3.mul(back, s.turn)) });
      }
    }
    const moved = sub3(centre, centreRestWorld), turned = M3.rotY(yaw);
    for (const f of rest.followers) spline.updateObject(f.id, { position: xyz(add3(f.place, moved)) });
    for (const t of rest.turners) spline.updateObject(t.id, { position: xyz(add3(centre, M3.apply(turned, sub3(t.place, centreRestWorld)))), rotation: M3.toEuler(M3.mul(turned, t.turn)) });
    pose.place = centre; pose.yaw = yaw; pose.heading = M3.apply(nowToWorld, [1, 0, 0]); pose.atRest = false;
    pose.velocity = M3.apply(nowToWorld, [out.velLong, 0, -out.velLat]); // metres per second, in the world; from the model, so a restart is not read as a leap
  }
  // Where wheel i (0 front left, 1 front right, 2 rear left, 3 rear right) meets the ground now, and which way its axle
  // points (toward the car's right): what tyre marks and smoke are laid from.
  function wheelContact(i) {
    const now = M3.mul(M3.rotY(pose.yaw), carToWorld), centre = add3(sub3(pose.place, M3.apply(now, geo.centre)), M3.apply(now, rest.wheels[i].place));
    return { place: [centre[0], ground.position.y, centre[2]], axle: M3.apply(now, M3.apply(M3.rotY(i === 0 ? out.steerLeft : i === 1 ? out.steerRight : 0), [0, 0, 1])) };
  }
  function restoreScene() {
    spline.updateObject(root.id, { position: xyz(rest.rootPosition), rotation: root.rotation });
    wheelObjects.forEach((o) => spline.updateObject(o.id, { position: o.position, rotation: o.rotation }));
    rest.stills.flat().forEach((s) => spline.updateObject(s.id, { position: xyz(s.place), rotation: s.euler }));
    rest.followers.forEach((f) => spline.updateObject(f.id, { position: xyz(f.place) }));
    rest.turners.forEach((t) => spline.updateObject(t.id, { position: xyz(t.place), rotation: t.euler }));
    pose.place = centreRestWorld; pose.yaw = 0; pose.heading = M3.apply(carToWorld, [1, 0, 0]); pose.velocity = [0, 0, 0]; pose.atRest = true;
    body.origin = rest.rootPosition.slice(); body.turn = carToWorld.slice(); body.pressed.fill(0); tellRiders();
    for (let i = 0; i < 4; i++) { shownSpin[i] = 0; spinBefore[i] = out.spin[i]; }
  }

  // --- Ground marks ----------------------------------------------------------------------------------------------------
  // On a plain floor nothing on screen says that the car moves. `rig.marks` lays a grid of thin lines on the ground,
  // fixed in the world: a few runtime objects, made once at load and moved only when the car crosses a line. They
  // exist only while the scene plays and show only once the car has left its place. Leave `marks` out when the scene
  // has a road or scenery of its own.
  const MARKS = RIG.marks && RIG.marks.every > 0 ? { every: RIG.marks.every * UNIT, count: Math.max(1, Math.round((RIG.marks.reach || 40) / RIG.marks.every)), width: (RIG.marks.width || 0.05) * UNIT, colour: RIG.marks.colour || '#9a9aa0' } : null;
  const marks = { lines: [], middle: null, shown: false };
  async function makeMarks() {
    const long = (4 * MARKS.count + 4) * MARKS.every;
    try {
      for (let across = 0; across < 2; across++) for (let slot = -MARKS.count; slot <= MARKS.count; slot++) {
        const made = await spline.createObject('Cube', { name: 'Car ground mark', visible: false, color: MARKS.colour, position: { x: 0, y: ground.position.y + 0.3 + across * 0.05, z: 0 }, width: across ? MARKS.width : long, height: 0.3, depth: across ? long : MARKS.width });
        marks.lines.push({ id: made.id, across, slot, at: '' });
      }
    } catch (e) { showProblem('the ground marks could not be made (' + (e && e.message) + '); remove rig.marks to drive without them.'); }
  }
  // Each mark owns one slot of a ring: when the car crosses a line of the grid, ONE mark jumps from behind to ahead
  // and the others stay where they are. Rewriting every mark at each crossing cost 5 ms a frame at 150 km/h.
  function placeMarks(show) {
    if (!marks.lines.length || (!show && !marks.shown)) return;
    if (!show) { for (const line of marks.lines) { spline.updateObject(line.id, { visible: false }); line.at = ''; } marks.shown = false; return; }
    const cells = [Math.round(pose.place[0] / MARKS.every), Math.round(pose.place[2] / MARKS.every)], ring = 2 * MARKS.count + 1;
    if (!marks.middle) marks.middle = cells.slice();
    for (let axis = 0; axis < 2; axis++) if (Math.abs(cells[axis] - marks.middle[axis]) >= MARKS.count) marks.middle[axis] = cells[axis]; // the long way: re-centred now and then
    for (const line of marks.lines) {
      const stepped = line.across ? 0 : 1, cell = cells[stepped]; // a mark laid across the car's x axis steps along x
      const here = cell + ((((line.slot - cell) % ring) + ring + MARKS.count) % ring) - MARKS.count, middle = marks.middle[1 - stepped], at = here + ' ' + middle;
      if (at === line.at) continue;
      line.at = at;
      spline.updateObject(line.id, { visible: true, position: stepped === 0 ? { x: here * MARKS.every, z: middle * MARKS.every } : { x: middle * MARKS.every, z: here * MARKS.every } });
    }
    marks.shown = true;
  }
  if (MARKS) makeMarks();

  // --- Keys -------------------------------------------------------------------------------------------------------------
  // Keys are read by POSITION (event.code), not by letter: the same four keys are W A S D on a QWERTY keyboard and
  // Z Q S D on an AZERTY one. Reading event.key instead breaks one of the two layouts. Only the hint shows letters.
  const KEYS = SETTINGS.keys, held = new Set();
  const isHeld = (list) => list.some((code) => held.has(code));
  const readKeys = () => ({ drive: (isHeld(KEYS.forward) ? 1 : 0) - (isHeld(KEYS.back) ? 1 : 0), steer: (isHeld(KEYS.left) ? 1 : 0) - (isHeld(KEYS.right) ? 1 : 0), handbrake: isHeld(KEYS.handbrake) });
  const allKeys = [...KEYS.forward, ...KEYS.back, ...KEYS.left, ...KEYS.right, ...KEYS.handbrake], takeOver = KEYS.takeOver !== false;
  const typing = (e) => { const t = e.target; return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))); };
  let letters = /^fr(?!-CA)|^nl-BE/i.test(navigator.language || '') ? 'Z Q S D' : 'W A S D';
  const hint = document.getElementById('car-hint'), gate = document.getElementById('car-gate'), hud = document.getElementById('car-hud');
  const showHint = () => { hint.textContent = letters + ' or arrows to drive, Space handbrake, R restart, Esc showroom' + (SETTINGS.sound ? ', ' + String(SETTINGS.sound.muteKey).toUpperCase() + ' sound' : ''); };
  const setLetters = (upKey, leftKey) => { if (upKey && leftKey && upKey.length === 1 && leftKey.length === 1) { letters = (upKey + ' ' + leftKey + ' S D').toUpperCase(); showHint(); } };
  try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((map) => setLetters(map.get('KeyW'), map.get('KeyA'))).catch(() => {}); } catch (e) { /* not allowed in this frame: the first key press tells */ }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyW' && e.key.length === 1) setLetters(e.key, e.key.toLowerCase() === 'z' ? 'q' : 'a');
    // A driving key takes the wheel from the showroom or the pause, like the Drive / Resume click (keys typed into a
    // field of the page are left alone). The page still needs the focus first: a click anywhere on the scene gives it.
    if (mode !== 'drive') { if (!takeOver || !allKeys.includes(e.code) || typing(e)) return; setMode('drive'); }
    if (allKeys.includes(e.code)) { held.add(e.code); e.preventDefault(); }
    if (e.repeat) return;
    if (KEYS.restart.includes(e.code)) { sim.reset(); held.clear(); orbit.snap = true; }
    if (KEYS.exit.includes(e.code)) setMode('show');
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  // A key held when the page loses focus never sends its keyup: without this the car drives on by itself.
  window.addEventListener('blur', () => { held.clear(); if (mode === 'drive' && !window.CAR_AUTO) setMode('show', true); });

  // --- Camera -----------------------------------------------------------------------------------------------------------
  // A chase camera kept as an ORBIT around the car (direction, height angle, distance), eased in that space: easing
  // its world position instead lets a fast car run away from it. It looks where the car is going, between the nose
  // and the velocity, so a slide shows as the body turning inside the frame. The lens cannot be read through the
  // bridge, so distances are multiples of the showroom distance, not metres.
  const lookAt0 = add3(centreRestWorld, [0, CAM.lookHeight * UNIT, 0]), away = sub3(rest.camera.place, lookAt0);
  const showroom = { distance: Math.hypot(away[0], away[1], away[2]), around: Math.atan2(away[2], away[0]) };
  showroom.up = Math.asin(away[1] / showroom.distance);
  const feel = { kick: 0, far: 0, tilt: 0, clock: 0 }; // what the car's motion does to the camera: see the end of moveCamera
  const orbit = { around: showroom.around, up: showroom.up, distance: showroom.distance, ahead: [0, 0, 0], dragAround: 0, dragUp: 0, zoom: 1, settled: true };
  if (!(CAM.pullCurve > 0 && CAM.pullCurve <= 1 && CAM.kickRate > 0 && CAM.kick >= 0 && CAM.kick < 3 && CAM.breathe.length === 2 && CAM.breathe[0] >= 0 && CAM.breathe[0] < 0.3 && CAM.breathe[1] > 1)) showProblem('camera: pullCurve, kick, kickRate or breathe out of range');
  function moveCamera(dt) {
    const speed = out.speed, driving = mode === 'drive';
    let around = showroom.around, up = showroom.up, distance = showroom.distance, ahead = [0, 0, 0];
    if (driving) {
      const nose = Math.atan2(pose.heading[2], pose.heading[0]);
      // Look toward the velocity as the car picks up speed; when reversing, stay behind the nose.
      const going = speed > 1 && out.velLong > 0 ? wrapAngle(Math.atan2(pose.velocity[2], pose.velocity[0]) - nose) : 0;
      const weight = CAM.followVelocity * Math.min(1, Math.max(0, (speed - 3) / 7));
      around = nose + weight * going + Math.PI;
      up = CAM.heightDeg * Math.PI / 180;
      distance = showroom.distance * CAM.distance * (1 + CAM.pullBack * Math.pow(Math.min(1, speed / (sim.SET.topSpeedKmh / 3.6)), CAM.pullCurve));
      const lead = Math.min(speed * CAM.leadTime, CAM.leadMax) * UNIT / Math.max(speed, 0.01);
      ahead = [pose.velocity[0] * lead, 0, pose.velocity[2] * lead];
    }
    const rate = driving ? CAM.turnRate : 3;
    if (orbit.snap) { orbit.snap = false; orbit.around = around + orbit.dragAround; orbit.distance = distance * orbit.zoom; orbit.ahead = [0, 0, 0]; } // after a restart: be behind the car at once, no swoop
    orbit.around += wrapAngle(around + orbit.dragAround - orbit.around) * (1 - Math.exp(-rate * dt));
    orbit.up = ease(orbit.up, Math.max(0.03, Math.min(1.4, up + orbit.dragUp)), rate, dt);
    orbit.distance = ease(orbit.distance, distance * orbit.zoom, rate, dt);
    for (let i = 0; i < 3; i++) orbit.ahead[i] = ease(orbit.ahead[i], ahead[i], 3, dt);
    // Feel. Acceleration pushes the camera back and braking brings it in (kick), cornering leans it into the turn
    // (tilt), and speed makes it tremble (shake). The kick is a visible dolly (about 1 m in a hard stop); tilt and
    // shake are felt more than seen. A slow breathing drift keeps the shot alive at rest and at cruise.
    feel.kick = ease(feel.kick, driving ? Math.max(-1.2, Math.min(1.2, out.accelLong)) * CAM.kick * UNIT : 0, CAM.kickRate, dt);
    feel.tilt = ease(feel.tilt, driving ? Math.max(-1.2, Math.min(1.2, out.accelLat)) * CAM.tiltDegPerG * Math.PI / 180 : 0, 3, dt);
    feel.clock += dt;
    const rush = driving ? Math.min(1, speed / (sim.SET.topSpeedKmh / 3.6)) : 0, tremble = CAM.shake * UNIT * rush * rush;
    const breath = CAM.breathe[0] * UNIT, phase = feel.clock * 2 * Math.PI / CAM.breathe[1], far = orbit.distance + feel.kick + breath * Math.sin(phase);
    feel.far = far;
    const at = add3(pose.place, [0, CAM.lookHeight * UNIT, 0]), flat = Math.cos(orbit.up) * far;
    let from = add3(at, [flat * Math.cos(orbit.around), Math.sin(orbit.up) * far + 0.5 * breath * Math.sin(phase * 0.73 + 1.1), flat * Math.sin(orbit.around)]);
    const turn = M3.lookFrom(from, add3(at, orbit.ahead));
    if (tremble > 0) { // two unrelated tremors, along the camera's own right and up axes
      const right = tremble * (Math.sin(feel.clock * 71) + Math.sin(feel.clock * 113 + 1.3)) / 2, up = tremble * (Math.sin(feel.clock * 89 + 0.7) + Math.sin(feel.clock * 127)) / 2;
      from = add3(from, [turn[0] * right + turn[1] * up, turn[3] * right + turn[4] * up, turn[6] * right + turn[7] * up]);
    }
    spline.updateObject(rest.camera.id, { position: xyz(from), rotation: M3.toEuler(feel.tilt ? M3.mul(turn, M3.rotZ(feel.tilt)) : turn) });
    orbit.settled = !driving && pose.atRest && Math.abs(feel.kick) < 0.3 && Math.abs(feel.tilt) < 0.001 && !orbit.dragAround && !orbit.dragUp && orbit.zoom === 1 && Math.abs(wrapAngle(orbit.around - showroom.around)) < 0.002 && Math.abs(orbit.distance - showroom.distance) < 0.5;
    if (orbit.settled) spline.updateObject(rest.camera.id, { position: xyz(rest.camera.place), rotation: rest.camera.euler });
  }
  // Drag to look around the car, wheel to zoom. The offset is the user's: it stays until they double-click.
  const stage = document.getElementById('car-stage');
  let dragging = null;
  stage.addEventListener('pointerdown', (e) => { dragging = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointerup', () => { dragging = null; });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    orbit.dragAround += (e.clientX - dragging[0]) * 0.006; orbit.dragUp = Math.max(-0.5, Math.min(1.2, orbit.dragUp + (e.clientY - dragging[1]) * 0.004));
    dragging = [e.clientX, e.clientY]; orbit.settled = false;
  });
  stage.addEventListener('dblclick', () => { orbit.dragAround = 0; orbit.dragUp = 0; orbit.zoom = 1; orbit.settled = false; });
  stage.addEventListener('wheel', (e) => { orbit.zoom = Math.max(0.5, Math.min(2.5, orbit.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); orbit.settled = false; e.preventDefault(); }, { passive: false });

  // --- Showroom and drive -----------------------------------------------------------------------------------------------
  // Nothing moves until the visitor asks: the Drive click, or a driving key once the page has the focus (keys.takeOver).
  // Until then the scene stays the still shot it was.
  let mode = 'show';
  const eachFrame = []; // what the effects (section 4) run every frame: fn(dt, driving)
  function setMode(next, paused) {
    mode = next; held.clear();
    gate.style.display = next === 'show' ? 'block' : 'none'; hud.style.display = next === 'drive' ? 'block' : 'none';
    document.getElementById('car-go').textContent = paused ? 'Resume' : 'Drive';
    if (next === 'show' && !paused) { sim.reset(); restoreScene(); }
    orbit.settled = false;
  }
  document.getElementById('car-go').addEventListener('click', () => { setMode('drive'); window.focus(); });
  showHint();

  // --- The loop ---------------------------------------------------------------------------------------------------------
  // A fixed 120 Hz step, whatever the display does: the model is tuned at that step. What is drawn is the state
  // between the last two steps, so motion stays smooth at any frame rate.
  const STEP = 1 / 120, before = { x: 0, y: 0, yaw: 0 };
  let last = performance.now(), pending = 0, hudClock = 0;
  const speedText = document.getElementById('car-speed'), gearText = document.getElementById('car-gear');
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const auto = window.CAR_AUTO; // a test hook: { drive, steer, handbrake } drives the car without keys
    if (auto && mode !== 'drive') setMode('drive');
    if (mode === 'drive') {
      const keys = auto || readKeys();
      pending += dt;
      while (pending >= STEP) { before.x = out.x; before.y = out.y; before.yaw = out.yaw; sim.step(STEP, keys); pending -= STEP; }
      const blend = pending / STEP;
      turnWheels();
      writeCar(before.x + (out.x - before.x) * blend, before.y + (out.y - before.y) * blend, before.yaw + (out.yaw - before.yaw) * blend);
      hudClock += dt;
      if (hudClock > 0.1) { hudClock = 0; speedText.textContent = Math.round(out.speed * 3.6); gearText.textContent = out.direction < 0 ? 'R' : out.speed < 0.3 && out.throttle < 0.05 ? 'N' : out.gear; }
    }
    if (MARKS) placeMarks(!pose.atRest);
    for (const run of eachFrame) run(dt, mode === 'drive');
    if (!orbit.settled) moveCamera(dt);
  }
  // What other parts of the document read: the effects, the smoke and the sound are driven by `window.CAR.out`, and never write to the car.
  // `signals` is where a section tells the ones after it what it worked out (section 5: `signals.exhaust`, the bursts the sound pops on).
  // `camera()` is a read-only lab read-out in metres: far (camera to look point), kick, and pull (the pull-back, as a share of the chase distance).
  window.CAR = { camera: () => ({ far: feel.far / UNIT, kick: feel.kick / UNIT, pull: orbit.distance / (showroom.distance * CAM.distance) - 1 }), out, settings: sim.SET, measured: Object.freeze(measured), pose, mode: () => mode, unit: UNIT, groundHeight: ground.position.y, topSpeed: sim.SET.topSpeedKmh / 3.6, wheelContact, body, rides, inCar, signals: {}, eachFrame: (run) => eachFrame.push(run) };
  if (typeof startEffects === 'function') startEffects(window.CAR);
  if (typeof startVfx === 'function') startVfx(window.CAR);
  if (typeof startSound === 'function') startSound(window.CAR);
  requestAnimationFrame(frame);
  /*LAB*/
}
startCar();
