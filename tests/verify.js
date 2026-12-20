// Secondary extension, in an isolated test profile only. Use the public UI.
(async()=>{
 const say=(key,data)=>console.log('TEST '+key+' '+JSON.stringify(data));
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 // The close button plays a short return before the viewer leaves.
 async function until(fn,label){
   const start=Date.now();
   for(;;){const result=fn();if(result)return result;if(Date.now()-start>22000)throw Error('timeout '+label);await wait(160)}
 }
 const report=()=>{
    const el=document.querySelector('.object-card');
    const hip=Array.from(el?.querySelectorAll('.object-alias')||[]).map(t=>t.innerText).find(s=>/^HIP /.test(s));
    return {title:el?.querySelector('.object-title')?.textContent,hip,button:el?.querySelector('#cu-entry')?.dataset.hip}
 };
 try{
   const target=casTest?'Schedar':dubhe?'Dubhe':'Megrez',expected=casTest?'3179':dubhe?'54061':'59774';
   await until(()=>document.querySelector('#stel-canvas'),'sky');
   const sky=document.querySelector('#stel-canvas');
   const input=await until(()=>document.querySelector('input[type="text"]'),'search');
   const frame=()=>[innerWidth,innerHeight,devicePixelRatio,document.body.innerText.match(/FOV [0-9.]+°/)?.[0]];
   say('initial',frame());await wait(1200);
     const selectStar=async(name,hip)=>{
       input.focus();await wait(100);
       const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
       set.call(input,name);
       input.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
       const hit=await until(()=>Array.from(document.querySelectorAll('[role="list"] *,[role="listbox"] *,.v-list *,[role="option"],.v-autocomplete__content *')).find(t=>!t.children.length&&t.textContent.trim()===name&&t.getBoundingClientRect().width>0),name);
       hit.click();await until(()=>report().button===hip,name+' details');
       say('object',report());
     };
   if(cardTest){
     const view=()=>document.getElementById('unfold-viewer');
     for(const [name,hip,figure] of [['Rigel','24436','Ori'],['Megrez','59774','UMa'],['Rigel','24436','Ori']]){
       await selectStar(name,hip);
       const root=document.querySelector('#cu-entry').shadowRoot;
       const button=root.getElementById(figure==='UMa'?'cu-open-alt':'cu-open');
       const r=button.getBoundingClientRect();
       if(!button.contains(root.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('Offscreen button');
       button.click();
       await until(()=>view()?.dataset.phase==='ready',name+' standard flight');
       if(view().dataset.figure!==figure||view().dataset.hip!==hip||view().dataset.source!=='standard'||view().dataset.mode!=='A')throw Error(name+' link');
       say('starCard',{figure,hip,renderer:view().dataset.renderer,mode:view().dataset.mode,angle:view().dataset.angle});
       view().shadowRoot.getElementById('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
       if(view()||sky!==document.getElementById('stel-canvas')||report().hip!=='HIP '+hip)throw Error(name+' restoration');
       await wait(300);
     }
     // Show in Stellarium (0.7.1). One click on the button selects that star
     // on the site. A plain star selection in the viewer must not, and the
     // sky must not move. "mark" asks the runner to measure the sky.
     await selectStar('Rigel','24436');
     await wait(4200);
     document.querySelector('#cu-entry').shadowRoot.getElementById('cu-open').click();
     await until(()=>view()?.dataset.phase==='ready','link flight');
     const inside=view().shadowRoot,box=inside.querySelector('section').getBoundingClientRect();
     const cardBox=document.querySelector('.object-card').getBoundingClientRect();
     say('window',{width:Math.round(box.width),height:Math.round(box.height),right:Math.round(innerWidth-box.right),bottom:Math.round(innerHeight-box.bottom),clearOfCard:box.left>cardBox.right,
       share:+(box.width*box.height/(innerWidth*innerHeight)).toFixed(3)});
     if(box.width!==440||box.height!==400||box.left<=cardBox.right)throw Error('Window placement');
     const fov=()=>document.body.innerText.match(/FOV [0-9.]+°/)?.[0];
     say('mark',{label:'before'});await wait(1200);
     for(const name of ['Betelgeuse','Bellatrix','Saiph']){
       const picker=inside.getElementById('star');
       picker.selectedIndex=[...picker.options].findIndex(o=>o.textContent===name);
       picker.dispatchEvent(new Event('change',{bubbles:true}));
       const want=view().dataset.hip;
       await wait(500);
       if(report().hip!=='HIP 24436'&&report().hip==='HIP '+want)throw Error('Card followed a plain selection');
       inside.getElementById('show').click();
       await until(()=>report().hip==='HIP '+want,name+' not shown');
       if(inside.getElementById('show').dataset.state!=='done')throw Error(name+' not confirmed');
       say('shown',{name,hip:want,title:report().title,fov:fov(),focus:document.activeElement?.tagName});
       say('mark',{label:name});await wait(1200);
     }
     const last=view().dataset.hip;
     view().shadowRoot.getElementById('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
     if(view()||sky!==document.getElementById('stel-canvas')||report().hip!=='HIP '+last)throw Error('Link restoration');
     say('pass',{canvasPreserved:true,selected:report().hip});return;
   }
   await selectStar(target,expected);
   await wait(3800);
   const controls=Array.from(document.querySelectorAll('img[alt], [aria-label]'));
   for(const name of ['Landscape Button','Atmosphere Button']){
     const btn=controls.find(e=>(e.alt||e.getAttribute('aria-label'))===name);
     if(btn)btn.click();
     say('toggle',[name,!!btn]);await wait(420)
   }
   const fallbackCheck=async label=>{
     const b=document.querySelector('#cu-entry').shadowRoot.getElementById('cu-open').getBoundingClientRect();
     say('tap',{x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)});
     const v=await until(()=>document.getElementById('unfold-viewer'),label+' mount');
     await until(()=>v.dataset.phase==='ready',label+' flight');
     const note=v.shadowRoot.getElementById('legend').textContent;
     say(label,{view:frame(),source:v.dataset.source,mode:v.dataset.mode,figure:v.dataset.figure,origin:v.dataset.origin??null,legend:note});
     if(v.dataset.figure!=='Cas'||v.dataset.source!=='standard'||v.dataset.mode!=='A'||v.dataset.origin||!/Not matched to your sky/.test(note))throw Error('Unsafe fallback '+label);
     v.shadowRoot.getElementById('close').click();await wait(500);
   };
   // Negative case on the real sky: at the widest view the figure is too small.
   if(casTest){await wait(2500);await fallbackCheck('tooSmall')}
   if(zoomIn||casTest){
   const cardBounds=document.querySelector('.object-card').getBoundingClientRect();
   const clientX=cardBounds.right-32,clientY=cardBounds.bottom+21;
   const zoom=document.elementFromPoint(clientX,clientY);
   if(!zoom?.closest('button')||zoom.tagName!=='IMG')throw Error('Zoom control not found');
   for(const type of ['pointerdown','mousedown'])zoom.dispatchEvent(new (type.startsWith('p')?PointerEvent:MouseEvent)(type,{clientX,clientY,button:0,buttons:1,bubbles:true,cancelable:true}));
   await wait(105);
   for(const type of ['pointerup','mouseup'])zoom.dispatchEvent(new (type.startsWith('p')?PointerEvent:MouseEvent)(type,{clientX,clientY,button:0,buttons:0,bubbles:true,cancelable:true}));
   await wait(340);say('zoom',frame());
   }
   await wait(3500);
   const button=document.querySelector('#cu-entry').shadowRoot.getElementById('cu-open');
   const box=button.getBoundingClientRect();
   button.addEventListener('click',e=>say('click',{trusted:e.isTrusted}),{once:true});
   if(casTest&&!/^Unfold in 3D/.test(button.textContent))throw Error('No in-place entry for Cassiopeia');
   const request={x:Math.round(box.left+box.width/2),y:Math.round(box.top+box.height/2),size:frame(),figure:casTest?'Cas':undefined};
   say('start',request);
   let host=await until(()=>document.getElementById('unfold-viewer'),'mount');
   const get=id=>host.shadowRoot.getElementById(id);
   // A refusal is a valid outcome when something on the site touches a star.
   // Like a user, ask again a few seconds later. Every request is logged.
   for(let attempt=1;casTest&&host.dataset.source!=='sky'&&attempt<4;attempt++){
     await until(()=>host.dataset.phase==='ready','refused flight');
     say('refused',{attempt,source:host.dataset.source,mode:host.dataset.mode,origin:host.dataset.origin??null,legend:get('legend').textContent});
     if(host.dataset.source!=='standard'||host.dataset.mode!=='A'||host.dataset.origin)throw Error('Unsafe refusal');
     get('close').click();await wait(7000);
     say('start',request);
     host=await until(()=>document.getElementById('unfold-viewer'),'mount');
   }
   const info=()=>({source:host.dataset.source,renderer:host.dataset.renderer,mode:host.dataset.mode,angle:host.dataset.angle,phase:host.dataset.phase});
   say('first',info());
   if(host.dataset.source!=='sky')throw Error('No sky match. '+get('legend').textContent);
   const origin=JSON.parse(host.dataset.origin);
   say('origin',origin);
   const motion=new Set();
   await until(()=>{motion.add(host.dataset.angle);return host.dataset.phase==='ready'},'ready');
   const ready=info();
   say('end',{...ready,angles:[...motion]});
   if(casTest){
     // Expected identities are written here independently of the extension.
     const hips=[8886,6686,4427,3179,746];
     if(host.dataset.figure!=='Cas'||origin.length!==5)throw Error('Wrong figure');
     if(ready.angle!=='48'||ready.mode!=='B'||ready.renderer!=='canvas2d')throw Error('Wrong view');
     if(!/^Matched to your sky/.test(get('legend').textContent))throw Error('Legend '+get('legend').textContent);
     get('earth').click();await until(()=>host.dataset.angle==='0','Earth');
     get('replay').click();await until(()=>host.dataset.phase==='ready','Replay');
     if(host.dataset.angle!=='48'||host.dataset.origin!==JSON.stringify(origin))throw Error('Replay');
     get('mode-A').click();await wait(600);
     if(!/^Reframed view/.test(get('legend').textContent))throw Error('Window legend');
     say('replay',{...info(),legend:get('legend').textContent});
     get('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
     if(document.getElementById('unfold-viewer')||sky!==document.getElementById('stel-canvas')||report().hip!=='HIP '+expected)throw Error('Restoration');
     // Independent identity check: click each measured position on the real
     // sky and read which star the site itself selects there.
     const card=document.querySelector('.object-card').getBoundingClientRect(),found=[];
     for(const [i,[x,y]] of origin.entries()){
       const covered=x>card.left-6&&x<card.right+6&&y>card.top-6&&y<card.bottom+60;
       if(covered||y<70||y>innerHeight-70){found.push([hips[i],'not clickable']);continue}
       say('tap',{x:Math.round(x),y:Math.round(y)});
       let seen;
       for(let n=0;n<28;n++){await wait(180);seen=report().hip;if(seen==='HIP '+hips[i])break}
       found.push([hips[i],seen]);await wait(500);
     }
     say('identity',found);
     if(found.some(([hip,seen])=>seen!=='not clickable'&&seen!=='HIP '+hip))throw Error('Identity mismatch');
     if(found.filter(([,seen])=>seen!=='not clickable').length<3)throw Error('Too few identities checked');
     // Negative case on the real sky: zoom until the figure no longer fits.
     await wait(600);await selectStar('Schedar','3179');await wait(3200);
     const bounds=document.querySelector('.object-card').getBoundingClientRect();
     for(let n=0;n<2;n++){
       const cx=bounds.right-32,cy=bounds.bottom+21,zoom=document.elementFromPoint(cx,cy);
       if(!zoom?.closest('button'))throw Error('Zoom control not found');
       for(const type of ['pointerdown','mousedown'])zoom.dispatchEvent(new (type.startsWith('p')?PointerEvent:MouseEvent)(type,{clientX:cx,clientY:cy,button:0,buttons:1,bubbles:true,cancelable:true}));
       await wait(105);
       for(const type of ['pointerup','mouseup'])zoom.dispatchEvent(new (type.startsWith('p')?PointerEvent:MouseEvent)(type,{clientX:cx,clientY:cy,button:0,buttons:0,bubbles:true,cancelable:true}));
       await wait(1500);
     }
     await wait(2500);await fallbackCheck('cutOff');
     say('pass',{canvasPreserved:sky===document.getElementById('stel-canvas'),selected:report().hip});return;
   }
   if(ready.angle!=='62'||ready.mode!=='B'||ready.renderer!=='canvas2d')throw Error('Wrong view');
   if(/[\u4e00-\u9fff]/u.test(host.shadowRoot.textContent))throw Error('Language');
   await wait(1150);
   get('mode-A').click();await wait(1100);
   if(host.dataset.mode!=='A'||host.dataset.angle!=='62')throw Error('Window');
   say('window',info());await wait(950);
   get('mode-B').click();get('earth').click();
   await until(()=>host.dataset.angle==='0','Earth');
   get('replay').click();await until(()=>host.dataset.phase==='ready','Replay');
   if(host.dataset.angle!=='62'||host.dataset.origin!==JSON.stringify(origin))throw Error('Replay');
   say('replay',info());
   const atlas=()=>document.querySelector('#cu-atlas')?.shadowRoot;
   const unfold=()=>document.querySelector('#unfold-viewer');
   const check=()=>{
     const r=unfold().shadowRoot;
     const count=r.getElementById('star').options.length;
     if(count<2||unfold().dataset.source!=='standard')throw Error('Missing standard view');
     return {figure:unfold().dataset.figure,count,angle:unfold().dataset.angle,mode:unfold().dataset.mode};
   };
   get('atlas').click();
   const ids=Array.from(atlas().querySelectorAll('.tile'),el=>el.dataset.id);
   if(new Set(ids).size!==88)throw Error('Missing figures');
   const sample=new Set(['Ori','Cas','UMa','Cru','Eri','Ser','CMi','TrA']);
   for(const id of ids){
     if(!atlas())get('atlas').click();
     const tile=atlas().querySelector('[data-id="'+id+'"]');
     tile.click();
     if(host.dataset.figure!==id)throw Error('Wrong figure '+id);
     get('angle').value='90';get('angle').dispatchEvent(new Event('input'));
     if(host.dataset.angle!=='90')throw Error('Rotation '+id);
     if(sample.has(id)){
       get('scale-compressed').click();
       if(host.dataset.scale!=='compressed')throw Error('Depth switch '+id);
       await wait(95);say('sample',check());
     }else check();
   }
   say('standard',{tested:ids.length,unique:new Set(ids).size,renderer:'canvas2d'});
   get('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
   const launch=document.getElementById('cu-launcher').shadowRoot.getElementById('cu-browse');
   const rect=launch.getBoundingClientRect();
   if(!rect.width||document.elementFromPoint(rect.x+10,rect.y+10)!==launch.getRootNode().host)throw Error('Launcher obscured');
   launch.click();
   const search=atlas().getElementById('search');search.value='HIP 24436';search.dispatchEvent(new Event('input'));
   if(atlas().querySelectorAll('.tile').length!==1)throw Error('Rigel query');
   atlas().querySelector('.tile').click();
   await until(()=>unfold().dataset.phase==='ready','Orion flight');
   say('launcher',check());
   unfold().shadowRoot.getElementById('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
   document.querySelector('#cu-entry').shadowRoot.getElementById('cu-open-alt').click();
   if(unfold().dataset.figure!=='UMa'||unfold().dataset.hip!==expected)throw Error('Secondary link');
   say('card',check());
   unfold().shadowRoot.getElementById('atlas').click();
   atlas().getElementById('dipper').click();
   await until(()=>unfold()?.dataset.phase==='ready','Rematch');
   if(unfold().dataset.source!=='sky'||unfold().dataset.figure!=='BDr')throw Error('Rematch');
   say('rematch',{source:unfold().dataset.source,hip:unfold().dataset.hip});
   unfold().shadowRoot.getElementById('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
   if(document.querySelector('#unfold-viewer')||sky!==document.getElementById('stel-canvas')||report().hip!=='HIP '+expected)throw Error('Restoration');
   say('restored',{canvasPreserved:true,selected:report().hip});
   // Let the host finish updating its search control after focus changes.
   await wait(450);
   await selectStar('Rigel','24436');
   document.getElementById('cu-entry').shadowRoot.getElementById('cu-open').click();
   await until(()=>unfold()?.dataset.phase==='ready','Rigel standard flight');
   if(unfold().dataset.figure!=='Ori'||unfold().dataset.hip!=='24436')throw Error('Rigel link');
   say('starCard',{...check(),hip:unfold().dataset.hip});
   unfold().shadowRoot.getElementById('close').click();for(let n=0;n<150&&document.getElementById('unfold-viewer');n++)await wait(20);
   if(unfold()||sky!==document.getElementById('stel-canvas')||report().hip!=='HIP 24436')throw Error('Rigel restoration');
   say('pass',{canvasPreserved:true,selected:report().hip});
 }catch(e){say('FAIL',e.message)}
})();
