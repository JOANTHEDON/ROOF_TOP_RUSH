// Each tile spans one whole lightbox. The custom face supplies UVs in that space.
const displays = [
  ['Herbarium', '#153f3b', '#c3c577', '#fbd799', 'HERBARIUM', 'A-17'],
  ['Transit', '#232f40', '#73b9bc', '#c8e8d6', 'EAST LINE', '03'],
  ['Cultivar', '#653d20', '#e7a541', '#ffdf82', 'CULTIVAR', 'B-06']
];
for (let variant = 0; variant < displays.length; variant++) {
  const [name, ground, ink, highlight, label, id] = displays[variant];
  const texture = generateTexture('Road Display ' + name, (g, {size, rng}) => {
    const n = size;
    g.fillStyle = ground;
    g.fillRect(0, 0, n, n);
    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.globalAlpha = .28;
    for (let i = 8; i < n; i += 12) {
      g.beginPath();
      g.moveTo(i, 0); g.lineTo(i, n);
      g.moveTo(0, i); g.lineTo(n, i); g.stroke();
    }
    for (let i = 0; i < 1100; i++) {
      g.fillStyle = rng() < .5 ? ink : highlight;
      g.fillRect(rng() * n, rng() * n, 1.2, 1.2);
    }
    g.globalAlpha = 1;
    g.strokeStyle = highlight;
    g.fillStyle = highlight;
    g.lineWidth = n / 140;
    if (variant === 1) {
      for (let i = 0; i < 3; i++) {
        const y = n * (.35 + .13 * i);
        g.beginPath();
        g.moveTo(.06 * n, y); g.lineTo(.23 * n, y);
        g.lineTo(.32 * n, y - .13 * n); g.lineTo(.55 * n, y - .13 * n); g.stroke();
        for (const x of [.12, .19, .39, .49]) {
          g.beginPath(); g.arc(x*n, x<.25 ? y : y-.13*n, .009*n, 0, Math.PI*2); g.fill();
        }
      }
    } else {
      const tip = variant === 2 ? .49 : .54;
      g.beginPath();
      g.moveTo(.09*n, .77*n);
      g.bezierCurveTo(.04*n,.44*n,.23*n,.12*n,tip*n,.13*n);
      g.bezierCurveTo(.48*n,.41*n,.40*n,.76*n,.09*n,.77*n); g.stroke();
      g.beginPath(); g.moveTo(.07*n,.83*n); g.lineTo(tip*n,.13*n); g.stroke();
      for (let j = 1; j <= 12; j++) {
        const t = j/14, x = .09 + (tip-.09)*t, y = .77 - .64*t;
        const spread = .12*Math.sin(Math.PI*t);
        for (const d of [-1,1]) {
          g.beginPath(); g.moveTo(x*n,y*n);
          g.quadraticCurveTo((x+d*spread*.65)*n,(y-.018)*n,(x+d*spread)*n,(y+d*spread*.55-.075)*n); g.stroke();
        }
      }
    }
    g.fillStyle = highlight;
    g.font = 'bold 19px sans-serif'; g.fillText(id,.62*n,.37*n);
    g.font = 'bold 10px sans-serif'; g.fillText(label,.60*n,.52*n);
    g.fillStyle = ink;
    for (let j=0;j<6;j++) g.fillRect(.61*n,(.60+j*.034)*n,(.16+.13*rng())*n,1.8);
    for (let j=0;j<46;j++) g.fillRect((.055+.008*j)*n,.90*n,1+rng(),.035*n);
  },256);
  const sample = mesh('Cube',{width:1,height:1,depth:1});
  color('#ffffff');
  shading({category:'physical',roughness:.59,metalness:.08});
  layer('texture',{image:texture.id,projection:'uv',alpha:1});
  createMaterial('Road / '+name); remove(sample);
}
