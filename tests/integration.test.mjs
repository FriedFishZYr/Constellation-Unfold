import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM, VirtualConsole } from 'jsdom';
import { createCanvas } from '@napi-rs/canvas';

// A DOM contract test of the actual shipped bundle. No server, page JS, network
// access, browser installation, WebGL context or live camera is involved.
const bundle = await readFile(new URL('../extension/content.js', import.meta.url), 'utf8');
const entries = [
  ['Dubhe', 54061], ['Merak', 53910], ['Phecda', 58001], ['Megrez', 59774],
  ['Alioth', 62956], ['Mizar', 65378], ['Alkaid', 67301],
];

async function fixture(t) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', err => errors.push(err.detail || err));
  const { window: w } = new JSDOM(
    '<!doctype html><html><body><main><canvas id="sky" width="1024" height="680"></canvas></main></body></html>',
    { url: 'https://stellarium.com/sky/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole }
  );
  // Disconnect the simulated page's observers before jsdom removes the body
  // so they cannot schedule an animation frame on an already closed window.
  const observers = [];
  w.MutationObserver = class extends w.MutationObserver {
    constructor(cb) { super(cb); observers.push(this); }
  };
  t.after(() => {
    observers.forEach(o=>o.disconnect());
    w.close();
    assert.ifError(errors[0]);
  });
  const doc = w.document, proto = w.HTMLElement.prototype;
  w.matchMedia = query => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.CSSStyleSheet.prototype.replaceSync ??= function (text) { this.cssText = text; };
  proto.setPointerCapture ??= function () {};
  proto.releasePointerCapture ??= function () {};
  // jsdom does not lay out elements. Give the sky and the shadow stage distinct sizes.
  function rect() {
    const [width, height] = this.id === 'sky' ? [1024, 680] :
      this.id === 'stage' ? [560, 340] : [320, 65];
    return new w.DOMRect(0, 0, this.hidden ? 0 : width, this.hidden ? 0 : height);
  }
  proto.getBoundingClientRect = rect;
  proto.getClientRects = function () { return this.hidden ? [] : [rect.call(this)]; };
  for (const [key, dimension] of Object.entries({
    clientHeight:'height', offsetHeight:'height', clientWidth:'width', offsetWidth:'width',
  })) {
    Object.defineProperty(proto, key, { configurable:true, get() { return rect.call(this)[dimension]; } });
  }
  if (!('innerText' in proto)) Object.defineProperty(proto, 'innerText', {
    get() { return this.textContent; }, set(v) { this.textContent = v; },
  });
  // Use a real rasterizer for the fallback. Sync the backing store even when
  // the viewer resizes after obtaining the 2D context.
  const backing = new WeakMap(), canvasProto = w.HTMLCanvasElement.prototype;
  for (const key of ['width', 'height']) {
    const desc = Object.getOwnPropertyDescriptor(canvasProto, key);
    Object.defineProperty(canvasProto, key, { ...desc, set(n) {
      desc.set.call(this, n);
      if (backing.has(this)) backing.get(this)[key] = n;
    } });
  }
  canvasProto.getContext = function (type) {
    if (type !== '2d') return null;
    if (!backing.has(this)) backing.set(this, createCanvas(this.width, this.height));
    return backing.get(this).getContext('2d');
  };
  const sky = doc.getElementById('sky'), original = sky.outerHTML;
  const main = doc.querySelector('main');
  const context = sky.getContext('2d');
  context.fillStyle = '#0a3055';
  context.fillRect(2, 2, 12, 12);
  const checkSky = () => {
    assert.equal(doc.getElementById('sky'), sky);
    assert.equal(sky.parentNode, main);
    assert.equal(sky.outerHTML, original);
    assert.deepEqual([...context.getImageData(4,4,1,1).data], [10,48,85,255]);
    assert.equal(doc.URL,'https://stellarium.com/sky/');
  };
  function select(name, alias) {
    let card = doc.querySelector('.object-card');
    if (!card) {
      card = doc.createElement('div');
      card.className = 'object-card';
      card.innerHTML = '<div class="object-head"><div class="object-head-text"><div class="object-title"></div></div></div>' +
        '<div class="object-info"><div class="object-aliases"><span class="object-alias"></span></div></div>';
      main.append(card);
    }
    card.querySelector('.object-title').textContent = name;
    card.querySelector('.object-alias').textContent = alias;
    return card;
  }
  const launch = () => doc.getElementById('cu-entry')?.shadowRoot?.getElementById('cu-open');
  const host = () => doc.getElementById('unfold-viewer');
  async function until(condition, message) {
    for (let n=0; n<125; n++) {
      assert.ifError(errors[0]);
      if (condition()) return;
      await delay(16);
    }
    assert.fail(message);
  }
  async function open(hip) {
    await until(launch, 'Could not find launch button for HIP '+hip);
    assert.equal(doc.querySelectorAll('#cu-entry').length, 1);
    assert.ok(doc.querySelector('.object-card > .object-head + #cu-entry'));
    launch().click();
    await until(() => host()?.dataset.renderer, 'Viewer did not mount');
    assert.equal(doc.querySelectorAll('#unfold-viewer').length, 1);
    assert.equal(host().dataset.hip, String(hip));
    assert.equal(host().dataset.mode, 'A');
    assert.equal(host().dataset.renderer, 'canvas2d');
    return id => host().shadowRoot.getElementById(id);
  }
  // Mock only the message transport. The measurement test below injects
  // synthetic coordinates, and does not test tab capture or the solver.
  let listener;
  const runtime = {id:'fixture', onMessage:{addListener(fn) { listener=fn; }}};
  w.chrome = { runtime };
  const message = data => new Promise(resolve=>listener(data,{id:runtime.id},resolve));
  w.eval(bundle);
  return { w, doc, checkSky, select, host, launch, until, open, backing, message };
}

