// node make-engine.mjs <dst> [--float]  : transpiled copy of PoB2 engine (TreeData 1_0 only)
import fs from 'node:fs'; import path from 'node:path'; import { transpile } from '../../scripts/pob/pob-dialect.mjs';
const SRC = process.env.POB_SRC || 'C:/Users/user/AppData/Local/pob4agents2/engine/PoE2';
const [dst, flag] = process.argv.slice(2); const floatLiterals = flag === '--float';
let n = 0, changed = 0;
(function w(r) { for (const e of fs.readdirSync(path.join(SRC, r), { withFileTypes: true })) { const p = r ? r + '/' + e.name : e.name;
	if (e.isDirectory()) { if (p.startsWith('TreeData/') && p !== 'TreeData/1_0' && !p.startsWith('TreeData/1_0/')) continue; w(p); }
	else if (/\.(lua|json|xml|txt)$/.test(p)) { let b = fs.readFileSync(path.join(SRC, p)); if (p.endsWith('.lua')) { const s = b.toString('latin1'); const c = transpile(s, { floatLiterals }).code; if (c !== s) { b = Buffer.from(c, 'latin1'); changed++; } }
		fs.mkdirSync(path.dirname(path.join(dst, p)), { recursive: true }); fs.writeFileSync(path.join(dst, p), b); n++; } } })('');
console.log({ dst, files: n, changed, floatLiterals });
