# Getting the hero (and other assets)

Before any build, settle with the user where the hero comes from: it decides the sub-skills, the camera's freedom and
who has to do what. Ask once, with a recommendation; never start a paid generation without their explicit yes.

## Pick a route

| Route | Best when | What the agent does | What the user does | Limits |
|---|---|---|---|---|
| **Sprites from a generated sheet** | a chase or side camera (a narrow range of angles); a drawn, felt, paper or painted style | writes the sheet prompt (below); keys it and writes the layout; builds the cut-out rig ([sprites](../subskills/sprites/SUBSKILL.md)) | generates the sheet in their image tool (or approves a Spline generation), drops the PNG on its `Tex` slot | one direction of view: a camera that orbits needs turned views; the light is baked in |
| **Sprites generated inside Spline** | the same, when the user prefers to stay in Spline | `generate_image` with the sheet prompt (credits: ask first); keys it in the shader (`"chroma"` on the sheet) | approves the generation | the image is in the file, not on disk: no `key.mjs` layout, so one picture per sheet (a single prop, a tree, a whole rider) unless the user exports it |
| **A generated 3D model** | far or static props seen from many angles: a mill, rocks, a statue, a parked vehicle | `generate_3d_model` from a prompt, or from a `generate_image` preview made with `for_3d` (credits: ask first); scales and places it; parents it to a pool piece if it scrolls | approves the generation | arrives unrigged and in one piece: it cannot pedal, walk or turn its wheels; often heavy, check its size in the scene |
| **A rigged, animated model** | a hero seen from every angle with a real motion (pedalling, running) | places the user's model under the hero anchor; *starting its clip from the document is not yet verified* | brings a GLB with a skeleton and its clips (made in a 3D tool or taken from an animation library) | out of reach of the MCP alone; Spline reads the clips of an imported GLB |
| **Procedural in Spline** | a stylised, geometric hero; a car ([vehicle](../subskills/vehicle/SUBSKILL.md)) | models it by script with pivots, animates it by code | nothing | characters made of primitives read as toys unless much work goes in; cars and machines work well |

Usual mix: the hero and the vegetation as sprites when the style is drawn, a car procedural, far layers as cards
([horizon](../subskills/horizon/SUBSKILL.md)), large fixed props generated in 3D, the ground and the pool in code.
For a chase camera, sprites give the most look for the effort.

## Spline's generators (through the MCP)

- `generate_image` (prompt, `aspect_ratio`, `count`, `add_to_scene`, `for_3d`) and `generate_3d_model` (prompt, or
  `asset_id` of an image in the file, or the `generation_id` of a `for_3d` preview) cost the user credits. Call them
  only after the user asked or agreed; one carefully written prompt, `count` 1 unless they asked for options.
- Both return a job at once. When the result is needed for the next step, poll `get_generation` about every 15 s;
  otherwise tell the user it has started and stop. Never start a second job for the same request. On an error (no
  credits, a limit), do not retry: tell the user.
- A finished image lands in the scene on a camera-fitted plane, selected. To use it as a sprite sheet: rename that
  plane `Tex <Sheet>`, move it into `Texture Slots` (by handle, in a later call), and set `"chroma"` on the sheet so
  the shader keys it. *Not yet verified in Play: that the document reads a generated image through its plane's name.*
- A finished model lands at the build anchor, selected: read its size with `get_scene_mcp` before scaling it.

## Prompts

Fill the brackets; keep the rest. The screen colour must not appear in the subject: green by default, magenta
(`#FF00FF`) when the subject wears green, then key with `--key ff00ff` (or `"chroma": "#ff00ff"`).

**Parts sheet (a rigged cut-out)**
> A sprite sheet on a flat, evenly lit, pure green (#00FF00) background, no shadow or gradient on the background, no
> text. [A girl in a red knitted hat, a green wool coat and a satchel, on a small red bicycle], seen [from directly
> behind, the camera slightly above, as from a chase camera]. Every part drawn separately with a wide green gap
> around it, all at the same scale: [the body with head and torso; the left leg; the right leg; the bicycle; the
> loose end of the scarf; the lantern]. Light from [the upper left, cool moonlight]. Style: [felted wool, handmade
> stop-motion]. Crisp edges, no motion blur, no cast shadows.

**Frame row (a loop: sway, pedal turn, walk)**
> A sprite sheet of [4] frames in one row, on a flat pure green (#00FF00) background, equally spaced in a [4 x 1]
> grid, no text. [A cypress tree swaying in the wind], the same size and the same ground line in every frame; only
> [the sway of the crown] changes from frame to frame, as one smooth loop. Style: [...]. Crisp edges, no shadows.
>
> Several kinds in one sheet: one row per kind, the same number of frames per row; key with `--grid 4x3`.

**Turned views (a camera that swings to the side)**
> Attach the first sheet. Draw the same character, same clothes, same scale and style, on the same green background,
> seen [15 degrees] to the [left] of directly behind, as [4] frames of one [pedal turn] in one row.
> Generate the two outer views first, then the halfway one with both attached.

**A prop for a 3D model** (`generate_image` with `for_3d`, then `generate_3d_model` from its `generation_id`)
> A single [old wooden windmill with four lattice sails], centred, whole and unobstructed, on a plain light
> background, [stylised, soft handmade look].

**A far card**: see [horizon](../subskills/horizon/SUBSKILL.md), step 1.

## After any generation

- Measure, do not eyeball: `key.mjs` prints each part's size; compare a second sheet's contact points (feet, wheels)
  with the first and rescale per part rather than regenerate.
- Check the rendered colour against the image in Play; a texture can come out darker and more saturated.
- Keep the source images and their layout files with the project, so one part can be regenerated and keyed again.
