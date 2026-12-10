---
name: scene-director
description: Direct a 3D scene in Spline through the Spline MCP from an idea, a reference image or a site to a finished, editable scene worth posting - a written brief, the right tools picked for each need, a build in layers verified in Play, a scored quality bar and a judge loop against a target image. Use when the user wants a new demo or showcase scene, "something beautiful" or "impressive" in 3D, a scene recreated from an image or a website, an HTML interface over a 3D scene, asks which skill or method to use for a scene, or says the scene looks flat, cheap, like an editor view, not cinematic, or that a fix made it "worse than before".
---

# Directing a 3D scene, from idea to a shot worth posting

The agent can already place objects. What it does not do alone is direct: decide the one idea, frame the hero shot
first, build in an order that can be checked, judge the result against a target, and stop tweaking when it stalls.
This skill is that method, for Spline through its MCP, ending in an editable Spline file.

Bridge and DSL traps met so far: `references/dsl-traps.md` (read it before the first `run_code`). Verifying a scene
that has an HTML-content document: `references/play-loop.md`. Images and sound: `references/assets.md`.

## Working with the user

- An idea the user mentions is acknowledged and explained; ask before turning it into assets or scene edits. An
  explicit request to build or edit is the go-ahead for that work. Work in the user's open file and keep its file id
  on every call; ask before creating a second scene or a paid generation (credits).
- Requests that arrive mid-task: answer each in one line, then fold them all into the next send (one atomic edit: an
  edit set sent in several batches shows the user half-applied states). Each HTML edit restarts the user's Play:
  say so.
- **A terse bug report may be a feature request** ("as soon as I press a key the car takes control" meant: keys
  should start the drive). Ask one concrete question about the behaviour wanted before reading it as a bug.
- **"Worse than before"**: keep the previous good document and a revert switch (one setting, or a saved copy of the
  live document), run one 3-way round (initial / previous / new) at dense steps over the area, find the measured
  cause, and say plainly which of our changes caused it.

Keep a working folder per scene: `BRIEF.md`, `LOG.md`, `refs/`, `captures/`, `sfx/`.

## 1. Brief, before any run_code

Write `BRIEF.md`, one line per item, proposing what is missing rather than asking (three questions at most):

- **Destination**, first: Play or an export (code and custom shaders allowed), or a Timeline film or path-traced
  render (nothing from an HTML document exists there: native material assets, pivots, a camera object). It decides
  the whole material approach. Probe what the connected editor can do in the first call.
- **Thesis**: one sentence, one visual idea. When the scene explains a product or concept, the hero is a
  recognisable machine whose motion *is* the idea (a cache as a pin-tumbler lock). Never floating slabs or
  labelled boxes.
- **Scope**: the hero's part count. Prop 40-80, hero 80-150. A whole vehicle or plant: propose a hero that keeps the
  core idea instead.
- **Hero shot**: what the first two seconds of the video show.
- **Reference**: an image, or a site to analyse read-only (its techniques, never its code or assets).
- **Target image** (`target.png`): the ground truth of the judge loop (section 4). The user's image; otherwise
  propose to generate an in-engine screenshot of the result (never "concept art"); on an existing scene, a capture
  of it refined by an image generator.
- **Turnaround sheet** for a hero recreated from one picture: a generated sheet of the same design (side, front,
  rear, top, two three-quarters, one ground line) before the geometry. Side view for lengths, top view for widths;
  sheets disagree with themselves by 30 % or more.
- **Overlay**: none, a title, or an interactive interface; and its role (explain, control, tell a story).
- **Budget**: target screen and device, frame time to hold.

## 2. Pick the tools

List the skills installed for this agent and route each need by their descriptions; write the toolbox into
`BRIEF.md` (need, tool, how). Always: the Spline MCP's `load_skill` authoring-guide, -2 and -3 before the first
`run_code`. Endless travel shots (a road, a ride, a chase camera, speed effects): `endless-scene`. A need with no
skill gets a method written in the brief (how it will be built and checked), and a line in `LOG.md`. Do not
install a new skill mid-scene. Generated images, texture packing and sound effects: `references/assets.md`.

## 3. Build in layers

Ground with `get_scene_mcp`, give the user the link. Verify each layer: in Play when the scene has an HTML
document (`references/play-loop.md`); otherwise with captures aimed like the hero camera.

1. **Composition and camera**: the hero shot framed first, on placeholders. A chase camera: read how its offset
   changes with speed before tuning anything else; it goes farther (not closer) at speed, or the hero covers the
   frame, and by enough to see: a pull-back on a 0.5 power of the speed share and about 1 m in per g of braking read
   on screen, where linear and 0.25 m per g did not. The camera's field of view is not settable through the bridge:
   dolly and aim instead.
2. **Light, sky and tone**: one key light the sky agrees with; check the black point and clipping.
3. **Main subject and materials**, judged at close-up: a mesh with volume, casting a shadow. For a built object,
   write the parts list before any geometry (base, structure, mechanism, controls, the one part the eye should
   watch); each part rests on another and has a job. If it moves, tag each mesh with what it moves with.