test('Bundle launches from each of the seven official primary HIP identifiers and removes the entry when the card disappears', async t => {
  const f = await fixture(t);
  for (const [name, hip] of entries) {
    const card = f.select(name, 'HIP '+hip);
    const get = await f.open(hip);
    assert.equal(get('star').selectedOptions[0].textContent.includes(name),true);
    get('close').click();
    await f.until(() => !f.host(), 'Close failed');
    f.checkSky();
    card.remove();
    await f.until(() => !f.launch(), 'Orphaned entry');
  }
});

test('A → rotate → B → A → Escape preserves the underlying sky and releases the viewer', async t => {
  const f = await fixture(t);
  f.select('Dubhe', 'HIP 54061');
  const get = await f.open(54061);
  const raster = () => f.backing.get(get('labels')).toBuffer('image/png');
  const initial = raster();
  assert.match(get('pair').textContent, /44/);
  get('angle').value = '58';
  get('angle').dispatchEvent(new f.w.Event('input',{bubbles:true}));
  assert.equal(f.host().dataset.angle,'58');
  assert.ok(!initial.equals(raster()),'Rotation did not move any rendered pixels');
  // PointerEvent is missing from jsdom 26. Only the fields read by the
  // viewer are supplied. Drag from an interior angle and reverse it.
  const pointer = (type, x) => {
    const event = new f.w.MouseEvent(type, { clientX:x, clientY:50, bubbles:true, button:0 });
    Object.defineProperties(event,{ isPrimary:{value:true}, pointerId:{value:1} });
    get('stage').dispatchEvent(event);
  };
  pointer('pointerdown', 120);
  pointer('pointermove', 190);
  assert.ok(Number(f.host().dataset.angle)>58, 'Horizontal drag must change the orbital angle');
  pointer('pointermove', 120);
  pointer('pointerup', 120);
  get('mode-B').click();
  assert.equal(f.host().dataset.mode, 'B');
  assert.equal(f.host().dataset.angle, '58');
  get('side').click();
  assert.equal(f.host().dataset.angle, '90');
  get('star').selectedIndex = 5;
  get('star').dispatchEvent(new f.w.Event('change',{bubbles:true}));
  assert.equal(f.host().dataset.hip,'65378');
  get('earth').click();
  assert.equal(f.host().dataset.angle, '0');
  get('mode-A').click();
  assert.equal(f.host().dataset.mode, 'A');
  get('angle').focus();
  const escape = () => new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,composed:true});
  get('angle').dispatchEvent(escape());
  await f.until(() => !f.host(), 'Viewer did not close with Escape');
  assert.equal(f.doc.dispatchEvent(escape()), true, 'Disposed viewer still consumes Escape');
  f.checkSky();
});

test('Reused card, rapid swaps and component aliases cannot leave a stale launch button', async t => {
  const f = await fixture(t);
  const card = f.select('Alkaid', 'HIP 67301');
  await f.until(f.launch,'Alkaid launch button missing');
  f.select('Nonmember','HIP 999999');
  await f.until(() => !f.launch(),'Nonmember should not match');
  f.select('Dubhe A','HD 95689A');
  const first = await f.open(54061);
  first('close').click();
  const stale = f.launch();
  f.select('Mizar','HIP 65378');
  stale.click();
  assert.equal(f.host(),null,'An obsolete button opened the wrong star');
  await f.until(() => f.doc.getElementById('cu-entry')?.dataset.hip==='65378','Active HIP did not update');
  for(let k=0; k<30; k++) {
    const [name,hip] = entries[k%7];
    assert.equal(f.select(name,'HIP '+hip),card);
  }
  // End on a non-member so an unchanged button cannot pass without a scan.
  f.select('Nonmember','HIP 999999');
  await f.until(() => !f.launch(),'Stale launch button after rapid swaps');
  f.select('Megrez','HIP 59774');
  const next = await f.open(59774);
  next('close').click();
  assert.ok(!f.host());
  f.checkSky();
});

test('Toolbar opens a matched scene once and ignores an obsolete measurement', async t=>{
  const f=await fixture(t);
  f.select('Dubhe','HIP 54061');
  await f.until(f.launch,'Missing entry');
  const prepare=()=>f.message({kind:'cu-prepare'});
  const solution={points:entries.map(([,hip],i)=>({hip,x:350+40*i,y:230+i*10}))};
  const send=frame=>f.message({kind:'cu-result',seq:frame.seq,solution});
  const first=await prepare();
  assert.equal(first.ready,true);
  assert.equal(first.skip.length,1);
  f.w.dispatchEvent(new f.w.Event('resize'));
  await send(first);
  assert(!f.host(),'Stale image opened a viewer');
  const current=await prepare();
  await send(current);
  assert.equal(f.host().dataset.mode,'B');
  assert.equal(f.host().dataset.source,'toolbar');
  assert.equal(f.host().dataset.angle,'62','Reduced motion should skip the flight');
  assert.equal((await prepare()).ready,false);
  const get=id=>f.host().shadowRoot.getElementById(id);
  get('replay').click();assert.equal(f.host().dataset.angle,'62');
  get('close').click();
  assert.ok(!f.host());
  f.checkSky();
});

