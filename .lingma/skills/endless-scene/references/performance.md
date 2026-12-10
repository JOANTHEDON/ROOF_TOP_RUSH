# Performance: fewer objects, not fewer triangles

An endless scene gets hot because of how many objects it has, not because of their polygons. Spline's renderer
spends about 30 µs of main-thread time per visible mesh per frame, whatever the mesh's size. On a test scene, hiding
a 100k-triangle road changed nothing, while a 551-mesh car cost 8 ms per frame. So:

- Cutting polygons, or hiding geometry the camera can't see, saves almost nothing.
- Copies made with `cloneObject` or `spawnObject` are not instanced: each copy costs as much as a separate object.
- What pays off is merging many meshes that share a material into one custom mesh.

## Measure first

- **Measure the main thread, not the frame time.** On a 120 Hz display the frame time stays stuck at the cap.
  Instead, record the time from the rAF timestamp to a callback scheduled late in the frame, and keep its median
  over 3 s windows.
- **Rank the layers.** In one boot, hide one layer per phase (the hero, the sun's shadow, each pool, the far
  props) and rank them by how much the time drops. GPU utilisation doesn't separate the layers: it reads 85–96 %
  whatever you turn off.
- **Check the sun's shadow.** It can cost as much as the hero. Turn it off with `updateLight({ shadows: false })`
  from the editor DSL, then restart Play. Shadow props changed at runtime are ignored.
- **Make each fix one revertible setting** (`batch: true / false`) and compare A and B in the same session.

## Batch a static hero (a vehicle, a prop) at load

Use this when a hero is many meshes that only move as a whole.

1. **Keep out the parts that move or need their own pass**: wheels and their subtrees, glass and transparent films,
   lights that pulse.
2. **Read each remaining mesh while the hero stands still.** Call `getGeometry(id, { space: 'world' })`, take two
   readings and keep them only if they match.
3. **Bring the geometry into the hero's local frame.** Subtract the position, apply the inverse rotation and divide
   by the scale (multiply the normals by the scale).
4. **Merge by material asset name**, in chunks of 60k vertices or fewer:

   ```js
   const o = await spline.createObject('CustomMesh', { name: 'Hero batch ' + material, parent: hero.id, visible: false,
     vertices, normals, uvs, indices, material }); // material: the shared asset's name
   ```

5. **Swap visibility only once every chunk exists**: show the batches, then hide the originals.
6. **Keep a setting to switch it off.** If the build fails, show a banner and leave the originals on screen.

The run_code filter `select(o => o.material.name === 'X')` lists the meshes that use one material asset.
`getMaterial().usedBy` only gives a count.

Result on a 551-mesh car: 70 batches. Main-thread time dropped from 16.2 to 11.2 ms while driving. A close-up
differed by 2/255 on average.

## Batch a recycled pool (posts, bollards, spans)

A pool of N copies of a K-mesh template costs N × K objects. To shrink it:

1. **Make one custom mesh per material asset per pool**, holding N copies of every template mesh in that material.
2. **Rewrite a copy's vertices when it recycles to its next place.** For each vertex, `v' = at + R(S ∘ v)` and
   `n' = normalize(R(n / S))`.
3. **Send each changed mesh once per frame** through the vertex channel:

   ```js
   spline.updateObject(mesh.id, { geometry: { vertices, normals } }); // same vertex count and indices
   ```

4. **Add bounds keepers.** Six extra vertices forming two zero-area triangles at ±1e7 keep the mesh's bounds wide.
   Without them, the renderer culls a mesh whose vertices moved outside the bounds it computed when the mesh was
   created.
5. **Stretch spans (wires, rails) between two places** with a rotation (`atan2` on the gap) and an x scale of
   `gap length / template length`.
6. **Keep the clone path as a fallback**, behind the same setting.

Result on a pole pool and a bollard pool: about 180 cloned meshes became 12 batches (scene objects 923 → 755). The rewrites cost about 0.1 ms per frame,
and the main thread dropped from about 9.5 to 6.4 ms while driving. Check a full recycle cycle in Play for popping
and missing spans.

## Costly shader branches

- **Gate a costly branch behind a bounding sphere.** A road shader that traced a car's mirrored image for every pixel
  cost about 0.5 ms while driving. Running that work only for rays that pass within a 3 m sphere round the car (a TSL
  `If` inside a `Fn`, the outputs packed in one `vec4`) brought it back to the old, simpler reflection's cost, with no
  visible change. Keep the radius a uniform: setting it to 1e3 turns the gate off, so one boot gives the A/B.
- **A pass that puts many layers on screen at no measurable cost** (particle clouds, grass rings, fences, HUD
  canvases) is normal: the cost is per object, so one mesh with its placement in the vertex stage, written once,
  costs about nothing. Measure it by toggling its visibility in the same boot: two boots differ by more than the
  effect.
