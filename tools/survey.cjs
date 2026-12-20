// Live survey of in-place matching, one attempt per figure, on the public site.
// Integration tests only: disposable Electron profile, no bitmaps written.
// Usage: npx electron tools/survey.cjs [--only=Cas,Lyr] [--skip-identity]
// For each figure it selects the vertex nearest the figure's middle, sets a
// field of view that fits the figure, measures an independent reference from
// a page capture, then clicks the extension's own Unfold in 3D button.
const {app,session,BrowserWindow}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const arg=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1];
const only=arg('only')?.split(','),skipIdentity=process.argv.includes('--skip-identity');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'unfold-survey-'));
app.setPath('userData',temp);
app.on('quit',()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
const delay=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{
  const {findCores}=await import('../src/detect.js');
  const {template,matchFigure,minVertices}=await import('../src/match.js');
  const {figures}=await import('../src/catalog.js');
  const s=session.defaultSession;
  s.setPermissionRequestHandler((_,__,cb)=>cb(false));s.setPermissionCheckHandler(()=>false);
  await s.extensions.loadExtension(path.join(root,'extension'));
  const win=new BrowserWindow({width:+process.env.WIDTH||1920,height:+process.env.HEIGHT||980,show:true,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true,backgroundThrottling:false}});
  const wc=win.webContents;wc.setWindowOpenHandler(()=>({action:'deny'}));win.focus();wc.focus();
  const js=code=>wc.executeJavaScript('(async()=>{'+code+'})()',true);
  const tap=async at=>{
    wc.sendInputEvent({type:'mouseMove',...at});await delay(100);
    wc.sendInputEvent({type:'mouseDown',...at,button:'left',clickCount:1});await delay(160);
    wc.sendInputEvent({type:'mouseUp',...at,button:'left',clickCount:1});
  };
  const cardHip=()=>js(`const el=document.querySelector('.object-card');return Array.from(el?.querySelectorAll('.object-alias')||[]).map(t=>t.innerText).find(s=>/^HIP /.test(s))||null`);
  const pick=text=>js(`
    const input=document.querySelector('input[type="text"]');input.focus();await new Promise(r=>setTimeout(r,150));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(text)});
    input.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
    for(let i=0;i<50;i++){
      const hit=[...document.querySelectorAll('[role="list"] *,[role="listbox"] *,.v-list *,[role="option"],.v-autocomplete__content *')].find(t=>!t.children.length&&t.getBoundingClientRect().width>0&&(t.textContent.trim()===${JSON.stringify(text)}||t.textContent.trim().startsWith(${JSON.stringify(text+' (')})));
      if(hit){hit.click();return true}
      await new Promise(r=>setTimeout(r,200));
    }
    return false`);
  // One click multiplies the field of view by 0.3 (plus) or 3 (minus).
  const press=plus=>js(`
    const b=document.querySelector('.object-card').getBoundingClientRect(),cx=b.right-${plus?32:96},cy=b.bottom+21,z=document.elementFromPoint(cx,cy);
    if(!z?.closest('button'))return 'none';
    for(const t of ['pointerdown','mousedown'])z.dispatchEvent(new (t[0]=='p'?PointerEvent:MouseEvent)(t,{clientX:cx,clientY:cy,button:0,buttons:1,bubbles:true,cancelable:true}));
    await new Promise(r=>setTimeout(r,105));
    for(const t of ['pointerup','mouseup'])z.dispatchEvent(new (t[0]=='p'?PointerEvent:MouseEvent)(t,{clientX:cx,clientY:cy,button:0,buttons:0,bubbles:true,cancelable:true}));
    await new Promise(r=>setTimeout(r,700));
    return document.body.innerText.match(/FOV ([0-9.]+)°/)?.[1]||null`);
  let fov=null;
  // Plus then minus multiplies by 0.9, which gives 10% steps. Above 61 degrees
  // a minus clamps at 185, so the walk restarts from there.
  async function setFov(target){
    const step=async plus=>{const next=await press(plus);await delay(900);if(next&&next!=='none')fov=+next;return next};
    if(fov===null)await step(true);
    for(let n=0;n<44;n++){
      const r=fov/target;
      if(r>1.6)await step(true);
      else if(r>1.06){await step(true);await step(false)}
      else if(r<.94){const before=fov;await step(false);if(fov===before)break}
      else break;
    }
    return fov;
  }
  const rad=Math.PI/180,results=[];
  try{
    await win.loadURL('https://stellarium.com/sky/');
    for(let i=0;i<60&&!(await js("return !!document.getElementById('cu-launcher')"));i++)await delay(500);
    await delay(6000);
    const size=await js('return [innerWidth,innerHeight,devicePixelRatio]');
    console.log('ENV',JSON.stringify({...process.versions.electron&&{electron:process.versions.electron,chromium:process.versions.chrome},size}));
    let toggled=false;
    // Widest figures first, so the field of view only ever narrows.
    const reachDeg=f=>{const t=template(f.stars),m=t.reduce((best,p,i)=>Math.hypot(p.x,p.y)<Math.hypot(t[best].x,t[best].y)?i:best,0);return Math.max(...t.map(p=>Math.hypot(p.x-t[m].x,p.y-t[m].y)))/rad};
    for(const figure of figures.filter(f=>f.stars.length>=minVertices).sort((a,b)=>reachDeg(b)-reachDeg(a))){
      if(only&&!only.includes(figure.id))continue;
      const stars=figure.stars,n=stars.length;
      if(n<minVertices)continue;
      const row={id:figure.id,n};
      try{
        const tpl=template(stars);
        let far=0;for(const a of tpl)for(const b of tpl)far=Math.max(far,Math.hypot(a.x-b.x,a.y-b.y));
        const mid=tpl.reduce((best,p,i)=>Math.hypot(p.x,p.y)<Math.hypot(tpl[best].x,tpl[best].y)?i:best,0);
        const star=stars[mid];
        row.extentDeg=+(far/rad).toFixed(1);row.center=star.hip;
        if(!(await pick('HIP '+star.hip)))throw Error('search');
        const entryHip=()=>js("return document.getElementById('cu-entry')?.dataset.hip||null");
        for(let i=0;i<40&&(await entryHip())!==String(star.hip);i++)await delay(200);
        if((await entryHip())!==String(star.hip))throw Error('card');
        await delay(3600);
        if(!toggled){
          toggled=true;
          await js(`for(const name of ['Landscape Button','Atmosphere Button']){[...document.querySelectorAll('img[alt]')].find(e=>e.alt===name)?.click();await new Promise(r=>setTimeout(r,450))}`);
        }
        // The farthest vertex from the centered star should sit about 330 px
        // from the middle of an 871 px tall view.
        row.reachDeg=+reachDeg(figure).toFixed(1);
        row.fov=await setFov(Math.max(8,Math.min(170,row.reachDeg*size[1]/330)));
        await delay(3200);
        // Independent reference. The extension cannot see this capture.
        const hide=await wc.insertCSS('.object-card,#cu-launcher{visibility:hidden!important}');
        await delay(320);
        const snap=await wc.capturePage(),{width,height}=snap.getSize();
        await wc.removeInsertedCSS(hide);await delay(250);
        const data=snap.toBitmap({scaleFactor:1}),scale=width/size[0];
        for(let r=0;r<height;r++)if(r<64*scale||r>height-64*scale)data.fill(0,4*r*width,4*(r+1)*width);
        const cores=findCores({width,height,data},scale);
        const ref=matchFigure(tpl,cores);
        row.cores=cores.length;
        if(ref){
          row.ref={rms:+ref.rms.toFixed(3),span:Math.round(ref.span),faintestOrder:Math.max(...ref.points.map(p=>cores.findIndex(c=>c.x===p.x&&c.y===p.y)))};
        }else{
          // Diagnostics only: what a failed reference looks like with wide limits.
          const loose=matchFigure(tpl,cores,{limits:{rms:6,max:12},seedCount:260,minSpan:40});
          if(process.env.SHOTDIR)fs.writeFileSync(path.join(process.env.SHOTDIR,'survey-'+figure.id+'.png'),snap.toPNG());
          // Which vertices does the detector see at all? Anchor on the five
          // brightest catalog stars, then look for a core at every vertex.
          const order=stars.map((s,i)=>i).sort((a,b)=>stars[a].mag-stars[b].mag).slice(0,5).sort((a,b)=>a-b);
          const anchor=matchFigure(template(order.map(i=>stars[i])),cores);
          if(anchor){
            const src=order.map(i=>tpl[i]),dst=anchor.points,m=src.length;
            let x=0,y=0,u=0,v=0;for(let i=0;i<m;i++){x+=src[i].x/m;y+=src[i].y/m;u+=dst[i].x/m;v+=dst[i].y/m}
            let dot=0,cross=0,total=0;for(let i=0;i<m;i++){const X=src[i].x-x,Y=src[i].y-y,U=dst[i].x-u,V=dst[i].y-v;dot+=X*U+Y*V;cross+=X*V-Y*U;total+=X*X+Y*Y}
            const a=dot/total,b=cross/total;
            const seen=tpl.map(p=>{const px=u+a*(p.x-x)-b*(p.y-y),py=v+b*(p.x-x)+a*(p.y-y);let best=-1,d=8;cores.forEach((c,k)=>{const e=Math.hypot(c.x-px,c.y-py);if(e<d){d=e;best=k}});return {order:best,off:best<0?null:+d.toFixed(1),on:px>0&&px<size[0]&&py>64&&py<size[1]-64}});
            row.anchor={span:Math.round(anchor.span),found:seen.filter(p=>p.order>=0).length,beyondSeeds:seen.filter(p=>p.order>=85).length,offScreen:seen.filter(p=>!p.on).length,undetectedMags:seen.map((p,i)=>p.order<0&&p.on?stars[i].mag.toFixed(1):null).filter(Boolean),worstOffPx:Math.max(0,...seen.map(p=>p.off||0))};
          }else row.anchor=null;
          row.refLoose=loose&&{rms:+loose.rms.toFixed(2),max:+Math.max(...loose.points.map(p=>p.residual)).toFixed(2),span:Math.round(loose.span),faintestOrder:Math.max(...loose.points.map(p=>cores.findIndex(c=>c.x===p.x&&c.y===p.y)))};
        }
        const at=await js(`
          const root=document.getElementById('cu-entry')?.shadowRoot;
          const b=[...(root?.querySelectorAll('button')||[])].find(b=>b.textContent.startsWith('Unfold in 3D')&&b.textContent.includes(${JSON.stringify(figure.name)}));
          if(!b)return null;const r=b.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}`);
        if(!at)throw Error('no entry');
        await tap(at);
        for(let i=0;i<60&&!(await js("return !!document.getElementById('unfold-viewer')?.dataset.source"));i++)await delay(100);
        const view=await js(`const h=document.getElementById('unfold-viewer');return h?{source:h.dataset.source,figure:h.dataset.figure,mode:h.dataset.mode,origin:h.dataset.origin||null,legend:h.shadowRoot.getElementById('legend').textContent}:null`);
        if(!view)throw Error('no viewer');
        if(view.figure!==figure.id)throw Error('wrong figure '+view.figure);
        row.source=view.source;
        let origin=null;
        if(view.source==='sky'){
          for(let i=0;i<20&&!origin;i++){origin=JSON.parse(await js("return document.getElementById('unfold-viewer').dataset.origin||'null'"));if(!origin)await delay(100)}
          row.labelled=/^Matched to your sky/.test(view.legend);
          if(origin&&ref)row.offsetPx=+Math.max(...ref.points.map((p,i)=>Math.hypot(p.x-origin[i][0],p.y-origin[i][1]))).toFixed(3);
        }else row.safe=view.source==='standard'&&view.mode==='A'&&!view.origin&&/Not matched to your sky/.test(view.legend);
        await js("document.getElementById('unfold-viewer').shadowRoot.getElementById('close').click()");
        await delay(500);
        if(origin&&!skipIdentity){
          // Independent identity: click each measured position on the real sky
          // and read which star the site itself selects there.
          const card=await js("const r=document.querySelector('.object-card').getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]");
          let good=0,bad=[],skipped=0,ignored=0,noHip=[];
          for(const [i,[x,y]] of origin.entries()){
            if((x>card[0]-8&&x<card[1]+8&&y>card[2]-8&&y<card[3]+64)||y<72||y>size[1]-72||x<4||x>size[0]-4||(x>size[0]-190&&y<120)){skipped++;continue}
            const title=()=>js("return document.querySelector('.object-card .object-title')?.textContent||null");
            const before=[await cardHip(),await title()];
            await tap({x:Math.round(x),y:Math.round(y)});
            let seen;
            for(let k=0;k<22;k++){await delay(170);seen=await cardHip();if(seen==='HIP '+stars[i].hip)break}
            const now=await title();
            if(seen==='HIP '+stars[i].hip)good++;
            // The click selected nothing new: the site ignored it.
            else if(seen===before[0]&&now===before[1])ignored++;
            // The site's card lists no HIP for this object, often a double star.
            else if(!seen)noHip.push([stars[i].hip,now]);
            else bad.push([stars[i].hip,seen,now,stars[i].mag.toFixed(1)]);
            await delay(350);
          }
          row.identity={good,otherHip:bad,ignored,noHip,skipped};
        }
      }catch(e){row.error=e.message;await js("document.getElementById('unfold-viewer')?.shadowRoot.getElementById('close').click()").catch(()=>{})}
      results.push(row);console.log('FIG',JSON.stringify(row));
    }
    const matched=results.filter(r=>r.source==='sky');
    console.log('SUMMARY',JSON.stringify({attempted:results.length,matched:matched.map(r=>r.id),refusedSafely:results.filter(r=>r.safe).map(r=>r.id),unsafe:results.filter(r=>r.source&&r.source!=='sky'&&!r.safe).map(r=>r.id),errors:results.filter(r=>r.error).map(r=>r.id+':'+r.error),identityConfirmed:matched.reduce((t,r)=>t+(r.identity?.good||0),0),identityOtherHip:matched.filter(r=>r.identity?.otherHip.length).map(r=>r.id),identityUnconfirmed:matched.reduce((t,r)=>t+(r.identity?r.identity.ignored+r.identity.noHip.length+r.identity.skipped:0),0),maxOffsetPx:Math.max(0,...matched.map(r=>r.offsetPx||0)),offsetsMeasured:matched.filter(r=>r.offsetPx!==undefined).length}));
  }catch(e){console.log('ERR',e.message)}
  app.exit(0);
});
setTimeout(()=>app.exit(1),+process.env.LIMIT||3300000);
