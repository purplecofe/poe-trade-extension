import { GAMES, POB_ENGINE_TARGET, getStorageKeysForGame } from '../core/protocol.js';
import { decodePobCode, pobBuildId } from '../core/pob-code.js';
import { TRADE_TAB_MATCH_PATTERNS } from '../core/trade-site.js';

const OFFSCREEN_URL = 'offscreen/pob-offscreen.html';
export const POB_STATS_VERSION = 3;

let creating = null;

async function hasEngine() {
  return chrome.offscreen.hasDocument();
}

async function ensureEngine() {
  if (await hasEngine()) return;
  creating ??= chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['WORKERS'],
    justification: 'Runs Path of Building in a worker to compute DPS and EHP changes for trade items.'
  });
  try {
    await creating;
  } finally {
    creating = null;
  }
}

async function engine(op, args) {
  await ensureEngine();
  const result = await chrome.runtime.sendMessage({ target: POB_ENGINE_TARGET, op, args });
  return result || { ok: false, error: 'PoB engine did not respond' };
}

async function storedBuild(game) {
  const keys = getStorageKeysForGame(game);
  const stored = await chrome.storage.local.get(keys.pobBuild);
  return stored[keys.pobBuild] || null;
}

// Load the stored build for `game` into the engine. Idempotent: the engine skips a build it already holds.
async function loadStoredBuild(game) {
  const keys = getStorageKeysForGame(game);
  const stored = await chrome.storage.local.get([keys.pobBuild, keys.pobXml]);
  const build = stored[keys.pobBuild];
  if (!build) return { ok: true, build: null };
  const result = await engine('load', { game, id: build.id, xml: stored[keys.pobXml] });
  if (!result.ok) return { ok: false, error: result.error };
  if (build.statsVersion !== POB_STATS_VERSION || (result.stats && !('CombinedDPS' in (build.stats || {})))) {
    const upgraded = {
      ...build,
      meta: result.meta,
      stats: result.stats,
      warnings: result.warnings || null,
      statsVersion: POB_STATS_VERSION
    };
    await chrome.storage.local.set({ [keys.pobBuild]: upgraded });
    return { ok: true, build: upgraded };
  }
  return { ok: true, build };
}

export async function setPobBuild(code, game) {
  const keys = getStorageKeysForGame(game);
  let xml;
  try {
    xml = await decodePobCode(code, game);
  } catch (err) {
    return { ok: false, error: err.message, code: err.code };
  }
  const id = await pobBuildId(xml);
  const result = await engine('load', { game, id, xml });
  if (!result.ok) {
    return { ok: false, error: result.error, code: 'POB_REJECTED' };
  }
  const build = {
    id,
    game,
    meta: result.meta,
    stats: result.stats,
    warnings: result.warnings || null,
    statsVersion: POB_STATS_VERSION
  };
  await chrome.storage.local.set({ [keys.pobXml]: xml, [keys.pobBuild]: build });
  return { ok: true, build };
}

export async function clearPobBuild(game) {
  const keys = getStorageKeysForGame(game);
  await chrome.storage.local.remove([keys.pobBuild, keys.pobXml]);
  // The other game's build may still need the engine.
  const remaining = await chrome.storage.local.get(GAMES.map((g) => getStorageKeysForGame(g).pobBuild));
  if (Object.keys(remaining).length === 0 && (await hasEngine())) {
    await chrome.offscreen.closeDocument();
  }
  return { ok: true, build: null };
}

// Called when a trade page opens: start the engine for that game and load its build before the first compare.
export const preloadPob = (game) => loadStoredBuild(game);

// Compare against the build the engine already holds; only send the XML again when the
// engine reports it lost the build (fresh offscreen document or switched game engine).
export async function comparePobItems(entries, game) {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, buildId: null, results: [] };
  const build = await storedBuild(game);
  if (!build) return { ok: false, error: 'NO_BUILD' };
  let result = await engine('compare', { game, id: build.id, entries });
  if (result.error === 'BUILD_NOT_LOADED') {
    const state = await loadStoredBuild(game);
    if (!state.ok) return state;
    result = await engine('compare', { game, id: build.id, entries });
  }
  return result.ok ? { ok: true, buildId: build.id, results: result.results } : result;
}

// The engine holds ~300–400 MB, so it only lives while a trade page is open.
async function closeEngineIfNoTradeTabs() {
  if (!(await hasEngine())) return;
  const tabs = await chrome.tabs.query({ url: TRADE_TAB_MATCH_PATTERNS });
  if (tabs.length === 0) await chrome.offscreen.closeDocument();
}

export function watchTradeTabs() {
  chrome.tabs.onRemoved.addListener(() => {
    closeEngineIfNoTradeTabs();
  });
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
    if (changeInfo.status === 'complete') closeEngineIfNoTradeTabs();
  });
}
