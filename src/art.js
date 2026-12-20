import * as THREE from './three.js';
import {stars} from './stars.js';
import {smooth,edges,mate} from './projection.js';
import {canvasFont} from './theme.js';

const dipper={stars,edges,mate};
const dipperGrid={y:-10,extent:42,step:5,centerX:0,centerZ:0};
const amber='#ffd398', ice='#abd6f7';
const known=s=>Number.isFinite(s.d)&&s.d>0;
const mag=s=>Number.isFinite(s.mag)?s.mag:4;
const tau=2*Math.PI;

// Sparse, decorative dust is stable during camera movement.
export function field(g,w,h){
  let seed=187;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  g.clearRect(0,0,w,h);
  for(let i=0;i<w*h/910;i++){
    const x=w*rand(),y=h*rand(),r=.23+Math.pow(rand(),4)*.87;
    g.fillStyle=rand()>.87?'#fde9cc':'#bfdcff';
    g.globalAlpha=.12+rand()*.46;
    g.beginPath();g.arc(x,y,r,0,tau);g.fill();
  }
  g.globalAlpha=1;
}
function line(g,[x,y],[u,v],color,thick=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.lineWidth=thick;g.strokeStyle=color;g.stroke();
}
function dot(g,x,y,r,color){
  g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill();
}
function ring(g,x,y,r,color,start=0,end=tau,weight=1){
  g.beginPath();g.arc(x,y,r,start,end);g.strokeStyle=color;g.lineWidth=weight;g.stroke();
}

// Project a circular patch of the model's reference plane. It only steadies
// the orbit. Depth is read from the sky patch and sight lines below.
function grid(g,projection,h,depth){
  const {xy}=projection;
  const {extent:r,y,step,centerX:cx=0,centerZ:cz=0}=projection.grid||dipperGrid;
  if(!(step>0&&r>0))return;
  const position=new THREE.Vector3();
  const plane=(x,z)=>xy(position.set(cx+x,y,cz+z));
  const fade=g.createLinearGradient(0,0,0,h);
  fade.addColorStop(0,'#7fa7cb00');fade.addColorStop(.25,'#7fa7cb8f');
  fade.addColorStop(.65,'#7fa7cbcc');fade.addColorStop(.93,'#7fa7cb00');
  g.save();
  const stride=step*Math.max(1,Math.ceil(r/(step*14)));
  const half=Math.floor(r/stride);
  for(let i=-half;i<=half;i++){
    const d=i*stride,t=Math.sqrt(Math.max(0,r*r-d*d));
    g.globalAlpha=depth*(i%2===0 ? .15 : .08);
    line(g,plane(d,-t),plane(d,t),fade,.8);
    line(g,plane(-t,d),plane(t,d),fade,.8);
  }
  g.beginPath();
  for(let i=0;i<=128;i++){
    const a=i*tau/128,p=plane(r*Math.cos(a),r*Math.sin(a));
    if(i===0)g.moveTo(...p);else g.lineTo(...p);
  }
  g.globalAlpha=.24*depth;g.strokeStyle=fade;g.stroke();
  g.restore();
}

