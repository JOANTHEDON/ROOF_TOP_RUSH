// run_code body for the ride world, one STEP per call (ride.mjs prepends R, CAM, FOG, STEP and the helpers).
// The hero stays at the origin side, travelling toward -z; the world moves toward +z. Units are the scene's.
const P = R.piece, half = R.roadWidth / 2, letters = 'ABCDEFGH';
const bankName = (side, k) => 'Bank ' + side + ' ' + letters[k];
const slotZ = (k) => R.zFront + ((k * P) % (P * R.pieces));
// Bank height: rises away from the road, with bumps periodic over one piece so any two pieces join.
function bankHeight(ax, z) {
  const u = Math.min(1, Math.max(0, (ax - half - R.dressing.verge) / R.bankWidth));
  const rise = R.bankRise * u * u * (3 - 2 * u);
  let bump = 0;
  for (let m = 1; m <= 3; m++) bump += Math.sin(2 * Math.PI * m * z / P + 0.013 * ax * m + m * 1.7) / m;
  return rise + R.bumps * bump * Math.min(1, u * 4);
}
function grid(x0, x1, z0, z1, nx, nz, y, uv) {
  const vertices = [], uvs = [], indices = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz;
    vertices.push(x, y(x, z), z); uvs.push(...uv(x, z));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    // wound counter-clockwise seen from above (+y normal) whichever way x and z run
    if ((x1 - x0) * (z1 - z0) < 0) indices.push(a, b, c, b, d, c); else indices.push(a, c, b, b, c, d);
  }
  return { vertices, uvs, indices };
}

if (STEP === 'stage') {
  if (select((o) => o.name === CAM.name || o.name === 'Hero Anchor').length) throw new Error('Ride stage already present.');
  background(FOG.color);
  fog({ useBackgroundColor: true, near: FOG.near, far: FOG.far });
  if (!select((o) => o.isLight).length) {
    light('Directional');
    updateLight({ color: '#fff0d8', intensity: 1, shadows: true });
    position({ x: -400, y: 900, z: -600 });
    rotation({ x: -50, y: -35, z: 0 });
  }
  const cam = add('PerspectiveCamera');
  rename(CAM.name);
  position({ x: CAM.eye[0], y: CAM.eye[1], z: CAM.eye[2] });
  rotation(lookEuler(CAM.eye, CAM.aim));
  setPlayCamera(cam);
  playControls('none');
  activateCamera(cam);
  add('Empty');
  rename('Hero Anchor');
  position({ x: 0, y: R.heroY, z: R.heroZ });
  report({ heroAnchor: [0, R.heroY, R.heroZ], travel: '-z', fogFar: FOG.far, visibleFront: R.visibleFront });
}

if (STEP === 'road') {
  if (select((o) => o.name === 'Ride Road').length) throw new Error('Ride Road already present.');
  // One fixed strip: uv.y is the distance ahead (scene units), the document scrolls the surface by the distance ridden.
  const near = CAM.eye[2] + R.rear, far = R.zFront - P;
  customMesh(grid(-half, half, near, far, 4, Math.ceil((near - far) / (P / 10)), () => R.roadY, (x, z) => [x / R.roadWidth + 0.5, -z]));
  rename('Ride Road');
  color(R.palette.road);
  shadows({ cast: false, receive: true });
  report({ road: [near, far] });
}

if (STEP === 'banks') {
  if (select((o) => o.name === bankName('L', 0)).length) throw new Error('Bank pieces already present.');
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    for (let k = 0; k < R.pieces; k++) {
      // local z runs from 0 (the piece's near edge) to -P; the piece sits at its slot and the document moves it
      customMesh(grid(s * half, s * (half + R.dressing.verge + R.bankWidth), 0, -P, 28, 40,
        (x, z) => R.roadY + bankHeight(Math.abs(x), z), (x, z) => [Math.abs(x) / R.bankWidth, -z / P]));
      rename(bankName(side, k));
      position({ x: 0, y: 0, z: slotZ(k) });
      color(R.palette.bank);
      shadows({ cast: false, receive: true });
    }
  }
  report({ pieces: R.pieces * 2, pieceLength: P });
}

if (STEP === 'dressing') {
  // Low tufts baked per piece and parented to it by handle (the pieces were built in an earlier call).
  const rand = rng(R.seed);
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    for (let k = 0; k < R.pieces; k++) {
      const parent = select((o) => o.name === bankName(side, k))[0];
      if (!parent) throw new Error('Build the bank pieces first: ' + bankName(side, k));
      const m = { vertices: [], uvs: [], indices: [] };
      for (let n = 0; n < R.dressing.perPiece; n++) {
        const ax = half + R.dressing.verge * (0.3 + 0.7 * rand()) + R.dressing.spread * rand() * rand();
        const z = -P * rand(), y = R.roadY + bankHeight(ax, z) - 0.3;
        const h = R.dressing.height[0] + (R.dressing.height[1] - R.dressing.height[0]) * rand();
        for (let b = 0; b < 3; b++) {
          const a = rand() * Math.PI, w = h * 0.22, lean = (rand() - 0.5) * h * 0.5;
          const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, x = s * ax, zz = z + slotZ(k), first = m.vertices.length / 3;
          m.vertices.push(x - dx, y, zz - dz, x + dx, y, zz + dz, x + dx * 0.15 + lean, y + h, zz + dz * 0.15, x - dx * 0.15 + lean, y + h, zz - dz * 0.15);
          m.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
          m.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }
      const obj = customMesh(m);
      rename('Tufts ' + side + ' ' + letters[k]);
      color(R.palette.tuft);
      shadows({ cast: false, receive: true });
      moveInto(parent, obj);
    }
  }
  report({ tuftsPerPiece: R.dressing.perPiece });
}
