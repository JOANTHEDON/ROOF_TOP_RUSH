// Gait settings (read-only), tuned on a 1.6 m horse; cadences scale roughly with 1 / sqrt(leg length) for other animals. Speeds in m/s, cadence f0..f1 (Hz) between vFrom..vTo, beta = duty factor (share of the
// cycle a hoof is on the ground), stMax = longest stance the legs can reach (m), off = when each hoof lands in the cycle,
// heights in m, angles in degrees, heaveN / nodN = bobs per cycle, *Ph = phase of that bob (cycles).
const GAITS = {
  walk:   { from: 0,   vFrom: 0.6, vTo: 2.0, f0: 0.75, f1: 0.95, beta: 0.64, stMax: 0.95, off: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 },
            hFore: 0.10, hHind: 0.08, heave: 0.012, heaveN: 2, heavePh: 0.1, pitch: 0.6, pitchPh: 0, nod: 4, nodN: 2, nodPh: 0.1,
            carpus: 70, hoofFlex: 45, drop: 6, tail: 3, tailLift: 0, neckUp: 0 },
  trot:   { from: 2.1, vFrom: 2.4, vTo: 5.0, f0: 1.30, f1: 1.50, beta: 0.42, stMax: 0.95, off: { LH: 0, RF: 0.03, RH: 0.5, LF: 0.53 },
            hFore: 0.17, hHind: 0.13, heave: 0.03, heaveN: 2, heavePh: 0.9, pitch: 0.8, pitchPh: 0, nod: 2, nodN: 2, nodPh: 0.3,
            carpus: 100, hoofFlex: 70, drop: 14, tail: 5, tailLift: 12, neckUp: 4 },
  gallop: { from: 5.6, vFrom: 6.0, vTo: 11.0, f0: 1.75, f1: 2.15, beta: 0.30, stMax: 1.0, off: { LH: 0, RH: 0.11, LF: 0.40, RF: 0.50 },
            hFore: 0.24, hHind: 0.18, heave: 0.04, heaveN: 1, heavePh: 0.85, pitch: 3, pitchPh: 0.8, nod: 9, nodN: 1, nodPh: 0.35,
            carpus: 120, hoofFlex: 85, drop: 22, tail: 6, tailLift: 25, neckUp: 6 },
};
if (typeof module !== 'undefined') module.exports = { GAITS };
