import { LuaFactory } from 'wasmoon';
const T = () => performance.now();
(async () => {
  try {
    const t0 = T();
    const [idx, blob, prelude, driver, xml, items] = await Promise.all([
      fetch('engine.idx.json').then((r) => r.json()), fetch('engine.bin').then((r) => r.arrayBuffer()),
      fetch('prelude53.lua').then((r) => r.text()), fetch('driver.lua').then((r) => r.text()),
      fetch('build.xml').then((r) => r.text()), fetch('items.json').then((r) => r.text())]);
    const tFetch = T();
    const factory = new LuaFactory(chrome.runtime.getURL('glue.wasm'));
    const u8 = new Uint8Array(blob);
    for (const [name, off, len] of idx) await factory.mountFile(name, u8.subarray(off, off + len));
    const tMount = T();
    const lua = await factory.createEngine({ injectObjects: false, enableProxy: false });
    await lua.doString(prelude);
    lua.global.set('BUILD_XML', xml); lua.global.set('ITEMS_JSON', items);
    const res = JSON.parse(await lua.doString('ITEM_TEXTS = require("dkjson").decode(ITEMS_JSON)\n' + driver));
    const tCold = T();
    const res2 = JSON.parse(await lua.doString(driver));
    const tWarm = T();
    const mem = performance.memory ? { jsHeapUsedMB: performance.memory.usedJSHeapSize / 1e6 } : {};
    chrome.runtime.sendMessage({ type: 'pob-result', result: { fetchMs: tFetch - t0, mountMs: tMount - tFetch, coldMs: tCold - t0, warmMs: tWarm - tCold, timing: res.timing, base: res.base, items: res.items.map((i) => ({ name: i.name, unparsed: i.unparsed.length, calcMs: i.calcMs, compares: i.compares.map((c) => ({ slot: c.slot, out: c.out })) })), warmItemMs: res2.items.map((i) => i.calcMs), mem } });
  } catch (e) { chrome.runtime.sendMessage({ type: 'pob-error', error: String(e && e.stack || e) }); }
})();
