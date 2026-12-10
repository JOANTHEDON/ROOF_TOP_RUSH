# The driving model, the bench and the camera

## The model (`scripts/sim.mjs`)

Pure JavaScript, one car on flat ground, no DOM and no scene access. The same file runs in Node (the bench, at a
thousand times real time) and in the page, inlined by the emitter. Metres, seconds, kilograms, radians.

- **A planar bicycle model**: one slip angle per axle, a tyre curve `sin(C atan(B s))` that peaks at `peakSlipDeg`
  and falls to `slideGrip` of the peak, a friction circle shared by drive, brake and cornering (`combinedFloor` keeps
  some lateral grip under full braking or power), load transfer under acceleration (`cgHeight`), load sensitivity,
  drag and downforce.
- **A kinematic pull at walking pace**: below `kinematicBelowKmh` the car follows its wheels exactly, above
  `dynamicAboveKmh` the tyres decide, blended between. Slip angles mean nothing near a stop; without it the car
  jitters and creeps.
- **Keys command a front SLIP ANGLE, not a wheel angle** (`steerAssist` 1): two-state keys on a real steering ratio
  either do nothing or spin the car. The wheels follow the slide, so the car counter-steers by itself and shows
  opposite lock in a drift. The assist fades in between `assistFromKmh` and `assistFullKmh`.
- **Ramped pedals**: throttle and brake rise and fall at set rates; steering reaches full effect in `steerTime`.
- **Electronics that step aside in a drift**: traction control and yaw stability fade out between `driftFromDeg`
  and `driftFullDeg` of slip; with the throttle down the rear keeps `driftGrip` of its grip (power holds the drift),
  lifting gives the grip back and the car straightens; near `driftMaxDeg` the control comes back and catches it.
  `rearBrakeYield` 1: braking in a turn never spins the car.
- **Automatic gearbox**: gears as "speed at the redline", spread from `firstGearKmh` to `topSpeedKmh`, a broad
  torque curve, `shiftTime` of cut torque per upshift, a launch rpm, reverse when the car is stopped and back is held.
- **Body motion is for the eye**: roll, squat, dive and heave from the accelerations through a damped spring
  (`bodyHz`, `bodyDamping`); it does not feed back into the tyres.
- **A fixed 120 Hz step** in the page whatever the display does, and what is drawn is interpolated between the last
  two steps: the model is tuned at that step, and the bench proves 60 and 240 Hz give the same car.
- **Settings are frozen**; an unknown key or a non-finite number throws when the model is made. Computed values
  live in their own object.

Settings worth touching per car: `massKg`, `wheelbase`, `track`, `wheelRadius`, `frontWeight`, `cgHeight` (measured or
typed), `powerKw`, `redlineRpm`, `idleRpm`, `gears`, `firstGearKmh`, `topSpeedKmh`, `brakeG`, `grip`, `steerLockDeg`
(what the arch allows), `driveRear` (1 RWD, 0 FWD). Feel: `tractionControl`, `stability`, `driftGrip`,
`handbrakeGrip`, `rollDegPerG`, `diveDegPerG`, `squatDegPerG`. Every key is commented in `sim.mjs`.

## The bench and the trace

```bash
node scripts/bench.mjs car.json                       # 38 manoeuvres, one ok / FAIL line each
node scripts/bench.mjs car.json --set grip=1.1 --only "skidpad 60 km/h, full key (g)"
node scripts/bench.mjs --mutate noAssist              # must FAIL (noAssist, noKinematic, noGuard, flipSteer, noCircle)
node scripts/trace.mjs car.json --kmh 80 --keys "0:d1;1:d1,s1,h;1.6:d1,s1" --seconds 6 --every 0.2
```

`car.json` may carry `"targets": { "<test>": [min, max] }` to move a range. What the bench measures: 0-100 and 0-200,
top speed, 100-0 distance and yaw drift, skidpad at three speeds, step steer (yaw rise and overshoot), key release,
a slalom, lift-off, full power and full brake in a corner, power with the electronics off, a handbrake tap (peak slip,
heading change, recovery, speed kept), a drift held with power (slip, time before a spin, opposite lock), lifting out
of the drift, a key tap at top speed, walking-pace turning radius and jitter, a crawl, a clean stop, reverse,
the step at 60 and 240 Hz, and two minutes of random keys staying finite.

Tune the model here, in a loop: it costs a fraction of a second. Keep Play for what only Play shows (the rig, the
camera, the feel under real keys).

