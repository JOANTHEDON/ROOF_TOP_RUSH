      // --- Gait driver: rigged GLB animals whose walk / trot / gallop follows the motion the host gives them. Each hoof
      // is locked in the world while it is down and the leg reaches it by IK, so hooves never slide. Settings are
      // frozen (GAIT_ANIMALS); what is found or computed at load lives in gaitRt. Problems show as a red banner in Play.
      // Needs from the host document, in scope: `spline`, `beacon(text)`, `GAIT_UNIT` (scene units per metre).
      // Each frame the host calls gaitStep(dt, place): place(def) -> { local: { x, y, z, yaw }, world: { x, z, yaw } }
      // where `local` is the animal group's transform in its parent (units, yaw in degrees) and `world` is the same
      // origin in the world (units, yaw in radians about +y, forward = (cos yaw, 0, -sin yaw)).
      const GAIT_ANIMALS = Object.freeze([ // ADAPT: one entry per imported GLB (its group name, its bone prefix)
        Object.freeze({ name: 'Horse Near', bone: 'hn', phase: 0 }),
        Object.freeze({ name: 'Horse Off', bone: 'ho', phase: 0.13 }), // a pair in perfect unison looks mechanical
      ]);
      const gaitRt = { ok: false, animals: [], problems: [], slip: 0, told: 0, tellT: 0 };
      const gaitAlert = (lines) => {
        let el = document.getElementById('gait-alert');
        if (!lines.length) { if (el) el.remove(); return; }
        beacon('gait: ' + lines.join(' | '));
        if (!el) { el = document.createElement('div'); el.id = 'gait-alert'; el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#b00020;color:#fff;font:600 13px/1.5 system-ui;padding:8px 14px;white-space:pre-wrap'; document.body.appendChild(el); }
        el.textContent = 'Gait rig check failed\n' + lines.join('\n');
      };
      const GG = makeGait(GAIT_RIG, GAITS);
      { // integrity: the solver, rig and settings as they reached Play, hashed (compare with build_block.py's output)
        const txt = makeGait.toString() + JSON.stringify(GAIT_RIG) + JSON.stringify(GAITS); let h = 2166136261;
        for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
        beacon('gait: integrity ' + txt.length + ' chars, hash ' + h.toString(16));
      }
      {
        const xyz = (o) => [o.position.x, o.position.y, o.position.z];
        const HJ = GAIT_RIG.joints, rootM = HJ.Root, hipLen = Math.hypot(...HJ.HipL.map((v, i) => v - HJ.Pelvis[i]));
        for (const A of GAIT_ANIMALS) {
          const R = { def: A, id: null, bones: {}, rest: {}, u: 0, st: Object.assign(GG.state(), { phase: A.phase || 0 }), sent: null };
          const o = await spline.findObjectByName(A.name);
          if (!o) { gaitRt.problems.push(`'${A.name}' not found (drop its GLB in the scene and rename its group '${A.name}')`); continue; }
          R.id = o.id;
          await Promise.all(GAIT_RIG.bones.map((b) => spline.findObjectByName(A.bone + b.name).then((bo) => { if (bo) { R.bones[b.name] = bo.id; R.rest[b.name] = xyz(bo); } }, () => {})));
          const miss = GAIT_RIG.bones.filter((b) => !R.bones[b.name]).map((b) => A.bone + b.name);
          if (miss.length) { gaitRt.problems.push(`${A.name}: ${miss.length} of ${GAIT_RIG.bones.length} bones missing (${miss.slice(0, 3).join(', ')})`); continue; }
          // units per metre inside the GLB group (the import rescales it), from two bones: they must agree, Root in place
          const u = R.rest.Root[1] / rootM[1], u2 = Math.hypot(...R.rest.FemurL) / hipLen;
          const off = Math.hypot(R.rest.Root[0] / u - rootM[0], R.rest.Root[2] / u - rootM[2]);
          if (!(u > 1 && u < 5000) || Math.abs(u2 / u - 1) > 0.02 || off > 0.01) { gaitRt.problems.push(`${A.name}: rig mismatch (${u.toFixed(1)} units/m from Root, ${u2.toFixed(1)} from FemurL, Root ${(off * 100).toFixed(1)} cm off)`); continue; }
          R.u = u; gaitRt.animals.push(R);
          spline.updateObject(R.id, { scale: { x: GAIT_UNIT / u, y: GAIT_UNIT / u, z: GAIT_UNIT / u } });
        }
        gaitRt.ok = !gaitRt.problems.length && gaitRt.animals.length === GAIT_ANIMALS.length;
        gaitAlert(gaitRt.problems);
        beacon('gait: ' + (gaitRt.ok ? 'ok, ' + gaitRt.animals.length + ' animals, ' + gaitRt.animals.map((R) => R.u.toFixed(1)).join('/') + ' units/m in the GLB' : 'off'));
      }
      const gaitEul = (M) => { const D = 180 / Math.PI; return { x: Math.atan2(-M[1][2], M[2][2]) * D, y: Math.asin(Math.max(-1, Math.min(1, M[0][2]))) * D, z: Math.atan2(-M[0][1], M[0][0]) * D }; }; // Spline Euler XYZ: R = Rx Ry Rz
      const gaitStep = (dt, place) => {
        if (!gaitRt.ok || dt <= 0) return;
        let slip = 0;
        for (const R of gaitRt.animals) {
          const P = place(R.def), W = { x: P.world.x / GAIT_UNIT, z: P.world.z / GAIT_UNIT, yaw: P.world.yaw };
          const o = GG.update(R.st, dt, W), q = R.st;
          const key = [P.local.x, P.local.y, P.local.z, P.local.yaw].map((v) => v.toFixed(3)).join();
          // an animal standing still in a still place sends nothing
          if (q.still > 1.5 && Object.values(q.legs).every((l) => l.stance) && R.sent === key) continue;
          R.sent = key;
          spline.updateObject(R.id, { position: { x: P.local.x, y: P.local.y, z: P.local.z }, rotation: { x: 0, y: P.local.yaw, z: 0 } });
          for (const b of GAIT_RIG.bones) {
            const D = o.D[b.name], L = b.parent ? GG.mm(GG.mT(o.D[b.parent]), D) : D, patch = { rotation: gaitEul(L) };
            if (!b.parent) { const r0 = R.rest.Root, j = GAIT_RIG.joints.Root; patch.position = { x: r0[0] + (o.root[0] - j[0]) * R.u, y: r0[1] + (o.root[1] - j[1]) * R.u, z: r0[2] + (o.root[2] - j[2]) * R.u }; }
            spline.updateObject(R.bones[b.name], patch);
          }
          if (window.GAIT_LAB) { // lab: hoof drawn by the bones vs its world lock while it is down
            const fk = GG.fkHeads(o);
            for (const k in q.legs) if (q.legs[k].stance && q.legs[k].age > 0.02) { const t = GG.toWorld(W, fk.toes[k]), l = q.legs[k].lock; slip = Math.max(slip, Math.hypot(t[0] - l[0], t[1] - l[1], t[2] - l[2])); }
          }
        }
        gaitRt.slip = Math.max(gaitRt.slip, slip);
        if (window.GAIT_LAB && gaitRt.told < 30) {
          gaitRt.tellT += dt;
          if (gaitRt.tellT > 1) { const q = gaitRt.animals[0].st; gaitRt.tellT = 0; gaitRt.told++; beacon(`gait: ${q.gait} v ${q.v.toFixed(2)} m/s cadence ${(q.f || 0).toFixed(2)} Hz stride ${(q.S || 0).toFixed(2)} m slip ${(gaitRt.slip * 1000).toFixed(1)} mm steps ${q.stats.steps} forced ${q.stats.forced}`); gaitRt.slip = 0; }
        }
      };
