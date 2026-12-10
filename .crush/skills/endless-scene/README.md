# Turn an empty 3D scene into an endless cinematic ride

A 3D design and 3D animation skill for Claude Code, Codex and Gemini CLI (any agent that reads `SKILL.md`).

![Endless Road: a brushed-steel GT sliding through a bend of an endless garden boulevard at 117 km/h, with speed lines, built from code](examples/gt-endless-boulevard.jpg)

The camera and the hero stay put while the world loops past them: the near ground strobes by, the middle distance
sweeps across, and a painted horizon barely moves. The agent builds it all from code and image sprites, and the
result is an editable 3D file you can open, rework by hand and publish as a 3D website.

One `scene.json` describes the shot (a speed table, the camera, the fog, then the parts you want); a composer checks
every number and writes the `run_code` recipes and one scene document driven by a single clock. "Scripts checked
offline" means every recipe and the document run against stand-ins of the editor before anything is sent; the
look itself is still judged in the live preview.

| Sub-skill | Builds | State |
|---|---|---|
| [road](subskills/road/SUBSKILL.md) | an endless street or highway under a parked car, straight or with S-bends, with a vehicle anchor | verified in Play |
| [vehicle](subskills/vehicle/SUBSKILL.md) | a procedural car from a reference sheet, with brushed-metal, glass and LED shaders, or a carriage, cart or wagon built part by part, on the road | car verified; carriage verified on the road in Play; car on the road: early |
| [animal](subskills/animal/SUBSKILL.md) | a horse or any four-legged GLB rigged in Blender, walking, trotting and galloping at the ride's speed, hooves locked on the ground | rig and gait verified in Play; on the treadmill: early |
| [ride](subskills/ride/SUBSKILL.md) | a treadmill landscape for a rider or runner: path, scrolling banks, dressing, a speed table | method verified; scripts checked offline |
| [horizon](subskills/horizon/SUBSKILL.md) | skylines, ranges and skies as textured cards that turn with the road | method verified; scripts checked offline |
| [sprites](subskills/sprites/SUBSKILL.md) | 2.5D cut-out characters, trees and props from generated images, keyed and laid out by script | method verified; scripts checked offline |
| [speed-fx](subskills/speed-fx/SUBSKILL.md) | speed lines, camera push, rush pose and cuts, film grain | method verified; scripts checked offline |