test('The card reads just one raster, then Earth, rotation, window and replay reuse it',async t=>{
  const f=await fixture(t);
  const sky=f.doc.getElementById('sky');
  sky.id='stel-canvas';
  sky.getBoundingClientRect=()=>new f.w.DOMRect(0,0,1024,680);
  const g=f.backing.get(sky).getContext('2d');
  g.fillStyle='white';
  const raw=JSON.parse(await readFile(new URL('./fixtures/edge.json',import.meta.url))).frames[0].points;
  for(const [,x,y] of raw){
    g.beginPath();g.arc((x-1024)*.6+300,(y-576)*.6+160,4,0,Math.PI*2);g.fill();
  }
  let reads=0,draws=0;
  f.w.OffscreenCanvas=class {
    getContext(){return {
      drawImage(el){assert.equal(el,sky);draws++},
      getImageData(...args){reads++;return g.getImageData(...args)}
    }}
  };
  f.select('Megrez','HIP 59774');await f.until(f.launch,'Missing button');
  f.launch().click();
  await f.until(()=>f.host()?.dataset.renderer,'No matched viewer');
  const host=f.host(),get=id=>host.shadowRoot.getElementById(id);
  assert.equal(host.dataset.source,'sky');
  assert.equal(host.dataset.mode,'B');
  assert.equal(host.dataset.hip,'59774');
  const coords=JSON.parse(host.dataset.origin);
  for(const [i,[,x,y]] of raw.entries()){
    assert.ok(Math.hypot(coords[i][0]-(x-1024)*.6-300,coords[i][1]-(y-576)*.6-160)<.4);
  }
  for(const id of ['earth','side','mode-A','mode-B','replay','close'])get(id).click();
  assert.equal(reads,1);assert.equal(draws,1);assert.ok(!f.host());
  f.launch().click();
  f.w.dispatchEvent(new f.w.Event('wheel'));
  await delay(90);
  assert.ok(!f.host());assert.equal(reads,1);
});

import {figures} from '../src/catalog.js';
const atlasRoot=f=>f.doc.getElementById('cu-atlas')?.shadowRoot;
const ui=(f,id)=>f.host().shadowRoot.getElementById(id);
const change=(f,input,value)=>{
  input.value=value;input.dispatchEvent(new f.w.Event('change',{bubbles:true}));
};
async function launcher(f) {
  f.doc.getElementById('sky').id='stel-canvas';
  f.w.dispatchEvent(new f.w.Event('pageshow'));
  await f.until(()=>f.doc.getElementById('cu-launcher'),'Launcher missing');
  return f.doc.getElementById('cu-launcher').shadowRoot.getElementById('cu-browse');
}

test('All 88 atlas tiles switch the same viewer, at both scales, with no sky reads',async t=>{
  const f=await fixture(t);
  let captures=0;
  f.w.OffscreenCanvas=class {constructor(){captures++}};
  const start=await launcher(f);
  start.click();
  const atlas=()=>atlasRoot(f);
  const tile=id=>atlas().querySelector('[data-id="'+id+'"]');
  assert.equal(atlas().querySelectorAll('.tile').length,88);
  atlas().getElementById('sort').click();
  assert.equal(atlas().querySelector('.tile').dataset.id,'And');
  const thumbnailCount=figures.reduce((n,fig)=>n+tile(fig.id).querySelectorAll('path').length,0);
  assert.equal(thumbnailCount,674);
  let viewer=null;
  for(const [i,figure] of figures.entries()){
    if(i)ui(f,'atlas').click();
    tile(figure.id).click();
    if(!i)viewer=f.host();
    assert.equal(f.host(),viewer);
    assert.equal(viewer.dataset.figure,figure.id);
    assert.equal(viewer.dataset.source,'standard');
    assert.equal(viewer.dataset.mode,'B');
    assert.equal(viewer.dataset.scale,'true');
    assert.equal(viewer.shadowRoot.querySelector('h1').textContent,figure.name);
    assert.equal(ui(f,'star').options.length,figure.stars.length);
    assert.equal(ui(f,'scale').hidden,false);
    ui(f,'earth').click();
    assert.equal(viewer.dataset.angle,'0');
    const text=ui(f,'pair').textContent;
    ui(f,'scale-compressed').click();
    assert.equal(viewer.dataset.scale,'compressed');
    ui(f,'side').click();
    assert.equal(viewer.dataset.angle,'90');
    assert.equal(ui(f,'pair').textContent,text);
    for(const [i,s] of figure.stars.entries()){
      if(s.d!=null)continue;
      change(f,ui(f,'star'),String(i));
      assert.match(ui(f,'legend').textContent,/uncertain depth/);
      assert.equal(ui(f,'star-name').textContent,'Distance unknown');
      assert.doesNotMatch(ui(f,'pair').textContent,/\d|NaN/);
    }
    assert.doesNotMatch(viewer.shadowRoot.textContent,/NaN|undefined/);
  }
  ui(f,'close').click();
  assert.equal(f.host(),null);
  assert.equal(captures,0);
  assert.equal(f.doc.getElementById('cu-launcher').hidden,false);
});

test('Atlas search accepts codes, names, diacritics and HIP numbers. Escape closes one layer at a time',async t=>{
  const f=await fixture(t);
  const start=await launcher(f);
  start.click();
  const input=atlasRoot(f).getElementById('search');
  for(const [query,id] of [['Lyr','Lyr'],['Bootes','Boo'],['Big Dipper','UMa'],['HIP24436','Ori'],['Rigel','Ori'],['unlisted star',undefined],['Cassiopeia','Cas']]){
    input.value=query;input.dispatchEvent(new f.w.Event('input'));
    assert.equal(atlasRoot(f).querySelector('.tile')?.dataset.id,id);
  }
  const key=(el,key)=>el.dispatchEvent(new f.w.KeyboardEvent('keydown',{key,bubbles:true,composed:true,cancelable:true}));
  key(input,'Enter');assert.equal(f.host().dataset.figure,'Cas');
  ui(f,'atlas').click();
  const starSearch=atlasRoot(f).getElementById('search');
  starSearch.value='Betelgeuse';starSearch.dispatchEvent(new f.w.Event('input'));key(starSearch,'Enter');
  assert.equal(f.host().dataset.figure,'Ori');assert.equal(f.host().dataset.hip,'27989');
  ui(f,'atlas').click();key(atlasRoot(f).getElementById('search'),'Escape');
  assert(!atlasRoot(f)&&f.host());
  key(ui(f,'atlas'),'Escape');assert(!f.host());
});

