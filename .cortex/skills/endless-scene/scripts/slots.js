// run_code helper (pasted into recipes): image slots. A slot is a small quad named 'Tex <Name>' under the
// 'Texture Slots' group, below the ground; the user drops one image on it in the editor, the document reads it with
// spline.getTexture and hides the group in Play. Handles from customMesh / add are used directly (a parent picked by
// select() in the call that built it reparents nothing).
function textureSlots(names, at) {
  const fresh = names.filter((n) => !select((o) => o.name === n).length);
  if (!fresh.length) return 0;
  const found = select((o) => o.name === 'Texture Slots')[0];
  const group = found || add('Empty');
  if (!found) { rename('Texture Slots'); position({ x: at[0], y: at[1], z: at[2] }); }
  for (let i = 0; i < fresh.length; i++) {
    const x = at[0] + 50 * i, s = 20;
    const quad = customMesh({ vertices: [x - s, at[1] - s, at[2], x + s, at[1] - s, at[2], x + s, at[1] + s, at[2], x - s, at[1] + s, at[2]], uvs: [0, 0, 1, 0, 1, 1, 0, 1], indices: [0, 1, 2, 0, 2, 3] });
    rename(fresh[i]);
    shadows({ cast: false, receive: false });
    moveInto(group, quad);
  }
  return fresh.length;
}
