import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findCores, solve} from '../src/detect.js';
import {stars,identify} from '../src/stars.js';
const frames=JSON.parse(readFileSync(new URL('./fixtures/edge.json',import.meta.url))).frames;
test('Live centroids return the same identifications when unordered among distractors',()=>{
 for(const frame of frames.slice(0,6)){
   const points=frame.points.map(([,x,y])=>({x,y})).reverse();
   const result=solve([{x:1024,y:145},...points,{x:600,y:750},{x:1235,y:990}]);
   assert.deepEqual(result.points.map(p=>[p.hip,p.x,p.y]),frame.points.map(p=>p.slice(0,3)));
 }
});
function synth(scale,omit=-1){
 const w=1024*scale,h=550*scale;
 const data=new Uint8ClampedArray(w*h*4);
 const spots=frames[0].points.map(([,x,y])=>[x-510,y-324]);
 for(let i=0;i<spots.length;i++){
   if(i===omit)continue;
   const [x,y]=spots[i].map(a=>a*scale);
   for(let r=Math.floor(y)-14;r<y+14;r++)for(let c=Math.floor(x)-14;c<x+14;c++){
     if(Math.hypot(r+.5-y,c+.5-x)>scale*4)continue;
     data.set([180,213,255,255],(r*w+c)*4);
   }
 }
 return {data,width:w,height:h}
}
test('Pixel → CSS conversion is stable at 1×, 1.25× and 2×',()=>{
 for(const dpr of [1,1.25,2]){
   const map=solve(findCores(synth(dpr),dpr,[510,324]));
   assert.ok(map);
   map.points.forEach(({x,y},i)=>{
    const [,u,v]=frames[0].points[i];assert(Math.hypot(u-x,v-y)<.35)
   });
 }
});
test('A missing star is not reconstructed; blank frame rejected',()=>{
 for(let i=0;i<7;i++)assert.equal(solve(findCores(synth(1,i))),null);
 assert.equal(solve([]),null);
});
function raster(width,height){
 const data=new Uint8ClampedArray(width*height*4);
 function spot(x,y){
   for(const row of [y,y+1]){
     const p=(row*width+x)*4;
     data.fill(255,p,p+8);
   }
 }
 return {data,width,height,spot};
}
test('Cores crossing 32-bit words stay connected, but opposite row edges stay separate',()=>{
 const frame=raster(65,9);
 // The first pixel is bit 31. The final spot reaches the last partial word.
 for(const [x,y] of [[31,0],[63,0],[0,1],[8,4],[16,4],[63,7]])frame.spot(x,y);
 assert.deepEqual(findCores(frame),[[32,1],[64,1],[1,2],[9,5],[17,5],[64,8]]
   .map(([x,y])=>({x,y,rank:640})));
});
test('Blank frames and a single giant connected component produce no cores',()=>{
 const frame=raster(257,129);
 assert.deepEqual(findCores(frame),[]);
 frame.data.fill(255);
 assert.deepEqual(findCores(frame),[]);
});
test('Sparse fields retain scan order for tied ranks through the 520-core cutoff',()=>{
 const frame=raster(2049,513),expected=[];
 for(let y=2;y<513;y+=19)for(let x=4;x<2000;x+=100){
   frame.spot(x,y);
   expected.push({x:x+1+17,y:y+1-5,rank:640});
 }
 assert.deepEqual(findCores(frame,1,[17,-5]),expected.slice(0,520));
});
test('Only strong identifier and component matches pass',()=>{
 assert.equal(identify('Dubhe A',['HD 95689A']),0);
 assert.equal(identify('Mizar B',['WDS J13239+5456B']),5);
 assert.equal(identify('Merak',['HIP 54061']),-1);
 assert.equal(identify('Rigel',['HIP 24436']),-1);
 for(const s of stars)assert.equal(identify(s.en,['HIP '+s.hip]),stars.indexOf(s));
});
