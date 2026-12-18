import { formatStatForClipboard, searchStatsBilingual } from '../core/translator.js';
import { openTradeSearch } from '../core/protocol.js';
import {
  DEFAULT_FOLDER_ID,
  addBookmark,
  addFolder,
  exportUserData,
  moveBookmark,
  removeBookmark,
  removeFolder,
  toggleFolderCollapsed,
  validateAndParseImport
} from '../core/bookmarks-history.js';

const DRAWER_CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
  color: #e6dfd3;
}
* { box-sizing: border-box; }
.backdrop {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 2147483639;
  background: rgba(0, 0, 0, 0.45);
}
@media (max-width: 1599px) {
  .backdrop.open { display: block; }
}
.toggle-tab {
  position: fixed;
  right: 0;
  top: 130px;
  z-index: 2147483640;
  background: #1a1c22;
  color: #eccb7e;
  border: 1px solid #9b7838;
  border-right: none;
  border-radius: 8px 0 0 8px;
  padding: 10px 8px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  writing-mode: vertical-rl;
  letter-spacing: 2px;
  box-shadow: -2px 4px 14px rgba(0,0,0,0.55);
}
.toggle-tab:hover { background: #262933; border-color: #e5b453; }
.drawer {
  position: fixed;
  top: 0;
  right: 0;
  width: 348px;
  max-width: 92vw;
  height: 100vh;
  z-index: 2147483641;
  background: #13151a;
  border-left: 1px solid #6e5528;
  box-shadow: -6px 0 24px rgba(0,0,0,0.7);
  display: flex;
  flex-direction: column;
  transform: translateX(100%);
  transition: transform 0.18s ease-out;
  font-size: 13px;
}
.drawer.open { transform: translateX(0); }
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: #1b1e26;
  border-bottom: 1px solid #3c3322;
}
.brand { font-weight: 700; color: #f0cf82; font-size: 14px; }
.close-btn {
  background: transparent;
  border: 1px solid #494e5c;
  color: #cfc9bc;
  border-radius: 4px;
  padding: 2px 8px;
  cursor: pointer;
}
.controls {
  padding: 8px 12px;
  background: #171a21;
  border-bottom: 1px solid #2b2f3a;
  display: grid;
  gap: 6px;
}
.ctrl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ctrl-pills {
  display: flex;
  gap: 4px;
  align-items: center;
}
.seg {
  display: inline-flex;
  border: 1px solid #404452;
  border-radius: 4px;
  overflow: hidden;
}
.seg button {
  background: #1f232c;
  color: #c5bfb4;
  border: none;
  padding: 3px 8px;
  font-size: 12px;
  cursor: pointer;
}
.seg button.active {
  background: #a97c2c;
  color: #111317;
  font-weight: 700;
}
.pill-btn {
  background: #232732;
  color: #e6dfd3;
  border: 1px solid #494f60;
  border-radius: 4px;
  padding: 3px 7px;
  font-size: 11.5px;
  cursor: pointer;
}
.pill-btn.active { border-color: #d6a449; color: #f2cf83; }
.rate-status {
  font-size: 11px;
  color: #a9afb9;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.rate-status.warn { color: #e89f61; }
.tabs {
  display: flex;
  border-bottom: 1px solid #2d313d;
  background: #16181f;
}
.tabs button {
  flex: 1;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #a5a096;
  padding: 8px 4px;
  font-size: 12.5px;
  cursor: pointer;
}
.tabs button.active {
  color: #f0cf82;
  border-bottom-color: #e5b453;
  font-weight: 600;
}
.toast-slot:empty { display: none; }
.toast {
  margin: 8px 12px 0;
  padding: 6px 8px;
  border-radius: 4px;
  background: #242a35;
  border-left: 3px solid #e5b453;
  font-size: 12px;
  color: #f3dfad;
}
.body {
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px;
}
.section-actions {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
input[type="text"], select {
  background: #1e222b;
  color: #eee8dc;
  border: 1px solid #444a58;
  border-radius: 4px;
  padding: 5px 8px;
  font-size: 12px;
}
.grow { flex: 1; min-width: 0; }
.primary-btn {
  background: #c8963e;
  color: #111317;
  border: none;
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.primary-btn:hover { background: #ddb05b; }
.folder {
  border: 1px solid #2d313c;
  border-radius: 6px;
  margin-bottom: 8px;
  background: #181b22;
}
.folder-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  background: #1e222b;
  cursor: pointer;
  font-weight: 600;
  color: #ebd08f;
}
.card {
  padding: 7px 8px;
  border-top: 1px solid #272b36;
  display: grid;
  gap: 4px;
}
.card-title { font-weight: 600; color: #f0ece3; word-break: break-word; }
.card-meta { font-size: 11px; color: #989fa9; }
.card-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.mini-btn {
  background: #242834;
  color: #ded7c9;
  border: 1px solid #3f4554;
  border-radius: 3px;
  padding: 2px 6px;
  font-size: 11px;
  cursor: pointer;
}
.mini-btn:hover { border-color: #c8963e; color: #f3d48a; }
.mini-btn.danger:hover { border-color: #d95d5d; color: #ff9c9c; }
.empty { color: #8c929c; font-size: 12px; text-align: center; padding: 20px 6px; }
`;

export function createShadowDrawer({
  doc,
  onSettingsChange,
  onBookmarksChange,
  onClearHistory,
  onReplaySearch,
  onRefreshRates
}) {
  const host = doc.createElement('div');
  host.id = 'poe2zh-drawer-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const state = {
    open: false,
    activeTab: 'bookmarks',
    settings: null,
    bookmarks: null,
    history: [],
    dictionary: null,
    currentSearch: null,
    currentLeague: 'Standard',
    rates: null,
    statQuery: '',
    bookmarkTitleDraft: '',
    newFolderDraft: '',
    toast: ''
  };

  let toastTimer = null;

  function el(tag, attrs = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else {
        node.setAttribute(k, v);
      }
    }
    for (const c of children) {
      if (c) node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    }
    return node;
  }

  function renderToastOnly() {
    toastSlotEl.replaceChildren();
    if (state.toast) {
      toastSlotEl.appendChild(el('div', { className: 'toast', textContent: state.toast }));
    }
  }

  function showToast(msg) {
    state.toast = msg;
    renderToastOnly();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toast = '';
      renderToastOnly();
    }, 3200);
  }

  function setDrawerOpen(nextOpen) {
    state.open = Boolean(nextOpen);
    drawerEl.classList.toggle('open', state.open);
    backdropEl.classList.toggle('open', state.open);
    tabBtnEl.textContent = state.open ? '收合助手' : 'PoE2 繁中助手';
    doc.documentElement?.classList?.toggle('poe2zh-drawer-open', state.open);
  }

  function searchButtons(entry, replayLabel) {
    return [
      entry.queryId
        ? el('button', {
            className: 'mini-btn',
            textContent: '開啟',
            onClick: () => openTradeSearch(entry.league, entry.queryId)
          })
        : null,
      entry.payload
        ? el('button', {
            className: 'mini-btn',
            textContent: replayLabel,
            onClick: () => onReplaySearch(state.currentLeague, entry.payload)
          })
        : null
    ];
  }

  function renderControls() {
    const s = state.settings || {};
    const modes = [
      ['bilingual', '雙顯'],
      ['zh', '純中'],
      ['en', '原文']
    ];
    const modeSeg = el(
      'div',
      { className: 'seg' },
      modes.map(([val, label]) =>
        el('button', {
          className: s.displayMode === val ? 'active' : '',
          textContent: label,
          onClick: () => onSettingsChange({ displayMode: val })
        })
      )
    );

    const hlBtn = el('button', {
      className: `pill-btn ${s.highlightEnabled !== false ? 'active' : ''}`,
      textContent: s.highlightEnabled !== false ? '高亮:開' : '高亮:關',
      onClick: () => onSettingsChange({ highlightEnabled: !(s.highlightEnabled !== false) })
    });

    const fxBtn = el('button', {
      className: `pill-btn ${s.currencyEnabled !== false ? 'active' : ''}`,
      textContent: s.currencyEnabled !== false ? '匯率:開' : '匯率:關',
      onClick: () => onSettingsChange({ currencyEnabled: !(s.currencyEnabled !== false) })
    });

    const targetSelect = el(
      'select',
      {
        onChange: (e) => onSettingsChange({ currencyTarget: e.target.value })
      },
      [
        ['dual', '雙基準 (Ex/Div)'],
        ['exalted', '崇高石 (Ex)'],
        ['divine', '神聖石 (Div)'],
        ['chaos', '混沌石 (Chaos)']
      ].map(([val, label]) => {
        const opt = el('option', { value: val, textContent: label });
        if ((s.currencyTarget || 'dual') === val) opt.selected = true;
        return opt;
      })
    );

    const r = state.rates;
    let rateText = `匯率 (${state.currentLeague}): 載入中`;
    let isWarn = false;
    if (r) {
      const timeStr = r.fetchedAt
        ? new Date(r.fetchedAt).toLocaleTimeString('zh-TW', { hour12: false })
        : '';
      if (r.status === 'ok') {
        rateText = `${r.league} · ${r.stale ? '已過期 ' : ''}${timeStr}`;
        isWarn = Boolean(r.stale);
      } else if (r.status === 'rate_limited') {
        rateText = r.stale ? `${r.league} · 限流退避中 (保留快取)` : `${r.league} · 限流退避中`;
        isWarn = true;
      } else if (r.status === 'empty') {
        rateText = `${r.league} · 暫無通貨行情`;
        isWarn = true;
      } else {
        rateText = `${r.league} · 匯率讀取失敗`;
        isWarn = true;
      }
    }

    const rateRow = el('div', { className: `rate-status ${isWarn ? 'warn' : ''}` }, [
      el('span', { textContent: rateText }),
      el('button', {
        className: 'mini-btn',
        textContent: '更新匯率',
        onClick: () => onRefreshRates(state.currentLeague)
      })
    ]);

    controlsEl.replaceChildren(
      el('div', { className: 'ctrl-row' }, [el('span', { textContent: '顯示' }), modeSeg]),
      el('div', { className: 'ctrl-row' }, [
        el('span', { textContent: '功能' }),
        el('div', { className: 'ctrl-pills' }, [hlBtn, fxBtn])
      ]),
      el('div', { className: 'ctrl-row' }, [el('span', { textContent: '換算基準' }), targetSelect]),
      rateRow
    );
  }

  function renderTabs() {
    tabsEl.replaceChildren(
      ...[
        ['bookmarks', `書籤 (${state.bookmarks?.bookmarks?.length || 0})`],
        ['history', `歷史 (${state.history.length})`],
        ['stats', '詞綴反查']
      ].map(([key, label]) =>
        el('button', {
          className: state.activeTab === key ? 'active' : '',
          textContent: label,
          onClick: () => {
            if (state.activeTab === key) return;
            state.activeTab = key;
            renderTabs();
            renderBody();
          }
        })
      )
    );
  }

  function renderBookmarksTab() {
    const bmState = state.bookmarks || { folders: [], bookmarks: [] };
    const titleInput = el('input', {
      type: 'text',
      className: 'grow',
      placeholder: '書籤名稱（預設自動摘要）',
      value: state.bookmarkTitleDraft || state.currentSearch?.title || '',
      onInput: (e) => {
        state.bookmarkTitleDraft = e.target.value;
      }
    });
    const folderSelect = el(
      'select',
      {},
      bmState.folders.map((f) => el('option', { value: f.id, textContent: f.name }))
    );

    const saveCurrentBtn = el('button', {
      className: 'primary-btn',
      textContent: '收藏目前搜尋',
      onClick: () => {
        if (!state.currentSearch) {
          showToast('請先在市集執行一次搜尋再收藏');
          return;
        }
        const next = addBookmark(bmState, {
          folderId: folderSelect.value,
          title: titleInput.value || state.currentSearch.title,
          league: state.currentSearch.league,
          queryId: state.currentSearch.queryId,
          payload: state.currentSearch.payload
        });
        state.bookmarkTitleDraft = '';
        onBookmarksChange(next);
        showToast('已加入書籤');
      }
    });

    const newFolderInput = el('input', {
      type: 'text',
      className: 'grow',
      placeholder: '新分類夾名稱',
      value: state.newFolderDraft || '',
      onInput: (e) => {
        state.newFolderDraft = e.target.value;
      }
    });
    const addFolderBtn = el('button', {
      className: 'pill-btn',
      textContent: '+ 分類',
      onClick: () => {
        if (!newFolderInput.value.trim()) return;
        const name = newFolderInput.value;
        state.newFolderDraft = '';
        newFolderInput.value = '';
        onBookmarksChange(addFolder(bmState, name));
      }
    });

    const fileInput = el('input', {
      type: 'file',
      accept: 'application/json',
      style: 'display:none',
      onChange: async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        const parsed = validateAndParseImport(text);
        if (!parsed.ok) {
          showToast(`匯入失敗：${parsed.error}`);
          return;
        }
        onBookmarksChange(parsed.bookmarksState, parsed.history);
        showToast(`匯入成功（${parsed.bookmarksState.bookmarks.length} 筆書籤）`);
      }
    });

    const exportBtn = el('button', {
      className: 'mini-btn',
      textContent: '匯出 JSON',
      onClick: () => {
        const json = exportUserData(bmState, state.history);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = el('a', {
          href: url,
          download: `poe2-trade-backup-${new Date().toISOString().slice(0, 10)}.json`
        });
        a.click();
        URL.revokeObjectURL(url);
      }
    });

    const importBtn = el('button', {
      className: 'mini-btn',
      textContent: '匯入 JSON',
      onClick: () => fileInput.click()
    });

    const folderNodes = bmState.folders.map((folder) => {
      const items = bmState.bookmarks.filter((b) => b.folderId === folder.id);
      const head = el(
        'div',
        {
          className: 'folder-head',
          onClick: () => onBookmarksChange(toggleFolderCollapsed(bmState, folder.id))
        },
        [
          el('span', { textContent: `${folder.collapsed ? '▸' : '▾'} ${folder.name} (${items.length})` }),
          folder.id !== DEFAULT_FOLDER_ID
            ? el('button', {
                className: 'mini-btn danger',
                textContent: '刪夾',
                onClick: (ev) => {
                  ev.stopPropagation();
                  onBookmarksChange(removeFolder(bmState, folder.id));
                }
              })
            : null
        ]
      );

      const children = [head];
      if (!folder.collapsed) {
        for (const bm of items) {
          const moveSel = el(
            'select',
            {
              onChange: (ev) => onBookmarksChange(moveBookmark(bmState, bm.id, ev.target.value))
            },
            bmState.folders.map((f) => {
              const o = el('option', { value: f.id, textContent: f.name });
              if (f.id === bm.folderId) o.selected = true;
              return o;
            })
          );
          children.push(
            el('div', { className: 'card' }, [
              el('div', { className: 'card-title', textContent: bm.title }),
              el('div', {
                className: 'card-meta',
                textContent: `${bm.league}${bm.payload ? '' : ' · 僅連結'}`
              }),
              el('div', { className: 'card-actions' }, [
                ...searchButtons(bm, '目前賽季重播'),
                moveSel,
                el('button', {
                  className: 'mini-btn danger',
                  textContent: '刪除',
                  onClick: () => onBookmarksChange(removeBookmark(bmState, bm.id))
                })
              ])
            ])
          );
        }
      }
      return el('div', { className: 'folder' }, children);
    });

    return el('div', {}, [
      el('div', { className: 'section-actions' }, [titleInput, folderSelect, saveCurrentBtn]),
      el('div', { className: 'section-actions' }, [newFolderInput, addFolderBtn, exportBtn, importBtn, fileInput]),
      ...folderNodes
    ]);
  }

  function renderHistoryTab() {
    const clearBtn = el('button', {
      className: 'mini-btn danger',
      textContent: '清空紀錄',
      onClick: () => onClearHistory()
    });

    if (!state.history.length) {
      return el('div', {}, [
        el('div', { className: 'section-actions' }, [clearBtn]),
        el('div', { className: 'empty', textContent: '尚無搜尋紀錄，搜尋一次後將自動記錄。' })
      ]);
    }

    const cards = state.history.map((h) => {
      const bmState = state.bookmarks || { folders: [], bookmarks: [] };
      const timeStr = new Date(h.ts).toLocaleString('zh-TW', { hour12: false });
      return el('div', { className: 'card' }, [
        el('div', { className: 'card-title', textContent: h.title }),
        el('div', {
          className: 'card-meta',
          textContent: `${h.league}${h.total !== null ? ` · ${h.total} 筆` : ''} · ${timeStr}`
        }),
        el('div', { className: 'card-actions' }, [
          ...searchButtons(h, '重播搜尋'),
          el('button', {
            className: 'mini-btn',
            textContent: '存為書籤',
            onClick: () => {
              onBookmarksChange(
                addBookmark(bmState, {
                  folderId: DEFAULT_FOLDER_ID,
                  title: h.title,
                  league: h.league,
                  queryId: h.queryId,
                  payload: h.payload
                })
              );
              showToast('已轉存至常用裝備書籤');
            }
          })
        ])
      ]);
    });

    return el('div', {}, [el('div', { className: 'section-actions' }, [clearBtn]), ...cards]);
  }

  function renderStatSearchTab() {
    const input = el('input', {
      type: 'text',
      className: 'grow',
      placeholder: '輸入中文或英文詞綴（例：最大生命、Lightning）',
      value: state.statQuery,
      onInput: (e) => {
        state.statQuery = e.target.value;
        renderResultsList();
      }
    });

    const listContainer = el('div', { className: 'stat-results' });

    function renderResultsList() {
      listContainer.replaceChildren();
      const hits = searchStatsBilingual(state.statQuery, state.dictionary, 25);
      if (!state.statQuery.trim()) {
        listContainer.appendChild(
          el('div', {
            className: 'empty',
            textContent: '輸入關鍵字即時反查繁中／英文詞綴，點擊可複製英文供市集篩選貼上。'
          })
        );
        return;
      }
      if (hits.length === 0) {
        listContainer.appendChild(el('div', { className: 'empty', textContent: '找不到符合詞綴' }));
        return;
      }
      for (const hit of hits) {
        listContainer.appendChild(
          el('div', { className: 'card' }, [
            el('div', { className: 'card-title', textContent: hit.tw }),
            el('div', { className: 'card-meta', textContent: `[${hit.type}] ${hit.en}` }),
            el('div', { className: 'card-actions' }, [
              el('button', {
                className: 'mini-btn',
                textContent: '複製英文詞綴',
                onClick: async () => {
                  await navigator.clipboard.writeText(formatStatForClipboard(hit.en));
                  showToast('已複製英文詞綴');
                }
              })
            ])
          ])
        );
      }
    }

    renderResultsList();
    return el('div', {}, [el('div', { className: 'section-actions' }, [input]), listContainer]);
  }

  function renderBody() {
    const prevScrollTop = bodyEl.scrollTop;
    const content =
      state.activeTab === 'bookmarks'
        ? renderBookmarksTab()
        : state.activeTab === 'history'
          ? renderHistoryTab()
          : renderStatSearchTab();
    bodyEl.replaceChildren(content);
    bodyEl.scrollTop = prevScrollTop;
  }

  const backdropEl = el('div', {
    className: 'backdrop',
    onClick: () => setDrawerOpen(false)
  });

  const tabBtnEl = el('button', {
    className: 'toggle-tab',
    textContent: 'PoE2 繁中助手',
    onClick: () => setDrawerOpen(!state.open)
  });

  const drawerHeader = el('div', { className: 'header' }, [
    el('span', { className: 'brand', textContent: 'PoE2 Trade 繁中助手' }),
    el('button', {
      className: 'close-btn',
      textContent: '✕',
      onClick: () => setDrawerOpen(false)
    })
  ]);

  const controlsEl = el('div', { className: 'controls' });
  const tabsEl = el('div', { className: 'tabs' });
  const toastSlotEl = el('div', { className: 'toast-slot' });
  const bodyEl = el('div', { className: 'body' });

  const drawerEl = el('aside', { className: 'drawer' }, [
    drawerHeader,
    controlsEl,
    tabsEl,
    toastSlotEl,
    bodyEl
  ]);

  shadow.appendChild(el('style', { textContent: DRAWER_CSS }));
  shadow.appendChild(backdropEl);
  shadow.appendChild(tabBtnEl);
  shadow.appendChild(drawerEl);

  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) {
      setDrawerOpen(false);
    }
  });

  return {
    mount() {
      if (!host.isConnected && doc.body) {
        doc.body.appendChild(host);
        renderControls();
        renderTabs();
        renderBody();
      }
    },
    update(patch) {
      const prevSearchId = state.currentSearch?.queryId;
      const shouldUpdateControls =
        'settings' in patch || 'rates' in patch || 'currentLeague' in patch;
      const shouldUpdateTabs = 'bookmarks' in patch || 'history' in patch;
      const shouldUpdateBody =
        (state.activeTab === 'bookmarks' &&
          ('bookmarks' in patch ||
            ('currentSearch' in patch && patch.currentSearch?.queryId !== prevSearchId))) ||
        (state.activeTab === 'history' && 'history' in patch) ||
        (state.activeTab === 'stats' && 'dictionary' in patch && !state.statQuery);

      Object.assign(state, patch);

      if (shouldUpdateControls) renderControls();
      if (shouldUpdateTabs) renderTabs();
      if (shouldUpdateBody) renderBody();
    },
    notify: showToast
  };
}
