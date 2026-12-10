# Turn a reference image into an editable 3D prop

A 3D design skill for Claude Code, Codex, Cursor and Gemini CLI (any agent that reads `SKILL.md`).

![A security fence built by the skill along a wet road at dusk: dark Y-topped posts, barbed strands, chain-link and red warning lights in the mist](examples/fence-along-road-play.jpg)

Give your agent a photo or a drawing of an object, a lamp post, a bench, a fence, a sign, a chair, a shed, a kiosk,
and it models it as named, editable custom meshes in a real
[Spline](https://spline.design/?utm_source=github&utm_medium=readme&utm_campaign=procedural-props) file, with shared
materials you can restyle in one place. No imported model, no generated blob: every part is built from numbers read
off your reference, the way a fabricator reads a drawing.

Copy the `procedural-props` folder into the folder your agent loads skills from (Claude Code `~/.claude/skills/`,
Codex `~/.codex/skills/`, Gemini CLI `~/.gemini/skills/`). The scripts need Node 18+ and Python 3 with numpy, Pillow
and scipy; the Spline MCP must be connected.

## What it does

- **Reads the reference first**: a known size gives the scale, every hard point becomes a named number in metres, and
  a parts list says what each part rests on and what it does, before any geometry.
- **Picks the true technique per part**: turned profiles for posts, knobs and lenses; tubes along curves for arms,
  rails and pipes, with the bend radius checked; beams whose wood grain runs along them; rounded boxes; outlines
  extruded; walls with real openings and pitched roofs; and, where only a fillet will do (a collar, a socket, a cast
  bench end), a signed distance field meshed and decimated to a budget.
- **Checks it offline before anything is sent**: every recipe runs against a stub of the editor's scripting first
  (vertex limits, loop budget, mirrored parts, contracts such as "the lens is where the glow is drawn"), a preview
  draws front, side, top and three-quarter views and blends one over your reference, and an audit finds parts that
  float and parts sunk into others.
- **Stays editable**: one group per assembly, one mesh per part kind, one shared material per finish. A door is its
  own mesh with its hinge as origin; rebuild one part file without touching the rest.
- **Scales to a whole street**: one template, then a pool of copies placed by a shader along a road, with open
  stretches, wires drawn as camera-facing ribbons and chain-link cut in the shader. Measured at about a tenth of a
  millisecond per frame.

| The post in the scene, close up | Built offline: front, side, top, three-quarter |
|---|---|
| ![Close-up of a fence post's Y outrigger and red lamp in the rain](examples/fence-post-play-closeup.jpg) | ![The fence post example previewed offline](examples/fence-post-preview.png) |

| A small building | Furniture with cast ends |
|---|---|
| ![A timber garden shed previewed offline: walls with a door and windows, a pitched roof, a gutter and a downpipe](examples/garden-shed-preview.png) | ![A park bench previewed offline: cast-iron ends and wooden slats](examples/park-bench-preview.png) |

The shed and the bench are the skill's worked examples, shown here as the offline preview the agent checks before
sending anything.

## Example: a street lamp that lights up

<table>
<tr><th>The whole pole, built from a reference picture</th><th>Lit in the live preview, in the mist</th></tr>
<tr>
<td align="center"><img src="examples/street-lamp-pole-editor.jpg" width="260" alt="A utility pole in the editor, foot to top: a striped marker sleeve at the foot, a meter box, a service cable in cleats, a transformer can with bushings and a drop wire, a gooseneck street lamp with a brace and a flat head with its lens, a crossarm with braces and glazed insulators"></td>
<td align="center"><img src="examples/street-lamp-lit-mist.jpg" width="420" alt="Two utility poles in the fog along a wet road, the near street lamp glowing warm with a soft round bloom, the far one fading into the mist"></td>
</tr>
</table>

From one reference picture of a roadside utility pole, the agent wrote a parts list first: 27 parts in 7 meshes,
from the buried foot to the crossarm. It then built each part with the technique that gives its true shape:

- a tapered, turned pole with bands where things clamp;
- a gooseneck arm made of two curves, with its bend radius checked against the tube;
- a brace with clamps;
- a flat rounded lamp head with a lens and a photocell;
- glazed insulators, a transformer can with its bushings and a drop wire;
- a meter box with its conduit to the ground, and a striped marker sleeve.

Everything was checked offline before the single `run_code` call: bounds, flipped triangles, and the arm, brace and
conduit clearing the pole by 181, 37 and 20 mm. The whole post with its wires came to about 12,800 triangles.

The light is the part the eye goes to. The lens is a separate mesh with an emissive material, and its centre is a
contract checked against the editor: 8.2 m up and 2.0 m out from the pole's base. The scene's document draws the
glow there: a camera-facing quad with a tight warm core and a wide amber skirt
(`exp(-9 r) * core + exp(-3 r) * skirt`, about 1.7 m across), faded by the fog. The far lamp melts into the mist
instead of floating in it. The lit frame is from an earlier build of the same pole; the editor view is the current
one.

**Prompt:** *"Model this utility pole with its street lamp from the picture: wooden pole, crossarm with glazed
insulators, a gooseneck lamp arm with a brace, a transformer can, a meter box and conduit, a striped marker at the
foot. Make the lamp glow in the fog at night, then line the road with them."*

## Use it

With the Spline MCP connected and a file open, ask your agent: "Model this street lamp from the photo", "Add a
security fence with barbed-wire arms along the road", "Make a park bench like this one, cast-iron ends and wooden
slats", or "Build this garden shed: plank walls, a door, a side window, a pitched roof". The result is an ordinary
Spline file: move a part, recolour a material, or change a number in the design and rebuild.

Keywords: 3d design, 3d props, procedural modeling, 3d model from image, 3d furniture, street furniture, 3d house,
set dressing, hard surface modeling, SDF modeling, 3d website, AI agent skill, MCP.

<!-- TODO: docs page link docs.spline.design/skills/procedural-props?utm_source=github&utm_medium=readme&utm_campaign=procedural-props -->
<!-- TODO: Community remix file link (same UTM) -->

Part of a family of agent skills for 3D design: see the repository's main README. MIT licensed.
