---
name: meadow
description: Procedural grass, meadows and wild flowers in a Spline 3D scene driven through the Spline MCP (run_code meshes + an HTML-content document with custom TSL materials), on flat or hilly ground, with an orbit / walk camera to explore it in Play. Use whenever the user wants grass, a lawn that looks alive, a meadow, flowers, a field, foliage or any dense vegetation in a Spline scene, wants it drawn farther or made cheaper, or reports its typical defects (grass flickering or ghosting when the camera moves, plants popping, shrinking or growing in mid view, the meadow vanishing when the camera turns, square shadows under flowers, a hard line where plant shadows stop, plants floating or sinking on slopes, grass brighter or yellower than the ground at night or ignoring the scene's lamps, a slow or hot scene after adding vegetation). Also use it to measure frame time or GPU load inside Spline Play.
---

# Meadows in Spline

Builds a living meadow in an editable Spline file: rolling ground, grass with ears and wild flowers (poppies and
umbellifers among them, or the species of a place the user describes or shows in reference images) drawn in
level-of-detail rings out to the fog, a mown path, wind, soft shadows, specks of dust and pollen glowing in the low sun, and a camera
to orbit or walk through it in Play. In a new
scene the world is infinite: no edge, no invisible wall.

What ships with this skill:

| File | Use |
|---|---|
| `references/meadow-document.html` | the whole HTML-content document, ready to send; adapt only its SETTINGS block |
| `scripts/recipes/1..4` | the four run_code calls that build the scene, ready to paste |
| `scripts/build_scene.js` | the mesh builders the recipes are made from (and the checks read) |
| `scripts/check_meadow.mjs` | offline check, run before every send (`node scripts/check_meadow.mjs <doc> [--final]`) |
| `references/profiles/*.md` | worked examples: a meadow built from references, its settings and what measuring showed |
| `scripts/ref_palette.py`, `scripts/palette_compare.py` | measure a reference's colours; compare a Play capture with it |
| `references/design.md` | why each setting is what it is: rings, ground functions, infinite world, flowers, shadows, relief, camera, tuning |
| `references/measuring.md`, `scripts/listener.py`, `scripts/perf_probe.js` | reading numbers out of Play |
| `evals/prompts.md` | prompts to test the skill with, and what a pass looks like |

Tool names are the Spline MCP's (`run_code`, `get_scene_mcp`, `set_html_content`, ...; clients may prefix them, e.g.
`3d_run_code`). Load the MCP's own guides first: `load_skill` "authoring-guide", "-2", "-3" and "html-content".

## How it works (the one idea)

The bridge has no instancing. A meadow is a few **fixed meshes whose vertices carry only an id in `uv`**; the vertex
stage of a custom TSL material places every plant. Each plant has a home in a tile repeated over the world, and the
shader keeps the copy nearest a window that follows the viewer, so plants never slide; they only appear at the
window's far rim. What grows where comes from functions of world xz evaluated in the shaders (the ground's height, the
distance to the path), written once in a form that runs both as JS and as TSL. Rings of cheaper, wider grass carry the
meadow to the fog; the ground's own material carries it past the last ring. Details: `references/design.md`.

## Infinite or bounded: choose from the scene

- **New, empty scene → `MEADOW_WORLD.infinite = true`** (the default): the ground follows the camera and a floating
  origin moves the meadow's world under it, so it goes on forever and the sun's shadows always cover the view.
- **Scene that already has content → `false`**: the floating origin would move only the meadow, and the user's
  objects would drift. The meadow stays on its ground, fades at `MEADOW_GROUND.edge`, and the camera stays within
  `MEADOW_VIEW.roam`.
- Say which mode you chose and that switching is one setting. Never force the infinite world on an existing scene.

## Which meadow: references, a description, or the default

The meadow is data: `MEADOW_PROFILE` (which species fill which role), `MEADOW_SPECIES` (each one an archetype and
its numbers), `MEADOW_TURF` and `FLORA_SEASON` (the grass's colour and dryness), `FLORA_GRASS` (how long and how much
of it grows tall), `MEADOW_FIELDS` (crop fields, off by default), `MEADOW_LANE` (the path, its colours), plus the
scene's sky, light and fog. Ask, or use what the user gave:

