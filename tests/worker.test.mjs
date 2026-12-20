import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadImage,createCanvas} from '@napi-rs/canvas';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/edge.json',import.meta.url))).frames[0];
const source=fs.readFileSync(new URL('../extension/worker.js',import.meta.url),'utf8');
const tab={id:4,active:true,windowId:9,url:'https://stellarium.com/sky/'};
const fake=createCanvas(1024,550),g=fake.getContext('2d');
g.fillStyle='black';g.fillRect(0,0,1024,550);g.fillStyle='white';
for(const [,x,y] of fixture.points){g.beginPath();g.arc(x-510,y-324,4,0,2*Math.PI);g.fill()}
function worker(change){
 let call,active=tab,captures=0;
 const sent=[];
 const chrome={
  action:{onClicked:{addListener:fn=>{call=fn}}},
  tabs:{
    query:async()=>[active],
    sendMessage:async(id,data)=>{
      assert.equal(id,tab.id);
      sent.push(data);
      return {ready:true,w:1024,h:550,skip:[],seq:78}
    },
    captureVisibleTab:async id=>{
      captures++;
      assert.equal(id,tab.windowId);
      if(change)active={...tab,id:31};
      return fake.toDataURL()
    }
  }
 };
 function OffscreenCanvas(w,h){return createCanvas(w,h)}
 async function createImageBitmap(blob){
   const bitmap=await loadImage(Buffer.from(await blob.arrayBuffer()));
   bitmap.close=()=>{};return bitmap
 }
 vm.runInNewContext(source,{chrome,URL,Blob,atob,OffscreenCanvas,createImageBitmap});
 return {call,sent,count:()=>captures};
}
test('Toolbar worker returns only centroids after one local PNG frame (mock Chrome API)',async()=>{
 const w=worker(false);await w.call(tab);
 assert.equal(w.count(),1);
 assert.equal(w.sent.length,2);
 assert.equal(w.sent[1].kind,'cu-result');
 assert.equal(w.sent[1].seq,78);
 assert.deepEqual(Array.from(w.sent[1].solution.points,p=>p.hip),fixture.points.map(a=>a[0]));
 assert(!JSON.stringify(w.sent).includes('base64'));
});
test('Worker does not request a capture for other origins or deliver an obsolete frame after a tab change',async()=>{
 const w=worker(true);
 for(const url of ['https://example.org/sky/','https://stellarium.com/products/','http://stellarium.com/sky/'])await w.call({...tab,url});
 assert.equal(w.count(),0);
 await w.call(tab);
 assert.equal(w.count(),1);assert.equal(w.sent.length,1);assert.equal(w.sent[0].kind,'cu-prepare');
});
