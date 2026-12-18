// Native LuaJIT (lua51.dll shipped with PoB2) via koffi FFI. Usage: node run-native.mjs build.xml items.json
import koffi from 'koffi';
import fs from 'node:fs';
import path from 'node:path';

const ENGINE = process.env.ENGINE_DIR || 'C:/Users/user/AppData/Local/pob4agents2/engine/PoE2';
const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
const [buildPath, itemsPath] = process.argv.slice(2);
const xml = fs.readFileSync(buildPath, 'utf8');
const items = itemsPath ? JSON.parse(fs.readFileSync(itemsPath, 'utf8')) : [];

const t0 = performance.now();
process.chdir(ENGINE);
const lib = koffi.load(path.join(ENGINE, 'lua51.dll'));
const L_new = lib.func('void* luaL_newstate()');
const L_open = lib.func('void luaL_openlibs(void*)');
const L_loadstring = lib.func('int luaL_loadstring(void*, const char*)');
const L_pcall = lib.func('int lua_pcall(void*, int, int, int)');
const L_tolstring = lib.func('const char* lua_tolstring(void*, int, _Out_ size_t*)');
const L_settop = lib.func('void lua_settop(void*, int)');
const L_pushlstring = lib.func('void lua_pushlstring(void*, const char*, size_t)');
const L_setfield = lib.func('void lua_setfield(void*, int, const char*)');
const LUA_GLOBALSINDEX = -10002;

const L = L_new();
L_open(L);
function setGlobalString(name, s) {
	const buf = Buffer.from(s, 'utf8');
	L_pushlstring(L, buf, buf.length);
	L_setfield(L, LUA_GLOBALSINDEX, name);
}
function run(code) {
	if (L_loadstring(L, code) !== 0 || L_pcall(L, 0, 1, 0) !== 0) {
		const err = L_tolstring(L, -1, [0]);
		throw new Error(err);
	}
	const out = L_tolstring(L, -1, [0]);
	L_settop(L, 0);
	return out;
}
// package.path so require finds lua/ modules; cpath for lua-utf8.dll
run(`arg = {}; package.path = "lua/?.lua;lua/?/init.lua;" .. package.path; package.cpath = "./?.dll;" .. package.cpath; return ""`);
setGlobalString('BUILD_XML', xml);
setGlobalString('ITEMS_JSON', JSON.stringify(items));
run(`ITEM_TEXTS = (function() local t = {} return t end)() return ""`);
const driver = fs.readFileSync(path.join(here, 'driver.lua'), 'utf8');
const tReady = performance.now();
// decode items via dkjson after wrapper loads: do it inside a prelude
const res1 = run(`package.path = "lua/?.lua;" .. package.path; ITEM_TEXTS = require("dkjson").decode(ITEMS_JSON) ` + driver.replace(/^--.*$/gm, ''));
const t1 = performance.now();
const r1 = JSON.parse(res1);
// second pass with warm state: reload build + items again (measures warm recompute)
const res2 = run(driver.replace(/^--.*$/gm, ''));
const t2 = performance.now();
const r2 = JSON.parse(res2);
console.log(JSON.stringify({ runtime: 'native-luajit', wallColdMs: t1 - t0, wallWarmMs: t2 - t1, ffiSetupMs: tReady - t0, rss: process.memoryUsage().rss, cold: r1, warm: { timing: r2.timing, items: r2.items.map(i => i.calcMs) } }));
