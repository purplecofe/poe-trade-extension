import {
  BRIDGE_TYPES,
  POE2ZH_BRIDGE_SOURCE,
  POE2ZH_ISOLATED_SOURCE,
  isValidBridgeMessage,
  shouldBlockImeEnter,
  transformStatFuzzyInput
} from '../core/protocol.js';
import {
  buildTradeApiSearchUrl,
  isTradeApiFetch,
  matchTradeApiSearch
} from '../core/trade-site.js';
import { filterBilingualOptions } from '../core/translator.js';
import { applyQuickFilter } from '../core/quick-filter.js';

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

function isVueInstance(v) {
  return Boolean(
    v &&
      typeof v === 'object' &&
      !(typeof Node !== 'undefined' && v instanceof Node) &&
      ('$' in v || '$children' in v || '$store' in v)
  );
}

function walkVueComponents(visitor, maxNodes = 50000) {
  const seen = new WeakSet();
  let visited = 0;

  const visitVnode = (vnode) => {
    if (!vnode || typeof vnode !== 'object' || seen.has(vnode) || visited >= maxNodes) return;
    seen.add(vnode);
    visited += 1;

    const comp = vnode.component;
    if (comp && typeof comp === 'object' && !seen.has(comp)) {
      seen.add(comp);
      const vm = comp.proxy || comp.ctx;
      if (vm) visitor(vm, comp);
      if (comp.subTree) visitVnode(comp.subTree);
    }

    if (Array.isArray(vnode.children)) {
      for (const child of vnode.children) visitVnode(child);
    }
    if (Array.isArray(vnode.dynamicChildren)) {
      for (const child of vnode.dynamicChildren) visitVnode(child);
    }
    if (vnode.suspense?.activeBranch) {
      visitVnode(vnode.suspense.activeBranch);
    }
  };

  const visitVue2 = (vm) => {
    if (!isVueInstance(vm) || seen.has(vm) || visited >= maxNodes) return;
    seen.add(vm);
    visited += 1;
    visitor(vm, null);
    if (Array.isArray(vm.$children)) {
      for (const child of vm.$children) visitVue2(child);
    }
  };

  for (const root of getVueMountRoots()) {
    if (root.__vue_app__?._container?._vnode) {
      visitVnode(root.__vue_app__._container._vnode);
    }
    if (root._vnode) {
      visitVnode(root._vnode);
    }
  }
  const tradeEl = document.getElementById('trade');
  if (isVueInstance(window.app)) visitVue2(window.app);
  if (isVueInstance(tradeEl?.__vue__)) visitVue2(tradeEl.__vue__);
}

function findStatFilterVms() {
  let panel = null;
  const groups = [];
  const seenGroups = new Set();

  walkVueComponents((vm) => {
    if (!panel && typeof vm?.selectStatGroup === 'function') {
      panel = vm;
    }
    if (
      typeof vm?.selectFilter === 'function' &&
      typeof vm?.removeFilter === 'function' &&
      vm.group &&
      typeof vm.group === 'object' &&
      !seenGroups.has(vm)
    ) {
      seenGroups.add(vm);
      groups.push(vm);
    }
  });

  return { panel, groups };
}

function isStatStore(s) {
  return Boolean(
    s &&
      typeof s.commit === 'function' &&
      Array.isArray(s.state?.persistent?.stats)
  );
}

function getVueMountRoots() {
  const roots = [];
  const seenRoots = new Set();
  for (const el of [document.getElementById('trade'), ...document.querySelectorAll('[data-v-app]')]) {
    if (el && !seenRoots.has(el)) {
      seenRoots.add(el);
      roots.push(el);
    }
  }
  return roots;
}

function findVuexStore() {
  const candidates = [];
  for (const root of getVueMountRoots()) {
    candidates.push(
      root.__vue_app__?.config?.globalProperties?.$store,
      root.__vue_app__?._container?._vnode?.component?.proxy?.$store,
      root._vnode?.component?.proxy?.$store
    );
  }
  const tradeEl = document.getElementById('trade');
  candidates.push(window.app?.$store, tradeEl?.__vue__?.$store);

  for (const s of candidates) {
    if (isStatStore(s)) return s;
  }
  return null;
}

