import { LuaFactory } from 'wasmoon';

// One resident PoB2 Lua state. `index` and `bundle` come from scripts/pob/build-engine.mjs
// (engine.idx.json, engine.bin); `wasmUri` points at its patched glue.wasm.
export async function createPobRuntime({ wasmUri, index, bundle }) {
  const factory = new LuaFactory(wasmUri);
  for (const [name, offset, length] of index.files) {
    await factory.mountFile(name, bundle.subarray(offset, offset + length));
  }
  const lua = await factory.createEngine({ injectObjects: false, enableProxy: false });
  await lua.doString('dofile("pob-prelude.lua") dofile("pob-driver.lua") pob_init()');

  async function call(fn, arg) {
    lua.global.set('__pob_arg', arg);
    return JSON.parse(await lua.doString(`return ${fn}(__pob_arg)`));
  }

  return {
    pobVersion: index.pobVersion,
    loadBuild: (xml) => call('pob_load', xml),
    compare: (entries) => call('pob_compare', JSON.stringify(entries)),
    itemInfo: (text) => call('pob_item_info', text),
    close: () => lua.global.close()
  };
}
