# Setup: the rig, the config, sending and verifying

## What the scene must hold

The document never rebuilds the car. It reads the scene as it stands at load (the rest pose), writes only transforms
while driving, and puts every object back when the visitor presses Esc or leaves the drive.

| Object | Rule | If the model does not have it |
|---|---|---|
| Car root (`rig.root`) | One group holding the whole car, standing upright, scale 1. Which of its own axes is the nose goes in `rig.forward` (`+x`, `-x`, `+z`, `-z`). | Group the car's top-level parts. A root at another scale: group it once more and name the new group. |
| Wheels (`rig.wheels`) | Four groups, DIRECT children of the root, pivot at the wheel centre. Any rest rotation is fine (a toe-in of -9 degrees worked). | Group tyre + rim + hub per wheel and set the group's pivot at the wheel centre. |
| Stills (`rig.still`) | Per wheel, parts inside the wheel group that steer but must not spin (calipers). | Leave empty. |
| Ground (`rig.ground`) | Any object whose height is the ground's. | Any floor plane. |
| `rig.follow` | Moves with the car without turning: an endless floor, a backdrop. | - |
| `rig.followAndTurn` | Moves and turns with it: a baked contact shadow. | - |
| Play camera (`camera.name`) | A perspective camera object at the PAGE ROOT, set as the file's Play camera, with the play controls (orbit, pan, zoom) set to none: the document moves it. | Add one. Never drive the editor camera. |
| Brake lamps (`effects.brakeLights.parts`) | The OUTERMOST mesh seen lit from behind (the lens). | Leave empty: no brake lights. |
| Exhaust (`vfx.exhaust.at`) | Points, not meshes: `[behind the rear axle, above the ground, right of the centre line]` in metres. | Measure the tips or the diffuser on the rig. |

- **Never** list a directional light in `follow`: it aims at the scene's origin and ignores its rotation, so moving it
  swings the light and the ground goes dark 150 m out. Leave the key light alone.
- **Lean without a body group**: the document turns the root for roll, pitch and heave and undoes that turn on each
  wheel group, so wheels stay level and on the ground. Proven by comparing the world centroid of each caliper with the
  predicted one in six poses (lean, steer, spin, slide): 0.00 units apart.
- **A plain floor shows no motion**: `rig.marks: { every: 5 }` draws a world-fixed grid of thin strips (a ring of 34
  meshes moved one at a time as the car crosses a line; rewriting all of them at each crossing cost 5 ms a frame).
  They are hidden in the showroom and keep the floor's own material.
- **Names move** while someone is still modelling: cameras get removed, parts renamed or covered. The document
  stops with a red banner naming the missing object. Read the names again before each Play round.

## `car.json`

Only what differs from the defaults in `scripts/emit.mjs`; an unknown key throws at build time, a bad model setting
throws when the emitter builds the model (never in Play). `"effects": false`, `"vfx": false` or `"sound": false` leaves
a whole section out; one effect or one voice set to `false` leaves that one out.

```json
{
  "sim": { "massKg": 1320, "wheelbase": 2.98, "track": 2.02, "wheelRadius": 0.386, "frontWeight": 0.42, "cgHeight": 0.44, "steerLockDeg": 28 },
  "rig": { "root": "My Car", "forward": "+x", "unitsPerMetre": 100, "ground": "Floor",
           "wheels": { "frontLeft": "Wheel FL", "frontRight": "Wheel FR", "rearLeft": "Wheel RL", "rearRight": "Wheel RR" },
           "still": { "frontLeft": ["Caliper FL"], "frontRight": ["Caliper FR"] },
           "follow": ["Floor"], "followAndTurn": ["Contact shadow"], "marks": { "every": 5 }, "spokes": 6 },
  "camera": { "name": "Drive Camera", "distance": 0.6 },
  "effects": { "brakeLights": { "parts": ["Tail lens"] } },
  "vfx": { "exhaust": { "at": [[0.76, 0.27, -0.13], [0.76, 0.27, 0.13]] } },
  "sound": { "engine": { "cylinders": 8 } }
}
```

