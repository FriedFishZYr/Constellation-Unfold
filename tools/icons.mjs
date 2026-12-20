// Draws the extension icons: the cube from the interface, with stars at its
// corners and the amber selected pair. Run with: node tools/icons.mjs
import {createCanvas} from '@napi-rs/canvas';
import {writeFile,mkdir} from 'node:fs/promises';
await mkdir('extension/icons',{recursive:true});
const corners=[[12,3],[20,7.5],[20,16.5],[12,21],[4,16.5],[4,7.5],[12,12]];
const lines=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[5,6],[1,6],[6,3]];
for(const size of [16,32,48,128]){
  const c=createCanvas(size,size),g=c.getContext('2d'),k=size/24;
  g.fillStyle='#0b0e13';g.beginPath();g.roundRect(0,0,size,size,size*.22);g.fill();
  const glow=g.createRadialGradient(size*.35,size*.7,0,size*.35,size*.7,size*.8);
  glow.addColorStop(0,'rgba(136,176,245,.22)');glow.addColorStop(1,'rgba(136,176,245,0)');
  g.fillStyle=glow;g.fillRect(0,0,size,size);
  // Inset the figure so the corner stars clear the rounded edge.
  const at=([x,y])=>[(12+(x-12)*.78)*k,(12+(y-12)*.78)*k];
  g.lineCap='round';g.lineWidth=Math.max(1,size/22);
  for(const [a,b] of lines){
    const warm=a===1&&b===6;
    g.strokeStyle=warm?'#fcd197':'#9dc1ff';g.globalAlpha=warm?1:.85;
    g.beginPath();g.moveTo(...at(corners[a]));g.lineTo(...at(corners[b]));g.stroke();
  }
  g.globalAlpha=1;
  corners.forEach((p,i)=>{
    const [x,y]=at(p),warm=i===1||i===6,r=Math.max(1,size/(warm?13:17));
    g.fillStyle=warm?'#ffe9c4':'#f4f8ff';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  });
  await writeFile(`extension/icons/icon-${size}.png`,c.toBuffer('image/png'));
}
