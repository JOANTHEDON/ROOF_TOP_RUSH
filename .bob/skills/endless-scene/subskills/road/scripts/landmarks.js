if(select(o=>o.name==='Horizon Gardens').length) throw new Error('This recipe is already present.');
// These buildings stay on the horizon while the near road passes beneath the camera.
const N=36;
function blade(x,y,z,size,mat) {
  const root=[x,y,z], tip=[x,y+size*1.1,z+size*.46];
  const point=(t,edge)=>{
    const span=.26*size*Math.pow(Math.sin(Math.PI*t),.75)*edge;
    return [x,y+size*1.1*t-span*.4,z+size*.46*t+span];
  };
  rod(mat,root,tip,size*.008,size*.003,6);
  for(let i=0;i<16;i++){
    const next=(i+1)/16, t=i/16;
    for(const edge of [-1,1])rod(mat,point(t,edge),point(next,edge),size*.009,size*.005,5);
    if(i>1&&i%2===0) for(const edge of [-1,1])
      rod(mat,point(t,0),point(Math.min(.99,t+.15),edge),size*.006,size*.002,4);
  }
}
function needle(x,z,h,r){
  for(let i=0;i<4;i++){
    const y=h*.22*i,radius=r*(1-i*.1);
    rod('Facade',[x,y,z],[x,y+h*.24,z],radius,radius*.96,12);
    for(let j=0;j<5;j++)rod(j===4?'Limestone':'Window',[x,y+j*h*.043,z],[x,y+j*h*.043+.46,z],radius+.06,radius+.06,12);
    for(let k=0;k<10;k++){
      const a=k*Math.PI/5,px=x+Math.cos(a)*radius,pz=z+Math.sin(a)*radius;
      rod('Alloy',[px,y,pz],[px,y+h*.22,pz],.095,.095,4);
    }
  }
  rod('Window',[x,h*.87,z],[x,h*1.05,z],r*.58,r*.52,10);
  rod('Steel',[x,h,z],[x,h*1.15,z],.16,.08,6);
}
if(CFG.bendAmplitude){
  // Keep matte silhouettes clear of both edges of the full swept road.
  const far=CFG.fogFar*.79, outside=2*CFG.bendAmplitude+right+12;
  needle(far,-24,39,4.4);
  needle(far+11,outside,48,4.6);
  needle(far+18,-39,55,5);
  needle(far+26,outside+10,54,5.2);
  needle(far+32,-15,34,2.1);
  needle(far+39,outside+21,63,6.2);
} else {
  needle(76,-12,35,4.4);
  needle(90,16,43,4.6);
  needle(108,-22,52,5);
  needle(115,5,45,2.7);
  needle(114,-4,29,2.1);
  needle(126,29,63,6.2);
  box('Ceramic',89,18,1.5,3.55,.88,34);
  box('Limestone',89,18.8,1.5,4.1,.92,34);
  box('Foliage',89,19.43,1.5,3.62,.5,33.5);
  box('Steel',71.52,12.6,-12,.28,10.7,8.25);
  box('Screen',71.36,12.6,-12,.15,10.3,7.95);
  blade(71.26,8.45,-14.65,7.3,'Luminous');
}
const landmark=add('Empty');rename('Horizon Gardens');
for(const key of Object.keys(buckets)){
  const obj=customMesh(buckets[key]); rename('Horizon / '+key);
  position({x:0,y:0,z:0}); applyMaterial('Road / '+key);moveInto(landmark,obj);
}
