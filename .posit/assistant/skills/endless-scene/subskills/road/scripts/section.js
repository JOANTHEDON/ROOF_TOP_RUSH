function paving(){
  const slices=followsTrack?Math.ceil(L/1.5):1;
  for(let i=0;i<slices;i++)box('Asphalt',(i+.5)*L/slices,-.13,(right+left)/2,L/slices,.26,right-left);
  for(let i=0;i<6;i++)for(const z of [-1.5*w,-.5*w])
    box('Markings',(i+.3)*L/6,.013,z,L/13,.021,.12);
  for(const side of [-1,1]){
    const edge=side<0?left:right;
    for(let i=0;i<slices;i++)box('Limestone',(i+.5)*L/slices,.03,edge+side*2.5,L/slices,.32,5);
    for(let j=0;j<9;j++){
      const x=(j+.35)*L/9;
      box('Steel',x,.194,edge+side*1.1,.022,.008,2.2);
      if(j%2===0){
        box('Steel',x,.58,edge+side*.35,.17,.78,.16);
        box('Luminous',x,.83,edge+side*.35,.182,.08,.173);
      }
    }
    const x=side<0?L*.37:L*.83, z=edge+side*.82;
    rod('Steel',[x,.19,z],[x,4.5,z],.073,.055,8);
    rod('Steel',[x,4.5,z],[x,4.62,z-side*1.4],.065,.08,6);
    box('Amber',x,4.58,z-side*1.20,.15,.038,.55);
  }
}
function garden(){
  const x=L*.49,z=left-5.9;
  for(let i=0;i<4;i++){
    box('Limestone',x,.32+i*.43,z-i*.65,L*.91,.60,5.0);
    box('Ceramic',x,.51+i*.43,z-i*.65+2.505,L*.87,.12,.05);
  }
  const rz=5.4,rx=L*.43,cy=5.4+(INDEX%3)*.43, N=40;
  // The open elliptical deck has a planted rim and a visible turquoise soffit.
  function oval(i,s,h){const a=2*Math.PI*i/N;return [x+Math.cos(a)*rx*s,h,z+Math.sin(a)*rz*s];}
  for(let i=0;i<N;i++){
    const j=i+1;
    face('Limestone',oval(i,1,cy+.60),oval(j,1,cy+.60),oval(j,1,cy+.04),oval(i,1,cy+.04));
    face('Ceramic',oval(i,1,cy+.04),oval(j,1,cy+.04),oval(j,.48,cy),oval(i,.48,cy));
    face('Limestone',oval(j,.48,cy+.60),oval(j,1,cy+.60),oval(i,1,cy+.60),oval(i,.48,cy+.60));
    face('Limestone',oval(j,.48,cy),oval(j,.48,cy+.60),oval(i,.48,cy+.60),oval(i,.48,cy));
    const edge=oval(i,.92,cy+.6);
    fronds(edge[0],edge[1],edge[2],.75,5);
    if(i%2===0){
      const p=oval(i,1.003,cy+.52);
      rod('Foliage',p,[p[0]+.08,p[1]-.35-random()*1.3,p[2]+.05],.10,.035,4);
    }
  }
  for(const t of [-.55,.55]){
    const bx=x+t*rx;
    rod('Ceramic',[bx,.2,z],[bx-.7,cy+.09,z+1.25],.96,1.65,10);
    treeAt(bx,cy+.57,z+1.2,3.2+random()*1.5);
  }
  for(let j=0;j<10;j++)fronds((j+.45)*L/10,.67,left-2.85,1.0+random(),8);
  treeAt(L*.16,.19,left-1.6,5.4+random()*1.7);
}
function greenhouse(){
  const z=right+6.9, half=3.5, base=3.3, rise=3.2, x0=1, x1=L-1.2;
  box('Limestone',L/2,1.38,z,L-1,2.76,half*2+.6);
  box('Ceramic',L/2,2.9,z,L-1,.42,half*2+.7);
  const arc=(x,i)=>{const a=Math.PI*i/10;return [x,base+Math.sin(a)*rise,z-Math.cos(a)*half];};
  for(let k=0;k<10;k++){
    const spans=followsTrack?Math.ceil((x1-x0)/2):1;
    for(let j=0;j<spans;j++){
      const a=x0+(x1-x0)*j/spans, b=x0+(x1-x0)*(j+1)/spans;
      face('Glazing',arc(a,k+1),arc(b,k+1),arc(b,k),arc(a,k));
    }
    if(k%2===0)rod('Alloy',arc(x0,k),arc(x1,k),.042,.042,5);
  }
  for(let j=0;j<9;j++){
    const x=x0+(x1-x0)*j/8;
    for(let k=0;k<10;k++)rod('Alloy',arc(x,k),arc(x,k+1),.046,.046,5);
  }
  for(let j=0;j<17;j++)fronds(x0+(x1-x0)*j/17,3.13,z-half+.62,1.25+random()*.45,7);
  for(const h of [1.28,1.78])rod('Alloy',[0,h,z-half-.46],[L,h,z-half-.46],.12,.12,10);
  for(let j=0;j<12;j++)fronds((j+.4)*L/12,.24,right+1.98,.9+random()*.4,6);
  const sx=L*.32,sz=right+2.36;
  box('Steel',sx,2.47,sz,2.4,.12,.2);
  for(const offset of [-.92,.92])rod('Steel',[sx+offset,.18,sz],[sx+offset,2.5,sz],.055,.055,6);
  box('Screen',sx,1.72,sz,1.95,1.13,.14);
  // Amber botanical glyph, readable in daylight on the street-facing sign.
  for(const sign of [-1,1]) {
    rod('Amber',[sx,1.36,sz-.082],[sx+sign*.55,2.08,sz-.082],.035,.025,4);
    rod('Amber',[sx+sign*.55,2.08,sz-.082],[sx+sign*.49,1.72,sz-.082],.035,.025,4);
    rod('Amber',[sx+sign*.49,1.72,sz-.082],[sx,1.36,sz-.082],.03,.025,4);
  }
}
function tower(x,z,width,depth,height,side){
  const y0=-.4;
  box('Facade',x,y0+height*.5,z,width,height,depth);
  const front=z-side*(depth/2+.025);
  for(let j=1;j<height/2.4;j++){
    const yy=y0+j*2.4;
    box('Window',x,yy,front,width-.2,1.55,.11);
    if(j%3===0){
      box('Limestone',x,yy-.90,z,width+.52,.32,depth+.48);
      box('Foliage',x,yy-.61,front-side*.20,width*.87,.34,.48);
    }
  }
  for(let j=0;j<6;j++)box('Alloy',x+width*((j+.5)/6-.5),height*.50,front-side*.09,.12,height,.12);
  box('Limestone',x,height,z,width+.45,.65,depth+.48);
  box('Window',x,height+1.45,z,width*.66,2.8,depth*.70);
  box('Steel',x+width*.21,height+3.9,z,.10,3.2,.10);
}
function district(){
  for(const side of [-1,1]){
    const edge=side<0?left:right;
    tower(L*.26,edge+side*(16+random()*3),L*.49,7+random()*3,14+random()*20,side);
    tower(L*.77,edge+side*(22+random()*4),L*.39,9+random()*4,22+random()*28,side);
  }
  const signZ=left-10.7,sx=L*.26;
  box('Screen',sx,11.0,signZ,5.2,6.7,.17);
  const base=[sx-1.5,8.6,signZ+.11];
  rod('Luminous',base,[sx+1.55,13.55,signZ+.11],.125,.06,6);
  for(let j=1;j<=5;j++){
    const t=j/7;
    const p=[base[0]+3.05*t,base[1]+4.95*t,base[2]];
    for(const dir of [-1,1])rod('Luminous',p,[p[0]+dir*(1.4-.35*t),p[1]+.85,p[2]],.075,.03,5);
  }
  if(INDEX%3===2){
    const x=L*.81;
    box('Limestone',x,10,(right+left)/2,2.8,.48,right-left+18);
    box('Ceramic',x,9.69,(right+left)/2,2.4,.16,right-left+18);
    for(const dz of [-1.12,1.12]) {
      rod('Alloy',[x+dz,11,left-8],[x+dz,11,right+8],.05,.05,6);
      for(let j=0;j<12;j++)box('Steel',x+dz,10.62,left-8+j*(right-left+16)/11,.06,.76,.06);
    }
  }
}
const origin=(INDEX-CFG.behind)*L*unit;
const sectionName='Road Section '+INDEX;
if (select(o=>o.name===sectionName).length) throw new Error(sectionName+' already exists');
paving();
if(CFG.setting==='garden-city'){garden();greenhouse();district();}
const root=add('Empty');
rename(sectionName);
position({x:origin,y:0,z:trackOffset(station,CFG)*unit});
for(const key of Object.keys(buckets)){
  const m=customMesh(buckets[key]);
  rename(sectionName+' / '+key);
  position({x:origin,y:0,z:trackOffset(station,CFG)*unit});
  applyMaterial('Road / '+key);
  moveInto(root,m);
}
report({section:INDEX,meshes:Object.keys(buckets).length});
