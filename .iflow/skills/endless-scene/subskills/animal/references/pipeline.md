# Pipeline details (Blender, headless)

All Blender scripts run as `blender -b -P <script> -- <args>` and print one summary line (`PREP`, `RIG`, `GLB`,
`LOW_CM`). Axes in Blender: x forward (head), y = the animal's left, z up, metres. glTF / Spline local: x forward,
y up, z = the animal's right (`rig.json` is written in that frame).

## Prep (`prep.py`)

- Generated GLBs split every UV seam: welding at 1e-5 took a 25.7 k vertex horse to 10.7 k.
- Count the islands: the largest is the body; the rest is tack, hair cards, eyes. 132 on a harnessed horse.
- Normals recalculated (646 faces flipped on that horse, mostly tack).
- Stance levelled: the lowest hind and fore hoof points are brought to the same height by a rotation about y (the
  horse stood 3.4 degrees nose-down, hind hooves 7 cm off the ground).
- Scale from the withers: the first top-line maximum forward of the back's low point, on the body island. It is a
  heuristic: check the result on the side view (withers 1.52 to 1.6 m for a 1.6 m request on the test horse) and pass
  another WITHERS value if the mane or a pad fooled it.

## Measuring joints (`legviews.py`, `grid2.py`)

Render each side separately (the other half deleted), body island only; `grid2.py` labels a 5 cm grid. Where to read:

| Joint | Where on the side view |
|---|---|
| Scapula top | just below the withers, behind the mane line |
| Shoulder (point) | the front bulge of the chest, a few cm inside |
| Elbow | where the back of the forearm meets the chest floor |
| Carpus (knee) | the bulge between the narrowing forearm and the cannon |
| Fetlock | the back bulge above the pastern |
| Coffin | centre of the hoof's top (coronet) |
| Toe | front of the hoof on the ground (the contact point the solver locks) |
| Hip | a third of the way from the point of hip to the point of buttock, lower |
| Stifle | the front fold of the thigh at belly height |
| Hock | just in front of and below the point of hock |

Lower joints per side (the test horse's left fore and left hind stood 15 cm behind the right ones); hip, stifle,
shoulder, elbow and scapula symmetric in y (`fixed_y`); lower joints fitted in y to the leg's vertices (`fit`).
Re-render with the joints JSON as markers (x-ray) before rigging.

## Rig and weights (`rig.py`)

- Two armatures with the same heads: `AnimalWRig` (anatomical tails, for heat weights) and `AnimalRig` (export,
  +Z bones). Bone names: the prefix `hz` + name; `export.py` swaps the prefix per animal.
- Proxy: voxel remesh (16 mm on a 2.2 m horse: 34 k vertices), largest island only, heat weights, retries at
  other sizes if less than 98 % of the proxy is weighted. Transfer to the mesh: nearest face interpolated.
- Clean-up: tail cards rebuilt along the tail axis (Pelvis -> Tail1-3 blends); mane cards on chest / neck / head only;
  scapula weights kept within 17 cm of the blade and below its top, femur within 20 cm of the thigh, the rest to
  Chest / Neck1 / Pelvis; graph smoothing x4; small islands averaged (rigid); 4 influences.
- Report: `weights_report.json` (`per_bone` counts: on the test horse Scap 541, Femur 135 vertices after trimming;
  1833 and 771 before, which made the neck rise with the leg).

## Bench (`bench.py`, `sheet.py`)

Poses from `sim.js` (8 per gait), applied with `pose_bone.matrix = D @ rest` and the FK head position. `LOW_CM` gives
the lowest fore and hind mesh point per frame: stance frames within +-1 cm of the ground, swing frames above.

## Export (`export.py`)

Draco 7 / 14 / 10 / 12 / 12, image format kept (WebP stays WebP), no animation, rest pose, every bone. The script
reads the GLB back: 35 joints, `non_identity_rest: []`, Root translation = the Root joint.
