import { createPobRuntime } from '../pob/pob-runtime.js';

// Holds ONE active PoB Lua state at a time ('poe1' or 'poe2') to stay inside MV3 single-offscreen memory budget.
const ENGINE_DIRS = { poe2: '/pob', poe1: '/pob-poe1' };

let activeGame = null;
let runtimePromise = null;
let loaded = null; // { id, result }
let lastGood = null; // { id, xml }
let filesPromise = null; // kept only for activeGame so switching games frees the previous bundle
let queue = Promise.resolve();

async function fetchEngineFiles(game) {
  const dir = ENGINE_DIRS[game];
  const [indexRes, bundleRes] = await Promise.all([fetch(`${dir}/engine.idx.json`), fetch(`${dir}/engine.bin`)]);
  if (!indexRes.ok || !bundleRes.ok) {
    throw new Error(`PoB (${game}) engine files are missing from the extension`);
  }
  return { index: await indexRes.json(), bundle: new Uint8Array(await bundleRes.arrayBuffer()) };
}

async function closeRuntime() {
  const old = runtimePromise;
  runtimePromise = null;
  loaded = null;
  try {
    (await old)?.close();
  } catch {
    // Ignore close error on already-failed state
  }
}

async function ensureGame(game) {
  if (activeGame && activeGame !== game) {
    await closeRuntime();
    filesPromise = null;
    lastGood = null;
  }
  activeGame = game;
}

async function startRuntime(game) {
  filesPromise ??= fetchEngineFiles(game);
  const { index, bundle } = await filesPromise;
  return createPobRuntime({ wasmUri: `${ENGINE_DIRS[game]}/glue.wasm`, index, bundle });
}

async function runtime(game) {
  await ensureGame(game);
  runtimePromise ??= startRuntime(game);
  try {
    return await runtimePromise;
  } catch (err) {
    runtimePromise = null;
    filesPromise = null;
    throw err;
  }
}

// Replace a broken Lua state with a fresh one holding the last build that loaded.
async function restart(game) {
  await closeRuntime();
  if (!lastGood) return;
  const { id, xml } = lastGood;
  const result = await (await runtime(game)).loadBuild(xml);
  if (result.ok) loaded = { id, result };
}

// Build ids hash the XML, whose root element differs per game, so an id alone also identifies the game.
const ops = {
  async load({ game, id, xml }) {
    if (loaded?.id === id) return loaded.result;
    const result = await (await runtime(game)).loadBuild(xml);
    if (result.ok) {
      loaded = { id, result };
      lastGood = { id, xml };
    } else if (result.restart) {
      await restart(game);
    }
    return result;
  },

  async compare({ game, id, entries }) {
    if (loaded?.id !== id) {
      return { ok: false, error: 'BUILD_NOT_LOADED' };
    }
    return { ok: true, results: await (await runtime(game)).compare(entries) };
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
