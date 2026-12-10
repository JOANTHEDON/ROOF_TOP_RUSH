# Materials and textures

## Shared assets first

`emit()` links every mesh to a shared material asset named `PREFIX + key` from the design's `MATERIALS`; the first
mesh that asks for it creates it. One asset per material slot, never one per mesh: a single `updateMaterial` then
restyles a hundred meshes.

- `MATERIALS` entries: `{ color, roughness, metalness }` (physical), or `{ color, emissive: true }` (a lens, a lit
  window, a lantern's glass).
- Metals: metalness 0.6 to 1 with the tint in the colour; wood, paint, concrete and plaster at metalness 0, roughness
  0.6 to 0.9. Glass: a dark colour and roughness near 0 reads as glass from outside at a distance; real transparency
  needs a transmission material made in the editor.
- A per-object `color()`, `shading()` or `layer()` after `applyMaterial` **detaches** the mesh from its asset: style
  the asset, not the mesh.

## Restyling an asset

- `updateMaterial(name, { layers: [...] })` needs `type` on every layer entry and the whole list as `getMaterial`
  returned it, with the fields edited: a partial patch by id is rejected, and an extra layer without an `id` is
  dropped without an error. Add new layers in the editor's UI, then restyle them from code.
- It cannot reorder layers, and a second layer of a type already there lands on top.
- `getMaterial` in the same call as `updateMaterial` returns the state before it: read it back in the next call.
- A physical light layer below alpha 1 mixes the flat colour into the shading: a metal at light alpha 0.6 reads as
  flat plastic. Keep it at 1 and darken the colour.
- Material edits reach a running Play live, without a restart.

## Textures

Grain, rust, galvanised spangle, paint chips, glaze crazing, stripes, labels: a texture, never geometry.

- **Draw them with `generateTexture(name, function (ctx, opts) { ... }, size)`**: a canvas program, sizes 128, 256,
  512 or 1024. Its `.id` works in any texture layer. Keep the drawing in one function that also runs in Node with a
  canvas package, so the same program gives an offline preview before any call.
- **One heavy texture per `run_code` call**: the loop budget (1,000,000 iterations) is per call, and a per-pixel loop
  on a 256 image with its wrap copies used 590k.
- **A seamless tile wraps its own features**: draw every blob, crack or knot again at the offsets where it crosses
  an edge (`x +- size`, `y +- size`). Relying on a later fill to cover an earlier overhang leaves seams.
- **Projection**: `uv` for a texture that must follow the part (bark or grain along a pole or plank: the kit's UVs run
  in metres along each part); `triplanar` with a size for one that may ignore the UVs (concrete, galvanised steel,
  rust, ceramic glaze).

```js
// a texture layer on a mesh, then its own asset (see the trap below)
layer('texture', { image: tex.id, projection: 'uv', alpha: 0.9, texture: { repeat: [1, 1], offset: [0, 0], rotation: 0 } });
layer('texture', { image: tex.id, projection: 'triplanar', size: [60, 60], alpha: 0.95, texture: { repeat: [1, 1], offset: [0, 0], rotation: 0 } });
```

- **The trap: `layer('texture', ...)` right after `applyMaterial(asset)` writes into the shared asset**, it does not
  detach. Two meshes given the same asset then both wear the last texture (a box wore the stripes meant for a
  sleeve). Give each textured kind its own asset: on the mesh, `createMaterial(newName)` first, then add its texture
  layer; or `updateMaterial` the first asset by layer id.
- **A dropped image** reads back in `getMaterial` as its file name, not an id; writing that name into another layer
  links nothing. Draw it with `generateTexture` instead, or have the user pick the image in the layer's UI.

## Matching the reference's tone

Judge colour on the scene's own light, not on the swatch: measure a region's lightness in a capture and in the
reference (same part, both lit from the same side) and adjust the asset's colour or the texture's alpha. A timber
pole measured at lightness 0.20 in the scene against 0.13 in the reference came right with the texture's alpha 0.7
over a darker base. Fix exposure before colour: a clipped capture makes everything look saturated.
