import { MAX_HISTORY_ITEMS } from './protocol.js';
import { getCategoryLabel } from './tiers.js';
import { stripPoeMarkup, translateItemSearchLabel } from './translator.js';

export const DEFAULT_FOLDER_ID = 'default';
export const DEFAULT_HISTORY_TITLE = '市集搜尋';
export const EXCHANGE_HISTORY_TITLE = '通貨市集';

const MAX_QUERY_SLUG_BYTES = 256 * 1024;
const RARITY_LABELS = {
  unique: '傳奇物品',
  rare: '稀有物品',
  magic: '魔法物品',
  normal: '普通物品',
  nonunique: '非傳奇物品',
  uniquefoil: '貼箔傳奇'
};
const GZIP_HEADER_TOKEN_RE = /(?:^|[\s·，,/])H4sI[A-Za-z0-9+/_=-]{4,}/;
const RAW_STAT_ID_RE =
  /\b(?:explicit|implicit|pseudo|crafted|enchant|fractured|rune|desecrated|sanctum|skill|veiled|scourge|crucible|utility|mutated|imbued|augment|ultimatum|delve)\.(?:stat_\d+|pseudo_[a-z0-9_]+)\b/i;
const RAW_CATEGORY_ID_RE =
  /^(?:weapon|armour|accessory|gem|jewel|flask|map|currency|sanctum|tincture)\.[a-z0-9_]+$/i;

const statSuffixIndexCache = new WeakMap();

function getStatSuffixIndex(dict) {
  if (!dict?.stats || typeof dict.stats !== 'object') return null;
  const cached = statSuffixIndexCache.get(dict);
  if (cached && cached.statsRef === dict.stats) return cached.index;

  const index = new Map();
  for (const [id, entry] of Object.entries(dict.stats)) {
    if (!entry || (!entry.tw && !entry.en)) continue;
    const dotIdx = id.indexOf('.');
    if (dotIdx <= 0) continue;
    const pipeIdx = id.indexOf('|', dotIdx + 1);
    const suffix = pipeIdx >= 0 ? id.slice(dotIdx + 1, pipeIdx) : id.slice(dotIdx + 1);
    if (!suffix) continue;
    if (!index.has(suffix) || id.startsWith('explicit.')) {
      index.set(suffix, entry);
    }
  }

  statSuffixIndexCache.set(dict, { statsRef: dict.stats, index });
  return index;
}

function resolveStatEntry(statId, dict) {
  if (typeof statId !== 'string' || !statId || !dict?.stats) return null;
  if (dict.stats[statId]) return dict.stats[statId];

  const pipeIdx = statId.indexOf('|');
  const baseId = pipeIdx >= 0 ? statId.slice(0, pipeIdx) : statId;
  if (baseId !== statId && dict.stats[baseId]) return dict.stats[baseId];

  const dotIdx = baseId.indexOf('.');
  const suffix = dotIdx >= 0 ? baseId.slice(dotIdx + 1) : '';
  if (suffix) {
    return getStatSuffixIndex(dict)?.get(suffix) || null;
  }
  return null;
}

function extractQueryText(value) {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object' && typeof value.option === 'string') {
    return value.option.trim();
  }
  return '';
}

function resolveItemLabel(raw, dict) {
  return dict?.items?.[raw] || translateItemSearchLabel(raw, dict) || stripPoeMarkup(raw).trim();
}

function pushUniquePart(parts, value) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean && !parts.includes(clean)) parts.push(clean);
}

export async function decodeTradeQuerySlug(queryId) {
  if (typeof queryId !== 'string' || queryId.length < 20 || !queryId.startsWith('H4sI')) {
    return null;
  }
  try {
    const b64 = queryId.replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) return null;
    const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, '=');
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (bytes.length < 18 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return null;

    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_QUERY_SLUG_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }

    const text = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    if (parsed.exchange && typeof parsed.exchange === 'object') {
      return { summaryPayload: parsed, replayPayload: null, isExchange: true };
    }
    if (parsed.query && typeof parsed.query === 'object') {
      const isExchange = Array.isArray(parsed.query.want) || Array.isArray(parsed.query.have);
      return {
        summaryPayload: parsed,
        replayPayload: isExchange ? null : parsed,
        isExchange
      };
    }
    if (Array.isArray(parsed.want) || Array.isArray(parsed.have)) {
      return { summaryPayload: { exchange: parsed }, replayPayload: null, isExchange: true };
    }

    const replayPayload = { query: parsed, sort: { price: 'asc' } };
    return { summaryPayload: replayPayload, replayPayload, isExchange: false };
  } catch {
    return null;
  }
}

export function isGenericHistoryTitle(title) {
  if (typeof title !== 'string') return true;
  const trimmed = title.trim();
  return !trimmed || trimmed === DEFAULT_HISTORY_TITLE || trimmed === EXCHANGE_HISTORY_TITLE;
}

