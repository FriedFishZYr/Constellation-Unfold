import {tokens,layer} from './theme.js';

export const css=`
:host{all:initial;${tokens};position:fixed;inset:0;z-index:${layer.overlay};pointer-events:none;color:var(--text);font:14px/1.5 var(--font);color-scheme:dark;-webkit-font-smoothing:antialiased}
*{box-sizing:border-box}
::selection{background:var(--accent);color:var(--bg)}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#resume,#reset-scale{display:none}
#feedback{background:var(--surface);padding:6px 12px;border-radius:12px;font-size:12px;text-align:center}
button:disabled{opacity:.55;cursor:default}
section{position:absolute;pointer-events:auto;right:12px;bottom:92px;width:min(440px,calc(100vw - 24px));height:min(400px,calc(100% - 104px));border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.45),0 0 0 1px var(--hair);overflow:hidden;font-variant-numeric:tabular-nums;overscroll-behavior:contain;isolation:isolate;container-type:size}
:host([data-mode="B"]) section{inset:0;width:100%;height:100%;border-radius:0;box-shadow:none}
#grab,.corner{position:absolute;display:none;touch-action:none;user-select:none}
:host([data-free]) #grab,:host([data-free]) .corner{display:block}
#grab{inset:0 0 auto;height:92px;cursor:move;outline-offset:-3px;border-radius:16px 16px 0 0}
#grab::before{content:"";position:absolute;top:4px;left:50%;width:32px;height:4px;margin-left:-16px;border-radius:2px;background:rgba(255,255,255,.2);transition:background-color .2s}
#grab:hover::before,#grab:focus-visible::before{background:rgba(255,255,255,.42)}
#grab:focus-visible{outline:2px solid var(--accent)}
/* The window's rounded clip removes the outer tip of each corner, so the zones reach further in. */
.corner{width:24px;height:24px}
.corner[data-corner="nw"]{top:0;left:0;cursor:nwse-resize}.corner[data-corner="se"]{bottom:0;right:0;cursor:nwse-resize}
.corner[data-corner="ne"]{top:0;right:0;cursor:nesw-resize}.corner[data-corner="sw"]{bottom:0;left:0;cursor:nesw-resize}
.corner::after{content:"";position:absolute;inset:3px 3px 7px 7px;border:solid rgba(255,255,255,.34);border-width:0;opacity:0;transition:border-color .2s,opacity .2s}
section:hover .corner::after{opacity:1}
.corner:hover::after{border-color:var(--accent)}
.corner[data-corner="nw"]::after{border-width:2px 0 0 2px;border-top-left-radius:13px;inset:3px 7px 7px 3px}.corner[data-corner="ne"]::after{border-width:2px 2px 0 0;border-top-right-radius:13px;inset:3px 3px 7px 7px}
.corner[data-corner="sw"]::after{border-width:0 0 2px 2px;border-bottom-left-radius:13px;inset:7px 7px 3px 3px}.corner[data-corner="se"]::after{border-width:0 2px 2px 0;border-bottom-right-radius:13px;inset:7px 3px 3px 7px}
button,select,input{box-sizing:border-box;font:inherit;color:inherit;margin:0;accent-color:var(--accent);font-variant-numeric:inherit;cursor:pointer}
button{border:0;line-height:1.2;background:transparent;white-space:nowrap}
button,select{transition:background-color .2s,color .2s,filter .2s,transform .16s cubic-bezier(.23,1,.32,1)}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.icon{display:block;flex:none}
#stage,#atmosphere,canvas{position:absolute;display:block;inset:0;width:100%;height:100%}
#stage{overflow:hidden;user-select:none;touch-action:none;cursor:grab}
#stage:active{cursor:grabbing}
#atmosphere,canvas{pointer-events:none}
#atmosphere{background:radial-gradient(ellipse at 30% 62%,rgba(136,176,245,.085),transparent 60%),radial-gradient(ellipse at 88% 12%,rgba(136,176,245,.05),transparent 62%),linear-gradient(155deg,#0b0e13,#10151d 62%,#0b0e13);opacity:var(--wash,1)}
#field{opacity:var(--wash,1)}
header,footer,.tools,.tools nav,.track,.details,.focus{display:flex;align-items:center}
header,footer{pointer-events:none;position:absolute;inset-inline:clamp(16px,2.6cqw,40px);opacity:var(--chrome,1)}
header{top:clamp(16px,3cqh,32px);justify-content:space-between;align-items:flex-start;gap:14px}
header>div:first-child{min-width:0}
h1{font:500 clamp(22px,2.3cqw,28px)/1.3 var(--font);margin:0;color:var(--text)}
#legend{color:var(--text2);font-size:13px;margin-top:2px}
#legend[data-state="matched"]::before,#legend[data-state="reframed"]::before{content:"";display:inline-block;width:7px;height:7px;margin:0 7px 1px 1px;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--accent);vertical-align:middle}
#legend[data-state="matched"]{color:var(--on-fill)}
#legend[data-state="matched"]::before{border:0;background:var(--accent);box-shadow:0 0 0 3px rgba(136,176,245,.18)}
#legend[data-state="reframed"]::before{border-color:var(--accent)}
#legend span{display:block;color:var(--text2);font-size:12px;margin-top:3px;padding-left:15px;position:relative}
#legend[data-state="standard"] span.notice{padding-left:12px}
#legend span:not(.notice)::before{content:"";position:absolute;left:1px;top:5px;width:7px;height:7px;border-radius:50%;box-sizing:border-box;border:1.5px solid #c6e7ff}
#legend .notice{max-width:340px;position:static;margin-top:10px;padding:9px 12px;font-size:13px;line-height:1.4;color:var(--gold);background:var(--surface);border-radius:12px}
#retry{pointer-events:auto;height:32px;margin:8px 8px 0 0;padding:0 14px;font-size:13px;font-weight:500;border-radius:16px;background:var(--fill);color:var(--on-fill)}
#retry:hover{filter:brightness(1.12)}
#caption{position:absolute;left:0;right:0;bottom:clamp(150px,24cqh,230px);text-align:center;font-size:13px;font-weight:500;letter-spacing:.02em;color:var(--on-fill);opacity:0;pointer-events:none;text-shadow:0 1px 6px #0b0e13}
button:active{transform:scale(.97)}
#scale{pointer-events:auto;display:inline-flex;height:32px;margin-top:10px;padding:3px;gap:2px;border-radius:16px;background:var(--card)}
#scale button{height:26px;padding:0 11px;border-radius:13px;font-size:12px;font-weight:500;color:var(--text2)}
#scale button:hover{background:var(--hover);color:var(--text)}
#scale button[aria-pressed="true"]{background:var(--fill);color:var(--on-fill)}
#hint{position:absolute;left:50%;bottom:clamp(150px,24cqh,230px);transform:translate(-50%,6px);padding:6px 12px;border-radius:14px;font-size:12px;font-weight:500;color:var(--text);background:var(--surface);opacity:0;pointer-events:none;transition:opacity .2s,transform .2s cubic-bezier(.23,1,.32,1);white-space:nowrap}
#hint[data-on]{opacity:.92;transform:translate(-50%,0);transition:opacity .4s .5s,transform .4s .5s cubic-bezier(.23,1,.32,1)}
section{transition:opacity .18s}
:host([data-glide]) section{transition:opacity .18s,left .32s cubic-bezier(.23,1,.32,1),top .32s cubic-bezier(.23,1,.32,1),width .32s cubic-bezier(.23,1,.32,1),height .32s cubic-bezier(.23,1,.32,1),border-radius .32s}
/* Parts that a small window leaves out fade as they come and go. */
h1{transition:font-size .2s}
/* They leave at once, so nothing lingers in a layout that has no room for it, and fade in when they return. */
#scale,#legend span:not(.notice),#mode-A,#mode-B span,#atlas span,#replay span{transition:opacity .2s}
@starting-style{#scale,#legend span:not(.notice),#mode-A,#mode-B span,#atlas span,#replay span{opacity:0}}
#mode-B .icon{display:none}
@starting-style{section{opacity:0}}
option{background:#1c222b;color:var(--text)}
.tools{gap:8px}.tools>*{pointer-events:auto}
/* Solid controls avoid re-blurring the moving canvas on every frame. */
#atlas,.tools nav,#close,.track,.details{background:var(--surface);box-shadow:var(--lift)}
#atlas,.tools nav,#close{height:44px;border-radius:22px}
#atlas{display:flex;align-items:center;gap:8px;padding:0 18px 0 14px;font-weight:500;color:var(--text)}
#close{display:grid;place-items:center;width:44px;padding:0;color:var(--text)}
#atlas:hover,#close:hover{background:color-mix(in srgb,var(--glass),#fff 9%)}
.tools nav{padding:4px;gap:2px}
.tools nav button{height:36px;border-radius:18px;padding:0 14px;font-size:13px;font-weight:500;color:var(--text2)}
.tools nav button:hover{background:var(--hover);color:var(--text)}
.tools nav button[aria-pressed="true"]{background:var(--fill);color:var(--on-fill)}
footer{bottom:clamp(12px,3cqh,32px);flex-direction:column;gap:8px}
.details{gap:0;pointer-events:auto;padding:6px 6px 6px 8px;border-radius:26px;color:var(--text);max-width:100%}
.focus{padding-right:6px;min-width:0}.details:has(#show[hidden]){padding-right:18px}
#star{height:40px;min-width:0;max-width:min(40cqw,200px);padding:0 4px 0 12px;font-size:15px;font-weight:500;color:var(--gold);background:transparent;border:0;border-radius:20px;text-overflow:ellipsis;field-sizing:content}
#star:hover{background:var(--hover)}
.metric{flex:none;display:flex;flex-direction:column;justify-content:center;min-width:0;padding:0 0 0 14px;margin-left:8px;border-left:1px solid var(--hair);line-height:1.25}
.metric+.metric{margin-left:14px}
.metric .k{font-size:12px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:214px}
.metric>:last-child{font-size:15px;font-weight:500;white-space:nowrap}
.metric .short{display:none}
.metric .k,.metric>:last-child{font-variant-numeric:tabular-nums}
#show{flex:none}
@container (max-width:815px){
  .metric .long{display:none}.metric .short{display:inline}
}
#pair{color:var(--gold)}
.details .metric:has(#star-name) .k{max-width:none}
#show{display:flex;align-items:center;gap:6px;height:36px;margin-left:14px;padding:0 14px 0 11px;border-radius:18px;font-size:13px;font-weight:500;background:var(--fill);color:var(--on-fill)}
#show:hover{filter:brightness(1.12)}
#show[aria-busy]{opacity:.7;cursor:wait}
#show[data-state="failed"]{background:var(--card);color:var(--text2)}
#show .short{display:none}
.track{pointer-events:auto;gap:6px;padding:6px 16px 6px 6px;width:min(680px,100%);border-radius:26px}
.track button{height:40px;border-radius:20px;padding:0 14px;font-size:13px;font-weight:500;color:var(--text)}
.track button:hover{background:var(--hover)}
.track button[aria-pressed=true]{color:var(--accent);background:var(--hover)}
#replay{display:flex;align-items:center;gap:6px;padding:0 16px 0 12px;margin-right:2px;font-weight:600;background:var(--fill);color:var(--on-fill)}
#replay:hover{background:var(--fill);filter:brightness(1.12)}
#angle{min-width:60px;flex:1;width:90px;height:32px;margin:0 4px;background:transparent;cursor:ew-resize;appearance:none}
#angle::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,var(--accent) var(--fill-to,0%),rgba(255,255,255,.2) var(--fill-to,0%))}
#angle::-webkit-slider-thumb{appearance:none;width:16px;height:16px;margin-top:-6px;background:var(--accent);border-radius:50%;transition:box-shadow .15s}
#angle:hover::-webkit-slider-thumb,#angle:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 7px rgba(136,176,245,.16)}
output{width:44px;padding-left:8px;font-size:13px;font-weight:500;color:var(--text);text-align:right;border-left:1px solid var(--hair)}
@container (max-width:815px){h1{font-size:22px}.tools{gap:6px}.track{gap:3px;padding-right:12px}.tools nav button{padding:0 11px}#atlas{padding:0 14px 0 11px}.track button{padding:0 11px}}
@container (max-width:675px){
  header{display:block;inset-inline:12px;top:12px}footer{inset-inline:12px;bottom:12px}
  header .tools{position:absolute;top:0;right:0;left:0;justify-content:flex-end}#atlas{margin-right:auto}
  h1{font-size:20px;margin:56px 0 0;max-width:calc(100% - 172px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  :host([data-figure="BDr"]) h1{max-width:none}
  #legend{font-size:12px;margin-top:6px}#legend span{font-size:12px}
  #scale{position:absolute;right:0;top:54px;margin:0}
  .details{padding:4px 4px 4px 4px}#star{height:36px;max-width:30cqw}#show{height:34px;margin-left:10px;padding:0 12px 0 9px}#show .long{display:none}#show .short{display:inline}
  .details:has(#show[hidden]){padding-right:14px}.metric{padding-left:10px;margin-left:4px}.metric+.metric{margin-left:10px}.metric .k{max-width:114px}.metric>:last-child{font-size:13px}
  #replay{padding:0 12px;margin:0}#replay span{display:none}
}
@container (max-width:475px){
  #show{padding:0;width:36px;height:36px;justify-content:center}
  #show .short{display:none}
  #star{padding-left:6px}
  .metric{padding-left:8px}
}
@container (max-width:400px){.tools{gap:4px}.tools nav button{padding:0 8px;font-size:12px}#scale button{padding:0 8px}.metric .k{max-width:84px}#atlas{padding:0 12px 0 10px}.track button{padding:0 8px;font-size:12px}#angle{min-width:32px}output{width:38px;padding-left:4px}}
@container (max-width:375px){
  .metric .k{font-size:11px;max-width:72px}
  .metric+.metric{margin-left:6px}
  #star{font-size:13px;padding-left:4px}
  .focus{padding-right:2px}
  #show{margin-left:6px}
}
@container (max-width:345px){#atlas{width:44px;padding:0;justify-content:center}#atlas span{display:none}}
@container (max-height:490px){
  header{top:8px}h1{font-size:20px}#legend{font-size:12px}#legend span:not(.notice){display:block;margin:0}
  #scale{margin-top:4px}#atlas,.tools nav,#close{height:38px;border-radius:19px}#close{width:38px}.tools nav{padding:3px}.tools nav button{height:32px}
  footer{bottom:8px;gap:4px}.details{padding-block:2px}#star{height:32px;font-size:13px}.metric{line-height:1.15}.metric .k{font-size:11px}.metric>:last-child{font-size:13px}.track{padding-block:4px}.track button{height:34px}#hint,#caption{bottom:97px}
}
@container (max-width:675px) and (max-height:490px){h1{margin-top:44px}#scale{top:42px}#legend{margin-top:2px}}
@container (max-width:460px) and (min-height:491px){
  :host([data-layout="full"]) h1{max-width:none}
  #scale{position:static;margin-top:8px}
}
/* Reduced layout for a small window: one header row, the scene, the selected pair and the controls. */
:host([data-layout="compact"]) header{display:flex;align-items:center;inset-inline:12px;top:8px;gap:8px}
:host([data-layout="compact"]) h1{font-size:18px;line-height:1.2;margin:0;max-width:none;white-space:normal;overflow-wrap:anywhere}
:host([data-layout="compact"]) #legend{font-size:12px;line-height:1.35;margin:2px 0 0}
:host([data-layout="compact"]) .heading-line{display:flex;align-items:center;gap:2px 6px;flex-wrap:wrap}
:host([data-layout="compact"]) #reset-scale{display:inline-flex;gap:4px;align-items:center;pointer-events:auto;background:var(--fill);color:var(--on-fill);border-radius:14px;padding:4px 8px;font-size:12px;font-weight:500}
:host([data-layout="compact"]) #reset-scale:hover{filter:brightness(1.18)}
:host([data-layout="compact"]) #legend .notice{position:absolute;left:0;right:0;top:calc(100% + 6px);max-width:none;box-sizing:border-box;margin:0;padding:8px 12px;white-space:normal;font-size:12px}
:host([data-layout="compact"]) #legend:has(~#retry:not([hidden])) .notice{padding-right:104px}
:host([data-layout="compact"]) #retry{position:absolute;right:6px;top:calc(100% + 10px);height:26px;margin:0;padding:0 12px;font-size:12px}
:host([data-layout="compact"]) #legend span:not(.notice){display:block;margin:0;white-space:normal}
:host([data-layout="compact"]) #scale,:host([data-layout="compact"]) #mode-A,:host([data-layout="compact"]) #mode-B span,:host([data-layout="compact"]) #atlas span,:host([data-layout="compact"]) #replay span{display:none;opacity:0}
:host([data-layout="compact"]) header .tools{position:static;gap:4px;margin-left:auto}
:host([data-layout="compact"]) .tools nav{padding:0;background:none;box-shadow:none;backdrop-filter:none;height:36px}
:host([data-layout="compact"]) #atlas,:host([data-layout="compact"]) #close,:host([data-layout="compact"]) #mode-B{width:36px;height:36px;padding:0;margin:0;border-radius:18px;display:grid;place-items:center;justify-content:center}
:host([data-layout="compact"]) #mode-B{background:var(--surface);box-shadow:var(--lift);color:var(--text)}
:host([data-layout="compact"]) #mode-B:hover{background:color-mix(in srgb,var(--glass),#fff 9%)}
:host([data-layout="compact"]) #mode-B .icon{display:block}
:host([data-layout="compact"]) #grab{height:54px}
:host([data-layout="compact"]) footer{inset-inline:12px;bottom:8px;gap:4px}
:host([data-layout="compact"]) .details{padding:2px 4px}:host([data-layout="compact"]) #star{height:32px;font-size:13px;max-width:30cqw}
:host([data-layout="compact"]) .metric{line-height:1.15;padding-left:10px;margin-left:4px}:host([data-layout="compact"]) .metric+.metric{margin-left:10px}
:host([data-layout="compact"]) .metric .k{font-size:11px;max-width:clamp(70px,23cqw,118px)}:host([data-layout="compact"]) .metric>:last-child{font-size:13px}
:host([data-layout="compact"]) #show{height:32px;margin-left:10px;padding:0 12px 0 9px}:host([data-layout="compact"]) #show .long{display:none}:host([data-layout="compact"]) #show .short{display:inline}
:host([data-layout="compact"]) .track{padding:4px 12px 4px 4px;gap:3px}:host([data-layout="compact"]) .track button{height:32px;padding:0 10px}
:host([data-layout="compact"]) #replay{width:36px;padding:0;margin:0;justify-content:center}
:host([data-layout="compact"]) #hint,:host([data-layout="compact"]) #caption{bottom:94px}
@container (max-width:475px){:host([data-layout="compact"]) #show{width:34px;height:34px;padding:0;justify-content:center}:host([data-layout="compact"]) #show .short{display:none}}
@container (max-width:355px){
  :host([data-layout="compact"]) .metric{padding-left:6px;margin-left:3px}
  :host([data-layout="compact"]) .metric+.metric{margin-left:6px}
  :host([data-layout="compact"]) #show{margin-left:6px}
  :host([data-layout="compact"]) .track button{padding-inline:6px}
  :host([data-layout="compact"]) .track{padding-right:8px;gap:2px}
  :host([data-layout="compact"]) #angle{margin-inline:2px;min-width:24px}
  :host([data-layout="compact"]) .heading-line:has(#reset-scale:not([hidden])){display:block}
  :host([data-layout="compact"]) #reset-scale{margin:2px 0}
}
@media(max-width:610px){section{left:12px;right:12px;bottom:12px;width:auto;height:min(420px,calc(100% - 24px))}}
/* Keep the host star card visible after Show in Stellarium on small screens. */
:host([data-peek]) section{inset:68px auto auto 12px!important;width:min(360px,calc(100vw - 24px))!important;height:52px!important;background:var(--surface);transition:none}
:host([data-peek]) :is(#stage,footer,#grab,.corner,header>div:first-child,#atlas,.tools nav){display:none}
:host([data-peek]) header{inset:6px 6px auto auto}
:host([data-peek]) #close{width:40px;height:40px}
:host([data-peek]) #resume{display:flex;align-items:center;gap:10px;position:absolute;inset:6px 52px 6px 6px;padding:0 14px;background:var(--fill);color:var(--on-fill);border-radius:12px;font-weight:500}
:host([data-peek]) #resume span{overflow:hidden;text-overflow:ellipsis}
@media(max-height:520px){:host([data-peek]) section{top:10px!important;width:min(360px,calc(100vw - 154px))!important}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
[hidden]{display:none!important}
`;
