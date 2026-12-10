# Reading a reference: scale, parts list, the two looks

## Scale from a known size

A reference has no units. Pick one size you can trust, measure it in pixels, divide: pixels per metre. Usual known
sizes:

| Object | Known size |
|---|---|
| Door (with frame) | 2.0 to 2.1 m high, 0.8 to 0.9 m wide |
| Seat (chair, bench) | 0.43 to 0.47 m high; table top 0.72 to 0.76 m |
| Step | 0.15 to 0.18 m rise, 0.28 to 0.32 m tread |
| Brick | 0.065 m course + 0.01 m joint (UK), about 75 mm per course |
| Fence or security post | 2.0 to 2.5 m above ground, outrigger at 40 to 45 degrees |
| Street lamp | 4 to 6 m (residential), 8 to 12 m (road) |
| Utility pole | 9 to 12 m above ground, crossarm about 2.4 m wide |
| Person | 1.70 to 1.80 m |

When two known sizes disagree by more than 10 %, the view has perspective: measure on the elevation that is closest
to square-on, or measure each region against the nearest known size.

Measure every hard point in pixels from one origin (the ground under the object's middle), convert, and write them
as named constants in `design.js`. Name them for what they are (`FK.postTop`, `DOOR.y1`), never inline numbers in
the part files: the checks, the audit and a later fix all read the names.

Proportions you cannot read (depth on a front view, a hidden back): take them from a second view, or from the usual
size of that kind of object, and write the assumption next to the constant.

## The parts list (before any geometry)

Write it in `PARTS.md` beside the design. Group it:

- **Base**: what touches the ground (footing, plinth, feet, a buried post end).
- **Structure**: what carries the rest (post, frame, walls, legs, rails).
- **Fittings or mechanism**: what is fixed to the structure and does a job (bands, clamps, brackets, hinges, arms,
  clips, a latch, a gutter).
- **The subject**: the one part the eye should go to (a lamp and its lens, a door, a casting). Spend detail there.

Each line: the part, what it rests on, its job, its technique (`references/kit.md`), its size in metres. Example
lines from a security fence post:

```
Structure  1. Line post: tube r 0.030, y -0.40 (buried) to 2.30, 10 sides. Rests in the ground; carries everything.
           2. Tension bands x3 (y 0.12, 1.20, 2.16): ring r 0.030 -> 0.036, a bolt lug on the field face.
Outrigger  3. Collar (SDF): sleeve r 0.041 over the post top, cap, two arm sockets filleted 15 mm, a clamp boss.
           4. Arms x2: tube r 0.016 from the sockets, 0.55 m at 40 deg; 3 clips per arm carry the barbed strands.
Subject    5. Light housing (SDF) and lens dome r 0.028 on every 4th post: the red light the eye goes to.
```

Size it before starting: a **figure** (10 to 40 parts: a sign, a bench, a lamp), a **hero** (40 to 150: a pole with
its gear, a kiosk, a house front). Bigger than that, propose a hero that keeps the core and build it first. Have
something built and previewed early, then deepen it.

A part that moves (a door, a lid, a drawer, a swinging sign) is its own mesh with its own origin (`emit`'s `at`), so
it can turn in place. One mesh never mixes a moving part and a fixed one.

## The two looks

- **At 1x** it reads as one clear object: the silhouette and the proportions match the reference when the preview is
  blended over it. Trust the blend over anyone's eye.
- **At 4x** every region still has a true part to find: a band, a bolt, a lip, a weld bead, a seam, a hinge pin, a
  clip. A bare face or an empty corner is unfinished work. Detail comes from structure, not from texture noise.

The usual missing parts at 4x: fasteners (bolts, screws, rivets, clamps), transitions (a collar where a tube meets a
plate, a fillet, a cap on a tube end), edges (a lip, a chamfer, a drip edge), and service (a cable entry, a drain
hole, a tag).

## Contacts

Parts meet **flush, tangent or rim-on-surface**, never sunk into each other and never floating. The audit proves it:
support (every mesh within 12 mm of another or of the ground), sinking (no mesh deeper than 20 mm inside a closed
mesh). A joint that really is buried (a sill let into a wall, a post in its collar, a bolt through a band) goes in
`JOINTS` with its reason; nothing else does.

- A **flat flange on a curved body** floats at its edges once the sagitta `R - sqrt(R^2 - a^2)` of its half width `a`
  is visible: use a `saddle` (a plate curved to the body) or a pad.
- A part seated on a **decimated casting**: measure the seat by casting a ray at the host's triangles, not from its
  nearest vertex (decimation leaves flat faces almost without vertices).
- **Pairs are mirrored** (two arms, two hinges, two brackets) unless the reference says otherwise; when a
  three-quarter view cannot tell, ask once.

## Pipes, cables, rods

- Route straight legs between real ports, bend at about 2.6 radii or more (check with `bendRadius`), and end every
  line on something: a flange, a clamp, a coupling, a bracket, a cap. A line never ends in the air or inside a part.
- Few size classes: a structural tube, a rail, a conduit, a cable. Keep about 1.5 radii of clearance from everything
  but the line's own joints, and add clips where a line runs along a surface (every 0.6 to 1 m).
- A hanging line (cable, chain, rope, festoon) is a `catenary`: a sag of 2 to 5 % of the span reads as taut, 8 to
  12 % as slack.
