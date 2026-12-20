// Runs in the page's own JavaScript world, where Stellarium Web keeps its
// engine. It does one thing: when the extension's "Show in Stellarium" button
// asks, it selects one catalog star by HIP number so the site's own panel
// describes it. It never moves the camera, reads nothing and sends nothing.
// The request and the answer are plain strings, "<id>:<hip>" and "<id>:<0|1>".
document.addEventListener('cu-show-star',e=>{
  const m=/^([a-z0-9]{1,16}):(\d{1,6})$/.exec(String(e.detail));
  if(!m)return;
  let ok=false;
  try{
    const stel=window._stel||document.querySelector('#app')?.__vue_app__?.config?.globalProperties?.$stel;
    const obj=stel?.resolveObjBySlug?.('hip-'+m[2]);
    if(obj&&stel.core){stel.core.selection=obj;ok=true}
  }catch{ /* An engine the site has changed simply reports that it is unavailable. */ }
  document.dispatchEvent(new CustomEvent('cu-star-shown',{detail:m[1]+':'+(ok?1:0)}));
});
