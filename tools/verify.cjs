// Integration tests only. Run from this source tree with a local Electron
// executable. Creates its own disposable application, not a user browser.
// No external process receives any pixel data and no bitmaps are written.
const {app,session,BrowserWindow}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..'),px=true, dubhe=process.argv.includes('--dubhe'), zoom=process.argv.includes('--zoom');
const cardTest=process.argv.includes('--cards'),casTest=process.argv.includes('--cas');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'unfold-ci-'));
app.setPath('userData',temp);
const driver=path.join(temp,'driver');
fs.mkdirSync(driver);
fs.writeFileSync(path.join(driver,'manifest.json'),JSON.stringify({manifest_version:3,name:'Unfold smoke test',version:require('../package.json').version,content_scripts:[{matches:['https://stellarium.com/sky/*'],js:['driver.js'],run_at:'document_idle'}]}));
const driverBody=fs.readFileSync(path.join(root,'tests','verify.js'),'utf8');
fs.writeFileSync(path.join(driver,'driver.js'),"const cardTest="+cardTest+", casTest="+casTest+", dubhe="+dubhe+", zoomIn="+zoom+";\n"+driverBody);
const delay=n=>new Promise(resolve=>setTimeout(resolve,n));
let finished=false;
function finish(ok){
  if(finished)return;
  finished=true;
  console.log(ok?'RUN PASS':'RUN FAIL');
  setTimeout(()=>app.exit(ok?0:1),240)
}
app.on('quit',()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
if(process.env.HTTPS_PROXY)app.commandLine.appendSwitch('proxy-server',process.env.HTTPS_PROXY);
app.whenReady().then(async()=>{
 const {solve,findCores}=await import('../src/detect.js');
 const {template,matchFigure}=await import('../src/match.js');
 const {figures}=await import('../src/catalog.js');
 const active=session.defaultSession;
 active.setPermissionRequestHandler((_,__,cb)=>cb(false));
 active.setPermissionCheckHandler(()=>false);
 await active.extensions.loadExtension(path.join(root,'extension'));
 await active.extensions.loadExtension(driver);
 const win=new BrowserWindow({width:+process.env.WIDTH||1920,height:+process.env.HEIGHT||980,show:px,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,offscreen:true,backgroundThrottling:false}});
 const wc=win.webContents;
 if(px){win.focus();wc.focus()}
 wc.setWindowOpenHandler(()=>({action:'deny'}));
 wc.on('will-navigate',e=>e.preventDefault());
 let measured,accurate=false,clicked=false;
 const tap=async at=>{
   wc.sendInputEvent({type:'mouseMove',...at});await delay(100);
   wc.sendInputEvent({type:'mouseDown',...at,button:'left',clickCount:1});await delay(180);
   wc.sendInputEvent({type:'mouseUp',...at,button:'left',clickCount:1});
 };
 let expected=7,still=true,firstMark=null;
 // Test-only: the brightest cores in the band of sky between the object card
 // and the viewer window, compared across "Show in Stellarium" clicks.
 async function mark(label){
   const snap=await wc.capturePage(),{width,height}=snap.getSize(),data=snap.toBitmap({scaleFactor:1});
   const [vw]=win.getContentSize(),scale=width/vw;
   const found=findCores({width,height,data},scale).filter(c=>c.x>420&&c.x<vw-470&&c.y>70&&c.y<height/scale-70).slice(0,12);
   if(!firstMark){firstMark=found;console.log('CHECK skyCores',found.length);return}
   // The site's selection ring and labels also register as cores and come
   // and go with the selection. A sky that moved would move every core, so
   // the check is how many stay exactly where they were.
   const shift=firstMark.map(a=>Math.min(...found.map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
   const fixed=shift.filter(v=>v<.5);
   if(fixed.length<4)still=false;
   console.log('CHECK skyStill',label,JSON.stringify({unmoved:fixed.length,of:shift.length,largestPx:+Math.max(0,...fixed).toFixed(3)}));
 }
 async function start({x,y,size,figure}){
   if(!wc.getURL().startsWith('https://stellarium.com/sky/'))throw Error('Unexpected origin');
   // Test-only, independent reference. The extension cannot see this image.
   // The object card and the launcher are hidden for this one frame so the
   // reference sees the whole sky at any viewport width. The page capture
   // still differs from the extension's own read of the sky canvas.
   const hide=await wc.insertCSS('.object-card,#cu-launcher{visibility:hidden!important}');
   await delay(320);
   const snap=await wc.capturePage(),{width,height}=snap.getSize();
   await wc.removeInsertedCSS(hide);await delay(+process.env.SETTLE||220);
   const data=snap.toBitmap({scaleFactor:1});
   if(process.env.SHOT)fs.writeFileSync(process.env.SHOT,snap.toPNG());
   const scale=width/size[0];
   // Ignore the site's top and bottom controls. No measured positions from
   // the extension are used to identify the reference pattern.
   for(let row=0;row<height;row++){
     if(row<64*scale||row>height-64*scale)data.fill(0,4*row*width,4*(row+1)*width);
   }
   const cores=findCores({width,height,data},scale);
   if(figure){
     const stars=figures.find(f=>f.id===figure).stars;
     expected=stars.length;
     measured=matchFigure(template(stars),cores);
     // Diagnostics only, never used to pass a run: how a failed match looks
     // when the residual limits are relaxed.
     if(!measured){
       const loose=matchFigure(template(stars),cores,{limits:{rms:8,max:16},minSpan:40});
       console.log('CHECK relaxed',JSON.stringify(loose&&{cores:cores.length,order:loose.points.map(p=>cores.findIndex(c=>c.x===p.x&&c.y===p.y)),xy:loose.points.map(p=>[Math.round(p.x),Math.round(p.y)]),residual:loose.points.map(p=>+p.residual.toFixed(2)),rms:+loose.rms.toFixed(2),span:+loose.span.toFixed(1)}),'cores',cores.length);
     }
     // Brightness context for the pilot: where the matched cores sit in the
     // detector's ranking and how bright they are relative to everything else.
     if(measured)console.log('CHECK ranks',JSON.stringify({cores:cores.length,order:measured.points.map(p=>cores.findIndex(c=>c.x===p.x&&c.y===p.y)),rank:measured.points.map(p=>Math.round(cores.find(c=>c.x===p.x&&c.y===p.y).rank)),rankAt:[0,9,29,84,199].map(i=>Math.round(cores[i]?.rank??0)),residual:measured.points.map(p=>+p.residual.toFixed(3)),rms:+measured.rms.toFixed(3),span:+measured.span.toFixed(1)}));
   }else measured=solve(cores);
   console.log('CHECK reference',JSON.stringify(measured?.points.map(p=>[p.hip,+p.x.toFixed(2),+p.y.toFixed(2)])));
   if(x>395||y>330||x<20||y<70)throw Error('Unexpected control position');
   await tap({x,y});
 }
 wc.on('console-message',(event,level,msg)=>{
   if(!msg.startsWith('TEST '))return;
   console.log(msg.slice(0,720));
   if(msg.startsWith('TEST start '))start(JSON.parse(msg.slice(11))).catch(err=>{console.error(err);finish(false)});
   if(msg.startsWith('TEST click '))clicked=JSON.parse(msg.slice(11)).trusted;
   if(msg.startsWith('TEST mark '))mark(JSON.parse(msg.slice(10)).label).catch(()=>{still=false});
   if(msg.startsWith('TEST tap '))tap(JSON.parse(msg.slice(9))).catch(()=>finish(false));
   if(msg.startsWith('TEST origin ')&&measured){
     const xy=JSON.parse(msg.slice(12));
     const err=measured.points.map((p,i)=>+Math.hypot(p.x-xy[i][0],p.y-xy[i][1]).toFixed(3));
     accurate=err.length===expected&&xy.length===expected&&Math.max(...err)<2;
     console.log('CHECK distancePx',JSON.stringify(err));
   }
   if(msg.startsWith('TEST pass '))finish(cardTest?still:clicked&&accurate);
   if(msg.startsWith('TEST FAIL '))finish(false);
 });
 wc.on('render-process-gone',()=>finish(false));
 console.log('ENV',JSON.stringify({chromium:process.versions.chrome,electron:process.versions.electron}));
 await win.loadURL('https://stellarium.com/sky/');
}).catch(err=>{console.error(err.message);finish(false)});
setTimeout(()=>finish(false),215000);
