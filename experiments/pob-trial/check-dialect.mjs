import { LuaFactory } from 'wasmoon';
import fs from 'node:fs'; import path from 'node:path';
import { transpile } from '../../scripts/pob/pob-dialect.mjs';
const ENGINE=process.env.POB_SRC||'C:/Users/user/AppData/Local/pob4agents2/engine/PoE2';
const files=[];(function w(r){for(const e of fs.readdirSync(path.join(ENGINE,r),{withFileTypes:true})){const p=r?r+'/'+e.name:e.name;if(e.isDirectory()){if(/^TreeData\/(?!1_0)/.test(p+'/'))continue;w(p)}else if(p.endsWith('.lua'))files.push(p)}})('');
const lua=await (new LuaFactory()).createEngine();
const tot={compound:0,safeNav:0,continue:0,lambda:0};let changed=0,bad=[],tms=0;
for(const f of files){if(/^(HeadlessWrapper|Launch|LaunchInstall|UpdateApply|UpdateCheck).lua$/.test(f))continue;const src=fs.readFileSync(path.join(ENGINE,f),'latin1');const t=performance.now();const {code,stats}=transpile(src);tms+=performance.now()-t;
 for(const k in tot)tot[k]+=stats[k]; if(code!==src)changed++;
 await lua.doString('function CHECK(s, n) local f, e = load(s, n) return e or "" end');const err=lua.global.get('CHECK')(code,'='+f);if(err)bad.push(err);}
console.log({files:files.length,changed,tot,transpileMs:tms|0,compileErrors:bad.length});console.log(bad.slice(0,10).join('\n'));
