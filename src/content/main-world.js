import {
  BRIDGE_TYPES,
  POE2ZH_BRIDGE_SOURCE,
  POE2ZH_ISOLATED_SOURCE,
  getRealmPrefix,
  isValidBridgeMessage,
  shouldBlockImeEnter,
  transformStatFuzzyInput
} from '../core/protocol.js';
import { filterBilingualOptions } from '../core/translator.js';

const SEARCH_PATH_RE = /\/api\/trade2\/search\/(?:poe2\/)?([^/?#]+)/i;
const FETCH_PATH_RE = /\/api\/trade2\/fetch\//;
const MAX_PENDING_CAPTURES = 50;
let bridgeReady = false;
const pendingCaptures = [];
let bilingualSearchIndex = null;
let vueMultiselectPatched = false;
let patchRetryTimer = null;

function makeBilingualFilterWrapper(origFn) {
  if (typeof origFn !== 'function' || origFn.__poe2zhWrapped) return origFn;
  const wrapped = function poe2zhFilterOptions(options, search, label, customLabel) {
    if (!search || !bilingualSearchIndex) {
      return origFn.call(this, options, search, label, customLabel);
    }
    const getEnLabel = (opt) =>
      typeof customLabel === 'function'
        ? customLabel(opt, label)
        : typeof opt === 'string'
          ? opt
          : opt?.[label] ?? opt?.text ?? '';
    return filterBilingualOptions(
      options,
      search,
      getEnLabel,
      bilingualSearchIndex,
      this?.filteringSortFunc
    );
  };
  wrapped.__poe2zhWrapped = true;
  return wrapped;
}

function installVueMultiselectPatch() {
  try {
    const app = document.getElementById('trade')?.__vue_app__;
    const rootVnode = app?._container?._vnode;
    if (!rootVnode) return false;

    const seen = new WeakSet();
    let count = 0;

    const walk = (vnode) => {
      if (!vnode || typeof vnode !== 'object' || seen.has(vnode)) return;
      seen.add(vnode);

      const comp = vnode.component;
      if (comp && typeof comp.ctx?.filterOptions === 'function') {
        const owners = [...(comp.type?.mixins || []), comp.type].filter(Boolean);
        for (const owner of owners) {
          if (typeof owner?.methods?.filterOptions === 'function') {
            owner.methods.filterOptions = makeBilingualFilterWrapper(owner.methods.filterOptions);
          }
        }
        if (!comp.ctx.filterOptions.__poe2zhWrapped) {
          const origInstanceFn = comp.ctx.filterOptions;
          const boundFn = makeBilingualFilterWrapper(origInstanceFn).bind(comp.proxy || comp.ctx);
          boundFn.__poe2zhWrapped = true;
          comp.ctx.filterOptions = boundFn;
        }
        count++;
      }

      if (comp?.subTree) walk(comp.subTree);
      if (Array.isArray(vnode.children)) vnode.children.forEach(walk);
      if (Array.isArray(vnode.dynamicChildren)) vnode.dynamicChildren.forEach(walk);
    };

    walk(rootVnode);
    if (count > 0) {
      vueMultiselectPatched = true;
      return true;
    }
  } catch {
    // Non-fatal: keep auto-'~' fallback active
  }
  return false;
}

function scheduleVueMultiselectPatch() {
  if (patchRetryTimer) {
    clearTimeout(patchRetryTimer);
    patchRetryTimer = null;
  }
  if (installVueMultiselectPatch()) return;

  let attempts = 0;
  const retry = () => {
    attempts++;
    if (installVueMultiselectPatch() || attempts >= 10) {
      patchRetryTimer = null;
      return;
    }
    patchRetryTimer = setTimeout(retry, 250);
  };
  patchRetryTimer = setTimeout(retry, 250);
}

function postToIsolated(type, payload) {
  window.postMessage(
    {
      source: POE2ZH_BRIDGE_SOURCE,
      type,
      payload
    },
    window.location.origin
  );
}

function emitCapture(type, payload) {
  if (!bridgeReady) {
    if (pendingCaptures.length >= MAX_PENDING_CAPTURES) {
      pendingCaptures.shift();
    }
    pendingCaptures.push({ type, payload });
    return;
  }
  postToIsolated(type, payload);
}

function safeJsonParse(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function handleCapturedSearch(url, requestBodyText, responseJson) {
  const match = SEARCH_PATH_RE.exec(url);
  if (!match || !responseJson || !responseJson.id) return;
  const league = decodeURIComponent(match[1]);
  const payload = safeJsonParse(requestBodyText);
  emitCapture(BRIDGE_TYPES.SEARCH_CAPTURED, {
    league,
    queryId: responseJson.id,
    total: typeof responseJson.total === 'number' ? responseJson.total : null,
    payload
  });
}

function handleCapturedFetch(url, responseJson) {
  if (!FETCH_PATH_RE.test(url) || !responseJson || !Array.isArray(responseJson.result)) return;
  emitCapture(BRIDGE_TYPES.ITEMS_CAPTURED, {
    items: responseJson.result
  });
}

// Notify isolated world on SPA pushState / replaceState / popstate navigation
for (const methodName of ['pushState', 'replaceState']) {
  const originalHistoryFn = history[methodName];
  if (typeof originalHistoryFn === 'function') {
    history[methodName] = function wrappedHistory() {
      const ret = originalHistoryFn.apply(this, arguments);
      postToIsolated(BRIDGE_TYPES.URL_CHANGED, { url: window.location.href });
      return ret;
    };
  }
}

window.addEventListener('popstate', () => {
  postToIsolated(BRIDGE_TYPES.URL_CHANGED, { url: window.location.href });
});

// Wrap window.fetch non-destructively so page behavior stays identical.
const originalFetch = window.fetch;
window.fetch = async function wrappedFetch(input, init) {
  const url = typeof input === 'string' ? input : input?.url || '';
  const method = (init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();

  let requestBodyText = null;
  if (method === 'POST' && SEARCH_PATH_RE.test(url) && typeof init?.body === 'string') {
    requestBodyText = init.body;
  }

  const response = await originalFetch.apply(this, arguments);

  try {
    if (response.ok && (SEARCH_PATH_RE.test(url) || FETCH_PATH_RE.test(url))) {
      const cloned = response.clone();
      const json = await cloned.json();
      if (SEARCH_PATH_RE.test(url) && method === 'POST') {
        handleCapturedSearch(url, requestBodyText, json);
      } else if (FETCH_PATH_RE.test(url)) {
        handleCapturedFetch(url, json);
      }
    }
  } catch {
    // Never break the host page if parsing fails.
  }

  return response;
};

// Wrap XMLHttpRequest as fallback in case PoE2 trade uses axios/XHR.
const origOpen = XMLHttpRequest.prototype.open;
const origSend = XMLHttpRequest.prototype.send;
const xhrMeta = new WeakMap();

XMLHttpRequest.prototype.open = function wrappedOpen(method, url) {
  xhrMeta.set(this, {
    method: String(method || 'GET').toUpperCase(),
    url: String(url || '')
  });
  return origOpen.apply(this, arguments);
};

XMLHttpRequest.prototype.send = function wrappedSend(body) {
  const meta = xhrMeta.get(this);
  if (meta && (SEARCH_PATH_RE.test(meta.url) || FETCH_PATH_RE.test(meta.url))) {
    const bodyText = typeof body === 'string' ? body : null;
    this.addEventListener('load', () => {
      if (this.status < 200 || this.status >= 300) return;
      const json = safeJsonParse(this.responseText);
      if (!json) return;
      if (SEARCH_PATH_RE.test(meta.url) && meta.method === 'POST') {
        handleCapturedSearch(meta.url, bodyText, json);
      } else if (FETCH_PATH_RE.test(meta.url)) {
        handleCapturedFetch(meta.url, json);
      }
    });
  }
  return origSend.apply(this, arguments);
};

// Replay a saved search payload using the page's authenticated session cookies.
window.addEventListener('message', async (event) => {
  if (!isValidBridgeMessage(event, POE2ZH_ISOLATED_SOURCE)) return;
  if (event.data.type === BRIDGE_TYPES.SEARCH_INDEX_SYNC && event.data.payload) {
    bilingualSearchIndex = event.data.payload;
    scheduleVueMultiselectPatch();
    return;
  }
  if (event.data.type === BRIDGE_TYPES.BRIDGE_READY) {
    bridgeReady = true;
    while (pendingCaptures.length > 0) {
      const next = pendingCaptures.shift();
      postToIsolated(next.type, next.payload);
    }
    return;
  }
  if (event.data.type !== BRIDGE_TYPES.REPLAY_SEARCH_REQUEST) return;

  const { league, payload } = event.data.payload || {};
  if (!league || !payload) return;

  try {
    const res = await originalFetch(
      `https://www.pathofexile.com/api/trade2/search/${getRealmPrefix()}${encodeURIComponent(league)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      }
    );

    if (res.status === 429) {
      postToIsolated(BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE, {
        ok: false,
        error: '官方市集請求過於頻繁 (429)，請稍後再試'
      });
      return;
    }

    if (!res.ok) {
      postToIsolated(BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE, {
        ok: false,
        error: `重播搜尋失敗 (HTTP ${res.status})`
      });
      return;
    }

    const data = await res.json();
    postToIsolated(BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE, {
      ok: true,
      league,
      queryId: data.id
    });
  } catch (err) {
    postToIsolated(BRIDGE_TYPES.REPLAY_SEARCH_RESPONSE, {
      ok: false,
      error: err?.message || '重播搜尋連線失敗'
    });
  }
});

// Fallback: auto-prepend '~' in Stat Filter search inputs only if Vue multiselect patch did not attach
document.addEventListener(
  'input',
  (event) => {
    if (vueMultiselectPatched) return;
    const inp = event.target;
    if (!inp || inp.tagName !== 'INPUT' || event.isComposing) return;
    if (!inp.closest?.('.filter-select-mutate')) return;
    const next = transformStatFuzzyInput(inp.value, event.inputType || '');
    if (next === null || next === inp.value) return;
    const start = inp.selectionStart;
    const end = inp.selectionEnd;
    const delta = next.length - inp.value.length;
    inp.value = next;
    if (typeof start === 'number' && typeof end === 'number') {
      const nextStart = Math.max(0, start + delta);
      const nextEnd = Math.max(0, end + delta);
      inp.setSelectionRange(nextStart, nextEnd);
    }
  },
  true
);

// Prevent CJK IME composition Enter from triggering vue-multiselect's Enter selection.
const imeState = {
  isComposing: false,
  lastCompositionEndAt: -Infinity
};

document.addEventListener(
  'compositionstart',
  () => {
    imeState.isComposing = true;
  },
  true
);

document.addEventListener(
  'compositionend',
  () => {
    imeState.isComposing = false;
    imeState.lastCompositionEndAt = performance.now();
  },
  true
);

document.addEventListener(
  'blur',
  () => {
    imeState.isComposing = false;
  },
  true
);

document.addEventListener(
  'keydown',
  (event) => {
    const target = event.target;
    if (!target || target.tagName !== 'INPUT') return;
    if (!target.closest?.('.multiselect')) return;
    if (shouldBlockImeEnter(event, imeState, performance.now())) {
      // Stop propagation only so the browser/IME still commits the composition text.
      event.stopPropagation();
    }
  },
  true
);