test('Official HIP card routes to Orion, to either shared figure, or to the full Ursa Major without capture',async t=>{
  const f=await fixture(t);
  for(const [name,hip,idx,id] of [['Rigel',24436,0,'Ori'],['Alpheratz',677,0,'And'],['Alpheratz',677,1,'Peg'],['Dubhe',54061,1,'UMa']]){
    f.select(name,'HIP '+hip);
    await f.until(()=>f.doc.getElementById('cu-entry')?.dataset.hip===String(hip),'HIP missing');
    // Unfold buttons may precede a figure's standard entry. Pick by role.
    f.doc.getElementById('cu-entry').shadowRoot.querySelector('button[data-action="view"][data-figure="'+id+'"]').click();
    assert.equal(f.host().dataset.figure,id);assert.equal(f.host().dataset.source,'standard');
    assert.equal(f.host().dataset.hip,String(hip));
    ui(f,'close').click();
  }
  // A figure verified on the live sky offers both entries, in this order.
  f.select('Alpheratz','HIP 677');
  await f.until(()=>f.doc.getElementById('cu-entry')?.dataset.hip==='677','HIP missing');
  assert.deepEqual(Array.from(f.doc.getElementById('cu-entry').shadowRoot.querySelectorAll('button'),b=>b.dataset.action+':'+b.dataset.figure),['unfold:And','view:And','view:Peg']);
  f.select('Rigel','HIP 24436');
  await f.until(()=>f.doc.getElementById('cu-entry')?.dataset.hip==='24436','HIP missing');
  assert.deepEqual(Array.from(f.doc.getElementById('cu-entry').shadowRoot.querySelectorAll('button'),b=>b.dataset.action+':'+b.dataset.figure),['view:Ori']);
  f.select('Triangulum Australe','');
  await f.until(()=>f.launch()?.textContent.includes('Triangulum Australe'),'Name link missing');
  f.launch().click();assert.equal(f.host().dataset.figure,'TrA');
  ui(f,'close').click();f.checkSky();
});

test('Interrupting a standard flight keeps the very first input angle and the Atlas allows a Dipper reference fallback',async t=>{
  const f=await fixture(t);
  f.w.matchMedia=()=>({matches:false});
  const start=await launcher(f);start.click();
  atlasRoot(f).querySelector('[data-id="Ori"]').click();
  assert.equal(f.host().dataset.phase,'opening');
  const angle=ui(f,'angle');
  angle.value='77';angle.dispatchEvent(new f.w.Event('input'));
  assert.equal(f.host().dataset.angle,'77');
  ui(f,'atlas').click();atlasRoot(f).getElementById('dipper').click();
  await f.until(()=>f.host()?.dataset.figure==='BDr','Dipper missing');
  assert.equal(f.host().dataset.source,'reference');
  assert.equal(ui(f,'scale').hidden,true);
  assert.equal(ui(f,'star').options.length,7);
  ui(f,'close').click();
});

// Five Cassiopeia stars drawn from catalog coordinates through a stereographic
// view that is deliberately not centered on the figure.
const casStars=[[8886,28.60,63.67],[6686,21.45,60.24],[4427,14.18,60.72],[3179,10.13,56.54],[746,2.29,59.15]];
function casSky(skip=-1){
  const r=Math.PI/180,c=52*r,roll=.6;
  return casStars.map(([hip,ra,dec],i)=>{
    const a=(ra-24)*r,b=dec*r,k=2/(1+Math.sin(c)*Math.sin(b)+Math.cos(c)*Math.cos(b)*Math.cos(a));
    const x=-k*Math.cos(b)*Math.sin(a),y=-k*(Math.cos(c)*Math.sin(b)-Math.sin(c)*Math.cos(b)*Math.cos(a));
    return i===skip?null:[hip,520+1500*(x*Math.cos(roll)-y*Math.sin(roll)),470+1500*(x*Math.sin(roll)+y*Math.cos(roll))];
  }).filter(Boolean);
}
async function casFixture(t,points){
  const f=await fixture(t);
  const sky=f.doc.getElementById('sky');
  sky.id='stel-canvas';
  sky.getBoundingClientRect=()=>new f.w.DOMRect(0,0,1024,680);
  const g=f.backing.get(sky).getContext('2d');
  g.fillStyle='white';
  for(const [,x,y] of points){g.beginPath();g.arc(x,y,4,0,Math.PI*2);g.fill()}
  const count={reads:0,draws:0};
  f.w.OffscreenCanvas=class {
    getContext(){return {
      drawImage(el){assert.equal(el,sky);count.draws++},
      getImageData(...args){count.reads++;return g.getImageData(...args)}
    }}
  };
  f.select('Schedar','HIP 3179');await f.until(f.launch,'Missing button');
  assert.match(f.launch().textContent,/^Unfold in 3D/);
  return {f,count};
}

