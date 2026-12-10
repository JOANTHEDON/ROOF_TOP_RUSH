# Meadow design reference

The why behind every setting in `meadow-document.html`. Read the section you need; SKILL.md links here.

## The design

### Plants keep their place in the world while the window follows the viewer
Each plant has a home in a square tile, `hash(id) * TILE`, repeated across the whole world. The shader keeps the copy
nearest a moving centre:

    rel  = (fract((home - centre) / TILE + 0.5) - 0.5) * TILE
    root = centre + rel

So the same vertices are reused everywhere, yet a plant never slides: it only appears at the window's rim and
disappears at the opposite one. Plants shrink to nothing over the outer part of the window (`edge`), so the rim is
never seen. The window is a rounded square (the 4-norm, `pow(x^4 + z^4, 0.25) / half`): a round window leaves a
quarter of the vertices folded away in the square's corners.

### What grows where: functions, not textures
The ground and the meadow are functions of world xz, evaluated in the shaders: `meadowHill` (the height),
`meadowLaneDist` (the distance to the mown path) and `meadowGroundAt` (height, density, normal). Nothing is baked,
so the world has no edge and nothing needs rebuilding when a setting changes.

- **One source, two backends.** `meadowHill` and `meadowLaneDist` are written with node-style methods
  (`x.mul(0.00042).add(0.7).sin()`). Called with TSL nodes they build the shader; called with `meadowNum(x)` wrappers
  they run in JS (the mesh builder, the camera's ground clearance, the checks). The two can never drift apart.
- The path distance avoids `atan`: the angle's sine and cosine come from x / r and z / r, and multiple-angle formulas
  give R(θ) and R'(θ). The first-order distance |r - R| / sqrt(1 + (R'/r)^2) is exact on the path and within ~15 %
  at the meadow's edge (the edge then wobbles a little, which reads as natural). The offline check measures it.
- Anything that must stay clear (a building, a pond, a road) multiplies into the density, in `meadowDensity` (JS)
  and `meadowGroundAt` (TSL), with a margin wider than a tall grass's lean.
- The ground also carries the meadow: its material leans toward a lighter "unmown" tint by the density, so the meadow
  reads on past the last plant drawn.
- A ground that is not a formula (a sculpted or imported mesh) needs its height in a texture instead; keep the
  texture's height read exactly as the shader reads it, and check it against the mesh.

### Infinite or bounded world (`MEADOW_WORLD.infinite`)
- **Infinite**, the default for a new, empty scene. The ground mesh follows the camera: its grid is shifted by whole
  cells (`floor(origin / step) * step`), so every vertex stays on the same world lattice and the ground never swims,
  and its height is evaluated in the shader. A **floating origin** keeps the camera near the scene origin: every
  material places its vertices at `world - origin`, with `origin` the orbit target (or the walker), and the camera is
  written at `eye - origin`. The sun, which aims at the scene origin, then always lights and shadows the view, and
  float precision stays high however far the viewer goes. TAA sees `world - originPrev` as the previous position
  (`tslPlaced`), so a moving origin does not ghost.
- **The origin must not slide.** The sun's shadow map is fixed to the scene origin; a world sliding under it, even by
  a fraction of a texel (`size / resolution`, 4.4 units here), makes every shadow thinner than a texel (all of the
  grass's) flicker from frame to frame while the camera moves (seen in a recording: between two frames whole shadow
  blobs changed with the grass barely moving). So the origin stays put while the target is within
  `MEADOW_WORLD.recenter` (1500) of it, then jumps, and each jump is snapped to whole texels of the shadow map in the
  light's own axes (`meadowShadowSnap`, from the sun's direction and `MEADOW_SHADOW`, which must match the light's
  `size` and `shadowResolution`). Verified: the flicker was gone in Play after this change (2026-11-25); the
  snapping math is checked offline.
- **Bounded**, for a scene that already has content. The floating origin moves only the meadow's own objects; the
  scene's other objects would drift. So the origin stays at 0, the meadow fades at `MEADOW_GROUND.edge`, and the
  orbit target stays within `MEADOW_VIEW.roam`. Size the light's `size` to that area.
- Pick the mode from the scene; tell the user which one was chosen and that it is one setting.

