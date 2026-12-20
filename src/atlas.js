import {figures} from './catalog.js';
import {tokens,layer,icon} from './theme.js';

export const byId=new Map(figures.map(f=>[f.id,f]));
export const normal=v=>String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const featured=['Ori','Cas','UMa','Cyg','Cru'];
const dipperNames=['big dipper','the big dipper','plough','bdr'];
const index=figures.map(f=>({
  f,name:normal(f.name),code:normal(f.id),
  stars:f.stars.map(s=>({name:normal(s.en),hip:'hip '+s.hip}))
}));
const glyphs=new Map();
const svgNS='http://www.w3.org/2000/svg';

// A tile can focus a star when the name or HIP number identifies one star
// within that figure. Never infer a focus from an ambiguous fragment.
function search(q){
  const found=[],dipper=dipperNames.some(alias=>alias.includes(q));
  const hip=/^\d+$/.test(q)?'hip '+q:q;
  for(const {f,name,code,stars} of index){
    const alias=dipper&&f.id==='UMa';
    if(name===q||code===q||(alias&&dipperNames.includes(q))){
      found.push({f,rank:4});continue;
    }
    const exact=stars.findIndex(s=>s.name===q||s.hip===hip);
    if(exact!==-1){found.push({f,rank:3,hit:exact});continue}
    if(name.includes(q)||code.includes(q)||alias){found.push({f,rank:2});continue}
    let hit;
    for(const [i,s] of stars.entries()){
      if(!s.name.includes(q)&&!s.hip.includes(q))continue;
      if(hit!==undefined){hit=null;break}
      hit=i;
    }
    if(hit!==undefined)found.push({f,rank:hit===null?0:1,hit:hit??undefined});
  }
  return found.sort((a,b)=>b.rank-a.rank);
}

// Local east/north basis around the vector mean. The thumbnails have the
// same line topology as the scene, including detached paths and thin edges.
function thumbnail(f){
  if(glyphs.has(f.id))return glyphs.get(f.id).cloneNode(true);
  const {cos,sin,atan2,hypot}=Math,k=Math.PI/180;
  const dirs=f.stars.map(s=>[cos(k*s.dec)*cos(k*s.ra),cos(k*s.dec)*sin(k*s.ra),sin(k*s.dec)]);
  const [x,y,z]=[0,1,2].map(i=>dirs.reduce((s,p)=>s+p[i],0));
  const a=atan2(y,x),b=atan2(z,hypot(x,y));
  const pos=dirs.map(([u,v,w])=>{
    const q=u*cos(a)+v*sin(a),m=1+q*cos(b)+w*sin(b);
    return [(u*sin(a)-v*cos(a))/m,(q*sin(b)-w*cos(b))/m];
  });
  const xs=pos.map(p=>p[0]),ys=pos.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),bottom=Math.max(...ys);
  const scale=Math.min(125/(r-l||1e-8),55/(bottom-t||1e-8));
  const pts=pos.map(([u,v])=>[+(80+(u-(l+r)/2)*scale).toFixed(2),+(40+(v-(t+bottom)/2)*scale).toFixed(2)]);
  const svg=document.createElementNS(svgNS,'svg');
  svg.setAttribute('viewBox','0 0 160 80');svg.setAttribute('aria-hidden','true');
  const shape=(tag,props)=>{
    const el=document.createElementNS(svgNS,tag);
    for(const [key,val] of Object.entries(props))el.setAttribute(key,val);
    svg.append(el);
  };
  for(const [j,[p,q]] of f.edges.entries()){
    shape('path',{d:'M'+pts[p].join(' ')+'L'+pts[q].join(' '),stroke:'currentColor','stroke-width':f.thin?.[j] ? .85 : 1.15,opacity:f.thin?.[j] ? .65 : .9,'vector-effect':'non-scaling-stroke'});
  }
  const brightest=Math.min(...f.stars.map(s=>s.mag));
  pts.forEach(([cx,cy],j)=>{
    const hot=f.stars[j].mag===brightest;
    if(hot)shape('circle',{cx,cy,r:5.7,fill:'#fed69c',opacity:.14});
    shape('circle',{cx,cy,r:hot?2.5:Math.max(1.3,2.4-f.stars[j].mag*.19),fill:hot?'#ffdaa0':'#f4f6fa'});
  });
  glyphs.set(f.id,svg);return svg.cloneNode(true);
}

