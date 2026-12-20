import {readFile,writeFile} from 'node:fs/promises';
import pkg from '../package.json' with {type:'json'};
const bundle=await readFile('extension/content.js','utf8');
const notices=await Promise.all(['extension/LICENSE.txt','extension/THREE-LICENSE.txt','extension/CREDITS.md']
  .map(path=>readFile(path,'utf8')));
const template=await readFile('tools/preview.html','utf8');
const sample=JSON.parse(await readFile('tests/fixtures/edge.json','utf8')).frames[0].points;
const page=template.replace('/*SKY*/',JSON.stringify(sample)).replace('/*EXTENSION*/',()=>bundle.replace(/<\/script/gi,'<\\/script')).replace('/*LICENSE*/',()=>notices.join('\n'));
await writeFile(`Constellation-Unfold-${pkg.version}-Preview.html`,page);
