import * as THREE from './three.js';
import {stars} from './stars.js';

const {sin,cos}=Math, rad=Math.PI/180;
export const edges=[[6,5],[5,4],[4,3],[3,0],[0,1],[1,2],[2,3]];
export const mate=[1,0,1,2,3,4,5];
export const earth=92;
// Static equatorial directions rotated into local axes. Units are light-years.
// At zero orbit, the observing position is the origin of all seven sight lines.
export const points=stars.map(({ra,dec,d})=>{
  const a=(ra-185)*rad,b=dec*rad,c=56*rad,roll=-30*rad;
  const x=-d*sin(a)*cos(b);
  const y=d*(sin(b)*cos(c)-cos(b)*sin(c)*cos(a));
  const z=d*(sin(b)*sin(c)+cos(b)*cos(a)*cos(c));
  return new THREE.Vector3(x*cos(roll)-y*sin(roll),y*cos(roll)+x*sin(roll),earth-z);
});
export const clamp=x=>Math.max(0,Math.min(1,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;

// Fit a camera (scale, optical center and roll) to the measured sky. Construct
// a ray for each measured center, preserving each star's catalog distance.
// This accounts for the difference between the site's sky projection and a
// perspective lens, including off-center views. No two-dimensional tween.
export function align(snapshot){
  if(!snapshot?.points||snapshot.points.length!==7)return null;
  const targets=stars.map(s=>snapshot.points.find(p=>p.hip===s.hip));
  if(!targets.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;
  const raw=points.map(p=>[p.x/(earth-p.z),-p.y/(earth-p.z)]);
  const mean=f=>raw.reduce((s,p,i)=>s+f(p,targets[i]),0)/7;
  const u=mean(p=>p[0]),v=mean(p=>p[1]),x=mean((_,q)=>q.x),y=mean((_,q)=>q.y);
  const aa=mean(([a,b])=>(a-u)**2+(b-v)**2);
  const c=mean(([a,b],q)=>(a-u)*(q.x-x)+(b-v)*(q.y-y))/aa;
  const s=mean(([a,b],q)=>(a-u)*(q.y-y)-(b-v)*(q.x-x))/aa;
  const f=Math.hypot(c,s),cx=x-c*u+s*v,cy=y-s*u-c*v;
  if(!(f>5))return null;
  const rays=targets.map((q,i)=>{
    const dx=q.x-cx,dy=q.y-cy;
    const dir=new THREE.Vector3((c*dx+s*dy)/(f*f),(s*dx-c*dy)/(f*f),-1).setLength(stars[i].d);
    dir.z+=earth;
    return dir;
  });
  return {cx,cy,f,roll:-Math.atan2(s,c),rays,targets};
}

// The same calibrated Three camera drives WebGL meshes, lines, text and the
// 2D rendering fallback. By 18 degrees the entire model is rigid and metric.
export function project(camera,group,angle,width,height,origin,pad){
  const t=angle*rad, carry=origin?1-smooth(angle/55):0, correct=origin?1-smooth(angle/18):0;
  const pts=correct?points.map((p,i)=>{
    const dir=p.clone().lerp(origin.rays[i],correct);
    dir.z-=earth;dir.setLength(stars[i].d);dir.z+=earth;
    return dir;
  }):points;
  group.rotation.set(39*rad*sin(t),-t,(origin?.roll||0)*carry,'ZXY');
  group.updateMatrixWorld(true);
  camera.position.set(0,0,earth);
  camera.updateMatrixWorld(true);
  const norm=pts.map(p=>p.clone().applyMatrix4(group.matrixWorld)).map(p=>[p.x/(earth-p.z),-p.y/(earth-p.z),earth-p.z]);
  const xs=norm.map(p=>p[0]),ys=norm.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const fFit=Math.min(Math.max(40,width-pad.x*2)/(r-l),Math.max(40,height-pad.top-pad.bottom)/(bottom-top));
  let f=carry?mix(fFit,origin.f,carry):fFit;
  const xFit=width*.5-(l+r)*fFit*.5;
  const yFit=(height+pad.top-pad.bottom)*.5-(top+bottom)*fFit*.5;
  let cx=carry?mix(xFit,origin.cx,carry):xFit,cy=carry?mix(yFit,origin.cy,carry):yFit;
  // A strongly rotated handle may swing beyond the screen during unrolling.
  // Limit the common lens and optical center, never an individual star.
  if(carry&&angle>0){
    const minX=Math.min(40,pad.x,...origin.targets.flatMap(p=>[p.x,width-p.x]));
    const minY=Math.min(72,pad.top,pad.bottom,...origin.targets.flatMap(p=>[p.y,height-p.y]));
    const margin=mix(pad.x,minX,carry),north=mix(pad.top,minY,carry),south=mix(pad.bottom,minY,carry);
    f=Math.min(f,(width-2*margin)/(r-l),(height-north-south)/(bottom-top));
    cx=Math.max(margin-l*f,Math.min(width-margin-r*f,cx));
    cy=Math.max(north-top*f,Math.min(height-south-bottom*f,cy));
  }
  camera.aspect=width/height;
  camera.zoom=f*2*Math.tan(camera.fov*rad/2)/height;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=1-2*cx/width;
  camera.projectionMatrix.elements[9]=2*cy/height-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const xy=point=>{
    const p=point.clone().applyMatrix4(group.matrixWorld).project(camera);
    return [(p.x+1)*width/2,(1-p.y)*height/2];
  };
  const eye=new THREE.Vector3(0,0,earth),seat=eye.clone().applyMatrix4(group.matrixWorld).sub(camera.position);
  return {pts,xy,hits:pts.map(xy),depth:norm.map(p=>p[2]),f,eye,eyeView:[seat.x,-seat.y,-seat.z]};
}
