import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
const result=await build({entryPoints:['server.ts'],format:'esm',bundle:true,platform:'node',target:'node24',
 packages:'external',metafile:true,outfile:'.goldx-worker.mjs'});
writeFileSync('.goldx-inputs.json',JSON.stringify(Object.keys(result.metafile.inputs)));
