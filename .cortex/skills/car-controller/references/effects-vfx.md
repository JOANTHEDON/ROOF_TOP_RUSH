# Effects and VFX: what the movement shows

Sections 4 (`scripts/effects.js`) and 5 (`scripts/vfx.js`) READ the car (`CAR.out`, `CAR.pose`, `CAR.body`,
`CAR.wheelContact`) and never write to it: the car drives the same with either removed. Everything they make exists
only while the scene plays. Where custom materials are refused (some viewer embeds), each effect is left out with a
console warning and driving still works.

## Shared techniques

- **Pools made at load.** `spline.createObject` takes about 0.18 s: nothing is created at the rate of the action.
  Each particle effect is ONE custom mesh of quads made at load; a quad's four corners sit on one point (folded,
  invisible) until its material opens it toward the camera.
- **A birth stamp, then the material does the rest.** A quad stores its birth place in x and z and its birth time in
  y; its uv carries the corner plus `2 * n`, a whole number read back with `floor` (a starting velocity on u, a
  strength on v). The material grows, lifts, moves and fades the particle from its age against a clock uniform. One
  geometry write when a particle is born, nothing afterwards; the oldest slot is reused when the pool is full.
- **Dice in the vertex stage.** A random value taken from the birth place is worked out per vertex and carried as a
  varying (`T.varying`), or it is redone per pixel.
- **Riding on the body.** `CAR.rides(T)` gives a material twelve uniforms that place a point of the car's frame in
  the world (nose +x, up +y, right +z). A mesh at the scene root with an identity transform, its positions computed
  in `positionNode`, follows the car through pitch and roll with no `updateObject`. Add two degenerate quads far away
  (plus and minus 1e6) so its bounds stay wide and it is never culled.
- **Double sided.** A custom material is single sided: a copied lens showed only its rims, a mark strip wound
  downward did not show at all. Set `side = DoubleSide` on anything applied to a mesh you did not wind.
- **Blending.** Additive blending on a pale floor clips orange to white. Flames and sparks use normal blending with
  a saturated colour; additive is kept for a glow over dark bodywork (the lamp halo).
- **No shadows from light.** `castShadowPositionNode = vec3(0)` on flames, sparks and halos.
- **Thresholds shared with the sound** go through settings the emitter copies (smoke and squeal, sparks and scrape)
  and through `CAR.signals` (exhaust bursts and pops): never recompute an event in two places.

## Brake lights (`effects.brakeLights`)

- `parts` names the OUTERMOST surface seen lit from behind: the lens when the lamp has one. Each part gets a copy
  (`cloneObject` keeps the parent, so it follows the car) drawn just in front with a polygon offset. The lamp's own
  material is never touched.
- One layer does both jobs: while driving, a dark veil dims a lamp authored fully lit to a running light (`dim`);
  under braking, a hotter colour than the lamp's own. In the showroom it is invisible.
- Level from the deceleration: `floor` (0.3) with the brake just on, full at `fullG` (1.2 g); fast up (`rise`), slower
  down (`fall`).
- Halo for the bloom: one quad per lamp in the lamp's plane, `halo` metres (0.22) wider all round, its bounds read
  with `getGeometry(name, { space: 'world' })` and put in the car's frame with `CAR.inCar`. The glow falls off with
  the distance to the lamp's outline (a tight core and a wide skirt), is added, drawn with no depth test so it
  spills over the bodywork, and fades out when seen from in front of the lamp's plane (never through the car). Its
  strength is `haloRunning` while driving and `haloBraking` under full braking, with the square of the level: a
  touch glows little, a hard stop floods.
- Finding the right part: a lamp named in the config was covered by new parts made later (LED cells, then a lens in
  front of them). A copy of a part under another never shows, whatever its material: copies of the LED cells showed
  only with the depth test off. List every mesh whose bounds touch the lamp (`getGeometry` in world space on 540
  meshes takes 0.04 s), hide them one at a time in Play, and give each candidate a different tint in one frame.
  Two causes guessed before that ("already fully lit", "single sided") were both wrong.

## Tyre marks (`effects.skid`)

One strip per wheel, a fixed number of quads rewritten in place: a sliding (`from`), spinning or locked tyre lays a
quad every 25 cm across its tread (`width`), the oldest reused when the strip is full (`length` metres kept). Quads
share no vertices, so a mark stops and starts anywhere. Darkness travels in v, soft edges in u. Wiped in the showroom.

## Speed lines (`effects.speedLines`)

