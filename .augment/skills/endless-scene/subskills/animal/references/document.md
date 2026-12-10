# Wiring the document (`driver.js`, `build_block.py`, `test_driver.js`)

## What the block needs

`build_block.py rig.json block.js` writes one block: `GAIT_RIG` (frozen), `GAITS` (frozen), `makeGait`, then the
driver. Edit `GAIT_ANIMALS` in `driver.js` first: one entry per dropped GLB (`name` = the renamed outer group,
`bone` = its prefix, `phase` = where it starts in its stride; offset a pair by about 0.13 so they do not move in
unison). The host must have in scope: `spline`, `beacon(text)`, `GAIT_UNIT` (scene units per metre), and be inside
an async function (the block awaits `findObjectByName`).

## The placement hook

Every frame: `gaitStep(dt, (def) => ({ local: { x, y, z, yaw }, world: { x, z, yaw } }))`.

- `local`: the animal group's position (units) and yaw (degrees) in its parent group. The driver writes it.
- `world`: the same origin in the world (units) and yaw in radians, forward = (cos yaw, 0, -sin yaw). The solver
  locks hooves in this frame, so it must be what Spline draws: compute it from the same smoothed pose the host sends
  to the parent group, not from a raw simulation state.
- Example, an animal hitched ahead of a steered front axle (pole on a kingpin), inside a vehicle root at R0 driven by
  `vis` (smoothed x, z, yaw) and `S.steer` (degrees):

```js
gaitStep(dt, (def) => {
  const st = S.steer * rad, c = Math.cos(st), s = Math.sin(st), cy = Math.cos(vis.yaw), sy = Math.sin(vis.yaw);
  const dx = AT - KINGPIN_X, dz = def.z;                       // the animal's place ahead of the kingpin
  const lx = KP[0] + dx * c + dz * s, lz = KP[2] - dx * s + dz * c; // KP = kingpin in the root's frame
  return { local: { x: lx, y: -R0[1] - S.hop, z: lz, yaw: S.steer },  // stays on the ground when the vehicle hops
           world: { x: R0[0] + vis.x + lx * cy + lz * sy, z: R0[2] + vis.z - lx * sy + lz * cy, yaw: vis.yaw + st } };
});
```

Call it every frame, driving or parked: a stopped animal settles its hooves, then sends nothing.

## Load check (fail loudly)

At load the driver finds each group and all its bones (35 on the horse), measures units per metre inside the GLB twice (Root height,
hip offset) and checks the Root sits where the rig put it. Anything off: a red banner at the bottom of Play and a
`gait:` beacon line; the animals are not driven. The import rescales each GLB (a 1.93 m horse came in at 259.3
units per metre); the driver sets the group's scale to `GAIT_UNIT / u`.

## Before sending

1. `node test_driver.js block.js rig.json`: normal run (no NaN, 0 slip) and three mutations (a missing animal, a
   missing bone, wrong units) that must each raise the banner.
2. Insert the block with `edit_html_content` (anchor on a unique line where the host's objects and pose exist) and
   one more edit for the `gaitStep` call in the frame loop; batch both in one call.
3. In Play, the integrity line must equal the one `build_block.py` printed. A mismatch means the hand-sent text
   differs from the build: resend, do not debug the behaviour.

## Measuring in Play

- `window.GAIT_LAB = true` (TEMP) makes the driver beacon once a second: gait, speed, cadence, stride (= speed /
  cadence), and the slip of drawn hooves against their locks.
- A fixed route needs an autopilot (no key can be pressed over the bridge) and frames grabbed from the page's own
  canvas (POST to the lab listener) so MCP captures are not spent per view. Point the camera from the side.
- The default play camera may not show the animals; that is framing, not a bug.

## Optional: dust at the hooves (measured free)

The driver knows every landing and kick-off (a leg's `stance` flips), so a puff can start there without moving any
object per frame:

- One design-time mesh of 64 quads, made with `customMesh`: the puff number rides in the uvs (uv.x = corner + 2 x
  number), the first quads are zero-area lines spanning the area the dust can reach (the mesh's bounds, so it is never
  culled), and its editor material has opacity 0 (nothing shows if the custom material fails).
- Its custom material reads two `tsl.uniformArray`s (64 x vec4: world place + birth time, direction + drift +
  strength) with `.element(int(number))` in the vertex stage, billboards the quad to `cameraPosition`, and turns the
  world position into the mesh parent's frame (pass the parent's world position and yaw as uniforms).
- The gait loop writes the next slot of the ring at each landing (and, weaker, each kick-off) from a trot up:
  `array[i].set(...)`. Puffs stay where they rose, climb, spread and fade (2.4 s); `castShadowPositionNode =
  vec3(0)` so the quads cast no slab.
- Size and tone for a dusk scene on a dark road: 0.3 to 2.6 m, colour 0.42-0.62, peak opacity 0.85 x strength. A
  first version at 0.5 opacity and darker tones was swallowed by the ground.
- Cost, A/B in one session at a steady trot (visible, then hidden): 17.0 / 17.1 vs 17.2 / 16.9 ms per frame.
