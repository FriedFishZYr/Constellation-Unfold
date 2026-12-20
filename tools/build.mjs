import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
import catalog from '../data/western.json' with {type:'json'};
import {stars as dipper} from '../src/stars.js';
import manifest from '../extension/manifest.json' with {type:'json'};
import pkg from '../package.json' with {type:'json'};

if (manifest.version !== pkg.version) throw Error('Extension and package versions must match');

// The catalog on disk retains all the astrometry and its provenance. Only
// ship the fields each entry point uses, without rounding any measurements.
const viewerCatalog = {
  figures: catalog.figures,
  stars: catalog.stars.map(({hip, en, ra, dec, mag, d}) => ({hip, en, ra, dec, mag, d}))
};
const toolbarCatalog = {
  figures: [],
  stars: dipper.map(({hip, ra, dec}) => ({hip, ra, dec}))
};

function bundle(entryPoints, data) {
  return build({
    entryPoints, bundle:true, platform:'browser', format:'iife', outdir:'extension',
    target:'chrome116', minify:true, legalComments:'eof',
    plugins:[{
      name:'runtime-catalog',
      setup(builder) {
        builder.onLoad({filter:/[/\\]western\.json$/}, () => ({
          loader:'json', contents:JSON.stringify(data)
        }));
      }
    }]
  });
}

await Promise.all([
  bundle(['src/content.js','src/bridge.js'], viewerCatalog),
  bundle(['src/worker.js'], toolbarCatalog),
  copyFile('LICENSE','extension/LICENSE.txt'),
  copyFile('node_modules/three/LICENSE','extension/THREE-LICENSE.txt'),
  copyFile('data/CREDITS.md','extension/CREDITS.md'),
  copyFile('PRIVACY.md','extension/PRIVACY.md')
]);
await import('./preview.mjs');
