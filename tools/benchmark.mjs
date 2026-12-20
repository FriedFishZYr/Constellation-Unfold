// Exercise detection in isolation. This deliberately excludes capture and
// pattern matching. Compare medians on the same computer and Node version.
import {findCores} from '../src/detect.js';
import {stat} from 'node:fs/promises';
import assert from 'node:assert/strict';

const width=3840,height=2160;
const data=new Uint8ClampedArray(width*height*4);
data.fill(10);
for(let i=3;i<data.length;i+=4)data[i]=255;
for(let row=0;row<20;row++)for(let col=0;col<30;col++){
  const x=60+col*128,y=50+row*108;
  for(let j=0;j<7;j++){
    const start=((y+j)*width+x)*4;
    data.fill(255,start,start+7*4);
  }
}
const times=[];
for(let i=0;i<34;i++){
  const start=performance.now();
  const cores=findCores({data,width,height},2);
  const elapsed=performance.now()-start;
  assert.equal(cores.length,520);
  if(i>=4)times.push(elapsed);
}
times.sort((a,b)=>a-b);
console.log('4K synthetic sky, 600 spots, '+process.version+', 30 timed runs');
console.log('Detector median',((times[14]+times[15])/2).toFixed(2),'ms, p95',times[28].toFixed(2),'ms');
for(const file of ['content','worker','bridge']){
  const {size}=await stat('extension/'+file+'.js');
  console.log(file+'.js',size,'bytes');
}
