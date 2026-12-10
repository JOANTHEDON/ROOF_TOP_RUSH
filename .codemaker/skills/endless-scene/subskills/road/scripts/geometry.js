// CFG and INDEX are supplied by the emitter. All dimensions here are metres.
const unit = CFG.unitsPerMetre;
const L = CFG.length, w = CFG.laneWidth;
const left = -2.5 * w - 0.65, right = 0.5 * w + 0.9;
const station=(INDEX-CFG.behind)*L;
const followsTrack=typeof BACKDROP==='undefined' && !!CFG.bendAmplitude;
let seed = (CFG.seed + INDEX * 7919) >>> 0;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
const buckets = {};
function face(mat, a, b, c, d) {
  if (!buckets[mat]) buckets[mat] = {vertices:[],indices:[],uvs:[]};
  const m = buckets[mat], first = m.vertices.length / 3;
  const points = d ? [a,b,c,d] : [a,b,c];
  for (const p of points) {
    const bend=followsTrack ? trackOffset(station+p[0],CFG)-trackOffset(station,CFG) : 0;
    m.vertices.push(p[0]*unit,p[1]*unit,(p[2]+bend)*unit);
    m.uvs.push(p[0]/2,p[2]/2);
  }
  m.indices.push(first,first+1,first+2);
  if (d) m.indices.push(first,first+2,first+3);
}
function box(mat,x,y,z,dx,dy,dz) {
  const a=x-dx/2,b=x+dx/2,c=y-dy/2,d=y+dy/2,e=z-dz/2,f=z+dz/2;
  const slices=followsTrack?Math.max(1,Math.ceil(dx/2)):1;
  for(let i=0;i<slices;i++){
    const x0=a+dx*i/slices, x1=a+dx*(i+1)/slices;
    face(mat,[x0,d,e],[x0,d,f],[x1,d,f],[x1,d,e]);
    face(mat,[x0,c,e],[x1,c,e],[x1,c,f],[x0,c,f]);
    face(mat,[x0,c,f],[x1,c,f],[x1,d,f],[x0,d,f]);
    face(mat,[x1,c,e],[x0,c,e],[x0,d,e],[x1,d,e]);
  }
  face(mat,[a,c,e],[a,c,f],[a,d,f],[a,d,e]);
  face(mat,[b,c,f],[b,c,e],[b,d,e],[b,d,f]);
}
function rod(mat,a,b,r,r2,sides) {
  const v=b.map((n,i)=>n-a[i]), len=Math.hypot(v[0],v[1],v[2]);
  if (len < 0.0001) return;
  const axis=v.map(n=>n/len);
  const cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
  const u=cross(axis,Math.abs(axis[1])>0.85?[1,0,0]:[0,1,0]);
  const ul=Math.hypot(u[0],u[1],u[2]);
  for (let i=0;i<3;i++) u[i]/=ul;
  const t=cross(axis,u), rTop=r2===undefined?r:r2, N=sides||6;
  const ring=(p,rad,i)=>p.map((n,k)=>n+rad*(Math.cos(i*2*Math.PI/N)*u[k]+Math.sin(i*2*Math.PI/N)*t[k]));
  const spans=followsTrack?Math.max(1,Math.ceil(Math.abs(v[0])/2)):1;
  for(let k=0;k<spans;k++){
    const t0=k/spans, t1=(k+1)/spans;
    const p0=a.map((n,i)=>n+t0*v[i]), p1=a.map((n,i)=>n+t1*v[i]);
    const r0=r+(rTop-r)*t0, r1=r+(rTop-r)*t1;
    for(let i=0;i<N;i++){
      const j=(i+1)%N;
      face(mat,ring(p0,r0,i),ring(p0,r0,j),ring(p1,r1,j),ring(p1,r1,i));
      if(k===spans-1)face(mat,b,ring(b,rTop,i),ring(b,rTop,j));
    }
  }
}
function leaf(mat,base,tip,width) {
  const dx=tip[0]-base[0],dz=tip[2]-base[2],n=Math.hypot(dx,dz)||1;
  const mid=base.map((v,k)=>v*0.49+tip[k]*0.51);
  const ridge=[mid[0],mid[1]+width*0.48,mid[2]];
  const a=[mid[0]-width*dz/n,mid[1],mid[2]+width*dx/n];
  const b=[2*mid[0]-a[0],mid[1],2*mid[2]-a[2]];
  for (const edge of [[base,a,ridge],[ridge,a,tip],[base,ridge,b],[ridge,tip,b]]) {
    face(mat,edge[0],edge[1],edge[2]);
    face(mat,edge[2],edge[1],edge[0]);
  }
}
function fronds(x,y,z,s,n) {
  for(let j=0;j<n;j++) {
    const a=j*2.40+random()*.5, rad=(0.6+random()*.55)*s;
    const tip=[x+Math.cos(a)*rad,y+(.26+random()*.72)*s,z+Math.sin(a)*rad];
    leaf(j%3?'Foliage':'Canopy',[x,y,z],tip,s*(.10+random()*.10));
  }
}
function crown(x,y,z,r) {
  const sides=9, rings=[];
  for(let j=0;j<5;j++){
    const a=-Math.PI/2+Math.PI*j/4, row=[];
    for(let i=0;i<sides;i++){
      const b=2*Math.PI*i/sides+.25*(j%2), rad=r*(.85+.25*random());
      row.push([x+Math.cos(b)*Math.cos(a)*rad,y+Math.sin(a)*r*.56,z+Math.sin(b)*Math.cos(a)*rad]);
    }
    rings.push(row);
  }
  for(let j=0;j<4;j++)for(let i=0;i<sides;i++){
    const k=(i+1)%sides;
    face(j>1&&random()>.38?'Canopy':'Foliage',rings[j][i],rings[j+1][i],rings[j+1][k],rings[j][k]);
  }
}
function treeAt(x,y,z,h) {
  const fork=[x+.15,y+h*.62,z+.1];
  rod('Bark',[x,y,z],fork,h*.037,h*.022,7);
  for(let j=0;j<5;j++){
    const a=j*2.4+INDEX*.73, span=h*(.19+random()*.1);
    const p=[x+Math.cos(a)*span,y+h*(.77+.2*random()),z+Math.sin(a)*span];
    rod('Bark',fork,p,h*.017,h*.006,5);
    crown(p[0],p[1],p[2],h*(.21+.08*random()));
  }
}
