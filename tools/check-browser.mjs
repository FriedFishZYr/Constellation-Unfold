// Optional browser regression check. A temporary Chromium profile loads the
// unpacked extension. All page requests are intercepted before navigation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const url='https://stellarium.com/sky/';
const extension=resolve('extension');
const data=JSON.parse(await readFile('data/western.json','utf8'));
const sample=JSON.parse(await readFile('tests/fixtures/edge.json','utf8')).frames[0].points;
const preview=await readFile('tools/preview.html','utf8');
// Use the mock sky without the standalone demo's injected script or its
// simulated bridge. The real extension must supply both scripts.
const mock=preview.split('// Stand-in for the site')[0].replace('/*SKY*/',JSON.stringify(sample))+
  'window._stel={resolveObjBySlug(slug){return {slug}},core:{}};</script></body></html>';
assert.ok(!mock.includes('/*EXTENSION*/'),'Check the preview fixture boundary');
const context=await chromium.launchPersistentContext('',{
  channel:'chromium', headless:true, reducedMotion:'reduce',
  viewport:{width:1440,height:900}, deviceScaleFactor:2,
  args:['--disable-extensions-except='+extension,'--load-extension='+extension]
});
try {
  await context.route('**/*',route=>route.request().url()===url?
    route.fulfill({status:200,contentType:'text/html',body:mock}):route.abort());
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  const el=selector=>page.locator(selector);
  const click=selector=>el(selector).click();
  const viewer=el('#unfold-viewer');
  await page.goto(url);
  await click('#cu-browse');
  assert.equal(await el('.tile').count(),88);
  await el('#search').fill('betel');
  await page.keyboard.press('Enter');
  assert.equal(await viewer.getAttribute('data-hip'),'27989');
  await click('#show');
  await el('#show[data-state="done"]').waitFor();
  assert.equal(await page.evaluate(()=>window._stel.core.selection.slug),'hip-27989');
  await page.keyboard.press('Escape');
  await click('button[data-action="unfold"]');
  await el('#unfold-viewer[data-source="sky"]').waitFor();
  await click('#earth');
  assert.equal(JSON.parse(await viewer.getAttribute('data-origin')).length,7);

  const unknown=data.stars.filter(star=>star.d===null).map(star=>star.hip);
  for(const [width,height] of [[1440,900],[390,844],[320,568]]){
    await page.setViewportSize({width,height});
    for(const mode of ['B','A']){
      await click('#mode-'+mode);
      const failures=await viewer.evaluate((host,hips)=>{
        const root=host.shadowRoot;
        return hips.filter(hip=>{
          root.getElementById('atlas').click();
          const atlas=document.getElementById('cu-atlas').shadowRoot;
          const input=atlas.getElementById('search');
          input.value='HIP '+hip;
          input.dispatchEvent(new Event('input'));
          atlas.querySelector('.tile').click();
          const value=root.getElementById('star-name');
          const show=root.getElementById('show').getBoundingClientRect();
          const overflows=selector=>{
            const item=root.querySelector(selector);
            return item.scrollWidth>item.clientWidth+1;
          };
          return host.dataset.hip!==String(hip)||value.textContent!=='Distance unknown'||
            value.getBoundingClientRect().right>show.left||show.right>innerWidth||
            !root.getElementById('pair').closest('.metric').hidden||
            ['#star-name','#legend','header','.track'].some(overflows);
        });
      },unknown);
      assert.deepEqual(failures,[],'Clipped or incorrect uncertainty at '+width+' in '+mode);
    }
    await click('#mode-B');
  }
  await click('#show');
  await el('#resume').waitFor();
  const bar=await el('#unfold-viewer section').boundingBox(),card=await el('.object-card').boundingBox();
  assert.ok(bar.y+bar.height<=card.y,'Return bar obscures the object card');
  await click('#resume');
  await page.keyboard.press('Escape');
  await el('#cu-browse').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed unpacked extension, atlas, page bridge, sky match and responsive distance checks.');
} finally {
  await context.close();
}
