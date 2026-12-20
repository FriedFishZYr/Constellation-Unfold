import * as THREE from './three.js';
import {stars as seven} from './stars.js';
import {align,points,mate,project,smooth,clamp,edges} from './projection.js';
import {field,paint} from './art.js';
import {css} from './style.js';
import {icon} from './theme.js';

import {openAtlas,byId} from './atlas.js';
import {prepare,projectStandard,alignFigure} from './standard.js';

const dipper={name:'The Big Dipper',id:'BDr',stars:seven,truePoints:points,mate,edges,points};
// Slow away, slow home: a camera move, not a control snapping.
const glide=x=>{x=clamp(x);return x*x*x*(x*(6*x-15)+10)};
// Where the window sits and how large it is. Kept only in this page's memory,
// so a second opening returns to the visitor's choice until the page reloads.
let placed=null;
const edge=12,least=[320,300],roomy=610;
function brightest(stars){
  return stars.reduce((which,s,i)=>s.d!=null&&(stars[which].d==null||s.mag<stars[which].mag)?i:which,0);
}

export function showViewer({index,mode='A',snapshot=null,reason,onClose,figureId='BDr',onMatchDipper,onRetry,onShowStar,atlasState}={}){
  let model=figureId==='BDr'?dipper:prepare(byId.get(figureId));
  let stars=model.stars,disposeAtlas=null;
  index??=brightest(stars);
  let selected=index,yaw=0,phase=1,dead=false,leaving=false,hinted=0,hintTimer=0,quiet=0,quietFrame=0,glideTimer=0,fieldTimer=0,drag=null,frame=0,hits=[],boxes=[],w=0,h=0;
  // A measured opening belongs to one figure. Switching figures in the atlas
  // leaves it behind, and a failed or partial fit never produces one.
  let calibrated=model===dipper?align(snapshot):alignFigure(model,snapshot);
  const startSize=[innerWidth,innerHeight];
  const previous=document.activeElement;
  const host=document.createElement('div');
  host.id='unfold-viewer';host.lang='en';

  const root=host.attachShadow({mode:'open'});
  const sheet=new CSSStyleSheet();sheet.replaceSync(css);root.adoptedStyleSheets=[sheet];
  const put=(parent,tag,attrs={},label)=>{
    const el=document.createElement(tag);
    for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);
    if(label!=null)el.textContent=label;
    parent.append(el);return el;
  };
  const button=(parent,id,label,fn)=>{
    const el=put(parent,'button',{id,type:'button'},label);
    el.addEventListener('click',fn);return el;
  };
  const dialog=put(root,'section',{role:'dialog'});
  const stage=put(dialog,'div',{id:'stage'});
  put(stage,'div',{id:'atmosphere'});
  const bg=put(stage,'canvas',{id:'field','aria-hidden':'true'});
  const labels=put(stage,'canvas',{id:'labels',role:'img'});
  // A DOM-backed canvas resolves every font change against document styles.
  // Draw directly to its display surface so label painting cannot force
  // the host page to lay out during a drag. The DOM canvas retains its ARIA.
  const surface=labels.transferControlToOffscreen?.()??labels;
  const ctx=surface.getContext('2d');
  // The window is moved by its top band and resized by its corners.
  const grab=put(dialog,'div',{id:'grab',tabindex:0,role:'group','aria-label':'Window position and size. Arrow keys move it, Shift with arrow keys resizes it, Home resets it.'});
  grab.title='Drag to move. Double-click to reset.';
  const head=put(dialog,'header'),title=put(head,'div');
  const headingLine=put(title,'div',{class:'heading-line'});
  const heading=put(headingLine,'h1');
  const resetScale=button(headingLine,'reset-scale','Compressed',()=>setScale('true'));
  resetScale.append(icon('replay',15));
  resetScale.title='Depth is compressed. Restore true scale';
  resetScale.setAttribute('aria-label',resetScale.title);
  const legend=put(title,'div',{id:'legend',role:'status'});
  // Offered only after a refused match. One click is one new sky read.
  let retired=false;
  const retry=button(title,'retry','Try again',()=>{
    if(dead)return;
    // The card this request came from may have changed, for example after
    // Show in Stellarium. Say so instead of closing for nothing.
    if(onRetry?.ready&&!onRetry.ready()){
      retired=true;reason='The selected object has changed. Open this figure again from its card to match the sky.';
      updateLegend();measureControls();draw();return;
    }
    cleanup();onClose?.();onRetry?.();
  });
  retry.title='Read the sky once more and match again';retry.hidden=true;
  const caption=put(stage,'div',{id:'caption','aria-hidden':'true'},'As seen from Earth');
  const tools=put(head,'div',{class:'tools'});
  const atlas=button(tools,'atlas',null,browse);
  atlas.append(icon('cube'));put(atlas,'span',{},'Atlas');
  atlas.setAttribute('aria-label','Atlas');
  atlas.title='Browse all 88 constellations';
  const modes=put(tools,'nav',{'aria-label':'View size'});
  const floating=button(modes,'mode-A','Window',()=>switchMode('A'));
  floating.title='A small window beside the sky';
  const full=button(modes,'mode-B',null,()=>switchMode('B'));
  full.append(icon('expand',18));put(full,'span',{},'Immersive');
  full.setAttribute('aria-label','Immersive');full.title='Fill the page';
  const close=button(tools,'close',null,()=>dismiss());
  close.append(icon('close',22));
  close.setAttribute('aria-label','Close and return to the sky');
  close.title='Return to the sky (Esc)';
  const scale=put(title,'nav',{id:'scale','aria-label':'Distance scale'});
  const scales={true:button(scale,'scale-true','True scale',()=>setScale('true')),
    compressed:button(scale,'scale-compressed','Compressed',()=>setScale('compressed'))};
  scales.true.title='Every star at its catalog distance';
  scales.compressed.title='Brings distant stars closer for clarity. The numbers always show catalog estimates.';
  // Shown once the view has settled, gone at the first drag.
  const hint=put(stage,'div',{id:'hint','aria-hidden':'true'},'Drag to rotate');
  const resume=button(dialog,'resume',null,()=>{
    host.removeAttribute('data-peek');
    resize(true);
    show.focus({preventScroll:true});
  });
  resume.append(icon('cube'));
  const returnLabel=put(resume,'span');
  const announcement=put(dialog,'div',{class:'sr-only',role:'status','aria-atomic':'true'});
  const footer=put(dialog,'footer');
  const feedback=put(footer,'div',{id:'feedback',role:'status'});
  feedback.hidden=true;
  const details=put(footer,'div',{class:'details'});
  const focus=put(details,'div',{class:'focus'});
  const picker=put(focus,'select',{id:'star','aria-label':'Focus on a star'});
  const fromEarth=put(details,'div',{class:'metric'});
  const earthKey=put(fromEarth,'span',{class:'k'},'From Earth');
  const starName=put(fromEarth,'span',{id:'star-name'});
  const toMate=put(details,'div',{class:'metric'});
  const pairKey=put(toMate,'span',{class:'k'});
  put(pairKey,'span',{class:'long'},'Separation from ');
  put(pairKey,'span',{class:'short'},'To ');
  const mateName=put(pairKey,'span');
  const pair=put(toMate,'span',{id:'pair'});
  // One explicit click selects this star on the site, so its own panel shows
  // the details. Nothing is sent to the site on an ordinary star click.
  const show=button(details,'show',null,reveal);
  show.append(icon('panel',18));
  const showLong=put(show,'span',{class:'long'}),showShort=put(show,'span',{class:'short'});
  show.setAttribute('aria-label','Show this star in Stellarium');
  show.hidden=!onShowStar;
  let showTimer=0,showRequest=null;
  const bar=put(footer,'div',{class:'track'});
  const replay=button(bar,'replay',null,()=>play(true));
  replay.setAttribute('aria-label','Replay unfolding');replay.title='Replay unfolding';
  replay.append(icon('replay'));const replayLabel=put(replay,'span',{},'Replay');
  const earth=button(bar,'earth','Earth',()=>turn(0));
  earth.title='The view from Earth, where the figure looks flat';
  const range=put(bar,'input',{id:'angle',type:'range',min:0,max:90,step:1,value:0,'aria-label':'Orbit angle in degrees'});
  const side=button(bar,'side','Side',()=>turn(90));
  side.title='A quarter turn away, where depth is widest';
  const value=put(bar,'output',{for:'angle','aria-hidden':'true'},'0°');
  const corners=['nw','ne','sw','se'].map(c=>put(dialog,'div',{class:'corner','data-corner':c,'aria-hidden':'true'}));
  (document.fullscreenElement||document.body).append(host);
  // A real perspective camera places every star. The stars themselves are
  // painted on the 2D canvas, which needs no second GPU context beside the sky.
  const camera=new THREE.PerspectiveCamera(50,1,1,300),world=new THREE.Group();
  host.dataset.renderer='canvas2d';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const life=new AbortController();
  let anchored=!!calibrated,controls;
  function motionLabel(){
    replayLabel.textContent=reduced.matches?'Reset angle':'Replay';
    replay.title=reduced.matches?'Reset angle to '+(model===dipper?62:48)+'°':'Replay unfolding';
    replay.setAttribute('aria-label',replay.title);
    replay.disabled=reduced.matches&&yaw===(model===dipper?62:48);
  }
  reduced.addEventListener?.('change',motionLabel,{signal:life.signal});
  function populate(){
    host.dataset.figure=model.id;
    host.dataset.source=calibrated?snapshot.source:model===dipper?'reference':'standard';
    motionLabel();
    host.dataset.scale=model.scale||'true';
    heading.textContent=model.name;
    dialog.setAttribute('aria-label',model.name+' in three dimensions');
    labels.setAttribute('aria-label',model.name+'. Distances from Earth are in light-years. Drag, or use the angle slider, to rotate.');
    scale.hidden=model===dipper;
    markScale();
    picker.replaceChildren();
    stars.forEach((s,i)=>put(picker,'option',{value:i},s.en));
    camera.near=1;camera.far=300;camera.rotation.set(0,0,0);
    camera.position.set(0,0,92);world.position.set(0,0,0);
  }
  function browse(){
    if(disposeAtlas||dead)return;
    stop();cancelShow();drag=null;dialog.inert=true;
    const back=()=>{disposeAtlas=null;dialog.inert=false;atlas.focus({preventScroll:true})};
    disposeAtlas=openAtlas({current:model.id,lastVisit:atlasState,onCancel:back,onPick:(id,focusIndex,state)=>{
      atlasState=state;
      back();
      if(id==='BDr'){
        // A new request always measures the current sky. Replay never does.
        cleanup();onMatchDipper?.();return;
      }
      if(id===model.id){if(focusIndex!=null)select(focusIndex);return}
      model=prepare(byId.get(id));stars=model.stars;
      selected=focusIndex??brightest(stars);yaw=0;skyIntro=false;
      calibrated=null;anchored=false;snapshot=null;reason=null;onRetry=null;
      delete host.dataset.origin;
      populate();updateLegend();select(selected,false);measureControls();play(true);
    }});
  }
  function markScale(){
    for(const [name,el] of Object.entries(scales))el.setAttribute('aria-pressed',String(name===(model.scale||'true')));
    resetScale.hidden=model.scale!=='compressed';
  }
  function setScale(next){
    if(model===dipper||next===(model.scale||'true'))return;
    stop();model=prepare(byId.get(model.id),next);
    const resetFocused=root.activeElement===resetScale;
    host.dataset.scale=next;markScale();select(selected,false);measureControls();draw();
    if(resetFocused)picker.focus({preventScroll:true});
  }
  // A window can be placed freely on a roomy page. On a narrow one it docks.
  const free=()=>mode==='A'&&innerWidth>roomy;
  function place(next){
    if(next!==undefined)placed=next;
    host.toggleAttribute('data-free',free());
    if(!free()){for(const k of ['left','top','width','height'])dialog.style[k]='';return null}
    const vw=innerWidth,vh=innerHeight,b=placed||{w:440,h:400};
    const bw=Math.round(Math.max(Math.min(b.w,vw-2*edge),Math.min(least[0],vw-2*edge)));
    const bh=Math.round(Math.max(Math.min(b.h,vh-2*edge),Math.min(least[1],vh-2*edge)));
    // The default dock is the lower right, clear of the site's time control.
    const x=Math.round(Math.max(edge,Math.min(b.x??vw,vw-edge-bw)));
    const y=Math.round(Math.max(edge,Math.min(b.y??vh-92-bh,vh-edge-bh)));
    Object.assign(dialog.style,{left:x+'px',top:y+'px',width:bw+'px',height:bh+'px'});
    return {x,y,w:bw,h:bh};
  }
  // A change of size that is not a drag eases to its new place. A drag
  // follows the pointer exactly.
  function glideTo(change){
    clearTimeout(glideTimer);
    if(reduced.matches||!w){change();return}
    host.toggleAttribute('data-glide',true);
    // Commit the starting box before the new one, so the browser has both ends.
    dialog.getBoundingClientRect();change();
    glideTimer=setTimeout(()=>host.removeAttribute('data-glide'),360);
  }
  // A small window cannot hold everything. It keeps the scene, the selected
  // pair and the controls, and leaves the rest to a larger size.
  function arrange(first){
    const compact=mode==='A'&&(w<=520||h<=440),target=compact?1:0;
    host.dataset.layout=compact?'compact':'full';
    cancelAnimationFrame(quietFrame);quietFrame=0;
    if(first||reduced.matches||quiet===target){quiet=target;return}
    let then;
    const tick=now=>{
      if(dead)return;
      const dt=Math.min(40,now-(then??now));then=now;
      quiet=clamp(quiet+(target-quiet>0?1:-1)*dt/200);
      if(Math.abs(target-quiet)<.01)quiet=target;
      draw();
      quietFrame=quiet===target?0:requestAnimationFrame(tick);
    };
    quietFrame=requestAnimationFrame(tick);
  }
  let shift=null;
  function begin(e,kind){
    if(!free()||!e.isPrimary||e.button!==0)return;
    clearTimeout(glideTimer);host.removeAttribute('data-glide');
    shift={id:e.pointerId,kind,x:e.clientX,y:e.clientY,from:place()};
    e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();
  }
  function during(e){
    if(!shift||shift.id!==e.pointerId)return;
    const dx=e.clientX-shift.x,dy=e.clientY-shift.y,f=shift.from,k=shift.kind;
    let {x,y,w:bw,h:bh}=f;
    if(k==='move'){place({x:x+dx,y:y+dy,w:bw,h:bh});return}
    // The opposite corner stays where it is.
    if(k.includes('e'))bw=Math.max(least[0],Math.min(f.w+dx,innerWidth-edge-f.x));
    if(k.includes('s'))bh=Math.max(least[1],Math.min(f.h+dy,innerHeight-edge-f.y));
    if(k.includes('w')){bw=Math.max(least[0],Math.min(f.w-dx,f.x+f.w-edge));x=f.x+f.w-bw}
    if(k.includes('n')){bh=Math.max(least[1],Math.min(f.h-dy,f.y+f.h-edge));y=f.y+f.h-bh}
    place({x,y,w:bw,h:bh});
  }
  const release=e=>{if(shift?.id===e.pointerId)shift=null};
  for(const [el,kind] of [[grab,'move'],...corners.map(c=>[c,c.dataset.corner])]){
    el.addEventListener('pointerdown',e=>begin(e,kind));
    el.addEventListener('pointermove',during);
    el.addEventListener('pointerup',release);
    el.addEventListener('lostpointercapture',release);
  }
  grab.addEventListener('dblclick',()=>glideTo(()=>place(null)));
  grab.addEventListener('keydown',e=>{
    const step={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
    if(!free()||!step&&e.key!=='Home')return;
    e.preventDefault();
    const now=place();
    if(!step)glideTo(()=>place(null));
    else if(e.shiftKey)place({...now,w:now.w+step[0],h:now.h+step[1]});
    else place({...now,x:now.x+step[0],y:now.y+step[1]});
  });
  function cancelShow(){
    showRequest?.abort();showRequest=null;
    show.removeAttribute('aria-busy');
  }
  function showText(state){
    if(state)show.dataset.state=state;else delete show.dataset.state;
    const done=state==='done'||state==='moved';
    showLong.textContent=done?'Shown in Stellarium':state==='failed'?'Not available':'Show in Stellarium';
    showShort.textContent=done?'Shown':state==='failed'?'Retry':'Show in sky';
    feedback.hidden=state!=='failed';
    feedback.textContent=feedback.hidden?'':'Star unavailable. Search Stellarium for HIP '+stars[selected].hip+'.';
    show.setAttribute('aria-label',state==='failed'?'Retry showing this star in Stellarium':'Show this star in Stellarium');
    show.title=state==='done'?'Selected in Stellarium. Its panel now describes this star.':
      state==='moved'?'Selected through Stellarium\u2019s search, which re-centred the sky on this star.':
      state==='failed'?'Stellarium did not accept the selection. The page may have changed.':
      'Select this star in Stellarium. If the site needs to use search, it will recenter the sky.';
  }
  async function reveal(){
    if(dead||leaving||!onShowStar||showRequest)return;
    const request=showRequest=new AbortController();
    clearTimeout(showTimer);showText();
    show.setAttribute('aria-busy','true');
    let how=false;
    try{how=await onShowStar(stars[selected].hip,request.signal)}catch{ /* reported as unavailable */ }
    if(request.signal.aborted||dead)return;
    showRequest=null;show.removeAttribute('aria-busy');
    // The site's search box borrows the keyboard focus. Take it back.
    if(!root.activeElement&&document.activeElement===document.body)show.focus({preventScroll:true});
    const ok=how==='still'||how==='moved';
    // The search fallback re-centres the sky, so a matched figure no longer
    // sits on the stars it was measured from.
    if(how==='moved'&&anchored){anchored=false;updateLegend();measureControls();draw()}
    // The site's panel is behind an immersive view, so step back to a window.
    if(ok&&mode==='B')switchMode('A');
    showText(how==='moved'?'moved':ok?'done':'failed');
    if(ok){
      announcement.textContent=stars[selected].en+' shown in Stellarium.'+(how==='moved'?' Sky recentered.':'');
      // A docked window would obscure the site's own object card.
      if(innerWidth<=900){
        returnLabel.textContent='Back to '+model.name+' in 3D';
        host.setAttribute('data-peek','');
        resume.focus({preventScroll:true});
      }
      showTimer=setTimeout(showText,2600);
    }else{
      measureControls();draw();
    }
  }
  function setMode(next){
    const first=!host.dataset.mode;
    const apply=()=>{mode=next;host.dataset.mode=next;place()};
    if(first)apply();else glideTo(apply);
    floating.setAttribute('aria-pressed',String(mode==='A'));
    full.setAttribute('aria-pressed',String(mode==='B'));
    dialog.setAttribute('aria-modal',String(mode==='B'));
    resize(true);
  }
  function switchMode(next){
    if(next===mode)return;
    stop();setMode(next);
  }
  function select(i,redraw=true){
    cancelShow();
    selected=i;picker.value=String(i);
    clearTimeout(showTimer);showText();
    host.dataset.hip=String(stars[i].hip);
    const star=stars[i],j=model.mate[i],partner=stars[j];
    const number=d=>d>=1000?Math.round(d).toLocaleString('en-US'):d.toFixed(1);
    starName.textContent=star.d==null?'Distance unknown':number(star.d)+' ly';
    earthKey.textContent=star.d==null?'Illustrative depth':'From Earth';
    toMate.hidden=star.d==null;
    mateName.textContent=partner?.en||'linked star';
    const separation=star.d!=null&&partner?.d!=null?number(model.truePoints[i].distanceTo(model.truePoints[j])):null;
    pair.textContent=separation==null?'Unknown':separation+' ly';
    picker.title='HIP '+star.hip+' · '+star.en;
    toMate.title='Separation from '+mateName.textContent+'. The amber line connects stars in the drawing. It does not imply a physical association.';
    announcement.textContent=star.en+'. '+(star.d==null?'Distance and separation unknown. Depth is illustrative.':
      number(star.d)+' light-years from Earth. Separation from '+mateName.textContent+
      (separation==null?' unknown.':', '+separation+' light-years.'));
    if(redraw){measureControls();draw()}
  }
  function resize(force=false){
    if(dead)return;
    const newW=stage.clientWidth,newH=stage.clientHeight;
    if(!newW||!newH||(!force&&newW===w&&newH===h))return;
    const first=!w;
    w=newW;h=newH;arrange(first);
    if(innerWidth!==startSize[0]||innerHeight!==startSize[1])anchored=false;
    const ratio=Math.min(devicePixelRatio||1,2);
    const fit=el=>{
      el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
      el.getContext('2d').setTransform(el.width/w,0,0,el.height/h,0,0);
    };
    fit(surface);
    // The backdrop of faint stars is repainted once a change of size settles.
    // Meanwhile its last picture stretches, which a moving window hides.
    const backdrop=()=>{fieldTimer=0;if(dead)return;fit(bg);field(bg.getContext('2d'),w,h)};
    clearTimeout(fieldTimer);
    if(first)backdrop();else fieldTimer=setTimeout(backdrop,140);
    updateLegend();measureControls();
    // play() or rotate() supplies the first frame. Reduced motion skips the
    // matched Earth view, so record that projection before jumping to depth.
    if(!first||calibrated&&reduced.matches)draw();
  }
  function updateLegend(){
    retry.hidden=!(onRetry&&!retired&&reason&&!calibrated&&model.id===figureId);
    if(model!==dipper){
      const live=mode==='B'&&anchored;
      legend.dataset.state=!calibrated?'standard':live?'matched':'reframed';
      legend.textContent=(!calibrated?'Standard 3D':live?'Matched to your sky':'Reframed view')+' · '+stars.length+' stars';
      if(reason&&!calibrated&&model.id===figureId)put(legend,'span',{class:'notice'},reason);
      if(model.uncertain.some(Boolean))put(legend,'span',{},host.dataset.layout==='compact'?'Hollow · uncertain depth':'Hollow stars have uncertain depth');
    }else if(!calibrated){
      legend.dataset.state='standard';legend.textContent='Reference view';
      put(legend,'span',{class:'notice'},reason||'All seven stars could not be matched.');
    }else{
      legend.dataset.state=mode==='B'&&anchored?'matched':'reframed';
      legend.textContent=mode==='B'&&anchored?'Matched to your sky':'Reframed view';
    }
  }
  // Layout reads belong to changes of size or content, never orbit frames.
  function measureControls(){
    const note=legend.querySelector('.notice');
    const top=Math.max(head.offsetTop+head.offsetHeight,note?head.offsetTop+note.offsetTop+note.offsetHeight:0);
    controls={
      top:top+14,bottom:h-footer.offsetTop+14,
      hint:hint.offsetWidth?[{x:w/2,y:hint.offsetTop+hint.offsetHeight/2+4,w:hint.offsetWidth/2+8}]:undefined
    };
  }
  function draw(){
    if(dead||!w||!h||!controls)return;
    const x=Math.min(Math.max(27,w*.13),230);
    // A short window has a compressed header and footer, so the scene keeps more room.
    const low=h<=490,compact=host.dataset.layout==='compact';
    const pad={x,hold:hinted<2?controls.hint:undefined,
      top:Math.min(h*.4,Math.max(controls.top+14,h*.215)),
      bottom:Math.min(h*.4,Math.max(controls.bottom+8,compact?112:low?122:146,h*.22)),
      labelTop:controls.top,labelBottom:h-controls.bottom};
    const origin=mode==='B'&&anchored?calibrated:null;
    const out=model===dipper?project(camera,world,yaw,w,h,origin,pad):
      projectStandard(camera,world,yaw,w,h,model,pad,origin);
    hits=out.hits;
    boxes=paint(ctx,out,w,h,selected,yaw,phase,pad,model===dipper?undefined:model,quiet);
    // The seven projected positions stay on this page. The integration test checks this
    // first projection independently against the visible site at click time.
    if(origin&&yaw===0&&!host.dataset.origin){
      host.dataset.origin=JSON.stringify(hits.map(p=>p.map(v=>+v.toFixed(3))));
    }
  }
  let skyIntro=false;
  function rotate(deg,k=1){
    yaw=90*clamp(deg/90);phase=k;
    const wash=skyIntro?smooth((k-.035)/.21):1;
    const chrome=model===dipper||skyIntro?smooth((k-.36)/.22):1;
    dialog.style.setProperty('--wash',wash);
    dialog.style.setProperty('--chrome',chrome);
    // Name the starting point for a moment, before the orbit leaves it.
    caption.style.opacity=k<1?smooth(k/.07)*(1-smooth((k-.2)/.14)):0;
    if(tools.inert!==(chrome<.2))tools.inert=footer.inert=chrome<.2;
    const state=k<1?'opening':'ready';
    if(host.dataset.phase!==state)host.dataset.phase=state;
    if(k>=1&&!hinted&&!drag){
      hinted=1;hint.dataset.on='';
      hintTimer=setTimeout(()=>{delete hint.dataset.on;hinted=2;draw()},6000);
    }
    if(reduced.matches)replay.disabled=yaw===(model===dipper?62:48);
    const angle=String(Math.round(yaw));
    if(host.dataset.angle!==angle){
      host.dataset.angle=range.value=angle;
      value.textContent=angle+'°';
    }
    range.style.setProperty('--fill-to',yaw/90*100+'%');
    const pressed=(button,active)=>{
      if(button.getAttribute('aria-pressed')!==String(active))button.setAttribute('aria-pressed',String(active));
    };
    pressed(earth,yaw===0);pressed(side,yaw===90);
    draw();
  }
  function stop(){
    if(leaving)return;
    cancelAnimationFrame(frame);frame=0;
    if(phase<1)rotate(yaw);
  }
  function animate(duration,step){
    // Use the first composited frame as the clock origin on slow GPUs.
    let start;
    const tick=now=>{
      if(dead)return;
      start??=now;
      const k=clamp((now-start)/duration);
      step(k);
      if(k<1&&!dead)frame=requestAnimationFrame(tick);
      else frame=0;
    };
    frame=requestAnimationFrame(tick);
  }
  function play(replaying=false){
    stop();
    if(model!==dipper){
      skyIntro=false;
      if(reduced.matches){rotate(48);return}
      // Only the first opening of a matched figure reveals the page beneath.
      skyIntro=!replaying&&anchored&&mode==='B'&&!!calibrated;
      rotate(0,0);
      if(skyIntro)animate(3000,k=>rotate(48*glide((k-.2)/.8),k));
      else animate(2300,k=>rotate(48*glide((k-.19)/.81),k));
      return;
    }
    if(reduced.matches){rotate(62);return}
    // Replay uses the saved seven rays only. The live page may have moved
    // under a window, so only the original opening reveals the page beneath.
    skyIntro=!replaying&&anchored&&mode==='B';
    rotate(0,0);
    animate(3000,k=>rotate(62*glide((k-.2)/.8),k));
  }
  function coast(speed){
    let then;
    const tick=now=>{
      if(dead)return;
      const dt=Math.min(40,now-(then??now));then=now;
      speed*=Math.exp(-dt/190);
      const next=yaw+speed*dt;
      rotate(next);
      frame=Math.abs(speed)>.004&&next>0&&next<90?requestAnimationFrame(tick):0;
    };
    frame=requestAnimationFrame(tick);
  }
  function turn(target){
    stop();
    if(reduced.matches||target===yaw)return rotate(target);
    const from=yaw;
    animate(Math.max(420,Math.min(900,Math.abs(target-from)*14)),k=>rotate(from+(target-from)*glide(k)));
  }
  function cleanup(){
    if(dead)return;
    dead=true;cancelShow();stop();clearTimeout(hintTimer);clearTimeout(showTimer);clearTimeout(glideTimer);clearTimeout(fieldTimer);cancelAnimationFrame(quietFrame);disposeAtlas?.();life.abort();observer.disconnect();
    const focused=root.activeElement;host.remove();
    if(focused&&previous?.isConnected)previous.focus({preventScroll:true});
  }
  // The close button retraces the way in. A matched figure turns back to the
  // Earth view while the real sky returns beneath it, so the last frame is
  // the sky the visitor left. Anything else fades briefly. Escape is instant.
  function dismiss(instant=false){
    if(dead||leaving&&!instant)return;
    const finish=()=>{if(!dead){cleanup();onClose?.()}};
    if(instant||reduced.matches||disposeAtlas)return finish();
    cancelShow();stop();leaving=true;drag=null;tools.inert=footer.inert=true;
    const home=mode==='B'&&anchored&&!!calibrated,from=yaw;
    if(home){
      skyIntro=true;
      // Finish the turn before the sky shows through, so the two never disagree.
      animate(Math.max(460,Math.min(900,from*13)),k=>{
        yaw=from*(1-glide(k/.6));
        dialog.style.setProperty('--wash',1-smooth((k-.56)/.38));
        dialog.style.setProperty('--chrome',1-smooth(k/.3));
        dialog.style.opacity=1-smooth((k-.9)/.1);
        draw();if(k===1)finish();
      });
    }else animate(150,k=>{dialog.style.opacity=1-k;if(k===1)finish()});
  }
  function pick(e) {
    const rect=stage.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const hit=boxes.find(b=>Math.abs(b.x-x)<=b.w&&Math.abs(b.y-y)<=11);
    if(hit)return hit.i;
    let near=23,id=-1;
    hits.forEach(([u,v],i)=>{
      const d=Math.hypot(u-x,v-y);
      if(d<near){near=d;id=i}
    });
    return id;
  }
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    // A plain click selects a star without cutting the opening short. Only a
    // real drag takes over the orbit.
    if(phase===1)stop();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,v:yaw,moved:false,at:e.timeStamp,last:yaw,speed:0};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId){stage.style.cursor=pick(e)>=0?'pointer':'';return}
    const d=e.clientX-drag.x;
    if(!drag.moved&&Math.hypot(d,e.clientY-drag.y)>4){
      drag.moved=true;
      if(phase<1){stop();drag.v=yaw-d*130/w}
    }
    if(drag.moved){
      if(hinted<2){clearTimeout(hintTimer);hinted=2;delete hint.dataset.on}
      rotate(drag.v+d*130/w);
      const dt=e.timeStamp-drag.at;
      if(dt>0){drag.speed=.6*drag.speed+.4*(yaw-drag.last)/dt;drag.at=e.timeStamp;drag.last=yaw}
    }
  });
  stage.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const i=pick(e);if(!drag.moved&&i>=0)select(i);
    // A released drag coasts briefly, so the orbit has a little weight.
    const speed=e.timeStamp-drag.at<90?drag.speed:0,moved=drag.moved;
    drag=null;
    if(moved&&!reduced.matches&&Math.abs(speed)>.02)coast(Math.max(-.5,Math.min(.5,speed)));
  });
  stage.addEventListener('lostpointercapture',()=>{drag=null});
  picker.addEventListener('change',()=>select(picker.selectedIndex));
  range.addEventListener('pointerdown',stop);
  range.addEventListener('input',()=>{const target=+range.value;stop();rotate(target)});
  document.addEventListener('keydown',e=>{
    if(disposeAtlas)return;
    if(e.key==='Tab'&&mode==='B'){
      if(phase<1)stop();
      const keys=[retry,...(scale.hidden?[]:[scales.true,scales.compressed]),atlas,floating,full,close,picker,show,replay,earth,range,side].filter(el=>!el.hidden&&!el.disabled);
      const i=keys.indexOf(root.activeElement);
      if(i===-1||(!e.shiftKey&&i===keys.length-1)||(e.shiftKey&&i===0)){
        e.preventDefault();keys[e.shiftKey?keys.length-1:0].focus();
      }
    }
    if(e.key==='Escape'&&(mode==='B'||root.activeElement||e.target===document.body)){
      e.stopPropagation();e.preventDefault();dismiss(true);
    }
  },{capture:true,signal:life.signal});
  for(const name of ['keydown','keyup','pointerdown','pointermove','pointerup','click','wheel','touchstart','touchmove','touchend']){
    dialog.addEventListener(name,e=>e.stopPropagation(),{signal:life.signal});
  }
  addEventListener('resize',()=>{
    if(innerWidth>900)host.removeAttribute('data-peek');
    place();
  },{signal:life.signal});
  const observer=new ResizeObserver(()=>resize());
  observer.observe(stage);
  document.addEventListener('fullscreenchange',()=>{
    if(!dead){
      const dest=document.fullscreenElement||document.body,overlay=document.getElementById('cu-atlas');
      dest.append(host);if(overlay)dest.append(overlay);resize(true);
    }
  },{signal:life.signal});
  populate();select(selected,false);setMode(mode);
  if(model!==dipper||calibrated)play();else rotate(0);
  if(phase===1||model!==dipper)range.focus({preventScroll:true});
  return cleanup;
}
