import {
  DEFAULT_SETTINGS,
  GAMES,
  POB_ENGINE_TARGET,
  RATES_TTL_MS,
  RUNTIME_TYPES,
  STORAGE_KEYS,
  getStorageKeysForGame,
  normalizeDisplayMode,
  normalizeGame
} from '../core/protocol.js';
import {
  isRateLimited,
  normalizeLeagueName,
  parsePoeNinjaOverview,
  parseRetryAfterMs
} from '../core/currency.js';
import {
  createDefaultBookmarksState,
  isBrokenHistoryTitle,
  recordHistory,
  repairBookmarksState,
  repairHistoryEntry,
  repairHistoryList
} from '../core/bookmarks-history.js';
import {
  UI_LABEL_OVERRIDES,
  buildStaticDictionary,
  buildStatsDictionary,
  extractFilterUiPairs
} from '../core/filters-dict.js';
import {
  clearPobBuild,
  comparePobItems,
  preloadPob,
  setPobBuild,
  watchTradeTabs
} from './pob-service.js';

const CLEANUP_ALARM_NAME = 'poe2zh-cleanup-rates';
const GAME_SOURCES = {
  poe2: {
    dictPath: 'data/dictionary.json',
    tradeApiPath: 'api/trade2',
    ninjaBase: 'https://poe.ninja/poe2/api/economy/exchange/current/overview',
    // PoE2 uses "HC <League>" on poe.ninja; PoE1 uses "Hardcore <League>" (HC returns 404).
    ninjaHardcoreAlias: 'HC '
  },
  poe1: {
    dictPath: 'data/dictionary-poe1.json',
    tradeApiPath: 'api/trade',
    ninjaBase: 'https://poe.ninja/poe1/api/economy/exchange/current/overview',
    ninjaHardcoreAlias: null
  }
};

// Bundled dictionaries stay in Service Worker memory only (never duplicated into chrome.storage.local's 10 MB quota).
// Holds the in-flight promises, so concurrent callers share one fetch and parse.
const bundledDictCache = new Map();
const historyLocks = new Map();

async function withHistoryLock(game, fn) {
  const prev = historyLocks.get(game);
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  historyLocks.set(game, next);
  if (prev) await prev;
  try {
    return await fn();
  } finally {
    if (historyLocks.get(game) === next) historyLocks.delete(game);
    release();
  }
}

async function fetchBundledDictionary(game) {
  const res = await fetch(chrome.runtime.getURL(GAME_SOURCES[game].dictPath));
  if (!res.ok) {
    throw new Error(`Failed to load bundled dictionary (${game}): HTTP ${res.status}`);
  }
  return res.json();
}

function loadBundledDictionary(game) {
  if (!bundledDictCache.has(game)) {
    const promise = fetchBundledDictionary(game).catch((err) => {
      bundledDictCache.delete(game);
      throw err;
    });
    bundledDictCache.set(game, promise);
  }
  return bundledDictCache.get(game);
}

function diffOverlayEntries(baseMap, updatedMap) {
  const delta = {};
  for (const [k, v] of Object.entries(updatedMap || {})) {
    const baseVal = baseMap?.[k];
    if (JSON.stringify(baseVal) !== JSON.stringify(v)) {
      delta[k] = v;
    }
  }
  return delta;
}

// An overlay only applies to the bundled dictionary it was diffed against.
// `bundled` may be the dictionary itself or its BUNDLED_DICT_INFO entry.
function overlayApplies(bundled, overlay) {
  return Boolean(overlay) && overlay.bundledBuildId === bundled.bundledBuildId;
}

function effectiveDictVersion(bundled, overlay) {
  return overlayApplies(bundled, overlay) && overlay.version > bundled.version ? overlay.version : bundled.version;
}

function mergeOverlayIntoBundled(bundled, overlay) {
  if (!overlayApplies(bundled, overlay)) return bundled;
  return {
    ...bundled,
    version: effectiveDictVersion(bundled, overlay),
    stats: { ...bundled.stats, ...overlay.stats },
    static: { ...bundled.static, ...overlay.static },
    ui: { ...bundled.ui, ...overlay.ui, ...UI_LABEL_OVERRIDES }
  };
}