test('Cassiopeia card reads one raster, opens on the measured stars and reuses the match',async t=>{
  const points=casSky();
  assert.ok(points.every(([,x,y])=>x>20&&x<1004&&y>20&&y<660),'fixture must fit the canvas');
  const {f,count}=await casFixture(t,points);
  f.launch().click();
  await f.until(()=>f.host()?.dataset.renderer,'No matched viewer');
  const host=f.host(),get=id=>host.shadowRoot.getElementById(id);
  assert.equal(host.dataset.figure,'Cas');
  assert.equal(host.dataset.source,'sky');
  assert.equal(host.dataset.mode,'B');
  assert.equal(host.dataset.hip,'3179');
  assert.match(get('legend').textContent,/^Matched to your sky/);
  get('earth').click();
  const coords=JSON.parse(host.dataset.origin);
  assert.equal(coords.length,5);
  for(const [i,[,x,y]] of points.entries())assert.ok(Math.hypot(coords[i][0]-x,coords[i][1]-y)<.4,'star '+i+' is off its measured center');
  get('mode-A').click();
  assert.match(get('legend').textContent,/^Reframed view/);
  for(const id of ['mode-B','side','replay','earth'])get(id).click();
  assert.equal(host.dataset.source,'sky');
  // Another figure from the atlas must not inherit this measurement.
  get('atlas').click();
  f.doc.getElementById('cu-atlas').shadowRoot.querySelector('[data-id="Lyr"]').click();
  assert.equal(host.dataset.figure,'Lyr');
  assert.equal(host.dataset.source,'standard');
  assert.match(get('legend').textContent,/^Standard 3D/);
  get('close').click();
  assert.equal(count.reads,1);assert.equal(count.draws,1);assert.ok(!f.host());
});

test('Cassiopeia with one star missing opens the labelled standard view and never a measured one',async t=>{
  for(const skip of [0,2,4]){
    const {f,count}=await casFixture(t,casSky(skip));
    f.launch().click();
    await f.until(()=>f.host()?.dataset.renderer,'No fallback viewer');
    const host=f.host(),get=id=>host.shadowRoot.getElementById(id);
    assert.equal(host.dataset.figure,'Cas');
    assert.equal(host.dataset.source,'standard');
    assert.equal(host.dataset.mode,'A');
    assert.match(get('legend').textContent,/Not matched to your sky/);
    for(const id of ['earth','mode-B','replay','earth'])get(id).click();
    assert.equal(host.dataset.origin,undefined);
    assert.equal(host.dataset.source,'standard');
    get('close').click();
    assert.equal(count.reads,1);assert.ok(!f.host());
  }
});

test('Returning to Cassiopeia via the atlas restores neither an old measurement nor a refused match',async t=>{
  for(const skip of [-1,2]){
    const {f,count}=await casFixture(t,casSky(skip));
    f.launch().click();
    await f.until(()=>f.host()?.dataset.renderer,'No Cassiopeia viewer');
    assert.equal(f.host().dataset.source,skip===-1?'sky':'standard');
    assert.equal(ui(f,'retry').hidden,skip===-1);
    for(const id of ['Lyr','Cas']){
      ui(f,'atlas').click();
      atlasRoot(f).querySelector('[data-id="'+id+'"]').click();
      ui(f,'mode-B').click();
      ui(f,'earth').click();
      assert.equal(f.host().dataset.figure,id);
      assert.equal(f.host().dataset.source,'standard');
      assert.equal(f.host().dataset.origin,undefined);
      assert.equal(ui(f,'legend').dataset.state,'standard');
      assert.equal(ui(f,'legend').querySelector('.notice'),null);
      assert.equal(ui(f,'retry').hidden,true);
    }
    ui(f,'close').click();
    assert.equal(count.reads,1);
  }
});

test('A Cassiopeia request is dropped when the card changes or the view moves before the frame',async t=>{
  const {f,count}=await casFixture(t,casSky());
  f.launch().click();
  f.select('Rigel','HIP 24436');
  await delay(120);
  assert.ok(!f.host(),'A stale card opened a viewer');
  f.select('Schedar','HIP 3179');
  await f.until(()=>f.doc.getElementById('cu-entry')?.dataset.hip==='3179','Card did not return');
  f.launch().click();
  f.w.dispatchEvent(new f.w.Event('wheel'));
  await delay(120);
  assert.ok(!f.host(),'A moved view opened a viewer');
  assert.ok(count.reads<=2);
});

test('Try again after a refusal makes exactly one new read and the close button leaves after its return',async t=>{
  const {f,count}=await casFixture(t,casSky(2));
  f.launch().click();
  await f.until(()=>f.host()?.dataset.renderer,'No fallback viewer');
  let get=id=>f.host().shadowRoot.getElementById(id);
  assert.equal(get('retry').hidden,false);
  assert.equal(get('retry').textContent,'Try again');
  get('retry').click();
  assert.ok(!f.host(),'retry must close the refused view first');
  await f.until(()=>f.host()?.dataset.renderer,'No second viewer');
  assert.equal(count.reads,2);
  assert.equal(f.host().dataset.source,'standard');
  assert.equal(f.host().dataset.origin,undefined);
  // With motion allowed the close button fades out before the viewer leaves.
  f.w.matchMedia=()=>({matches:false});
  get('close').click();
  await f.until(()=>!f.host(),'Viewer did not leave after the return');
  assert.equal(count.reads,2);
  // A view opened without a sky request never offers a retry.
  f.doc.getElementById('cu-entry').shadowRoot.querySelector('button[data-action="view"][data-figure="Cas"]').click();
  await f.until(()=>f.host()?.dataset.renderer,'No standard viewer');
  assert.equal(f.host().shadowRoot.getElementById('retry').hidden,true);
  assert.equal(count.reads,2);
});

