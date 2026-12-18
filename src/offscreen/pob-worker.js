import { createPobRuntime } from '../pob/pob-runtime.js';

// Holds the one PoB Lua state. Lua is single-threaded, so every op runs in arrival order.
let runtimePromise = null;
let loaded = null; // { id, result } of the build the Lua state currently holds
let lastGood = null; // { id, xml } to restore after the state has to be rebuilt
let queue = Promise.resolve();

let filesPromise = null; // engine files, kept so a rebuilt Lua state does not fetch 38 MB again

async function fetchEngineFiles() {
  const [indexRes, bundleRes] = await Promise.all([fetch('/pob/engine.idx.json'), fetch('/pob/engine.bin')]);
  if (!indexRes.ok || !bundleRes.ok) throw new Error('PoB engine files are missing from the extension');
  return { index: await indexRes.json(), bundle: new Uint8Array(await bundleRes.arrayBuffer()) };
}

async function startRuntime() {
  filesPromise ??= fetchEngineFiles().catch((err) => {
    filesPromise = null;
    throw err;
  });
  const { index, bundle } = await filesPromise;
  return createPobRuntime({ wasmUri: '/pob/glue.wasm', index, bundle });
}

async function runtime() {
  runtimePromise ??= startRuntime();
  try {
    return await runtimePromise;
  } catch (err) {
    runtimePromise = null; // let the next request retry instead of failing forever
    throw err;
  }
}

async function restart() {
  const old = runtimePromise;
  runtimePromise = null;
  loaded = null;
  (await old)?.close();
  if (!lastGood) return;
  const result = await (await runtime()).loadBuild(lastGood.xml);
  if (result.ok) loaded = { id: lastGood.id, result };
}

const ops = {
  async warm() {
    await runtime();
    return { ok: true };
  },

  async load({ id, xml }) {
    if (loaded?.id === id) return loaded.result;
    const result = await (await runtime()).loadBuild(xml);
    if (result.ok) {
      loaded = { id, result };
      lastGood = { id, xml };
    } else if (result.restart) {
      await restart();
    }
    return result;
  },

  async compare({ id, entries }) {
    if (loaded?.id !== id) return { ok: false, error: 'BUILD_NOT_LOADED' };
    return { ok: true, results: await (await runtime()).compare(entries) };
  }
};

self.addEventListener('message', (event) => {
  const { reqId, op, args } = event.data;
  const previous = queue;
  queue = (async () => {
    await previous;
    let result;
    try {
      result = ops[op] ? await ops[op](args || {}) : { ok: false, error: `Unknown op ${op}` };
    } catch (err) {
      result = { ok: false, error: err?.message || String(err) };
    }
    self.postMessage({ reqId, result });
  })();
});