// One-time migration: reclaim ~1.5 MB by moving any user-refreshed diff out of legacy `poe2zh_dict` and deleting the full copy.
async function migrateLegacyFullDict() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.DICTIONARY);
  const legacy = stored[STORAGE_KEYS.DICTIONARY];
  if (!legacy) return;
  try {
    const bundled = await loadBundledDictionary('poe2');
    if (legacy.version && legacy.version > bundled.version) {
      const overlay = {
        version: legacy.version,
        bundledBuildId: bundled.bundledBuildId,
        stats: diffOverlayEntries(bundled.stats, legacy.stats),
        static: diffOverlayEntries(bundled.static, legacy.static),
        ui: diffOverlayEntries(bundled.ui, legacy.ui)
      };
      await chrome.storage.local.set({ [STORAGE_KEYS.DICTIONARY_OVERLAY_POE2]: overlay });
    }
  } catch {
    // Best effort; still drop legacy full copy so storage quota stays healthy
  }
  await chrome.storage.local.remove(STORAGE_KEYS.DICTIONARY);
}

async function getDictionary(game) {
  const { dictOverlay } = getStorageKeysForGame(game);
  const [bundled, stored] = await Promise.all([
    loadBundledDictionary(game),
    chrome.storage.local.get(dictOverlay)
  ]);
  return mergeOverlayIntoBundled(bundled, stored[dictOverlay]);
}

// BUNDLED_DICT_INFO is injected by scripts/build.mjs so showing the version never parses a multi-MB dictionary.
async function getDictionaryVersion(game) {
  const { dictOverlay } = getStorageKeysForGame(game);
  const stored = await chrome.storage.local.get(dictOverlay);
  return effectiveDictVersion(BUNDLED_DICT_INFO[game], stored[dictOverlay]);
}

async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const merged = { ...DEFAULT_SETTINGS, ...(stored[STORAGE_KEYS.SETTINGS] || {}) };
  return { ...merged, displayMode: normalizeDisplayMode(merged.displayMode) };
}

async function getBookmarks(game) {
  const keys = getStorageKeysForGame(game);
  const stored = await chrome.storage.local.get(keys.bookmarks);
  return stored[keys.bookmarks]?.folders
    ? stored[keys.bookmarks]
    : createDefaultBookmarksState();
}

async function getHistory(game) {
  const keys = getStorageKeysForGame(game);
  const stored = await chrome.storage.local.get(keys.history);
  return Array.isArray(stored[keys.history]) ? stored[keys.history] : [];
}

async function getCurrencyRates(league, forceRefresh, game) {
  const { ninjaBase, ninjaHardcoreAlias } = GAME_SOURCES[game];
  const keys = getStorageKeysForGame(game);
  const cleanLeague = normalizeLeagueName(league);
  if (!cleanLeague) {
    return { status: 'error', error: '未指定有效賽季', league: '' };
  }

  const now = Date.now();
  const stored = await chrome.storage.local.get([keys.rates, STORAGE_KEYS.BACKOFF]);
  const ratesMap = stored[keys.rates] || {};
  const backoffMap = stored[STORAGE_KEYS.BACKOFF] || {};
  const cached = ratesMap[cleanLeague] || null;

  if (!forceRefresh && cached && now - cached.fetchedAt < RATES_TTL_MS && cached.status !== 'error') {
    return cached;
  }

  const rateLimitedResult = (retryAfterUntil) => ({
    ...(cached || { league: cleanLeague, ratesToPrimary: {}, fetchedAt: now }),
    status: 'rate_limited',
    stale: Boolean(cached),
    retryAfterUntil
  });

  const backoffKey = `poeNinja_${game}`;
  const recordBackoff = async (res) => {
    const retryAfterUntil = parseRetryAfterMs(res.headers.get('Retry-After'), now);
    await chrome.storage.local.set({
      [STORAGE_KEYS.BACKOFF]: { ...backoffMap, [backoffKey]: { retryAfterUntil } }
    });
    return rateLimitedResult(retryAfterUntil);
  };

  const ninjaBackoff = backoffMap[backoffKey] || null;
  if (isRateLimited(ninjaBackoff, now)) {
    return rateLimitedResult(ninjaBackoff.retryAfterUntil);
  }

  const fetchNinjaLeague = (queryLeague) =>
    fetch(`${ninjaBase}?league=${encodeURIComponent(queryLeague)}&type=Currency`);

  try {
    let res = await fetchNinjaLeague(cleanLeague);
    if (res.status === 429) return await recordBackoff(res);

    let parsed = null;
    if (res.ok) {
      parsed = parsePoeNinjaOverview(cleanLeague, await res.json(), now);
    }

    if (ninjaHardcoreAlias && (!res.ok || parsed?.status === 'empty') && /^Hardcore\s+/i.test(cleanLeague)) {
      const altRes = await fetchNinjaLeague(cleanLeague.replace(/^Hardcore\s+/i, ninjaHardcoreAlias));
      if (altRes.status === 429) return await recordBackoff(altRes);
      if (altRes.ok) {
        res = altRes;
        parsed = parsePoeNinjaOverview(cleanLeague, await altRes.json(), now);
      }
    }

    if (!res.ok || !parsed) {
      throw new Error(`poe.ninja HTTP ${res.status}`);
    }

    await chrome.storage.local.set({
      [keys.rates]: { ...ratesMap, [cleanLeague]: parsed }
    });
    return parsed;
  } catch (err) {
    if (cached) {
      return {
        ...cached,
        stale: true,
        error: err.message
      };
    }
    return {
      league: cleanLeague,
      primary: '',
      ratesToPrimary: {},
      fetchedAt: now,
      status: 'error',
      error: err.message
    };
  }
}

