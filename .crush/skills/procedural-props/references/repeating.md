# One prop, many copies

A bench or a shed is one object. A fence, a row of lamp posts, poles with their lines or bollards along a road are
one prop repeated hundreds of times, and the cost is per object, not per triangle: a hundred copies of an eight-mesh
post are eight hundred draws. Pick the way to repeat before building.

| How many, where | Do |
|---|---|
| A few copies placed by hand | duplicate the group in the editor; the material assets are shared |
| Tens, fixed in the scene | one mesh per material with every copy merged in (`copyAt` in a recipe), or the scene's batching |
| Many along a path that scrolls or loops (a road, a track) | the template + a pool placed by a shader (below) |

## Templates and contracts

Build the prop once as a **template**: an Empty at a known place with the prop's meshes inside, its origin on the
ground at the prop's axis. Code that copies it reads its geometry (`getGeometry(name, { space: 'world' })` minus the
template's position) and hides the template.

What that code relies on is a **contract**, checked twice:
- offline, in the design's `CONTRACTS` (a lens centre, an arm's reach, a seat height);
- at load, in the code that copies it: read the template's bounds and compare with its own settings, and if they
  disagree show a visible banner naming both numbers. A glow drawn 2 cm off its lens, or barbed strands that miss
  their clips, is a silent bug otherwise.

A template rebuilt later keeps the contract: same names, same origin, same anchor points. Read it back in the editor
after each rebuild.

## A pool placed by a shader (props along a road)

For a fence or a row of posts along an endless road, the cheapest way measured: **three meshes for the whole run**,
built once at load from the template, and placed in the vertex stage of a custom material (an HTML-content document,
`createCustomMaterial`), from the road's own formula and the land's height. Per frame only two uniforms change (the
camera's position along the road, the time): no object is moved from JavaScript.

- **Slots**: the pool holds the N copies nearest the camera (for example 14 behind, 38 ahead). Copy k of the
  template carries its slot in a vertex attribute (uv.x = slot); the shader computes the copy's index
  `i = base + slot`, its point on the path, the path's tangent and normal, the land's height there, and places the
  vertex in that frame. Start the pool on a multiple of the variant period (every 4th post carries a lamp) so slot s
  always holds the same variant.
- **Bounds**: the copies move in the shader, so the mesh's own bounds lie. Add two degenerate triangles far away
  (+-1e6) so the mesh is never culled.
- **Fades at the pool's ends** (fog, or a smoothstep on the slot's distance) so copies do not pop in.
- **The land's height in the shader must be the drawn ground's**, including any settling the ground does with
  distance from the camera, or far copies float or sink.
- **One source of truth for the index**: compute the pool's first index in JavaScript and send it as a uniform; a
  JavaScript floor and a GPU floor of the same float can disagree on the frame it changes.
- **Gaps** (stretches with no fence): a seeded list of runs in JavaScript, sent as a bit mask of the pool's groups
  (one float uniform holds 14+ bits exactly); a span is drawn only in a fenced group and a post if a span on either
  side is; the rest is folded to a point. Make runs whole groups of the variant period, so a run always ends on the
  variant (a lamp post at each end) and no wire is left hanging. Test the shader's bit decoding against the
  JavaScript over many positions before sending.
- Every formula shared by two meshes must be shared code: a mesh strip placed at `i * every` while the posts stood at
  `first + i * every` was half a span off, invisible until the fence had ends.

Measured on a road scene: posts (57k vertices in 52 slots), mesh and wires (7k), lamp halos: +0.1 to +0.2 ms per
frame, within run-to-run noise. Measure it the same way: hide the pool's meshes and show them again in alternation in
the same run (several 3 s windows each), never across two runs.

## Thin things: wires, mesh, cables

- **Wires** (barbed strands, tension wires, power lines) are camera-facing ribbons, never tubes of real radius: a
  2 mm wire is under a pixel past a few metres and shimmers. Give the ribbon a width of at least about one pixel at
  its distance and return the coverage it loses as opacity; draw barbs as marks along the ribbon in the shader.
- **Chain-link or any mesh fabric** is one strip per span with the pattern cut in the fragment stage (two sets of
  diagonal lines, anti-aliased with `fwidth`), blurred to a grey veil once a cell is under a pixel.
- **Shadows**: the shadow pass does not read the opacity node: a cutout drawn in the fragment stage casts its whole
  quad unless `maskShadowNode` carries the same mask. For a fence, turn its shadow off (`castShadowPositionNode` to
  the origin) unless the scene needs it.
- **Spans between props** (power lines between poles): one unit span template scaled to each gap and sagged as a
  catenary; each line passes its insulator at the part's own position and the next span carries it on.

## Shader traps met on these pools

- **A JavaScript number minus a shader node** (`smoothstep(w - aa, ...)` with `w` a number and `aa` a node) does not
  throw when the material is written: the material fails to compile, its draws are skipped every frame, and the
  failing pipeline still costs about 1 ms. Wrap constants: `float(w).sub(aa)`. Read the document's own error log for
  "getNodeType is not a function" after every material change.
- Emissive lenses and halos: an additive camera-facing quad with a tight core and a wide skirt
  (`exp(-9 r) * core + exp(-3 r) * skirt`, faded to zero before the quad's edge) reads as bloom in rain or mist; a
  slow blink with a per-copy phase offset keeps a row from pulsing in step. On a street lamp in mist: radius 1.7 m,
  core `#fff1d6` x 1.3, skirt `#ff9f45` x 0.6, colour mixed from skirt to core by `exp(-7 r)`. A box-shaped falloff
  on a square card read as "too square": keep the falloff round and zero before the card's edge.