1. **Reference images** (a scene, a plant sheet, photos of a place): read them, then MEASURE before writing a value:
   `scripts/ref_palette.py` on each region (the meadow near and far, the path, the sky at the horizon, each plant's
   petals, centre and leaves; `--bg` drops a sheet's background). Map each plant to an archetype (`petals`, `umbel`,
   `ear`, `thistle`, `mullein`, `cushion` for low mats like thyme) and say which only roughly fit and which need a
   new archetype; never pretend a fit. A crop (wheat, rye, barley) is an `ear` sown in `MEADOW_FIELDS` (the
   profile's `field`). Write the profile (species with the measured colours, drifts and biases from how common each
   one is, the ear, the tall ones, the field), the turf and season from the meadow's colour, the path from the track, the sky and light from the
   scene (`sky({ mode: 'physical', ... })`, the background = the sky's colour at the horizon: it is the fog's).
2. **A description** ("a Provence meadow in June", "an alpine pasture"): the same, from what the place grows; say
   which species and colours you chose and why.
3. **Nothing**: the default profile (a temperate summer meadow). `references/profiles/` holds worked examples of
   the procedure, to learn which settings move a meadow where, not presets to reuse for every request.

Then build (below), capture Play from a view like the reference's and run `scripts/palette_compare.py`: compare the
land's hue, lightness and saturation and its dominant colours, fix the biggest gap (overexposure first: a
too-bright light clips the channels and turns any colour saturated; then seed heads and pale petals, which a high
sun lights brighter than a flat-lit sheet: a notch darker than measured), and capture again. Keep the user's
profile in their scene, not in the skill.

## Light it with the scene's own lights

Grass has no look of its own: it is lit by the same sources as the ground it stands on, or it floats over the scene
like a sticker. Before tuning a colour, list what lights the ground: the sun, the sky or an overcast, and every local
source (street lamps, bollards, windows, headlights, a fire). Then give the grass each of those, and nothing else.

- **Real Spline lights** reach the grass through its lit material (`meadowTranslucent`): nothing to add, but check
  that each source shows on the blades in a capture.
- **Lights faked in the ground's shader** (lamp pools, glows: common at night, where real point lights cost too much)
  must be computed again in the grass shader, from the same positions and the same formulas. Keep one function, as
  with the ground's height (rule 5), and add a load check that compares the two.
- **Unlit grass matches the ground beside it.** Measure it before tuning. In one Play run, take four frames of the
  same view: the grass as it is, all local lights off, the grass tinted (a mask), and the grass hidden (the ground at
  the same pixels). Compare the medians: aim within about 0.02 of the ground's lightness.
- **Warm tips, backlight and wet glints only where a light reaches.** At night, desaturate the ambient part. The
  grass also gets the ground's fog exactly, including any variation (mist banks).

The details, the numbers and a worked night case are in `references/design.md` (Grass under the scene's other
lights).

## Build it (6 tool calls + the Play check)

1. **Read the scene** (`get_scene_mcp`): empty or not (this picks the world mode), units, existing ground or not, the
   light, where the camera should roam.
2. **Four `run_code` calls, pasted as they are** from `scripts/recipes/` (each is complete: run_code keeps nothing
   between calls):
   - `1-ground.js`: 'Meadow Ground'. Its result must say one object more than before: the bridge edits the most
     recently focused open file, and with several files open it can be another one.
   - `2-grass.js`: the 13 grass meshes (8 near, 3 far, 2 horizon).
   - `3-flowers-motes-group.js`: 2 + 2 flower meshes, the motes, all hidden and grouped as 'Meadow Flora'.
   - `4-camera-sun.js`: 'Meadow Camera', the sun, fog, and a read of the flora bounds (each [30000, 3000, 30000]).
   Recipes 2 to 4 start with `select('Meadow Ground')`, which throws in any other file before anything changes.
   Then `get_scene`: 'Meadow Flora' at 0,0,0 holding 18 hidden meshes. To keep an existing ground instead of recipe 1,
   write its height as `meadowHill` (node-style methods, see `build_scene.js`); the load check confirms it.
