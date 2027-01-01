import {
  BRIDGE_TYPES,
  POE2ZH_BRIDGE_SOURCE,
  POE2ZH_ISOLATED_SOURCE,
  RUNTIME_TYPES,
  STORAGE_KEYS,
  getStorageKeysForGame,
  isValidBridgeMessage,
  normalizeDisplayMode,
  openTradeSearch
} from '../core/protocol.js';
import { getCurrencyTargetCycle } from '../core/currency.js';
import {
  detectLeagueFromUrl,
  detectSearchSlugFromUrl,
  parseTradePageUrl,
  resolveTradeGame
} from '../core/trade-site.js';
import { extractActiveFilters } from '../core/highlighter.js';
import { buildBilingualSearchPayload, normalizeFetchedEntry } from '../core/translator.js';
import {
  decodeTradeQuerySlug,
  repairBookmarksState,
  repairHistoryList,
  summarizeQueryTitle
} from '../core/bookmarks-history.js';
import {
  applyDisplayClasses,
  applyTierSelectChange,
  patchAllRows,
  patchCopyItemButton,
  patchInputPlaceholders,
  patchPobButton,
  patchStatFilterTiers,
  patchUiLabels,
  syncDisplayModeText
} from './dom-patcher.js';
import { createShadowDrawer } from './shadow-drawer.js';
import { createPobCompareModal } from './pob-compare-modal.js';
import { tradeItemToClipboardText, tradeItemToPobText } from '../core/pob-item.js';
import { summarizePobResult } from '../core/pob-delta.js';
import { formatQuickFilterFeedback } from '../core/quick-filter.js';

function findTradeRoot() {
  return document.getElementById('trade') || document.querySelector('main.trade__main');
}

function getUiRoots(tradeRoot) {
  const roots = [tradeRoot];
  const nav = document.querySelector('.trade__navigation');
  if (nav && (!tradeRoot || !tradeRoot.contains(nav))) {
    roots.push(nav);
  }
  return roots;
}

function waitForTradeRoot(timeoutMs = 8000) {
  const existing = findTradeRoot();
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
      const node = findTradeRoot();
      if (node) finish(node);
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });
    const timer = setTimeout(() => finish(findTradeRoot()), timeoutMs);
  });
}

