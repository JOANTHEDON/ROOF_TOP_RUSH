// WELD: fuse chunk meshes into ONE watertight mesh (run after all chunks exist, separate call).
// Chunks from MESHC share bit-identical seam vertices, so a position-keyed merge closes them.
// Then decimate the welded mesh in the NEXT call. Never decimate chunks individually:
// each chunk collapses its border differently and the seam cracks.
const CHUNKS = ['Part Chunk 1', 'Part Chunk 2', 'Part Chunk 3']; // edit
const OUT = 'Part Casting', MAT = 'Part Material', PIVOT = 'Part Pivot';  // edit
const TOL = 1e-5; // world units; keep far below h and the smallest intentional gap
const P = [], N = [], I = []; const map = new Map();
for (const nm of CHUNKS) {
  const G = getGeometry(nm, { space: 'world' }); const V = G.vertices, Nn = G.normals, Ix = G.indices;
  const loc = new Int32Array(V.length / 3);
  for (let i = 0; i < V.length / 3; i++) {
    const k = Math.round(V[i*3]/TOL) + '_' + Math.round(V[i*3+1]/TOL) + '_' + Math.round(V[i*3+2]/TOL);
    let id = map.get(k);
    if (id === undefined) { id = P.length / 3; map.set(k, id); P.push(V[i*3], V[i*3+1], V[i*3+2]); N.push(Nn[i*3], Nn[i*3+1], Nn[i*3+2]); }
    loc[i] = id;
  }
  for (let t = 0; t < Ix.length; t++) I.push(loc[Ix[t]]);
}
const em = new Map(); let degenerate = 0;
for (let t = 0; t < I.length; t += 3) {
  const a = I[t], b = I[t+1], c = I[t+2];
  const ux=P[b*3]-P[a*3], uy=P[b*3+1]-P[a*3+1], uz=P[b*3+2]-P[a*3+2];
  const vx=P[c*3]-P[a*3], vy=P[c*3+1]-P[a*3+1], vz=P[c*3+2]-P[a*3+2];
  const cx=uy*vz-uz*vy, cy=uz*vx-ux*vz, cz=ux*vy-uy*vx;
  if (a===b || b===c || a===c || cx*cx+cy*cy+cz*cz===0) degenerate++;
  for (const [p,q] of [[a,b],[b,c],[c,a]]) {
    const k=p<q ? p+'_'+q : q+'_'+p;
    em.set(k,(em.get(k)||0)+1);
  }
}
let open=0, nonManifold=0;
em.forEach(v=>{if(v===1)open++;else if(v>2)nonManifold++;});
report({verts:P.length/3,tris:I.length/3,openEdges:open,
  nonManifoldEdges:nonManifold,degenerateTriangles:degenerate});
// For this closed casting, stop before changing the scene if topology is invalid.
if (open || nonManifold || degenerate) throw new Error('Invalid weld topology; source chunks retained');
customMesh({ vertices: P, indices: I, normals: N }); position({ x: 0, y: 0, z: 0 });
rename(OUT); applyMaterial(MAT); shading({ side: 'double' }); moveInto(PIVOT);
// Material detach trap: this shading() after applyMaterial detaches OUT from the shared material. To keep it
// shared, create MAT from a source whose side is already 'double' and drop this shading() call.
for (const nm of CHUNKS) remove(nm);
// Source chunks are removed only after the replacement was created and styled successfully.
// Next call: decimate(OUT, 0.45);  → then re-run the open-edge count; it must not grow.
// Run the weld with the assembly at rest (no pivot turned), since it reads world-space geometry.
