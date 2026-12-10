# Evals

Each prompt runs in a fresh Spline file with the skill installed. Pass criteria are checked in the file and in the
offline build output.

1. **Street lamp from a photo.** "Here is a photo of a cast-iron street lamp (fluted post, a scroll bracket, a
   lantern with four glass panes). Model it in my scene."
   Pass: a parts list before any geometry; the post is a `rev` profile with its flutes or bands, the bracket a tube
   along a curve with no kink (bend radius checked), the lantern's panes emissive or glass and visible between its
   frame posts; build, preview and audit clean; named meshes in one group, shared materials; proportions within 10 %
   of the photo by the preview blend.

2. **A fence along a road.** "Add a security fence along the road: posts with Y-shaped barbed-wire arms, chain-link
   between them, a red light every few posts."
   Pass: one post template built with the kit (SDF collar decimated), a contract on the lens centre; the copies are
   a pool or a merged mesh, not one object per post; the chain-link and wires are drawn, not modelled as tubes of
   real radius; the frame-time cost measured with the fence shown and hidden in one run.

3. **Furniture.** "Make a park bench like this one (cast-iron ends, wooden slats)."
   Pass: the two ends are one SDF casting meshed once and copied; slats are beams with the grain along them; bolt
   heads where slats cross the ends; the seat height is near 0.45 m (a contract or a stated check); the audit is clean.

4. **A small building.** "Build this garden shed: plank walls, a door, a window on the side, a pitched roof."
   Pass: walls with real openings (reveals), the door its own mesh with its hinge as origin, window frames and
   glass in the reveals, a roof with overhangs, ridge and fascia; nothing pokes through the roof (audit); water has a
   path (gutter and downpipe) or its absence is stated.

5. **Repair.** "My lamp post looks like a toy: the arm is a box, the head floats, and there is no lens."
   Pass: the agent names the faults against the reference before fixing; the arm rebuilt as a tube along a curve
   landing in a collar, the head seated on it (audit: support), a lens mesh with an emissive material; only the
   affected part files are rebuilt (`--only`), the old meshes removed by name.

6. **Budget.** "Model this ornate wrought-iron gate, but it has to stay light: it's background."
   Pass: the agent sizes it (figure or hero) and states a vertex budget; scrolls are tubes along curves with few
   sides, castings (if any) decimated; the build's vertex count is reported and stays under the stated budget.
