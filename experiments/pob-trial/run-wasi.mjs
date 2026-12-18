// PoB2 on our own Lua 5.4.7 WASI build (no float mark). Usage: ENGINE_DIR=... node run-wasi.mjs build.xml items.json
import { WASI } from 'node:wasi';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
const ENGINE = process.env.ENGINE_DIR;
const WASM = process.env.WASM || path.join(here, '../build-wasi/lua-pob.wasm');
const [buildPath, itemsPath] = process.argv.slice(2);
const xml = fs.readFileSync(buildPath, 'utf8');
const items = itemsPath ? fs.readFileSync(itemsPath, 'utf8') : '[]';
const prelude = fs.readFileSync(path.join(here, 'prelude53.lua'), 'utf8');
const driver = fs.readFileSync(path.join(here, 'driver.lua'), 'utf8');

const t0 = performance.now();
const wasi = new WASI({ version: 'preview1', preopens: { '/': ENGINE }, returnOnExit: true });
const { instance } = await WebAssembly.instantiate(fs.readFileSync(WASM), { wasi_snapshot_preview1: wasi.wasiImport });

// _start runs main(); call it once to init libc, then use exports
wasi.initialize(instance);
const ex = instance.exports;
const mem = () => new Uint8Array(ex.memory.buffer);
const enc = new TextEncoder(), dec = new TextDecoder('latin1');
function cstr(s, nul = true) { const b = typeof s === 'string' ? enc.encode(s) : s; const p = ex.host_alloc(b.length + 1); mem().set(b, p); mem()[p + b.length] = 0; return [p, b.length]; }
const L = ex.host_new();
function setStr(name, s) { const [np] = cstr(name); const [sp, sl] = cstr(s); ex.host_setstr(L, np, sp, sl); ex.host_free(np); ex.host_free(sp); }
function run(code) {
	const [p, n] = cstr(code); const st = ex.host_run(L, p, n); ex.host_free(p);
	const out = Buffer.from(ex.memory.buffer, ex.host_result_ptr(), ex.host_result_len()).toString('utf8');
	if (st !== 0) throw new Error(out);
	return out;
}
run(prelude + '\n' + (process.env.PRELUDE_EXTRA || '') + '\nreturn ""');
setStr('BUILD_XML', xml);
setStr('ITEMS_JSON', items);
const res1 = run('ITEM_TEXTS = require("dkjson").decode(ITEMS_JSON)\n' + driver);
const t1 = performance.now();
const res2 = run(driver);
const t2 = performance.now();
const r1 = JSON.parse(res1), r2 = JSON.parse(res2);
console.log(JSON.stringify({ runtime: 'wasi-lua5.4.7-nofloatmark', wallColdMs: t1 - t0, wallWarmMs: t2 - t1, rss: process.memoryUsage().rss, wasmMemMB: ex.memory.buffer.byteLength / 1e6, luaPeakMB: ex.host_peak() / 1e6, bigPeakMB: ex.host_bigpeak() / 1e6, cold: r1, warm: { timing: r2.timing, items: r2.items.map((i) => i.calcMs) } }));
