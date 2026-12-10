// Example design: a timber garden shed (a small building: walls with openings, gable ends, a pitched roof, a door on
// its hinge, windows in their reveals, a gutter and a downpipe, a wall lamp). Metres, +Y up, X along the front, +Z
// out of the front; the origin is on the ground under the middle. Copy this folder, measure your reference, change
// the numbers: the door (about 2.0 m with its frame) is the usual known size for the scale.
const PREFIX = 'Shed ', UNIT = 100;
const MATERIALS = {
  Concrete: { color: '#8a8780', roughness: 0.9, metalness: 0 },
  Timber: { color: '#6b5a48', roughness: 0.8, metalness: 0 },
  Trim: { color: '#e8e4da', roughness: 0.6, metalness: 0 },
  Roof: { color: '#3a3836', roughness: 0.9, metalness: 0 },
  Glass: { color: '#1c2a33', roughness: 0.05, metalness: 0 },
  Iron: { color: '#2a2a2a', roughness: 0.5, metalness: 0.8 },
  Zinc: { color: '#8d9497', roughness: 0.4, metalness: 0.7 },
  Lamp: { color: '#ffd39a', emissive: true },
};
const B = { W: 2.4, D: 1.8, base: 0.12, H: 2.0, t: 0.08 };       // footprint, plinth, eaves height above it, wall
const ROOF = { pitch: 30, over: 0.18, t: 0.04 };
ROOF.rise = B.D / 2 * Math.tan(rad(ROOF.pitch));
ROOF.eaveY = B.base + B.H - ROOF.over * Math.tan(rad(ROOF.pitch)); // the underside at the eave's edge
// Openings in wall-local metres (x along the wall from its left end seen from outside, y up from the plinth).
const DOOR = { x0: 0.30, x1: 1.10, y0: 0, y1: 1.90 };
const WIN_FRONT = { x0: 1.50, x1: 2.10, y0: 0.90, y1: 1.50 };
const WIN_SIDE = { x0: 0.57, x1: 1.07, y0: 1.00, y1: 1.50 };
// Wall frames: local x along the wall, y up from the plinth, z through it (+z out). Each is a rotation: no mirror.
const FRONT = p => [p[0] - B.W / 2, B.base + p[1], B.D / 2 - B.t / 2 + p[2]];
const BACK = p => [B.W / 2 - p[0], B.base + p[1], -B.D / 2 + B.t / 2 - p[2]];
const RIGHT = p => [B.W / 2 - B.t / 2 + p[2], B.base + p[1], B.D / 2 - B.t - p[0]];
const LEFT = p => [-B.W / 2 + B.t / 2 - p[2], B.base + p[1], -B.D / 2 + B.t + p[0]];
// Joints buried on purpose: the ridge board over the slabs' meeting, the sills let into the wall under each window,
// the lantern's glass held in its base and hood.
const JOINTS = [['Ridge', 'Roof'], ['Window frames', 'Walls'], ['Lamp glass', 'Lamp']];
