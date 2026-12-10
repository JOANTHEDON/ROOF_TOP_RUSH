// An arched crop house with open bays and rows of plants at different depths.
const parent = select(o => o.name === 'Road Section ' + INDEX)[0];
const name = 'Conservatory ' + INDEX;
if (!parent || select(o => o.name === name).length) throw new Error('Check the target section before adding ' + name);
const home = (INDEX - CFG.behind) * L * unit;
const front = right + 3.1;
const back = front + 4.1;

function screen(x, y, z, width, height, material) {
  const a = x-width/2, b=x+width/2, c=y-height/2, d=y+height/2;
  face(material,[b,c,z],[a,c,z],[a,d,z],[b,d,z]);
  const uv=buckets[material].uvs;
  uv.splice(uv.length-8,8,0,0,1,0,1,1,0,1);
}
for (let j=0; j<4; j++) {
  const x=L*(j+.48)/4;
  const type=['Herbarium','Cultivar','Transit'][(j+2*INDEX)%3];
  screen(x,2.30,right+2.49,4.55,1.36,type);
}
for (let j=0; j<5; j++) {
  screen(L*(j+.46)/5,2.22,right+3.20,3.18,.995,['Transit','Cultivar','Herbarium'][(j+INDEX)%3]);
}

const bayWidth = L*.30;
for (let bay=0; bay<3; bay++) {
  const center = L*(.18 + bay*.32);
  const sill=3.25, spring=4.65, radius=bayWidth/2;
  const rise=2.85+(bay+INDEX)%3*.47;
  const point=(i,z) => {
    const a=Math.PI*i/14;
    return [center-radius*Math.cos(a),spring+rise*Math.sin(a),z];
  };
  for (let i=0; i<14; i++) {
    const a=point(i,front), b=point(i+1,front), c=point(i+1,back), d=point(i,back);
    face('Glazing',a,d,c,b); face('Glazing',b,c,d,a);
    rod('Alloy',a,b,.067,.067,6);
    if(i%2===0) rod('Steel',a,d,.035,.035,5);
  }
  for (let i=0; i<=14; i+=2) {
    const p=point(i,front);
    rod('Alloy',[p[0],sill,p[2]],p,.041,.041,6);
  }
  for(const z of [front+.35,front+1.52,front+2.68]) {
    const y=3.52 + (z-front)*.49;
    box('Steel',center,y,z,bayWidth*.90,.095,.64);
    box('Limestone',center,y+.10,z,bayWidth*.86,.15,.47);
    for(let k=0; k<15; k++) {
      const x=center+bayWidth*.82*((k+.5)/15-.5);
      const h=.26+.23*random();
      for(let f=0;f<7;f++) {
        const a=2.4*f+random()*.3;
        leaf((k+f)%4 ? 'Foliage' : 'Canopy', [x,y+.18,z],
          [x+h*Math.cos(a),y+.19+h*(.5+random()),z+h*Math.sin(a)],.048+.045*random());
      }
    }
  }
}
const root=add('Empty');
rename(name); position({x:home,y:0,z:trackOffset(station,CFG)*unit}); moveInto(parent,root);
for (const material of Object.keys(buckets)) {
  const obj=customMesh(buckets[material]);
  rename(name+' / '+material); position({x:home,y:0,z:trackOffset(station,CFG)*unit});
  applyMaterial('Road / '+material); moveInto(root,obj);
}