### Level-of-detail rings, the way open-world games do it
Games (Ghost of Tsushima's GDC talk is the usual reference) cut density by about four at each distance step, use fewer
vertices per blade far away, widen the surviving blades, and tint the ground like the grass so the thinning does not
show. Here that becomes rings, each its own meshes and its own window:

| Ring | Window | Tuft | Per mesh | Meshes | Shadows |
|---|---|---|---|---|---|
| near | 2400 wide, centred ahead of the viewer (`focus`) | 10 three-segment blades | 740 tufts (59 200 vertices) | 8 | yes, fading out |
| far | 3200 wide, 1500 ahead of the viewer | 4 one-segment blades thinning to 2, 1.75 to 2.3 times wider | 3 700 tufts | 3 | none |
| horizon | 7400 wide, 3800 ahead | 2 blades, 5.5 to 8 times wider, 1.4 times taller | 7 400 tufts | 2 | none |
| flowers | 6400 wide, 2900 ahead | heads (a quad) + stems (a ribbon), the same flowers | 14 700 flowers | 2 + 2 | near ring only |

- An outer ring's plant grows only past the inner ring's rim, where the inner plants shrink: the two cross-fade.
- **One coverage curve for all rings.** What the eye reads at a ring's edge is blade area per unit of ground: tufts
  per area x blades kept x width x length. Each ring tuned for its blades' size alone left the far ring 1.5 times
  denser than the near one and 6 times denser than the horizon: a bright band, backlit, ending in a line, then a
  duller meadow behind it. So the far ring starts at the near ring's coverage and thins toward its rim (`keep`: 4
  blades to 2, over `wideAt`), the horizon is denser (a smaller window) with wider, taller blades, and the cross-fades
  are long (`FLORA_EDGE` 0.72 to 0.99, the far ring's `edge` 0.6 to 0.98). Coverage now falls from 3.1 to 1.3 (x100)
  between 1000 and 3000 units, at most x1.41 in 300 units (was x6). `check_meadow.mjs` sums the rings along view
  rays, walking and orbiting, and fails over x1.6, or if the grass ends before the fog has it (6500).
- **No ring of change follows the viewer**: a blade past a ring's blade count shrinks away over one blade's worth of
  distance (`clamp(lod x blades - nb, 0, 1)` on its length) instead of popping at a fixed distance.
- The near ring's rear edge stays just behind the camera: the ground nearest the camera is the largest on screen.
- Outer rings melt toward the ground's colour with distance, on one melt curve for all rings so they agree where they
  cross. Put the last rim where the fog has the ground (here fog 2500 to 9500).
- Lengths are tuned at about 100 units per metre (grass 30 to 80, tall grass in ear up to about 130). Spline's own
  modelling guide uses 50 units per metre: in such a scene halve the plant sizes or the windows, not both.

### Flowers: one population, never two
Anything bright and countable must not change identity at a ring boundary (two populations swapping show as flowers
shrinking while others grow, in mid view). So flowers are **one population over their own wide window**, drawn by two
meshes holding the *same* flowers (same ids, same salt): heads and stems. A flower appears at the outer rim and stays
itself all the way to the camera. Whether a flower stands depends only on the world (patch noise, the ground's density), never on
the viewer. Flowers come in drifts of one kind; petals are drawn in the fragment stage on the quad (cosine of N times
the angle, no atan), cut with `alphaTest`.

### The path in four bands (`MEADOW_LANE`)
- Out from the centreline: a **packed core** (half-width `core`, 20 to 38: a 40 to 75 cm footpath, varying along the
  path), its edge wobbling by `wobble` in 10 to 30 cm waves; a **loose margin** (`margin`); then the meadow grows in
  over `grow`, **short and bent outward** at first (`short` of its length, leaning along the way out of the path) and
  whole `trample` further. All of it is `meadowLaneBands`, node-style, so the density check (JS) and the shaders
  (TSL) cut the same edge; the offline check compares them in float32 and measures the core's width.
- The ground draws the core (a worn trough, faint ruts, grit), the loose soil in clods, the trampled band paler and
  yellower, gravel on the soil and stones along the meadow's edge (both clump cells, `meadowCell`, with a dome of
  relief lit by the sun in their colour and a contact shadow, fading out with distance).
- **Cost** (same session, GPU %, meadow drawn / ground only): no path 54.9 / 23.5; first version 64.3 / 26.7
  (+9: every vertex of every ring evaluated the bands' sines, and three more path distances for the lean; every
  ground pixel the bands and three noises); now 58.4 / 26.3 (+3.5). What cut it: the way out of the path comes
  from the same evaluation as the distance (`meadowLaneGeom`); only the near ring computes the full bands, the
  outer rings and the flowers the mean edges (`full = false`); the ground draws the path's detail inside a branch
  (`t.If`) taken only within reach of the path.
- **A TSL `Fn` body runs later, at build time**: a variable it reads that is reassigned after it (here `col = t.Fn(...)`)
  is read with its last value, the Fn's own result, and the build overflows the stack ("Maximum call stack size
  exceeded", the material never compiles while the load check still says ok). Capture it in a const first.

### Rules by place: hollows and crests (`FLORA_RULES`)
- **Tall grass and ears grow in the hollows, short dry grass on the crests**: `meadowTerrain` tells how far the ground
  sits below (hollow) or above (crest) its surroundings `reach` away (9 m), 0 to 1 over `depth`. One tall-grass zone,
  `meadowTall`, is read by the grass (tall tufts) and the flowers (ears), so ears stand in tall grass. Grass is
  `len` longer in the hollows and shorter on the crests, and `dry` drier on the crests.
- It reads **the exact Laplacian of the relief**, `meadowHillLap` (reach^2 / 4 x the Laplacian = the mean of four
  points that far, to second order: it classifies 98 % of points as the 5-sample version does). Five samples of
  `meadowHill` per vertex cost +5.7 GPU points; the analytic form costs about one, measured +0.1 (26.6 against 26.5,
  same session). `meadowHillLap` must stay in step with `meadowHill`: the offline check compares it with finite
  differences, and with a ground of your own you rewrite it (or use finite differences and pay for them).
- The offline check also runs `meadowTerrain` in float32 against JS, wants the relief's known dip to be a hollow and
  its bump a crest (mutation-tested: a flipped sign fails), and hollows and crests to cover 3-40 % each (about 30 %).
- A TEMP tint of the ground (hollows blue, crests red) from above is the quickest way to see the rule map.

### Species and the meadow's profile (`MEADOW_SPECIES`, `MEADOW_PROFILE`, `MEADOW_DRAW`)
- Every plant of the flower meshes is a **species**: an archetype (`petals`, `umbel`, `ear`, `thistle`, `mullein`,
  `cushion`) and
  its numbers (sizes, petal shape, colours, `open`). The **profile** says which species fill which role: `drifts`
  ([species, bias]: drifts of one species each), `ears` (the grass seed head of the tall grass), `tall` (the common
  one, the one of the crests). A new flower is a new species entry, not shader code; a new look of plant is a new
  archetype: a `MEADOW_DRAW` function returning { shape, col, glow, trans, straw, stem } and a `MEADOW_ARCHETYPES`
  entry saying what it needs and how it stands.
- **Only the profile's species are built**: each one is evaluated in every flower fragment, so a meadow of five
  species costs less than one of nine. At most 12; `meadowKinds` numbers them (drifts, then the ear, then the tall
  ones) and lists what is wrong (an unknown species, a missing field, a species in a role its archetype cannot
  fill); the load check shows it on the banner, the offline check fails on it.
- **`cushion`**: a low mound (`w` wide, `h` high) of tiny flowers `dot` apart, `bloom` of them open, on foliage, for
  mat-forming plants (thyme, heather, moss campion). It is drawn in the flower's head quad as a lumpy dome with
  jittered dots, on a stem of a few units, and can fill a drift. Low plants hide in tall grass: keep `w` wide (about
  60) and `h` above the turf, or lower `FLORA_GRASS.tall` where they grow.
- **Fields (`MEADOW_FIELDS`, the profile's `field`)**: crops are rectangles on a rotated grid, sown in `share` of the
  cells, with a `margin` of meadow round each and a soft `edge`. `meadowField(x, z)` is node-style (JS and TSL, like
  `meadowHill`) and rides in `meadowGroundAt`; inside a field the grass stands straight, `len` x longer, in `col`, the
  ground turns to stubble, and the `field` species (an ear) fills `ears` of the flower slots. With `share` 0 none of
  it is compiled. A field reads as a field only by contrast with the meadow round it: a brighter colour and straighter,
  thinner stalks than the meadow's grass. The offline check samples the ground and reports the field share.
- **`FLORA_GRASS`**: the grass's blade lengths [fine, tall], how much of it grows tall (added to the tall-grass
  zone's threshold) and a tall tuft's ear colour. A lawn with tufts (the default, 0.07) or a tall dense mass (a dry
  grassland, about 0.3 with longer blades).
- The refactor from hard-coded kinds was checked in Play: the same 18 views before and after, same session, mean
  difference 2 to 4 / 255 (JPEG and TAA noise), GPU equal (flora 15.6 against 14.8 points).

### More plants in the flower meshes: ears, umbellifers, poppies, thistles, mullein
- The near grass has **3 rows per blade** (the mesh is at its 60 000-vertex limit), so a blade cannot take the shape
  of an ear: a width change between rows is never drawn. Every plant with a shape of its own is a head quad drawn in
  the fragment stage, in the flower meshes, at no vertex cost.
- **Kinds**: 0 daisy, 1 buttercup, 2 violet, 3 cornflower, 4 umbellifer (wild carrot, yarrow: a lace of florets in
  7 rounded lobes), 5 poppy (4 broad red petals, black centre). Drifts take the kind whose broad noise is highest
  there, each biased by `ZB`; sizes and stem lengths are per kind (`byKind`).
- **Grass ears** (`FLORA_EARS`): where the grass grows tall (the same tall-zone noise the grass reads), `share` of the
  flower slots no flower uses carry an ear, kind 6, on a thin stem, standing along the stem and turned to the viewer.
  It is drawn in its own units (`w` x `h`): `rows` rows of spikelets, alternately left and right, pointed ovals
  leaning out from the rachis and overlapping, light at their middle and dark at their outline; a thin rachis; an
  awn up and outward from each spikelet. It ripens with the season (green to gold) and the sun shines through it.
- **How many flowers** (`FLORA_PATCH`, `FLORA_BLOOM`): patches of a noise `scale` units wide, flowering where the noise
  passes `at`; `scatter` lone groups elsewhere. Poppy drifts are rare (`ZB`) and only `poppies` of their flowers open:
  a meadow has a few poppies, not fields of them. Stems are thin and per kind (an ear's stem is the thinnest).
- A TEMP uniform that forces every flower to one kind is the quickest way to see a new kind up close.
- Measured cost of the three: about +1.8 GPU points (flora 24.1 against 22.3, same session); with fewer flowers the
  freed slots carry more ears, about +2.7 in all (one session apart: noise about 2 points).
- **Tall sparse silhouettes** (`FLORA_TALL`): thistle (kind 7) and mullein (kind 8), `share` of the free slots (no
  flower, no ear) where a broad noise `patch` wide passes `at`, so they stand in small groups; mullein where a second
  noise plus `crest` x the crests passes 0.5. Their **stem strip is widened** (`leaf`) **and turned to the viewer**,
  then cut in the fragment stage to a thin stalk with leaves: pointed, arching down at the tip, the thistle's in
  spiny teeth (a sharpened sine on the half-width), the mullein's broad, grey and woolly. Their heads stand upright
  like ears: a thistle's spiny bulb under a brush of fine purple strands; a mullein's knobbly spike tapering up,
  crowded with five-lobed yellow flowers (a jittered grid, cos 5x the angle by Chebyshev, no atan). Only the flowers
  take the sun through them (a woolly spike glowing white looks wrong). Their stems fade far later (`stem`, 2500 to
  4000): they are silhouettes. The kind and a per-plant seed share one vec2 varying (the 16-output limit).
- **Detail up close**: each leaf returns its own coordinates with its mask (along `u`, `across` -1..1 from its
  midline; the leaf in front wins), so the colour can draw a pale midrib, lateral veins running out and forward (a
  sharpened cosine of u minus |across|), light from above (across > 0), a darker base, and the thistle's pale spine
  tips or the mullein's felted rim. The thistle's bulb is rows of pointed bracts (staggered chevrons); the mullein's
  spike is a staggered grid (a flower or a bud in every cell: an unstaggered grid split its narrow top in two) and its
  stalk leaves are narrow and rise steeply, hugging the stalk (wide ones read as propeller blades).
- Measured: no cost above the noise (total GPU 53.8 % with and without them, same session; the shapes are
  evaluated in every flower fragment, but flowers cover little of the screen).

### Motes: light in the air (sprites on quads)
'Meadow Motes' is a mesh of quads, one per mote (uv.x = corner + 2 x number). The vertex stage places each mote in a
tile round the near ring's centre (the same wrap as the plants), drifting downwind, bobbing at `low` to `high` over
the ground, and turns its quad to the camera (billboard: right = up x toCam). The fragment stage draws a soft halo
with a bright core, ADDED onto the image (MeshBasicNodeMaterial, AdditiveBlending, no depth write): no sorting, it
never darkens. It is `sunK` bright looking into the sun, `baseK` with the sun behind, twinkling a little.
- `m.fog = false`: fog tints the black of an additive quad, which shows as a pale square at distance.
- `castShadowPositionNode = vec3(0)` and `shadows(false)` on the mesh: no square shadows.
- Tune to the light: a bright daytime scene needs size 5 to 12 and `baseK` about 1.1; a golden-hour scene with a
  darker sky reads at half the size and `baseK` 0.45. Checked by tinting them loud red and five times larger once:
  they were all there, just invisible against a bright sky at the smaller size.

### Shadows
- The shadow pass does **not read `opacityNode`**: a cutout casts its whole quad unless `material.maskShadowNode` is
  the same mask as a boolean node.
- `material.castShadowPositionNode` places a plant differently in the shadow pass only: `vec3(0)` on the outer rings,
  and on the near ring a plant shrunk toward its root by a `shade` factor that falls from 1 near the viewer to 0
  before the rim. Without that fade there is a hard line where the plants' shadows stop.
- A Directional Light aims at the scene origin and casts shadows only inside its `size` square round it; moving the
  light changes the sun's direction. In an infinite world the floating origin keeps the view at the scene origin; in
  a bounded one, size the light to the area `MEADOW_VIEW.roam` allows.

### Looks
- Every plant colour derives from the ground's colour uniform (lightened, yellowed): the meadow never clashes with the
  turf under it, whatever the art direction does later.
- Light the grass as a mass far away and as blades near: see Light in the grass, below.
- Vary by clump, not by blade: see Clumps, dry grass and the season, below.
- One wind for the whole meadow (`meadowWind`, `MEADOW_WIND`), read at the plant's root by the grass, the flowers, the
  ears and the motes: a steady lean, gust bands travelling downwind (two waves at slightly different angles, curved by
  a phase noise, in groups that build and fade under a slow envelope; their strength varies over the field but stays
  put) and a per-blade flutter. `meadowGust` is the bands alone; the grass evaluates it once per vertex and uses it
  for both the bend and the colour.
- **A gust shows as a lighter, warmer band**: bent blades turn their lighter, yellower side (`lift`, a colour shift)
  and shine a little sky (`glint`, a faint warm emission: the custom material gets no environment light). The colour
  follows the gust band, not the blade's flutter. A cold, near-white emission read as frost in a recording, and a
  colour that followed each blade's flutter speckled. Measured cost: none (26.4 GPU points of flora against 26.3
  without, same session).
- **The wind loops without a jump**: the clock wraps every `period` seconds (`meadowClock`), so every rate of time is
  a whole number of cycles per period (`meadowRate`; the motes' random rates through `cyc`, their drift a whole
  number of tiles per period). A drifting noise cannot loop: the gust patches stay put and the bands move through
  them. The offline check rejects any `T.mul(` that does not go through them (mutation-tested).
- Opaque tapered ribbons, no alpha on grass: no sorting, early depth test, TAA-friendly.

### Light in the grass (`FLORA_LIGHT`)
- **The sun through the blades is direct light, not emission.** `meadowTranslucent` returns a standard material
  whose lighting model adds a translucency term in `direct()`: `transNode x pow(saturate(V . -(L + N x bend)), sharp)
  x lightColor`. `lightColor` already carries the sun's shadow there, so grass in a shadow does not glow. An
  `emissiveNode` would ignore shadows. three exports no lighting-model class: the standard material's own is
  taken from an instance (`setupLightingModel()`), and the material subclass returns the extended one.
  `transNode` is strongest at the thin tip (x v) and fades with the turf colour far away. Flowers use the same
  term for their petals.
- **Rounded normals** (Ghost of Tsushima): the blade's own normal is turned toward the viewer (custom normals are
  not flipped on back faces), then turned by +/- `round` x pi across its width, so a flat ribbon is lit like a stem.
- **Normals soften with distance**: the blade's rounded normal is blended toward the slope's by `mass`, from
  `mass[0]` near to `mass[1]` at `massAt[1]`. Too little of the slope's normal near the camera makes the grass
  dark and olive against the light, because the camera-facing blades face away from the sun.
- **Roughness** goes from `rough[0]` at the root to `rough[1]` at the tip; **foot occlusion**
  `mix(1 - ao x density, 1, v^2)` darkens the base of dense tufts and anchors them in the ground.
- Measured cost: none visible (GPU load with all flora 50.3 % against 50.0 % with the old emissive glow,
  same session, M3 Max, 1583 x 1237).

### Grass under the scene's other lights (night, street lamps, a ground that lights itself)
The meadow document lights the grass with the sun and the sky. A scene often has more: street lamps, bollards, lit
windows, a vehicle's lamps. At night, those are often faked in the ground's own shader (pools of light), because a
real point light per lamp costs too much. The grass must get exactly what the ground gets.

- **List the sources first**, from the scene and its documents. For each source, write down how the ground receives
  it: a Spline light, or a term in the ground's shader (with the function that places it).
- **Real lights**: the lit material takes them. Check each one in a capture, because an unlit custom material
  ignores them.
- **Faked lights**: compute them per vertex in the grass shader, from the same placing function as the ground (the
  lamp's head from the same road line, the same height and pool formula). Add a load check that places a few sources
  with both and compares them. Keep three parts apart:
  - the ambient part (sky or overcast);
  - the local lights' part;
  - how much local light reaches the blade (`reach`, the sum of the pool terms).
- **The unlit grass is the ground's lightness, not a look of its own.** In a measured night case, the grass had its
  own exposure (× 2) and a sky sheen on every blade. Unlit, it read #3e4d3a, lightness 0.26, against #1a241e, 0.12,
  for the ground under it at the same pixels. Lowering the ambient (1.0 → 0.34) and the sheen (0.85 → 0.4), with
  darker roots (`ao` 0.7 → 0.5), brought it to #18201f, 0.11. The lamps' terms were left alone, so the pools kept
  their strength.
- **Darker than the ground is wrong too.** With the ambient at 0.25 or lower, the grass fell below the ground and
  turned teal (hue 188 against 144). The tufts then read as holes.
- **Tan tips, dry blades, backlight and wet glints follow the light.** Weight them by `smoothstep(0, tipsAt, reach)`
  (0.15 of a full pool). Tan tips everywhere make an unlit verge read yellow-green at night.
- **Night ambient is less saturated**: mix the ambient part toward its own luminance (`unlitSat` 0.65), never the
  lamp-lit part.
- **Fog**: the grass applies the ground's fog with the same function, including any variation (mist banks whose
  thickness changes over the land). Otherwise grass at the edge of a thick patch shows as a halo.
- **How to measure**, in one Play run with no restart (uniform overrides from a lab hook), at the same view:
  - N: the grass as it is;
  - U: every local light at 0;
  - M: the grass tinted by ring;
  - F: the grass hidden.

  Read medians of U inside the mask against F at the same pixels, in distance bands, near, mid and far. A pixel diff
  of N against U does not give an "unlit" mask: the wind moves the blades between frames, and 85 % of the pixels
  differed.
- **A colour change on the open land under 50 % fog barely shows.** Patches of darker or drier ground past the grass
  changed nothing visible until their contrast was doubled. Mist banks that change the fog's thickness by ± 60 % in
  80 m patches broke up a flat field better: +30 % large-scale variation, measured row-detrended. Judge such a change
  at the real distance, under the real fog.

### Clumps, dry grass and the season (`FLORA_CLUMP`, `FLORA_SEASON`)
- **Clumps are Voronoi cells** (Ghost of Tsushima), `meadowCell`, about 1.7 m wide. A tuft takes `share` (0.8) of
  its height, tint, dryness and lean from its cell and the rest from itself, so the tufts of a clump agree and the
  next clump differs. A clump is taller at its middle (`dome`) and its tufts lean away from it: clumps read as
  tussocks from 5 to 10 m. Only the near ring computes the cells; an outer-ring tuft is its own clump of average
  size (clumps do not read past about 12 m, and the cells cost every vertex).
- `meadowCell` is written with node-style methods like `meadowHill`. The offline check runs it against a 5 x 5
  search (the 3 x 3 one must always find the nearest centre) and in float32, as the GPU computes it: centres inside
  their cells, ids evenly spread up to 200 000 units out. Its hash has no `sin` (three multiplies and `fract`s):
  every near-ring vertex runs it 19 times, in the main and the shadow passes. Far from the origin JS (float64) and the
  GPU (float32) may give a cell another id; nothing in JS needs them.
- **Dry grass and straw**: dryness mixes patches, the clump, the season and the ridges (ground heights
  `FLORA_SEASON.ridge`). Straw is whole dead tufts, mostly whole clumps, pale or brown: `straw[0]` of them in
  spring, `straw[1]` in late summer, more on the ridges.
- **The season** (`MEADOW_U.season`, 0 spring to 1 late summer, a slider in the panel) moves it all at once: the
  dryness, the share of straw, the browned tips (`brown`) and the turf under them.
- **The blade itself**, near the viewer only: a darker midrib, lighter edges and a browned tip, drawn from the
  width (`side`) and the height (`v`), no texture.
- Measured cost: about +2.4 GPU points (flora 22.4 against 20.0 without, same session, M3 Max, 1583 x 1237; the
  noise is about 2 points). Cells on every ring cost +2.9, and with a sine hash +4.3.

### Shader limits
- **16 vertex outputs**: WebGPU allows 16 values passed from the vertex to the fragment stage, and three gives
  every `varying` its own, scalars included. Past 16 the GPU refuses the material when it builds the pipeline,
  after `setMaterial` resolved: the meshes are simply not drawn. Pack per-blade values four to a `vec4`
  (`VA`..`VD` in the grass). The document watches the renderer's errors and shows a banner when a material is
  refused (`MEADOW_STATE.gpuRefused`).

### The sun panel (`MEADOW_SUN`)
- In Play, two sliders (bottom right) move the 'Directional Light' round the scene origin: direction and height.
  `meadowSunSet` writes the light's position, `MEADOW_STATE.sun` and the `MEADOW_U.sun` uniform that the motes read.
  The plants need nothing: the lighting model reads the light itself. The floating origin is snapped again on the
  new shadow map's texels.
- Keys typed into a slider do not move the camera. `MEADOW_SUN.panel: false` hides the panel.

## Relief

- Plants and ground read the same height function in the shader, exactly: no 8-bit steps, no texture resolution,
  any relief. Plants are sunk `FLORA_SINK` (2.5) under it.
- In the editor (and in the ground mesh between its vertices) the ground is linear between vertices about 92 units
  apart, so the true function can rise above the mesh there. The offline check measures that sag (0.4 here) and fails
  past `FLORA_SINK`: a sharper relief needs a finer mesh or a smoother function.
- One function, `meadowHill`, is the ground: `build_scene.js` builds the editor mesh from it, the shaders evaluate it,
  the load check compares the mesh with it and the offline check compares the document's copy with the builder's.
- Plants stand vertical, as real grass does; they are lit with the slope's normal (the function's finite
  differences), so a shaded hillside has shaded grass.