// The figure as it is drawn on the sky: every star moved along its own sight
// line to one common distance from Earth (the median of the measured ones).
// From Earth this imprint and the real stars coincide exactly. From anywhere
// else the stem between them is the depth the flat drawing hides. A star
// without a usable distance already sits at that radius and gets no stem.
function sky(g,projection,w,h,selected,friend,fade,pad,model,quiet=0){
  // Returns the places its own two labels took, so star labels avoid them.
  const {pts,xy,eye,hits,eyeView}=projection,{stars,edges}=model;
  const reach=pts.map(p=>p.distanceTo(eye));
  const sorted=reach.filter((_,i)=>known(stars[i])).sort((a,b)=>a-b);
  if(!sorted.length)return;
  const m=sorted.length>>1,radius=(sorted[m]+sorted[sorted.length-1-m])/2;
  const dirs=pts.map((p,i)=>p.clone().sub(eye).divideScalar(reach[i]));
  const flat=dirs.map(d=>xy(eye.clone().addScaledVector(d,radius)));
  const axis=new THREE.Box3().setFromPoints(dirs).getCenter(new THREE.Vector3()).normalize();
  const spread=Math.max(...dirs.map(d=>d.angleTo(axis)))*1.16+.02;
  const u=new THREE.Vector3(1,0,0).cross(axis);if(u.lengthSq()<1e-6)u.set(0,1,0).cross(axis);
  u.normalize();const v=axis.clone().cross(u);
  const rim=Array.from({length:97},(_,k)=>{
    const a=k*tau/96,c=Math.cos(spread),r=Math.sin(spread);
    return xy(eye.clone().addScaledVector(axis,radius*c).addScaledVector(u,radius*r*Math.cos(a)).addScaledVector(v,radius*r*Math.sin(a)));
  });
  const many=stars.length>12,held=[];
  const top=Math.max(pad.top-40,pad.labelTop??0),bottom=Math.min(h-pad.bottom+34,pad.labelBottom??h);
  g.save();g.lineCap='round';
  g.beginPath();rim.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.closePath();
  g.globalAlpha=fade;g.fillStyle='#88b0f50d';g.fill();
  g.globalAlpha=.3*fade;g.strokeStyle='#9dc1ff';g.lineWidth=.8;g.stroke();
  g.globalAlpha=(many ? .3 : .42)*fade;g.setLineDash([2,4]);
  for(const [a,b] of edges)line(g,flat[a],flat[b],'#9dc1ff',.9);
  g.setLineDash([]);
  stars.forEach((star,i)=>{
    const on=i===selected||i===friend,ink=on?amber:ice;
    const gap=Math.hypot(hits[i][0]-flat[i][0],hits[i][1]-flat[i][1]);
    if(known(star)&&gap>1.5){
      g.globalAlpha=(on ? .95 : many ? .36 : .66)*fade;
      line(g,hits[i],flat[i],ink,on?1.3:1);
    }
    g.globalAlpha=(on ? .9 : many ? .4 : .55)*fade;
    dot(g,...flat[i],on?2.2:many?1.3:1.6,ink);
  });
  // Name the patch where its rim is farthest from the stars.
  const cx=hits.reduce((n,p)=>n+p[0],0)/hits.length,cy=hits.reduce((n,p)=>n+p[1],0)/hits.length;
  let best=null;
  for(const [x,y] of rim){
    if(x<70||x>w-70||y<top+13||y>bottom-13)continue;
    if(pad.hold?.some(b=>Math.abs(x-b.x)<b.w+110&&Math.abs(y-b.y)<34))continue;
    const d=Math.min(...hits.map(p=>Math.hypot(p[0]-x,p[1]-y)));
    if(!best||d>best.d)best={x,y,d};
  }
  g.font='500 '+(w<500?11:12)+'px '+canvasFont;g.textBaseline='middle';
  if(best&&best.d>26&&quiet<1){
    const out=Math.hypot(best.x-cx,best.y-cy)||1,dx=(best.x-cx)/out,dy=(best.y-cy)/out;
    const text='As drawn on the sky',half=g.measureText(text).width/2;
    g.textAlign='center';g.globalAlpha=fade*(1-quiet);g.fillStyle='#a8b7cc';
    const tx=Math.max(half+14,Math.min(w-half-14,best.x+dx*(half+10))),ty=best.y+dy*13;
    g.fillText(text,tx,ty);held.push({x:tx,y:ty,w:half+2});
  }
  // Earth is the point every sight line leaves from. Mark it, or point to it.
  if(eyeView){
    const [ex,ey,ez]=eyeView,box=[34,top,w-34,bottom-17];
    let p=ez>1e-6?xy(eye):null,inside=p&&p[0]>box[0]&&p[0]<box[2]&&p[1]>box[1]&&p[1]<box[3];
    const far=Math.hypot(ex,ey);
    // The selected star's whole sight line is the distance the readout gives.
    if(p&&known(stars[selected])){
      const aim=flat[selected],reachPx=Math.hypot(aim[0]-p[0],aim[1]-p[1]);
      if(reachPx<6000){g.globalAlpha=.3*fade;line(g,p,Math.hypot(hits[selected][0]-p[0],hits[selected][1]-p[1])<reachPx?aim:hits[selected],amber,.9)}
    }
    g.globalAlpha=.9*fade;g.fillStyle=g.strokeStyle='#cfe0ff';g.lineWidth=1.2;
    if(inside){
      ring(g,p[0],p[1],5,'#cfe0ff',0,tau,1.2);dot(g,p[0],p[1],1.8,'#cfe0ff');
      g.textAlign='center';g.fillText('Earth',p[0],p[1]+17);held.push({x:p[0],y:p[1]+8,w:22});
    }else if(far>1e-9){
      const nx=ex/far,ny=ey/far;
      const t=Math.min(nx>0?(box[2]-cx)/nx:nx<0?(box[0]-cx)/nx:Infinity,ny>0?(box[3]-cy)/ny:ny<0?(box[1]-cy)/ny:Infinity);
      const x=cx+nx*t,y=cy+ny*t,s=5;
      g.beginPath();g.moveTo(x-nx*s-ny*s,y-ny*s+nx*s);g.lineTo(x,y);g.lineTo(x-nx*s+ny*s,y-ny*s-nx*s);g.stroke();
      g.textAlign='center';
      const tx=x-nx*30,ty=y-ny*16;
      g.fillText('Earth',tx,ty);held.push({x:(tx+x)/2,y:(ty+y)/2,w:Math.abs(tx-x)/2+22});
    }
  }
  g.restore();
  return held;
}

