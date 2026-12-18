import {
  BRIDGE_TYPES,
  POE2ZH_BRIDGE_SOURCE,
  POE2ZH_ISOLATED_SOURCE,
  RUNTIME_TYPES,
  STORAGE_KEYS,
  isValidBridgeMessage,
  openTradeSearch
} from '../core/protocol.js';
import { extractActiveFilters } from '../core/highlighter.js';
import { buildBilingualSearchPayload, normalizeFetchedEntry } from '../core/translator.js';
import { summarizeQueryTitle } from '../core/bookmarks-history.js';
import {
  applyDisplayClasses,
  applyTierSelectChange,
  patchAllRows,
  patchPobBadge,
  patchInputPlaceholders,
  patchStatFilterTiers,
  patchUiLabels,
  syncDisplayModeText
} from './dom-patcher.js';
import { createShadowDrawer } from './shadow-drawer.js';
import { tradeItemToPobText } from '../core/pob-item.js';
import { summarizePobResult } from '../core/pob-delta.js';

function detectLeagueFromUrl(urlString = window.location.href) {
  const match = /\/trade2\/(?:search|exchange)\/(?:poe2\/)?([^/?#]+)/i.exec(urlString);
  const league = match ? decodeURIComponent(match[1]).trim() : '';
  if (!league || /^poe2$/i.test(league)) return 'Standard';
  return league;
}

function detectSearchSlugFromUrl(urlString = window.location.href) {
  const match = /\/trade2\/(?:search|exchange)\/(?:poe2\/)?([^/?#]+)\/([^/?#]+)/i.exec(urlString);
  if (!match) return null;
  const league = decodeURIComponent(match[1]).trim();
  const queryId = decodeURIComponent(match[2]).trim();
  if (!league || /^poe2$/i.test(league) || !queryId) return null;
  return { league, queryId };
}

function waitForTradeRoot(timeoutMs = 8000) {
  const existing = document.getElementById('trade');
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (node) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve(node);
    };

    const observer = new MutationObserver(() => {
      const node = document.getElementById('trade');
      if (node) finish(node);
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });
    const timer = setTimeout(() => finish(document.getElementById('trade')), timeoutMs);
  });
}

async function init() {
  // Guard: never mount UI or fetch rates on Cloudflare challenge / non-trade error pages
  const tradeRoot = await waitForTradeRoot();
  if (!tradeRoot) return;

  const initResp = await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.GET_INIT_STATE });
  if (!initResp?.ok) return;

  // Preload PoB: start the engine and load the saved build while the user is still searching.
  const pobStatePromise = chrome.runtime.sendMessage({ type: RUNTIME_TYPES.POB_GET_STATE });

  let settings = initResp.settings;
  let dictionary = initResp.dictionary;
  let bookmarks = initResp.bookmarks;
  let history = initResp.history || [];

  let currentLeague = detectLeagueFromUrl();
  let currentRates = null;
  let activeFilters = extractActiveFilters(null);
  let lastCapturedSearch = null;
  const itemsById = new Map();
  let pobBuild = null; // { id, meta, stats } of the build the engine holds
  const pobRawById = new Map(); // trade item JSON, which the converter needs in full
  const pobById = new Map(); // item id -> badge state from summarizePobResult, or { status: 'pending' }
  let pobItemId = null; // item shown in the side panel
  let patchRunning = false;
  let patchDirty = false;

  applyDisplayClasses(document, settings);

  async function refreshRates(league, forceRefresh = false) {
    if (!chrome.runtime?.id) return;
    currentLeague = league || detectLeagueFromUrl();
    const res = await chrome.runtime.sendMessage({
      type: RUNTIME_TYPES.GET_CURRENCY_RATES,
      league: currentLeague,
      forceRefresh
    });
    if (res?.ok) {
      currentRates = res.rates;
      drawer.update({ currentLeague, rates: currentRates });
      await repatchRows();
    }
  }

  // Coalesces overlapping requests: a pass spans several frames, so re-run once instead of in parallel.
  async function repatchRows() {
    if (patchRunning) {
      patchDirty = true;
      return;
    }
    patchRunning = true;
    try {
      do {
        patchDirty = false;
        await patchAllRows({
          doc: document,
          itemsById,
          activeFilters,
          leagueRates: currentRates,
          settings,
          dict: dictionary,
          win: window,
          pobById
        });
      } while (patchDirty);
    } finally {
      patchRunning = false;
    }
  }

  function applySettings(nextSettings) {
    settings = nextSettings;
    applyDisplayClasses(document, settings);
    syncDisplayModeText(tradeRoot, settings.displayMode || 'bilingual');
    patchInputPlaceholders(tradeRoot, dictionary, settings);
    patchStatFilterTiers(document, tradeRoot, dictionary, settings);
    drawer.update({ settings });
    return repatchRows();
  }

  async function changeSettings(patch) {
    const repatched = applySettings({ ...settings, ...patch });
    if (chrome.runtime?.id) {
      await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.SAVE_SETTINGS, settings: patch });
    }
    await repatched;
  }

  async function recordSearch(search) {
    lastCapturedSearch = search;
    const res = await chrome.runtime.sendMessage({
      type: RUNTIME_TYPES.ADD_HISTORY,
      entry: search
    });
    if (res?.ok) history = res.history;
    drawer.update({ currentSearch: search, history });
  }

  function postToMainWorld(type, payload) {
    window.postMessage(
      { source: POE2ZH_ISOLATED_SOURCE, type, payload },
      window.location.origin
    );
  }

  const drawer = createShadowDrawer({
    doc: document,
    onSettingsChange: changeSettings,
    onBookmarksChange: async (nextBookmarks, importedHistory = null) => {
      bookmarks = nextBookmarks;
      await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.SAVE_BOOKMARKS, bookmarks });
      if (Array.isArray(importedHistory)) {
        await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: importedHistory });
        history = importedHistory;
      }
      drawer.update({ bookmarks, history });
    },
    onClearHistory: async () => {
      const res = await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.CLEAR_HISTORY });
      if (res?.ok) {
        history = [];
        drawer.update({ history });
      }
    },
    onReplaySearch: (league, payload) =>
      postToMainWorld(BRIDGE_TYPES.REPLAY_SEARCH_REQUEST, { league, payload }),
    onRefreshRates: (league) => refreshRates(league, true),
    onPobImport: importPobBuild,
    onPobClear: clearPobBuild
  });

  function showPobItem() {
    const raw = pobRawById.get(pobItemId);
    const summary = pobById.get(pobItemId);
    if (!raw || !summary) return;
    drawer.showPobItem({ name: [raw.name, raw.typeLine].filter(Boolean).join(' '), summary });
  }

  async function setPobBuild(build) {
    pobBuild = build || null;
    pobById.clear();
    pobItemId = null;
    drawer.update({ pobBuild, pobItem: null });
    repatchPobBadges();
    if (pobBuild) await comparePobItems([...pobRawById.keys()]);
  }

  // PoB state only changes the badges, so skip the full row patch (translation, prices, ...).
  function repatchPobBadges() {
    for (const row of document.querySelectorAll('.resultset > div.row[data-id]')) {
      patchPobBadge(document, row, pobById.get(row.getAttribute('data-id')));
    }
  }

  async function comparePobItems(ids) {
    if (!pobBuild) return;
    const buildId = pobBuild.id;
    const entries = [];
    for (const id of ids) {
      if (pobById.has(id)) continue;
      const text = tradeItemToPobText(pobRawById.get(id));
      if (!text) continue;
      pobById.set(id, { status: 'pending' });
      entries.push({ id, text });
    }
    if (entries.length === 0) return;
    repatchPobBadges();
    const res = await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.POB_COMPARE, entries });
    if (pobBuild?.id !== buildId) return; // the build changed while PoB was computing
    if (res?.ok && res.buildId !== buildId) {
      // Another tab switched the build; the storage listener reloads it. Drop these so they recompute.
      for (const { id } of entries) pobById.delete(id);
      return;
    }
    if (!res?.ok) {
      for (const { id } of entries) pobById.set(id, { status: 'error', error: res?.error || 'ENGINE_ERROR' });
    } else {
      for (const result of res.results) pobById.set(result.id, summarizePobResult(pobBuild.stats, result));
    }
    if (entries.some(({ id }) => id === pobItemId)) showPobItem();
    repatchPobBadges();
  }

  async function importPobBuild(code) {
    drawer.update({ pobBusy: pobBuild ? '匯入中…' : '匯入中（首次啟動 PoB 約需數秒）…', pobError: '' });
    const res = await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.POB_SET_BUILD, code });
    if (!res?.ok) {
      drawer.update({ pobBusy: '', pobError: res?.error || '匯入失敗' });
      return;
    }
    drawer.update({ pobBusy: '', pobEditing: false, pobCodeDraft: '', pobConfirmClear: false });
    drawer.notify('已匯入構築');
    // The storage listener may already have applied it.
    if (pobBuild?.id !== res.build.id) await setPobBuild(res.build);
  }

  async function clearPobBuild() {
    await chrome.runtime.sendMessage({ type: RUNTIME_TYPES.POB_CLEAR_BUILD });
    if (pobBuild) await setPobBuild(null);
  }

  function openPobBadge(badge) {
    const id = badge.closest?.('.row')?.getAttribute('data-id');
    if (!id || !pobById.has(id)) return;
    pobItemId = id;
    showPobItem();
  }

  drawer.mount();
  drawer.update({ settings, dictionary, bookmarks, history, currentLeague });

  async function handleUrlChange(urlString = window.location.href) {
    const nextLeague = detectLeagueFromUrl(urlString);
    if (nextLeague !== currentLeague) {
      await refreshRates(nextLeague);
    }

    const slugInfo = detectSearchSlugFromUrl(urlString);
    if (
      slugInfo &&
      (!lastCapturedSearch ||
        lastCapturedSearch.queryId !== slugInfo.queryId ||
        lastCapturedSearch.league !== slugInfo.league)
    ) {
      if (!chrome.runtime?.id) return;
      await recordSearch({
        league: slugInfo.league,
        queryId: slugInfo.queryId,
        total: null,
        payload: null,
        title: `${slugInfo.league} · ${slugInfo.queryId.slice(0, 12)}`
      });
    }
  }

  document.addEventListener('click', (event) => {
    const badge = event.target?.closest?.('.poe2zh-pob-badge');
    if (badge) openPobBadge(badge);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const badge = event.target?.closest?.('.poe2zh-pob-badge');
    if (!badge) return;
    event.preventDefault();
    openPobBadge(badge);
  });

  // Click on any price equivalent badge cycles target currency
  document.addEventListener('click', async (event) => {
    const badge = event.target?.closest?.('.poe2zh-price-eq');
    if (!badge) return;
    const order = ['dual', 'exalted', 'divine', 'chaos'];
    const nextTarget = order[(order.indexOf(settings.currencyTarget || 'dual') + 1) % order.length];
    await changeSettings({ currencyTarget: nextTarget });
  });

  // Listen to MAIN world bridge events
  window.addEventListener('message', async (event) => {
    if (!isValidBridgeMessage(event, POE2ZH_BRIDGE_SOURCE)) return;
    const { type, payload } = event.data;

    if (type === BRIDGE_TYPES.SEARCH_CAPTURED && payload) {
      activeFilters = extractActiveFilters(payload.payload);
      await recordSearch({
        league: payload.league,
        queryId: payload.queryId,
        total: payload.total,
        payload: payload.payload,
        title: summarizeQueryTitle(payload.payload, dictionary)
      });
      if (payload.league && payload.league !== currentLeague) {
        await refreshRates(payload.league);
      }
      await repatchRows();
    } else if (type === BRIDGE_TYPES.ITEMS_CAPTURED && Array.isArray(payload?.items)) {
      for (const rawEntry of payload.items) {
        const normalized = normalizeFetchedEntry(rawEntry);
        if (normalized?.id) {
          itemsById.set(normalized.id, normalized);
          pobRawById.set(normalized.id, rawEntry.item);
        }
      }
      await repatchRows();
      await comparePobItems(payload.items.map((entry) => entry?.id).filter(Boolean));
    } else if (type === BRIDGE_TYPES.URL_CHANGED && payload?.url) {
      await handleUrlChange(payload.url);
    } else if (type === BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE && payload) {
      if (payload.ok && payload.queryId) {
        openTradeSearch(payload.league, payload.queryId);
      } else {
        drawer.notify(payload.error || '重播搜尋失敗');
      }
    }
  });

  function syncSearchIndexToMainWorld(dict) {
    postToMainWorld(BRIDGE_TYPES.SEARCH_INDEX_SYNC, buildBilingualSearchPayload(dict));
  }

  postToMainWorld(BRIDGE_TYPES.BRIDGE_READY, {});
  syncSearchIndexToMainWorld(dictionary);

  window.addEventListener('popstate', async () => {
    await handleUrlChange(window.location.href);
  });

  // Sync changes made from extension Popup
  chrome.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName !== 'local') return;
    const nextSettings = changes[STORAGE_KEYS.SETTINGS]?.newValue;
    // This tab's own changes were already applied by changeSettings()
    if (nextSettings && Object.keys(nextSettings).some((k) => nextSettings[k] !== settings[k])) {
      await applySettings({ ...settings, ...nextSettings });
    }
    if (STORAGE_KEYS.POB_BUILD in changes) {
      const next = changes[STORAGE_KEYS.POB_BUILD].newValue || null;
      // Another tab imported or removed a build; this tab's own change was already applied.
      if ((next?.id || null) !== (pobBuild?.id || null)) await setPobBuild(next);
    }
    if (changes[STORAGE_KEYS.DICTIONARY]?.newValue) {
      dictionary = changes[STORAGE_KEYS.DICTIONARY].newValue;
      syncSearchIndexToMainWorld(dictionary);
      patchUiLabels(document, tradeRoot, dictionary, settings);
      patchInputPlaceholders(tradeRoot, dictionary, settings);
      patchStatFilterTiers(document, tradeRoot, dictionary, settings);
      drawer.update({ dictionary });
    }
  });

  // Debounced MutationObserver for SPA dynamic results, dropdown switches & static UI labels
  let patchScheduled = false;
  let lastUrl = window.location.href;
  const OWN_NODES =
    '.poe2zh-ui-zh, .poe2zh-mod-zh, .poe2zh-item-zh, .poe2zh-add-zh, .poe2zh-req-zh, .poe2zh-price-eq, .poe2zh-weight-badge, .poe2zh-tier-wrap, .poe2zh-tier-select, .poe2zh-pob-badge';
  const isOwnNode = (node) => node.nodeType === 1 && node.matches(OWN_NODES);
  const observer = new MutationObserver((mutations) => {
    // Ignore our own injected nodes and blanked direct text nodes
    const hasRelevantChange = mutations.some((m) => {
      if (m.type === 'characterData' && m.target?.nodeType === 3 && m.target.nodeValue === '') {
        return false;
      }
      const targetEl = m.target?.nodeType === 3 ? m.target.parentElement : m.target;
      if (!targetEl) return false;
      if (targetEl.closest?.(OWN_NODES)) return false;
      // Inserting or removing one of our nodes (e.g. the PoB badge beside the price) is not a page change.
      const changed = m.type === 'childList' ? [...m.addedNodes, ...m.removedNodes] : [];
      if (changed.length && changed.every(isOwnNode)) return false;
      return m.type === 'childList' || m.type === 'characterData';
    });
    if (!hasRelevantChange || patchScheduled) return;
    patchScheduled = true;

    window.requestAnimationFrame(async () => {
      patchScheduled = false;
      if (!chrome.runtime?.id) {
        observer.disconnect();
        return;
      }
      try {
        if (window.location.href !== lastUrl) {
          lastUrl = window.location.href;
          await handleUrlChange(lastUrl);
        }
        patchUiLabels(document, tradeRoot, dictionary, settings);
        patchInputPlaceholders(tradeRoot, dictionary, settings);
        patchStatFilterTiers(document, tradeRoot, dictionary, settings);
        await repatchRows();
      } catch (err) {
        if (/Extension context invalidated/i.test(err?.message || '')) {
          observer.disconnect();
          return;
        }
        throw err;
      }
    });
  });

  tradeRoot.addEventListener('change', (event) => {
    const sel = event.target;
    if (sel?.classList?.contains('poe2zh-tier-select')) {
      applyTierSelectChange(sel, dictionary);
    }
  });

  // Reset stale tier dropdown when user manually types into min/max inputs
  tradeRoot.addEventListener('input', (event) => {
    if (!event.isTrusted || event.target?.tagName !== 'INPUT') return;
    const filterEl = event.target.closest?.('.filter');
    const sel = filterEl?.querySelector?.('.poe2zh-tier-select');
    if (sel && sel.value !== '') sel.value = '';
  });

  observer.observe(tradeRoot, { childList: true, subtree: true, characterData: true });
  (async () => {
    const pobState = await pobStatePromise;
    if (pobState?.ok && pobState.build) await setPobBuild(pobState.build);
    else if (pobState && !pobState.ok) drawer.update({ pobError: `PoB 引擎無法啟動：${pobState.error}` });
  })().catch((err) => console.warn('[poe2zh] PoB preload failed', err));
  patchUiLabels(document, tradeRoot, dictionary, settings);
  patchInputPlaceholders(tradeRoot, dictionary, settings);
  patchStatFilterTiers(document, tradeRoot, dictionary, settings);
  syncDisplayModeText(tradeRoot, settings.displayMode || 'bilingual');
  await handleUrlChange(window.location.href);
  await refreshRates(currentLeague);
}

(async () => {
  try {
    await init();
  } catch (err) {
    console.warn('[poe2zh] init failed:', err);
  }
})();
