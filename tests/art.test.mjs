import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import {createCanvas} from '@napi-rs/canvas';
import {field,paint} from '../src/art.js';
import {figures} from '../src/catalog.js';
import {prepare,projectStandard} from '../src/standard.js';
import {project} from '../src/projection.js';

const camera=new THREE.PerspectiveCamera(50,1,1,300),group=new THREE.Group();

for(const [w,h,yaw,scale] of [[735,592,62,'true'],[390,715,90,'compressed']]){
  test(`All 88 figures keep the selected pair legible at ${w} × ${h} (${scale})`,()=>{
    const g=createCanvas(w,h).getContext('2d');
    const pad={x:.13*w,top:125,bottom:150};
    for(const f of figures){
      const model=prepare(f,scale);
      const p=projectStandard(camera,group,yaw,w,h,model,pad);
      const selected=Math.max(0,f.stars.findIndex(s=>s.d==null));
      const labels=paint(g,p,w,h,selected,yaw,1,pad,model);
      assert.equal(labels[0]?.i,selected,f.name);
      assert.equal(labels[1]?.i,model.mate[selected],f.name);
      assert.equal(new Set(labels.map(b=>b.i)).size,labels.length,f.name);
      if(w>530&&f.stars[selected].d==null)assert.match(labels[0].text,/distance unknown/);
      for(const [i,b] of labels.entries()){
        assert.ok(b.x-b.w>=0&&b.x+b.w<=w,f.name);
        assert.ok(b.y>=pad.top-30&&b.y<=h-pad.bottom+27,f.name);
        assert.doesNotMatch(b.text,/undefined|null|NaN|Infinity/);
        if(f.stars[b.i].d==null)assert.doesNotMatch(b.text,/ ly/);
        for(const other of labels.slice(0,i)){
          assert.ok(Math.abs(other.x-b.x)>=other.w+b.w||Math.abs(other.y-b.y)>=22,f.name);
        }
      }
    }
  });
}

test('Dipper reveal starts without labels and finishes with all seven stars',()=>{
  const w=1200,h=820,pad={x:160,top:165,bottom:195};
  const g=createCanvas(w,h).getContext('2d');
  field(g,w,h);
  const at=(yaw,phase)=>paint(g,project(camera,group,yaw,w,h,null,pad),w,h,3,yaw,phase,pad);
  assert.deepEqual(at(0,0),[]);
  const labels=at(62,1);
  assert.equal(labels.length,7);
  assert.match(labels[0].text,/Megrez/);
  assert.match(labels[1].text,/Phecda/);
});

test('A compact window labels only the selected pair, for all 88 figures, and still names an unknown distance',()=>{
  const w=416,h=400,yaw=48,pad={x:.13*w,top:80,bottom:112};
  const g=createCanvas(w,h).getContext('2d');
  for(const f of figures){
    const model=prepare(f,'true');
    const p=projectStandard(camera,group,yaw,w,h,model,pad);
    const selected=Math.max(0,f.stars.findIndex(s=>s.d==null)),friend=model.mate[selected];
    const quiet=paint(g,p,w,h,selected,yaw,1,pad,model,1);
    assert.deepEqual(quiet.map(b=>b.i),[...new Set([selected,friend])].filter(i=>f.stars[i]),f.name);
    if(f.stars[selected].d==null)assert.match(quiet[0].text,/distance unknown/,f.name);
    for(const b of quiet)assert.ok(b.x-b.w>=0&&b.x+b.w<=w,f.name);
    // Part-way between the two layouts every label is still placed, only fainter.
    assert.ok(paint(g,p,w,h,selected,yaw,1,pad,model,.5).length>=quiet.length,f.name);
  }
});
