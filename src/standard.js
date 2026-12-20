// Geometry for a whole constellation. The Dipper's measured camera is separate.
import * as THREE from './three.js';

const rad=Math.PI/180;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const range=values=>[Math.min(...values),Math.max(...values)];

function direction({ra,dec}){
  const a=ra*rad,b=dec*rad;
  return new THREE.Vector3(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b));
}

// Local orthonormal sky frame. Centering unit vectors in Cartesian space avoids
// jumping by 180 degrees when a span crosses RA zero or passes near the pole.
function tangentRays(stars){
  const dirs=stars.map(direction);
  const n=new THREE.Box3().setFromPoints(dirs).getCenter(new THREE.Vector3()).normalize();
  const west=new THREE.Vector3(n.y,-n.x,0);
  if(west.lengthSq()<1e-14)west.set(0,-1,0);
  west.normalize();
  const north=west.clone().cross(n);
  return dirs.map(v=>new THREE.Vector3(v.dot(west),v.dot(north),-v.dot(n)));
}

function neighbors({stars,edges}){
  const links=stars.map(()=>[]);
  for(const [a,b] of edges){links[a].push(b);links[b].push(a)}
  // Prefer neighbors with a usable distance, then the visually brightest.
  return links.map(li=>li.sort((a,b)=>Number(stars[a].d==null)-Number(stars[b].d==null)
    ||stars[a].mag-stars[b].mag)[0]);
}

function gridStep(extent){
  const raw=extent/8,unit=10**Math.floor(Math.log10(raw));
  return [1,2,2.5,5,10].find(t=>t*unit>=raw*.75)*unit;
}

export function prepare(figure,scale='true'){
  const {stars}=figure;
  const rays=tangentRays(stars);
  const angularRadius=Math.acos(Math.min(...rays.map(p=>-p.z)));
  const distances=stars.map(s=>s.d).filter(d=>d>0).sort((a,b)=>a-b);
  const i=Math.floor(distances.length/2);
  const median=(distances[i]+distances[distances.length-1-i])/2;
  const uncertain=stars.map(s=>s.d==null);
  // Missing distances have a guide radius only. Display code must always
  // check both original catalog distances before reporting a separation.
  const radii=stars.map(s=>s.d??median);
  const logRange=Math.log(distances.at(-1)/distances[0]);
  const exponent=scale==='compressed'?Math.min(.60,Math.max(.10,Math.min(.82,angularRadius*1.5))/logRange):1;
  const truePoints=rays.map((v,i)=>v.clone().multiplyScalar(radii[i]));
  const points=truePoints.map((v,i)=>v.clone().multiplyScalar((radii[i]/median)**(exponent-1)));
  const [front,back]=range(points.map(p=>-p.z));
  const earth=(front+back)/2;
  for(const p of [...points,...truePoints])p.z+=earth;
  const radius=Math.max(...points.map(p=>p.length()));
  const extent=radius*1.24;
  const grid={y:Math.min(...points.map(p=>p.y))-.10*radius,
    centerX:0,centerZ:0,extent,step:gridStep(extent)};
  // Choose the direction that opens up the existing line of sight. This
  // matters especially for pairs that would otherwise collapse mid-orbit.
  const meanX=points.reduce((s,p)=>s+p.x,0)/points.length;
  const side=points.reduce((s,p)=>s+(p.x-meanX)*p.z,0)>=0?1:-1;
  return {...figure,stars,points,truePoints,scale,exponent,median,uncertain,earth,
    mate:neighbors(figure),angularRadius,radius,grid,side};
}

