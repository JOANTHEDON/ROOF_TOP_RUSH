# Profile: dry summer grassland (an example)

A Mediterranean high summer: tall golden grass, sparse flower drifts, low cushions of thyme, fields of ripe wheat, an
ochre track, a high midday sun. It was built from two references (a landscape and a plant sheet) by the procedure in
`SKILL.md`, and is kept as a worked example of that procedure, not as a preset to copy for every dry meadow: start
from the user's own references or description, and use this only to see which settings move the meadow where.

![A dry summer grassland: golden grass, wheat, thyme cushions, an ochre track](../../examples/meadow-dry-summer.jpg)

## What made it dry and golden

| Setting | Default (temperate) | Here | Why |
|---|---|---|---|
| `MEADOW_TURF` | `#5d7a3e` | `#685634` | the meadow's measured colour, a notch darker (see below) |
| `FLORA_SEASON.start`, `straw` | 0.4, [0.02, 0.3] | 0.9, [0.15, 0.55] | late season: most blades straw |
| `FLORA_GRASS.len`, `tall` | [31, 82], 0.07 | [36, 98], 0.32 | a tall, dense grass mass instead of a lawn with tufts |
| `FLORA_EARS.share`, `zone` | 0.45, [0.42, 0.68] | 0.75, [0.3, 0.55] | seed heads nearly everywhere |
| `MEADOW_FIELDS.share` | 0 | 0.35 (`col` a bright gold) | wheat fields, brighter than the meadow so they read as fields |
| `MEADOW_LANE` | narrow brown footpath | a cart track 50 to 72 wide, ochre dirt, pale stone | the track measured on the reference |

The profile:

```js
const MEADOW_PROFILE = meadowFreeze({
  name: 'Dry summer grassland',
  drifts: [['blueCornflower', 0.02], ['yarrow', 0], ['thyme', -0.02], ['yellowDaisy', -0.04], ['redPoppy', -0.06]],
  ears: 'goldenGrass',
  tall: [],
  field: 'wheat',
});
```

`redPoppy`, `blueCornflower` and `yellowDaisy` are `petals` species like the default's poppy, cornflower and daisy,
with the sheet's colours. The others (colours measured on the plant sheet):

```js
  thyme: { kind: 'cushion', len: 3, w: 62, h: 26, stem: 0.3, dot: 2.6, bloom: 0.85, col: ['#c98a9a', '#a8707f', '#56591b', '#818439'] },
  wheat: { kind: 'ear', len: 105, w: 8, h: 20, stem: 0.7, body: 16, rows: 12, awn: 5, spread: 0.15, col: ['#e4aa59'] },
  goldenGrass: { kind: 'ear', len: 96, w: 7, h: 22, stem: 0.6, body: 15, rows: 10, awn: 6, spread: 0.32, col: ['#c8995a'] },
  yarrow: { kind: 'umbel', len: 70, w: 20, stem: 1.2, lobes: [9, 0.72, 0.95, 0.35], col: ['#fdfdfd', '#dad1b9', '#edb75c'] },
```

The scene (a high sun, Spline's physical sky, the fog the sky's colour at the horizon):

```js
select(o => o.isLight); position({ x: 2228, y: 2972, z: -1484 }); updateLight({ intensity: 1.15, color: '#fff3e2' });
sky({ mode: 'physical', timeOfDay: 12, weather: 'clear', clouds: true, lighting: false, exposure: 0.85 });
background('#a9bfd8'); fog({ useBackgroundColor: true, near: 2500, far: 9500 });
environment({ ambient: { color: '#d4dbe6', intensity: 0.5 } });
```

## What the measuring showed

- The first build was overexposed (land hue 49, lightness 0.69, saturation 0.91 against the reference's 36 / 0.47 /
  0.43): bright channels clipped and the gold turned lemon. Less light and a darker turf brought it to 39 / 0.40 /
  0.44. Fix exposure before touching any colour.
- Seed heads and pale petals lit by a high sun come out brighter than on a flat-lit sheet: their colours went about
  10 % darker than measured.
- Wheat fields did not stand out from golden grass at the same colour: brighter, straighter and thinner stalks did it.
- A low plant (a cushion) disappears in tall grass unless it is wide (`w` 60 here) and a little taller than the turf.
- Still off: the sky is paler than the reference's deep blue (the physical sky's exposure), and the reference's
  limestone outcrops and blue hills are not part of a meadow.
