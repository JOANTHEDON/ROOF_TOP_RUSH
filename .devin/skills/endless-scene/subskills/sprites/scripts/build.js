// run_code body: one quad per sprite part, its origin on the part's pivot so it turns about it, facing the camera
// (+z). Hero parts go under their parent (the hero anchor); scattered copies go on the ride's bank pieces. Parents
// come from earlier calls; the quads are handles from this one. Image slots: 'Tex <Sheet>' under 'Texture Slots'.
if (select((o) => o.name.startsWith('Sprite ' + SP.sheets[0].name + ' ')).length) throw new Error('Sprites already present.');
function quad(p) {
  const [w, h] = p.size, [pu, pv] = p.pivot, x0 = -pu * w, x1 = (1 - pu) * w, y0 = -pv * h, y1 = (1 - pv) * h;
  return customMesh({ vertices: [x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], uvs: [0, 0, 1, 0, 1, 1, 0, 1], indices: [0, 1, 2, 0, 2, 3] });
}
textureSlots(SP.sheets.map((s) => s.slot), [CAM.eye[0] + 200, -400, CAM.eye[2] - 60]);
let made = 0;
for (const s of SP.sheets) {
  const anchor = s.parent ? select((o) => o.name === s.parent)[0] : null;
  if (s.parent && !anchor) throw new Error('Missing parent ' + s.parent + ': build it first (ride stage)');
  const base = s.parent === 'Hero Anchor' && R ? [0, R.heroY, R.heroZ] : (s.origin || [0, 0, 0]);
  const scattered = s.scatter ? s.scatter.parts : [];
  for (const n of Object.keys(s.parts)) {
    if (scattered.includes(n)) continue;
    const p = s.parts[n], o = quad(p);
    rename('Sprite ' + s.name + ' ' + n);
    position({ x: base[0] + p.at[0], y: base[1] + p.at[1], z: base[2] + p.at[2] });
    shadows({ cast: p.shadow, receive: false });
    if (anchor) moveInto(anchor, o);
    made++;
  }
  if (s.scatter) {
    const sc = s.scatter, rand = rng(sc.seed || 3);
    for (const [side, sg] of [['L', -1], ['R', 1]]) {
      for (let k = 0; k < R.pieces; k++) {
        const piece = select((o) => o.name === bankName(side, k))[0];
        if (!piece) throw new Error('Build the bank pieces first: ' + bankName(side, k));
        for (let i = 0; i < sc.perPiece; i++) {
          const n = sc.parts[Math.floor(rand() * sc.parts.length)], p = s.parts[n];
          const ax = sc.x[0] + (sc.x[1] - sc.x[0]) * rand(), z = -P * rand(), o = quad(p);
          rename('Sprite ' + s.name + ' ' + n + ' ' + side + letters[k] + i);
          position({ x: sg * ax, y: R.roadY + bankHeight(ax, z) - 0.5, z: z + slotZ(k) }); // the foot sinks a little
          shadows({ cast: p.shadow, receive: false });
          moveInto(piece, o);
          made++;
        }
      }
    }
  }
}
report({ sprites: made });
