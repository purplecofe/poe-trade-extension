import { MAX_HISTORY_ITEMS } from './protocol.js';
import { translateUiLabel } from './translator.js';

export const DEFAULT_FOLDER_ID = 'default';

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

export function toggleFolderCollapsed(state, folderId) {
  return {
    ...state,
    folders: state.folders.map((f) => (f.id === folderId ? { ...f, collapsed: !f.collapsed } : f))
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
  const filtered = current.filter(
    (item) => !(item.league === entry.league && item.queryId === entry.queryId && entry.queryId)
  );
  const nextEntry = {
    id: entry.id || `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    league: entry.league,
    queryId: entry.queryId || '',
    title: entry.title || '市集搜尋',
    total: typeof entry.total === 'number' ? entry.total : null,
    payload: entry.payload || null,
    ts: entry.ts || Date.now()
  };
  return [nextEntry, ...filtered].slice(0, maxItems);
}

export function summarizeQueryTitle(payload, dict) {
  const query = payload?.query;
  if (!query || typeof query !== 'object') return '市集搜尋';

  const parts = [];
  if (typeof query.name === 'string' && query.name) {
    parts.push(dict?.items?.[query.name] || query.name);
  }
  if (typeof query.type === 'string' && query.type) {
    parts.push(dict?.items?.[query.type] || query.type);
  }

  const category = query.filters?.type_filters?.filters?.category?.option;
  if (category) {
    parts.push(translateUiLabel(category, dict) || category);
  }

  const statNames = [];
  for (const group of query.stats || []) {
    if (!group || group.disabled) continue;
    for (const f of group.filters || []) {
      if (!f || f.disabled || !f.id) continue;
      const stat = dict?.stats?.[f.id];
      const label = (stat?.tw || stat?.en || f.id).replace(/\s*#\s*/g, '').trim();
      statNames.push(label);
      if (statNames.length >= 2) break;
    }
    if (statNames.length >= 2) break;
  }

  if (statNames.length > 0) {
    parts.push(statNames.join(' / '));
  }

  return parts.length > 0 ? parts.join(' · ') : '市集搜尋';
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
