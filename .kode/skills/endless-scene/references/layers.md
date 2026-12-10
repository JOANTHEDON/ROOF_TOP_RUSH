# Planning the three speeds

An endless shot reads as fast when its layers move at clearly different rates. Plan them from the camera before
building anything.

## Apparent speed of a layer

A point at distance `d` from a camera travelling at `v` crosses the view at about `focal_px * v / d` pixels per
second (side-on), where `focal_px = (H / 2) / tan(vfov / 2)`. Its own depth `D` shows as
`focal_px * travel * (1/d - 1/(d + D))` pixels over the shot.

| Layer | Typical distance | What it is | How it moves |
|---|---|---|---|
| Near | under ~15 m | dashes, posts, kerbs, tufts, shadows, flowers at the verge | on pool pieces; the fastest rhythm on screen |
| Mid | ~15 to ~150 m | frontages, banks, bridges, trees, a cliff | on pool pieces (bigger), or a still landmark far down the road |
| Far | beyond the fog's middle | skyline, ranges, sky, moon | cards: heading and a bounded drift only ([horizon](../subskills/horizon/SUBSKILL.md)) |

Rules of thumb:

- Under ~2 px of own depth over the shot: a flat card is enough. Under ~20 px: a few stacked cards or a shallow strip.
  Above: real geometry.
- The near layer needs something every few metres, or the speed disappears whatever the km/h.
- Keep one legible landmark in the far layer: the eye uses it as the still reference that makes the rest feel fast.

## The pool and the fog

- Pool length = `pieces x piece length`. Pieces behind the camera: at least one, so nothing pops in the corners.
- Visible front of the pool = `(pieces - behind - 1) x length - clearance - camera offset - camera push`. The fog's far
  distance must stay under it: a piece re-entering in front of the fog shows as a pop.
- On a bending road, check the outer shoulder at the largest steering: it sees farther than the straight view.

## The camera first

Fix the shot camera (position, aim, field of view, aspect ratio) before sizing anything: card widths, fog and pool
length all derive from it. To match a reference image, solve the camera from 3 or 4 landmarks (their height as a
fraction of the frame) with a small brute-force fit rather than by eye.