test('Try again after the card has changed stays open, says why and reads nothing',async t=>{
  const {f,count}=await casFixture(t,casSky(2));
  f.launch().click();
  await f.until(()=>f.host()?.dataset.renderer,'No fallback viewer');
  const get=id=>f.host().shadowRoot.getElementById(id);
  f.select('Rigel','HIP 24436');
  await delay(120);
  get('retry').click();
  assert.ok(f.host(),'The viewer closed for a request that would be dropped');
  assert.equal(get('retry').hidden,true);
  assert.match(get('legend').textContent,/selected object has changed/);
  assert.doesNotMatch(get('legend').textContent,/Matched to your sky/);
  assert.equal(count.reads,1);
});

test('A surprise in the page markup is contained and the extension recovers at the next change',async t=>{
  const {f}=await casFixture(t,casSky());
  const errors=[];f.w.addEventListener('error',e=>errors.push(e.message));
  const real=f.doc.querySelectorAll;
  let thrown=0;
  f.select('Rigel','HIP 24436');
  f.doc.querySelectorAll=()=>{thrown++;throw Error('markup changed')};
  await delay(120);
  assert.ok(thrown>0,'The scan never met the broken page');
  f.doc.querySelectorAll=real;
  f.select('Schedar','HIP 3179');
  await f.until(()=>f.doc.getElementById('cu-entry')?.dataset.hip==='3179','Did not recover');
  assert.deepEqual(errors,[]);
});

// PointerEvent is missing from jsdom 26. Only the fields the viewer reads are supplied.
function pointerOn(f,el,type,x,y){
  const event=new f.w.MouseEvent(type,{clientX:x,clientY:y,bubbles:true,cancelable:true,button:0});
  Object.defineProperties(event,{isPrimary:{value:true},pointerId:{value:7}});
  el.dispatchEvent(event);
}

test('The window opens compact in the lower right, moves, resizes, stays on the page and is remembered',async t=>{
  const f=await fixture(t);
  f.select('Rigel','HIP 24436');
  let get=await f.open(24436);
  const box=()=>{const s=f.host().shadowRoot.querySelector('section').style;return [s.left,s.top,s.width,s.height].map(parseFloat)};
  const corner=name=>f.host().shadowRoot.querySelector('.corner[data-corner="'+name+'"]');
  const drag=(el,from,to)=>{pointerOn(f,el,'pointerdown',...from);pointerOn(f,el,'pointermove',...to);pointerOn(f,el,'pointerup',...to)};
  assert.equal(f.w.innerWidth,1024);assert.equal(f.w.innerHeight,768);
  assert.deepEqual(box(),[572,276,440,400],'Default is 440 by 400, 12 px from the right and above the time control');
  assert.ok(f.host().hasAttribute('data-free'));
  // The fixture's stage is 560 by 340: a small window, so the reduced layout.
  assert.equal(f.host().dataset.layout,'compact');
  assert.equal(get('mode-B').getAttribute('aria-label'),'Immersive');
  drag(get('grab'),[600,290],[400,190]);
  assert.deepEqual(box(),[372,176,440,400],'A move must not change the size');
  drag(corner('nw'),[374,178],[274,128]);
  assert.deepEqual(box(),[272,126,540,450],'The opposite corner stays in place');
  drag(corner('se'),[810,574],[-900,-900]);
  assert.deepEqual(box(),[272,126,320,300],'Minimum size');
  drag(corner('se'),[590,424],[5000,5000]);
  assert.deepEqual(box(),[272,126,740,630],'A corner cannot leave the page');
  drag(get('grab'),[300,140],[-3000,-3000]);
  assert.deepEqual(box(),[12,12,740,630],'The window cannot leave the page');
  drag(corner('se'),[750,640],[462,412]);
  assert.deepEqual(box(),[12,12,452,402]);
  get('mode-B').click();
  assert.equal(f.host().shadowRoot.querySelector('section').style.left,'');
  assert.equal(f.host().hasAttribute('data-free'),false);
  assert.equal(f.host().dataset.layout,'full','Immersive always has the full layout');
  get('mode-A').click();
  assert.equal(f.host().dataset.layout,'compact');
  assert.deepEqual(box(),[12,12,452,402],'Immersive and back keeps the placement');
  get('close').click();
  await f.until(()=>!f.host(),'Viewer did not close');
  get=await f.open(24436);
  assert.deepEqual(box(),[12,12,452,402],'A second opening returns to the chosen place');
  const key=(k,shiftKey=false)=>get('grab').dispatchEvent(new f.w.KeyboardEvent('keydown',{key:k,shiftKey,bubbles:true,cancelable:true}));
  key('ArrowRight');key('ArrowDown');
  assert.deepEqual(box(),[28,28,452,402]);
  key('ArrowRight',true);
  assert.deepEqual(box(),[28,28,468,402]);
  key('Home');
  assert.deepEqual(box(),[572,276,440,400],'Home restores the default');
  // A narrow page docks the window and offers no handles.
  Object.defineProperty(f.w,'innerWidth',{configurable:true,value:600});
  f.w.dispatchEvent(new f.w.Event('resize'));
  assert.equal(f.host().shadowRoot.querySelector('section').style.width,'');
  assert.equal(f.host().hasAttribute('data-free'),false);
  drag(get('grab'),[300,140],[100,100]);
  assert.equal(f.host().shadowRoot.querySelector('section').style.left,'');
  get('close').click();f.checkSky();
});

