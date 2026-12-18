export const POE2ZH_BRIDGE_SOURCE = 'poe2zh-main-world';
export const POE2ZH_ISOLATED_SOURCE = 'poe2zh-isolated-world';

export const BRIDGE_TYPES = {
  BRIDGE_READY: 'BRIDGE_READY',
  SEARCH_INDEX_SYNC: 'SEARCH_INDEX_SYNC',
  SEARCH_CAPTURED: 'SEARCH_CAPTURED',
  ITEMS_CAPTURED: 'ITEMS_CAPTURED',
  URL_CHANGED: 'URL_CHANGED',
  REPLAY_SEARCH_REQUEST: 'REPLAY_SEARCH_REQUEST',
  REPLAY_SEARCH_RESPONSE: 'REPLAY_SEARCH_RESPONSE',
  QUICK_FILTER_REQUEST: 'QUICK_FILTER_REQUEST',
  QUICK_FILTER_RESPONSE: 'QUICK_FILTER_RESPONSE'
};

export const RUNTIME_TYPES = {
  GET_INIT_STATE: 'GET_INIT_STATE',
  GET_POPUP_STATE: 'GET_POPUP_STATE',
  GET_CURRENCY_RATES: 'GET_CURRENCY_RATES',
  REFRESH_DICTIONARY: 'REFRESH_DICTIONARY',
  SAVE_SETTINGS: 'SAVE_SETTINGS',
  SAVE_BOOKMARKS: 'SAVE_BOOKMARKS',
  ADD_HISTORY: 'ADD_HISTORY',
  CLEAR_HISTORY: 'CLEAR_HISTORY',
  POB_SET_BUILD: 'POB_SET_BUILD',
  POB_CLEAR_BUILD: 'POB_CLEAR_BUILD',
  POB_PRELOAD: 'POB_PRELOAD',
  POB_COMPARE: 'POB_COMPARE'
};

// Messages from the service worker to the offscreen PoB engine carry this target.
export const POB_ENGINE_TARGET = 'poe2zh-pob-engine';

export const STORAGE_KEYS = {
  SETTINGS: 'poe2zh_settings',
  DICTIONARY: 'poe2zh_dict',
  RATES: 'poe2zh_rates',
  BOOKMARKS: 'poe2zh_bookmarks',
  HISTORY: 'poe2zh_history',
  BACKOFF: 'poe2zh_backoff',
  POB_BUILD: 'poe2zh_pob_build',
  POB_XML: 'poe2zh_pob_xml'
};

export const DEFAULT_SETTINGS = {
  displayMode: 'zh', // 'zh' | 'en'
  highlightEnabled: true,
  currencyEnabled: true,
  currencyTarget: 'dual' // 'dual' | 'exalted' | 'divine' | 'chaos'
};

export function normalizeDisplayMode(mode) {
  return mode === 'en' ? 'en' : 'zh';
}

export const MAX_HISTORY_ITEMS = 100;
export const RATES_TTL_MS = 15 * 60 * 1000;

export function isValidBridgeMessage(event, expectedSource = POE2ZH_BRIDGE_SOURCE) {
  if (!event || !event.data || typeof event.data !== 'object') return false;
  if (typeof window !== 'undefined' && event.source !== window) return false;
  return event.data.source === expectedSource && typeof event.data.type === 'string';
}

export function getRealmPrefix() {
  return /\/trade2\/(?:search|exchange)\/poe2\//i.test(window.location.pathname) ? 'poe2/' : '';
}

export function openTradeSearch(league, queryId) {
  window.location.href = `https://www.pathofexile.com/trade2/search/${getRealmPrefix()}${encodeURIComponent(league)}/${encodeURIComponent(queryId)}`;
}

export function transformStatFuzzyInput(value, inputType = '') {
  if (typeof value !== 'string' || !value) return null;
  if (value === '~' && /^delete/i.test(inputType)) return '';
  if (value.startsWith('~') || value.startsWith('"')) return null;
  if (/[\u4e00-\u9fff]/.test(value)) return null;
  return `~${value}`;
}

export const IME_POST_COMPOSITION_GUARD_MS = 100;

export function shouldBlockImeEnter(event, imeState, nowMs = 0) {
  if (!event) return false;
  const isEnterKey =
    event.key === 'Enter' ||
    event.code === 'Enter' ||
    event.code === 'NumpadEnter' ||
    event.keyCode === 13;
  if (!isEnterKey) return false;
  if (event.isComposing === true || event.keyCode === 229 || imeState?.isComposing === true) {
    return true;
  }
  const endAt = imeState?.lastCompositionEndAt;
  return (
    Number.isFinite(endAt) &&
    nowMs >= endAt &&
    nowMs - endAt < IME_POST_COMPOSITION_GUARD_MS
  );
}
