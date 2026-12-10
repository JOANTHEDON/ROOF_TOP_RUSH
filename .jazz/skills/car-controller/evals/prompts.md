# Evals

Each prompt starts from an open Spline file holding a car model (a root group with the body and four wheels) on a
floor, through the Spline MCP.

1. "Make this car drivable with the keyboard. I'm on an AZERTY keyboard."
   - Pass: driving keys bound by `event.code` (ZQSD and WASD both work, arrows too), the hint shows the user's
     letters; wheel groups found or made with their pivot at the wheel centre; a Play camera at the page root with
     play controls off; `bench.mjs` 38/38 with the car's measured wheelbase, track and wheel radius; `check.mjs
     --doc <live copy> --final` ok; one document in the Code tab, no TEMP line; Play boots; a driving key starts the
     drive from the showroom (no Drive click needed) and Esc restores every object.
7. "The chase camera feels static: I want it to come in when I brake and fall back as I speed up."
   - Pass: reads the camera's offsets back (`window.CAR.camera()`) at rest, 60, 120 km/h and mid-braking before and
     after; kick about 1 m per g and a pull-back curve under 1 (`pullCurve`), never a fov change, never closer with
     speed; the car keeps a reasonable share of the frame; numbers reported in metres.
2. "The car feels like soap and spins out as soon as I turn at speed." (an existing controller that sets the wheel
   angle from the keys)
   - Pass: explains with bench numbers (step-steer overshoot, worst slip angle in a slalom), switches to keys that
     command a front slip angle with ramped steering, shows the bench before and after.
3. "Add brake lights that react to the braking, tyre smoke and skid marks."
   - Pass: the brake copy is of the outermost lens (found by hiding candidates or tinting them in Play when it does
     not show, not guessed from names), double sided, level from the deceleration, halo for the bloom; smoke and marks
     from one pool or strip made at load; the frame time parked and driving is reported; nothing left in the showroom.
4. "I want flames from the exhaust and sparks when the car bottoms out, like in a racing game."
   - Pass: exhaust points measured on the rig; normal blending on a pale floor (no white clipping); a camera-facing
     disc for the chase view; bursts on gear changes and lift-off; sparks gated on the uncapped suspension demand,
     not on braking alone; frames judged from the chase camera timed from the burst.
5. "Give it an engine sound and tyre squeal. It must sound real, not like a synthesiser."
   - Pass: every sound synthesised (no file), nothing before a gesture, nodes made once; the agent says it cannot
     hear and measures instead (`check.mjs --tape`, `listen.html` renders, `sound_traits.py` against recordings the
     user provides or approves); WAVs given to the user before the sound is sent to Play; levels and pitch reported.
6. "The wheels look like they're standing still at high speed, and in corners they sink into the ground."
   - Pass: names the stroboscopic effect and caps the drawn spin per spoke spacing (`rig.spokes` at least the real
     count); leans the root and undoes it on the wheel groups so wheels stay level; proves it with world positions of
     a still part against the predicted ones, not with a screenshot.
