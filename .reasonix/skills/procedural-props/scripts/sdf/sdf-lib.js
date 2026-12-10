// SDF helper library (build.mjs adds it, with mesher.js, to any recipe that calls sdf()). Metres, like the kit.
// Smooth union / intersection. k = fillet size (use k >= 3*h).
const smin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*0.25;};
const smax=(a,b,k)=>-smin(-a,-b,k);
// Subtract pocket p from body d with rounded walls: smax(d, -p, k)
// Capped cylinder with rounded edges e. q = radial distance, t = axial coordinate, range [a,b].
//   vertical (axis Y at cx,cz): cyl(L2(x-cx,z-cz), y, r, y0, y1, e)
//   along Z (axis at cx,cy):    cyl(L2(x-cx,y-cy), z, r, z0, z1, e)
const cyl=(q,t,r,a,b,e)=>{const dx=q-r+e,dy=Math.max(a-t,t-b)+e;return Math.min(Math.max(dx,dy),0)+L2(Math.max(dx,0),Math.max(dy,0))-e;};
// sbox: rounded box centered at origin (translate the arguments), half extents hx,hy,hz, rounding e.
const sbox=(x,y,z,hx,hy,hz,e)=>{const qx=Math.abs(x)-hx+e,qy=Math.abs(y)-hy+e,qz=Math.abs(z)-hz+e;return L3(Math.max(qx,0),Math.max(qy,0),Math.max(qz,0))+Math.min(Math.max(qx,qy,qz),0)-e;};
// Capsule between points a and b (arrays), radius r.
const capsule=(x,y,z,a,b,r)=>{const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2];const t=Math.max(0,Math.min(1,(px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz)));return L3(px-bx*t,py-by*t,pz-bz*t)-r;};
// 2D uneven capsule (circle r1 at origin, circle r2 at (0,hh)): a tapered link or bone outline.
const ucap2=(px,py,r1,r2,hh)=>{px=Math.abs(px);const b=(r1-r2)/hh,a=Math.sqrt(1-b*b),k=-b*px+a*py;if(k<0)return L2(px,py)-r1;if(k>a*hh)return L2(px,py-hh)-r2;return px*a+py*b-r1;};
// Extrude a 2D SDF d2 along an axis coordinate w between [-hw, hw] with edge rounding e.
const ext=(d2,w,hw,e)=>{const qx=d2+e,qy=Math.abs(w)-hw+e;return Math.min(Math.max(qx,qy),0)+L2(Math.max(qx,0),Math.max(qy,0))-e;};
// Plane (unit normal n, offset d): positive outside. Cut a body: smax(body, plane(...), k).
const plane=(x,y,z,nx,ny,nz,d)=>x*nx+y*ny+z*nz-d;
// Plane through two drawing points in the (u,v) view, e.g. front view (z,y):
//   du=u2-u1, dv=v2-v1; n=(dv,-du)/len (flip sign to point outward); d=n·p1.