Measure wheelbase, track and wheel radius on the rig (world positions of the wheel groups, a tyre's bounds) and put
them in `sim`: the bench drives the default geometry otherwise, and a target the real car passes can fail.

| Block | Fields (defaults in `emit.mjs`, each commented there) |
|---|---|
| `sim` | every model setting: `references/driving.md` |
| `rig` | `root`, `forward`, `unitsPerMetre` (100), `ground`, `wheels`, `still`, `follow`, `followAndTurn`, `spokes` (5: never less than the real count, 0 draws the true angle), `marks` (null, or `{ every, reach, width, colour }`), `travel` (0.03 m the body may come down on a wheel before the arch meets the tyre), `bodyPivotHeight` (0.12 m) |
| `camera` | `name`, `distance` (chase distance as a multiple of the showroom distance), `pullBack` (extra at top speed: back, never closer), `pullCurve` (the pull-back follows speed share to this power; 0.5), `heightDeg`, `lookHeight`, `followVelocity` (0 behind the nose, 1 behind the travel), `turnRate`, `leadTime`, `leadMax`, `kick` (m per g, 1), `kickRate` (per second, 2), `breathe` ([m, s] drift, [0.04, 13]), `tiltDegPerG`, `shake` (m at top speed, grows with speed squared) |
| `keys` | physical positions (`event.code`): `forward`, `back`, `left`, `right`, `handbrake`, `restart`, `exit`; `takeOver` (default true: a driving key starts or resumes the drive like the Drive click) |
| `effects` | `brakeLights`, `skid`, `speedLines`: `references/effects-vfx.md` |
| `vfx` | `smoke`, `dust`, `sparks`, `exhaust`: `references/effects-vfx.md` |
| `sound` | `volume`, `muteKey` (a letter), `room`, then `engine`, `shift`, `squeal`, `road`, `brake`, `scrape`, `pops`, `wind`: `references/sound.md` |

## The offline fixture

`check.mjs` runs the built document against a stand-in bridge, with no Spline. A fixture is the car's config plus a
stand-in of the objects it names:

```json
{ "car": { ...car.json... },
  "scene": { "My Car": { "position": [0, 63.7, 0] },
             "Wheel FL": { "parent": "My Car", "position": [142.7, -32.2, -101], "rotation": [0, -9, 0] },
             "Floor": { "position": [0, -7, 0], "rotation": [-90, 0, 0] } } }
```

Read the positions with one `run_code` or `get_objects` call. `node check.mjs fixture.json --doc drive.html --final`
checks that exact document and refuses any line marked TEMP. Without arguments it runs the three built-in rigs
(nose +x, nose -z with offset wheels, a car parked at an angle with things riding on the body).

## Sending the document

- First time: `set_html_content` with the whole file. The file's Code tab shows it; it IS the deliverable.
- Afterwards: never resend the whole document. Read the live copy (`get_html_content` lands in a file when it is
  large), build minimal find-and-replace edits from it to the new build with a script, verify the edits rebuild the
  new build exactly, and send them in ONE `edit_html_content` call (atomic: all or nothing). Build the edits from the
  END of the document backwards: applied in order, an earlier edit can make a later anchor non-unique otherwise.
- Never retype an edit set: one unescaped quote made a 26 KB call unreadable. Serialise it with a JSON library.
- Read it back and compare byte for byte with the local build. A matching length proves nothing.
- An edit set too large for one call: the first batch turns the main `<script>` into `<script type="text/plain">`,
  the last restores it, so Play never runs a half-applied document.
- Each edit restarts the user's Play: batch, and tell them.

## Verifying in Play

- Start Play with `stop()` and `play()` as two `run_code` calls, then ONE `take_screenshot`: the document boots only
  once the Play view renders. If nothing boots, run the same three calls once more; if still nothing, the Spline tab
  is in the background (ask the user to bring it forward).
- No key can be pressed over the MCP. `window.CAR_AUTO = { drive, steer, handbrake }` (drive and steer -1..1)
  drives the car while it is set; clear it to go back to the keys. Put the autopilot and the measurements in a TEMP
  lab block; while iterating, a small loader document that fetches the lab build from a local listener saves a
  document send per round.
- The console and the HTML overlay are not in MCP captures. Send numbers out with `fetch('http://127.0.0.1:<port>/…')`
  to a listener: pose, `CAR.out`, frame interval (mean and max of `requestAnimationFrame` gaps over a few seconds,
  parked and driving separately), and frames grabbed from the page's own canvas.
- Read only the run after the last `script start` line: an edit boots the document once in the editor's preview too.
- Views for effects at speed: the car leaves the frame when an orbit view is too close; side and front-quarter views
  need the camera pulled out (orbit zoom 1.5 or more). Judge exhaust effects from the chase view.
- At the end: remove every TEMP line, run `check.mjs --final` on the live copy, boot Play once, stop it.

## What other code can read: `window.CAR`

| Member | What |
|---|---|
| `out` | the model's telemetry: `x`, `y`, `yaw`, `speed` (m/s), `velLong`, `velLat`, `yawRate`, `steer` (radians), `spin[4]`, `roll`, `pitch`, `heave`, `accelLong`, `accelLat` (g), `slipAngle`, `slideFront`, `slideRear`, `wheelSpin`, `locked` (0..1), `absActive`, `throttle`, `brake`, `handbrake`, `gear`, `rpm`, `shifting`, `direction` (1 or -1) |
| `pose` | `place`, `yaw`, `heading`, `velocity` (world, scene units), `atRest` |
| `body` | `origin`, `turn` (3x3, car frame to world), `pressed[4]` (share of suspension travel used per wheel, uncapped: above 1 is past the bump stop) |
| `rides(T)` | inside a TSL material: returns `(point in the car's frame) -> world point`, kept current with twelve uniforms. A mesh at the scene root follows the body with no scene write. |
| `inCar(p)` | a world point of the scene AT REST, in the car's frame (nose +x, up +y, right +z, scene units) |
| `wheelContact(i)` | where wheel i (FL, FR, RL, RR) meets the ground, and its axle |
| `signals` | what a section tells the next ones (`signals.exhaust`: power, bursts, strength) |
| `eachFrame(fn)` | `fn(dt, driving)` every frame. Register it BEFORE any `await`, or it runs after the next section's and a shared event arrives a frame late. |
| `settings`, `measured`, `mode()`, `unit`, `groundHeight`, `topSpeed` | the model's frozen settings, what was measured on the rig, `'show'` or `'drive'` |

`window.CAR_SOUND` exposes the audio context, the master gain and each voice's nodes, for tests.
