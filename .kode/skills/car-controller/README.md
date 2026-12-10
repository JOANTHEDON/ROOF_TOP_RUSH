# Turn a 3D car model into a car you can drive

An agent skill for Claude Code, Codex, Cursor and Gemini CLI that does 3D design and 3D animation in
[Spline](https://spline.design/?utm_source=github&utm_medium=readme&utm_campaign=car-controller): point it at any car
model in your scene and it makes it drivable with the keyboard (WASD, ZQSD or the arrows), with the handling, the
camera, the effects and the sound of a racing game, all in one editable document in the file's Code tab.

![Hard braking: the tail lamps bloom, sparks fly where the nose meets the road, speed lines at the edges](examples/chase-hard-braking.jpg)

![A gear change at full power: the exhaust throws a fireball](examples/chase-shift-fireball.jpg)

```bash
npx skills add josazar/skill-endless-scene
```

Or copy the `car-controller` folder into the folder your agent loads skills from. It needs Node 18+ and the Spline
MCP; Python 3 with NumPy and SciPy only for the optional sound analysis.

## What it does

- **Drives like a game, not like soap**: a tyre model with slip angles, load transfer and a friction circle, keys that
  ask for a front slip angle so two-state keys stay drivable, an automatic gearbox, traction and stability control
  that step aside for a held drift, and a handbrake turn. Tuned offline on a bench of 38 manoeuvres before it ever
  reaches the scene.
- **Moves the real model**: the body rolls, dives and squats, the wheels steer and spin (never seeming to stand still
  or run backwards), the calipers stay put, and Esc puts every object back. Nothing in your file is rebuilt.
- **A chase camera** that pulls back as you gain speed, comes in when you brake, leans into corners and shows a drift
  sideways. A driving key starts the drive from the showroom, like the Drive button.
- **Effects**: brake lights that get brighter the harder you brake and bloom, tyre marks, speed lines, tyre smoke,
  dust, sparks where the body scrapes the road, and exhaust flames with fireballs on gear changes and lift-off.
- **Sound, all synthesised in the page**: an engine built from a ladder of seamless loops rendered by an engine
  model, gear changes, tyre squeal, road roar, brakes, scraping, exhaust pops and wind. No audio file.
- **Checked offline**: a stand-in of your scene drives a scripted lap and proves every frame (wheels on the ground,
  body within its travel, every effect and sound at the right moment, everything restored), and 27 deliberate bugs
  must each make it fail.

![Cornering at 1.2 g: sparks from the outside rear wheel](examples/chase-corner-sparks.jpg)

## Measured on the example (a 1,320 kg GT, 550 meshes)

- 0-100 km/h in 3.6 s, 100-0 in 31 to 33 m, 1.2 g on the skidpad, a drift held at 30 degrees with opposite lock.
- 12 to 13 ms a frame at 190 km/h with every effect on (9 ms parked).
- The engine's rendered pitch within 5 % of the firing rate at every rev tested; the mix peaks at -5 dBFS.

## Keywords

3d design, 3d animation, drivable car, car controller, driving game, racing game, WASD controls, ZQSD, drift,
handbrake turn, chase camera, brake lights, skid marks, tyre smoke, sparks, exhaust flames, backfire, engine sound,
procedural audio, Web Audio, Spline MCP, HTML content.