## The camera: orbit and walk

- The document drives the Play camera itself; `playControls('none')` is required, or Spline's orbit fights it.
- **Orbit (default)**: drag to orbit, right-drag or shift-drag to pan, ZQSD / WASD / arrows to move, wheel to zoom. The
  target follows the ground; the eye never goes under it. **T** walks the path at eye height and back.
- Moving keys work on AZERTY and QWERTY alike: they match the physical WASD positions (`e.code`, which is ZQSD on an
  AZERTY keyboard) and the letters Z Q S D (`e.key`); never match `e.key` alone for movement (`MEADOW_KEYS`).
- The input layer is a full-screen element enabled **only after the materials succeed**: in the editor's sandboxed
  overlay (where they are refused) it would block the viewport.
- The plants read the viewer from uniforms written every frame (`MEADOW_U.cam`, `head`, `focus`, `foot`, `origin`), **never
  from `tsl.cameraPosition`**: in the shadow pass that is the light's camera, and windows centred on it put plants and
  their shadows somewhere else.
- In orbit, the near ring is centred between the camera and the target (`focus`), far enough to cover what you look
  at, near enough that its rear edge stays behind the camera. In the walk it is 600 ahead, and plants part round the
  walker's feet (`foot`).

## Tuning

| The user sees | Turn this |
|---|---|
| Grass stops too close | add or widen an outer ring; never stretch the near one alone (density falls with the square) |
| A band of thin grass between rings | the outer ring's `ahead` / the inner `edge` fade |
| The end of the tall grass shows as a line ahead of a moving viewer | the near ring's window ahead: reach the first bend or the fog, and cross-fade over 10 to 15 m, not 6 (measured: from 34 m ahead to 56 m with a 14 m fade, 350k to 446k vertices, no measurable frame cost) |
| At night, grass brighter or yellower than the ground around it | the ambient part, not the lamps: measure unlit grass against the ground (Grass under the scene's other lights), then lower the ambient and the sky sheen, desaturate the ambient, darken the roots |
| Grass ignores a lamp, or glows where no lamp is | the grass shader does not get the same light terms as the ground: compute them from the same placing function; tan tips and glints weighted by the light that reaches |
| A flat open field past the grass | vary the fog's thickness in patches (mist banks) in the ground's and the grass's shaders alike; a ground colour change alone barely shows under the fog |
| Play starts facing the sun, the grass washed out by light | `MEADOW_VIEW.sunTurn`: the first heading is the sun's turned that many degrees right (70) |
| A dark band under the horizon, a pale one above it (with Spline's sky on) | the sky's lower half shows past the ground's end, and the fog is the page's background colour, not the sky's: the ground's outer ring of vertices is pushed out (`MEADOW_GROUND.skirt`, infinite world), and the background must be set to the sky's colour just above the horizon (measure it on a capture: #dbdadc for the physical sky at 10 h) |
| A bright band ending in a line, a duller meadow behind (backlit) | the rings' coverage disagrees: run `check_meadow.mjs`, balance `wide` / `keep` / `tall`; measure with each ring tinted (near red, far blue, horizon green) and a row profile of the plain frame |
| Plants popping in view | something depends on the viewer that should depend on the world; or the rim fade is too short |
| Flowers shrinking / growing mid view | two populations are swapping: make it one |
| The meadow vanishes when the camera turns | the mesh bounds (trap 2) |
| Hard line in the plants' shadows | the `shade` fade must reach 0 before the near rim |
| Shadows flicker while the camera moves | a floating origin that slides: it must stay put between jumps (`MEADOW_WORLD.recenter`) and jump by whole shadow texels (`MEADOW_SHADOW` = the light's size and resolution) |
| Shadows cut off in a square | infinite world: the floating origin (camera written at `eye - origin`); bounded: the light's `size` vs `MEADOW_VIEW.roam` |
| An invisible wall when navigating | `MEADOW_WORLD.infinite` is off (bounded world): turn it on for a scene with nothing else in it |
| Scene objects drift while navigating | the floating origin in a scene with other content: set `MEADOW_WORLD.infinite` to false |
| Square shadows under flowers | `maskShadowNode` |
| Flicker, streaks when moving | `positionPrevious` (trap 1) |
| Plants floating or sunk on slopes | the mesh sag against `FLORA_SINK` (Relief, above) |
| Grass through an object | widen its cleared margin in the density (`meadowDensity` and `meadowGroundAt`) |
| Too many / too few flowers far away | `FLORA_FLOWERS.melt` and head growth, not their count per patch |
| Meadow clashes with the ground | derive its colours from the ground's uniform (`MEADOW_TURF`) |
| The path too wide / too narrow | `MEADOW_LANE.core` (the packed core's half-width range) and `margin` |
| The path's edge too straight / too ragged | `MEADOW_LANE.wobble` (10 to 30 cm waves) |
| Gravel or stones too many / shimmering far away | `MEADOW_LANE.gravel` / `stones` [cell, share], `fade` |
| The meadow's colour right but too saturated, lemon instead of gold | overexposure: the light clips the channels. Lower the light's intensity and darken `MEADOW_TURF` before changing any hue |
| Crop fields lost in a golden meadow | `MEADOW_FIELDS.col` brighter than the meadow's straw; fields stand straight and thin by design |
| Low cushions invisible | wider `w`, `h` above the turf, or a lower `FLORA_GRASS.tall` |
| Motes invisible | they are there (tint them loud to check): too small or dim for the light; raise `size` and `baseK` |
| Pale squares in the distance | an additive material with fog on: `m.fog = false` |
| Hot machine | hide outer-ring meshes first, then near ones; measure GPU load, not frame time |
| Wind waves not visible | `MEADOW_WIND.lift` / `glint`; frames a quarter second apart with the time frozen show the bands move |
| Wind waves look like frost, or speckle | the colour must be a warm lift following the gust band (`meadowGust`), not a cold emission or the flutter |
| Wind too regular (stripes) | `MEADOW_WIND.groups` (gusts in groups), `curve` (bent bands), a weaker second wave |
| Something jumps every 20 minutes | a rate of time not through `meadowRate` (the offline check names it) |
| Grass glows inside shadows | light through a plant must be `transNode` (the lighting model), never `emissiveNode` |
| Backlit grass dark and olive | more of the slope's normal near the camera (`FLORA_LIGHT.mass[0]`), a wider glow (`trans[1]` lower) |
| Near blades sparkle or look noisy | less `FLORA_LIGHT.round`, or more `mass[0]` |
| Clumps do not read | a larger `FLORA_CLUMP.cell`, more `share` or `dome` |
| Ears too big, pale or bright | `FLORA_EARS.w` / `h`, their colour, and their share of the through-light |
| Too many flowers / patches too close | `FLORA_PATCH.at` (higher: fewer, smaller patches), `scale` (further apart), `scatter` |
| No difference between hollows and crests | `FLORA_RULES.tall` / `len` / `depth`; tint the rule map on the ground |
| check: meadowHillLap is not the Laplacian | the relief changed: update `meadowHillLap` with `meadowHill` |
| Too few / too many ears | `FLORA_EARS.share` and `zone` (the tall-grass areas) |
| Grass missing, banner 'refused by the GPU' | too many varyings: pack them into vec4s (Shader limits) |
| Too much straw / too green | the panel's season, then `FLORA_SEASON.straw` and `ridge` |
| The sun panel does not move the light | the light is not named 'Directional Light', or it does not aim at the scene origin |
