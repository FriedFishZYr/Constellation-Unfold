import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findCores,solve} from '../src/detect.js';

// 1920 × 980 CSS viewport, Megrez in the center at the original wide zoom.
// Relative positions rounded to whole pixels, no website imagery.
const samples=[
  [54061, 67,-36],[53910,75,3],[58001,21,26],[59774,0,0],
  [62956,-40,0],[65378,-73,-2],[67301,-114,26]
];
function tinyCores(omit=-1,drift=0){
  const width=300,height=170,data=new Uint8ClampedArray(4*width*height);
  for (const [i,[,u,v]] of samples.entries()){
    if(i===omit)continue;
    for(let row=-1;row<=0;row++)for(let col=-1;col<=0;col++){
      const x=160+u+col+(i===3?drift:0),y=80+v+row;
      data.set([198,228,255,255],4*(y*width+x));
    }
  }
  return findCores({data,width,height});
}
test('Wide view includes 2-by-2 pixel stars and preserves their measured centers',()=>{
  const match=solve(tinyCores().reverse());
  assert.deepEqual(match?.points.map(s=>[s.hip,s.x-160,s.y-80]),samples);
});
test('One missing wide-field star or a displaced bright neighbor does not yield a lock',()=>{
  for(let i=0;i<7;i++)assert.equal(solve(tinyCores(i)),null);
  assert.equal(solve(tinyCores(-1,4)),null);
});