On a 2D canvas over the scene, above `fromKmh`: strands run outward from the point the road vanishes at (`focus`),
only at the edges of the frame (`clear` keeps a radius around the focus free), never over the car and never in the
upper part, where they read as rain; a soft vignette closes in with them. The lens is not settable through the bridge,
so this and the camera's pull-back are what say "fast".

## Tyre smoke and dust (`vfx.smoke`, `vfx.dust`)

- Smoke where a tyre slides (`from`, the same threshold as the tyre marks), spins or is held locked; dust behind the
  rear wheels above `fromKmh`. Pools of 260 and 96 puffs.
- A puff is lit from above and dark underneath (`colour`, `shade`): white smoke on a pale floor did not show until
  the underside was dark. Pale and stronger dust reads as spray on a wet road.
- Puffs start with a share of the car's velocity (`carry`) and lose it in half a second: left where they are born,
  they are behind a chase camera within a quarter of a second at 85 km/h.
- The smoke's rate grows with speed: a fixed rate per second thins the trail to one puff every 1.3 m at 120 km/h.
- Measured: about 0.6 ms a frame while sliding, inside the spread between runs.

## Sparks (`vfx.sparks`)

- Where the body is pushed past its bump stop over a wheel and the car is fast enough, the underside touches the
  road. Gate on `CAR.body.pressed` (uncapped): none below `from` (1.12 travels), all of them `over` (0.25) more; none
  at `fromKmh`, all at twice that. Measured on a GT: hard braking 1.86 at the front, a 1.2 g corner 1.78 outside rear
  and 1.33 outside front, the handbrake at 0.62 g 1.11, a launch 0.9. A value capped at 1 fired sparks at any braking
  over 0.6 g.
- Born under the body by the wheel (`ahead` of a front wheel or behind a rear one, `inboard`), with most of the car's
  speed (`carry`), a kick sideways (`spread`) and upward (`up`); a ballistic flight with one bounce worked out in the
  material; a thin streak along its own velocity turned to the camera (`streak` seconds of flight long), hot
  `colour` turning to `ember`.
- Sparks born under the nose died under the car when braking straight: they need a longer life (0.8 s), more spread
  and less carry than smoke to come out where the camera sees them.

## Exhaust flames (`vfx.exhaust`)

- `at`: one point per pipe in metres (behind the rear axle, above the ground, right of the centre line). With no
  exhaust mesh on the car, place them at the diffuser or the tips measured on the rig.
- The jet grows with the throttle above `from` and the revs; it answers at once (lit within 0.06 s) and its length and
  brightness jump to a new random value 24 times a second: a smooth sine read as a lamp.
- BURSTS, small explosions of unburnt fuel: at each gear change, when the throttle is stabbed open from nearly
  closed, and as a crackle for 0.7 s after the throttle is lifted at high revs (one crack at once, then smaller
  ones). At most one burst a frame. Each throws a fireball (white flash, an orange ball that swells to 0.7 of `ball`
  and drifts back, deep red `ember`, gone in about 0.2 s; two slots alternate) and lights the floor (`glow`).
- One mesh made at load, riding on the body: per pipe two crossed blades along the jet (what a side view shows), a
  disc turned to the camera at the mouth (what the chase camera shows: a flame seen down its axis is a disc) and two
  fireball quads; one floor glow. All the motion is in shader values (power, clock, flicker, fireball births).
- The lift-off afterfire compared the throttle with its value one frame earlier; the model closes the throttle over
  several frames, so it never fired. Compare with the peak since the last lift.
- `CAR.signals.exhaust` tells `power`, `bursts` (a count) and `strength`: the sound pops on each burst. It is told
  even with no pipe to draw and where custom materials are refused.
- Judge it from the chase view with frames timed from the burst signal: close views cut the pipes off, high ones hide
  them behind the body.

## Offline checks of these sections

`check.mjs` proves at every frame: marks laid by a slide, tyre-wide, on the ground, wiped in the showroom; lamps as
bright as the braking, dark again 0.8 s after release, halo on its lamp; puffs born under a tyre that raises them,
stamped with their material's clock, folded until born, one write a frame at most, none at rest; sparks only past a
bump stop at speed; flames at the pipes, lit on 80 % of full-throttle frames, none under braking (a second after a
downshift), a fireball per burst, a stab bursts, the afterfire fires on a throttle that closes over frames. Each has
a mutation that must fail (`--mutate`): its anchor must match the document exactly once, and only a `FAIL` line
counts as caught.
