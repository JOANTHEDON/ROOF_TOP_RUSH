// Native material assets stay editable. The grain tile is local to this file.
const asphalt = generateTexture('Road Aggregate', (ctx, {size,rng}) => {
  ctx.fillStyle='#69656a';
  ctx.fillRect(0,0,size,size);
  for(let i=0;i<9500;i++){
    const tone=Math.floor(62+rng()*87);
    ctx.fillStyle='rgb('+tone+','+(tone-3)+','+(tone+2)+')';
    ctx.fillRect(rng()*size,rng()*size,.4+rng()*2.5,.4+rng()*1.7);
  }
},256);
for(const key of Object.keys(CFG.palette)){
  const sample=mesh('Cube',{width:1,height:1,depth:1});
  color(CFG.palette[key]);
  const glossy=['Glazing','Window','Ceramic','Alloy'].includes(key);
  shading({category:'physical',roughness:glossy?.31:.78,metalness:key==='Alloy'?.45:.03});
  if(key==='Asphalt') layer('texture',{image:asphalt.id,projection:'uv',alpha:.65});
  if(key==='Glazing') opacity(.42);
  if(key==='Luminous') shading({category:'phong',emissive:'#269c86'});
  createMaterial('Road / '+key);
  remove(sample);
}
report({materialCount:Object.keys(CFG.palette).length});
