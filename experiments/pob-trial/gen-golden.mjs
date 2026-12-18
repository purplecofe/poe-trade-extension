// Golden values for tests/pob-engine.test.mjs from PoB2 0.26.0 on its own LuaJIT (lua51.dll).
// Usage: node gen-golden.mjs <repoRoot> <nativeEngineDir>
// Run it from a folder where `koffi` is installed; <nativeEngineDir> is PoB2 0.26.0 src + runtime/lua + its lua51.dll.
import koffi from 'koffi';
import fs from 'node:fs';
import path from 'node:path';
const [repo, engine] = process.argv.slice(2);
const { tradeItemToPobText } = await import('file:///' + path.join(repo, 'src/core/pob-item.js').replace(/\\/g, '/'));
const { cases } = JSON.parse(fs.readFileSync(path.join(repo, 'tests/fixtures/pob-trade-items.json'), 'utf8'));
const driver = fs.readFileSync(path.join(repo, 'src/pob/pob-driver.lua'), 'utf8');
process.chdir(engine);
const lib = koffi.load(path.join(engine, 'lua51.dll'));
const f = (s) => lib.func(s);
const L_new = f('void* luaL_newstate()'), L_open = f('void luaL_openlibs(void*)'), L_load = f('int luaL_loadbuffer(void*, const char*, size_t, const char*)');
const L_pcall = f('int lua_pcall(void*, int, int, int)'), L_tol = f('const char* lua_tolstring(void*, int, _Out_ size_t*)'), L_settop = f('void lua_settop(void*, int)');
const L_push = f('void lua_pushlstring(void*, const char*, size_t)'), L_setfield = f('void lua_setfield(void*, int, const char*)');
const L = L_new(); L_open(L);
const run = (code) => { const b = Buffer.from(code, 'utf8'); if (L_load(L, b, b.length, 'chunk') || L_pcall(L, 0, 1, 0)) throw new Error(L_tol(L, -1, [0])); const o = L_tol(L, -1, [0]); L_settop(L, 0); return o; };
const setArg = (s) => { const b = Buffer.from(s, 'utf8'); L_push(L, b, b.length); L_setfield(L, -10002, '__pob_arg'); };
run('arg = {} package.path = "lua/?.lua;lua/?/init.lua;" .. package.path package.cpath = "./?.dll;" .. package.cpath print = function() end');
run(driver);
run('pob_init()');
const entries = cases.map((c) => ({ id: c.why, text: tradeItemToPobText(c.item) }));
const out = { pobVersion: '0.26.0', runtime: 'PoB2 0.26.0 native LuaJIT (lua51.dll)', builds: {}, itemInfo: {} };
for (const name of ['pob-build-warrior.xml', 'pob-build-duelist-set2.xml']) {
  setArg(fs.readFileSync(path.join(repo, 'tests/fixtures', name), 'utf8'));
  const base = JSON.parse(run('return pob_load(__pob_arg)'));
  setArg(JSON.stringify(entries));
  out.builds[name] = { base, items: JSON.parse(run('return pob_compare(__pob_arg)')) };
}
for (const e of entries) { setArg(e.text); out.itemInfo[e.id] = JSON.parse(run('return pob_item_info(__pob_arg)')); }
fs.writeFileSync(path.join(repo, 'tests/fixtures/pob-engine-golden.json'), JSON.stringify(out, null, 1));
for (const [n, b] of Object.entries(out.builds)) console.log(n, b.base.ok, Math.round(b.base.stats.TotalDPS), Math.round(b.base.stats.TotalEHP), b.items.map((i) => i.ok ? i.slots.length : i.error).join(','));