// quiet runs from 0, every label that fits, to 1, only the selected pair. A
// small window uses 1 and the viewer eases between the two.
export function paint(g,projection,w,h,selected,yaw,phase,pad,model=projection.model||dipper,quiet=0){
  const {hits,depth}=projection,{stars,edges,thin,mate}=model;
  const friend=mate[selected];
  g.clearRect(0,0,w,h);
  const depthFade=smooth((yaw-8)/40)*(projection.grid?.fade??1);
  if(depthFade>0)grid(g,projection,h,depthFade);
  const reveal=smooth((yaw-3)/22);
  const held=[...(reveal>0&&projection.eye?sky(g,projection,w,h,selected,friend,reveal,pad,model,quiet)||[]:[]),...(pad.hold||[])];
  g.save();
  g.lineCap='round';
  // Give a long figure the same reveal time as a short one. Highlight the
  // selected edge last to keep its color legible at crossings.
  const edgePhase=.087/Math.max(1,edges.length-1);
  for(let pass=0;pass<2;pass++)edges.forEach(([a,b],k)=>{
    const focus=(a===selected&&b===friend)||(a===friend&&b===selected);
    if(Number(focus)!==pass)return;
    const t=smooth((phase-k*edgePhase)/.1);
    if(t===0)return;
    const end=hits[b].map((n,i)=>hits[a][i]*(1-t)+n*t);
    if(!known(stars[a])||!known(stars[b]))g.setLineDash([4,5]);
    const faint=thin?.[k];
    line(g,hits[a],end,focus?'#f9c986':faint?'#9dc1ff8a':'#9dc1ffce',focus ? 1.65 : faint ? .9 : 1.1);
    g.setLineDash([]);
  });
  const order=stars.map((_,i)=>i);
  const rank=i=>i===selected?2:i===friend?1:0;
  order.sort((i,j)=>rank(i)-rank(j)||(depth[j]-depth[i]));
  const size=w<430?3.45:w>1000?5:4.1;
  const many=hits.length>12;
  for(const i of order){
    const [x,y]=hits[i],star=stars[i],hot=i===selected;
    const warm=hot||i===friend;
    // Ensure even very faint endpoints remain clickable at narrow widths.
    const r=Math.max(hot?3.8:2.35,Math.min(6.4,size-(mag(star)-1.75)*.63-(many ? .45 : 0)));
    const span=r*(hot?10:many?5.5:7),halo=g.createRadialGradient(x,y,0,x,y,span);
    halo.addColorStop(0,warm?'#ffeac1f7':'#d2effffa');
    halo.addColorStop(.16,warm?'#ffd4928c':'#8cc5ff91');
    halo.addColorStop(.42,warm?'#f7ac4625':'#60aeff24');
    halo.addColorStop(1,'#7fbeff00');
    dot(g,x,y,span,halo);
    if(known(star)){
      if(hot||r>4.5){
        const n=r*3.4;
        line(g,[x-n,y],[x+n,y],'#e7f2ff8c',.7);line(g,[x,y-n],[x,y+n],'#e7f2ff8c',.7);
      }
      dot(g,x,y,r,warm?'#fff0d1':'#eaf6ff');
      dot(g,x,y,r*.66,'#ffffff');
    }else{
      const radius=Math.max(4,r+.5);
      dot(g,x,y,radius,'#0b0e13');
      ring(g,x,y,radius,warm?amber:'#c6e7ff',0,tau,1.6);
    }
    if(hot){
      for(let j=0;j<4;j++)ring(g,x,y,r+10,amber,j*Math.PI/2+.16,(j+1)*Math.PI/2-.16,1.25);
    }
    if(phase<.3){g.save();g.globalAlpha=.74*(1-smooth(phase/.3));ring(g,x,y,9+phase*50,'#b9deff');g.restore()}
  }
  g.restore();
  if(phase<.47)return [];
  g.save();g.globalAlpha=smooth((phase-.47)/.31);
  const result=labelStars(g,hits,w,h,selected,friend,pad,model,held,quiet);
  g.restore();return result;
}

