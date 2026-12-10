---
name: procedural-props
description: Model any set-dressing object from a reference image as editable procedural geometry in a Spline 3D scene through the Spline MCP - street furniture (lamp posts, utility poles, fences with barbed-wire outriggers, bollards, benches, signs), furniture (chairs, tables, shelves, lamps), fittings and castings (brackets, collars, housings, knobs), small buildings (sheds, cabins, houses, kiosks with walls, openings, roofs, doors and windows), built part by part from a parts list in metres - turned profiles, tubes along curves, beams with grain, rounded boxes, filleted SDF castings decimated to a budget - checked offline before anything is sent, ending in named meshes with shared materials. Use whenever the user wants to recreate an object, prop, piece of furniture, decor element or building from a photo, reference or drawing, wants "a 3D model of" something for a scene, wants props along a road or around a set, or reports the typical defects of hand-placed or primitive props - a toy or blob look, parts floating or sunk into each other, a flat face where the reference has a fillet, a pipe or arm with a kink, wood grain running across a plank, a lamp with no lens, a model too heavy for the scene, a copy along a road that costs frames.
---

# Procedural props from a reference image

Builds a prop the way a fabricator reads a drawing: a **parts list** first (each part rests on another and has a
job), numbers in metres read off the reference, then each part made with the cheapest technique that keeps its
silhouette: a turned profile, a tube along a curve, a beam, a rounded box, an outline extruded, and only where those
fail (concave fillets, cast blends) a signed distance field meshed and decimated. Everything is built and checked
offline in Node, previewed over the reference, audited for floating and sunk parts, then sent as one `run_code` call
per assembly. The result is a group of named custom meshes with shared material assets that anyone can edit by hand.

Works with any agent that can run shell commands (Node 18+, Python 3 with numpy, Pillow and scipy) and call the
Spline MCP. Tool names below are the MCP's (`run_code`, `get_scene_mcp`...); clients may prefix them
(`3d_run_code`). Load the MCP's guides first: `load_skill` "authoring-guide", "authoring-guide-2", "authoring-guide-3".

| File | Use |
|---|---|
| `scripts/kit.js` | geometry helpers every recipe carries: `rev`, `tube`, `rod`, `beam`, `box`, `obox`, `rbox`, `saddle`, `prism`, `wall`, `gable`, `sdf`, paths (`bez`, `catmull`, `catenary`), `copyAt`, `mirZ`, `emit` |
| `scripts/build.mjs` | design folder -> one recipe per part file + `98-decimate.js` + `99-finish.js`; runs every recipe offline against a stub of the DSL |
| `scripts/preview.py` | front, side, top and three-quarter views; with `--ref`, one view blended over the reference |
| `scripts/audit.py` | parts that float, parts sunk into others (except declared joints) |
| `scripts/sdf/` | the surface-nets mesher, distance functions, and a weld for castings split in chunks |
| `scripts/designs/` | worked examples: `fence-post` (Y outrigger, SDF collar, lamp), `garden-shed` (walls, openings, roof), `park-bench` (cast ends copied, slats) |
| `references/method.md` | reading a reference: scale, the parts list, size classes, the 1x / 4x bar, contacts, pipes and cables |
| `references/kit.md` | which technique for which part, every helper, UVs, buildings and furniture |
| `references/sdf-castings.md` | filleted castings: budgets, invariants, chunks, weld, decimate |
| `references/materials.md` | shared assets, texture layers and their trap, procedural canvas textures, matching the reference's tone |
| `references/repeating.md` | one prop, many copies: templates, contracts, a pool placed by a shader along a road, thin wires and mesh |
| `references/traps.md` | the run_code and DSL behaviours that fail silently |

## The one idea: a parts list in metres, then the cheapest true technique per part

A prop looks fake for two reasons: its proportions are guessed, and its parts are the wrong kind (a box where the
reference has a turned collar, a cylinder where it has a filleted casting, a bare face where it has a bolted band).
So nothing is modelled by eye. The reference is measured in pixels, scaled by a known size, written as named
constants; every part names what it rests on; each part gets the technique that makes its true shape. The checks run
on the same numbers, so "the arm reaches the clip" or "the lens is where the glow is drawn" is proved, not hoped.

## Build it

1. **Reference.** One clear view of the object, ideally a front or side elevation plus a three-quarter. If there is
   none, offer to generate one with the user's image tool (ask before spending credits). Note what is hidden.
