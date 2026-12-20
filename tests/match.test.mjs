import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import {template,matchFigure,minVertices,anchorCount} from '../src/match.js';
import {solve} from '../src/detect.js';
import {stars as dipper} from '../src/stars.js';
import {figures} from '../src/catalog.js';
import {prepare,projectStandard,alignFigure} from '../src/standard.js';

const byId=new Map(figures.map(f=>[f.id,f]));
const cas=byId.get('Cas');
const rad=Math.PI/180,{cos,sin,hypot}=Math;

// Deterministic generator so every failure can be reproduced.
function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
// A stand-in for the site's sky: stereographic about an arbitrary view center
// with its own roll, scale and screen center. It is deliberately not the
// matcher's template frame, which is centered on the figure.
function sky(stars,{ra0,dec0,roll=0,scale=900,cx=760,cy=430}){
  const c=dec0*rad;
  return stars.map(s=>{
    const a=(s.ra-ra0)*rad,b=s.dec*rad;
    const k=2/(1+sin(c)*sin(b)+cos(c)*cos(b)*cos(a));
    const x=-k*cos(b)*sin(a),y=-k*(cos(c)*sin(b)-sin(c)*cos(b)*cos(a));
    return {hip:s.hip,x:cx+scale*(x*cos(roll)-y*sin(roll)),y:cy+scale*(x*sin(roll)+y*cos(roll))};
  });
}
// Bright figure cores first, as the detector ranks them, then fainter clutter.
function field(points,rand,clutter=160,width=1520,height=860){
  const cores=points.map((p,i)=>({x:p.x,y:p.y,rank:1000-i}));
  for(let i=0;i<clutter;i++)cores.push({x:width*rand(),y:height*rand(),rank:500*rand()});
  return cores.sort((a,b)=>b.rank-a.rank);
}
const views=[
  {ra0:14,dec0:60,roll:0,scale:900},
  {ra0:14,dec0:60,roll:2.4,scale:1400},
  {ra0:30,dec0:48,roll:-1.1,scale:700,cx:520,cy:300},
  {ra0:350,dec0:66,roll:.7,scale:1100,cx:980,cy:520},
  {ra0:5,dec0:52,roll:3.1,scale:2300,cx:700,cy:500},
];
const named=(result,expected)=>{
  assert.ok(result,'no match');
  assert.deepEqual(result.points.map(p=>p.hip),expected.map(p=>p.hip));
  for(const [i,p] of result.points.entries())assert.ok(hypot(p.x-expected[i].x,p.y-expected[i].y)<1e-9,'wrong core for HIP '+p.hip);
};

