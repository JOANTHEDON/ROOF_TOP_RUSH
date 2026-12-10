# run_code and DSL behaviours that fail silently

Each of these cost a round trip on a real build. `build.mjs` catches the ones marked (checked).

## Calls and state

- **DSL calls run at top level and inside `function` declarations only** (checked). Inside an arrow function, an
  IIFE or an array callback, the calls after the first lose their target with no error: one mesh out of eight, every
  material asset taking the last colour.
- **A `select` filter that closes over a loop variable matches nothing**: list the names literally (as
  `99-finish.js` does) or pass the value through a function parameter.
- **Nothing persists between two calls** (`globalThis` is reset): every recipe carries the kit and the design.
- **A read in the call that writes sees the scene before it**: read back in the next call. A call echoes about 20
  reads; the rest are dropped without an error.
- **Helper names that match a DSL function break the call**: a local `add` goes to the DSL's `add()`, a local `det`
  throws "expects at most 0 arguments". Prefix your own helpers (`vadd`, `mdet`).
- **Name lookups hit the old object while a replacement shares its name** (`getGeometry`, `decimate`): rebuild with
  `--only` (it removes the old meshes first), or address by id. `remove()` rejects an array of ids:
  `select(o => ids.indexOf(o.id) >= 0); remove();`.
- **The bridge drives the active editor tab**: check the object count in every result.

## Limits (checked)

- `customMesh` takes 60,000 vertices per mesh.
- A call stops at 1,000,000 loop iterations (nested loops count) and about 30 s; a call that times out may still
  have run part way: wait, read the scene, then retry only what is missing.
- A recipe over about 40 KB: strip comments with a string-aware minifier, never by cutting helpers by name (a helper
  passed as a value looks unused).

## Geometry and hierarchy

- `customMesh` vertices are world coordinates; `position()` right after sets the object's origin (`emit` does both).
  A `position()` after `moveInto` is local to the parent.
- `moveInto` keeps the world pose: into a posed or scaled parent the pose shows up as a compensating local transform.
  Build with parents at identity. `scale()` multiplies the current scale.
- `group()` puts its Empty at the children's bounds centre: to set a pivot (a door's hinge), move the group to it,
  set the children's local positions back, read both in the next call.
- Replacing meshes that keep their names: in one call, `moveInto(group, newId, { before: oldId })` for each new mesh,
  then remove the old ids; tree order is kept. A "co-located duplicates" warning while both exist is expected.
- Winding: orient each triangle by the normal you mean, never by a guessed order (the kit does; the build fails a
  closed mesh with a negative volume).
- Lofted or turned meshes with a duplicated UV seam column show the seam as a line unless they get explicit normals
  or the seam vertices are shared.

## Materials

- A per-object `color()`, `shading()` or `layer()` detaches a mesh from its shared asset; `layer('texture')` right
  after `applyMaterial` writes into the asset instead (`materials.md`).
- Reusing an asset name keeps the old stack even when the call reports success: a variant under test gets its own
  name.
