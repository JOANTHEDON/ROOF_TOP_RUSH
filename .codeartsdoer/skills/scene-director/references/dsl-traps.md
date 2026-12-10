# DSL and bridge traps

Silent behaviours of the Spline DSL and the MCP bridge, met on real scenes. Read before the first `run_code`; add a
line here when a new one costs a round trip.

## Calls and state

- **The DSL runs at top level and inside `function` declarations only.** Inside an arrow function (an IIFE wrapper,
  a `forEach` callback, `const f = () => ...`) calls after the first lose their target, with no error: one mesh out
  of eight, fifteen material assets all taking the last colour. A `select` filter that closes over a `for` variable
  matches nothing: pass the value through a function parameter. Minify with `esbuild --bundle --minify --format=esm`
  (no wrapper, unused library functions dropped) and grep the result for an arrow that calls the DSL.
- **Nothing persists between run_code calls** (`globalThis` is reset), and a read in the call that writes sees the
  old scene: each recipe carries its library, and read-backs go in their own call.
- A call echoes about 20 reads; the ones after that are dropped without an error. A read alias already echoes its
  result: never wrap `getMaterial` or `getGeometry` in `report()`.
- A size read from a mesh handle in the call that creates it is the default, not the real one.
- Name lookups (`getGeometry`, `decimate`...) hit the old object while a replacement shares its name: use ids.
- The bridge drives the active editor tab: check the object count in every result, keep the file id on every call.

## Geometry and hierarchy

- `getGeometry(name, { space: 'world', count: 0 })` is a bounds-only read: use it to check every pose.
  `getGeometry` with `channels: ['vertices']` returns no indices.
- `customMesh` vertices are world coordinates: `position({x:0,y:0,z:0})` right after, THEN `moveInto('<Pivot>')`.
  A `position()` after `moveInto` is local to the parent.
- Custom mesh winding: orient each triangle by the normal you computed (or the signed volume of a closed part),
  never by a guessed order.
- A Torus is sized by `width` / `height` (outer diameter) and `depth` (tube diameter, 1 at least); it lies in XY,
  axis Z.
- A rounded Cube's face is flat only `cornerRadius` in from its edges: a part seated nearer the edge floats over
  the curve.
- `group([ids])` is refused; `select(filter); group()` works. `group()` puts its Empty at the children's bounds
  centre, so child positions read back as local. To set a pivot: move the group to it, set the children's local
  positions back, read both in the next call.
- `moveInto` keeps the world pose: into a pivot away from the origin the mesh gets a compensating local position,
  and into a posed Empty the pose is baked in. Build with pivots at identity; to rebuild a part later, reset the
  Empty, build in the next call, pose again.
- The z-fighting report tests bounding planes: a knob in a bezel's hole was flagged at their shared back plane though
  nothing overlapped. Offset one face by 0.5 rather than chasing it; read the report only after posing.

## Materials and textures

- Shared assets: `createMaterial(name, { layers })` with nothing selected, link with `applyMaterial`, restyle with
  `updateMaterial(name, { layers: [...] })`; each layer entry needs its `type`, and a call that gives only the light
  layer keeps the others. A per-object `color()` or `shading()` detaches the mesh from its asset, but
  `layer('texture', ...)` right after `applyMaterial(asset)` does NOT: it writes into the shared asset (two meshes
  given one asset both wore the last texture). Give the second mesh `createMaterial(newName)` first, then restyle the
  first by layer id.
- **Reusing an asset name keeps the old stack** even when the build reports success: give each variant under test
  its own name, then read the material back on the visible meshes (texture-layer ids, UV repeats, bump intensity).
- **A custom `MeshBasicNodeMaterial` (HTML document, `createCustomMaterial`) reaches the screen unencoded**: its
  `colorNode` is written as is, so a colour computed in linear light shows too dark and too saturated (a wall meant to
  match a `#cdbfae` background came out at 157,133,109, the colour's linear values). Encode linear to sRGB in the
  shader (`mix(c * 12.92, 1.055 * c^(1/2.4) - 0.055, step(0.0031308, c))`). Check it with one frame where the material
  outputs the background colour: it must vanish.
- **A custom material that reads the scene depth (`viewportDepthTexture`, `viewportLinearDepth`) breaks Play** under
  the temporal AA's second render target: the pipeline fails ("color target has no corresponding fragment stage
  output", targets[1]) the first time the material comes into view, then every frame throws `currentPass.end is not
  a function` and the frame freezes. Boot is clean, so the failure surfaces only where the material is on screen.
  Soft particles: fade by distance to the camera or by height instead; measured 699 errors with the depth read, 0
  without it, on a jungle mist.
- The bridge has no direct texture import: ask the user to drag the exact PNG (give its path) into the open scene
  and leave it selected, wait for their word, then read the selection or material and reuse that image. One import
  of a sprite atlas serves every cutout.
- **A Spline tab behind other tabs boots the document but renders nothing**: `take_screenshot` after `play()` returns
  the editor camera and the document's `requestAnimationFrame` count stays at 0. Close the tabs you opened in front
  of it (an image generator, docs), or ask the user to bring the Spline tab forward, then stop / play again.
- **Replacing meshes that keep their names** (a partial rebuild): in one call, `moveInto(group, newId, { before:
  oldId })` for each new mesh, then remove the old ids; tree order is kept and children land at local 0,0,0. The
  "co-located duplicates" warning while both exist is expected.
- **A custom material hides the mesh's original texture**: once the document replaces the material,
  `spline.getTexture(name)` no longer finds the texture it carried. Read and keep it (on `window`) before the swap.
- **TSL: a JS number minus a node** (`w - aa`, `T.step(half, 0)`) raises nothing when the material is written; it
  fails at compile, its draws are skipped every frame, and the failing pipeline still costs about 1 ms. Wrap
  constants (`T.float(w).sub(aa)`) and have the document report material errors through the beacon.
- **The `three` handed to `createCustomMaterial` lacks the blend constants** except `AdditiveBlending`:
  `CustomBlending`, the equations and factors are undefined and WebGPU throws "Invalid blending: undefined" (the road
  went flat white). Use three's numbers as fallbacks: `CustomBlending ?? 5`, `AddEquation ?? 100`, `OneFactor ?? 201`,
  `OneMinusSrcAlphaFactor ?? 205`, `ZeroFactor ?? 200`.
- **A custom material with `fog = false` stands out of the mist** at mid distance: carry the scene's own fog formula.
  A light that must hold in fog fades by opacity where its wall is gone, never by mixing to a fog colour (tone
  mapping makes the colours disagree: dark squares on the sky).
- **A runtime `CustomMesh` is refused above 60 000 vertices** ("too many vertices"): chunk it. Per-vertex data for an
  unlit card can ride in its normals as `(a, b, 1) / length`, the same length at all four corners, decoded as
  `n.x / n.z`: a glow card that carried its level in the uvs showed nothing (cause not isolated).
- **A seamless canvas tile** (`generateTexture`) draws each feature again at the offsets where it crosses an edge:
  relying on a wrap replay left seams.
