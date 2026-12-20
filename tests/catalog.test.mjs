import test from 'node:test';
import assert from 'node:assert/strict';
import {byHIP,figures} from '../src/catalog.js';
import {stars,identify} from '../src/stars.js';

test('88 Western figures use 691 unique Hipparcos stars and 674 independent segments',()=>{
  const ids=figures.map(c=>c.id);
  assert.equal(ids.length,88);
  assert.equal(new Set(ids).size,88);
  assert.equal(new Set(figures.map(c=>c.name)).size,88);
  assert.ok(ids.includes('TrA'));
  assert.equal(byHIP.size,691);
  const memberships=new Map(),segments=new Set();
  for(const f of figures){
    assert.match(f.id,/^[A-Z][A-Za-z]{2}$/);
    assert.equal(new Set(f.stars.map(s=>s.hip)).size,f.stars.length);
    assert.equal(f.edges.length,f.thin.length);
    assert.equal(new Set(f.edges.flat()).size,f.stars.length);
    for(const [i,j] of f.edges){
      assert.ok(Number.isInteger(i)&&Number.isInteger(j)&&i!==j&&f.stars[i]&&f.stars[j],f.id);
      const key=[f.stars[i].hip,f.stars[j].hip].sort((a,b)=>a-b).join(',');
      assert.ok(!segments.has(key),f.id);segments.add(key);
    }
    for(const star of f.stars){
      assert.equal(star,byHIP.get(star.hip));
      memberships.set(star.hip,(memberships.get(star.hip)||0)+1);
    }
  }
  assert.equal(segments.size,674);
  assert.equal(memberships.size,691);
  const shared=[...memberships].filter(([,n])=>n===2).map(([hip])=>hip).sort((a,b)=>a-b);
  assert.deepEqual(shared,[677,25428,31685,39429]);
  assert.equal(figures.filter(c=>c.stars.length===2).length,8);
  assert.equal(figures.filter(c=>c.stars.length===3).length,14);
  assert.equal(figures.find(c=>c.id==='Eri').stars.length,28);
});

test('Hipparcos directions and magnitude are finite and weak parallaxes produce no distance',()=>{
  let flagged=0,named=0;
  for(const [id,s] of byHIP){
    assert.ok(Number.isInteger(id)&&id>0);
    assert.ok(s.ra>=0&&s.ra<360&&Math.abs(s.dec)<90);
    assert.ok(Number.isFinite(s.mag)&&s.err>0&&s.plx>0);
    assert.equal(s.uncertain,s.plx/s.err<5);
    if(s.uncertain){assert.equal(s.d,null);flagged++}
    else assert.ok(Math.abs(s.d-3261.56/s.plx)<.000001);
    if(!s.en.startsWith('HIP '))named++;else assert.equal(s.en,'HIP '+s.hip);
  }
  assert.equal(named,242);assert.equal(flagged,14);
  assert.equal(figures.filter(c=>c.stars.some(s=>s.uncertain)).length,11);
  assert.equal(byHIP.get(26311).en,'Alnilam');
  assert.equal(byHIP.get(26311).d,null);
  assert.equal(byHIP.get(24436).en,'Rigel');
  assert.ok(Math.abs(byHIP.get(27989).ra-88.79294)<.0001);
});

test('The Dipper keeps its original detector order and the complete Ursa Major graph',()=>{
  assert.deepEqual(stars.map(s=>s.hip),[54061,53910,58001,59774,62956,65378,67301]);
  const f=figures.find(c=>c.id==='UMa');
  assert.equal(f.stars.length,18);assert.equal(f.edges.length,19);
  const order=[6,5,4,3,0,1,2,3];
  for(let i=0;i<7;i++){
    const [a,b]=f.edges[i];
    assert.deepEqual([f.stars[a].hip,f.stars[b].hip],[stars[order[i]].hip,stars[order[i+1]].hip]);
    assert.equal(identify(stars[i].en,['HIP '+stars[i].hip]),i);
  }
  assert.equal(stars[5].plx,38.01);
  assert.equal(stars[5].d,byHIP.get(65378).d);
  assert.equal(stars[5].d.toFixed(1),'85.8');
});
