// Reusable one-frame figure matcher. Pure functions with no DOM, catalog or
// camera dependency: a template comes from catalog coordinates, the cores come
// from the detector, and the result names each measured center by HIP.
// The Big Dipper keeps its own solver in detect.js as the control.
const rad=Math.PI/180,{cos,sin,hypot,sqrt}=Math;

// Fewer than five vertices leave too few independent checks after the two
// anchor stars fix position, scale and roll.
export const minVertices=5;

// Stereographic plane around the figure's mean direction. East is to the
// left and north is up, as on the sky. Units are arbitrary: only shape matters.
export function template(stars){
  const dirs=stars.map(({ra,dec})=>[cos(dec*rad)*cos(ra*rad),cos(dec*rad)*sin(ra*rad),sin(dec*rad)]);
  const sum=[0,1,2].map(k=>dirs.reduce((s,v)=>s+v[k],0)),len=hypot(...sum);
  if(!(len>1e-9))return null;
  const n=sum.map(v=>v/len),flat=hypot(n[0],n[1]);
  const east=flat>1e-9?[-n[1]/flat,n[0]/flat,0]:[0,1,0];
  const north=[n[1]*east[2]-n[2]*east[1],n[2]*east[0]-n[0]*east[2],n[0]*east[1]-n[1]*east[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return stars.map((s,i)=>{
    const k=2/(1+dot(dirs[i],n));
    return {hip:s.hip,mag:s.mag,x:-k*dot(dirs[i],east),y:-k*dot(dirs[i],north)};
  });
}

// Least-squares similarity (translation, rotation, uniform scale, no mirror).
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

// Complex helpers for the conformal fit below. A value is [re, im].
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const conj=a=>[a[0],-a[1]];
const div=(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d]};

// Two stereographic views of the same sphere, about different centers and with
// any roll and zoom, differ by exactly a Moebius map w=(a z+b)/(c z+1). Fitting
// one removes the projection difference between the template and an off-center
// sky, so the remaining residual is measurement noise and can be held to about
// a pixel however far the figure sits from the middle of the screen.
// Inputs are normalized by the caller. Returns null for a degenerate system.
function conformal(z,w){
  const m=[[[0,0],[0,0],[0,0]],[[0,0],[0,0],[0,0]],[[0,0],[0,0],[0,0]]],rhs=[[0,0],[0,0],[0,0]];
  for(let k=0;k<z.length;k++){
    const row=[z[k],[1,0],mul([-z[k][0],-z[k][1]],w[k])];
    for(let i=0;i<3;i++){
      const left=conj(row[i]),t=mul(left,w[k]);
      rhs[i][0]+=t[0];rhs[i][1]+=t[1];
      for(let j=0;j<3;j++){const v=mul(left,row[j]);m[i][j][0]+=v[0];m[i][j][1]+=v[1]}
    }
  }
  for(let col=0;col<3;col++){
    let pivot=col;
    for(let r=col+1;r<3;r++)if(hypot(...m[r][col])>hypot(...m[pivot][col]))pivot=r;
    if(hypot(...m[pivot][col])<1e-12)return null;
    [m[col],m[pivot]]=[m[pivot],m[col]];[rhs[col],rhs[pivot]]=[rhs[pivot],rhs[col]];
    for(let r=col+1;r<3;r++){
      const factor=div(m[r][col],m[col][col]);
      for(let j=col;j<3;j++)m[r][j]=sub(m[r][j],mul(factor,m[col][j]));
      rhs[r]=sub(rhs[r],mul(factor,rhs[col]));
    }
  }
  const out=[];
  for(let i=2;i>=0;i--){
    let acc=rhs[i];
    for(let j=i+1;j<3;j++)acc=sub(acc,mul(m[i][j],out[j]));
    out[i]=div(acc,m[i][i]);
  }
  const [a,b,c]=out;
  return {bend:hypot(...c),map:p=>{const top=mul(a,p),low=mul(c,p);return div([top[0]+b[0],top[1]+b[1]],[low[0]+1,low[1]])}};
}

// Match a *complete* figure or return null.
//  1. Anchor. The five brightest vertices by catalog magnitude (all of them
//     when magnitudes are unknown) must be found among the brightest cores.
//     Their two most separated members are tried against every ordered pair
//     of bright cores with a similarity, and each other anchor must find its
//     own bright core near the predicted place. The search radius grows with
//     angular size, which is what limits how far an off-center sky bends it.
//  2. Verify. The anchors are refitted with the exact conformal model and
//     must agree to a fraction of a pixel.
//  3. Complete. The model then predicts every remaining vertex. Each must
//     have its own core, of any brightness, within 1.5 px of the prediction.
//     The model is refitted as vertices join. Fainter figure stars are thus
//     never searched for blindly, only confirmed where they have to be.
//  4. Decide. All vertices must satisfy the residual limits together and the
//     best candidate must clearly beat the runner-up.
// A missing, displaced or ambiguous star is never filled in or guessed.

// Residual limits in CSS pixels after the conformal fit. They do not grow with
// zoom: a looser limit lets a stray core stand in for a missing star. In the
// live pilot clean frames gave an rms of 0.03 to 0.04 px. Frames where a
// satellite icon touched one star gave 0.37 to 0.39 px and moved that star's
// center by about 2 px, so those must be refused.
export const tolerance={rms:.3,max:.6};
export const anchorCount=5,growRadius=1.5;

export function matchFigure(tpl,cores,{seedCount=85,minSpan=90,limits=tolerance,reachPx=1100}={}){
  const n=tpl?.length||0;
  if(n<minVertices||!cores?.length)return null;
  let anchors=tpl.map((_,i)=>i);
  if(n>anchorCount&&tpl.every(p=>Number.isFinite(p.mag))){
    anchors=anchors.sort((a,b)=>tpl[a].mag-tpl[b].mag||a-b).slice(0,anchorCount).sort((a,b)=>a-b);
  }
  const others=tpl.map((_,i)=>i).filter(i=>!anchors.includes(i));
  let first=anchors[0],last=anchors[1],far=-1;
  for(const i of anchors)for(const j of anchors){
    if(j<=i)continue;
    const d=hypot(tpl[i].x-tpl[j].x,tpl[i].y-tpl[j].y);
    if(d>far){far=d;first=i;last=j}
  }
  if(!(far>0))return null;
  // In this plane a separation is close to the angle in radians.
  const reach=Math.min(.05,.008+.06*far);
  const mx=anchors.reduce((s,i)=>s+tpl[i].x,0)/anchors.length,my=anchors.reduce((s,i)=>s+tpl[i].y,0)/anchors.length;
  const z=tpl.map(p=>[(p.x-mx)/far,(p.y-my)/far]);
  const rest=anchors.filter(i=>i!==first&&i!==last);
  const seeds=cores.slice(0,seedCount),matches=[];
  for(const a of seeds)for(const b of seeds){
    const span=hypot(a.x-b.x,a.y-b.y);
    if(span<minSpan)continue;
    // The conformal bend equals far*tan(offset/2)/2, where offset is the angle
    // between the view center and the figure. A figure that is on screen lies
    // within reachPx of that center (half the frame's diagonal), which bounds
    // the offset at this scale. Without the bound a compact figure could be
    // bent to fit a stray core several pixels from a missing star.
    const maxBend=1.1*reachPx*far*far/(4*span)+.001;
    const project=fit([tpl[first],tpl[last]],[a,b]);
    // Every bright core inside the search radius is a candidate for its
    // anchor, not only the nearest one. Two cores that fit equally well then
    // surface as two candidates and the figure is refused, not misnamed.
    const options=[];
    let ok=true,combos=1;
    for(const i of rest){
      const {x,y}=project(tpl[i]),limit=Math.max(3,span*reach)**2,near=[];
      for(const q of seeds){
        const d2=(q.x-x)**2+(q.y-y)**2;
        if(d2<limit&&q!==a&&q!==b)near.push([d2,q]);
      }
      if(!near.length){ok=false;break}
      near.sort((u,v)=>u[0]-v[0]);
      options.push(near.slice(0,3).map(e=>e[1]));
      combos*=options.at(-1).length;
    }
    // A crowded field with too many alternatives is ambiguous by itself.
    if(!ok||combos>243)continue;
    const choice=options.map(()=>0);
    candidate:for(let c=0;c<combos;c++){
      const picked=new Array(n).fill(null);
      picked[first]=a;picked[last]=b;
      rest.forEach((i,k)=>{picked[i]=options[k][choice[k]]});
      for(let k=0;k<choice.length;k++){if(++choice[k]<options[k].length)break;choice[k]=0}
      if(new Set(anchors.map(i=>picked[i])).size!==anchors.length)continue;
      const ux=anchors.reduce((s,i)=>s+picked[i].x,0)/anchors.length,uy=anchors.reduce((s,i)=>s+picked[i].y,0)/anchors.length;
      const refit=set=>conformal(set.map(i=>z[i]),set.map(i=>[(picked[i].x-ux)/span,(picked[i].y-uy)/span]));
      const residual=(model,i)=>{const [u,v]=model.map(z[i]);return hypot(picked[i].x-ux-u*span,picked[i].y-uy-v*span)};
      const within=(model,set)=>{
        let sum=0;
        for(const i of set){const r=residual(model,i);if(r>limits.max)return false;sum+=r*r}
        return Math.sqrt(sum/set.length)<=limits.rms;
      };
      let have=anchors.slice(),model=refit(have);
      // A strong bend would mean a view center implausibly far from the figure.
      if(!model||model.bend>maxBend||!within(model,have))continue;
      let waiting=others.slice();
      while(waiting.length){
        const found=[];
        for(const i of waiting){
          const [u,v]=model.map(z[i]),x=ux+u*span,y=uy+v*span;
          let d=growRadius**2,best=null;
          for(const q of cores){
            const d2=(q.x-x)**2+(q.y-y)**2;
            if(d2<d){d=d2;best=q}
          }
          if(best)found.push([i,best]);
        }
        if(!found.length)continue candidate;
        for(const [i,q] of found){
          if(picked.includes(q))continue candidate;
          picked[i]=q;
        }
        have=have.concat(found.map(e=>e[0]));
        waiting=waiting.filter(i=>!picked[i]);
        model=refit(have);
        if(!model||model.bend>maxBend)continue candidate;
      }
      const all=tpl.map((_,i)=>i);
      if(!within(model,all))continue;
      const points=picked.map(({x,y},i)=>({hip:tpl[i].hip,x,y,residual:residual(model,i)}));
      const rms=sqrt(points.reduce((s,p)=>s+p.residual**2,0)/n);
      if(matches.some(m=>m.points.every((p,i)=>p.x===points[i].x&&p.y===points[i].y)))continue;
      matches.push({points,rms,span,score:rms/span,bend:model.bend});
    }
  }
  if(!matches.length)return null;
  matches.sort((a,b)=>a.score-b.score);
  // With exact synthetic input both scores approach zero, so the comparison
  // also needs an absolute floor to stay meaningful.
  if(matches.length>1&&matches[1].score<matches[0].score*2+.001)return null;
  return matches[0];
}
