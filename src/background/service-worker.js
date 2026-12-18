import {
  DEFAULT_SETTINGS,
  POB_ENGINE_TARGET,
  RATES_TTL_MS,
  RUNTIME_TYPES,
  STORAGE_KEYS,
  normalizeDisplayMode
} from '../core/protocol.js';
import {
  isRateLimited,
  normalizeLeagueName,
  parsePoeNinjaOverview,
  parseRetryAfterMs
} from '../core/currency.js';
import {
  createDefaultBookmarksState,
  recordHistory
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

async function loadBundledDictionary() {
  const url = chrome.runtime.getURL('data/dictionary.json');
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load bundled dictionary: HTTP ${res.status}`);
  }
  return res.json();
}

function mergeBundledDictionary(cached, bundled) {
  return {
    ...bundled,
    version: cached?.version && cached.version > bundled.version ? cached.version : bundled.version,
    stats: { ...bundled.stats, ...(cached?.stats || {}) },
    static: { ...bundled.static, ...(cached?.static || {}) },
    items: { ...bundled.items, ...(cached?.items || {}) },
    ui: { ...(cached?.ui || {}), ...bundled.ui, ...UI_LABEL_OVERRIDES },
    tiers: bundled.tiers
  };
}

async function getDictionary() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.DICTIONARY);
  const cached = stored[STORAGE_KEYS.DICTIONARY];
  // BUNDLED_DICT_INFO is injected by scripts/build.mjs so the 1.6 MB bundle is only parsed when outdated.
  if (
    cached?.stats &&
    cached.schemaVersion === BUNDLED_DICT_INFO.schemaVersion &&
    cached.bundledBuildId === BUNDLED_DICT_INFO.bundledBuildId
  ) {
    return cached;
  }

  const bundled = await loadBundledDictionary();
  const dictionary = cached?.stats ? mergeBundledDictionary(cached, bundled) : bundled;
  await chrome.storage.local.set({ [STORAGE_KEYS.DICTIONARY]: dictionary });
  return dictionary;
}

async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const merged = { ...DEFAULT_SETTINGS, ...(stored[STORAGE_KEYS.SETTINGS] || {}) };
  return { ...merged, displayMode: normalizeDisplayMode(merged.displayMode) };
}

async function getBookmarks() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.BOOKMARKS);
  return stored[STORAGE_KEYS.BOOKMARKS]?.folders
    ? stored[STORAGE_KEYS.BOOKMARKS]
    : createDefaultBookmarksState();
}

async function getHistory() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  return Array.isArray(stored[STORAGE_KEYS.HISTORY]) ? stored[STORAGE_KEYS.HISTORY] : [];
}

async function getCurrencyRates(league, forceRefresh = false) {
  const cleanLeague = normalizeLeagueName(league);
  if (!cleanLeague) {
    return { status: 'error', error: '未指定有效賽季', league: '' };
  }

  const now = Date.now();
  const stored = await chrome.storage.local.get([STORAGE_KEYS.RATES, STORAGE_KEYS.BACKOFF]);
  const ratesMap = stored[STORAGE_KEYS.RATES] || {};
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

  const recordBackoff = async (res) => {
    const retryAfterUntil = parseRetryAfterMs(res.headers.get('Retry-After'), now);
    await chrome.storage.local.set({
      [STORAGE_KEYS.BACKOFF]: { ...backoffMap, poeNinja: { retryAfterUntil } }
    });
    return rateLimitedResult(retryAfterUntil);
  };

  const ninjaBackoff = backoffMap.poeNinja || null;
  if (isRateLimited(ninjaBackoff, now)) {
    return rateLimitedResult(ninjaBackoff.retryAfterUntil);
  }

  const fetchNinjaLeague = (queryLeague) =>
    fetch(
      `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(queryLeague)}&type=Currency`
    );

  try {
    let res = await fetchNinjaLeague(cleanLeague);
    if (res.status === 429) return await recordBackoff(res);

    let parsed = null;
    if (res.ok) {
      parsed = parsePoeNinjaOverview(cleanLeague, await res.json(), now);
    }

    if ((!res.ok || parsed?.status === 'empty') && /^Hardcore\s+/i.test(cleanLeague)) {
      const altRes = await fetchNinjaLeague(cleanLeague.replace(/^Hardcore\s+/i, 'HC '));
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
      [STORAGE_KEYS.RATES]: { ...ratesMap, [cleanLeague]: parsed }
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

async function refreshDictionary() {
  const baseDict = await getDictionary();
  const [enStatsRes, twStatsRes, enStaticRes, twStaticRes, enFiltersRes, twFiltersRes] = await Promise.all([
    fetch('https://www.pathofexile.com/api/trade2/data/stats'),
    fetch('https://pathofexile.tw/api/trade2/data/stats'),
    fetch('https://www.pathofexile.com/api/trade2/data/static'),
    fetch('https://pathofexile.tw/api/trade2/data/static'),
    fetch('https://www.pathofexile.com/api/trade2/data/filters'),
    fetch('https://pathofexile.tw/api/trade2/data/filters')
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

  const bundled = await loadBundledDictionary();
  const updated = {
    ...baseDict,
    schemaVersion: bundled.schemaVersion,
    bundledBuildId: bundled.bundledBuildId,
    version: new Date().toISOString().slice(0, 10),
    stats,
    static: staticMap,
    ui: { ...(baseDict.ui || {}), ...(bundled.ui || {}), ...filterUiPairs, ...UI_LABEL_OVERRIDES },
    tiers: bundled.tiers
  };

  await chrome.storage.local.set({ [STORAGE_KEYS.DICTIONARY]: updated });
  return {
    version: updated.version,
    statsCount: Object.keys(stats).length,
    staticCount: Object.keys(staticMap).length
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get([
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.BOOKMARKS
  ]);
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
  if (!existing[STORAGE_KEYS.BOOKMARKS]) {
    toSet[STORAGE_KEYS.BOOKMARKS] = createDefaultBookmarksState();
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
  await getDictionary();
  await chrome.alarms.create(CLEANUP_ALARM_NAME, { periodInMinutes: 30 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== CLEANUP_ALARM_NAME) return;
  const now = Date.now();
  const stored = await chrome.storage.local.get([STORAGE_KEYS.RATES, STORAGE_KEYS.BACKOFF]);
  const rates = stored[STORAGE_KEYS.RATES] || {};
  const nextRates = {};
  for (const [league, data] of Object.entries(rates)) {
    // Prune entries older than 6 hours
    if (data && now - (data.fetchedAt || 0) < 6 * 60 * 60 * 1000) {
      nextRates[league] = data;
    }
  }
  const backoff = stored[STORAGE_KEYS.BACKOFF] || {};
  const nextBackoff = {};
  for (const [k, v] of Object.entries(backoff)) {
    if (v && v.retryAfterUntil > now) {
      nextBackoff[k] = v;
    }
  }
  await chrome.storage.local.set({
    [STORAGE_KEYS.RATES]: nextRates,
    [STORAGE_KEYS.BACKOFF]: nextBackoff
  });
});

async function handleMessage(message) {
  switch (message?.type) {
    case RUNTIME_TYPES.GET_INIT_STATE: {
      const [settings, dictionary, bookmarks, history] = await Promise.all([
        getSettings(),
        getDictionary(),
        getBookmarks(),
        getHistory()
      ]);
      return { ok: true, settings, dictionary, bookmarks, history };
    }

    case RUNTIME_TYPES.GET_POPUP_STATE: {
      const [settings, dictionary] = await Promise.all([getSettings(), getDictionary()]);
      return {
        ok: true,
        settings,
        dictVersion: dictionary.version,
        statsCount: Object.keys(dictionary.stats).length
      };
    }

    case RUNTIME_TYPES.GET_CURRENCY_RATES: {
      const rates = await getCurrencyRates(message.league, Boolean(message.forceRefresh));
      return { ok: true, rates };
    }

    case RUNTIME_TYPES.REFRESH_DICTIONARY: {
      const info = await refreshDictionary();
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
      await chrome.storage.local.set({ [STORAGE_KEYS.BOOKMARKS]: message.bookmarks });
      return { ok: true };
    }

    case RUNTIME_TYPES.ADD_HISTORY: {
      const current = await getHistory();
      const next = recordHistory(current, message.entry);
      await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: next });
      return { ok: true, history: next };
    }

    case RUNTIME_TYPES.CLEAR_HISTORY: {
      await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: [] });
      return { ok: true, history: [] };
    }

    case RUNTIME_TYPES.POB_SET_BUILD:
      return setPobBuild(message.code);

    case RUNTIME_TYPES.POB_CLEAR_BUILD:
      return clearPobBuild();

    case RUNTIME_TYPES.POB_PRELOAD:
      return preloadPob();

    case RUNTIME_TYPES.POB_COMPARE:
      return comparePobItems(message.entries);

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
