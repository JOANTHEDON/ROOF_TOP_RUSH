# Traps met while building endless scenes

DSL and bridge behaviours that cost time. Check the current MCP guides first: some may have been fixed since.

| Trap | What happens | Do instead |
|---|---|---|
| `moveInto('Name', items)` | a parent given by name reparents nothing, silently | `moveInto(select(o => o.name === 'Name')[0], items)`, parent built in an earlier call; check the tree |
| parent created in the same call | `moveInto(add('Empty'), items)` also failed silently | build parents first, fill them in a second call |
| `forEach` with `rename` / `position` inside | objects after the first keep the default name and position | plain `for` loops |
| `select(o => names.includes(o.name))` with a closure array | matches nothing | literals, string concatenation or a regex in the filter |
| `select('Name')` during a build | moves the current selection: later `position`/`rename` hit that object | read other objects before creating; restore by id |
| `scale({...})` | multiplies the current scale | read `o.scale` before and after |
| `Cylinder` with only `radiusTop` | read as an absolute radius: a cone | give both radii, or build a lathe as a custom mesh |
| `Torus` radius / tube | ignored (always 100 wide) | a hollow `Cylinder` |
| `remove()` on an empty selection | throws and stops the call | check the selection length first |
| loop budget | a call stops near 1e6 loop steps | precompute tables, split heavy pieces into their own call |
| light intensity | cannot be read back over the MCP | write a light's settings down before changing them |
| `edit_html_content` | atomic: one bad edit (old equal to new, not unique) refuses them all | generate edits by script, send them as generated |
| Play over the MCP | the document boots only once the Play view renders; a hidden view stalls animation frames | take one screenshot right after `play()`; bound every wait |
| HTML overlay | never appears in MCP captures | check overlays in a browser, or have the document report their state; a WebGL overlay can expose a `snapshot()` that draws and returns `toDataURL` in the same call, to composite over a Play capture |
| TSL: a JS number minus a node (`w - aa`) | no error when the material is written; it fails at compile, its draws are skipped every frame, and the failing pipeline still costs about 1 ms | wrap constants: `T.float(w).sub(aa)`; read the material's compile errors through a beacon |
| `three` constants in `createCustomMaterial` | `CustomBlending`, the blend equations and factors are undefined (`AdditiveBlending` is there): WebGPU throws "Invalid blending: undefined" | three's numbers as fallbacks: `CustomBlending ?? 5`, `AddEquation ?? 100`, `OneFactor ?? 201`, `OneMinusSrcAlphaFactor ?? 205`, `ZeroFactor ?? 200` |
| a custom material with `fog = false` | stands out of the mist at mid distance | carry the scene's own fog formula (near, scale, far, colour) in the shader |
| `CustomMesh` over 60 000 vertices | refused ("too many vertices") | chunk it (by tuft or piece ranges), one mesh per chunk |
| a reflection that reads too dark | tone mapping crushes albedos under about `#303030` in a reflection: the lower rear of a mirrored car read as a black slab | build the reference first: mirror the Play camera under the reflecting plane (`y -> 2 * plane - y`, view direction flipped), hide the plane, flip the frame; tint by face before retuning a colour, then lift the darks against that frame |
| per-vertex data on a runtime `CustomMesh` | a glow card that carried a level in its uvs showed nothing (cause not isolated; the uvs were there) | carry it in the normals as `(a, b, 1) / length`, the same length at every corner, and decode the ratios `n.x / n.z`, `n.y / n.z`: they interpolate exactly |
