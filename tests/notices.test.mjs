import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import pkg from '../package.json' with {type:'json'};

test('the extension and standalone preview include both licenses and the catalog credits',async()=>{
  const preview=await readFile(`Constellation-Unfold-${pkg.version}-Preview.html`,'utf8');
  for(const [source,name] of [
    ['LICENSE','LICENSE.txt'],
    ['node_modules/three/LICENSE','THREE-LICENSE.txt'],
    ['data/CREDITS.md','CREDITS.md']
  ]){
    const notice=await readFile(source,'utf8');
    assert.ok(notice.trim(),source);
    assert.equal(await readFile('extension/'+name,'utf8'),notice);
    assert.ok(preview.includes(notice),`Preview is missing ${name}`);
  }
  assert.equal(await readFile('extension/PRIVACY.md','utf8'),await readFile('PRIVACY.md','utf8'));
});