async function waitVueNextTick() {
  let vm = null;
  for (const root of getVueMountRoots()) {
    const candidate =
      root.__vue_app__?._container?._vnode?.component?.proxy ||
      root._vnode?.component?.proxy ||
      root.__vue__;
    if (typeof candidate?.$nextTick === 'function') {
      vm = candidate;
      break;
    }
  }
  if (typeof vm?.$nextTick === 'function') {
    await new Promise((resolve) => vm.$nextTick(resolve));
    return;
  }
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function installVueMultiselectPatch() {
  try {
    let count = 0;

    walkVueComponents((vm, comp) => {
      // Vue 3 exposes the component internals as `comp`; on Vue 2 the instance itself carries everything.
      const [options, instance, self] = comp
        ? [comp.type, comp.ctx, comp.proxy || comp.ctx]
        : [vm?.$options, vm, vm];
      if (typeof instance?.filterOptions !== 'function') return;

      for (const owner of [...(options?.mixins || []), options]) {
        if (typeof owner?.methods?.filterOptions === 'function') {
          owner.methods.filterOptions = makeBilingualFilterWrapper(owner.methods.filterOptions);
        }
      }
      if (!instance.filterOptions.__poe2zhWrapped) {
        const boundFn = makeBilingualFilterWrapper(instance.filterOptions).bind(self);
        boundFn.__poe2zhWrapped = true;
        instance.filterOptions = boundFn;
      }
      count++;
    });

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
  const match = matchTradeApiSearch(url);
  if (!match || !responseJson || !responseJson.id) return;
  const payload = safeJsonParse(requestBodyText);
  emitCapture(BRIDGE_TYPES.SEARCH_CAPTURED, {
    league: match.league,
    queryId: responseJson.id,
    total: typeof responseJson.total === 'number' ? responseJson.total : null,
    payload
  });
}

function handleCapturedFetch(url, responseJson) {
  if (!isTradeApiFetch(url) || !responseJson || !Array.isArray(responseJson.result)) return;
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
  if (method === 'POST' && matchTradeApiSearch(url)) {
    if (typeof init?.body === 'string') {
      requestBodyText = init.body;
    } else if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        requestBodyText = await input.clone().text();
      } catch {
        requestBodyText = null;
      }
    }
  }

  const response = await originalFetch.apply(this, arguments);

  try {
    const isSearch = Boolean(matchTradeApiSearch(url));
    const isFetch = isTradeApiFetch(url);
    if (response.ok && (isSearch || isFetch)) {
      const cloned = response.clone();
      const json = await cloned.json();
      if (isSearch && (method === 'POST' || (method === 'GET' && Array.isArray(json?.result)))) {
        handleCapturedSearch(url, requestBodyText, json);
      } else if (isFetch) {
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
  if (meta && (matchTradeApiSearch(meta.url) || isTradeApiFetch(meta.url))) {
    const bodyText = typeof body === 'string' ? body : null;
    this.addEventListener('load', () => {
      if (this.status < 200 || this.status >= 300) return;
      const json = safeJsonParse(this.responseText);
      if (!json) return;
      if (
        matchTradeApiSearch(meta.url) &&
        (meta.method === 'POST' || (meta.method === 'GET' && Array.isArray(json?.result)))
      ) {
        handleCapturedSearch(meta.url, bodyText, json);
      } else if (isTradeApiFetch(meta.url)) {
        handleCapturedFetch(meta.url, json);
      }
    });
  }
  return origSend.apply(this, arguments);
};

const quickFilterQueue = [];
let quickFilterDraining = false;

async function drainQuickFilterQueue() {
  if (quickFilterDraining) return;
  quickFilterDraining = true;
  try {
    while (quickFilterQueue.length > 0) {
      const job = quickFilterQueue.shift();
      let result;
      try {
        result = await applyQuickFilter({
          statId: job.statId,
          mode: job.mode,
          findVms: findStatFilterVms,
          getStore: findVuexStore,
          nextTick: waitVueNextTick
        });
      } catch (err) {
        result = { status: 'error', error: err?.message || '加入篩選失敗' };
      }
      postToIsolated(BRIDGE_TYPES.QUICK_FILTER_RESPONSE, {
        requestId: job.requestId,
        statId: job.statId,
        mode: job.mode,
        ...result
      });
    }
  } finally {
    quickFilterDraining = false;
    if (quickFilterQueue.length > 0) {
      drainQuickFilterQueue();
    }
  }
}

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
  if (event.data.type === BRIDGE_TYPES.QUICK_FILTER_REQUEST) {
    const { requestId, statId, mode } = event.data.payload || {};
    quickFilterQueue.push({ requestId, statId, mode });
    drainQuickFilterQueue();
    return;
  }
  if (event.data.type !== BRIDGE_TYPES.REPLAY_SEARCH_REQUEST) return;

  const { league, payload } = event.data.payload || {};
  if (!league || !payload) return;

  try {
    const res = await originalFetch(
      buildTradeApiSearchUrl(league, window.location.href),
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
