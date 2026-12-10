if(select(o=>o.name==='Street planting '+INDEX).length) throw new Error('This recipe is already present.');
// Close leaves, suspended gardens and shop fronts stay parented to their street block.
const home=(INDEX-CFG.behind)*L*unit;
const section='Road Section '+INDEX;
const parent=select(o=>o.name===section)[0];
if(!parent)throw new Error('Build '+section+' before adding its planting');
const x=L*.43, cy=5.7+.2*(INDEX%3), z=left-2.3;
const N=38, rx=L*.39,rz=6.7;
function rim(i,r,h){const a=2*Math.PI*i/N;return [x+Math.cos(a)*rx*r,h,z+Math.sin(a)*rz*r];}
function slab(){
  for(let i=0;i<N;i++){
    const j=i+1;
    face('Ceramic',rim(i,1,cy),rim(j,1,cy),rim(j,.55,cy),rim(i,.55,cy));
    face('Limestone',rim(i,1,cy+.47),rim(j,1,cy+.47),rim(j,1,cy),rim(i,1,cy));
    face('Limestone',rim(j,.55,cy+.47),rim(j,1,cy+.47),rim(i,1,cy+.47),rim(i,.55,cy+.47));
    face('Limestone',rim(j,.55,cy),rim(j,.55,cy+.47),rim(i,.55,cy+.47),rim(i,.55,cy));
    const p=rim(i,.96,cy+.46);
    fronds(p[0],p[1],p[2],.65+random()*.55,7);
    const rail=rim(i,.94,cy+1.17);
    rod('Alloy',rail,rim(j,.94,cy+1.17),.027,.027,4);
    if(i%2===0)rod('Alloy',p,rail,.026,.026,4);
    if(i%3!==0){
      const b=rim(i,1.01,cy+.28), len=.46+random()*1.8;
      for(let k=0;k<7;k++){
        const d=len*k/7;
        leaf(k%3?'Foliage':'Canopy',[b[0],b[1]-d,b[2]],[b[0]+Math.sin(k*2)*.16,b[1]-d-.25,b[2]+.12],.09);
      }
    }
  }
  for(const off of [-.54,.52]){
    const px=x+off*rx;
    rod('Ceramic',[px,.18,left-2.8],[px+1.3,cy,left+.4],.3,.8,10);
    treeAt(px,cy+.45,z+1.4,3.6+random()*1.2);
  }
}
if(INDEX%2===1)slab();
function floweringBed(x,z,span){
  for(let k=0;k<35;k++){
    const px=x+(random()-.5)*span,pz=z+(random()-.5)*.82,ht=.45+random()*.73;
    fronds(px,.3,pz,.48+random()*.45,5);
    if(k%3===0){
      rod('Foliage',[px,.35,pz],[px,ht+.28,pz],.025,.014,4);
      for(let t=0;t<4;t++)leaf('Amber',[px,ht+.14,pz],[px+Math.cos(t*1.57)*.14,ht+.32,pz+Math.sin(t*1.57)*.14],.075);
    }
  }
}
floweringBed(L*.55,right+1.6,L*.8);
for(let i=0;i<4;i++){
  const px=L*(.13+i*.24),pz=right+2.8;
  const h=2.5+random()*.38;
  for(let k=0;k<10;k++){
    const a=k*2.4,rad=.7+random()*.54;
    rod('Bark',[px,.23,pz],[px+.12,h,pz],.065,.045,5);
    leaf(k%3?'Foliage':'Canopy',[px+.12,h,pz],[px+Math.cos(a)*rad,h+.38+random()*.73,pz+Math.sin(a)*rad],.20);
  }
}
for(let j=0;j<5;j++){
  const px=L*(j+.46)/5, pz=right+3.31;
  box('Steel',px,2.22,pz,3.35,1.17,.10);
  box('Amber',px,2.22,pz-.062,3.17,.99,.03);
  const y=2.16;
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4,b=(k+1)*Math.PI/4;
    rod('Screen',[px+.31*Math.cos(a),y+.31*Math.sin(a),pz-.09],[px+.31*Math.cos(b),y+.31*Math.sin(b),pz-.09],.027,.027,4);
  }
  for(let k=0;k<3;k++)box('Screen',px+.88,2.41-k*.14,pz-.09,.70-k*.12,.035,.025);
}
const street=add('Empty');rename('Street planting '+INDEX);position({x:home,y:0,z:trackOffset(station,CFG)*unit});moveInto(parent,street);
for(const key of Object.keys(buckets)){
  const obj=customMesh(buckets[key]);rename('Street planting '+INDEX+' / '+key);
  position({x:home,y:0,z:trackOffset(station,CFG)*unit});applyMaterial('Road / '+key);moveInto(street,obj);
}
