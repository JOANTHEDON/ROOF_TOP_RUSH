# Turn an idea or a reference image into a finished 3D scene worth posting

A 3D design and art-direction skill for Claude Code, Codex and Gemini CLI (any agent that reads `SKILL.md`).

An agent with the Spline MCP can already place objects. What it does not do alone is direct: pick the one idea,
frame the hero shot before building anything, build in an order that can be checked, judge the result against a
target image, and stop tweaking when it stalls. This skill is that method. It ends in an editable Spline file you
can open, rework by hand and publish as a 3D website or a video.

## What it does

| Step | What the agent does |
|---|---|
| Brief | writes a one-page brief before any geometry: destination (live scene or path-traced film), thesis, scope, hero shot, target image, overlay, frame budget |
| Tools | routes each need to the skills you have installed, or writes down the method when none covers it |
| Build in layers | camera on placeholders, then light and tone, then the hero and its materials, then life and the cinema pass, then the overlay; each layer checked before the next |
| Quality bar | scores focal point, light, materials, life, overlay, performance and "cinema" out of 10, with a cinematic checklist (shadows, volume, detail at 4x, depth of field, grade, speed) |
| Judge loop | a fresh judge agent compares each capture with the target image, scores it and lists every gap with a measured fix; stall rules say when to make one big change or ask you |
| Play loop | verifies scenes driven by an HTML-content document in Play quickly: bounded waits, minimal edits, numbers read back through a local listener |
| Friction log | notes every round trip that cost time, so the next scene (or a new skill) starts from it |

Scripts: `crop_vs.py` (capture vs target sheet for the judge), `pack_png.py` (sizes and compresses a texture by
how big it is seen on screen), `sfx.py` (finds CC0 and public-domain sound effects through the Openverse API and
lets you pick them by ear on a local page). References: the judge brief, how to refine against a target without
wasting rounds, and the DSL and bridge traps met so far.

## Prompt examples

*"Today's demo: a tiny watchmaker's bench at night, a desk lamp, a movement half assembled with its gears turning.
Make it look like a film still and good enough to post."*

*"Here is my target image of a cliff-top lighthouse at dusk. Recreate it as an editable 3D scene and keep comparing
each render with the target until it holds up."*

*"Explain how a cache works with one 3D machine, not boxes and arrows, with a small interface on top to drive it."*

## Install

```sh
npx skills add josazar/skill-endless-scene
```

Or copy this folder into your agent's skills folder: `~/.claude/skills/` (Claude Code), `~/.codex/skills/` (Codex),
`~/.gemini/skills/` (Gemini CLI). Then connect the Spline MCP and open a 3D file. The scripts need Python 3 with
Pillow and numpy; `sfx.py get` needs ffmpeg.

Works well with [endless-scene](../endless-scene/README.md) for driving, riding and flying shots that never end.

[How it works](SKILL.md) · [Open Spline](https://spline.design/?utm_source=github&utm_medium=readme&utm_campaign=scene-director)

MIT licensed. See [LICENSE](LICENSE).