test('Template is generated from catalog coordinates in figure order',()=>{
  const tpl=template(cas.stars);
  assert.deepEqual(tpl.map(p=>p.hip),[8886,6686,4427,3179,746]);
  assert.ok(tpl.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  // East is left: Segin has the largest right ascension of the five.
  assert.equal(Math.min(...tpl.map(p=>p.x)),tpl[0].x);
});

test('Cassiopeia is named correctly in rotated, scaled, shifted and off-center fields with clutter',()=>{
  const tpl=template(cas.stars);
  for(const [k,view] of views.entries())for(let seed=1;seed<=8;seed++){
    const truth=sky(cas.stars,view);
    named(matchFigure(tpl,field(truth,random(seed*97+k))),truth);
  }
});

test('A missing or displaced star, a duplicate figure, a blank field and clutter alone give no match',()=>{
  const tpl=template(cas.stars),truth=sky(cas.stars,views[1]);
  for(let i=0;i<5;i++){
    assert.equal(matchFigure(tpl,field(truth.filter((_,j)=>j!==i),random(11+i))),null,'missing star '+i);
    const span=hypot(truth[0].x-truth[4].x,truth[0].y-truth[4].y);
    const moved=truth.map((p,j)=>j===i?{...p,x:p.x+span*.06,y:p.y-span*.05}:p);
    assert.equal(matchFigure(tpl,field(moved,random(31+i),0)),null,'displaced star '+i);
  }
  const twin=truth.map(p=>({...p,x:p.x+35,y:p.y+410}));
  assert.equal(matchFigure(tpl,field([...truth,...twin],random(5),0)),null,'two complete figures');
  assert.equal(matchFigure(tpl,[]),null);
  assert.equal(matchFigure(tpl,field([],random(3),0)),null);
  let hits=0;
  for(let seed=1;seed<=300;seed++)if(matchFigure(tpl,field([],random(seed*13),300)))hits++;
  assert.equal(hits,0,'random clutter was accepted as Cassiopeia');
});

test('A close duplicate of one star is rejected or resolved correctly, never misnamed',()=>{
  const tpl=template(cas.stars),truth=sky(cas.stars,views[0]);
  for(let i=0;i<5;i++)for(const offset of [1.5,4,9,20]){
    const cores=field(truth,random(70+i),40);
    cores.push({x:truth[i].x+offset,y:truth[i].y-offset*.5,rank:990});
    cores.sort((a,b)=>b.rank-a.rank);
    const result=matchFigure(tpl,cores);
    if(result)named(result,truth);
  }
});

test('Figures are not confused: a Dipper sky does not match Cassiopeia and the reverse',()=>{
  const casTpl=template(cas.stars),dipperTpl=template(dipper);
  const dipperSky=sky(dipper,{ra0:185,dec0:56,roll:.4,scale:900});
  const casSky=sky(cas.stars,views[0]);
  assert.equal(matchFigure(casTpl,field(dipperSky,random(8))),null);
  assert.equal(matchFigure(dipperTpl,field(casSky,random(9))),null);
  assert.equal(solve(field(casSky,random(9))),null);
});

test('Control: the generic matcher agrees with the Big Dipper solver on the same field',()=>{
  const tpl=template(dipper);
  for(const view of [{ra0:185,dec0:56,roll:0,scale:900},{ra0:165,dec0:50,roll:-2,scale:1300,cx:900,cy:500}]){
    const truth=sky(dipper,view),cores=field(truth,random(21));
    const old=solve(cores),generic=matchFigure(tpl,cores);
    named(generic,truth);
    assert.deepEqual(generic.points.map(p=>[p.hip,p.x,p.y]),old.points.map(p=>[p.hip,p.x,p.y]));
  }
});

test('Figures below the vertex minimum are never matched',()=>{
  assert.equal(minVertices,5);
  const cru=byId.get('Cru');
  assert.equal(matchFigure(template(cru.stars),field(sky(cru.stars,{ra0:187,dec0:-60}),random(2),0),{minSpan:10}),null);
});

test('Camera: zero orbit lands on each measured center by HIP, later angles are rigid catalog geometry',()=>{
  const camera=new THREE.PerspectiveCamera(50,1,1,300),group=new THREE.Group();
  const pad={x:120,top:190,bottom:160},w=1512,h=871;
  for(const scale of ['true','compressed'])for(const view of views){
    const model=prepare(cas,scale);
    const truth=sky(cas.stars,{...view,cx:w/2,cy:h/2});
    const snapshot=matchFigure(template(cas.stars),field(truth,random(4)));
    const origin=alignFigure(model,snapshot);
    assert.ok(origin);assert.equal(origin.figure,'Cas');
    const first=projectStandard(camera,group,0,w,h,model,pad,origin);
    model.stars.forEach((s,i)=>{
      const target=truth.find(p=>p.hip===s.hip);
      assert.ok(hypot(first.hits[i][0]-target.x,first.hits[i][1]-target.y)<1e-6,'HIP '+s.hip+' is off its measured center');
    });
    const eye=new THREE.Vector3(0,0,model.earth);
    for(const angle of [0,5,12,17.9]){
      const out=projectStandard(camera,group,angle,w,h,model,pad,origin);
      // The correction never changes a star's distance from the observer.
      out.pts.forEach((p,i)=>assert.ok(Math.abs(p.distanceTo(eye)-model.points[i].distanceTo(eye))<1e-9));
      assert.ok(out.hits.flat().every(Number.isFinite));
    }
    for(const angle of [18,30,48,54.9]){
      const out=projectStandard(camera,group,angle,w,h,model,pad,origin);
      out.pts.forEach((p,i)=>assert.ok(p.equals(model.points[i]),'model is not rigid at '+angle));
    }
    // From 55 degrees the measured opening has no remaining influence.
    for(const angle of [55,72,90]){
      const withOrigin=projectStandard(camera,group,angle,w,h,model,pad,origin).hits;
      const plain=projectStandard(camera,group,angle,w,h,model,pad).hits;
      assert.deepEqual(withOrigin,plain);
    }
  }
});

test('Camera alignment refuses partial, duplicated or foreign measurements',()=>{
  const model=prepare(cas),truth=sky(cas.stars,views[0]);
  assert.equal(alignFigure(model,null),null);
  assert.equal(alignFigure(model,{points:truth.slice(0,4)}),null);
  assert.equal(alignFigure(model,{points:[...truth.slice(0,4),{...truth[3]}]}),null);
  assert.equal(alignFigure(model,{points:truth.map((p,i)=>i?p:{...p,x:NaN})}),null);
  assert.equal(alignFigure(model,{points:sky(dipper,{ra0:185,dec0:56}).slice(0,5)}),null);
  assert.ok(alignFigure(model,{points:truth}));
});

// Brightness by catalog magnitude, with clutter that triples per magnitude.
// Faint figure stars then rank well outside the bright seed list.
function ranked(stars,points,rand,clutter=300,width=1520,height=860){
  const rank=mag=>10**(-.4*mag);
  const cores=points.map((p,i)=>({x:p.x,y:p.y,rank:rank(stars[i].mag)}));
  for(let i=0;i<clutter;i++)cores.push({x:width*rand(),y:height*rand(),rank:rank(3.3+Math.log(Math.max(1,rand()*300)/19)/Math.log(3))});
  return cores.sort((a,b)=>b.rank-a.rank);
}

test('Faint vertices are confirmed at their predicted places even when they rank behind the clutter',()=>{
  let beyond=0,matched=0;
  for(const id of ['CrB','Gem','Lep','Sco','UMi']){
    const figure=byId.get(id),tpl=template(figure.stars);
    assert.ok(figure.stars.length>anchorCount);
    const mid=figure.stars[Math.floor(figure.stars.length/2)];
    for(let seed=1;seed<=4;seed++){
      const truth=sky(figure.stars,{ra0:mid.ra+3,dec0:mid.dec-2,roll:seed*1.3,scale:420/Math.max(...tpl.map(p=>Math.hypot(p.x,p.y)))/2});
      const cores=ranked(figure.stars,truth,random(seed*31+figure.stars.length));
      const result=matchFigure(tpl,cores);
      // Clutter beside a predicted place may refuse a field, never misname it.
      if(!result)continue;
      matched++;named(result,truth);
      beyond+=truth.filter(p=>cores.findIndex(c=>c.x===p.x&&c.y===p.y)>=85).length;
    }
  }
  assert.ok(matched>=18,'only '+matched+' of 20 fields matched');
  assert.ok(beyond>20,'the fixture must place figure stars outside the seed list');
});

test('A missing or displaced faint vertex refuses the whole figure',()=>{
  const figure=byId.get('Gem'),tpl=template(figure.stars);
  const mid=figure.stars[8];
  const truth=sky(figure.stars,{ra0:mid.ra,dec0:mid.dec,roll:.9,scale:1250});
  named(matchFigure(tpl,ranked(figure.stars,truth,random(77))),truth);
  const faint=figure.stars.map((s,i)=>i).sort((a,b)=>figure.stars[b].mag-figure.stars[a].mag).slice(0,6);
  for(const i of faint){
    const stars=figure.stars.filter((_,j)=>j!==i);
    assert.equal(matchFigure(tpl,ranked(stars,truth.filter((_,j)=>j!==i),random(78+i))),null,'missing vertex '+i);
    const moved=truth.map((p,j)=>j===i?{...p,x:p.x+2.5,y:p.y-1.5}:p);
    assert.equal(matchFigure(tpl,ranked(figure.stars,moved,random(99+i),0)),null,'displaced vertex '+i);
  }
});

// Forty stray cores within 15 px of the missing star is far denser than any
// sky. A stand-in that survives sits within about 2 px of the true place.
test('A compact figure cannot be bent to accept a stray core far from a missing star',()=>{
  const figure=byId.get('Del'),tpl=template(figure.stars);
  let accepted=0;
  for(let seed=1;seed<=60;seed++){
    const rand=random(seed*211);
    const truth=sky(figure.stars,{ra0:309+4*rand(),dec0:14+4*rand(),roll:6.28*rand(),scale:3000+1500*rand()});
    for(let gone=0;gone<5;gone++){
      const cores=truth.filter((_,j)=>j!==gone).map((p,i)=>({x:p.x,y:p.y,rank:900-i}));
      // Stray bright cores scattered around the missing star's place.
      for(let k=0;k<40;k++)cores.push({x:truth[gone].x+30*(rand()-.5),y:truth[gone].y+30*(rand()-.5),rank:800*rand()});
      const result=matchFigure(tpl,cores.sort((a,b)=>b.rank-a.rank),{reachPx:Math.hypot(1520,860)/2});
      if(result&&Math.hypot(result.points[gone].x-truth[gone].x,result.points[gone].y-truth[gone].y)>2.5)accepted++;
    }
  }
  assert.equal(accepted,0);
});
