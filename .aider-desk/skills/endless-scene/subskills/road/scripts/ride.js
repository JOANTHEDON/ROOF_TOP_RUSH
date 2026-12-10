async function ride() {
  await spline.ready;
  const roots=await Promise.all(Array.from({length:CFG.sections},(_,i)=>spline.findObjectByName('Road Section '+i)));
  if (roots.some(root=>!root)) throw new Error('Build every numbered road section before starting Play.');
  const camera=await spline.findObjectByName('Road Camera');
  const skyline=CFG.bendAmplitude ? await spline.findObjectByName('Horizon Gardens') : null;
  const eye=CFG.camera.eye, aim=CFG.camera.aim;
  const direction=aim.map((v,i)=>v-eye[i]);
  const length=Math.hypot(...direction);
  let phase=0, elapsed=0, previous;
  function frame(now) {
    const dt=previous===undefined?0:Math.min(.1,Math.max(0,(now-previous)/1000));
    previous=now;
    elapsed=(elapsed+dt)%14;
    phase=advanceStation(phase,dt*CFG.speedKmh/3.6,CFG);
    for(let i=0;i<roots.length;i++){
      spline.updateObject(roots[i].id,sectionPose(i,phase,CFG));
    }
    if(skyline){
      const yaw=Math.atan(trackSlope(phase,CFG)), lateral=trackOffset(phase,CFG)*CFG.unitsPerMetre;
      spline.updateObject(skyline.id,{rotation:{y:yaw*180/Math.PI},position:{x:-Math.sin(yaw)*lateral,y:0,z:-Math.cos(yaw)*lateral}});
    }
    if(camera && CFG.speedKmh>0 && CFG.cameraPush>0){
      const push=.5*(1-Math.cos(elapsed*2*Math.PI/14))*CFG.cameraPush;
      const p=eye.map((v,i)=>(v+push*direction[i]/length)*CFG.unitsPerMetre);
      spline.updateObject(camera.id,{position:{x:p[0],y:p[1],z:p[2]}});
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange',()=>{previous=undefined;});
  requestAnimationFrame(frame);
}
ride().catch(error=>{
  const msg=document.createElement('output');
  msg.textContent=String(error.message||error);
  document.body.appendChild(msg);
});