4. **Life**: motion, wind, particles, interaction; then the cinema pass (depth of field, grade, camera life,
   speed). Native material assets first, then any Play-only shader: a custom material replaces the whole Spline
   material and gets no environment map, so metal and lacquer need their reflections in the shader (sky by reflect
   vector, Fresnel, a glint). A VFX round (fire, spray, exhaust) ends with a Play frame from the camera that will
   see it, and its brief gives that camera's angle to the effect: numbers computed offline were overruled three
   times by the first real frame (a long flame seen down its axis is a disc).
5. **Overlay last**, on a finished scene, in a subagent if you can (design and motion skills are heavy). An HTML
   overlay (HUD) and sound never appear in MCP captures: the user judges them; say so in the report.

Running the layers:

- **Delegate assemblies, keep the integration.** The main thread keeps the brief, camera, material assets and
  integration; any assembly of more than about ten parts goes to a subagent, briefed with numbers: its pivot, the
  bounds it must fit, the asset names, the naming scheme, what it must not touch, one capture at most. Agents in one
  file share the editor selection: each selects by id right before acting.
- **Same report from every subagent**: decisions needed first, then hierarchy with pivots, world bounds per mesh,
  deviations from the brief, bridge behaviour worth noting. A threshold an agent loosened to pass goes in its
  decisions with the measured reason; a cause it did not measure is reported as a guess.
- **Subagents are the bill.** One narrow task per agent, about 60 calls; restart from a `STATE.md` rather than
  resuming a huge context; two or three agents at once at most. Find blocks with `grep -n` and read ranges, never a
  whole document. Images cost per read: contact sheets about 1600 px wide, each read once.
- **One session per request, once the scene is a live document.** Where the agent can start parallel sessions, give
  each user request (a prop, an effect, an optimisation pass, a widget) its own fresh session; the main thread keeps
  the brief and the integration. Save reference images to `refs/` first; each brief carries the live document's
  size, the local copy that equals it, the other writers, a free lab port, and what done means. Follow-ups go to the
  session that holds the context. Several writers on one document: `references/play-loop.md`, rule 9.
- **Settle a shared contract first.** A change everything reads (the track, the terrain, the units) runs alone and
  lands before module agents start; modules derive positions from it, never copy literals.
- **Check the layout offline before briefing**: each assembly's box against the others and every turned part's
  envelope. A swatch row (one sphere per material asset) judges every asset in the first capture; remove it after.
- **Plan the captures**: about 8 MCP captures per task. The capture's aspect is the user's editor panel, not the
  reference's: compare the vertical extent.

## 4. Quality bar

Score from captures at fixed views and a frozen time, each row out of 10 (with a target image, the judge loop
below scores focal point, light and materials):

| Item | 8 means |
|---|---|
| Focal point | the eye lands on the thesis in under a second |
| Light and tone | one coherent light, deep blacks without crushed detail, no clipped highlights |
| Materials | they hold up in the closest shot of the video |
| Life | motion explains or delights, nothing jitters or pops |
| Overlay | no layout or motion defect a design review would flag |
| Performance | the budget frame time holds at the hero shot |
| Depth and cinema | the shot reads like a film still, not an editor view |

**Cinematic bar**: the subject casts and receives a visible shadow and every prop touches its ground; the hero has
volume (cut-outs only for background); a 4x close-up of each region still finds a real part (screws, seams,
bevels), pipes end on a flange; depth of field focused on the measured subject distance; a chosen lens, gentle
camera life and a grade; a moving subject is sold (streaks, particles past the lens, parallax).

Ablate the doubtful layers only: turned off once, and gone if the score does not drop. Fix the lowest item first.
Ship at 8 or more everywhere, or say plainly which item falls short. A fix that hides or fakes something the user
may care about is flagged in the same turn, with its cost.

**Judge loop (with a target image).** Each round, `scripts/crop_vs.py <capture> <target> <round>.png` crops the
capture to the target's aspect and writes the side-by-side sheet; a fresh judge subagent gets
`references/dream-judge.md` with the target, crop, sheet, and the previous round's capture and verdict. It scores
composition, lighting, materials (0-3 each) and details (0-1) and lists every gap with a measured fix. Fix cheap
gaps (light, exposure, colour) in the main thread, shape rebuilds in subagents, one per assembly per round. Read
`references/refining.md` before each round. A long scene (a track, a world in sections) keeps one fixed shot list
captured every round, targets painted over our own frames, and one light and grade pass per round by the main
thread.

Exit rules: 8 or more and the frame time holds, show the capture beside the target and ask for more rounds. No
full point in 2 rounds, or the same gap named twice: stop tweaking, make one big change (camera, assets, lighting,
backdrop structure). The big change did not help: ask the user what is off.

## 5. Friction log and wrap up

Each time something takes more than one round trip, add one line to `LOG.md` at the moment it happens:

```
- [bridge|DSL|play|look|request|perf] asked: ... / happened: ... / fixed by: ... / lost: ~N min
- [pipeline] idea: ...
```

Wrap up: captures for the video (hero shot, closest shot, overlay; eye-level, sharp, in `captures/`); TEMP and
debug code removed; publishing or posting is the user's call. Then read the log back: a technique this scene taught
that the agent could not do alone is a candidate skill or a new line in `references/dsl-traps.md`.
