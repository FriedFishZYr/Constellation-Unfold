import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import {figures} from '../src/catalog.js';
import {prepare,projectStandard} from '../src/standard.js';

const rad=Math.PI/180;
const camera=new THREE.PerspectiveCamera(50,1,1,300),group=new THREE.Group();
const padding=(w,h)=>({
  x:Math.min(Math.max(27,w*.13),230),
  top:Math.min(h*.37,Math.max(w<600?155:w<820?151:190,h*.215)),
  bottom:Math.min(h*.37,Math.max(146,h*.22))
});
const close=(a,b,epsilon=1e-7)=>assert.ok(Math.abs(a-b)<epsilon,`${a} vs ${b}`);
const models=figures.flatMap(f=>[prepare(f),prepare(f,'compressed')]);

test('True separations agree with the spherical law of cosines in both display modes',()=>{
  for(const m of models){
    const eye=new THREE.Vector3(0,0,m.earth);
    const good=m.stars.map(s=>s.d).filter(d=>d!=null).sort((a,b)=>a-b);
    const median=(good[Math.floor(good.length/2)]+good[Math.ceil(good.length/2)-1])/2;
    close(m.median,median);
    assert.ok(m.scale==='true'?m.exponent===1:m.exponent>0&&m.exponent<=.60);
    m.stars.forEach((s,i)=>{
      assert.equal(m.uncertain[i],s.uncertain);
      const r=s.d??median;
      close(m.truePoints[i].distanceTo(eye),r);
      close(m.points[i].distanceTo(eye),median*(r/median)**m.exponent);
      const n=m.mate[i];
      assert.ok(m.edges.some(([a,b])=>(a===i&&b===n)||(a===n&&b===i)),m.id);
      if(s.uncertain){assert.equal(s.d,null);return}
      for(let j=0;j<i;j++){
        const t=m.stars[j];
        if(t.uncertain)continue;
        const a=s.dec*rad,b=t.dec*rad;
        const cos=Math.cos(a)*Math.cos(b)*Math.cos((s.ra-t.ra)*rad)+Math.sin(a)*Math.sin(b);
        const distance=Math.sqrt(s.d**2+t.d**2-2*s.d*t.d*cos);
        close(m.truePoints[i].distanceTo(m.truePoints[j]),distance);
      }
    });
  }
});

test('Depth compression preserves the Earth view for every figure',()=>{
  for(const f of figures){
    const view=mode=>projectStandard(camera,group,0,1280,800,prepare(f,mode),padding(1280,800)).hits;
    const original=view('true'),compressed=view('compressed');
    original.forEach(([x,y],i)=>{close(x,compressed[i][0]);close(y,compressed[i][1])});
  }
});

test('The 88 models stay inside the frustum in portrait, split and full views at both scales',()=>{
  assert.equal(figures.length,88);
  for(const m of models)for(const [w,h] of [[320,500],[735,592],[1280,800],[1920,900]]){
    const pad=padding(w,h);
    for(let angle=0;angle<=90;angle+=3){
      const {hits,pts,f,depth,grid,xy}=projectStandard(camera,group,angle,w,h,m,pad);
      assert.ok(Number.isFinite(f)&&f>0);
      assert.equal(hits.length,m.stars.length);
      assert.ok(grid.step>0&&grid.fade>=0&&grid.fade<=1);
      if(grid.fade>0){
        for(let a=0;a<360;a+=45){
          const p=new THREE.Vector3(grid.extent*Math.cos(a*rad),grid.y,grid.extent*Math.sin(a*rad));
          assert.ok(xy(p).every(Number.isFinite));
          assert.ok(p.applyMatrix4(group.matrixWorld).z<camera.position.z);
        }
      }
      hits.forEach(([x,y],i)=>{
        assert.ok(x>=pad.x-1e-6&&x<=w-pad.x+1e-6,m.id);
        assert.ok(y>=pad.top-1e-6&&y<=h-pad.bottom+1e-6,m.id);
        assert.ok(depth[i]>camera.near&&depth[i]<camera.far);
        const p=pts[i].clone().applyMatrix4(group.matrixWorld).project(camera);
        close((1+p.x)*w/2,x);
        close((1-p.y)*h/2,y);
        assert.ok(p.z>-1&&p.z<1);
      });
      if(hits.length===2){
        const [[x,y],[u,v]]=hits;
        assert.ok(Math.hypot(x-u,y-v)>=Math.min(w-2*pad.x,h-pad.top-pad.bottom)-1e-6,m.id);
      }
    }
  }
});

test('Small orbit steps keep every vertex moving continuously, including nearby and distant pairs',()=>{
  for(const m of models){
    let last;
    for(let angle=0;angle<=90;angle+=.25){
      const {hits}=projectStandard(camera,group,angle,1250,800,m,padding(1250,800));
      if(last)hits.forEach(([x,y],i)=>assert.ok(Math.hypot(x-last[i][0],y-last[i][1])<30,m.id));
      last=hits;
    }
  }
});