<table>
<tr>
<td width="50%"><img src="examples/gt-reference-sheet.jpg" alt="A turnaround sheet of a brushed-titanium neo-retro grand tourer: side view on top, front and rear three-quarter views below"></td>
<td><b>A procedural car from one image.</b> The <a href="subskills/vehicle/SUBSKILL.md">vehicle</a> sub-skill reads a turnaround sheet like this one, fits hard points in metres and a station table to it, and builds the car as about 140 editable custom meshes with brushed-metal, glass and LED-lamp shaders. This sheet is the one the GT below was built from.<br><br><b>Prompt for the sheet</b> (any image generator): <i>"A real-time 3D render, like a screenshot from a modern game engine, of an original neo-retro grand tourer that mixes 1980s wedge design with cyberpunk lighting, about 4.6 m long and 1.2 m tall: a long bonnet, a cab-rearward fastback, crisp edges softened by small radii, brushed titanium paint, a thin full-width light bar at each end (white front, red rear) set in a black recessed band, a glazed glass canopy in a thick black surround, partial rear wheel spats leaving the bottom of the tyre visible, deep-dish wheels. Layout: a turnaround sheet of the same car on a plain light grey studio floor with soft shadows: top row a pure orthographic side view (left side, nose to the right), bottom row a front three-quarter view and a rear three-quarter view. No text, no logos, no background scenery."</i><br><br><b>Prompt for the agent:</b> <i>"Build this car from the attached sheet as a procedural vehicle: 4.6 m long, 1.2 m tall, brushed titanium, glass canopy, partial rear spats, deep-dish wheels, light bars front and rear. Judge it in a studio first, then put it on an endless boulevard."</i></td>
</tr>
<tr>
<td width="50%"><img src="examples/gt-boulevard-bend.jpg" alt="A brushed-steel GT taking a bend on an endless boulevard past glass greenhouses and amber billboards, with speed lines and grain"></td>
<td><b>An endless boulevard.</b> A procedural GT takes the bends of a garden metropolis. The road sections recycle out of sight, the greenhouses and billboards sweep past, the towers barely move, and speed lines build with the speed. The demo the road sub-skill was drawn from, with the car of the vehicle sub-skill, captured in the live preview.<br><br><b>Prompt:</b> <i>"Build an endless boulevard through a sunlit garden metropolis: a low retro-futurist GT in brushed steel with a full-width red light bar, seen from a low chase camera behind it and to the left, the car on the right of the frame and the road vanishing on the left. Gentle S-bends, glass greenhouses on terraces, amber billboards, bollards and lane markings at the verge, towers and skybridges far away in the haze. Add speed lines and a slow camera push, and make it feel fast."</i></td>
</tr>
<tr>
<td width="50%"><img src="examples/ride-windmill.jpg" alt="A felt cyclist with a lantern riding an endless knitted path toward a glowing windmill at night, speed lines at the rush"></td>
<td><b>An endless ride.</b> A cut-out rider made of sprites pedals down a treadmill path. The knitted banks recycle under the fog, the windmill stays put, and speed lines come in with every rush. The demo the ride, sprites, horizon and speed-fx sub-skills were drawn from, captured in the live preview.<br><br><b>Prompt:</b> <i>"Build an endless ride: a cyclist on a winding path through soft hills toward a windmill at dusk, chase camera, and make it feel fast."</i></td>
</tr>
<tr>
<td width="50%"><img src="examples/stagecoach-cliff-road.jpg" alt="A black-and-gold stagecoach with lit lanterns and a horse team racing along a cliff-top road at sunset, a dry-stone wall and flowering grass on the left, the sea and a tidal abbey on the horizon"></td>
<td><b>A stagecoach on an endless cliff road.</b> Three sub-skills in one scene. The <a href="subskills/road/SUBSKILL.md">road</a>: its sections are parked once and the shader slides them past the coach, which never moves. The <a href="subskills/vehicle/SUBSKILL.md">vehicle</a>: the coach is built part by part with its parts kit (133 editable meshes, spoked wheels, springs, lanterns, luggage), fitted to the reference offline. The <a href="subskills/animal/SUBSKILL.md">animal</a>: the pair gallops with the coach's speed. Shadows of the coach and the hooves are painted on the road, the low sun is mirrored in the lacquer, and a judge agent compared every render with the target image. 12 to 13 ms a frame, measured in the live preview.<br><br><b>Prompt:</b> <i>"Here is my target image: a black-and-gold stagecoach racing along a cliff road at sunset, the sea below and an abbey on the horizon. Make it an endless scene: a coastal road that never ends between a dry-stone wall and flowering grass, a procedural coach with lit lanterns and luggage on the roof, two horses that trot and gallop with its speed, and a low sun the lacquer reflects. Keep comparing each render with the target until it holds up."</i></td>
</tr>
<tr>
<td width="50%"><img src="examples/horse-team-play.jpg" alt="Four frames of a harnessed pair of draught horses pulling a lantern-lit coach at dusk: walk, trot and two moments of the gallop"></td>
<td><b>A horse team from a static GLB.</b> The <a href="subskills/animal/SUBSKILL.md">animal</a> sub-skill took a generated horse with no skeleton (made from <a href="examples/horse-reference-views.webp">four reference views</a>), rigged it in Blender with 35 bones, and drives its walk, trot and gallop from the scene's document: each hoof stays locked on the ground while it bears weight, the legs reach it by inverse kinematics, and the gait changes with the coach's speed. Hoof slip measured in the live preview: 0.0 mm, with no frame-time cost for the pair.<br><br><b>Prompt:</b> <i>"Here is a horse GLB. Rig it, make a pair, and hitch them to my coach: they walk, trot and gallop with its speed, turn with the front axle, and kick up dust."</i></td>
</tr>
</table>

## Install

```sh
npx skills add josazar/skill-endless-scene
```

Or copy this folder into your agent's skills folder: `~/.claude/skills/` (Claude Code), `~/.codex/skills/` (Codex),
`~/.gemini/skills/` (Gemini CLI). Then connect the Spline MCP and open a 3D file. The checks need Node.js 18+.

[How it works](SKILL.md) · [Open Spline](https://spline.design/?utm_source=github&utm_medium=readme&utm_campaign=endless-scene)

MIT licensed. See [LICENSE](LICENSE).