// A line cannot cross a label if its whole rectangle lies on one side of
// the line or their horizontal/vertical intervals have no intersection.
function crosses([ax,ay],[bx,by],x,y,w,h){
  if(Math.max(ax,bx)<x-w||Math.min(ax,bx)>x+w||Math.max(ay,by)<y-h||Math.min(ay,by)>y+h)return false;
  const dx=bx-ax,dy=by-ay;
  return Math.abs(dx*(y-ay)-dy*(x-ax))<=Math.abs(dx)*h+Math.abs(dy)*w;
}

const dirs=[[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]];
function labelStars(g,hits,width,height,selected,friend,pad,model,held=[],quiet=0){
  const {stars,edges}=model;
  const font=width<500?12:width>1100?15:13;
  g.font='500 '+font+'px '+canvasFont;
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const boxes=held.map(b=>({...b,i:-1,held:true}));
  const top=Math.max(13,pad.top-30,pad.labelTop??0),bottom=Math.min(height-13,height-pad.bottom+27,pad.labelBottom??height);
  const most=Math.max(2,Math.min(stars.length,Math.floor(width*(bottom-top)/12900)));
  const order=stars.map((_,i)=>i).filter(i=>i!==selected&&i!==friend)
    .sort((a,b)=>mag(stars[a])-mag(stars[b]));
  if(friend!==selected&&stars[friend])order.unshift(friend);
  order.unshift(selected);
  for(const i of order){
    if(boxes.length-held.length>=most)break;
    const [x,y]=hits[i],star=stars[i],important=i===selected||i===friend;
    if(quiet>=1&&!important)continue;
    const long=width>530&&(important||stars.length<=8)||i===selected&&!known(star);
    const detail=known(star)?(star.d>=1000?Math.round(star.d):star.d.toFixed(1))+' ly':'distance unknown';
    const options=long?[star.en+'  '+detail,star.en]:[star.en];
    let best;
    for(const text of options){
      const w=Math.ceil(g.measureText(text).width/2)+3;
      if(2*w+8>width||top>bottom)continue;
      // Short leaders may rescue a focus label in a crowded knot. Leave out
      // low-priority labels if their only options would cross another label.
      search:for(const sep of important?[0,14,29,48,72,98]:[0,15,32]){
        for(const [dx,dy] of dirs){
          const offset=(i===selected?18:13)+sep;
          const u=Math.max(w+4,Math.min(width-w-4,x+dx*(w+offset)));
          const v=Math.max(top,Math.min(bottom,y+dy*(10+offset)));
          if(boxes.some(b=>Math.abs(b.x-u)<b.w+w+5&&Math.abs(b.y-v)<23))continue;
          let ok=true;
          for(let k=0;k<hits.length;k++){
            const [a,b]=hits[k];
            const sx=Math.max(0,Math.abs(a-u)-w),sy=Math.max(0,Math.abs(b-v)-10);
            if(sx*sx+sy*sy<(k===selected?16*16:9*9)){ok=false;break}
          }
          if(!ok)continue;
          const costBase=sep+(dx&&dy?6:dx?2:0);
          if(best&&costBase>=best.cost)continue;
          let cost=costBase;
          for(const [a,b] of edges){
            if(crosses(hits[a],hits[b],u,v,w,10))cost+=36;
          }
          if(sep&&boxes.some(b=>crosses([x,y],[u,v],b.x,b.y,b.w,11)))cost+=100;
          if(!best||cost<best.cost)best={x:u,y:v,w,i,text,cost,sep};
          if(cost===0)break search;
        }
        if(best&&best.cost<=sep+6)break;
      }
      if(best&&best.cost<35)break;
    }
    if(best&&(important||best.cost<36))boxes.push(best);
  }
  boxes.splice(0,held.length);
  const full=g.globalAlpha,alpha=b=>full*(b.i===selected||b.i===friend?1:1-quiet);
  for(const b of boxes){
    if(!b.sep)continue;
    g.globalAlpha=alpha(b);
    const [x,y]=hits[b.i],dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy);
    const f=1-Math.min(b.w/Math.max(.01,Math.abs(dx)),10/Math.max(.01,Math.abs(dy)));
    const start=b.i===selected?17:9;
    if(d*f>start)line(g,[x+dx*start/d,y+dy*start/d],[x+dx*f,y+dy*f],'#a6c7e7a5',.9);
  }
  for(const b of boxes){
    g.globalAlpha=alpha(b);
    g.strokeStyle='#0b0e13ee';g.lineWidth=4;g.strokeText(b.text,b.x,b.y);
    const focus=b.i===selected||b.i===friend;
    g.fillStyle=focus?'#ffda9e':stars[b.i].en.startsWith('HIP ')?'#aabdd6':'#f4f6fa';
    g.fillText(b.text,b.x,b.y);
  }
  g.globalAlpha=full;
  return boxes;
}