Measured on a 1,320 kg, 290 km/h GT (bench, then Play under the autopilot): 0-100 km/h 3.64 s (Play 3.65 s), 100-0
in 32.7 m (Play 31.4 m), 1.2 g skidpad, a drift held near 30 degrees with 22 degrees of opposite lock, a handbrake tap
at 80 km/h that turns the car 20 degrees and keeps 77 % of its speed, no yaw drift under braking.

## The rig side (`scripts/runtime.js`)

- At load it reads the rest pose of every named object and measures the car (wheelbase, track, wheel radius,
  where each wheel meets the ground). Missing names stop it with a banner.
- Each frame: the root goes to the model's place and yaw, plus roll, pitch and heave about `bodyPivotHeight`; each
  wheel group gets the inverse of that lean plus its steering and spin, so the wheel stays level and on the ground.
  The body never comes down on a wheel by more than `travel` (a bump stop), and `CAR.body.pressed` keeps what the
  lean ASKED for, uncapped, for the sparks.
- Stills follow the steering but not the spin.
- Drawn wheel spin is capped at 0.4 of a spoke spacing per frame (`rig.spokes`): above that, a spoked wheel looks
  still or turning backwards (stroboscopic effect). Never set fewer spokes than the real count.
- Euler is XYZ in degrees (R = Rx Ry Rz). The conversion takes the short form only within 0.001 degree of the
  pole: a wider band dropped the body's lean for a frame each time the heading crossed 90 degrees.
- Showroom and drive: nothing moves until the visitor asks. A driving key (WASD / ZQSD, arrows, handbrake) takes the
  wheel from the showroom or the pause, like the Drive / Resume click: a user asked to "just press a key and drive",
  and read the click as a bug. Keys reach the page only once it has the focus (a click anywhere on the scene, a drag
  included); a key typed into a field of the page never starts the car; `keys.takeOver: false` brings back the
  click-only start. Drag orbits the still car, wheel zooms, double-click resets. R restarts, Esc goes back to the
  showroom and restores every object; a lost focus pauses (Resume, or any driving key).

## The chase camera

- `distance` is a multiple of the showroom distance (the lens is not readable through the bridge, so the camera is
  dollied and aimed, never zoomed). At speed it goes BACK by `pullBack`, never closer, or the car fills the frame.
- It sits `heightDeg` above the car, looks at `lookHeight` above the ground, `leadTime` seconds ahead of the car (at
  most `leadMax` m), and swings round at `turnRate` toward a blend of the nose and the direction of travel
  (`followVelocity`): in a drift it shows the car sideways instead of staring at its bumper.
- The pull-back follows (speed / top speed)^`pullCurve`. Linear (1) was invisible at road speeds: 10 to 15 % of it at
  60 to 120 km/h. With 0.5, on a GT topping out near 290 km/h with an 8.2 m chase distance: +1.30 m at 60 km/h,
  +1.93 m at 120, +2.42 m at 200 (linear: +0.62, +1.21, +1.98). The car kept 16 to 20 % of the frame width.
- Feel: it falls back `kick` m per g under acceleration and comes in under braking (the acceleration clamped at
  ±1.2 g, followed at `kickRate` per second so it reads as a dolly, not a jolt), leans `tiltDegPerG` into a corner,
  trembles by `shake` m at top speed (with the square of the speed), and drifts by `breathe` [metres, seconds] along
  the view distance at rest and at cruise. Measured on the same GT: the old 0.25 m per g came in 0.29 m in a 1.2 g
  stop, which nobody saw; 1 m per g comes in 1.18 m, and 1.64 m from a cruise at 120 km/h to mid-braking (0.81 m before); a
  launch to 100 km/h sends it back 0.84 m (0.21 m before).
  `window.CAR.camera()` reads `{ far, kick, pull }` back in metres for a lab run.
- Its velocity comes from the model, never from the jump between two positions: a restart put the camera 87 degrees
  off the car for a frame. After a restart it is behind the car at once.

## Keys

- Driving keys by POSITION (`event.code`): `KeyW KeyA KeyS KeyD` are Z Q S D on an AZERTY keyboard, so both layouts
  work with no setting. Reading `event.key` breaks one of the two. Arrows always work.
- Only the hint shows letters, read from `navigator.keyboard.getLayoutMap()` where the browser has it.
- A single toggle named by its letter in the hint (mute) is read with `event.key`: on AZERTY `KeyM` is the comma.
- Keys held when the page loses focus are released; the drive pauses.
