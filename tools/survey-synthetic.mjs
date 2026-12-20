// Synthetic survey of the generic matcher over every eligible figure.
// Each figure is drawn at a scale that fits a 1520 x 860 field, with 300 clutter
// points. Faint vertices rank below much of that clutter.
// Usage: node tools/survey-synthetic.mjs [trials]
import {template,matchFigure,minVertices} from '../src/match.js';
import {figures} from '../src/catalog.js';
const N=+process.argv[2]||40,W=1520,H=860;
const rad=Math.PI/180,{cos,sin,hypot}=Math;
const random=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const gauss=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
function sky(stars,{ra0,dec0,roll,scale}){
  const c=dec0*rad;
  return stars.map(s=>{
    const a=(s.ra-ra0)*rad,b=s.dec*rad,k=2/(1+sin(c)*sin(b)+cos(c)*cos(b)*cos(a));
    const x=-k*cos(b)*sin(a),y=-k*(cos(c)*sin(b)-sin(c)*cos(b)*cos(a));
    return {x:W/2+scale*(x*cos(roll)-y*sin(roll)),y:H/2+scale*(x*sin(roll)+y*cos(roll))};
  });
}
const rows=[];
for(const figure of figures){
  const n=figure.stars.length;
  if(n<minVertices){rows.push({id:figure.id,n,eligible:false});continue}
  const tpl=template(figure.stars);
  let far=0;for(const a of tpl)for(const b of tpl)far=Math.max(far,hypot(a.x-b.x,a.y-b.y));
  // View centered on the vertex nearest the figure's middle, as a user would.
  const mid=tpl.reduce((best,p,i)=>hypot(p.x,p.y)<hypot(tpl[best].x,tpl[best].y)?i:best,0);
  const center=figure.stars[mid];
  let ok=0,wrong=0,missing=0,ms=0,standIn=0;
  for(let seed=1;seed<=N;seed++){
    const r=random(seed*7919+n);
    const scale=(300+350*r())/far;
    const truth=sky(figure.stars,{ra0:center.ra,dec0:center.dec,roll:6.28*r(),scale}).map((p,i)=>({x:p.x+.1*gauss(r),y:p.y+.1*gauss(r),mag:figure.stars[i].mag}));
    const field=points=>{
      // Brightness follows catalog magnitude. Clutter follows star counts
      // that triple per magnitude, calibrated on the live Cassiopeia frame
      // where a magnitude 3.3 star ranked about 19th. Faint vertices therefore
      // rank behind much of the clutter, as on the real sky.
      const rank=mag=>10**(-.4*(mag+.4*(r()-.5)));
      const cores=points.map(p=>({x:p.x,y:p.y,rank:rank(p.mag)}));
      for(let i=0;i<300;i++)cores.push({x:W*r(),y:H*r(),rank:rank(3.3+Math.log(Math.max(1,r()*300)/19)/Math.log(3))});
      return cores.sort((a,b)=>b.rank-a.rank);
    };
    const t=performance.now();
    const full=matchFigure(tpl,field(truth));
    ms+=performance.now()-t;
    if(full)full.points.every((p,i)=>hypot(p.x-truth[i].x,p.y-truth[i].y)<2)?ok++:wrong++;
    const gone=Math.floor(r()*n);
    const partial=matchFigure(tpl,field(truth.filter((_,i)=>i!==gone)));
    if(partial){
      missing++;
      // How far the stand-in sits from where the absent star belongs.
      standIn=Math.max(standIn,...partial.points.map((p,i)=>hypot(p.x-truth[i].x,p.y-truth[i].y)));
    }
  }
  rows.push({id:figure.id,n,extentDeg:+(far/rad).toFixed(1),matched:ok,wrong,refused:N-ok-wrong,missingAccepted:missing,standInPx:+standIn.toFixed(2),msPerMatch:Math.round(ms/N)});
  console.log(JSON.stringify(rows.at(-1)));
}
const e=rows.filter(r=>r.eligible!==false);
console.log('SUMMARY',JSON.stringify({trials:N,eligible:e.length,ineligible:rows.length-e.length,allMatched:e.filter(r=>r.matched===N).length,anyWrong:e.filter(r=>r.wrong).map(r=>r.id),anyMissingAccepted:e.filter(r=>r.missingAccepted).map(r=>r.id+':'+r.missingAccepted+' within '+r.standInPx+'px'),weak:e.filter(r=>r.matched<N*.9).map(r=>r.id+':'+r.matched)}));
