import { POB_ENGINE_TARGET, STORAGE_KEYS } from '../core/protocol.js';
import { decodePobCode, pobBuildId } from '../core/pob-code.js';
import { TRADE_TAB_MATCH_PATTERNS } from '../core/trade-site.js';

const OFFSCREEN_URL = 'offscreen/pob-offscreen.html';
export const POB_STATS_VERSION = 2;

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

// The build summary ({ id, meta, stats }) and its XML live under separate keys, so storage
// change events reaching every trade tab carry only the small summary.
async function storedBuild() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.POB_BUILD);
  return stored[STORAGE_KEYS.POB_BUILD] || null;
}

// Load the stored build into the engine. Idempotent: the engine skips a build it already holds.
async function loadStoredBuild() {
  const stored = await chrome.storage.local.get([STORAGE_KEYS.POB_BUILD, STORAGE_KEYS.POB_XML]);
  const build = stored[STORAGE_KEYS.POB_BUILD];
  if (!build) return { ok: true, build: null };
  const result = await engine('load', { id: build.id, xml: stored[STORAGE_KEYS.POB_XML] });
  if (!result.ok) return { ok: false, error: result.error };
  if (build.statsVersion !== POB_STATS_VERSION || (result.stats && !('CombinedDPS' in (build.stats || {})))) {
    const upgraded = { ...build, meta: result.meta, stats: result.stats, statsVersion: POB_STATS_VERSION };
    await chrome.storage.local.set({ [STORAGE_KEYS.POB_BUILD]: upgraded });
    return { ok: true, build: upgraded };
  }
  return { ok: true, build };
}

export async function setPobBuild(code) {
  let xml;
  try {
    xml = await decodePobCode(code);
  } catch (err) {
    return { ok: false, error: err.message, code: err.code };
  }
  const id = await pobBuildId(xml);
  const result = await engine('load', { id, xml });
  if (!result.ok) {
    // The engine restores the previous build itself; keep storage pointing at it.
    return { ok: false, error: result.error, code: 'POB_REJECTED' };
  }
  const build = { id, meta: result.meta, stats: result.stats, statsVersion: POB_STATS_VERSION };
  await chrome.storage.local.set({ [STORAGE_KEYS.POB_XML]: xml, [STORAGE_KEYS.POB_BUILD]: build });
  return { ok: true, build };
}

export async function clearPobBuild() {
  await chrome.storage.local.remove([STORAGE_KEYS.POB_BUILD, STORAGE_KEYS.POB_XML]);
  if (await hasEngine()) await chrome.offscreen.closeDocument();
  return { ok: true, build: null };
}

// Called when a trade page opens: start the engine and load the build before the first compare.
export const preloadPob = loadStoredBuild;

// Compare against the build the engine already holds; only send the XML again when the
// engine reports it lost the build (fresh offscreen document or rebuilt Lua state).
export async function comparePobItems(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, buildId: null, results: [] };
  const build = await storedBuild();
  if (!build) return { ok: false, error: 'NO_BUILD' };
  let result = await engine('compare', { id: build.id, entries });
  if (result.error === 'BUILD_NOT_LOADED') {
    const state = await loadStoredBuild();
    if (!state.ok) return state;
    result = await engine('compare', { id: build.id, entries });
  }
  return result.ok ? { ok: true, buildId: build.id, results: result.results } : result;
}

// The engine holds ~0.5–0.7 GB, so it only lives while a trade page is open.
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
