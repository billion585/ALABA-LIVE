// Run with node --import tsx strategy-review.mjs [shadow archive]
import {readFileSync} from 'node:fs';
import {challenger,walk} from './src/engine/flight.ts';
const rows=JSON.parse(readFileSync(process.argv[2]??'.paper-3000.json.shadow.json','utf8'))
  .filter(p=>p.path.length>1 && challenger(p,.25)!=null);
console.log('Research paths only. Skips count as zero. No broker trades.',walk(rows));
for(const [name,score] of Object.entries({
  immediate:p=>p.result,
  narrow:p=>challenger(p,.25),
  wide:p=>challenger(p,.5),
  costConfirmed:p=>challenger(p,.5,true)
})){
  const r=rows.map(score);
  console.log(name,{paths:r.length,positive:r.filter(x=>x>0).length,negative:r.filter(x=>x<0).length,
    zeroOrSkipped:r.filter(x=>x===0).length,netR:r.reduce((a,b)=>a+b,0)});
}
