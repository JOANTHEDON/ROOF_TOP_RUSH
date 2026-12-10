import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { recipes } from './emit.mjs';

const file=process.argv[2] || new URL('../road.json',import.meta.url);
const cfg=JSON.parse(await readFile(file,'utf8'));
const outputs=await recipes(cfg);
const roots=new Map(), materials=new Set();
let meshes=0,triangles=0,current;
const dsl={
  add(type){current={type,position:{x:0,y:0,z:0}};return current;},
  mesh(){return dsl.add('sample');}, light(){return dsl.add('light');},
  rename(name){current.name=name;roots.set(name,current);},
  select(fn){return [...roots.values()].filter(fn);},
  position(p){current.position={...p};},
  createMaterial(name){materials.add(name);},
  applyMaterial(name){assert(materials.has(name),name);},
  moveInto(parent,obj){assert(parent && obj,'missing parent');obj.parent=parent;},
  generateTexture(name,draw,size){
    const context={};
    for(const method of ['fillRect','beginPath','moveTo','lineTo','stroke','arc','fill','bezierCurveTo','quadraticCurveTo','fillText']){
      context[method]=(...args)=>assert(args.filter(x=>typeof x==='number').every(Number.isFinite),'texture coordinates in '+name);
    }
    draw(context,{size,rng:()=>.4});
    return {id:name};
  }, remove(){},
  customMesh(m){
    assert(m.vertices.length>0 && m.vertices.length%3===0 && m.vertices.every(Number.isFinite),'finite vertices');
    const count=m.vertices.length/3;
    assert(m.uvs.length===count*2 && m.uvs.every(Number.isFinite),'UVs');
    assert(m.indices.length%3===0 && m.indices.every(i=>Number.isInteger(i) && i>=0 && i<count),'indices');
    meshes++;triangles+=m.indices.length/3;
    const obj=dsl.add('mesh');obj.mesh=m;return obj;
  },
};
for(const fn of ['background','fog','environment','updateLight','rotation','setPlayCamera','playControls','activateCamera','report','color','shading','layer','opacity'])dsl[fn]=()=>{};
for(const [name,body] of outputs.filter(([name])=>name.endsWith('.js'))){
  vm.runInNewContext(body,{...dsl},{filename:name,timeout:7000});
}
const roadHTML=outputs.at(-1)[1];
assert(!/localhost|127\.0\.0\.1|TEMP|fetch\(/.test(roadHTML),'lab instrumentation in runtime');
let nextFrame;
const updates=new Map();
const runtime={
  spline:{ready:Promise.resolve(),findObjectByName:async name=>roots.has(name)?{id:name}:null,
    updateObject:(id,change)=>updates.set(id,change)},
  document:{addEventListener(){},createElement(){throw new Error('ride failed to boot');}},
  requestAnimationFrame:fn=>{nextFrame=fn;}
};
const js=roadHTML.match(/<script>([\s\S]+?)<\/script>/)[1];
vm.runInNewContext(js,runtime);
await new Promise(resolve=>setImmediate(resolve));
assert.equal(typeof nextFrame,'function','animation boot');
const unit=cfg.unitsPerMetre, period=cfg.sections*cfg.length;
const amplitude=cfg.bendAmplitude||0, k=2*Math.PI/period;
const offset=s=>amplitude*(1-Math.cos(k*s));
const slope=s=>amplitude*k*Math.sin(k*s);
const near=(actual,expected,label,epsilon=1e-6)=>assert(Math.abs(actual-expected)<epsilon,label);
const endpoints=[];
for(let i=0;i<cfg.sections;i++){
  const name='Road Section '+i, root=roots.get(name), road=roots.get(name+' / Asphalt');
  assert.equal(road.parent,root,'road must move with its own section');
  const home=(i-cfg.behind)*cfg.length, ends=[[],[]], {vertices,uvs}=road.mesh;
  near(root.position.z,offset(home)*unit,'editor bend placement');
  const topCuts=new Set();
  for(let j=0;j<vertices.length/3;j++){
    const [x,y,z]=vertices.slice(3*j,3*j+3);
    assert(y<=0,'tyre contact surface');
    near(z,unit*(uvs[2*j+1]*2+offset(home+x/unit)-offset(home)),'road geometry follows centreline');
    if(y!==0)continue;
    topCuts.add(x.toFixed(5));
    if(Math.abs(x)<1e-6) ends[0].push(z);
    if(Math.abs(x-cfg.length*unit)<1e-6) ends[1].push(z);
  }
  if(amplitude)assert(topCuts.size>=Math.ceil(cfg.length/2)+1,'road bend needs intermediate vertices');
  assert(ends.every(e=>e.length>=2),'open end of slab');
  endpoints.push(ends.map(e=>[Math.min(...e),Math.max(...e)]));
}
// Integrate the centreline independently of the ride's time step.
const metric=s=>Math.hypot(1,slope(s));
let arcLength=0;
for(let n=0;n<2048;n++)arcLength+=metric((n+.5)*period/2048)*period/2048;
const speed=cfg.speedKmh/3.6, cycleSeconds=speed?arcLength/speed:0;
const samples=Math.min(60000,Math.ceil((speed?2.2*cycleSeconds:1)*60)+3);
const span=(v)=>((v%period)+period)%period;
const clearance=Math.max(4,5-cfg.camera.eye[0]), start=-cfg.behind*cfg.length-clearance;
const sectionPose=vm.runInNewContext('sectionPose',runtime);
const advance=vm.runInNewContext('advanceStation',runtime);
function project(p,lx,lz) {
  const yaw=p.rotation.y*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw);
  return [p.position.x+c*lx+s*lz,p.position.z-s*lx+c*lz];
}
let station=0,wraps=0,previous,maximumGap=0;
for(let frame=0;frame<samples;frame++){
  nextFrame(frame*1000/60);
  if(frame){
    const next=advance(station,speed/60,cfg);
    const delta=span(next-station);
    const travelled=delta*(metric(station)+4*metric(station+delta/2)+metric(station+delta))/6;
    near(travelled,speed/60,'speed measured along the road',.0002);
    station=next;
  }
  const yaw=Math.atan(slope(station)),c=Math.cos(yaw),s=Math.sin(yaw);
  const poses=Array.from({length:cfg.sections},(_,i)=>updates.get('Road Section '+i));
  const positions=poses.map((p,i)=>{
    const home=(i-cfg.behind)*cfg.length;
    near(p.rotation.y,yaw*180/Math.PI,'orientation follows road tangent');
    const dx=(c*p.position.x-s*p.position.z)/unit;
    near(dx,start+span(home-station-start),'section station');
    near((s*p.position.x+c*p.position.z)/unit,offset(home)-offset(station),'section lateral position');
    return dx;
  });
  const order=poses.map((_,i)=>i).sort((a,b)=>positions[a]-positions[b]);
  for(let n=1;n<order.length;n++){
    const i=order[n-1],j=order[n];
    for(let side=0;side<2;side++){
      const end=project(poses[i],cfg.length*unit,endpoints[i][1][side]);
      const begin=project(poses[j],0,endpoints[j][0][side]);
      const gap=Math.hypot(end[0]-begin[0],end[1]-begin[1])/unit;
      maximumGap=Math.max(maximumGap,gap);
      near(gap,0,'asphalt edges separate during handoff');
    }
  }
  if(previous)for(let i=0;i<cfg.sections;i++)if(positions[i]-previous[i]>cfg.length)wraps++;
  previous=positions;
}
for(let i=0;i<cfg.sections;i++){
  const boundary=i*cfg.length+clearance;
  const getX=(station)=>{
    const p=sectionPose(i,station,cfg),yaw=p.rotation.y*Math.PI/180;
    return (Math.cos(yaw)*p.position.x-Math.sin(yaw)*p.position.z)/unit;
  };
  const before=getX(boundary-.0001),after=getX(boundary+.0001);
  assert(before+cfg.length<cfg.camera.eye[0],'rear reset clearance');
  near(after-before,period-.0002,'wrap distance');
}
assert(!updates.has('Vehicle Anchor'),'anchor must stay fixed');
assert(roots.has('Vehicle Anchor')&&!roots.get('Vehicle Anchor').parent,'independent anchor');
if(!speed||!cfg.cameraPush)assert(!updates.has('Road Camera'),'fixed camera');
if((samples-1)*speed/60>=arcLength)assert(wraps>=cfg.sections,'road never wrapped');
console.log(JSON.stringify({setting:cfg.setting,amplitude,sections:cfg.sections,meshes,triangles,frames:samples,wraps,
  distanceMetres:+arcLength.toFixed(2),cycleSeconds:+cycleSeconds.toFixed(2),maximumGapMetres:+maximumGap.toFixed(8)}));