async function refreshDictionary(game) {
  const keys = getStorageKeysForGame(game);
  const apiPath = GAME_SOURCES[game].tradeApiPath;
  const [baseDict, bundled] = await Promise.all([getDictionary(game), loadBundledDictionary(game)]);

  const [enStatsRes, twStatsRes, enStaticRes, twStaticRes, enFiltersRes, twFiltersRes] = await Promise.all([
    fetch(`https://www.pathofexile.com/${apiPath}/data/stats`),
    fetch(`https://pathofexile.tw/${apiPath}/data/stats`),
    fetch(`https://www.pathofexile.com/${apiPath}/data/static`),
    fetch(`https://pathofexile.tw/${apiPath}/data/static`),
    fetch(`https://www.pathofexile.com/${apiPath}/data/filters`),
    fetch(`https://pathofexile.tw/${apiPath}/data/filters`)
  ]);

  if (!enStatsRes.ok || !twStatsRes.ok || !enStaticRes.ok || !twStaticRes.ok) {
    throw new Error('無法取得官方最新詞庫，請稍後再試');
  }

  const [enStatsRaw, twStatsRaw, enStaticRaw, twStaticRaw] = await Promise.all([
    enStatsRes.json(),
    twStatsRes.json(),
    enStaticRes.json(),
    twStaticRes.json()
  ]);

  let filterUiPairs = {};
  if (enFiltersRes.ok && twFiltersRes.ok) {
    const [enFiltersRaw, twFiltersRaw] = await Promise.all([
      enFiltersRes.json(),
      twFiltersRes.json()
    ]);
    filterUiPairs = extractFilterUiPairs(enFiltersRaw, twFiltersRaw);
  }

  const stats = buildStatsDictionary(enStatsRaw.result, twStatsRaw.result, baseDict.stats);
  const staticMap = buildStaticDictionary(enStaticRaw.result, twStaticRaw.result, baseDict.static);
  const mergedUi = { ...(baseDict.ui || {}), ...(bundled.ui || {}), ...filterUiPairs, ...UI_LABEL_OVERRIDES };
  const version = new Date().toISOString().slice(0, 10);

  // Store only the diff overlay against the bundled dictionary to stay well under the 10 MB quota.
  const overlay = {
    version,
    bundledBuildId: bundled.bundledBuildId,
    stats: diffOverlayEntries(bundled.stats, stats),
    static: diffOverlayEntries(bundled.static, staticMap),
    ui: diffOverlayEntries(bundled.ui, mergedUi)
  };

  await chrome.storage.local.set({ [keys.dictOverlay]: overlay });
  return {
    version,
    statsCount: Object.keys(stats).length,
    staticCount: Object.keys(staticMap).length
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  const bookmarkKeys = GAMES.map((game) => getStorageKeysForGame(game).bookmarks);
  const existing = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS, ...bookmarkKeys]);
  const toSet = {};
  if (!existing[STORAGE_KEYS.SETTINGS]) {
    toSet[STORAGE_KEYS.SETTINGS] = DEFAULT_SETTINGS;
  } else {
    const saved = existing[STORAGE_KEYS.SETTINGS];
    const normalizedMode = normalizeDisplayMode(saved.displayMode);
    if (saved.displayMode !== normalizedMode) {
      toSet[STORAGE_KEYS.SETTINGS] = { ...saved, displayMode: normalizedMode };
    }
  }
  for (const key of bookmarkKeys) {
    if (!existing[key]) toSet[key] = createDefaultBookmarksState();
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
  await migrateLegacyFullDict();
  await chrome.alarms.create(CLEANUP_ALARM_NAME, { periodInMinutes: 30 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== CLEANUP_ALARM_NAME) return;
  const now = Date.now();
  const ratesKeys = GAMES.map((game) => getStorageKeysForGame(game).rates);
  const stored = await chrome.storage.local.get([...ratesKeys, STORAGE_KEYS.BACKOFF]);
  const pruneRates = (rates = {}) => {
    const next = {};
    for (const [league, data] of Object.entries(rates)) {
      if (data && now - (data.fetchedAt || 0) < 6 * 60 * 60 * 1000) {
        next[league] = data;
      }
    }
    return next;
  };
  const backoff = stored[STORAGE_KEYS.BACKOFF] || {};
  const nextBackoff = {};
  for (const [k, v] of Object.entries(backoff)) {
    if (v && v.retryAfterUntil > now) {
      nextBackoff[k] = v;
    }
  }
  await chrome.storage.local.set({
    ...Object.fromEntries(ratesKeys.map((key) => [key, pruneRates(stored[key])])),
    [STORAGE_KEYS.BACKOFF]: nextBackoff
  });
});

