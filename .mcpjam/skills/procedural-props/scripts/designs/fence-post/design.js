// Example design: a security fence post with a Y outrigger for barbed strands, and the taller light post that
// carries a red warning lamp. Metres, +Y up, X along the fence line, +Z the side the barbed arms face; the origin is
// on the ground at the post's axis. Copy this folder, measure your reference, change the numbers.
const PREFIX = 'Fence ', UNIT = 100; // 100 Spline units per metre
// One shared asset per material: dark wet steel for everything, an emissive red for the lens.
const MATERIALS = {
  Steel: { color: '#3d4246', roughness: 0.45, metalness: 0.6 },
  Lens: { color: '#ff2a1c', emissive: true },
};
// Hard points, read off the reference (a post is about 2.3 m: the scale came from that).
const FK = {
  postR: 0.030, postTop: 2.30, buried: 0.40,             // the line post: a tube, 0.4 m in the ground
  bands: [0.12, 1.20, 2.16],                             // tension bands (hold the mesh and the tension wires)
  pivot: [0, 2.40, 0], angle: 40, arm: 0.55, armR: 0.016, socket: 0.11, clips: [0.22, 0.58, 0.94], // the Y outrigger
  mastR: 0.022, mast: [2.42, 3.08],                      // the light post's extension tube
  lens: { y0: 3.163, y1: 3.181, r: 0.028 },             // the lens dome: its centre is a contract (below)
};
const armDir = sg => { const a = rad(FK.angle); return [0, Math.cos(a), sg * Math.sin(a)]; };
const armUp = sg => { const a = rad(FK.angle); return [0, Math.sin(a), -sg * Math.cos(a)]; }; // the arm's top face
// Joints that are buried on purpose (pairs of name fragments): the audit does not report them.
const JOINTS = [['Post', 'Collar'], ['Arms', 'Collar'], ['Mast', 'Collar'], ['Mast', 'Housing'], ['Lens', 'Housing'], ['Bands', 'Post'], ['Clips', 'Arms']];
// Points other code relies on: a document that draws the lamp's glow reads the lens centre from here.
const CONTRACTS = [{ mesh: 'Lens', point: 'centre', at: [0, 3.186, 0], tol: 0.003 }];