async function init() {
  // Guard: never mount UI or fetch rates on Cloudflare challenge / non-trade error pages
  const tradeRoot = await waitForTradeRoot();
  if (!tradeRoot) return;

  const currentGame = resolveTradeGame(window.location.href);
  const gameKeys = getStorageKeysForGame(currentGame);
  // Every message names this page's game; the service worker falls back to PoE2 without it.
  const send = (type, payload) => chrome.runtime.sendMessage({ ...payload, type, game: currentGame });

  const initResp = await send(RUNTIME_TYPES.GET_INIT_STATE);
  if (!initResp?.ok) return;

  // The saved build's summary is all the 比較 buttons need, so read it without waiting for the engine.
  const pobStoredPromise = chrome.storage.local.get(gameKeys.pobBuild);
  // Preload PoB: start the engine for this game and load the saved build while the user is still looking at results.
  const pobPreloadPromise = send(RUNTIME_TYPES.POB_PRELOAD);

  let settings = initResp.settings;
  let dictionary = initResp.dictionary;
  let bookmarks = initResp.bookmarks;
  let history = initResp.history || [];

  let currentLeague = detectLeagueFromUrl(window.location.href);
  let currentRates = null;
  let activeFilters = extractActiveFilters(null);
  let lastCapturedSearch = null;
  const itemsById = new Map();
  let pobBuild = null; // { id, meta, stats } of the saved build
  const copyItems = new Map(); // item id -> in-game Ctrl+C clipboard text
  const copyStateById = new Map(); // item id -> 'copied' | 'error' while showing feedback
  const copyTimers = new Map(); // item id -> timeout id
  const pobItems = new Map(); // item id -> { name, text } for items PoB can equip; other rows get no button
  const pobById = new Map(); // item id -> { status: 'pending' } or summarizePobResult(); absent = not compared
  let patchRunning = false;
  let patchDirty = false;
  let quickFilterSeq = 0;
  const pendingQuickFilters = new Map();
  const qfFlashTimers = new WeakMap();

  function flashModElement(modEl, tone) {
    if (!modEl || !tone) return;
    const prevTimer = qfFlashTimers.get(modEl);
    if (prevTimer) clearTimeout(prevTimer);
    modEl.setAttribute('data-poe2zh-qf-flash', tone);
    const timer = setTimeout(() => {
      if (modEl.isConnected) {
        modEl.removeAttribute('data-poe2zh-qf-flash');
      }
      qfFlashTimers.delete(modEl);
    }, 900);
    qfFlashTimers.set(modEl, timer);
  }

  applyDisplayClasses(document, settings);

  async function refreshRates(league, forceRefresh = false) {
    if (!chrome.runtime?.id) return;
    currentLeague = league || detectLeagueFromUrl(window.location.href);
    const res = await send(RUNTIME_TYPES.GET_CURRENCY_RATES, { league: currentLeague, forceRefresh });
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
          game: currentGame
        });
        patchPobButtons();
      } while (patchDirty);
    } finally {
      patchRunning = false;
    }
  }

  function applySettings(nextSettings) {
    settings = { ...nextSettings, displayMode: normalizeDisplayMode(nextSettings?.displayMode) };
    applyDisplayClasses(document, settings);
    for (const root of getUiRoots(tradeRoot)) {
      syncDisplayModeText(root, settings.displayMode);
    }
    patchInputPlaceholders(tradeRoot, dictionary, settings);
    patchStatFilterTiers(document, tradeRoot, dictionary, settings);
    drawer.update({ settings });
    return repatchRows();
  }

  async function changeSettings(patch) {
    const repatched = applySettings({ ...settings, ...patch });
    if (chrome.runtime?.id) {
      await send(RUNTIME_TYPES.SAVE_SETTINGS, { settings: patch });
    }
    await repatched;
  }

  let lastUrl = window.location.href;

  async function recordSearch(search) {
    lastCapturedSearch = search;
    const res = await send(RUNTIME_TYPES.ADD_HISTORY, { entry: search });
    if (res?.ok) {
      history = res.history;
      if (search?.queryId && lastCapturedSearch === search) {
        const merged = history.find(
          (item) => item.league === search.league && item.queryId === search.queryId
        );
        if (merged) lastCapturedSearch = merged;
      }
    }
    drawer.update({ currentSearch: lastCapturedSearch, history });
  }

  function postToMainWorld(type, payload) {
    window.postMessage(
      { source: POE2ZH_ISOLATED_SOURCE, type, payload },
      window.location.origin
    );
  }

  const drawer = createShadowDrawer({
    doc: document,
    game: currentGame,
    onSettingsChange: changeSettings,
    onBookmarksChange: async (nextBookmarks, importedHistory = null) => {
      if (Array.isArray(importedHistory)) {
        const [repairedBookmarks, repairedHistory] = await Promise.all([
          repairBookmarksState(nextBookmarks, dictionary),
          repairHistoryList(importedHistory, dictionary)
        ]);
        bookmarks = repairedBookmarks.bookmarksState;
        history = repairedHistory.history;
        await send(RUNTIME_TYPES.SAVE_BOOKMARKS, { bookmarks });
        await chrome.storage.local.set({ [gameKeys.history]: history });
      } else {
        bookmarks = nextBookmarks;
        await send(RUNTIME_TYPES.SAVE_BOOKMARKS, { bookmarks });
      }
      drawer.update({ bookmarks, history });
    },
    onClearHistory: async () => {
      const res = await send(RUNTIME_TYPES.CLEAR_HISTORY);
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

  const pobModal = createPobCompareModal({ doc: document });

  // Results belong to one build: a new build resets every button and computes nothing until clicked.
  function setPobBuild(build) {
    pobBuild = build || null;
    pobById.clear();
    pobModal.close();
    drawer.update({ pobBuild });
    patchPobButtons();
  }

  // Row action buttons (copy item + PoB compare) do not need full translation/price repatch.
  function patchPobButtons() {
    for (const row of document.querySelectorAll('.resultset > div.row[data-id]')) {
      const id = row.getAttribute('data-id');
      patchCopyItemButton(document, row, {
        copyable: copyItems.has(id),
        state: copyStateById.get(id) || 'idle'
      });
      patchPobButton(document, row, { hasBuild: Boolean(pobBuild), convertible: pobItems.has(id), state: pobById.get(id) });
    }
  }

  async function writeClipboardText(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to execCommand fallback when clipboard permission is unavailable.
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  async function onCopyItemClick(id) {
    const text = copyItems.get(id);
    if (!text) return;
    const ok = await writeClipboardText(text);
    const prev = copyTimers.get(id);
    if (prev) clearTimeout(prev);
    copyStateById.set(id, ok ? 'copied' : 'error');
    patchPobButtons();
    drawer.notifyPage(ok ? '已複製裝備資訊（PoB 格式）' : '複製裝備資訊失敗', ok ? 'ok' : 'error');
    const timer = setTimeout(() => {
      copyStateById.delete(id);
      copyTimers.delete(id);
      patchPobButtons();
    }, 1500);
    copyTimers.set(id, timer);
  }

  function showPobItem(id) {
    pobModal.open({
      name: pobItems.get(id).name,
      meta: pobBuild?.meta,
      buildWarnings: pobBuild?.warnings || null,
      summary: pobById.get(id)
    });
  }

  async function comparePobItem(id) {
    const buildId = pobBuild.id;
    pobById.set(id, { status: 'pending' });
    patchPobButtons();
    const res = await send(RUNTIME_TYPES.POB_COMPARE, { entries: [{ id, text: pobItems.get(id).text }] });
    if (pobBuild?.id !== buildId) return; // the build changed while PoB was computing
    if (res?.ok && res.buildId !== buildId) {
      // Another tab switched the build; the storage listener applies it and resets the buttons.
      pobById.delete(id);
    } else {
      pobById.set(id, res?.ok ? summarizePobResult(pobBuild.stats, res.results[0]) : { status: 'error', error: res?.error || 'ENGINE_ERROR' });
      showPobItem(id);
    }
    patchPobButtons();
  }

  function onPobButtonClick(id) {
    if (!pobBuild) {
      drawer.openPobTab(); // the PoB tab, where the build is imported
      return;
    }
    const status = pobById.get(id)?.status;
    if (!status || status === 'error') comparePobItem(id);
    else if (status !== 'pending') showPobItem(id);
  }

  async function importPobBuild(code) {
    drawer.update({ pobBusy: pobBuild ? '匯入中…' : '匯入中（首次啟動 PoB 約需數秒）…', pobError: '' });
    const res = await send(RUNTIME_TYPES.POB_SET_BUILD, { code });
    if (!res?.ok) {
      drawer.update({ pobBusy: '', pobError: res?.error || '匯入失敗' });
      return;
    }
    drawer.update({ pobBusy: '', pobEditing: false, pobCodeDraft: '', pobConfirmClear: false });
    drawer.notify('已匯入構築');
    // The storage listener may already have applied it.
    if (pobBuild?.id !== res.build.id) setPobBuild(res.build);
  }

  async function clearPobBuild() {
    await send(RUNTIME_TYPES.POB_CLEAR_BUILD);
    if (pobBuild) setPobBuild(null);
  }

  drawer.mount();
  pobModal.mount();
  drawer.update({ settings, bookmarks, history, currentLeague });

  async function handleUrlChange(urlString = window.location.href) {
    lastUrl = urlString;
    const nextLeague = detectLeagueFromUrl(urlString);
    if (nextLeague !== currentLeague) {
      await refreshRates(nextLeague);
    }

    const parsedUrl = parseTradePageUrl(urlString);
    const slugInfo = detectSearchSlugFromUrl(urlString);
    if (
      slugInfo &&
      (!lastCapturedSearch ||
        lastCapturedSearch.queryId !== slugInfo.queryId ||
        lastCapturedSearch.league !== slugInfo.league)
    ) {
      if (!chrome.runtime?.id) return;
      const decoded = await decodeTradeQuerySlug(slugInfo.queryId);
      if (!chrome.runtime?.id) return;
      if (
        lastCapturedSearch &&
        lastCapturedSearch.queryId === slugInfo.queryId &&
        lastCapturedSearch.league === slugInfo.league
      ) {
        return;
      }
      const isExchange = parsedUrl?.tab === 'exchange' || Boolean(decoded?.isExchange);
      const payload = !isExchange && decoded?.replayPayload ? decoded.replayPayload : null;
      const title = decoded?.summaryPayload
        ? summarizeQueryTitle(decoded.summaryPayload, dictionary)
        : isExchange
          ? '通貨市集'
          : '市集搜尋';
      if (decoded?.summaryPayload && !isExchange) {
        activeFilters = extractActiveFilters(decoded.summaryPayload);
      }
      await recordSearch({
        league: slugInfo.league,
        queryId: slugInfo.queryId,
        total: null,
        payload,
        title
      });
      if (decoded?.summaryPayload && !isExchange) {
        await repatchRows();
      }
    }
  }

  document.addEventListener('click', (event) => {
    const copyBtn = event.target?.closest?.('.poe2zh-copy-item');
    if (copyBtn) {
      event.preventDefault();
      event.stopPropagation();
      const id = copyBtn.closest('.row')?.getAttribute('data-id');
      if (id) onCopyItemClick(id);
      return;
    }
    const id = event.target?.closest?.('.poe2zh-pob-compare')?.closest('.row')?.getAttribute('data-id');
    if (id) onPobButtonClick(id);
  });

  // Click on any price equivalent badge cycles target currency
  document.addEventListener('click', async (event) => {
    const badge = event.target?.closest?.('.poe2zh-price-eq');
    if (!badge) return;
    const order = getCurrencyTargetCycle(currentGame);
    const nextTarget = order[(order.indexOf(settings.currencyTarget || 'dual') + 1) % order.length];
    await changeSettings({ currencyTarget: nextTarget });
  });

  document.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('.poe2zh-qf-btn');
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();

    const wrap = btn.closest('.poe2zh-qf-wrap');
    const statId = wrap?.getAttribute('data-poe2zh-stat-id') || '';
    const mode = btn.getAttribute('data-poe2zh-qf-mode') || '';
    if (!statId || !mode) return;

    const modEl = wrap.closest('[data-poe2zh-qf="1"]');
    const zhLabel = settings.displayMode !== 'en' ? modEl?.querySelector?.('.poe2zh-mod-zh')?.textContent?.trim() : '';
    const label = zhLabel || wrap.getAttribute('data-poe2zh-stat-label') || statId;
    const requestId = `qf_${++quickFilterSeq}`;
    const timer = setTimeout(() => {
      pendingQuickFilters.delete(requestId);
    }, 6000);

    pendingQuickFilters.set(requestId, { modEl, label, timer });
    postToMainWorld(BRIDGE_TYPES.QUICK_FILTER_REQUEST, { requestId, statId, mode, label });
  });

  // Listen to MAIN world bridge events
  window.addEventListener('message', async (event) => {
    if (!isValidBridgeMessage(event, POE2ZH_BRIDGE_SOURCE)) return;
    const { type, payload } = event.data;

    if (type === BRIDGE_TYPES.SEARCH_CAPTURED && payload) {
      let summaryPayload = payload.payload || null;
      let searchPayload = payload.payload || null;
      if (!searchPayload && payload.queryId) {
        const decoded = await decodeTradeQuerySlug(payload.queryId);
        if (decoded) {
          summaryPayload = decoded.summaryPayload;
          searchPayload = decoded.replayPayload;
        }
      }
      activeFilters = extractActiveFilters(summaryPayload);
      await recordSearch({
        league: payload.league,
        queryId: payload.queryId,
        total: payload.total,
        payload: searchPayload,
        title: summarizeQueryTitle(summaryPayload, dictionary)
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
          const clipText = tradeItemToClipboardText(rawEntry.item, currentGame);
          if (clipText) copyItems.set(normalized.id, clipText);
          const text = tradeItemToPobText(rawEntry.item, currentGame);
          const name = [rawEntry.item.name, rawEntry.item.typeLine].filter(Boolean).join(' ');
          if (text) pobItems.set(normalized.id, { name, text });
        }
      }
      await repatchRows();
    } else if (type === BRIDGE_TYPES.URL_CHANGED && payload?.url) {
      await handleUrlChange(payload.url);
    } else if (type === BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE && payload) {
      if (payload.ok && payload.queryId) {
        openTradeSearch(payload.league, payload.queryId);
      } else {
        drawer.notify(payload.error || '重播搜尋失敗');
      }
    } else if (type === BRIDGE_TYPES.QUICK_FILTER_RESPONSE && payload) {
      const pending = payload.requestId ? pendingQuickFilters.get(payload.requestId) : null;
      if (payload.requestId) pendingQuickFilters.delete(payload.requestId);
      if (pending?.timer) clearTimeout(pending.timer);
      const { text, tone } = formatQuickFilterFeedback({
        status: payload.status,
        mode: payload.mode,
        label: pending?.label || payload.statId,
        error: payload.error
      });
      drawer.notifyPage(text, tone);
      if (pending?.modEl?.isConnected) {
        flashModElement(pending.modEl, tone);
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
    if (gameKeys.pobBuild in changes) {
      const next = changes[gameKeys.pobBuild].newValue || null;
      // Another tab imported or removed a build; this tab's own change was already applied.
      if ((next?.id || null) !== (pobBuild?.id || null)) {
        setPobBuild(next);
      } else if (next && next.statsVersion !== pobBuild?.statsVersion) {
        pobBuild = next;
        drawer.update({ pobBuild });
      }
    }
    if (gameKeys.dictOverlay in changes) {
      const refreshed = await send(RUNTIME_TYPES.GET_INIT_STATE);
      if (refreshed?.ok && refreshed.dictionary) {
        dictionary = refreshed.dictionary;
        syncSearchIndexToMainWorld(dictionary);
        for (const root of getUiRoots(tradeRoot)) {
          patchUiLabels(document, root, dictionary, settings);
        }
        patchInputPlaceholders(tradeRoot, dictionary, settings);
        patchStatFilterTiers(document, tradeRoot, dictionary, settings);
      }
    }
  });

  // Debounced MutationObserver for SPA dynamic results, dropdown switches & static UI labels
  let patchScheduled = false;
  const OWN_NODES =
    '.poe2zh-ui-zh, .poe2zh-mod-zh, .poe2zh-item-zh, .poe2zh-add-zh, .poe2zh-req-zh, .poe2zh-price-eq, .poe2zh-weight-badge, .poe2zh-tier-wrap, .poe2zh-tier-select, .poe2zh-copy-item, .poe2zh-pob-compare, .poe2zh-qf-wrap, .poe2zh-qf-btn';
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
      // Inserting or removing one of our own nodes is not a page change.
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
        for (const root of getUiRoots(tradeRoot)) {
          patchUiLabels(document, root, dictionary, settings);
        }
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
    const build = (await pobStoredPromise)[gameKeys.pobBuild];
    if (build && !pobBuild) setPobBuild(build);
    const res = await pobPreloadPromise;
    if (res && !res.ok) drawer.update({ pobError: `PoB 引擎無法啟動：${res.error}` });
  })().catch((err) => console.warn('[poe2zh] PoB preload failed', err));
  for (const root of getUiRoots(tradeRoot)) {
    patchUiLabels(document, root, dictionary, settings);
  }
  patchInputPlaceholders(tradeRoot, dictionary, settings);
  patchStatFilterTiers(document, tradeRoot, dictionary, settings);
  for (const root of getUiRoots(tradeRoot)) {
    syncDisplayModeText(root, normalizeDisplayMode(settings.displayMode));
  }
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
