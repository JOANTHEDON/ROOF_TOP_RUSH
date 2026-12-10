# Filleted castings with a signed distance field

Use an SDF only where a profile, a tube or a box visibly fails: concave fillets between differently oriented forms (a
socket blending into a sleeve), cast ends of a bench, organic housings, pockets cut with rounded walls. Everything
else is cheaper and cleaner with the other helpers.

## Writing the distance function

Build in the prop's frame (metres), from the primitives of `scripts/sdf/sdf-lib.js`:

- `cyl(q, t, r, a, b, e)`: a capped cylinder with rounded edges e; q the radial distance, t the axial coordinate.
  Vertical at (cx, cz): `cyl(L2(x - cx, z - cz), y, r, y0, y1, e)`.
- `sbox(x, y, z, hx, hy, hz, e)`: a rounded box at the origin (translate the arguments).
- `capsule(x, y, z, a, b, r)`: a rod between two points, round ends. Members of a frame are capsules.
- `ext(d2, w, hw, e)`: a 2D distance extruded; `ucap2` a tapered 2D link; `plane` for cuts.
- Combine with `smin(a, b, k)` (union with a fillet of size k), `smax(a, b, k)` (intersection, a rounded rim) and
  `smax(d, -pocket, k)` (subtract with rounded walls).

## Invariants

- **Fillet k of at least 3 cells** (`k >= 3 h`); smaller fillets come out jagged.
- **Nothing thinner than 2 cells**: a groove or a 1 mm step does not resolve; make it a separate mesh or a texture.
- **At least 2 cells of empty margin** round the shape on every side of the box `lo..hi`: a surface within a cell of
  the box's edge loses its faces.
- **Keep the field distance-like** (no scaling of one axis, no domain warps): the mesher skips empty blocks by the
  distance value and would skip the surface.
- **A blended primitive ends inside its partner.** A hub that pokes out past the column it blends into leaves a thin
  lip whose shadowed underside reads as a hole: end it with a soft cut, `smax(hub, y - yEnd, k)`.
- **A face on a datum** (a casting's flat top): a smooth union of coplanar faces bulges about k/4 past it; build past
  the datum and cut with `smax(d, plane, k)`.
- **Keep a fused feature inside an outline**: `d = Math.max(d, q - R)` stops a smooth union from bulging past a rim.
- **Few terms**: about 8 primitives per evaluation. A loop over many members is fine (a bench end has 6 capsules);
  a loop over polygon edges per evaluation blows the iteration budget: unroll it.

## Budget (the editor's sandbox)

- A `run_code` call stops at **1,000,000 loop iterations** (about one per cell) and about **30 s**; meshing costs
  0.4 to 0.7 ms per output vertex in the editor, about 100 times slower than Node. `build.mjs` counts cells, output
  vertices and seconds per recipe and fails what would not fit: put one casting per part file.
- Cell size: a small fitting at 4 to 5 mm, a bench end or a housing at 6 to 8 mm, a large casting at 1 to 2 % of its
  size. A collar of 0.14 x 0.33 x 0.23 m at 5 mm: 94k cells, 4,468 vertices, about 3 s.
- `customMesh` takes **60,000 vertices**: a larger casting is split on a natural seam, or meshed coarser.
- **Repeated castings are meshed once** and copied with `copyAt` in the same call (two bench ends cost one meshing).

## Decimation

`emit(..., { decimate: ratio })` lists the mesh in `98-decimate.js`, which runs as its own call after the part
recipes: a mesh is decimated in a later call than the one that made it. Surface-nets meshes are dense everywhere;
decimation keeps curvature and removes flat density. Ratios that stayed clean: small castings 0.08 to 0.1 (4,468 to
314 vertices on the collar, no visible faceting at 4x), bench ends 0.25 to 0.3, large hero castings 0.35 to 0.5.

## Castings in chunks

A casting too big for one call is meshed in slabs: `MESHC(F, lo, hi, h, ia, ib)` meshes grid columns `ia..ib` of the
same global grid, so consecutive slabs join crack-free. Then:

1. Same F, box, cell and grid for every slab; name the chunks `<Part> chunk 1..n`.
2. Weld them into one mesh with `scripts/sdf/weld.js` (its own call). A closed casting needs 0 open edges, 0
   non-manifold edges and 0 degenerate triangles before the chunks are replaced.
3. Decimate the welded mesh in the next call; count open edges again (they must not grow). **Never decimate chunks
   one by one**: each collapses its border differently and the seams crack.
4. Non-manifold edges at one cell size: change the cell by about 5 % before changing the shape.

## Checking a casting in the scene

- One read-only call builds the edge map of each casting (open, non-manifold, degenerate counts) before and after
  decimation.
- A "hole" in a casting: count open edges first. Open edges only on chunk planes means a weld problem; elsewhere a
  box or mesher problem; none means it is the geometry (often a lip's shadow).
- Smooth a casting in place: project each vertex onto the zero set (two Newton steps on F) and write it back with
  `setGeometry(id, { vertices, indices, normals })`, which keeps its id, parent, transform and material.
