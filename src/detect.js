import {stars} from './stars.js';

// Extract compact bright components, with dimensions in CSS pixels. Generates
// no bitmap output. Stellar cores are brighter and rounder than label strokes.
export function findCores({data,width:w,height:h},scale=1,offset=[0,0]){
 // One bit per pixel lets the component scan skip 32 dark pixels at once.
 const n=w*h,mask=new Uint32Array(Math.ceil(n/32)),cores=[];
 let count=0;
 for(let i=0;i<n;i++){
   const p=4*i;
   if(data[p+3]>150 && (data[p]+2*data[p+1]+data[p+2])>4*131){
     mask[i>>>5]|=1<<(i&31);
     count++;
   }
 }
 if(!count)return cores;
 // Clearing each bit on enqueue bounds even a single connected island by count.
 const q=new Int32Array(count);
 // At a wide field, even the selected star Megrez can be a 2 × 2 px
 // island. Keep small round islands and let all seven points verify the fit.
 const min=1.4*scale,max=20*scale;
 for(let block=0;block<mask.length;block++)while(mask[block]){
   // Visit the lowest set bit first to preserve row order for equal ranks.
   const bits=mask[block],first=bits&-bits;
   const i=block*32+31-Math.clz32(first);
   mask[block]^=first;
   let sum=0,xx=0,yy=0,head=0,tail=0,lo=w,hi=0,top=h,bot=0,bright=0;
   q[tail++]=i;
   while(head<tail){
     const j=q[head++],x=j%w,y=(j-x)/w,p=j*4;
     if(x<lo)lo=x;if(x>hi)hi=x;if(y<top)top=y;if(y>bot)bot=y;
     const val=(data[p]+2*data[p+1]+data[p+2])/4;
     const v=val-95;
     sum+=v;xx+=v*x;yy+=v*y;bright=Math.max(bright,val);
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
       const k=j+dy*w+dx;
       if(k<0||k>=n||x+dx<0||x+dx>=w)continue;
       const word=k>>>5,bit=1<<(k&31);
       if(mask[word]&bit){mask[word]^=bit;q[tail++]=k}
     }
   }
   const a=hi-lo+1,b=bot-top+1,round=Math.min(a,b)/Math.max(a,b),fill=tail/(a*b);
   if(a<min||b<min||a>max||b>max||tail<Math.max(3,2.5*scale*scale)||round<.51||fill<.41||bright<153)continue;
   const x=(xx/sum+.5)/scale+offset[0],y=(yy/sum+.5)/scale+offset[1];
   cores.push({x,y,rank:sum*round*fill/scale**2});
 }
 return cores.sort((a,b)=>b.rank-a.rank).slice(0,520);
}
const r=Math.PI/180,{cos,sin,hypot}=Math;
const center=stars[3],c=center.dec*r;
const model=stars.map(s=>{
 const a=(s.ra-center.ra)*r,b=s.dec*r;
 const k=2/(1+sin(c)*sin(b)+cos(c)*cos(b)*cos(a));
 return {x:-k*cos(b)*sin(a),y:-k*(cos(c)*sin(b)-sin(c)*cos(b)*cos(a))};
});
function fit(src,dst){
 let x=0,y=0,u=0,v=0;
 const n=src.length;
 for(let i=0;i<n;i++){x+=src[i].x/n;y+=src[i].y/n;u+=dst[i].x/n;v+=dst[i].y/n}
 let dot=0,cross=0,total=0;
 for(let i=0;i<n;i++){
   const X=src[i].x-x,Y=src[i].y-y,U=dst[i].x-u,V=dst[i].y-v;
   dot+=X*U+Y*V;cross+=X*V-Y*U;total+=X*X+Y*Y;
 }
 const a=dot/total,b=cross/total;
 return p=>({x:u+a*(p.x-x)-b*(p.y-y),y:v+b*(p.x-x)+a*(p.y-y)});
}
// Match a *complete* asterism. A missing star is never filled by extrapolation.
export function solve(cores){
 const seeds=cores.slice(0,85),matches=[];
 for(const a of seeds) for(const b of seeds){
   const span=hypot(a.x-b.x,a.y-b.y); if(span<90)continue;
   const project=fit([model[0],model[6]],[a,b]);
   const picked=[a,null,null,null,null,null,b];
   let ok=true;
   for(const i of [1,2,4,5,3]){
     const {x,y}=project(model[i]);
     let d=Math.max(3,span*.034)**2,best=null;
     for(const q of cores){
       const d2=(q.x-x)**2+(q.y-y)**2;
       if(d2<d){d=d2;best=q}
     }
     if(!best||picked.includes(best)){ok=false;break}
     picked[i]=best;
   }
   if(!ok)continue;
   const refined=fit(model,picked);
   const points=picked.map(({x,y},i)=>{
     const p=refined(model[i]);
     return {hip:stars[i].hip,x,y,residual:hypot(x-p.x,y-p.y)};
   });
   const rms=Math.sqrt(points.reduce((s,p)=>s+p.residual**2,0)/7);
   if(rms>Math.max(.82,span*.006)||points.some(p=>p.residual>Math.max(1.6,span*.011)))continue;
   matches.push({points,rms,span,score:rms/span});
 }
 matches.sort((a,b)=>a.score-b.score);
 if(!matches.length)return null;
 if(matches.length>1&&matches[1].score<matches[0].score*2+.001)return null;
 return matches[0];
}
