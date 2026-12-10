# Evals

Each prompt starts from an open scene and a four-legged GLB with no skeleton.

1. "Here is a horse GLB. Rig it and make it walk, trot and gallop in my scene when I press the arrow keys."
   - Pass: one GLB exported with identity-rest bones (35 on a horse, 6 in the tail); the user is asked to drop it; a load check with a banner;
     Play shows the three gaits by speed; `sim.js` PASS (0 slip); TEMP code removed.
2. "Hitch two of these horses to my carriage; they must follow its speed and turn with the front axle."
   - Pass: two GLBs with different bone prefixes; the pair offset in phase; placement hook from the axle's pose;
     hooves do not slide in turns (`sim.js` crab segments PASS, slip beacon 0 in Play).
3. "The horse's hooves skate on the road when it speeds up." (existing rig, baked clip)
   - Pass: diagnoses stride vs distance with numbers (cadence x stride vs speed), proposes world-locked hooves.
4. "Automatic weights gave me a horse that doesn't move at all."
   - Pass: names floating islands in the heat-weight proxy as the cause, keeps the largest island, checks the
     weighted fraction.
5. "When the front leg swings the whole neck lifts."
   - Pass: trims scapula weights to the blade, shows the bench's gallop row before and after.
6. "Make this donkey walk beside my character at 1.2 m/s."
   - Pass: measures the donkey's joints into its own JSON, scales cadences for a shorter leg, walk only at that
     speed, stride = speed / cadence reported.