test('Show in Stellarium asks for the selected star only on its own click and reports the answer',async t=>{
  const f=await fixture(t);
  const asked=[];let answer='1';
  f.doc.addEventListener('cu-show-star',e=>{
    asked.push(e.detail);
    if(answer!=null)f.doc.dispatchEvent(new f.w.CustomEvent('cu-star-shown',{detail:String(e.detail).split(':')[0]+':'+answer}));
  });
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436);
  const pick=i=>{get('star').selectedIndex=i;get('star').dispatchEvent(new f.w.Event('change',{bubbles:true}))};
  assert.equal(get('show').hidden,false);
  pick(3);
  get('angle').value='40';get('angle').dispatchEvent(new f.w.Event('input',{bubbles:true}));
  assert.equal(asked.length,0,'Selecting a star or turning the view never touches the site');
  const hip=f.host().dataset.hip;
  assert.notEqual(hip,'24436');
  get('mode-B').click();
  get('show').click();
  await f.until(()=>get('show').dataset.state==='done','No answer');
  assert.equal(asked.length,1);
  assert.match(asked[0],new RegExp('^[a-z0-9]{1,16}:'+hip+'$'));
  assert.equal(f.host().dataset.mode,'A','The panel is behind an immersive view, so the viewer steps back to a window');
  assert.match(get('show').textContent,/Shown in Stellarium/);
  pick(0);
  assert.equal(get('show').dataset.state,undefined);
  assert.match(get('show').textContent,/^Show in Stellarium/);
  answer='0';get('mode-B').click();get('show').click();
  await f.until(()=>get('show').dataset.state==='failed','No refusal');
  assert.equal(f.host().dataset.mode,'B','A refused request changes nothing else');
  assert.match(get('show').textContent,/Not available/);
  pick(1);answer=null;get('show').click();
  assert.equal(get('show').getAttribute('aria-busy'),'true');
  get('show').click();
  await f.until(()=>get('show').dataset.state==='failed','Silence must be reported as unavailable');
  assert.equal(asked.length,3,'One request per click, none while one is pending');
  assert.equal(get('show').hasAttribute('aria-busy'),false);
  // With no engine answer, the site's own search box is used. It moves the sky.
  const input=f.doc.createElement('input');input.type='text';f.doc.body.append(input);
  const typed=[];
  input.addEventListener('input',()=>{
    typed.push(input.value);f.doc.querySelector('[role="listbox"]')?.remove();
    if(!input.value)return;
    const list=f.doc.createElement('div');list.setAttribute('role','listbox');
    for(const text of [input.value+'9 (Other)',input.value+' (Named)']){
      const option=f.doc.createElement('div');option.setAttribute('role','option');option.textContent=text;
      option.addEventListener('click',()=>typed.push('clicked '+text));list.append(option);
    }
    f.doc.body.append(list);
  });
  pick(2);const third=f.host().dataset.hip;
  get('show').click();
  await f.until(()=>get('show').dataset.state==='moved','Search fallback did not finish');
  assert.deepEqual(typed,['HIP '+third,'clicked HIP '+third+' (Named)'],'Only the exactly matching result is chosen');
  assert.match(get('show').title,/re-centred/);
  assert.equal(asked.length,4);
  get('close').click();f.checkSky();
});

function hostSearch(f){
  const input=f.doc.createElement('input'),edits=[];
  input.type='text';
  input.addEventListener('input',()=>edits.push(input.value));
  f.doc.body.append(input);
  return {input,edits};
}

function bridgeAnswer(f,ok){
  f.doc.addEventListener('cu-show-star',e=>{
    const id=e.detail.split(':')[0];
    f.doc.dispatchEvent(new f.w.CustomEvent('cu-star-shown',{detail:id+(ok?':1':':0')}));
  });
}

test('A pending Show request cannot start a host search after a star change or close',async t=>{
  const f=await fixture(t);
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436),{input,edits}=hostSearch(f);
  let requests=0,focuses=0;
  f.doc.addEventListener('cu-show-star',()=>requests++);
  input.addEventListener('focus',()=>focuses++);
  get('show').click();
  assert.equal(get('show').getAttribute('aria-busy'),'true');
  change(f,get('star'),'0');
  assert.notEqual(f.host().dataset.hip,'24436');
  assert.ok(!get('show').hasAttribute('aria-busy'));
  get('show').click();
  assert.equal(requests,2);
  get('close').click();
  assert.equal(f.host(),null);
  // Neither bridge request receives a reply. Allow both the 800 ms timeout
  // and the following 120 ms host focus delay to elapse.
  await delay(1050);
  assert.equal(focuses,0);
  assert.deepEqual(edits,[]);
});

test('Fallback search leaves existing text and a user edit intact, even when the viewer closes',async t=>{
  const f=await fixture(t);
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436),{input,edits}=hostSearch(f);
  bridgeAnswer(f,false);
  input.value='Jupiter';
  get('show').click();
  await f.until(()=>get('show').dataset.state==='failed','Search did not yield to existing text');
  assert.equal(input.value,'Jupiter');
  assert.deepEqual(edits,[]);

  input.value='';
  get('show').click();
  await f.until(()=>input.value==='HIP 24436','Search never submitted the requested HIP');
  const option=f.doc.createElement('div');
  option.setAttribute('role','option');option.textContent=input.value;
  let clicks=0;option.onclick=()=>clicks++;f.doc.body.append(option);
  input.value='Polaris';
  input.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  await f.until(()=>!get('show').hasAttribute('aria-busy'),'User edit did not end the request');
  assert.equal(f.doc.activeElement,input);
  get('close').click();
  await delay(180);
  assert.equal(clicks,0);
  assert.equal(input.value,'Polaris');
  assert.deepEqual(edits,['HIP 24436','Polaris']);
});

