import {readFile,writeFile} from 'node:fs/promises';
import pkg from '../package.json' with {type:'json'};
const bundle=await readFile('extension/content.js','utf8');
const license=await readFile('extension/THREE-LICENSE.txt','utf8');
const credit=await readFile('data/CREDITS.md','utf8');
const template=await readFile('tools/preview.html','utf8');
const sample=JSON.parse(await readFile('tests/fixtures/edge.json','utf8')).frames[0].points;
const page=template.replace('/*SKY*/',JSON.stringify(sample)).replace('/*EXTENSION*/',()=>bundle.replace(/<\/script/gi,'<\\/script')).replace('/*LICENSE*/',()=>license+'\n'+credit);
await writeFile(`Constellation-Unfold-${pkg.version}-Preview.html`,page);
