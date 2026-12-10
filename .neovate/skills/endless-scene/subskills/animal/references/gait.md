# The gait solver (`gait.js`, settings `gaits.js`)

Pure maths, no Spline: the same file runs in Node (`sim.js`, `reach.js`, `test_driver.js`) and in the document.

## Clock and hooves

- `phase` advances at the cadence f (Hz), which rises with speed inside a gait (`f0`..`f1` between `vFrom`..`vTo`);
  stride S = v / f. A hoof's own phase is `p = frac(phase - off[leg])`: on the ground while p < beta (duty factor).
- beta shortens when beta x S would exceed the stance the legs reach (`CAL.stMax`, 70 % of the reachable range found
  by scanning the rig at load).
- Touchdown: the hoof locks at the world point `neutral + beta S / 2` ahead (in the animal's frame at that moment).
  Stance: it stays there; the IK reaches it. Lift: once p >= beta (not "crossed this frame"). Swing: from the lift
  point (in the animal's frame) to the predicted landing, ending exactly when the clock reaches touchdown.
- Forced lifts (counted in `stats.forced`): a hoof left behind, dragged sideways more than 13 cm, or left ahead
  (braking). Settle: below 0.12 m/s, after 0.35 s, one hoof at a time steps back under the body.
- Gait choice by speed with 0.25 m/s hysteresis; scalar parameters blend over about 0.2 s; each gait's heave, pitch
  and nod are computed with its own bob count and the results blended; leg offsets move to the new gait's along the
  shortest way round the cycle (0.3 s).

## Legs

- Fore: scapula turns about its top by 0.55 x the leg's swing (up to 22 degrees), more in stance when the fetlock is
  out of reach (bisection toward lining the blade up with the hoof); shoulder -> elbow -> fetlock is a two-bone chain
  whose lower bone is forearm + cannon, the carpus locked at its rest bend in stance and folding up to `carpus`
  degrees in the swing.
- Hind: pantograph. The cannon keeps its rest angle to the femur, so hip -> fetlock = (femur + cannon as one virtual
  bone, length |lf + lc e^(i d0)|) + tibia, a two-bone chain bending forward.
- Pastern and hoof from the hoof pitch: flat in stance, heel lifting about the toe at breakover, folded in the swing
  (`hoofFlex`); the fetlock sinks under load (`drop`).
- Trunk: heave, pitch and neck nod per gait, phased low while loaded; the trunk lowers (up to 9 cm, same frame,
  iterated) if a stance leg is still out of reach.

## Tail

Each tail segment's angle from hanging (pelvis frame) goes from its rest angle to 55 deg (root) .. 85 deg (tip) as
the airflow factor wind = v^2 / (v^2 + 36) grows (0.3 at a 3.9 m/s trot, 0.69 at 9 m/s), plus the gait's carry
(`tailLift`, mostly at the root). That slow part lags (0.06 s at the root, +0.05 s per segment). A flutter wave runs
down the tail on top, not lagged: 1.2 + 3.3 x wind Hz, vertical (4 + 12 u) x wind deg, sideways (5 + 20 u) x wind deg
(u = 0 at the root, 1 at the tip), plus the gait's slow sway (`tail`).

## Settings that matter (horse, 1.6 m at the withers)

| Gait | from (m/s) | cadence (Hz) | beta | landings (LH, LF, RH, RF) |
|---|---|---|---|---|
| walk | 0 | 0.75-0.95 | 0.64 | 0, 0.25, 0.5, 0.75 (lateral four-beat) |
| trot | 2.1 | 1.30-1.50 | 0.42 | 0, 0.53, 0.5, 0.03 (diagonal pairs) |
| gallop | 5.6 | 1.75-2.15 | 0.30 | 0, 0.40, 0.11, 0.50 (transverse, right lead) |

Measured in Play on the test horse: walk 1.45 m/s, 0.87 Hz, stride 1.67 m; trot 3.86 m/s, 1.41 Hz, stride 2.73 m.
For another animal keep the rig layout and scale cadences by about sqrt(1.5 / leg length in m); a ladder of
speeds for a pony: walk to 1.6, trot to 4.5.

## What went wrong first (each was measured, then fixed)

| Symptom | Cause |
|---|---|
| fore hooves slid 86 mm at the gallop | the scapula only half-followed the leg: reach 0.5 m; now it turns further (1.2 m) |
| slip at the end of each stance | heave and pitch phased against the stances |
| 37 of 174 steps forced, legs out of step | "crossed this frame" lift test + fixed swing length |
| hind hoof dragged far behind at speed | swing start kept in the world instead of the animal's frame |
| 23 cm slip in turns on a pole | the body carried sideways; no side-step rule |
| tail end swinging 0.5 m forward under the horse at the gallop; 3 bones too few to wave | the tail 'lift' rotated the wrong way (+ angle about z turns a hanging bone forward); now 6 bones driven by the airflow, the flutter added after the lag |
| trunk and head shaking at every trot <-> gallop change (96-118 mm, 11-18 degrees per frame) | bob counts (2 -> 1) blended and multiplied by the cumulative phase; offsets blended as a circular mean of nearly opposite values |
