import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import {readFileSync} from 'node:fs';
import {align,project,points,earth} from '../src/projection.js';
import {stars} from '../src/stars.js';
const recorded=JSON.parse(readFileSync(new URL('./fixtures/edge.json',import.meta.url))).frames.filter(f=>f.points);
const camera=new THREE.PerspectiveCamera(50,1,1,300),group=new THREE.Group();
const pad={x:180,top:172,bottom:198};
test('Camera starts on the measured stars in every recorded crop, zoom and pan, with HIP order shuffled',()=>{
  for(const {points:measured} of recorded){
    const origin=align({points:measured.map(([hip,x,y])=>({hip,x,y})).reverse()});
    const {hits}=project(camera,group,0,2048,1152,origin,pad);
    hits.forEach(([x,y],i)=>assert.ok(Math.hypot(x-measured[i][1],y-measured[i][2])<1e-8));
  }
});
test('Calibrated rays preserve distances from Earth and converge to the same rigid model',()=>{
  const origin=align({points:recorded[2].points.map(([hip,x,y])=>({hip,x,y}))});
  const home=new THREE.Vector3(0,0,earth);
  let last=null;
  for(let tick=0;tick<=360;tick++){
    const t=tick/4;
    const {pts,hits}=project(camera,group,t,2048,1152,origin,pad);
    pts.forEach((p,i)=>{
       assert.ok(Math.abs(p.distanceTo(home)-stars[i].d)<1e-6);
       if(t>=18)assert.ok(p.distanceTo(points[i])<1e-7);
       if(last)assert.ok(Math.hypot(hits[i][0]-last[i][0],hits[i][1]-last[i][1])<23);
    });
    last=hits;
  }
});
test('Missing or repeated HIP number cannot create a matched camera',()=>{
  assert.equal(align({points:[]}),null);
  assert.equal(align({points:Array(7).fill({hip:54061,x:0,y:0})}),null);
});
test('Full rotation of the starting sky never pushes a point off the stage during the flight',()=>{
  for(const [w,h] of [[390,780],[1280,800],[1920,980]]){
    for(let step=0;step<8;step++){
      const a=step*Math.PI/4,s=Math.sin(a),c=Math.cos(a);
      const pts=recorded[0].points.map(([hip,x,y])=>({hip,x:(x-1024)*c-(y-576)*s,y:(x-1024)*s+(y-576)*c}));
      const ext=k=>[Math.min(...pts.map(p=>p[k])),Math.max(...pts.map(p=>p[k]))];
      const [l,r]=ext('x'),[t,b]=ext('y'),k=Math.min((w-60)/(r-l),h*.48/(b-t));
      const origin=align({points:pts.map(p=>({hip:p.hip,x:w/2+(p.x-(l+r)/2)*k,y:h/2+(p.y-(t+b)/2)*k}))});
      for(let d=0;d<63;d++){
        const {hits}=project(camera,group,d,w,h,origin,{x:Math.min(220,w*.13),top:130,bottom:150});
        assert.ok(hits.every(([x,y])=>x>=29&&y>=29&&x<=w-29&&y<=h-29));
      }
    }
  }
});