2. **Scale and measure** (`references/method.md`): pick a known size (a door 2.0 m, a seat 0.45 m, a step 0.17 m, a
   post 2.3 m), get pixels per metre, read every hard point (heights, widths, radii, angles) in pixels and convert.
3. **Parts list before any geometry**, in a `PARTS.md` next to the design: grouped as base, structure, mechanism or
   fittings, and the one subject the eye should go to (a lamp, a door, a casting). Each line: the part, what it rests
   on, its job, its technique, its size. Size the whole: a figure of 10 to 40 parts, a hero of 40 to 150.
4. **Write the design**: copy the nearest example in `scripts/designs/`, put the numbers in `design.js` (constants,
   `MATERIALS`, `JOINTS`, `CONTRACTS`), one part file per assembly calling the kit and `emit()`.
5. **Build, preview, audit, offline**, until all three are clean:
   `node scripts/build.mjs <design> <out> --origin x,y,z` (the build anchor from `get_scene_mcp`, in Spline units),
   `python3 scripts/preview.py <out> --ref ref.png --view front --origin X,Y --ref-scale PX_PER_M`,
   `python3 scripts/audit.py <out>`. Fix numbers in the design, never in the generated recipes. Look at the top and
   three-quarter views too: elevations hide plan faults.
6. **Send** each `NN-*.js` as ONE `run_code` call, verbatim, in order; compare each reported mesh count with the
   build's. Then `98-decimate.js` (a casting is decimated in a later call than the one that made it), then
   `99-finish.js` (groups). Set pivots by hand if a part moves (a door on its hinge: its `at`).
7. **Materials** (`references/materials.md`): the build made one shared asset per material; restyle with
   `updateMaterial`, add textures as their own assets.
8. **Look** at it in the editor at 1x (one clear object, right proportions against the reference) and at 4x on its
   richest region (every face has a true part: a band, a bolt, a lip, a seam). Fix what is missing, rebuild only
   that part file (`--only "20"` writes `00-remove.js` for exactly its meshes).

## Which technique (details and helpers in `references/kit.md`)

| The part | Technique | Why |
|---|---|---|
| Turned: posts, balusters, knobs, lamp bodies, finials, lenses, bolts | `rev` profile `[s, r, smooth?]` | true waists and lips, creases where flagged |
| Bent rods and pipes: arms, handrails, downpipes, cables | `tube` along `bez` / `catmull` / `catenary` | no kink, no twist; bend radius checked |
| Planks, timbers, frames, slats | `beam` / `obox` | grain (UV v) along the length |
| Soft blocks: cushions, housings, stones | `rbox` | rounded, flat faces stay flat |
| Flat outlines: gables, brackets, signs, steps | `prism` | any simple outline, capped |
| Walls with doors and windows, roofs | `wall`, `gable` | openings with reveals for free |
| Collars, sockets, cast ends, anything with concave fillets | `sdf` + decimate | the only way to a true fillet |
| Plates hugging a pole or pipe | `saddle` | a flat flange on a curve floats at its edges |
| Logos, labels, grain, rust, paint | a texture, never geometry | grooves under two mesh cells alias |

## Rules that cost a round trip

- **Every DSL call sits at top level or in a `function` declaration.** Inside an arrow function or a `forEach` the
  calls after the first lose their target, without an error. `build.mjs` fails such a line.
- **Nothing persists between two `run_code` calls**: each recipe carries the kit. A read in the call that writes sees
  the old scene: read back in the next call.
- **`customMesh` takes 60,000 vertices; a call stops at 1,000,000 loop iterations and about 30 s.** The build counts
  vertices, SDF cells and meshing seconds per recipe and fails what would not fit. One casting per part file.
- **A map passed to a helper must be a rotation.** Swapping two axes mirrors the part and turns it inside out; the
  build fails closed meshes with a negative volume.
- **Contacts are flush, tangent or rim-on-surface, never sunk.** Declare in `JOINTS` only the burials that are real
  (a sill let into a wall, a post in its collar); the audit reports the rest. Read a finding before fixing it.
- **A number other code relies on is a contract** (a lens centre a document draws a glow at, a seat height):
  `CONTRACTS` in the design, checked by the build. Read it back in the editor after sending.
- **Name lookups hit the old object while a replacement shares its name**: rebuild with `--only` (remove first),
  or address by id.
- **One prop along a road is not a hundred meshes**: see `references/repeating.md` before copying it.
