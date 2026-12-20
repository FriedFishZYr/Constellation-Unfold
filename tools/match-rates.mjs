// Monte Carlo acceptance rates for the generic matcher on synthetic fields.
// Deterministic. Usage: node tools/match-rates.mjs [figure id] [trials]
// The clutter is uniform and as bright as the figure, which is harsher than a
// real sky. Treat the numbers as a stress test, not as live reliability.
import {template,matchFigure,tolerance} from '../src/match.js';
import {figures} from '../src/catalog.js';
const id=process.argv[2]||'Cas',N=+process.argv[3]||400;
const figure=figures.find(f=>f.id===id),tpl=template(figure.stars);
const rad=Math.PI/180,{cos,sin,hypot}=Math;
const random=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const mean=key=>figure.stars.reduce((s,p)=>s+p[key],0)/figure.stars.length;
function sky(stars,{ra0,dec0,roll,scale,cx,cy}){
  const c=dec0*rad;
  return stars.map(s=>{
    const a=(s.ra-ra0)*rad,b=s.dec*rad,k=2/(1+sin(c)*sin(b)+cos(c)*cos(b)*cos(a));
    const x=-k*cos(b)*sin(a),y=-k*(cos(c)*sin(b)-sin(c)*cos(b)*cos(a));
    return {x:cx+scale*(x*cos(roll)-y*sin(roll)),y:cy+scale*(x*sin(roll)+y*cos(roll))};
  });
}
const gauss=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
console.log('figure',id,'vertices',tpl.length,'trials',N,'tolerance',JSON.stringify(tolerance),'field 1520 x 860 CSS px');
for(const noise of [.1,.35])for(const clutter of [160,500]){
  let ok=0,wrong=0,missing=0,only=0;
  for(let seed=1;seed<=N;seed++){
    const r=random(seed*7919);
    const view={ra0:mean('ra')+60*(r()-.5),dec0:Math.max(-85,Math.min(85,mean('dec')+40*(r()-.5))),roll:6.28*r(),scale:500+2200*r(),cx:400+700*r(),cy:250+350*r()};
    const truth=sky(figure.stars,view).map(p=>({x:p.x+noise*gauss(r),y:p.y+noise*gauss(r)}));
    const field=points=>{
      const cores=points.map(p=>({...p,rank:700+300*r()}));
      for(let i=0;i<clutter;i++)cores.push({x:1520*r(),y:860*r(),rank:1000*r()**3});
      return cores.sort((a,b)=>b.rank-a.rank);
    };
    const full=matchFigure(tpl,field(truth));
    // Wrong means some vertex sits 2 px or more from its true star.
    if(full)full.points.every((p,i)=>hypot(p.x-truth[i].x,p.y-truth[i].y)<2)?ok++:wrong++;
    const gone=Math.floor(r()*truth.length);
    if(matchFigure(tpl,field(truth.filter((_,i)=>i!==gone))))missing++;
    if(matchFigure(tpl,field([])))only++;
  }
  console.log(JSON.stringify({noisePx:noise,clutter,completeMatched:ok,completeWrongBy2px:wrong,completeRefused:N-ok-wrong,oneStarMissingAccepted:missing,clutterOnlyAccepted:only}));
}
