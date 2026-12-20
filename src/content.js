import {identify,stars} from './stars.js';
import {showViewer} from './viewer.js';
import {grabSky} from './capture.js';
import {findCores,solve} from './detect.js';
import {template,matchFigure} from './match.js';
import {inPlace} from './inplace.js';

import {byId,openAtlas,normal} from './atlas.js';
import {tokens,layer,icon} from './theme.js';

const membership=new Map(),names=new Map();
for(const f of byId.values()){
  names.set(normal(f.name),f.id);
  f.stars.forEach((s,i)=>{
    if(!membership.has(s.hip))membership.set(s.hip,[]);
    membership.get(s.hip).push({id:f.id,index:i});
  });
}
const templates=new Map();
function templateFor(id){
  if(!templates.has(id))templates.set(id,template(byId.get(id).stars));
  return templates.get(id);
}
let launcher,atlasButton,disposeAtlas;
let entry=null, closeViewer=null, scheduled=false, pending=null, seq=0;
const getInfo=card=>identify(card.querySelector('.object-title')?.textContent||'',
 [...card.querySelectorAll('.object-alias')].map(t=>t.textContent));
const style=(root,css)=>{
  const sheet=new CSSStyleSheet();sheet.replaceSync(css);root.adoptedStyleSheets=[sheet];
};
function cancel(){
  seq++;
  pending?.abort();
  pending=null;
}
function restore(trigger){
  closeViewer=null;
  if(launcher)launcher.hidden=false;
  (trigger?.isConnected?trigger:atlasButton)?.focus({preventScroll:true});
}
function matchDipper(){
  restore(atlasButton);
  const i=stars.findIndex(s=>s.hip===Number(entry?.dataset.hip));
  unfold(Math.max(0,i),launcher,null,atlasButton);
}
// Ask the site to select one star, so its own panel describes it. The page's
// engine lives in the page's world and src/bridge.js answers there without
// moving the sky: 'still'. If the engine cannot be reached, the site's own
// search box is used instead. Search re-centres the sky
// on the star: 'moved'. One explicit click, one star. false when neither works.
function askEngine(hip,signal){
  return new Promise(resolve=>{
    if(signal?.aborted)return resolve(false);
    const id=Math.random().toString(36).slice(2,10);
    let timer=0;
    const done=ok=>{
      clearTimeout(timer);
      document.removeEventListener('cu-star-shown',heard);
      signal?.removeEventListener('abort',abort);
      resolve(ok);
    };
    const abort=()=>done(false);
    const heard=e=>{const [from,ok]=String(e.detail).split(':');if(from===id)done(ok==='1')};
    signal?.addEventListener('abort',abort,{once:true});
    document.addEventListener('cu-star-shown',heard);
    timer=setTimeout(()=>done(false),800);
    document.dispatchEvent(new CustomEvent('cu-show-star',{detail:id+':'+hip}));
  });
}
function askSearch(hip,signal){
  const selector='input[type="text"]',input=document.querySelector(selector),name='HIP '+hip;
  // Only borrow an empty search field. The host can replace it while loading results.
  const current=value=>input?.isConnected&&input===document.querySelector(selector)&&
    !input.disabled&&!input.readOnly&&input.value===value&&input.getBoundingClientRect().width>0;
  if(signal?.aborted||!current('')||document.activeElement===input)return false;
  // Only a result the site itself labels with exactly this HIP number counts.
  const exact=t=>{const text=t.textContent.trim();return !t.children.length&&(text===name||text.startsWith(name+' ('))&&t.getBoundingClientRect().width>0};
  return new Promise(resolve=>{
    let timer,ownEvent,submitted=false,attempts=0;
    function write(value){
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
      ownEvent=new Event('input',{bubbles:true,composed:true});
      input.dispatchEvent(ownEvent);
    }
    function finish(hit,takenOver=false){
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      input.removeEventListener('input',edited);
      const owned=!takenOver&&current(submitted?name:'');
      if(hit)hit.click();
      else if(owned&&submitted)write('');
      if(owned&&document.activeElement===input&&current(hit?name:''))input.blur();
      resolve(!!hit);
    }
    function abort(){finish()}
    function edited(e){
      if(e===ownEvent)return;
      // The user took over, even if their new text happens to match our query.
      finish(null,true);
    }
    function poll(){
      if(document.activeElement!==input||!current(name))return finish();
      const hit=[...document.querySelectorAll('[role="list"] *,[role="listbox"] *,.v-list *,[role="option"],.v-autocomplete__content *')].find(exact);
      if(hit||++attempts===20)return finish(hit);
      timer=setTimeout(poll,150);
    }
    signal?.addEventListener('abort',abort,{once:true});
    input.addEventListener('input',edited);
    // Let the host process focus before the text arrives.
    timer=setTimeout(()=>{
      if(document.activeElement!==input||!current(''))return finish();
      submitted=true;
      timer=setTimeout(poll,150);
      write(name);
    },120);
    input.focus();
  });
}
async function showStar(hip,signal){
  if(await askEngine(hip,signal))return 'still';
  return await askSearch(hip,signal)?'moved':false;
}
function launch(index,solution,trigger,reason,figureId='BDr',onRetry,atlasState){
  cancel();closeViewer?.();disposeAtlas?.();disposeAtlas=null;
  if(launcher)launcher.hidden=true;
  const full=solution||figureId!=='BDr'&&trigger===atlasButton;
  closeViewer=showViewer({figureId,index,mode:full?'B':'A',snapshot:solution,reason,
    onMatchDipper:matchDipper,onRetry,atlasState,onShowStar:showStar,onClose:()=>restore(trigger)});
}
function initLauncher(){
  if(launcher?.isConnected)return;
  if(!document.getElementById('stel-canvas'))return;
  launcher=document.createElement('div');
  launcher.id='cu-launcher';launcher.lang='en';launcher.hidden=!!(closeViewer||disposeAtlas);
  const root=launcher.attachShadow({mode:'open'});
  style(root,`
    :host{all:initial;${tokens};display:block;position:fixed;right:12px;top:68px;z-index:${layer.launcher};pointer-events:auto}
    :host([hidden]){display:none!important}
    button{display:flex;align-items:center;gap:8px;height:44px;padding:0 18px 0 14px;border:0;border-radius:22px;background:var(--glass);backdrop-filter:blur(14px) saturate(1.2);box-shadow:var(--lift);color:var(--text);font:500 14px/1 var(--font);-webkit-font-smoothing:antialiased;white-space:nowrap;cursor:pointer;transition:background-color .2s}
    button:hover{background:color-mix(in srgb,var(--glass),#fff 9%)}button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}button[aria-busy]{opacity:.7;cursor:wait}b{font-weight:inherit}
    .icon{display:block;flex:none}
    @media(max-width:610px){
      :host([data-card]) button:not(:focus-visible,[aria-busy]){width:44px;padding:0;justify-content:center}
      :host([data-card]) button:not(:focus-visible,[aria-busy]) b{display:none}
    }
    @media(prefers-reduced-motion:reduce){button{transition:none}}
  `);
  const btn=atlasButton=document.createElement('button');
  btn.id='cu-browse';btn.type='button';btn.title='Explore all 88 constellations in 3D';
  btn.setAttribute('aria-label','3D Atlas');
  const label=document.createElement('b');label.textContent='3D Atlas';
  btn.append(icon('cube'),label);root.append(btn);
  btn.addEventListener('click',e=>{
    e.stopPropagation();
    if(pending||disposeAtlas||closeViewer)return;
    cancel();launcher.hidden=true;
    disposeAtlas=openAtlas({
      onCancel:()=>{disposeAtlas=null;restore(btn)},
      onPick:(id,index,state)=>{disposeAtlas=null;if(id==='BDr')matchDipper();else launch(index,null,btn,null,id,null,state)}
    });
  });
  (document.fullscreenElement||document.body).append(launcher);
}
async function unfold(i,host,card,button,figureId='BDr'){
  const figure=figureId==='BDr'?null:byId.get(figureId),key=card?details(card).key:null;
  const stale=()=>card&&(figure?details(card).key!==key:getInfo(card)!==i);
  if(pending||!host.isConnected||stale()){schedule();return}
  cancel();
  const ctrl=pending=new AbortController(), sky=document.getElementById('stel-canvas');
  const label=button.querySelector('b'),original=label.textContent;
  button.setAttribute('aria-busy','true');label.textContent='Locating stars…';
  let result=null,reason=figure?'Not matched to your sky. Fit all '+figure.stars.length+' stars in view, zoomed in enough to tell them apart, then try again.':
    'Fit all seven stars in view, then try again.';
  try{
    const box=sky?.getBoundingClientRect();
    if(!box?.width||!box.height||sky.width*sky.height>32000000)throw Error('Canvas unavailable');
    const frame=await grabSky(sky,ctrl.signal);
    const now=sky.getBoundingClientRect();
    if(!sky.isConnected||!['x','y','width','height'].every(k=>Math.abs(now[k]-box[k])<.5)){
      ctrl.abort();return;
    }
    const scale=frame.width/box.width;
    if(Math.abs(frame.height/box.height-scale)>.02)throw Error('Invalid aspect ratio');
    // The raw canvas contains stars even when part of the sky is behind a card.
    const cores=findCores(frame,scale,[box.left,box.top]);
    result=figure?matchFigure(templateFor(figureId),cores,{reachPx:Math.hypot(box.width,box.height)/2}):solve(cores);
    if(result)result.source='sky';
  }catch{
    reason=figure?'Not matched to your sky. The sky frame was unavailable.':
      'The sky frame was unavailable. Try the extension icon.';
  }finally{
    if(pending===ctrl)pending=null;
    button.removeAttribute('aria-busy');label.textContent=original;
  }
  if(ctrl.signal.aborted||!host.isConnected||document.hidden||stale())return;
  // A refusal can be retried from the viewer: one explicit click, one new read.
  let again;
  if(!result){
    again=()=>unfold(i,host,card,button,figureId);
    // The viewer asks first, so it never closes for a request that would be dropped.
    again.ready=()=>!pending&&host.isConnected&&!stale();
  }
  launch(i,result,button,reason,figureId,again);
}
function details(card){
  const title=card.querySelector('.object-title')?.textContent||'';
  const aliases=[...card.querySelectorAll('.object-alias')].map(t=>t.textContent);
  const i=identify(title,aliases);
  const hip=i>=0?stars[i].hip:Number([title,...aliases].join(' ').match(/\bHIP\s*(\d+)\b/i)?.[1]||0);
  const nameId=names.get(normal(title));
  const targets=hip?(membership.get(hip)||[]):nameId?[{id:nameId}]:[];
  return {i,hip,targets,key:[i,hip,...targets.map(t=>t.id)].join('/')};
}
function scan(){
  scheduled=false;
  // The page belongs to the site. If its markup surprises us, do nothing
  // rather than leave an error on every change.
  try{inspect()}catch{ /* try again at the next change */ }
}
function inspect(){
  initLauncher();
  const card=[...document.querySelectorAll('.object-card')].find(c=>c.getBoundingClientRect().width>0);
  // Keep a direct route back to the atlas even when the card spans the screen.
  launcher?.toggleAttribute('data-card',!!card);
  const head=card?.querySelector('.object-head'),info=head?details(card):null;
  if(!info||info.i<0&&!info.targets.length){if(entry){cancel();entry.remove();entry=null}return}
  if(entry?.isConnected&&entry.previousElementSibling===head&&entry.dataset.key===info.key)return;
  if(entry){cancel();entry.remove()}
  const host=entry=document.createElement('div');
  host.lang='en';host.id='cu-entry';host.dataset.hip=String(info.hip);host.dataset.key=info.key;
  const root=host.attachShadow({mode:'open'});
  style(root,`
   :host{${tokens};display:block;pointer-events:auto;flex-shrink:0}
   /* The host resets margins on card children, so the gap lives inside. */
   button:first-of-type{margin-top:14px}
   button{box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:7px 16px 7px 14px;border:0;border-radius:18px;text-align:left;background:var(--fill);color:var(--on-fill);font:600 14px/1.2 var(--font);-webkit-font-smoothing:antialiased;cursor:pointer;transition:filter .2s,background-color .2s}
   button:hover{filter:brightness(1.12)}
   button+button{margin-top:6px;background:var(--card);color:var(--text);font-weight:500}
   button+button:hover{filter:none;background:color-mix(in srgb,var(--card),#fff 8%)}
   button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
   button[aria-busy]{cursor:wait;opacity:.7}
   /* Each button says in a second line what it does, since the two names are close. */
   .text{display:grid;gap:2px;min-width:0}
   b{font-weight:inherit;white-space:nowrap}
   i{font-style:normal;font-size:12px;font-weight:400;line-height:1.25;opacity:.78}
   small{margin-left:auto;min-width:0;font-size:13px;font-weight:400;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
   .icon{display:block;flex:none}
   @media(prefers-reduced-motion:reduce){button{transition:none}}
  `);
  // data-action and data-figure identify a button whatever its position.
  const says={unfold:'Starts from the stars on your screen',view:'A standard model, beside the sky'};
  function action(label,name,title,fn,kind='view',figure=''){
    const button=document.createElement('button');
    button.type='button';button.id=root.childElementCount?'cu-open-alt':'cu-open';
    button.title=title;button.dataset.action=kind;button.dataset.figure=figure;
    const b=document.createElement('b');b.textContent=label;
    const tag=document.createElement('small');tag.textContent=name;
    const text=document.createElement('span'),note=document.createElement('i');
    text.className='text';note.textContent=says[kind];text.append(b,note);
    button.append(icon(kind==='unfold'?'sky':'cube',18),text,tag);root.append(button);
    button.addEventListener('click',e=>{
      e.stopPropagation();
      if(!host.isConnected||info.key!==details(card).key||pending){schedule();return}
      fn(button);
    });
  }
  if(info.i>=0)action('Unfold in 3D','Big Dipper','Reads the sky picture once, finds the seven stars where they are on your screen and opens them out from there',
    button=>unfold(info.i,host,card,button),'unfold','BDr');
  for(const {id,index} of info.targets){
    const name=byId.get(id).name;
    if(inPlace.has(id))action('Unfold in 3D',name,'Reads the sky picture once, finds the '+byId.get(id).stars.length+' stars of '+name+' where they are on your screen and opens them out from there',
      button=>unfold(index,host,card,button,id),'unfold',id);
    action('View in 3D',name,'Opens a standard 3D model of '+name+' in a window. It does not read the sky and works at any zoom',button=>launch(index,null,button,null,id),'view',id);
  }
  head.after(host);
}
function schedule(){
  if(scheduled)return;
  scheduled=true;requestAnimationFrame(scan);
}
const observer=new MutationObserver(list=>{
  for(const item of list){
    const parent=item.target.nodeType===1?item.target:item.target.parentElement;
    if(parent?.closest('.object-card')||[...item.addedNodes,...item.removedNodes].some(n=>
       n.nodeType===1&&(n.matches('.object-card,#stel-canvas')||n.querySelector('.object-card,#stel-canvas')))){schedule();break}
  }
});
observer.observe(document.body,{childList:true,subtree:true,characterData:true});scan();
window.addEventListener('pageshow',schedule);
window.addEventListener('pagehide',()=>{disposeAtlas?.();disposeAtlas=null;closeViewer?.();closeViewer=null;if(launcher)launcher.hidden=false;cancel()});
document.addEventListener('fullscreenchange',()=>{
  const parent=document.fullscreenElement||document.body;
  if(launcher)parent.append(launcher);
  if(disposeAtlas)parent.append(document.getElementById('cu-atlas'));
});
for(const event of ['pointerdown','wheel','resize','keydown','scroll','fullscreenchange']){
  window.addEventListener(event,cancel,{capture:true,passive:true});
}
document.addEventListener('visibilitychange',cancel);

// Separate explicit toolbar action. A page click never requests tab capture.
// Opening from the toolbar also works without a selected object or card.
globalThis.chrome?.runtime?.onMessage?.addListener((message,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(message.kind==='cu-prepare'){
    if(closeViewer||disposeAtlas||pending){reply({ready:false});return}
    cancel();
    const skip=[...document.querySelectorAll('.object-card')].map(e=>e.getBoundingClientRect().toJSON());
    reply({ready:!document.hidden,seq,w:innerWidth,h:innerHeight,skip});
    return;
  }
  if((message.kind==='cu-result'||message.kind==='cu-error')&&seq===message.seq&&!closeViewer&&!document.hidden){
    const index=stars.findIndex(s=>s.hip===Number(entry?.dataset.hip));
    const result=message.solution;
    if(result)result.source='toolbar';
    launch(index<0?0:index,result,entry?.shadowRoot?.getElementById('cu-open'),
      'Center Megrez and show all seven stars, then try again.');
  }
  reply({ok:true});
});
