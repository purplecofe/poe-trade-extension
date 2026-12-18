// Interleaved bakeoff: for each build, run each runtime once over the same item corpus.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const builds = fs.readdirSync('builds').filter((f) => f.endsWith('.xml')).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
const itemsFile = process.argv[2] || 'corpus-items.json';
const runtimes = (process.env.RUNTIMES || 'native,wasmfix').split(',');
const cmd = {
	native: ['run-native.mjs', {}],
	wasmfix: ['run-wasmoon.mjs', { ENGINE_DIR: process.cwd() + '/engine-53f', WASM_URI: process.cwd() + '/glue-floatstring.wasm' }],
	wasmfix026: ['run-wasmoon.mjs', { ENGINE_DIR: process.cwd() + '/engine-026f', WASM_URI: process.cwd() + '/glue-floatstring.wasm' }],
	native026: ['run-native.mjs', { ENGINE_DIR: 'C:/Users/user/AppData/Local/Temp/claude/s/034117387946/scratchpad/pob026' }],
	wasi026: ['run-wasi.mjs', { ENGINE_DIR: process.cwd() + '/engine-026f' }],
	wasi: ['run-wasi.mjs', { ENGINE_DIR: process.cwd() + '/engine-53f' }],
	fengari: ['run-fengari.mjs', { FENGARICONF: '{"LUA_COMPAT_FLOATSTRING":true}' }],
};
const RUNS = process.env.RUNS_DIR || 'runs';
fs.mkdirSync(RUNS, { recursive: true });
for (const [bi, b] of builds.entries()) {
	const order = bi % 2 ? [...runtimes].reverse() : runtimes;
	for (const rt of order) {
		const out = `${RUNS}/${rt}-${b.replace('.xml', '')}.json`;
		if (fs.existsSync(out)) continue;
		const [script, env] = cmd[rt];
		const t = Date.now();
		try {
			const txt = execFileSync('node', ['--max-old-space-size=4096', script, `builds/${b}`, itemsFile], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 30, timeout: 1800000 }).toString();
			{ const i = Math.max(txt.indexOf('{"runtime'), txt.indexOf('{"wasmMemMB')); fs.writeFileSync(out, txt.slice(i).split('\n')[0]); }
			console.log(rt, b, 'ok', Date.now() - t, 'ms');
		} catch (e) { console.log(rt, b, 'FAIL', String(e.stderr || e).slice(-300)); }
	}
}
console.log('done');