const css=`
:host{all:initial;${tokens};position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.5);z-index:${layer.overlay};pointer-events:auto;color:var(--text);color-scheme:dark;font:14px/1.5 var(--font);-webkit-font-smoothing:antialiased}
*{box-sizing:border-box}button,input{color:inherit;font:inherit;appearance:none}button{cursor:pointer;border:0;background:transparent}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.icon{display:block;flex:none}
main{width:min(1030px,94vw);height:min(820px,92vh);display:flex;flex-direction:column;overflow:hidden;border-radius:16px;background:var(--surface);box-shadow:0 8px 32px rgba(0,0,0,.4);transition:opacity .2s,transform .22s cubic-bezier(.23,1,.32,1)}
:host{transition:background-color .2s}
@starting-style{:host{background:rgba(0,0,0,0)}main{opacity:0;transform:translateY(8px) scale(.985)}}
header,.row,.foot,.meta,.results{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{padding:18px 16px 14px 28px}
h1{margin:0;font:500 22px/1.3 var(--font)}
.sub{color:var(--text2);font-size:13px}
#dismiss{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:22px;color:var(--text2);transition:background-color .2s,color .2s}#dismiss:hover{background:var(--hover);color:var(--text)}
.row{padding:0 28px 16px}
.search{position:relative;flex:1;min-width:0}.search .icon{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--text2);pointer-events:none}
input{width:100%;height:48px;padding:0 18px 0 44px;background:var(--card);border:0;border-radius:24px;caret-color:var(--accent)}
::selection{background:var(--accent);color:var(--bg)}
input::placeholder{color:var(--text2);opacity:1}
#dipper{display:flex;align-items:center;justify-content:center;gap:10px;min-height:48px;padding:5px 18px;border-radius:24px;background:var(--fill);color:var(--on-fill);font-weight:600;line-height:1.3;text-align:left;transition:filter .2s}#dipper:hover{filter:brightness(1.12)}
#dipper small{display:block;font-size:12px;font-weight:400;color:var(--on-fill);opacity:.86}
.scroll{overflow:auto;overscroll-behavior:contain;min-height:0;flex:1;padding:12px 28px 24px;border-top:1px solid var(--hair);scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.2) transparent}
.results{font-size:13px;font-weight:500;color:var(--text2);margin:0 0 10px;min-height:28px}
#sort{height:28px;padding:0 10px;margin-right:-10px;border-radius:14px;font-size:13px;font-weight:500;color:var(--link)}#sort:hover{background:var(--hover)}
.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
.divider{display:flex;align-items:center;gap:12px;grid-column:1/-1;margin:10px 0 0;font:500 13px/1.5 var(--font);color:var(--text2)}
.divider::after{content:"";flex:1;height:1px;background:var(--hair)}
.tile{position:relative;text-align:left;border-radius:12px;padding:12px;min-width:0;background:var(--card);overflow:hidden;transition:background-color .17s,transform .16s cubic-bezier(.23,1,.32,1)}
.tile:hover{background:color-mix(in srgb,var(--card),#fff 8%)}
.tile:active,#dipper:active{transform:scale(.97)}
.tile svg{transition:color .17s}.tile:hover svg{color:var(--link)}
.tile[aria-current=true]{background:var(--fill);color:var(--on-fill)}
.tile svg{width:100%;height:80px;display:block;color:var(--accent);overflow:visible}
.tile strong{display:block;margin:2px 0 1px;font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.meta{gap:6px;font-size:12px;color:var(--text2);font-variant-numeric:tabular-nums}.meta b{font-weight:500;letter-spacing:.04em}
.meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.meta [data-hit]{color:var(--gold)}
.tile[aria-current=true] .meta{color:inherit;opacity:.75}
.foot{font-size:12px;color:var(--text2);border-top:1px solid var(--hair);padding:10px 28px}.foot strong{font-weight:500;color:var(--text)}
.foot button{color:var(--link);font-size:12px;font-weight:500;padding:4px 0}
.foot button:hover{text-decoration:underline}
#sources{margin:0 28px 14px;max-height:100px;overflow:auto;color:var(--text2);font-size:12px}a{color:var(--link);text-underline-offset:.16em}
.empty{margin:35px auto;color:var(--text2);text-align:center}
[hidden]{display:none!important}
@media(max-width:970px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:790px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.scroll{padding:12px 18px 18px}.row{padding:0 18px 14px}header{padding:14px 8px 12px 18px}.foot{padding:10px 18px}#sources{margin-inline:18px}}
@media(max-width:570px){.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.tile{padding:10px}.tile svg{height:65px}.foot strong{display:none}.row{display:grid;grid-template-columns:1fr;gap:8px;padding:0 12px 12px}h1{font-size:20px}.scroll{padding:8px 12px 12px}header{padding:10px 4px 10px 14px}.foot{padding:10px 14px}#sources{margin-inline:14px}main{width:calc(100vw - 24px);height:calc(100vh - 24px)}}
@media(max-height:510px){header{padding-block:4px}h1{font-size:18px}.sub,.foot div{display:none}.foot{justify-content:flex-end;padding-block:3px}.row{padding-bottom:8px;display:flex}input{height:42px}#dipper{min-height:42px;padding:4px 12px}.scroll{padding-top:6px}#sources{max-height:22vh;margin-bottom:6px}}
@media(max-height:510px) and (max-width:510px){.row{display:grid;gap:6px}#dipper .icon{display:none}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;

export function openAtlas({current,onPick,onCancel,lastVisit}){
  const host=document.createElement('div');
  host.id='cu-atlas';host.lang='en';
  const root=host.attachShadow({mode:'open'});
  const sheet=new CSSStyleSheet();sheet.replaceSync(css);root.adoptedStyleSheets=[sheet];
  const add=(parent,tag,attrs={},text)=>{
    const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(text!=null)el.textContent=text;parent.append(el);return el;
  };
  const main=add(root,'main',{role:'dialog','aria-modal':'true','aria-label':'Constellation atlas'});
  const head=add(main,'header'),title=add(head,'div');
  add(title,'h1',{},'Constellation atlas');add(title,'div',{class:'sub'},'88 Western figures in three dimensions');
  const close=add(head,'button',{id:'dismiss','aria-label':'Close atlas',title:'Close (Esc)',type:'button'});
  close.append(icon('close',22));
  const controls=add(main,'div',{class:'row'});
  const field=add(controls,'div',{class:'search'});field.append(icon('search'));
  const input=add(field,'input',{type:'search',id:'search',placeholder:'Constellation, star or HIP number','aria-label':'Search constellations and stars',autocomplete:'off',spellcheck:'false'});
  const dipper=add(controls,'button',{type:'button',id:'dipper','aria-labelledby':'dipper-name','aria-describedby':'dipper-note',title:'Match seven stars in one sky frame, or open the Big Dipper reference view'});
  dipper.append(icon('sky'));
  const action=add(dipper,'span');
  add(action,'span',{id:'dipper-name'},'Unfold Big Dipper');
  add(action,'small',{id:'dipper-note'},'Reads one frame to match 7 stars');
  const scroll=add(main,'div',{class:'scroll'});
  const results=add(scroll,'div',{class:'results'}),count=add(results,'span',{role:'status'});
  const sort=add(results,'button',{id:'sort',type:'button'});
  const grid=add(scroll,'div',{class:'grid'});
  const divider=document.createElement('h2');
  divider.className='divider';divider.textContent='More constellations · A–Z';
  const empty=add(scroll,'div',{class:'empty'},'No matches. Try a Latin name, a three-letter code or a HIP number.');
  const foot=add(main,'div',{class:'foot'}),note=add(foot,'div');
  add(note,'strong',{},'Constellation Unfold  ·  ');add(note,'span',{},'Independent extension  ·  691 stars');
  const about=add(foot,'button',{id:'about',type:'button','aria-expanded':'false'},'Data & credits');
  const sources=add(main,'div',{id:'sources'});
  sources.hidden=true;
  add(sources,'span',{},'Figures adapted from the Stellarium team’s ');
  const credit=(text,href)=>add(sources,'a',{href,rel:'noopener noreferrer',target:'_blank'},text);
  credit('Western sky culture (CC BY-SA)','https://stellarium.sfo2.cdn.digitaloceanspaces.com/stellarium-web/libswe-1.17.0-57ca8cf6b4/skycultures/western/description.md');
  add(sources,'span',{},'. Positions and distances from ');
  credit('Hipparcos-2, van Leeuwen (2007)','https://vizier.cfa.harvard.edu/ftp/cats/I/311/ReadMe');
  add(sources,'span',{},'. Hollow stars mark uncertain distances and use a schematic depth. The background and star sizes are illustrative. Compressed depth changes the drawing only. All distances are estimates in light-years.');
  add(sources,'span',{},' Star names adapted from ');
  credit('Stellarium Modern','https://github.com/Stellarium/stellarium/blob/master/skycultures/modern/description.md');
  add(sources,'span',{},'. Adapted data shared under ');
  credit('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/');
  add(sources,'span',{},'.');
  about.onclick=()=>{sources.hidden=!sources.hidden;about.setAttribute('aria-expanded',String(!sources.hidden))};
  input.value=lastVisit?.query??'';
  let az=lastVisit?.az??false,shown=[],done=false;
  const tiles=new Map();
  function makeTile(f){
    const tile=add(grid,'button',{type:'button',class:'tile','data-id':f.id});
    if(f.id===current)tile.setAttribute('aria-current','true');
    tile.append(thumbnail(f));add(tile,'strong',{},f.name);
    const meta=add(tile,'div',{class:'meta'});
    const label=add(meta,'span');add(meta,'b',{},f.id);
    const entry={tile,label,hit:null};
    tile.onclick=()=>choose(f.id,entry.hit);
    tiles.set(f.id,entry);
    return entry;
  }
  // Fill one featured row, or two on the narrowest layout.
  const featuredCount=()=>innerWidth>970?5:innerWidth>790?4:innerWidth>570?3:4;
  let groupSize=featuredCount();
  function render(){
    const q=normal(input.value).replace(/hip\s*(\d)/,'hip $1');
    const top=az||q?[]:featured.slice(0,groupSize);
    shown=q?search(q):[...top.map(id=>({f:byId.get(id)})),...index.filter(({f})=>!top.includes(f.id))];
    const nodes=shown.map(({f,hit})=>{
      const entry=tiles.get(f.id)||makeTile(f);
      if(entry.hit===hit)return entry.tile;
      entry.hit=hit;
      const star=f.stars[hit]?.en;
      entry.label.textContent=star||f.stars.length+' stars';
      entry.label.toggleAttribute('data-hit',!!star);
      entry.tile.title=f.name+' · '+entry.label.textContent;
      entry.tile.setAttribute('aria-label',f.name+' in 3D'+(star?', focus on '+star:''));
      return entry.tile;
    });
    if(top.length)nodes.splice(top.length,0,divider);
    // Keep unchanged results in place, including their already drawn glyphs.
    const keep=new Set(nodes);
    for(const el of [...grid.children])if(!keep.has(el))el.remove();
    let next=grid.firstElementChild;
    for(const el of nodes){
      if(next===el)next=next.nextElementSibling;
      else grid.insertBefore(el,next);
    }
    empty.hidden=!!shown.length;scroll.scrollTop=0;
    count.textContent=dipperNames.includes(q)?'The Big Dipper is part of Ursa Major. Enter opens all 18 stars in standard 3D.':
      q?shown.length+' of 88 constellations':az?'All 88 constellations':'Featured · '+top.length+' of 88 constellations';
    sort.hidden=!!q;sort.textContent=az?'Featured first':'Sort A–Z';
  }
  function resize(){
    const next=featuredCount();
    if(next===groupSize)return;
    groupSize=next;
    if(!az&&!normal(input.value)){
      const y=scroll.scrollTop;render();scroll.scrollTop=y;
    }
  }
  function dispose(){if(done)return;done=true;removeEventListener('resize',resize);host.remove()}
  function cancel(){if(done)return;dispose();onCancel?.()}
  function choose(id,hit){
    if(done)return;
    const state={query:input.value,az,y:scroll.scrollTop};
    dispose();onPick(id,hit,state);
  }
  close.onclick=cancel;dipper.onclick=()=>choose('BDr');
  sort.onclick=()=>{az=!az;render()};input.oninput=render;
  root.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();cancel()}
    if(e.key==='Enter'&&e.target===input&&!e.isComposing&&shown.length){e.preventDefault();choose(shown[0].f.id,shown[0].hit)}
    if(e.key==='ArrowDown'&&e.target===input&&shown.length){e.preventDefault();tiles.get(shown[0].f.id).tile.focus()}
    if(e.key==='Tab'){
      const last=sources.hidden?about:sources.querySelector('a:last-of-type');
      if((e.shiftKey&&e.target===close)||(!e.shiftKey&&e.target===last)){
        e.preventDefault();(e.shiftKey?last:close).focus();
      }
    }
  });
  root.addEventListener('click',e=>e.stopPropagation());
  host.addEventListener('click',e=>{if(e.composedPath()[0]===host)cancel()});
  for(const event of ['keyup','wheel','pointerdown','pointerup','pointermove','touchstart','touchmove','touchend'])host.addEventListener(event,e=>e.stopPropagation());
  render();(document.fullscreenElement||document.body).append(host);
  addEventListener('resize',resize);
  if(lastVisit)scroll.scrollTop=lastVisit.y;
  input.focus({preventScroll:true});
  if(input.value)input.select();
  return dispose;
}
