# Refining against a target: analyse before the round

A judge-loop round costs 3 to 6 minutes (rebuild, Play, captures, a judge). On one vehicle scene, 9 of 23 rounds
were spent on a cause that one measurement would have named; on another, a pair of plates took five rounds to find
an angle the target showed from the start. Before any round, go through this list. The measurements are small
scripts on the two images (a profile along a line, the median colour of a region, an outline overlay), or a frame
grabbed in Play.

## Read the reference

1. **A judge names a gap twice: measure it, do not build it.** Judges rank builds well and estimate sizes badly.
   Four rounds running they asked for a wheel lip of 10 % of the radius; a profile along the same line of the
   reference said 26 %, with a black ring inside it that the build lacked. Run the same two anatomical points on
   the reference and on the capture, compare the fractions, then decide.
2. **Before changing a shape, overlay the model's outline on the reference.** "Soft nose" and "hanging blade" both
   had a correct profile (within 2 cm): the faults were an open skin and a detail, not the stations. The overlay took
   one command and saved a full rebuild.
3. **When the overlay agrees, look in another projection.** If the side-view overlay already sits on the reference
   and the shape still reads wrong, the gap is in plan or section. Crop the reference's 3/4 view at 4x and name each
   flat facet and crease before changing a number: two rounds of rear-station tweaks changed nothing visible, and one
   zoom showed that the haunch folds into a rear facet.
4. **An angle in a 3/4 view: measure a ratio, not the angle.** For a flat part on a curved body (a plate, a lid, a
   fin), the visible top-face depth over its length, on the reference and on the capture, pins its tilt without a 3D
   fit (target 0.21, build 0.42 at 20 degrees, 0.10 at 5 degrees with a nose-up). Check its long edges against the body
   axis in the same crop: parallel or not tells a pitch from a roll.
5. **Parts that come in pairs are mirrored** unless the user says otherwise. A 3/4 view cannot tell "same direction"
   from "mirrored" for a few degrees of roll; five rounds were built one way and the user wanted the other. Ask once
   when the reference is ambiguous.

## Fit the camera before judging shapes

6. **Fit the camera from the reference's own numbers.** The near / far size ratio of two equal parts (two intakes, two
   wheels) gives the lens and distance; the width / height of a round opening's ellipse gives the yaw; the height
   offset between them gives the elevation. Raising the camera "to see the top better" (12 to 22 degrees) dropped the
   score a full point. Without a field-of-view control, dolly back and crop tighter: the near / far ratio follows the
   distance.

## Find the cause of a visual defect

7. **An artefact has an owner: find it before fixing it.** List offline which meshes have vertices in the region,
   then tint the candidates loud colours in one lab run. A fix on the guessed owner (wheel liners) changed nothing;
   the tint named the real one (the sill) in one run.
8. **A near-black face: class the faces by their normal from that camera, offline.** Up, down, side, back-facing,
   rendered from the lab camera's pose: black plate noses were plate undersides seen from a low camera, lit only by a
   custom shader's dim bounce term, not a flipped or missing face. Fix the shader's ambient or the pose, not the mesh.
9. **Something new is invisible: measure its background first.** A dark steering wheel on a dark door trim, dark
   seats on a dark cabin: the part was right and the contrast was 1:1. Check the tone behind it from the view that
   will show it before reworking the part.
10. **Sample colours before changing one.** Median of the same region (lit paint, a band, a plate) on the target and
    on the capture, as hex and lightness, before and after. A paint that already matched (#a65e37 vs #a6633a) was
    desaturated on a guess and became the round's regression.

## Run the round

11. **Order the round by cost.** Document-only changes (tones, shader numbers: one minimal edit) before geometry;
    batch every geometry change of a pack into one resend; for a few parts, use the emitter's partial rebuild (a
    packed pair cost 25 KB of pasted code per round, one wheel 9 KB). Never rebuild a pack whose only difference is
    its data line when that data is not read by its geometry: diff the recipes first.
12. **Predict the result of a rebuild and check the count.** Say the object and vertex counts you expect before the
    call (a profile point added on 4 wheels = +292 vertices): a pasted recipe that drifted shows at once.
13. **Give the judge crops, the one changed thing, and a regression question.** One fresh judge per round; when a
    verdict looks wrong, cut matching crops and decide on numbers, not by another opinion. Ask it for the measure that
    settles the part in question (a ratio on both images), not only a yes or no.
14. **Leave the user's Play as you found it.** A probe that changes what they see (auto-rotate, a loud tint, orbit
    off) is announced in one line before the edit and removed in the same turn.
