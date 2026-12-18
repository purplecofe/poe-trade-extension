// PoB2 on fengari (Lua 5.3 in pure JS). Run with FENGARICONF={"LUA_COMPAT_FLOATSTRING":true}
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const [buildPath, itemsPath] = process.argv.slice(2).map((p) => path.resolve(p));
const xml = fs.readFileSync(buildPath, 'utf8');
const items = itemsPath ? JSON.parse(fs.readFileSync(itemsPath, 'utf8')) : [];
const prelude = fs.readFileSync(path.join(here, 'prelude53.lua'), 'utf8');
const driver = fs.readFileSync(path.join(here, 'driver.lua'), 'utf8');

const t0 = performance.now();
process.chdir(path.join(here, process.env.ENGINE_DIR || 'engine-53f'));
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
lua.lua_pushjsfunction(L, (L) => {
	const p = to_jsstring(lauxlib.luaL_checkstring(L, 1));
	try { lua.lua_pushstring(L, new Uint8Array(fs.readFileSync(p))); } catch { lua.lua_pushnil(L); }
	return 1;
});
lua.lua_setglobal(L, to_luastring('__readfile'));
// LuaJIT bit library semantics (32-bit signed results), implemented in JS
const num = (L, i) => { const v = lauxlib.luaL_checknumber(L, i); return Number(v); };
const bitFns = {
	band: (a, b) => a & b, bor: (a, b) => a | b, bxor: (a, b) => a ^ b,
};
const bitLib = {};
for (const [k, f] of Object.entries(bitFns)) bitLib[k] = (L) => { const n = lua.lua_gettop(L); let r = num(L, 1) | 0; for (let i = 2; i <= n; i++) r = f(r, num(L, i) | 0); lua.lua_pushnumber(L, r); return 1; };
bitLib.bnot = (L) => { lua.lua_pushnumber(L, ~(num(L, 1) | 0)); return 1; };
bitLib.lshift = (L) => { lua.lua_pushnumber(L, (num(L, 1) | 0) << (num(L, 2) & 31)); return 1; };
bitLib.rshift = (L) => { lua.lua_pushnumber(L, ((num(L, 1) | 0) >>> (num(L, 2) & 31)) | 0); return 1; };
bitLib.arshift = (L) => { lua.lua_pushnumber(L, (num(L, 1) | 0) >> (num(L, 2) & 31)); return 1; };
bitLib.rol = (L) => { const a = num(L, 1) | 0, n = num(L, 2) & 31; lua.lua_pushnumber(L, (a << n) | (a >>> (32 - n))); return 1; };
bitLib.ror = (L) => { const a = num(L, 1) | 0, n = num(L, 2) & 31; lua.lua_pushnumber(L, (a >>> n) | (a << (32 - n))); return 1; };
bitLib.tohex = (L) => { const a = num(L, 1) | 0; lua.lua_pushstring(L, to_luastring((a >>> 0).toString(16).padStart(8, '0'))); return 1; };
bitLib.bswap = (L) => { const a = num(L, 1) | 0; lua.lua_pushnumber(L, ((a & 0xff) << 24) | ((a & 0xff00) << 8) | ((a >>> 8) & 0xff00) | (a >>> 24)); return 1; };
bitLib.tobit = (L) => { lua.lua_pushnumber(L, num(L, 1) | 0); return 1; };
lua.lua_newtable(L);
for (const [k, f] of Object.entries(bitLib)) { lua.lua_pushjsfunction(L, f); lua.lua_setfield(L, -2, to_luastring(k)); }
lua.lua_setglobal(L, to_luastring('__jsbit'));
function setStr(name, s) { lua.lua_pushstring(L, to_luastring(s)); lua.lua_setglobal(L, to_luastring(name)); }
function run(code) {
	if (lauxlib.luaL_loadstring(L, to_luastring(code)) !== 0 || lua.lua_pcall(L, 0, 1, 0) !== 0) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
	const s = lua.lua_tostring(L, -1);
	const out = s ? to_jsstring(s) : '';
	lua.lua_settop(L, 0);
	return out;
}
run(prelude + '\nreturn ""');
setStr('BUILD_XML', xml);
setStr('ITEMS_JSON', JSON.stringify(items));
const res1 = run('ITEM_TEXTS = require("dkjson").decode(ITEMS_JSON)\n' + driver);
const t1 = performance.now();
const res2 = run(driver);
const t2 = performance.now();
const r1 = JSON.parse(res1), r2 = JSON.parse(res2);
console.log(JSON.stringify({ runtime: 'fengari-lua5.3', wallColdMs: t1 - t0, wallWarmMs: t2 - t1, rss: process.memoryUsage().rss, cold: r1, warm: { timing: r2.timing, items: r2.items.map((i) => i.calcMs) } }));
