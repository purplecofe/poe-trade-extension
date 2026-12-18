import fs from 'node:fs';
const txt=fs.readFileSync(process.argv[2],'utf8');const r=JSON.parse(txt.slice(txt.indexOf('{"runtime')).split('\n')[0]);
const b=r.cold.base;console.log(r.runtime,'cold',r.wallColdMs|0,'ms warm',r.wallWarmMs|0,'ms rss',(r.rss/1e6)|0,'MB',JSON.stringify(r.cold.timing));
console.log('base DPS',b.CombinedDPS|0,'EHP',b.TotalEHP|0,'Life',b.Life,'ES',b.EnergyShield);
for(const i of r.cold.items){console.log('-',i.name,i.base,i.error||'',`unparsed ${i.unparsed?.length}/${i.modLines}`,i.unparsed?.join(' | ')||'',`calc ${i.calcMs?.toFixed(1)}ms`);for(const c of i.compares||[])console.log('   ',c.slot,'←',c.replacing,'ΔDPS',((c.out.CombinedDPS/b.CombinedDPS-1)*100).toFixed(2)+'%','ΔEHP',((c.out.TotalEHP/b.TotalEHP-1)*100).toFixed(2)+'%','ΔLife',c.out.Life-b.Life)}
