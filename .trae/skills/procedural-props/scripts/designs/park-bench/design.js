// Example design: a park bench with two cast-iron ends (one filleted casting, meshed once and copied), timber slats
// whose grain runs along them, and carriage-bolt heads. Metres, +Y up, X along the seat, +Z toward the sitter; the
// origin is on the ground under the middle. The seat height (0.45 m) is the usual known size for the scale.
const PREFIX = 'Bench ', UNIT = 100;
const MATERIALS = {
  Iron: { color: '#22262a', roughness: 0.55, metalness: 0.7 },
  Wood: { color: '#8a6a4a', roughness: 0.7, metalness: 0 },
};
const BEN = { len: 1.5, endX: 0.62, endT: 0.03, bar: 0.022, slat: { w: 0.07, t: 0.03 } };
// The cast end's members in its own plane (z, y): legs, seat rail, back upright, arm and its post.
const SEAT_RAIL = [[0.22, 0.42], [-0.22, 0.40]], UPRIGHT = [[-0.17, 0.40], [-0.27, 0.82]];
const MEMBERS = [[[0.20, 0.02], [0.17, 0.42]], [[-0.22, 0.02], [-0.17, 0.41]], SEAT_RAIL, UPRIGHT, [[-0.21, 0.62], [0.23, 0.60]], [[0.18, 0.42], [0.21, 0.60]]];
const JOINTS = [['Bolts', 'Slats']];
const CONTRACTS = [{ mesh: 'Seat slats', point: 'max', at: [BEN.len / 2, 0.472, 0.235], tol: 0.02 }]; // a character sits at this height
