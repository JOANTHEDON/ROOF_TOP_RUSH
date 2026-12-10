// Chunked surface-nets mesher for the Spline run_code sandbox. Paste verbatim.
// MESHC(F, lo, hi, h, ia, ib) meshes grid columns i in [ia, ib) of the GLOBAL grid
// defined by lo/hi/h. Consecutive chunks (0..a, a..b, b..n0) join crack-free.
// Returns {vertices, indices, normals, n0}; n0 = total column count (for planning chunks).
const L2=(a,b)=>Math.sqrt(a*a+b*b), L3=(a,b,c)=>Math.sqrt(a*a+b*b+c*c);
const MESHC=(F,lo,hi,h,ia,ib)=>{
const n0=Math.ceil((hi[0]-lo[0])/h)+1,n1=Math.ceil((hi[1]-lo[1])/h)+1,n2=Math.ceil((hi[2]-lo[2])/h)+1;
ib=Math.min(ib,n0-1);const i0=Math.max(0,ia-1),nl=ib-i0+1,cl=ib-i0;
const G=new Float32Array(nl*n1*n2).fill(NaN);
const g=(i,j,k)=>{const id=(i-i0)+nl*(j+n1*k);let v=G[id];if(v!==v){v=F(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);G[id]=v;}return v;};
const C=new Int32Array(cl*(n1-1)*(n2-1)).fill(-1);
const cix=(i,j,k)=>(i<i0||j<0||k<0)?-1:C[(i-i0)+cl*(j+(n1-1)*k)];
const P=[],N=[],I=[],Lc=[];const B=4,R=0.87*B*h+h;let sx,sy,sz,ne;
const E=(va,vb,ax,ay,az,dx,dy,dz)=>{if((va<0)!==(vb<0)){const t=va/(va-vb);sx+=ax+dx*t;sy+=ay+dy*t;sz+=az+dz*t;ne++;}};
const Q=(a,b,c,d,s0,s1)=>{if(s0===s1||a<0||b<0||c<0||d<0)return;if(s0)I.push(a,b,c,a,c,d);else I.push(a,c,b,a,d,c);};
for(let bk=0;bk*B<n2-1;bk++)for(let bj=0;bj*B<n1-1;bj++)for(let bi=i0;bi<ib;bi+=B){
 if(Math.abs(F(lo[0]+(bi+B/2)*h,lo[1]+(bj*B+B/2)*h,lo[2]+(bk*B+B/2)*h))>R)continue;
 const k1=Math.min(bk*B+B,n2-1),j1=Math.min(bj*B+B,n1-1),i1=Math.min(bi+B,ib);
 for(let k=bk*B;k<k1;k++)for(let j=bj*B;j<j1;j++)for(let i=bi;i<i1;i++){
  const v0=g(i,j,k),v1=g(i+1,j,k),v2=g(i,j+1,k),v3=g(i+1,j+1,k),v4=g(i,j,k+1),v5=g(i+1,j,k+1),v6=g(i,j+1,k+1),v7=g(i+1,j+1,k+1);
  const m=(v0<0)|(v1<0)<<1|(v2<0)<<2|(v3<0)<<3|(v4<0)<<4|(v5<0)<<5|(v6<0)<<6|(v7<0)<<7;
  if(m===0||m===255)continue;
  sx=0;sy=0;sz=0;ne=0;
  E(v0,v1,0,0,0,1,0,0);E(v2,v3,0,1,0,1,0,0);E(v4,v5,0,0,1,1,0,0);E(v6,v7,0,1,1,1,0,0);
  E(v0,v2,0,0,0,0,1,0);E(v1,v3,1,0,0,0,1,0);E(v4,v6,0,0,1,0,1,0);E(v5,v7,1,0,1,0,1,0);
  E(v0,v4,0,0,0,0,0,1);E(v1,v5,1,0,0,0,0,1);E(v2,v6,0,1,0,0,0,1);E(v3,v7,1,1,0,0,0,1);
  let px=lo[0]+(i+sx/ne)*h,py=lo[1]+(j+sy/ne)*h,pz=lo[2]+(k+sz/ne)*h;const e=h*0.2;
  const gx=F(px+e,py,pz)-F(px-e,py,pz),gy=F(px,py+e,pz)-F(px,py-e,pz),gz=F(px,py,pz+e)-F(px,py,pz-e);
  const gl=L3(gx,gy,gz)||1;const s=Math.max(-h,Math.min(h,F(px,py,pz)));px-=s*gx/gl;py-=s*gy/gl;pz-=s*gz/gl;
  C[(i-i0)+cl*(j+(n1-1)*k)]=P.length/3;P.push(px,py,pz);N.push(gx/gl,gy/gl,gz/gl);if(i>=ia)Lc.push(i,j,k,m);
 }}
for(let q=0;q<Lc.length;q+=4){const i=Lc[q],j=Lc[q+1],k=Lc[q+2],m=Lc[q+3],a=cix(i,j,k),s0=m&1;
 Q(a,cix(i,j-1,k),cix(i,j-1,k-1),cix(i,j,k-1),s0,(m>>1)&1);
 Q(a,cix(i,j,k-1),cix(i-1,j,k-1),cix(i-1,j,k),s0,(m>>2)&1);
 Q(a,cix(i-1,j,k),cix(i-1,j-1,k),cix(i,j-1,k),s0,(m>>4)&1);}
return {vertices:P,indices:I,normals:N,n0};};
