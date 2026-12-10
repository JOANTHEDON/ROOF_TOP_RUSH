if(select(o=>o.name==='Street details '+INDEX).length) throw new Error('This recipe is already present.');
// Broadleaf crowns, transit shelters and a sunlit working facade.
const home=(INDEX-CFG.behind)*L*unit;
const parent=select(o=>o.name==='Road Section '+INDEX)[0];
if(!parent)throw new Error('The street block must exist first.');
function broadleaf(base,angle,s,tilt,material){
  const u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]], rows=[];
  for(let j=0;j<6;j++){
    const t=j/5, width=.20*s*Math.pow(Math.sin(t*Math.PI),.82);
    const h=base[1]+s*(tilt*t+.20*Math.sin(t*Math.PI));
    const x=base[0]+u[0]*s*t,z=base[2]+u[1]*s*t;
    rows.push([[x+v[0]*width,h-width*.25,z+v[1]*width],[x,h+.04*s*Math.sin(t*Math.PI),z],[x-v[0]*width,h-width*.38,z-v[1]*width]]);
  }
  for(let j=0;j<5;j++){
    const a=rows[j],b=rows[j+1];
    face(material,a[0],b[0],b[1],a[1]);face(material,a[1],b[1],b[2],a[2]);
    face(material,a[1],b[1],b[0],a[0]);face(material,a[2],b[2],b[1],a[1]);
  }
}
function streetTree(x,z,h){
  const fork=[x+.22,h*.52,z+.14];
  rod('Bark',[x,.16,z],fork,.22,.14,9);
  for(let b=0;b<7;b++){
    const a=b*2.4+.5*random(), r=1.4+random()*1.5;
    const end=[x+Math.cos(a)*r,h*(.70+.19*random()),z+Math.sin(a)*r];
    rod('Bark',fork,end,.10,.045,7);
    for(let k=0;k<5;k++){
      const t=a+(k-2)*.58,span=.65+.85*random();
      const tip=[end[0]+Math.cos(t)*span,end[1]+.35+random()*.52,end[2]+Math.sin(t)*span];
      rod('Bark',end,tip,.042,.015,5);
      for(let j=0;j<12;j++){
        const q=j*2.4+random()*.48, radius=.3+random()*.86;
        const center=[tip[0]+Math.cos(q)*radius,tip[1]+random()*.50,tip[2]+Math.sin(q)*radius];
        broadleaf(center,q,.34+random()*.42,-.25+.48*random(),j%3===0?'Canopy':'Foliage');
      }
    }
  }
}
streetTree(L*(INDEX%2?.66:.30),left-.9,5.6+random()*.7);
const wall=right+2.66;
for(let j=0;j<4;j++){
  const xx=L*(j+.48)/4;
  box('Steel',xx,2.30,wall,4.7,1.51,.18);
  box('Amber',xx,2.30,wall-.103,4.54,1.36,.026);
  const faceZ=wall-.135;
  for(let k=0;k<11;k++){
    const t=k/10,yy=1.84+t*.91;
    const ax=xx-.92+Math.sin(t*2*Math.PI)*.42,bx=xx-.92-Math.sin(t*2*Math.PI)*.42;
    if(k<10){
      const nt=(k+1)/10;
      for(const dir of [-1,1])rod('Screen',[xx-.92+dir*Math.sin(t*2*Math.PI)*.42,yy,faceZ],[xx-.92+dir*Math.sin(nt*2*Math.PI)*.42,1.84+nt*.91,faceZ],.023,.023,4);
    }
    if(k%2===1)box('Screen',(ax+bx)/2,yy,faceZ,Math.max(.025,Math.abs(ax-bx)),.019,.022);
  }
  for(let k=0;k<4;k++)box('Screen',xx+.63,2.63-k*.15,faceZ,1.26-.15*k,.046,.026);
}
const gx=L*.57,gz=right+9.45,ht=9.6+(INDEX%3)*2.4;
box('Facade',gx,ht/2,gz,L*.66,ht,3.2);
for(let row=0;row<3;row++) {
  const yy=3.18+row*2.45;
  for(let col=0;col<12;col++){
    const xx=gx+L*.65*((col+.5)/12-.5);
    box((col+row+INDEX)%5===0?'Alloy':'Window',xx,yy,gz-1.62,L*.65/12-.12,1.95,.06);
    if(col%3===1)box('Amber',xx,yy+.68,gz-1.68,.8,.046,.035);
  }
  box('Limestone',gx,yy-1.02,gz-.15,L*.67,.21,3.43);
}
for(let j=0;j<3;j++) {
  const h=6.14+j*.30, px=L*(.27+.015*j);
  rod('Alloy',[0,h,right+4.35],[px,h,right+4.35],.105,.105,8);
  rod('Alloy',[px,h,right+4.35],[px+.63,h+.64,right+4.35],.105,.105,8);
  rod('Alloy',[px+.63,h+.64,right+4.35],[L,h+.64,right+4.35],.105,.105,8);
}
if(INDEX%2===0){
  const x=L*.67,z=right+1.26;
  for(const off of [-2,2])rod('Ceramic',[x+off,.18,z+.45],[x+off,2.7,z+.45],.083,.083,8);
  box('Glazing',x,2.73,z,4.6,.11,1.66);
  box('Alloy',x,2.65,z-.83,4.67,.14,.07);
  for(let k=0;k<3;k++)box('Bark',x,.64,z+.33+k*.09,3.6,.09,.074);
  for(const off of [-1.32,1.32])box('Steel',x+off,.39,z+.42,.11,.46,.35);
}
for(let j=0;j<10;j++){
  const xx=L*(.04+.092*j),zz=right+2.06;
  for(let k=0;k<8;k++)broadleaf([xx,.38,zz],k*2.4+random(),.62+random()*.53,.36+random()*.5,k%4?'Foliage':'Canopy');
}
const groupName='Street details '+INDEX;
const block=add('Empty');rename(groupName);position({x:home,y:0,z:trackOffset(station,CFG)*unit});moveInto(parent,block);
for(const key of Object.keys(buckets)){
  const obj=customMesh(buckets[key]);rename(groupName+' / '+key);
  position({x:home,y:0,z:trackOffset(station,CFG)*unit});applyMaterial('Road / '+key);moveInto(block,obj);
}
