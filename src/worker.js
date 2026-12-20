import { findCores,solve } from './detect.js';

// The toolbar action is the only way to request a capture. One local frame,
// never stored or sent to any remote service. Pass only coordinates to the tab.
const running=new Set();
function valid(tab){
  if(!tab?.active||!tab.url)return false;
  const u=new URL(tab.url);
  return u.origin==='https://stellarium.com'&&u.pathname.startsWith('/sky/');
}
async function same(tab){
  const [current]=await chrome.tabs.query({windowId:tab.windowId,active:true});
  return valid(current)&&current.id===tab.id&&current.url===tab.url;
}
chrome.action.onClicked.addListener(async tab=>{
  if(!valid(tab)||running.has(tab.id))return;
  running.add(tab.id);
  let bitmap=null,m;
  const send=payload=>chrome.tabs.sendMessage(tab.id,payload,{frameId:0});
  try {
    m=await send({kind:'cu-prepare'});
    if(!m?.ready||!await same(tab))return;
    const frame=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'});
    if(!await same(tab))return;
    const str=atob(frame.slice(frame.indexOf(',')+1));
    const bytes=new Uint8Array(str.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=str.charCodeAt(i);
    bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const width=bitmap.width,height=bitmap.height,scale=width/m.w;
    if(Math.abs(height/m.h-scale)>.02)throw Error('Size changed');
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    for(const r of m.skip)ctx.clearRect(r.x*scale,r.y*scale,r.width*scale,r.height*scale);
    const solution=solve(findCores(ctx.getImageData(0,0,width,height),scale));
    if(await same(tab))await send({kind:'cu-result',seq:m.seq,solution});
  } catch {
    try{if(m?.ready&&await same(tab))await send({kind:'cu-error',seq:m.seq})}catch{}
  } finally {
    bitmap?.close();
    running.delete(tab.id);
  }
});
