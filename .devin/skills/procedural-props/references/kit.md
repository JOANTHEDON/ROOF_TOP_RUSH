# The kit: techniques and helpers

`scripts/kit.js` is pure geometry in metres (a mesh is `{ verts, idx, uvs }` from `mk()`), plus `emit()` and
`useMat()`, which call the Spline DSL. `build.mjs` pastes it into every recipe. Helpers take an optional map `T`
(a function from the part's own frame to the prop's frame): build a part where it is easy, then map it.

## Choosing a technique

Pick the cheapest technique that keeps the part's true shape. In order of preference:

1. **A turned profile (`rev`)** for anything round in section: posts, collars, knobs, balusters, lamp bodies, lenses,
   bolts, finials, vases. The profile is a half-section `[s, r]` from bottom to top; knots are creases unless flagged
   smooth (`[s, r, 1]`). A waisted part (a spool, a lamp's throat) is a profile, never a hull.
2. **A tube along a path (`tube`)** for bent rods, rails, arms, pipes, cables. The frame is carried along the path, so
   there is no twist; `r` may be a function for a taper.
3. **Boxes with grain (`beam`, `obox`)** for planks, timbers, frames, slats, clips. `beam` puts the UV's v along the
   longest side, so a wood texture follows the timber; `box` keeps world-axis UVs (grain across a plank reads wrong).
4. **A rounded box (`rbox`)** for cushions, housings, lamp heads, stone blocks.
5. **An outline extruded (`prism`)** for gable ends, signs, brackets, steps, table tops, a chair's side frame: any
   simple outline (no holes), counter-clockwise.
6. **A signed distance field (`sdf`)** only where those fail: concave fillets between differently oriented forms
   (a socket blending into a sleeve), cast ends, organic housings, pockets. It costs time in the editor and needs a
   decimation call. See `sdf-castings.md`.
7. **A texture**, never geometry, for grain, rust, paint, labels, brick courses seen from afar, and grooves thinner
   than about two mesh cells (they alias).

## Helpers

| Helper | Makes |
|---|---|
| `rev(m, profile, segs, T, facet)` | a turned part round local Y |
| `rod(m, a, b, r, segs)` | a capped cylinder from point a to point b (bolts, rungs, pins) |
| `tube(m, points, r, segs, closed)` | a round section along a polyline, capped unless closed |
| `ribbon(m, points, widthDir, w, t)` | a flat bar or strap along a polyline |
| `box(m, c, h, T)`, `beam(m, c, h, T)` | an axis box (half sizes h); beam's grain along its longest side |
| `obox(m, c, u, v, w, h)` | a box with its own axes (right-handed): a clip on a slanted arm, a brace |
| `rbox(m, c, h, r, q, T)` | a box with rounded edges and corners |
| `saddle(m, R, a0, a1, s0, s1, lift, t, segs, T)` | a plate curved round a cylinder of radius R |
| `prism(m, outline, depth, T)` | a flat outline extruded (ear-clipped caps) |
| `wall(m, L, H, t, openings, T)` | a wall with rectangular openings; reveals included |
| `gable(m, L, S, pitch, overhang, t, T)` | a pitched roof of two slabs |
| `sdf(m, F, lo, hi, h)` | a casting meshed from a distance function |
| `bez`, `catmull`, `catenary`, `bendRadius` | paths and their tightest bend |
| `copyAt(m, part, T)`, `mirZ`, `mirX`, `join` | copies (geometry computed once), mirrors, merges |
| `axisY/X/Z(o)`, `yawAt(o, deg)`, `along(o, d)`, `chain(f, g)` | maps |
| `expect(ok, msg)` | a design's own check (a clearance, a bend, a height): fails the build, silent in Spline |
| `emit(name, mat, m, at, group, opt)` | the mesh into the scene: `at` its origin, `group` its assembly, `opt` `{ decimate, below }` |

## UVs

Every helper writes UVs in metres, so a texture's scale is the same on every part:
- `rev`: u round the part (its circumference at the widest radius), v along the profile.
- `tube`: u round, v along the path. `beam`: v along the longest side.
- `box`, `prism` caps, `rbox`: projected per face.

A texture that must follow a curved part (bark on a pole, a stripe round a sleeve) uses the UVs; a texture that may
ignore them (concrete, galvanised steel, rust) is triplanar (`materials.md`).

## Buildings

- **Walls** are one `wall()` per side, each with its own frame map (local x along the wall seen from outside, y up,
  z through it, +z out). The map must be a rotation: the shed example gives the four. Side walls fit between the
  front and back ones (length D - 2t) so the corners do not overlap.
- **Openings** are rectangles in wall coordinates; doors reach `y0 = 0`. Frames, sills, glazing bars and glass are
  separate parts set in the reveal; a sill sticks out past the wall face (and is a declared joint: it is let in).
- **Gable ends** are `prism` triangles on the side walls above the eaves; the roof is `gable()` with an overhang at
  the eaves and the gables, a ridge board over the slabs' meeting, fascia boards along the eaves.
- **Water** goes somewhere: a gutter along each eave, a downpipe that leaves it, swings past the corner trim (the
  audit catches a pipe through a trim) and runs down a wall in clips, ending on a shoe.
- A **door** is its own mesh with its hinge as `at`, so it can swing; planks, ledges and a brace on one side, strap
  hinges and a latch on the other.
- Bigger buildings: repeat a bay (a wall segment with its window) with `copyAt`, and keep one mesh per material per
  assembly, not one per board.

## Furniture

- Timber parts are `beam`s with their grain along them; leave a few millimetres between slats or boards.
- Cast or welded frames (bench ends, table bases, chair frames) are SDF castings: capsules for the members, smooth
  unions for the joints, flattened to the casting's thickness. Mesh one, copy the other with `copyAt`.
- Fasteners where the parts meet: carriage-bolt heads (a small `rev` dome), screws, brackets. They are what the
  4x look finds first.
- Soft parts (cushions, a mattress, a padded seat) are `rbox`es with a radius near half their thickness.

## Street furniture and fittings

- Posts and poles: a `rev` with a taper, bands where things clamp, a cap on top, a buried end (`{ below: true }`).
- Arms and brackets: a `tube` along a `bez` that leaves its boss level and lands in a collar, checked with
  `bendRadius`; clips on the arm's top face with `obox`.
- Lamps: a turned body, a lens as a separate mesh with an emissive material (and a contract on its centre if a
  document draws its glow), a hood or lip over the lens.
- Plates on poles (boxes, signs, meters): a `saddle` or a pad between the flat back and the round pole.