export function isBrokenHistoryTitle(title, entry = null) {
  if (typeof title !== 'string') return false;
  const trimmed = title.trim();
  if (!trimmed) return false;

  const qid = typeof entry?.queryId === 'string' ? entry.queryId.trim() : '';
  if (qid) {
    const qidPrefix = qid.slice(0, 12);
    const league = typeof entry?.league === 'string' ? entry.league.trim() : '';
    if (trimmed === qid || (qidPrefix.length >= 4 && trimmed === qidPrefix)) {
      return true;
    }
    if (
      league &&
      (trimmed === `${league} · ${qid}` ||
        (qidPrefix.length >= 4 && trimmed === `${league} · ${qidPrefix}`))
    ) {
      return true;
    }
  }

  if (GZIP_HEADER_TOKEN_RE.test(trimmed)) return true;
  if (RAW_STAT_ID_RE.test(trimmed)) return true;

  const firstSeg = trimmed.split(' · ')[0].trim();
  if (RAW_CATEGORY_ID_RE.test(firstSeg)) return true;

  return false;
}

export function sanitizeHistoryTitle(title, entry = null) {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  if (!trimmed || isBrokenHistoryTitle(trimmed, entry)) return DEFAULT_HISTORY_TITLE;
  return trimmed;
}

export function formatHistoryDisplay(entry, isOpen = false) {
  const displayTitle = sanitizeHistoryTitle(entry?.title, entry);
  const at = displayTitle.indexOf(' · ');
  const title = at > 0 ? displayTitle.slice(0, at) : displayTitle;
  const rawDetail = at > 0 ? displayTitle.slice(at + 3) : '';
  const detail = rawDetail && !isBrokenHistoryTitle(rawDetail, entry) ? rawDetail : '';
  const league = typeof entry?.league === 'string' ? entry.league.trim() : '';
  const showLeague = isOpen && league && league !== title && league !== detail ? league : '';
  const sub = [detail, showLeague].filter(Boolean).join('，');
  return { displayTitle, title, detail, sub };
}

export function createDefaultBookmarksState() {
  return {
    folders: [
      { id: DEFAULT_FOLDER_ID, name: '常用裝備', collapsed: false }
    ],
    bookmarks: []
  };
}

export function addFolder(state, name) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) return state;
  const folder = {
    id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    collapsed: false
  };
  return {
    ...state,
    folders: [...state.folders, folder]
  };
}

export function removeFolder(state, folderId) {
  if (folderId === DEFAULT_FOLDER_ID) return state;
  return {
    folders: state.folders.filter((f) => f.id !== folderId),
    bookmarks: state.bookmarks.map((b) =>
      b.folderId === folderId ? { ...b, folderId: DEFAULT_FOLDER_ID } : b
    )
  };
}

export function addBookmark(state, entry, now = Date.now()) {
  if (!entry || !entry.league || (!entry.queryId && !entry.payload)) return state;
  const folderId = state.folders.some((f) => f.id === entry.folderId)
    ? entry.folderId
    : DEFAULT_FOLDER_ID;
  const bookmark = {
    id: `b_${now}_${Math.random().toString(36).slice(2, 6)}`,
    folderId,
    title: (entry.title || '未命名搜尋').trim(),
    league: entry.league,
    queryId: entry.queryId || '',
    payload: entry.payload || null,
    createdAt: now
  };
  return {
    ...state,
    bookmarks: [bookmark, ...state.bookmarks]
  };
}

export function moveBookmark(state, bookmarkId, targetFolderId) {
  if (!state.folders.some((f) => f.id === targetFolderId)) return state;
  return {
    ...state,
    bookmarks: state.bookmarks.map((b) =>
      b.id === bookmarkId ? { ...b, folderId: targetFolderId } : b
    )
  };
}

export function removeBookmark(state, bookmarkId) {
  return {
    ...state,
    bookmarks: state.bookmarks.filter((b) => b.id !== bookmarkId)
  };
}