test('Closing during fallback clears the extension’s own search text',async t=>{
  const f=await fixture(t);
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436),{input,edits}=hostSearch(f);
  bridgeAnswer(f,false);
  get('show').click();
  await f.until(()=>input.value==='HIP 24436','Search never submitted the requested HIP');
  get('close').click();
  assert.equal(input.value,'');
  assert.deepEqual(edits,['HIP 24436','']);
});

test('Reduced motion offers an instant angle reset, and compact mode can restore true scale',async t=>{
  const f=await fixture(t);
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436),reset=get('replay'),scale=get('reset-scale');
  assert.equal(reset.textContent,'Reset angle');
  assert.equal(reset.getAttribute('aria-label'),'Reset angle to 48°');
  assert.equal(reset.disabled,true);
  get('side').click();
  assert.equal(reset.disabled,false);
  reset.click();
  assert.equal(f.host().dataset.angle,'48');
  assert.equal(reset.disabled,true);
  assert.equal(scale.hidden,true);
  get('mode-B').click();
  get('scale-compressed').click();
  get('mode-A').click();
  assert.equal(f.host().dataset.layout,'compact');
  assert.equal(f.host().dataset.scale,'compressed');
  assert.equal(scale.hidden,false);
  assert.match(scale.getAttribute('aria-label'),/Restore true scale/);
  scale.focus();scale.click();
  assert.equal(f.host().dataset.scale,'true');
  assert.equal(scale.hidden,true);
  assert.equal(f.host().shadowRoot.activeElement,get('star'));
  get('close').click();
});

test('Unknown distance uses a single metric and announces the uncertainty for both measurements',async t=>{
  const f=await fixture(t);
  f.select('Alnilam','HIP 26311');
  const get=await f.open(26311);
  const status=f.host().shadowRoot.querySelector('.sr-only[role="status"]');
  const partner=get('pair').closest('.metric');
  assert.equal(f.host().dataset.layout,'compact');
  assert.equal(get('star-name').textContent,'Distance unknown');
  assert.equal(partner.hidden,true);
  assert.match(status.textContent,/Alnilam.*Distance and separation unknown.*illustrative/);
  change(f,get('star'),'0');
  assert.equal(partner.hidden,false);
  assert.match(status.textContent,/Alnitak.*light-years from Earth.*Separation from/);
  get('close').click();
});

test('Narrow Show and Back preserve the star, angle and focus while revealing the site card',async t=>{
  const f=await fixture(t);
  Object.defineProperty(f.w,'innerWidth',{configurable:true,value:390});
  f.select('Rigel','HIP 24436');
  const get=await f.open(24436),host=f.host();
  bridgeAnswer(f,true);
  get('mode-B').click();
  get('side').click();
  get('show').click();
  await f.until(()=>host.hasAttribute('data-peek'),'Viewer did not reveal the card');
  assert.equal(host.dataset.mode,'A');
  assert.equal(host.shadowRoot.activeElement,get('resume'));
  assert.match(get('resume').textContent,/Back to Orion in 3D/);
  get('resume').click();
  assert.ok(!host.hasAttribute('data-peek'));
  assert.equal(host.shadowRoot.activeElement,get('show'));
  assert.equal(host.dataset.hip,'24436');
  assert.equal(host.dataset.angle,'90');
  get('close').click();f.checkSky();
});

test('Big Dipper search by click or Enter always opens the standard figure without a capture',async t=>{
  const f=await fixture(t);
  const start=await launcher(f);
  let captures=0;
  f.w.OffscreenCanvas=class {constructor(){captures++}};
  for(const keyboard of [true,false]){
    start.click();
    const atlas=atlasRoot(f),input=atlas.querySelector('#search');
    assert.equal(input.value,'','A fresh viewer does not retain a search');
    input.value='Big Dipper';input.dispatchEvent(new f.w.Event('input'));
    assert.equal(atlas.querySelector('.tile').dataset.id,'UMa');
    assert.match(atlas.getElementById('dipper-note').textContent,/one frame/);
    if(keyboard)input.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    else atlas.querySelector('.tile').click();
    assert.equal(f.host().dataset.source,'standard');
    assert.equal(ui(f,'star').length,18);
    ui(f,'close').click();
  }
  assert.equal(captures,0);
});

test('Atlas discloses a partial star hit, retains the query and remembers sorting and scroll within a viewer',async t=>{
  const f=await fixture(t);
  (await launcher(f)).click();
  const setQuery=value=>{
    const input=atlasRoot(f).getElementById('search');
    input.value=value;input.dispatchEvent(new f.w.Event('input'));
  };
  atlasRoot(f).getElementById('sort').click();
  setQuery('Betel');
  const hit=atlasRoot(f).querySelector('.tile');
  assert.match(hit.getAttribute('aria-label'),/Betelgeuse/);
  hit.click();
  assert.equal(f.host().dataset.hip,'27989');
  ui(f,'atlas').click();
  assert.equal(atlasRoot(f).getElementById('search').value,'Betel');
  setQuery('');
  assert.equal(atlasRoot(f).querySelector('.tile').dataset.id,'And');
  assert.equal(atlasRoot(f).querySelector('[data-hit]'),null);
  atlasRoot(f).querySelector('.scroll').scrollTop=280;
  atlasRoot(f).querySelector('[data-id="Cyg"]').click();
  ui(f,'atlas').click();
  assert.equal(atlasRoot(f).querySelector('.scroll').scrollTop,280);
  assert.equal(atlasRoot(f).querySelector('[aria-current]').dataset.id,'Cyg');
  atlasRoot(f).getElementById('dismiss').click();ui(f,'close').click();
});
