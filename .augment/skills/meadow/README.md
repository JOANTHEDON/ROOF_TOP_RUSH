# Turn an empty 3D scene into a living meadow

An agent skill for **3D design** with Claude Code, Codex, Cursor and Gemini CLI: one prompt builds procedural grass
and wild flowers on rolling hills in [Spline](https://spline.design/?utm_source=github&utm_medium=readme&utm_campaign=meadow),
through the Spline MCP. The result is an editable Spline file you can open, tweak by hand and publish as a
**3D website**, not a pile of three.js code.

![Eye level in the meadow: tall grass and seed heads in the wind, violets, daisies, cornflowers and poppies in drifts, specks of pollen in the light, rendered live in Spline](examples/meadow-close.jpg)

![Walking the footpath: an irregular edge, trampled grass, gravel and stones](examples/meadow-far.jpg)

![A dry summer grassland built from two reference images: golden grass, wheat, thyme cushions, flower drifts and an ochre track](examples/meadow-dry-summer.jpg)

## Install

```bash
npx skills add josazar/skill-endless-scene
```

Or copy the `meadow` folder into the folder your agent loads skills from.

Then connect the Spline MCP to your agent, open a 3D file in Spline, and ask:

> Create a meadow with wild flowers on rolling hills.

Or give it a place and a season ("an alpine pasture in June"), or reference images of a landscape and its
plants: it measures their colours and builds that meadow.

Needs Node 18 or later for the offline check, and Python 3 with `numpy` and `Pillow` for the colour tools
(`pip install numpy pillow`).

## What you get

- **Procedural grass and flowers**: tens of thousands of blades and wild flowers in natural drifts (daisies,
  poppies, cornflowers, umbellifers, thistles, mullein by default), waving in one wind, drawn by custom WebGPU (TSL)
  shaders.
- **Your meadow, not ours**: species, colours, season, path and fields are data. From reference images or a
  description, the agent maps each plant to a shape it can draw (petals, umbels, grass ears, thistles, spikes, low
  cushions like thyme, crop fields), measures the colours, and compares its result with the reference by numbers.
- **Light in the air**: specks of dust and pollen drift and twinkle, glowing as you look into the low sun
  (sprites on quads, drawn in a fragment shader).
- **Level-of-detail rings** the way open-world games draw grass: full detail near the camera, cheaper and wider
  blades further out, the ground itself carrying the meadow to the horizon.
- **An endless world**: in a new scene the hills and the meadow go on forever; fly as far as you like, no edge, no
  invisible wall. In an existing scene the meadow stays on its ground and leaves your objects alone.
- **Lit by your scene, not by its own look**: the grass takes every light the ground gets (the sun, the sky, street
  lamps faked in a ground shader at night), its tan tips and wet glints show only where a light reaches, and unlit
  grass is measured against the ground beside it, so a night verge reads dark like the field behind it.
- **Hills and paths**: plants follow the terrain and are lit like the slope under them; a mown path winds through.
- **A camera to explore it** in Spline's Play mode: orbit, pan, zoom, ZQSD / WASD on any keyboard, and a walk along
  the path.
- **Checks that fail loudly**: an offline check before every send and load checks inside the scene, so ghosting,
  floating plants or a mismatched ground never ship silently.

## How it works

The Spline bridge has no instancing, so the meadow is a handful of fixed meshes whose vertices only carry an id; the
shader places every plant, keeping each one fixed in the world while the visible window follows the camera. The
ground and what grows on it are formulas evaluated in the shaders, so the world never ends. The full design, the traps (TAA ghosting, frustum culling, shadow-pass
cameras) and a tuning table are in [SKILL.md](SKILL.md) and [references/design.md](references/design.md).

## Keywords

3D design, 3D animation, 3D website, procedural grass, meadow, wild flowers, particles, light motes, terrain, infinite world, open world, WebGPU, three.js TSL shaders,
Spline, Spline MCP, agent skill, Claude Code skill, Codex, Cursor.

## Part of a family

See the [other skills of this repository](../../README.md). MIT licensed.
