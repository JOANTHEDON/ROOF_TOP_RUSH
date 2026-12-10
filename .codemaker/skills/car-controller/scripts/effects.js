// ===== 4. WHAT THE MOVEMENT SHOWS =====================================================================================
// Brake lights with their halo, tyre marks and speed lines. Everything here READS the car (`car.out`, its pose) and never writes to
// it: the car drives the same with this section removed. Each effect has its entry in SETTINGS.effects and is left
// out when that entry is false. What is made here (copies of the lamps, mark strips) exists only while the scene plays.
function startEffects(car) {
  const FX = SETTINGS.effects, out = car.out, UNIT = car.unit;
  const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  if (FX.brakeLights && FX.brakeLights.parts.length) brakeLights(FX.brakeLights);
  if (FX.skid) tyreMarks(FX.skid);
  if (FX.speedLines) speedLines(FX.speedLines);

  // --- Brake lights -------------------------------------------------------------------------------------------------
  // Each lamp named in `parts` gets a copy of itself, drawn just in front of it. A lamp authored fully lit has no
  // room to get brighter, so the copy works both ways: while driving it is a dark veil that dims the lamp to a
  // running light (`dim`), and under braking it turns into a hotter colour than the lamp's own. In the showroom it
  // is invisible and the car looks exactly as authored. The lamp's own material is never touched, and only shader
  // values move: no scene write per frame. `parts` must name the OUTERMOST surface seen lit from behind the
  // car: the lens when the lamp has one. A copy of a part under it (the cells, an emitter) is hidden by it.
  // How hard the car brakes sets how bright the lamp gets: from `floor` with a brake just on, to full at `fullG` of
  // deceleration. Round each lamp a halo stands in for the bloom of a real camera (`halo`: how far it reaches,
  // metres; 0: none): a soft glow drawn over the bodywork, faint while driving, wide and bright under braking.
  async function brakeLights(L) {
    const glow = { level: 0, awake: 0, brake: null, drive: null, haloBrake: null, haloDrive: null };
    try {
      const material = await spline.createCustomMaterial((three) => {
        const T = three.tsl, m = new three.MeshBasicNodeMaterial(); // unlit: the colour reaches the screen as written
        glow.brake = T.uniform(0); glow.drive = T.uniform(0);
        // One layer does both jobs: the hot colour, as strong as the braking, over a veil that goes as the brake comes on.
        const hot = glow.brake.mul(L.strength), cover = hot.add(glow.drive.mul(L.dim).mul(T.float(1).sub(glow.brake)));
        m.colorNode = T.vec3(...rgb(L.colour)).mul(hot.div(T.max(cover, 0.0001))); // black while the brake is released
        m.opacityNode = cover;
        m.transparent = true; m.depthWrite = false; m.side = three.DoubleSide; // lamp meshes are wound either way: single-sided, only the rims of a lens showed
        m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; // in front of the lamp it copies
        return m;
      });
      for (const name of L.parts) {
        const copy = await spline.cloneObject(name, { name: 'Car brake glow' });
        if (!copy) throw new Error('no object named "' + name + '"');
        await spline.setMaterial(copy.id, material);
      }
    } catch (e) { console.warn('Car controller: no brake lights (' + (e && e.message) + ')'); return; } // custom materials are refused in viewer embeds
    if (L.halo > 0) try { await halo(); } catch (e) { console.warn('Car controller: no brake-light halo (' + (e && e.message) + ')'); }
    car.eachFrame((dt, driving) => {
      const braking = driving && (out.brake > 0.05 || out.handbrake);
      const want = braking ? Math.min(1, L.floor + (1 - L.floor) * Math.max(0, -out.accelLong) / L.fullG) : 0;
      glow.level = damp(glow.level, want, want > glow.level ? L.rise : L.fall, dt); glow.awake = damp(glow.awake, driving ? 1 : 0, 4, dt);
      glow.brake.value = glow.level; glow.drive.value = glow.awake;
      if (glow.haloBrake) { glow.haloBrake.value = glow.level; glow.haloDrive.value = glow.awake; }
    });

    // The halo: one quad per lamp, standing in the lamp's own plane and `halo` wider all round. It rides on the body
    // (`car.rides`), so it follows the lamp through pitch and roll with no scene write. A quad stores the centre of
    // its lamp in all four corners and the lamp's half size in its uv (signed: the sign is the corner). The glow
    // falls off with the distance to the lamp's outline, is added to what is behind it, is drawn over the bodywork
    // round the lamp (no depth test) and only from behind the lamp's plane, so it never shows through the car.
    async function halo() {
      const lamps = [];
      for (const name of L.parts) {
        const shape = await spline.getGeometry(name, { space: 'world' });
        if (!shape || !shape.vertices || !shape.vertices.length) continue;
        const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
        for (let i = 0; i < shape.vertices.length; i += 3) { const p = car.inCar([shape.vertices[i], shape.vertices[i + 1], shape.vertices[i + 2]]); for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], p[k]); high[k] = Math.max(high[k], p[k]); } }
        lamps.push({ centre: [low[0] - 0.005 * UNIT, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2], half: [Math.max((high[2] - low[2]) / 2, 0.001 * UNIT), Math.max((high[1] - low[1]) / 2, 0.001 * UNIT)] }); // the rear face: the nose is +x
      }
      if (!lamps.length) return;
      const reach = L.halo * UNIT;
      const material = await spline.createCustomMaterial((three) => {
        const T = three.tsl, m = new three.MeshBasicNodeMaterial(), place = car.rides(T), centre = T.positionGeometry || T.attribute('position', 'vec3'), corner = T.uv();
        const carried = (node) => (T.varying ? T.varying(node) : node.toVarying ? node.toVarying() : node); // worked out per corner, carried across the quad
        glow.haloBrake = T.uniform(0); glow.haloDrive = T.uniform(0);
        const half = T.abs(corner), offset = T.sign(corner).mul(half.add(reach)), at = place(centre.add(T.vec3(0, offset.y, offset.x)));
        m.positionNode = at;
        m.castShadowPositionNode = T.vec3(0, 0, 0); // light casts no shadow
        const middle = place(centre), behind = place(centre.add(T.vec3(-1, 0, 0))).sub(middle); // the way the lamp faces, in the world
        const seen = carried(T.smoothstep(0.02, 0.3, T.dot(T.normalize(T.cameraPosition.sub(middle)), behind)));
        const away = T.length(T.max(T.abs(carried(offset)).sub(carried(half)), 0)).div(reach); // 0 on the lamp, 1 at the halo's edge
        const bloom = T.exp(away.mul(-9)).mul(0.6).add(T.exp(away.mul(-2.6)).mul(0.4)).mul(T.float(1).sub(T.smoothstep(0.55, 1, away))); // a tight core and a wide skirt
        m.colorNode = T.vec3(...rgb(L.colour));
        m.opacityNode = bloom.mul(seen).mul(T.mix(glow.haloDrive.mul(L.haloRunning), T.float(L.haloBraking), glow.haloBrake.mul(glow.haloBrake))); // squared: a light touch glows little, a hard stop floods
        m.transparent = true; m.depthWrite = false; m.depthTest = false; m.side = three.DoubleSide; m.blending = three.AdditiveBlending;
        return m;
      });
      const count = lamps.length + 2, vertices = new Float32Array(count * 12), uvs = new Float32Array(count * 8), normals = new Float32Array(count * 12), indices = [];
      for (let q = 0; q < count; q++) {
        // Quads 0 and 1 are folded far away on each side: the mesh's bounds stay wide and it is not culled wherever the car goes.
        const lamp = q < 2 ? { centre: [q ? 1e6 : -1e6, 0, q ? 1e6 : -1e6], half: [0, 0] } : lamps[q - 2];
        for (let c = 0; c < 4; c++) { vertices.set(lamp.centre, q * 12 + c * 3); normals[q * 12 + c * 3] = -1; uvs[q * 8 + c * 2] = (c % 2 ? 1 : -1) * lamp.half[0]; uvs[q * 8 + c * 2 + 1] = (c >> 1 ? 1 : -1) * lamp.half[1]; }
        indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2);
      }
      await spline.createObject('CustomMesh', { name: 'Car brake halo', position: { x: 0, y: 0, z: 0 }, vertices, uvs, normals, indices, material });
    }
  }

  // --- Tyre marks ---------------------------------------------------------------------------------------------------
  // One strip per wheel, made once with a fixed number of quads and rewritten in place: a sliding, spinning or locked
  // tyre lays a quad every 25 cm from its left edge to its right edge, and the oldest quad is reused when the strip
  // is full. Quads do not share vertices, so a mark can stop and start again anywhere. The darkness of each end of a
  // quad travels in its uv (v), the soft edges come from u.
  async function tyreMarks(S) {
    const QUADS = Math.max(20, Math.round(S.length / 0.4)), height = car.groundHeight + 0.6, half = S.width * UNIT / 2;
    let material = { color: S.colour }; // the plain fallback: flat, hard-edged marks
    try {
      material = await spline.createCustomMaterial((three) => {
        const T = three.tsl, m = new three.MeshBasicNodeMaterial(), uv = T.uv();
        m.colorNode = T.vec3(...rgb(S.colour));
        m.opacityNode = T.smoothstep(0.0, 0.3, uv.x).mul(T.smoothstep(1.0, 0.7, uv.x)).mul(uv.y).mul(S.strength);
        m.transparent = true; m.depthWrite = false; m.side = three.DoubleSide; // a custom material is single-sided unless told
        return m;
      });
    } catch (e) { console.warn('Car controller: plain tyre marks (' + (e && e.message) + ')'); }
    const strips = [];
    try {
      for (let wheel = 0; wheel < 4; wheel++) {
        const vertices = new Float32Array(QUADS * 12), uvs = new Float32Array(QUADS * 8), normals = new Float32Array(QUADS * 12), indices = [];
        for (let q = 0; q < QUADS; q++) {
          // Unused quads are folded to a point, half of them far away on each side: nothing is drawn, and the strip's
          // bounds are wide from the start, so it is not culled when the marks are laid far from the origin.
          for (let v = 0; v < 4; v++) { vertices[q * 12 + v * 3] = q % 2 ? 1e6 : -1e6; vertices[q * 12 + v * 3 + 1] = height; vertices[q * 12 + v * 3 + 2] = q % 2 ? 1e6 : -1e6; normals[q * 12 + v * 3 + 1] = 1; uvs[q * 8 + v * 2] = v % 2; }
          indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2); // facing up: (left, right, next left) turns anticlockwise seen from above
        }
        const made = await spline.createObject('CustomMesh', { name: 'Car tyre mark', vertices, uvs, normals, indices, material });
        strips.push({ id: made.id, vertices, uvs, next: 0, laid: 0, last: null });
      }
    } catch (e) { console.warn('Car controller: no tyre marks (' + (e && e.message) + ')'); return; }
    const lay = (strip, q, corner, x, z, heat) => { strip.vertices[q * 12 + corner * 3] = x; strip.vertices[q * 12 + corner * 3 + 2] = z; strip.uvs[q * 8 + corner * 2 + 1] = heat; };
    car.eachFrame(() => {
      if (car.pose.atRest) { // back in the showroom: wipe the floor
        for (const strip of strips) if (strip.laid) { for (let q = 0; q < QUADS; q++) for (let corner = 0; corner < 4; corner++) lay(strip, q, corner, q % 2 ? 1e6 : -1e6, q % 2 ? 1e6 : -1e6, 0); strip.laid = 0; strip.next = 0; strip.last = null; spline.updateObject(strip.id, { geometry: { vertices: strip.vertices, uvs: strip.uvs } }); }
        return;
      }
      for (let wheel = 0; wheel < 4; wheel++) {
        const strip = strips[wheel], slide = wheel < 2 ? out.slideFront : Math.max(out.slideRear, out.wheelSpin, out.locked);
        const heat = Math.min(1, Math.max(0, (slide - S.from) / (1 - S.from)));
        if (heat <= 0) { strip.last = null; continue; }
        const contact = car.wheelContact(wheel), here = { at: contact.place, left: [contact.place[0] - contact.axle[0] * half, contact.place[2] - contact.axle[2] * half], right: [contact.place[0] + contact.axle[0] * half, contact.place[2] + contact.axle[2] * half], heat };
        const moved = strip.last ? Math.hypot(here.at[0] - strip.last.at[0], here.at[2] - strip.last.at[2]) : 0;
        if (!strip.last || moved > 3 * UNIT) { strip.last = here; continue; } // a first point, or a jump (restart): no mark across it
        if (moved < 0.25 * UNIT) continue;
        const q = strip.next, before = strip.last;
        lay(strip, q, 0, before.left[0], before.left[1], before.heat); lay(strip, q, 1, before.right[0], before.right[1], before.heat);
        lay(strip, q, 2, here.left[0], here.left[1], heat); lay(strip, q, 3, here.right[0], here.right[1], heat);
        strip.next = (q + 1) % QUADS; strip.laid++; strip.last = here;
        spline.updateObject(strip.id, { geometry: { vertices: strip.vertices, uvs: strip.uvs } });
      }
    });
  }

  // --- Speed lines --------------------------------------------------------------------------------------------------
  // Drawn on a 2D canvas over the scene, not in it: strands run outward from the point the road vanishes at, only
  // at the edges of the frame (never over the car, never in the upper part where they read as rain), and only above
  // `fromKmh`. A soft vignette closes in with them. The chase camera's lens cannot be changed, so this and the
  // camera's own pull-back are what say "fast".
  function speedLines(P) {
    const canvas = document.getElementById('car-fx'), pen = canvas.getContext('2d'), strands = [];
    const aim = () => (-0.1 + Math.random() * 1.2) * Math.PI; // sideways and downward on screen, not upward
    for (let i = 0; i < P.strands; i++) strands.push({ angle: aim(), along: Math.random(), pace: 0.6 + Math.random() * 0.8, long: 0.5 + Math.random() });
    let shown = 0, drawn = false;
    car.eachFrame((dt, driving) => {
      const from = P.fromKmh / 3.6, rush = driving ? Math.min(1, Math.max(0, (out.speed - from) / Math.max(car.topSpeed - from, 1))) : 0;
      shown = damp(shown, rush, 4, dt);
      if (shown < 0.01) { if (drawn) { pen.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } return; }
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      pen.clearRect(0, 0, w, h); drawn = true;
      if (P.vignette > 0) {
        const shade = pen.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) / 2);
        shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,' + (P.vignette * shown).toFixed(3) + ')');
        pen.fillStyle = shade; pen.fillRect(0, 0, w, h);
      }
      const cx = w * P.focus[0], cy = h * P.focus[1], inner = P.clear * Math.min(w, h), reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) - inner;
      pen.strokeStyle = P.colour; pen.lineCap = 'round';
      for (const strand of strands) {
        strand.along += dt * strand.pace * (0.6 + shown) * 1.6;
        if (strand.along > 1) { strand.along -= 1; strand.angle = aim(); }
        const start = inner + reach * strand.along, end = start + reach * 0.22 * strand.long * (0.4 + shown), c = Math.cos(strand.angle), s = Math.sin(strand.angle);
        pen.globalAlpha = P.strength * shown * Math.sin(Math.PI * strand.along); pen.lineWidth = 1 + 2 * strand.along;
        pen.beginPath(); pen.moveTo(cx + c * start, cy + s * start); pen.lineTo(cx + c * end, cy + s * end); pen.stroke();
      }
      pen.globalAlpha = 1;
    });
  }
}