// Fit a camera (scale, optical center and roll) to measured centers of the
// complete figure, then keep one sight line per measured center. The site's
// sky projection differs slightly from a perspective lens, so these lines
// reproduce the measured screen positions exactly at zero orbit. Returns null
// unless every vertex has a finite measured center named by its own HIP.
export function alignFigure(model,snapshot){
  const {stars,truePoints,earth}=model,n=stars.length;
  if(!snapshot?.points||snapshot.points.length!==n)return null;
  const targets=stars.map(s=>snapshot.points.find(p=>p.hip===s.hip));
  if(!targets.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;
  if(new Set(targets).size!==n)return null;
  const raw=truePoints.map(p=>[p.x/(earth-p.z),-p.y/(earth-p.z)]);
  const mean=f=>raw.reduce((s,p,i)=>s+f(p,targets[i]),0)/n;
  const u=mean(p=>p[0]),v=mean(p=>p[1]),x=mean((_,q)=>q.x),y=mean((_,q)=>q.y);
  const aa=mean(([a,b])=>(a-u)**2+(b-v)**2);
  const c=mean(([a,b],q)=>(a-u)*(q.x-x)+(b-v)*(q.y-y))/aa;
  const s=mean(([a,b],q)=>(a-u)*(q.y-y)-(b-v)*(q.x-x))/aa;
  const f=Math.hypot(c,s),cx=x-c*u+s*v,cy=y-s*u-c*v;
  if(!(f>5))return null;
  const dirs=targets.map(q=>{
    const dx=q.x-cx,dy=q.y-cy;
    return new THREE.Vector3((c*dx+s*dy)/(f*f),(s*dx-c*dy)/(f*f),-1).normalize();
  });
  return {figure:model.id,cx,cy,f,roll:-Math.atan2(s,c),dirs,targets};
}
const mix=(a,b,t)=>a+(b-a)*t;

// With an origin from alignFigure the orbit starts on the measured sky. The
// measured sight lines fade into catalog directions by 18 degrees, each star
// keeping its own distance, and the lens and roll ease to the standard framing
// by 55 degrees. Beyond that the result is identical to the standard view.
export function projectStandard(camera,group,angle,width,height,model,pad,origin=null){
  const {earth,radius,side}=model;
  const a=angle*rad;
  const carry=origin?1-smooth(angle/55):0,correct=origin?1-smooth(angle/18):0;
  const eye=new THREE.Vector3(0,0,earth);
  const pts=correct?model.points.map((p,i)=>{
    const reach=p.distanceTo(eye);
    const aim=eye.clone().addScaledVector(origin.dirs[i],reach);
    return p.clone().lerp(aim,correct).sub(eye).setLength(reach).add(eye);
  }):model.points;
  group.rotation.set(36*rad*Math.sin(a),side*a,(origin?.roll||0)*carry,'ZXY');
  group.updateMatrixWorld(true);
  const rotated=pts.map(p=>p.clone().applyMatrix4(group.matrixWorld));
  const originalEye=new THREE.Vector3(0,0,earth).applyMatrix4(group.matrixWorld);
  // Start exactly at Earth. Ease out to a clear orbit before the side view.
  // This avoids sudden parallax jumps for very near stars such as Sirius.
  const pullback=Math.expm1(3*smooth(angle/66))/Math.expm1(3);
  camera.position.copy(originalEye).multiplyScalar(1-pullback);
  camera.position.z+=Math.max(earth,2.6*radius)*pullback;
  const maxZ=Math.max(...rotated.map(p=>p.z));
  camera.position.z=Math.max(camera.position.z,maxZ+radius*.0001);
  const depth=rotated.map(p=>camera.position.z-p.z);
  const [near,far]=range(depth);
  camera.near=near*.15;
  camera.far=far+radius*3;
  camera.updateMatrixWorld(true);

  // A single off-axis perspective frustum fits every vertex. There is no
  // screen-space motion of individual stars and the 3D model remains rigid.
  const [l,r]=range(rotated.map((p,i)=>(p.x-camera.position.x)/depth[i]));
  const [t,b]=range(rotated.map((p,i)=>(camera.position.y-p.y)/depth[i]));
  const sx=Math.max(1,width-2*pad.x),sy=Math.max(1,height-pad.top-pad.bottom);
  const fFit=Math.min(sx/Math.max(1e-10,r-l),sy/Math.max(1e-10,b-t));
  const xFit=(width-fFit*(r+l))*.5,yFit=(height+pad.top-pad.bottom-fFit*(t+b))*.5;
  let f=fFit,cx=xFit,cy=yFit;
  if(carry){
    f=mix(fFit,origin.f,carry);cx=mix(xFit,origin.cx,carry);cy=mix(yFit,origin.cy,carry);
    // A rotated figure may swing past the screen while unrolling. Limit the
    // common lens and optical center, never an individual star.
    if(angle>0){
      const minX=Math.min(40,pad.x,...origin.targets.flatMap(p=>[p.x,width-p.x]));
      const minY=Math.min(72,pad.top,pad.bottom,...origin.targets.flatMap(p=>[p.y,height-p.y]));
      const margin=mix(pad.x,minX,carry),north=mix(pad.top,minY,carry),south=mix(pad.bottom,minY,carry);
      f=Math.min(f,(width-2*margin)/Math.max(1e-10,r-l),(height-north-south)/Math.max(1e-10,b-t));
      cx=Math.max(margin-l*f,Math.min(width-margin-r*f,cx));
      cy=Math.max(north-t*f,Math.min(height-south-b*f,cy));
    }
  }
  camera.aspect=width/height;
  camera.zoom=2*f*Math.tan(camera.fov*rad/2)/height;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=1-2*cx/width;
  camera.projectionMatrix.elements[9]=2*cy/height-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const xy=point=>{
    const v=point.clone().applyMatrix4(group.matrixWorld).project(camera);
    return [(1+v.x)*width*.5,(1-v.y)*height*.5];
  };
  const m=group.matrixWorld.elements;
  const rimZ=model.grid.y*m[6]+model.grid.extent*Math.hypot(m[2],m[10]);
  const fade=smooth((camera.position.z-rimZ-.1*radius)/(.5*radius));
  const seat=originalEye.clone().sub(camera.position);
  return {hits:pts.map(xy),pts,f,depth,xy,grid:{...model.grid,fade},model,eye,eyeView:[seat.x,-seat.y,-seat.z]};
}