async function handleMessage(message) {
  const game = normalizeGame(message?.game);
  const keys = getStorageKeysForGame(game);

  switch (message?.type) {
    case RUNTIME_TYPES.GET_INIT_STATE: {
      await migrateLegacyFullDict();
      const [settings, dictionary, rawBookmarks] = await Promise.all([
        getSettings(),
        getDictionary(game),
        getBookmarks(game)
      ]);
      const [bookmarksResult, history] = await Promise.all([
        repairBookmarksState(rawBookmarks, dictionary),
        withHistoryLock(game, async () => {
          const rawHistory = await getHistory(game);
          const repaired = await repairHistoryList(rawHistory, dictionary);
          if (repaired.changed) {
            await chrome.storage.local.set({ [keys.history]: repaired.history });
          }
          return repaired.history;
        })
      ]);
      if (bookmarksResult.changed) {
        await chrome.storage.local.set({ [keys.bookmarks]: bookmarksResult.bookmarksState });
      }
      return { ok: true, settings, dictionary, bookmarks: bookmarksResult.bookmarksState, history };
    }

    case RUNTIME_TYPES.GET_POPUP_STATE: {
      const [settings, dictVersion] = await Promise.all([getSettings(), getDictionaryVersion(game)]);
      return { ok: true, settings, dictVersion };
    }

    case RUNTIME_TYPES.GET_CURRENCY_RATES: {
      const rates = await getCurrencyRates(message.league, Boolean(message.forceRefresh), game);
      return { ok: true, rates };
    }

    case RUNTIME_TYPES.REFRESH_DICTIONARY: {
      const info = await refreshDictionary(game);
      return { ok: true, info };
    }

    case RUNTIME_TYPES.SAVE_SETTINGS: {
      const current = await getSettings();
      const next = { ...current, ...(message.settings || {}) };
      next.displayMode = normalizeDisplayMode(next.displayMode);
      await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
      return { ok: true, settings: next };
    }

    case RUNTIME_TYPES.SAVE_BOOKMARKS: {
      if (!message.bookmarks?.folders) {
        return { ok: false, error: 'Invalid bookmarks state' };
      }
      await chrome.storage.local.set({ [keys.bookmarks]: message.bookmarks });
      return { ok: true };
    }

    case RUNTIME_TYPES.ADD_HISTORY: {
      return withHistoryLock(game, async () => {
        const current = await getHistory(game);
        let entry = message.entry;
        const needsRepair =
          entry &&
          (!entry.title ||
            isBrokenHistoryTitle(entry.title, entry) ||
            (!entry.payload && typeof entry.queryId === 'string' && entry.queryId.startsWith('H4sI')));
        if (needsRepair) {
          const repaired = await repairHistoryEntry(entry, await getDictionary(game));
          entry = repaired.entry;
        }
        const next = recordHistory(current, entry);
        await chrome.storage.local.set({ [keys.history]: next });
        return { ok: true, history: next };
      });
    }

    case RUNTIME_TYPES.CLEAR_HISTORY: {
      return withHistoryLock(game, async () => {
        await chrome.storage.local.set({ [keys.history]: [] });
        return { ok: true, history: [] };
      });
    }

    case RUNTIME_TYPES.POB_SET_BUILD:
      return setPobBuild(message.code, game);

    case RUNTIME_TYPES.POB_CLEAR_BUILD:
      return clearPobBuild(game);

    case RUNTIME_TYPES.POB_PRELOAD:
      return preloadPob(game);

    case RUNTIME_TYPES.POB_COMPARE:
      return comparePobItems(message.entries, game);

    default:
      return { ok: false, error: `Unknown message type: ${message?.type}` };
  }
}

watchTradeTabs();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target === POB_ENGINE_TARGET) return false; // for the offscreen engine, not us
  (async () => {
    try {
      const result = await handleMessage(message);
      sendResponse(result);
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Unexpected service worker error' });
    }
  })();
  return true;
});
