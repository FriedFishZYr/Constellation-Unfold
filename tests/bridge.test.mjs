import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

// The page-world script as shipped. It may select one star and nothing else.
const bridge = await readFile(new URL('../extension/bridge.js', import.meta.url), 'utf8');

function page(engine) {
  const { window: w } = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',
    { url: 'https://stellarium.com/sky/', runScripts: 'outside-only' });
  if (engine) w._stel = engine;
  const heard = [];
  w.document.addEventListener('cu-star-shown', e => heard.push(e.detail));
  w.eval(bridge);
  const ask = detail => w.document.dispatchEvent(new w.CustomEvent('cu-show-star', { detail }));
  return { w, heard, ask };
}
function engine() {
  const calls = [];
  const stel = {
    core: { selection: 'before' },
    resolveObjBySlug(slug) { calls.push(slug); return slug === 'hip-746' ? { slug } : null; },
  };
  for (const name of ['pointAndLock', 'lookAt', 'zoomTo', 'setTime', 'setLocation']) stel[name] = () => calls.push(name);
  return { stel, calls };
}

test('The bridge selects a star by HIP number and never moves the camera', () => {
  const { stel, calls } = engine(), p = page(stel);
  p.ask('ab12:746');
  assert.deepEqual(p.heard, ['ab12:1']);
  assert.deepEqual(stel.core.selection, { slug: 'hip-746' });
  assert.deepEqual(calls, ['hip-746'], 'Only the lookup may be called');
  p.w.close();
});

test('An unknown star, a missing engine and a throwing engine are reported, not guessed', () => {
  const { stel, calls } = engine(), p = page(stel);
  p.ask('q:999999');
  assert.deepEqual(p.heard, ['q:0']);
  assert.equal(stel.core.selection, 'before');
  assert.deepEqual(calls, ['hip-999999']);
  p.w.close();
  const none = page(null);
  none.ask('q:746');
  assert.deepEqual(none.heard, ['q:0']);
  none.w.close();
  const broken = page({ core: {}, resolveObjBySlug() { throw Error('changed'); } });
  broken.ask('q:746');
  assert.deepEqual(broken.heard, ['q:0']);
  broken.w.close();
});

test('Anything that is not "<id>:<digits>" is ignored without touching the engine', () => {
  const { stel, calls } = engine(), p = page(stel);
  for (const bad of ['q:74x', 'Q:746', ':746', 'q:', 'q:1234567', 'q:746:1', { id: 'q', hip: 746 }, null, 'q:hip-746', 'q: 746']) p.ask(bad);
  assert.deepEqual(p.heard, []);
  assert.deepEqual(calls, []);
  assert.equal(stel.core.selection, 'before');
  p.w.close();
});

test('The engine is also found through the Vue application when the global is absent', () => {
  const { stel } = engine(), p = page(null);
  p.w.document.getElementById('app').__vue_app__ = { config: { globalProperties: { $stel: stel } } };
  p.ask('z9:746');
  assert.deepEqual(p.heard, ['z9:1']);
  assert.deepEqual(stel.core.selection, { slug: 'hip-746' });
  p.w.close();
});
