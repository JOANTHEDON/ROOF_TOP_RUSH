// The driving model: one car on flat ground, pure JavaScript, no DOM and no scene access.
// The same file runs in Node (bench.mjs loops on it at a thousand times real time) and, inlined by emit.mjs, in the
// scene's HTML document. Everything here is in metres, seconds, kilograms and radians.
//
// Frame: x forward and y to the LEFT at yaw 0, yaw counter-clockwise seen from above (a left turn is positive).
// Body frame: velLong along the nose, velLat to the left, yawRate about the vertical.
//
// The model is a planar bicycle with a slip angle per axle, a tyre curve that peaks and then falls, a friction
// circle shared by drive, brake and cornering, load transfer under acceleration, and a kinematic pull at walking pace
// where slip angles stop meaning anything. On top of it sit the things that make two-state keys drivable: the keys
// command a front SLIP ANGLE (not a wheel angle), throttle and brake are ramped, and the gearbox is automatic.

export const G = 9.81;
const AIR = 1.2; // kg/m3
const RAD = Math.PI / 180;

// Settings. Read-only once the sim is made; an unknown key or a non-finite number throws at load.
export const DEFAULTS = Object.freeze({
  // The car. wheelbase, track and wheelRadius are measured on the rig by the document and passed in.
  massKg: 1350,
  wheelbase: 2.7,
  track: 1.6,
  wheelRadius: 0.34,
  frontWeight: 0.44, // share of the weight on the front axle at rest
  cgHeight: 0.46,
  yawInertiaScale: 1, // Iz = mass * cgToFront * cgToRear * this
  driveRear: 1, // 1 rear-wheel drive, 0 front-wheel drive, between: all-wheel drive

  // Engine and automatic gearbox.
  powerKw: 300,
  driveEfficiency: 0.9,
  redlineRpm: 8200,
  idleRpm: 1000,
  launchRpm: 4200, // where the clutch holds the engine from a standstill at full throttle
  gears: 6,
  firstGearKmh: 75, // speed at the redline in first
  topSpeedKmh: 290, // speed at the redline in top gear (reached only if the power beats the drag)
  reverseKmh: 45,
  shiftTime: 0.12, // seconds of cut torque per upshift
  engineBrakeG: 0.1, // deceleration at the redline with the throttle closed

  // Brakes.
  brakeG: 1.35, // what the pedal asks for; the tyres give what they can
  brakeBias: 0.62, // front share
  abs: 0.97, // share of the tyre's limit the brakes may use; 0 turns it off (wheels lock)
  handbrakeGrip: 0.3, // share of its cornering grip the rear axle keeps while the handbrake holds it (0: locked wheels)

  // Tyres.
  grip: 1.22, // peak friction at the static load
  gripRearBias: 1.06, // rear tyres wider than the front: a stable car pushes its nose first
  peakSlipDeg: 7.5, // slip angle where the lateral force peaks
  slideGrip: 0.86, // share of the peak left when the tyre slides
  loadSensitivity: 0.12, // friction lost per 100 % of extra load
  combinedFloor: 0.45, // lateral grip left under full braking or full power (0 is a true friction circle)

  // Air and rolling.
  dragArea: 0.62, // Cd * A, m2
  downforceArea: 0.5, // Cl * A, m2
  aeroFront: 0.42, // share of the downforce on the front axle
  rolling: 0.014,

  // Keys to pedals and steering.
  throttleRise: 7, // per second: 0 to 1 in 1 / 7 s
  throttleFall: 12,
  brakeRise: 9,
  brakeFall: 14,
  steerLockDeg: 32, // the largest angle a front wheel reaches (the inner one, at full lock): what the wheel arch allows
  steerTime: 0.22, // seconds for a held key to reach its full effect (the only smoothing on the keys)
  steerReturnTime: 0.12, // seconds to come back when it is released or reversed
  steerSpeedDeg: 420, // how fast the road wheels themselves can swing, degrees per second
  steerSlipGain: 1.0, // full key asks for this many peak slip angles at the front tyres
  steerAssist: 1, // 0: keys set the wheel angle; 1: keys set the front slip angle (the wheels follow the slide)
  assistFromKmh: 10, // the assist fades in between these two speeds
  assistFullKmh: 32,
  tractionControl: 0.7, // 1: power never breaks the rear loose; 0: it takes the whole friction circle
  stability: 0.8, // yaw damping toward the rate the steering asks for
  driftFromDeg: 9, // traction and stability control fade out between these two slip angles: once the car is
  driftFullDeg: 22, // sideways, power keeps it there, and lifting brings it back
  driftGrip: 0.72, // share of its grip the rear keeps in a slide with the throttle down: power holds the drift,
  // lifting gives the grip back and the car straightens
  driftMaxDeg: 38, // near this slip angle traction control comes back and catches the slide
  yawRateLimit: 2.6, // the car may rotate this many times faster than its grip can bend its path; beyond, it is damped
  rearBrakeYield: 1, // how much the rear brakes give way to cornering (1: braking in a turn never spins the car)

  // Sprung body (what the eye sees; it does not feed back into the tyres).
  rollDegPerG: 2.4,
  squatDegPerG: 0.9,
  diveDegPerG: 1.3,
  rollMaxDeg: 3.2,
  pitchMaxDeg: 1.6,
  heavePerG: 0.012, // metres the body sits down per g of combined load
  bodyHz: 2.1,
  bodyDamping: 0.55,

  // Numerical guards.
  kinematicBelowKmh: 6, // under this speed the car follows its wheels exactly
  dynamicAboveKmh: 15, // above this one the tyres decide
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

function checkSettings(user) {
  for (const key of Object.keys(user)) if (!(key in DEFAULTS)) throw new Error('car-controller: unknown setting "' + key + '"');
  const SET = Object.freeze({ ...DEFAULTS, ...user });
  for (const [key, value] of Object.entries(SET)) if (!Number.isFinite(value)) throw new Error('car-controller: setting "' + key + '" is not a number');
  const must = (ok, text) => { if (!ok) throw new Error('car-controller: ' + text); };
  must(SET.massKg > 100 && SET.wheelbase > 0.5 && SET.track > 0.3 && SET.wheelRadius > 0.05, 'mass, wheelbase, track and wheelRadius must be real sizes in kg and metres');
  must(SET.frontWeight > 0.2 && SET.frontWeight < 0.8, 'frontWeight is a share between 0.2 and 0.8');
  must(SET.gears >= 1 && SET.gears <= 10 && Number.isInteger(SET.gears), 'gears is a whole number from 1 to 10');
  must(SET.topSpeedKmh > SET.firstGearKmh, 'topSpeedKmh must be above firstGearKmh');
  must(SET.slideGrip > 0.3 && SET.slideGrip <= 1, 'slideGrip is a share between 0.3 and 1');
  must(SET.peakSlipDeg >= 3 && SET.peakSlipDeg <= 20, 'peakSlipDeg is between 3 and 20');
  must(SET.dynamicAboveKmh > SET.kinematicBelowKmh, 'dynamicAboveKmh must be above kinematicBelowKmh');
  return SET;
}

// Values computed from the settings, in their own object: nothing here is ever written back into the settings.
function deriveCar(SET) {
  const cgToFront = SET.wheelbase * (1 - SET.frontWeight), cgToRear = SET.wheelbase * SET.frontWeight;
  const weight = SET.massKg * G;
  // Tyre curve sin(C atan(B s)), s = slip / peak slip: it peaks at exactly 1 for s = 1 and tends to slideGrip.
  const curveC = (2 * (Math.PI - Math.asin(SET.slideGrip))) / Math.PI, curveB = Math.tan(Math.PI / (2 * curveC));
  // Gears as "speed at the redline", spread geometrically from first to top.
  const first = SET.firstGearKmh / 3.6, top = SET.topSpeedKmh / 3.6, gearSpeeds = [];
  for (let i = 0; i < SET.gears; i++) gearSpeeds.push(SET.gears === 1 ? top : first * Math.pow(top / first, i / (SET.gears - 1)));
  // Torque curve, normalised so that its best power is 1: force in a gear = powerW / (gear speed) * torque(x).
  let bestPower = 0;
  for (let x = 0.2; x <= 1; x += 0.005) bestPower = Math.max(bestPower, torqueCurve(x) * x);
  const powerW = SET.powerKw * 1000 * SET.driveEfficiency;
  return Object.freeze({
    cgToFront, cgToRear, weight, curveB, curveC,
    yawInertia: SET.massKg * cgToFront * cgToRear * SET.yawInertiaScale,
    loadFrontRest: weight * SET.frontWeight, loadRearRest: weight * (1 - SET.frontWeight),
    peakSlip: SET.peakSlipDeg * RAD, steerLock: Math.atan((SET.wheelbase * Math.tan(SET.steerLockDeg * RAD)) / (SET.wheelbase + (SET.track / 2) * Math.tan(SET.steerLockDeg * RAD))), driftFrom: SET.driftFromDeg * RAD, driftFull: SET.driftFullDeg * RAD, driftMax: SET.driftMaxDeg * RAD,
    gearSpeeds: Object.freeze(gearSpeeds), reverseSpeed: SET.reverseKmh / 3.6,
    gearForces: Object.freeze(gearSpeeds.map((v) => powerW / (bestPower * v))), reverseForce: powerW / (bestPower * first),
    idleX: SET.idleRpm / SET.redlineRpm, launchX: SET.launchRpm / SET.redlineRpm,
    kinematicBelow: SET.kinematicBelowKmh / 3.6, dynamicAbove: SET.dynamicAboveKmh / 3.6,
    assistFrom: SET.assistFromKmh / 3.6, assistFull: SET.assistFullKmh / 3.6,
  });
}

// Engine torque against rpm / redline: broad, peaking at 62 % of the redline, 77 % of the peak left at the redline.
function torqueCurve(x) { const d = x - 0.62; return Math.max(0, 1 - 1.6 * d * d); }

export function createSim(userSettings = {}) {
  const SET = checkSettings(userSettings);
  const CAR = deriveCar(SET);
  const state = {};
  // What the rest of the document reads each frame: the rig, the camera, and later the effects and the sound.
  const out = {
    x: 0, y: 0, yaw: 0, speed: 0, velLong: 0, velLat: 0, yawRate: 0,
    steer: 0, steerLeft: 0, steerRight: 0, // road-wheel angles, radians, left positive
    spin: [0, 0, 0, 0], // wheel rotation angles, radians: front left, front right, rear left, rear right
    roll: 0, pitch: 0, heave: 0, // body: roll to the right, nose up, metres up
    accelLong: 0, accelLat: 0, // in g, body frame
    slipAngle: 0, // angle between the nose and where the car goes, radians
    slideFront: 0, slideRear: 0, // 0 gripping, 1 fully sliding: tyre smoke and squeal read these
    wheelSpin: 0, // 0..1: driven wheels spinning faster than the road
    locked: 0, // 1 while the rear wheels are held by the handbrake
    absActive: 0, throttle: 0, brake: 0, handbrake: 0,
    gear: 1, rpm: SET.idleRpm, shifting: 0, direction: 1,
  };
  const axleF = { fx: 0, fy: 0, slide: 0, spin: 0, lock: 0, abs: 0 }, axleR = { fx: 0, fy: 0, slide: 0, spin: 0, lock: 0, abs: 0 };

  function reset(pose = {}) {
    Object.assign(state, {
      x: pose.x || 0, y: pose.y || 0, yaw: pose.yaw || 0, velLong: 0, velLat: 0, yawRate: 0,
      steer: 0, steerKey: 0, throttle: 0, brake: 0, direction: 1, gear: 1, shiftTimer: 0, rpmX: CAR.idleX,
      accelLong: 0, accelLat: 0, spinFL: 0, spinFR: 0, spinRL: 0, spinRR: 0, rearWheelSpeed: 0,
      roll: 0, rollVel: 0, pitch: 0, pitchVel: 0, heave: 0, heaveVel: 0, handFade: 0,
    });
    publish(0, 0, 0);
  }

  // One axle. Velocities are those of its contact patch in the wheel's own frame; forces come back in that frame.
  function axle(res, velAlong, velAcross, load, mu, driveForce, brakeForce, held, tractionControl, brakeYield) {
    res.fx = res.fy = res.slide = res.spin = res.lock = res.abs = 0;
    const limit = mu * load;
    if (limit <= 0) return;
    const patch = Math.hypot(velAlong, velAcross);
    const slip = Math.atan2(velAcross, Math.max(Math.abs(velAlong), 1));
    const shape = Math.sin(CAR.curveC * Math.atan((CAR.curveB * slip) / CAR.peakSlip));
    const askAcross = limit * Math.abs(shape);
    const locks = held || (SET.abs <= 0 && brakeForce > limit);
    if (locks) {
      // A wheel that does not turn rubs against its own motion: the force opposes the patch velocity as a whole,
      // which both slows the car and lets the tail step out. Truly locked wheels keep almost no cornering force at
      // small angles and the car spins on a tap; handbrakeGrip leaves some of the rolling tyre's force in.
      const k = (limit * SET.slideGrip) / Math.max(patch, 0.5), keep = held ? SET.handbrakeGrip : 0;
      res.fx = -velAlong * k; res.fy = lerp(-velAcross * k, -Math.sign(shape) * askAcross, keep);
      res.slide = clamp(patch / 3, 0, 1); res.lock = 1;
      return;
    }
    // Brakes, up to what ABS allows; an axle that yields keeps most of what cornering asks for (see driveLimit).
    const room = Math.sqrt(1 - 0.7225 * shape * shape);
    const brakeLimit = (SET.abs > 0 ? SET.abs : 1) * limit * lerp(1, room, brakeYield);
    const braking = Math.min(brakeForce, brakeLimit) * clamp(velAlong / 0.5, -1, 1);
    if (brakeForce > brakeLimit) res.abs = 1;
    // Power: traction control leaves the tyre most of what cornering asks for, no traction control takes it all.
    const driveLimit = limit * lerp(1, room, tractionControl);
    const driving = clamp(driveForce, -driveLimit, driveLimit);
    if (Math.abs(driveForce) > driveLimit) res.spin = (1 - tractionControl) * clamp(Math.abs(driveForce) / limit - 1, 0, 1);
    res.fx = driving - braking;
    const leftAcross = Math.max(SET.combinedFloor * limit, Math.sqrt(Math.max(0, limit * limit - res.fx * res.fx)));
    res.fy = -Math.sign(shape) * Math.min(askAcross, leftAcross);
    const past = Math.abs(slip) / CAR.peakSlip;
    res.slide = clamp(Math.max((past - 1) / 1.5, askAcross > leftAcross ? (askAcross - leftAcross) / limit : 0), 0, 1);
  }

  function gearbox(dt, speedAlong) {
    const st = state, forward = st.direction > 0;
    if (st.shiftTimer > 0) st.shiftTimer -= dt;
    else if (forward) {
      const here = speedAlong / CAR.gearSpeeds[st.gear - 1];
      // Short shifts at part throttle, the redline at full throttle; a kick-down keeps the engine above mid range.
      if (here > lerp(0.55, 0.985, st.throttle) && st.gear < SET.gears) { st.gear += 1; st.shiftTimer = SET.shiftTime; }
      else if (st.gear > 1 && speedAlong / CAR.gearSpeeds[st.gear - 2] < lerp(0.36, 0.7, st.throttle)) { st.gear -= 1; st.shiftTimer = SET.shiftTime * 0.5; }
    }
    if (!forward) st.gear = 1;
    const gearSpeed = forward ? CAR.gearSpeeds[st.gear - 1] : CAR.reverseSpeed;
    const wheelX = speedAlong / gearSpeed;
    // From a standstill the clutch slips and holds the engine where it pulls.
    const engineX = Math.max(wheelX, lerp(CAR.idleX, CAR.launchX, st.throttle));
    st.rpmX = damp(st.rpmX, Math.min(engineX, 1), 14, dt);
    if (st.shiftTimer > 0) return 0;
    if (st.throttle < 0.02) return -SET.engineBrakeG * CAR.weight * clamp(wheelX, 0, 1) * clamp(speedAlong / 2, 0, 1);
    if (wheelX >= 1) return 0; // rev limiter
    return st.throttle * (forward ? CAR.gearForces[st.gear - 1] : CAR.reverseForce) * torqueCurve(Math.min(engineX, 1));
  }

  function step(dt, input) {
    const st = state, L = SET.wheelbase;
    const drive = clamp(+input.drive || 0, -1, 1), steerIn = clamp(+input.steer || 0, -1, 1), hand = !!input.handbrake;
    const speed = Math.hypot(st.velLong, st.velLat);

    // Keys to pedals. Backward brakes while the car rolls forward, then selects reverse; forward does the opposite.
    if (st.direction > 0 && drive < 0 && st.velLong < 0.5) st.direction = -1;
    else if (st.direction < 0 && drive > 0 && st.velLong > -0.5) st.direction = 1;
    const wantThrottle = drive * st.direction > 0 ? Math.abs(drive) : 0, wantBrake = drive * st.direction < 0 ? Math.abs(drive) : 0;
    st.throttle = approach(st.throttle, wantThrottle, (wantThrottle > st.throttle ? SET.throttleRise : SET.throttleFall) * dt);
    st.brake = approach(st.brake, wantBrake, (wantBrake > st.brake ? SET.brakeRise : SET.brakeFall) * dt);
    st.handFade = hand ? 1 : Math.max(0, st.handFade - dt / 0.6);

    // Keys to steering. With the assist, a key asks the front tyres for a slip angle around their peak, added to the
    // direction the front axle is already travelling in: no key lines the wheels up with the motion (the car
    // straightens itself, and counter-steers by itself in a slide), a full key is the most the tyres can give at
    // any speed. Without it, a key sets a wheel angle, limited to what the grip can use at that speed.
    const assist = SET.steerAssist * smooth(CAR.assistFrom, CAR.assistFull, st.velLong);
    const frontHeading = Math.atan2(st.velLat + CAR.cgToFront * st.yawRate, Math.max(st.velLong, CAR.assistFrom));
    const gripAngle = Math.atan((L * SET.grip * G) / Math.max(speed * speed, 1));
    const ask = Math.min(CAR.steerLock, CAR.peakSlip * SET.steerSlipGain + (1 - assist) * gripAngle);
    // The key itself is ramped once, faster on the way back; the wheels then follow their target at their own speed.
    const pressing = Math.abs(steerIn) > Math.abs(st.steerKey) && steerIn * st.steerKey >= 0;
    st.steerKey = approach(st.steerKey, steerIn, dt / (pressing ? SET.steerTime : SET.steerReturnTime));
    const steerTarget = clamp(assist * frontHeading + st.steerKey * ask, -CAR.steerLock, CAR.steerLock);
    st.steer = approach(st.steer, steerTarget, SET.steerSpeedDeg * RAD * dt);
    // Sideways on purpose: the further the car is into a slide, the less the electronics hold it.
    // Near driftMax they come back, so a held drift settles at an angle instead of ending in a spin.
    const slipNow = speed > CAR.dynamicAbove ? Math.abs(Math.atan2(st.velLat, Math.abs(st.velLong))) : 0;
    const catching = smooth(CAR.driftMax - 12 * RAD, CAR.driftMax, slipNow);
    const hold = lerp((1 - smooth(CAR.driftFrom, CAR.driftFull, slipNow)) * (1 - st.handFade), 1, catching);
    const traction = lerp(SET.tractionControl * hold, 1, catching);
    const loosen = lerp(1, SET.driftGrip, smooth(CAR.driftFrom, CAR.driftFull, slipNow) * (1 - catching) * st.throttle);

    // Loads: weight moves to the rear under power and to the front under brakes; the air presses both.
    const press = 0.5 * AIR * SET.downforceArea * speed * speed;
    const shift = (SET.massKg * st.accelLong * SET.cgHeight) / L;
    const loadFront = Math.max(0, CAR.loadFrontRest - shift + press * SET.aeroFront);
    const loadRear = Math.max(0, CAR.loadRearRest + shift + press * (1 - SET.aeroFront));
    const muFront = SET.grip * clamp(1 - SET.loadSensitivity * (loadFront / CAR.loadFrontRest - 1), 0.6, 1.3);
    const muRear = SET.grip * SET.gripRearBias * loosen * clamp(1 - SET.loadSensitivity * (loadRear / CAR.loadRearRest - 1), 0.6, 1.3);

    // Pedal forces.
    const engine = gearbox(dt, Math.abs(st.velLong)) * st.direction;
    const brakeTotal = st.brake * SET.brakeG * CAR.weight;
    const sinS = Math.sin(st.steer), cosS = Math.cos(st.steer);
    const frontX = st.velLong, frontY = st.velLat + CAR.cgToFront * st.yawRate, rearY = st.velLat - CAR.cgToRear * st.yawRate;
    axle(axleF, frontX * cosS + frontY * sinS, -frontX * sinS + frontY * cosS, loadFront, muFront, engine * (1 - SET.driveRear), brakeTotal * SET.brakeBias, false, traction, 0);
    axle(axleR, st.velLong, rearY, loadRear, muRear, engine * SET.driveRear, brakeTotal * (1 - SET.brakeBias), hand, traction, SET.rearBrakeYield);

    // Forces on the body.
    const dragK = 0.5 * AIR * SET.dragArea * speed, roll = SET.rolling * CAR.weight * clamp(st.velLong / 0.5, -1, 1);
    const forceLong = axleF.fx * cosS - axleF.fy * sinS + axleR.fx - dragK * st.velLong - roll;
    const forceLat = axleF.fx * sinS + axleF.fy * cosS + axleR.fy - dragK * st.velLat;
    let yawAccel = (CAR.cgToFront * (axleF.fx * sinS + axleF.fy * cosS) - CAR.cgToRear * axleR.fy) / CAR.yawInertia;
    if (SET.stability > 0 && speed > CAR.dynamicAbove) {
      // Stability control in one line: pull the yaw rate toward what the steering asks for, never past the grip.
      const most = (SET.grip * G) / speed, wanted = clamp((st.velLong * Math.tan(st.steer)) / L, -most, most);
      yawAccel -= SET.stability * hold * 6 * (st.yawRate - wanted);
      // A spin is yaw momentum the tyres can no longer stop: the handbrake builds it in half a second. Damp what
      // goes beyond a multiple of the path's own turn rate, and the slide stays catchable at any speed.
      const over = Math.abs(st.yawRate) - SET.yawRateLimit * most;
      if (SET.yawRateLimit > 0 && over > 0) yawAccel -= Math.sign(st.yawRate) * over * 10;
    }

    // Integrate: velocities first, then the pose with the new velocities (semi-implicit Euler).
    const cosY = Math.cos(st.yaw), sinY = Math.sin(st.yaw);
    const beforeX = st.velLong * cosY - st.velLat * sinY, beforeY = st.velLong * sinY + st.velLat * cosY;
    st.velLong += (forceLong / SET.massKg + st.velLat * st.yawRate) * dt;
    st.velLat += (forceLat / SET.massKg - st.velLong * st.yawRate) * dt;
    st.yawRate += yawAccel * dt;

    // At walking pace a slip angle is a ratio of two tiny numbers, and the tyre forces are too stiff for the time
    // step: the yaw rate flips between two values on alternate steps (measured: 3.4 and 5.4 deg/s at 3 km/h). Below
    // kinematicBelow the car follows its wheels exactly; the blend ends at dynamicAbove. A locked or spinning rear
    // axle is left alone so that handbrake turns and donuts still work at low speed.
    // The test is on the speed, not on velLong: a car sliding sideways is fast with almost no forward speed.
    const loose = Math.max(axleR.lock, axleR.spin) * smooth(0.5, 2, speed);
    const tyres = lerp(smooth(CAR.kinematicBelow, CAR.dynamicAbove, speed), 1, loose);
    if (tyres < 1) {
      const k = 1 - Math.pow(tyres, dt * 120), rate = (st.velLong * Math.tan(st.steer)) / L;
      st.yawRate += (rate - st.yawRate) * k; st.velLat += (CAR.cgToRear * rate - st.velLat) * k;
    }
    // Standing still is a state, not a small speed: without it the car creeps and the forces chatter.
    if (speed < 0.25 && st.throttle < 0.02) { st.velLong = 0; st.velLat = 0; st.yawRate = 0; }

    st.yaw += st.yawRate * dt;
    const cosN = Math.cos(st.yaw), sinN = Math.sin(st.yaw);
    const afterX = st.velLong * cosN - st.velLat * sinN, afterY = st.velLong * sinN + st.velLat * cosN;
    st.x += afterX * dt; st.y += afterY * dt;

    // Accelerations as the body feels them, from the change of the world velocity (true at any speed, with or
    // without the kinematic pull), low-passed: they move the weight and the sprung body.
    const accX = (afterX - beforeX) / dt, accY = (afterY - beforeY) / dt;
    st.accelLong = damp(st.accelLong, accX * cosN + accY * sinN, 18, dt);
    st.accelLat = damp(st.accelLat, -accX * sinN + accY * cosN, 18, dt);

    // Wheels: each rolls at its own road speed; driven wheels spin up when they lose traction, held wheels stop.
    const half = SET.track / 2, radius = SET.wheelRadius;
    const rearRoad = st.velLong, spinUp = axleR.spin > 0 ? Math.max(Math.abs(rearRoad), st.rpmX * (st.direction > 0 ? CAR.gearSpeeds[st.gear - 1] : CAR.reverseSpeed)) * st.direction : rearRoad;
    st.rearWheelSpeed = damp(st.rearWheelSpeed, axleR.lock ? 0 : lerp(rearRoad, spinUp, clamp(axleR.spin * 3, 0, 1)), axleR.lock ? 30 : 12, dt);
    const rearExtra = st.rearWheelSpeed - rearRoad;
    st.spinFL += ((frontX - st.yawRate * half) / radius) * dt; st.spinFR += ((frontX + st.yawRate * half) / radius) * dt;
    st.spinRL += ((axleR.lock ? st.rearWheelSpeed : rearRoad - st.yawRate * half + rearExtra) / radius) * dt;
    st.spinRR += ((axleR.lock ? st.rearWheelSpeed : rearRoad + st.yawRate * half + rearExtra) / radius) * dt;

    // Sprung body: three springs chasing targets set by the accelerations.
    const gLong = st.accelLong / G, gLat = st.accelLat / G, w = 2 * Math.PI * SET.bodyHz, c = 2 * SET.bodyDamping * w;
    const rollTo = clamp(SET.rollDegPerG * gLat, -SET.rollMaxDeg, SET.rollMaxDeg) * RAD;
    const pitchTo = clamp((gLong > 0 ? SET.squatDegPerG : SET.diveDegPerG) * gLong, -SET.pitchMaxDeg, SET.pitchMaxDeg) * RAD;
    const heaveTo = -SET.heavePerG * Math.min(1.5, Math.abs(gLong) + Math.abs(gLat));
    st.rollVel += (-w * w * (st.roll - rollTo) - c * st.rollVel) * dt; st.roll += st.rollVel * dt;
    st.pitchVel += (-w * w * (st.pitch - pitchTo) - c * st.pitchVel) * dt; st.pitch += st.pitchVel * dt;
    st.heaveVel += (-w * w * (st.heave - heaveTo) - c * st.heaveVel) * dt; st.heave += st.heaveVel * dt;

    publish(axleF.slide, axleR.slide, hand ? 1 : 0);
    return out;
  }

  function publish(slideFront, slideRear, handbrake) {
    const st = state, o = out, L = SET.wheelbase, half = SET.track / 2;
    o.x = st.x; o.y = st.y; o.yaw = st.yaw; o.velLong = st.velLong; o.velLat = st.velLat; o.yawRate = st.yawRate;
    o.speed = Math.hypot(st.velLong, st.velLat);
    o.steer = st.steer;
    // Ackermann: the inner wheel turns more than the outer one, both aiming at the same centre.
    const t = Math.tan(st.steer);
    o.steerLeft = Math.atan2(L * t, L - half * t); o.steerRight = Math.atan2(L * t, L + half * t);
    if (Math.abs(o.steerLeft) > Math.PI / 2) o.steerLeft -= Math.sign(o.steerLeft) * Math.PI;
    if (Math.abs(o.steerRight) > Math.PI / 2) o.steerRight -= Math.sign(o.steerRight) * Math.PI;
    o.spin[0] = st.spinFL; o.spin[1] = st.spinFR; o.spin[2] = st.spinRL; o.spin[3] = st.spinRR;
    o.roll = st.roll; o.pitch = st.pitch; o.heave = st.heave;
    o.accelLong = st.accelLong / G; o.accelLat = st.accelLat / G;
    o.slipAngle = o.speed > 1 ? Math.atan2(st.velLat, Math.abs(st.velLong)) : 0;
    o.slideFront = slideFront; o.slideRear = slideRear; o.wheelSpin = axleR.spin; o.locked = axleR.lock; o.absActive = Math.max(axleF.abs, axleR.abs);
    o.throttle = st.throttle; o.brake = st.brake; o.handbrake = handbrake;
    o.gear = st.gear; o.rpm = st.rpmX * SET.redlineRpm; o.shifting = st.shiftTimer > 0 ? 1 : 0; o.direction = st.direction;
  }

  reset();
  return { SET, CAR, state, out, step, reset };
}