3. **Document**: copy `meadow-document.html`, adapt SETTINGS (`MEADOW_WORLD` first), run `check_meadow.mjs` on it
   (it also runs the four recipes against a stand-in DSL), then `set_html_content`.
4. **Verify in Play**: `play()`, then one capture right away: Play boots the document only when its view renders,
   and the capture wakes it (without it the document can wait minutes). A capture in the first seconds is a boot
   frame: keep one of the orbit view taken about 10 s later. Then `stop()` and leave the editor on an overview inside
   the fog. The editor shows only the ground: the meadow lives in Play, where custom materials run.

Changing a recipe: edit it, keep its functions identical to `build_scene.js`, and run `check_meadow.mjs`: it checks
names, counts, bounds, ground heights, the light against `MEADOW_SHADOW` and the guard line.

Controls in Play: drag to orbit, right-drag or shift-drag to pan, ZQSD / WASD / arrows to move (physical keys:
the same on AZERTY and QWERTY), wheel to zoom, T to walk the path. The panel (bottom right) moves the sun
(direction and height) and the season, from spring to late summer (`MEADOW_SUN`, `FLORA_SEASON`).

## Rules that cost a round trip each time they were missed

1. **TAA**: every `positionNode` goes through `tslPlaced`, which also assigns `tsl.positionPrevious` (against last
   frame's origin) and returns local space. Without it the meadow ghosts and flickers whenever the camera moves.
   `castShadowPositionNode` goes through `meadowLocal`.
2. **Bounds**: flora vertices sit at the origin, so the builders put two vertices at opposite world corners. A zero
   box at the origin is frustum-culled as soon as the origin leaves the view.
3. **Shadow pass**: windows read the viewer from `MEADOW_U` uniforms, never `tsl.cameraPosition` (in the shadow pass
   that is the light). A cutout needs `maskShadowNode`; the shadow pass ignores `opacityNode`. The floating origin
   never slides under the shadow map (grass shadows would flicker): it jumps, by whole shadow texels
   (`MEADOW_SHADOW` must match the light's `size` and `shadowResolution`).
4. **Hidden until ready**: flora meshes stay hidden in the file and are shown once their material is on; the input
   layer is enabled only after the materials succeed (it would block the editor's viewport otherwise).
5. **One ground function**: `meadowHill` builds the editor mesh and runs in the shaders. The load check compares the
   mesh with it; the offline check compares the document with `build_scene.js` and measures the mesh's sag. Change
   both together, and `meadowHillLap` (its exact Laplacian, read by the hollow/crest rules) with them.
6. **Settings are frozen, computed state lives apart** (`MEADOW_STATE`, `MEADOW_U`).
7. **Measure before fixing a visual bug**: tint the suspect surface, draw contour lines of the value the shader
   computes, compare in one capture. A fix aimed at an unmeasured cause is a hypothesis.
8. **At most 16 varyings per material**: three gives each `varying` its own slot, and WebGPU refuses a 17th after
   `setMaterial` resolved (the meshes just vanish; the document shows a banner). Pack values into vec4s.
9. **Light through plants is direct light**: `transNode` on a `meadowTranslucent` material, added in the lighting
   model where the sun's shadow applies. An `emissiveNode` glow ignores shadows: grass in shade would shine.
10. **Temporary code** (listener calls, auto-tests) is marked `// TEMP` and removed in the same turn;
   `check_meadow.mjs --final` fails while any is left. Fetch the live HTML before each edit: others may have changed it.

## When it goes wrong

The full table is in `references/design.md` (Tuning). The usual ones: flicker when moving → rule 1; the meadow
vanishes when turning → rule 2; a hard line where shadows stop → the near ring's `FLORA_SHADE` fade; a bright band at mid distance ending in a
line → the rings' coverage (the check's ring coverage line); a dark band under the horizon with Spline's sky on →
the background colour (the fog's) set to the sky's horizon colour; plants floating
on slopes → the mesh sag vs `FLORA_SINK`; an invisible wall → a bounded world; objects drifting → an infinite one
in a scene with content; flowers shrinking mid view → two flower populations, make it one; grass brighter or yellower than the ground
around it, or glowing where no light reaches → Light it with the scene's own lights; a hot
machine → hide outer-ring meshes first and measure GPU load (`references/measuring.md`).