export function recordHistory(historyList, entry, maxItems = MAX_HISTORY_ITEMS) {
  if (!entry || !entry.league || (!entry.queryId && !entry.payload)) {
    return Array.isArray(historyList) ? historyList : [];
  }
  const current = Array.isArray(historyList) ? historyList : [];
  const matchesEntry = (item) =>
    Boolean(entry.queryId && item.league === entry.league && item.queryId === entry.queryId);
  const existing = current.find(matchesEntry) || null;
  const filtered = current.filter((item) => !matchesEntry(item));

  const incomingTitle = typeof entry.title === 'string' ? entry.title.trim() : '';
  const existingTitle = typeof existing?.title === 'string' ? existing.title.trim() : '';
  const isGoodTitle = (t, ctx) => Boolean(t) && !isBrokenHistoryTitle(t, ctx) && !isGenericHistoryTitle(t);
  const isUsableTitle = (t, ctx) => Boolean(t) && !isBrokenHistoryTitle(t, ctx);

  let title = DEFAULT_HISTORY_TITLE;
  if (isGoodTitle(incomingTitle, entry)) {
    title = incomingTitle;
  } else if (isGoodTitle(existingTitle, existing)) {
    title = existingTitle;
  } else if (isUsableTitle(incomingTitle, entry)) {
    title = incomingTitle;
  } else if (isUsableTitle(existingTitle, existing)) {
    title = existingTitle;
  }

  const total =
    typeof entry.total === 'number'
      ? entry.total
      : typeof existing?.total === 'number'
        ? existing.total
        : null;
  const payload =
    typeof entry.total === 'number'
      ? entry.payload || existing?.payload || null
      : existing?.payload || entry.payload || null;

  const nextEntry = {
    id: entry.id || existing?.id || `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    league: entry.league,
    queryId: entry.queryId || '',
    title,
    total,
    payload,
    ts: entry.ts || Date.now()
  };
  return [nextEntry, ...filtered].slice(0, maxItems);
}

function summarizeExchangeTitle(exchange, dict) {
  const resolveList = (ids) => {
    if (!Array.isArray(ids)) return [];
    const labels = [];
    for (const id of ids) {
      if (typeof id !== 'string' || !id) continue;
      const item = dict?.static?.[id];
      const label = (item?.tw || item?.en || '').trim();
      if (label && !labels.includes(label)) labels.push(label);
      if (labels.length >= 2) break;
    }
    return labels;
  };

  const want = resolveList(exchange.want);
  const have = resolveList(exchange.have);
  if (want.length > 0 && have.length > 0) {
    return `${EXCHANGE_HISTORY_TITLE} · ${want.join('、')} ← ${have.join('、')}`;
  }
  if (want.length > 0) return `${EXCHANGE_HISTORY_TITLE} · ${want.join('、')}`;
  if (have.length > 0) return `${EXCHANGE_HISTORY_TITLE} · ${have.join('、')}`;
  return EXCHANGE_HISTORY_TITLE;
}

export function summarizeQueryTitle(payload, dict) {
  const exchange =
    payload?.exchange && typeof payload.exchange === 'object'
      ? payload.exchange
      : payload?.query && (Array.isArray(payload.query.want) || Array.isArray(payload.query.have))
        ? payload.query
        : null;
  if (exchange) return summarizeExchangeTitle(exchange, dict);

  const query = payload?.query;
  if (!query || typeof query !== 'object') return DEFAULT_HISTORY_TITLE;

  const parts = [];
  const nameRaw = extractQueryText(query.name);
  const typeRaw = extractQueryText(query.type);
  const termRaw = extractQueryText(query.term);

  if (nameRaw) pushUniquePart(parts, resolveItemLabel(nameRaw, dict));
  if (typeRaw) pushUniquePart(parts, resolveItemLabel(typeRaw, dict));
  if (!nameRaw && !typeRaw && termRaw) pushUniquePart(parts, resolveItemLabel(termRaw, dict));

  const category = query.filters?.type_filters?.filters?.category?.option;
  const categoryLabel = getCategoryLabel(category, dict);
  if (categoryLabel) pushUniquePart(parts, categoryLabel);

  const collectStats = (includeNot, prefix = '') => {
    const names = [];
    for (const group of query.stats || []) {
      if (!group || group.disabled) continue;
      if (includeNot ? group.type !== 'not' : group.type === 'not') continue;
      for (const f of group.filters || []) {
        if (!f || f.disabled || !f.id) continue;
        const stat = resolveStatEntry(f.id, dict);
        if (!stat || (!stat.tw && !stat.en)) continue;
        const label = stripPoeMarkup(stat.tw || stat.en)
          .replace(/\s*#\s*/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!label) continue;
        const display = prefix ? `${prefix}${label}` : label;
        if (!names.includes(display)) names.push(display);
        if (names.length >= 2) break;
      }
      if (names.length >= 2) break;
    }
    return names;
  };

  let statNames = collectStats(false);
  if (statNames.length === 0) {
    statNames = collectStats(true, '排除 ');
  }
  if (statNames.length > 0) {
    pushUniquePart(parts, statNames.join(' / '));
  }

  if (parts.length === 0) {
    const rarity = query.filters?.type_filters?.filters?.rarity?.option;
    if (rarity && RARITY_LABELS[rarity]) {
      parts.push(RARITY_LABELS[rarity]);
    }
  }

  return parts.length > 0 ? parts.join(' · ') : DEFAULT_HISTORY_TITLE;
}

export async function repairHistoryEntry(entry, dict) {
  if (!entry || typeof entry !== 'object') return { entry, changed: false };
  let title = typeof entry.title === 'string' ? entry.title.trim() : '';
  let payload = entry.payload || null;
  let changed = false;

  if (!payload && entry.queryId) {
    const decoded = await decodeTradeQuerySlug(entry.queryId);
    if (decoded) {
      if (decoded.replayPayload) {
        payload = decoded.replayPayload;
        changed = true;
      }
      if (!title || isBrokenHistoryTitle(title, entry) || isGenericHistoryTitle(title)) {
        const nextTitle = summarizeQueryTitle(decoded.summaryPayload, dict);
        if (nextTitle !== title) {
          title = nextTitle;
          changed = true;
        }
      }
    }
  } else if (payload && (!title || isBrokenHistoryTitle(title, entry) || isGenericHistoryTitle(title))) {
    const nextTitle = summarizeQueryTitle(payload, dict);
    if (nextTitle !== title) {
      title = nextTitle;
      changed = true;
    }
  }

  if (!title || isBrokenHistoryTitle(title, entry)) {
    title = DEFAULT_HISTORY_TITLE;
    changed = true;
  }

  return { entry: changed ? { ...entry, title, payload } : entry, changed };
}

export async function repairHistoryList(historyList, dict) {
  if (!Array.isArray(historyList)) return { history: [], changed: false };
  const history = [];
  let changed = false;
  for (const entry of historyList) {
    const res = await repairHistoryEntry(entry, dict);
    history.push(res.entry);
    if (res.changed) changed = true;
  }
  return { history, changed };
}

export async function repairBookmarksState(bookmarksState, dict) {
  if (!bookmarksState || !Array.isArray(bookmarksState.bookmarks)) {
    return { bookmarksState, changed: false };
  }
  const bookmarks = [];
  let changed = false;
  for (const bm of bookmarksState.bookmarks) {
    if (!bm || !isBrokenHistoryTitle(bm.title, bm)) {
      bookmarks.push(bm);
      continue;
    }
    let payload = bm.payload || null;
    let nextTitle = '';
    if (payload) {
      nextTitle = summarizeQueryTitle(payload, dict);
    } else if (bm.queryId) {
      const decoded = await decodeTradeQuerySlug(bm.queryId);
      if (decoded) {
        if (decoded.replayPayload) payload = decoded.replayPayload;
        nextTitle = summarizeQueryTitle(decoded.summaryPayload, dict);
      }
    }
    if (!nextTitle || isBrokenHistoryTitle(nextTitle, bm)) {
      nextTitle = '未命名搜尋';
    }
    bookmarks.push({ ...bm, title: nextTitle, payload });
    changed = true;
  }
  return {
    bookmarksState: changed ? { ...bookmarksState, bookmarks } : bookmarksState,
    changed
  };
}

export function exportUserData(bookmarksState, historyList) {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      bookmarksState: bookmarksState || createDefaultBookmarksState(),
      history: Array.isArray(historyList) ? historyList : []
    },
    null,
    2
  );
}

export function validateAndParseImport(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, error: '匯入內容為空' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'JSON 格式錯誤' };
  }

  if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
    return { ok: false, error: '不支援的匯入檔案版本' };
  }

  const bm = parsed.bookmarksState;
  if (!bm || !Array.isArray(bm.folders) || !Array.isArray(bm.bookmarks)) {
    return { ok: false, error: '書籤資料結構不完整' };
  }

  const folders = bm.folders.filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string');
  if (!folders.some((f) => f.id === DEFAULT_FOLDER_ID)) {
    folders.unshift(...createDefaultBookmarksState().folders);
  }
  const folderIds = new Set(folders.map((f) => f.id));

  const bookmarks = bm.bookmarks
    .filter((b) => b && typeof b.league === 'string' && (typeof b.queryId === 'string' || b.payload))
    .map((b) => ({
      id: typeof b.id === 'string' ? b.id : `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      folderId: folderIds.has(b.folderId) ? b.folderId : DEFAULT_FOLDER_ID,
      title: typeof b.title === 'string' ? b.title : '匯入書籤',
      league: b.league,
      queryId: typeof b.queryId === 'string' ? b.queryId : '',
      payload: b.payload || null,
      createdAt: typeof b.createdAt === 'number' ? b.createdAt : Date.now()
    }));

  const history = Array.isArray(parsed.history)
    ? parsed.history
        .filter((h) => h && typeof h.league === 'string' && (typeof h.queryId === 'string' || h.payload))
        .slice(0, MAX_HISTORY_ITEMS)
    : [];

  return {
    ok: true,
    bookmarksState: { folders, bookmarks },
    history
  };
}
