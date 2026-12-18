// PoB2 on wasmoon (Lua 5.4 compiled to WASM). Usage: node run-wasmoon.mjs build.xml items.json
import { LuaFactory } from 'wasmoon';
import fs from 'node:fs';
import path from 'node:path';
import { transpile } from '../../scripts/pob/pob-dialect.mjs';

const ENGINE = process.env.ENGINE_DIR || 'C:/Users/user/AppData/Local/pob4agents2/engine/PoE2';
const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
const [buildPath, itemsPath] = process.argv.slice(2);
const xml = fs.readFileSync(buildPath, 'utf8');
const items = itemsPath ? JSON.parse(fs.readFileSync(itemsPath, 'utf8')) : [];

function walk(dir, rel = '') {
	const out = [];
	for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
		const r = rel ? `${rel}/${e.name}` : e.name;
		if (e.isDirectory()) {
			if (/^TreeData\/(?!1_0)/.test(r + '/') && r !== 'TreeData') continue;
			out.push(...walk(dir, r));
		} else if (/\.(lua|json|xml)$/.test(e.name)) out.push(r);
	}
	return out;
}

const t0 = performance.now();
const factory = new LuaFactory(process.env.WASM_URI);
const files = walk(ENGINE);
let bytes = 0, dialectFixes = 0;
for (const f of files) {
	let buf = fs.readFileSync(path.join(ENGINE, f));
	if (f.endsWith('.lua')) {
		const src = buf.toString('latin1');
		const { code, stats } = transpile(src);
		if (code !== src) { buf = Buffer.from(code, 'latin1'); dialectFixes += stats.compound + stats.safeNav + stats.continue + stats.lambda; }
	}
	bytes += buf.length;
	await factory.mountFile(f, buf);
}
const tMount = performance.now();
const lua = await factory.createEngine({ injectObjects: false, enableProxy: false, openStandardLibs: true });
const tEngine = performance.now();

const prelude = fs.readFileSync(path.join(here, 'prelude53.lua'), 'utf8');
await lua.doString(prelude);
lua.global.set('BUILD_XML', xml);
lua.global.set('ITEMS_JSON', JSON.stringify(items));
const driver = fs.readFileSync(path.join(here, 'driver.lua'), 'utf8');
const res1 = await lua.doString(`ITEM_TEXTS = require("dkjson").decode(ITEMS_JSON)\n` + driver);
const t1 = performance.now();
const res2 = await lua.doString(driver);
const t2 = performance.now();
const r1 = JSON.parse(res1), r2 = JSON.parse(res2);
const __mod = await factory.getLuaModule(); console.log(JSON.stringify({ wasmMemMB: ((__mod.module.HEAPU8 || (__mod.wasmMemory && new Uint8Array(__mod.wasmMemory.buffer)) || {}).length || (__mod._emscripten_get_heap_size ? __mod._emscripten_get_heap_size() : -1e6)) / 1e6, runtime: "wasmoon-lua5.4", dialectFixes, files: files.length, mountedMB: bytes / 1e6, mountMs: tMount - t0, engineMs: tEngine - tMount, wallColdMs: t1 - t0, wallWarmMs: t2 - t1, rss: process.memoryUsage().rss, cold: r1, warm: { timing: r2.timing, items: r2.items.map((i) => i.calcMs) } }));
