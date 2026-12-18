import { formatStatForClipboard, searchStatsBilingual } from '../core/translator.js';
import { openTradeSearch } from '../core/protocol.js';
import { formatPct, formatSigned, trend } from '../core/pob-delta.js';
import {
  DEFAULT_FOLDER_ID,
  addBookmark,
  addFolder,
  exportUserData,
  moveBookmark,
  removeBookmark,
  removeFolder,
  validateAndParseImport
} from '../core/bookmarks-history.js';

const DRAWER_CSS = `
:host {
  all: initial;
  color-scheme: dark;
}
* { box-sizing: border-box; }
button, input, select { font: inherit; color: inherit; letter-spacing: inherit; }
button {
  flex: none;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
h2, p { margin: 0; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.backdrop {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 2147483639;
  background: rgba(0, 0, 0, 0.5);
}
@media (max-width: 1599px) {
  .backdrop.open { display: block; }
}
.toggle-tab, .drawer {
  font-family: "Inter Tight", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif;
  font-size: 13px;
  line-height: 1.5;
}
.toggle-tab {
  position: fixed;
  right: 0;
  top: 130px;
  z-index: 2147483640;
  width: 48px;
  height: 36px;
  background: #f3f3f0;
  color: #0b0b0b;
  font-size: 13px;
  font-weight: 600;
  text-align: center;
}
.toggle-tab:hover { background: #fff; }
.drawer {
  position: fixed;
  top: 0;
  right: 0;
  width: 348px;
  max-width: 100vw;
  height: 100vh;
  z-index: 2147483641;
  background: #0f0f10;
  color: #f3f3f0;
  border-left: 1px solid #2a2a2c;
  display: flex;
  flex-direction: column;
  visibility: hidden;
  transform: translateX(100%);
  transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s 0.22s;
}
.drawer.open { transform: none; visibility: visible; transition-delay: 0s; }
.nav {
  flex: none;
  display: flex;
  align-items: center;
  height: 48px;
  padding: 0 10px 0 20px;
  font-size: 13px;
  font-weight: 500;
}
.tabs { display: flex; gap: 18px; }
.tabs button { height: 32px; color: #8b8b86; }
.tabs button:hover, .tabs button.active { color: #f3f3f0; }
.close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-left: auto;
}
.head { flex: none; display: flex; align-items: flex-start; padding: 8px 20px 14px; }
.head h2 {
  font-size: 30px;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.03em;
  white-space: nowrap;
}
.count { margin: 2px 0 0 6px; color: #ff6a3d; font-size: 12px; font-weight: 600; line-height: 1; }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 2px 20px 16px; scrollbar-width: thin; }
.empty { color: #9b9b96; padding: 12px 0; }

.stack { display: flex; flex-direction: column; }
.card {
  flex: none;
  display: flex;
  flex-direction: column;
  padding: 0 14px 12px;
  border-radius: 12px;
  background: var(--step);
  box-shadow: 0 -1px 0 #4a4a4d, 0 -6px 14px rgba(0, 0, 0, 0.3);
}
.card:not(:last-child) { margin-bottom: -12px; }
.card:not(.on):hover { background: #343436; }
.card.on { background: #3a3a3c; }
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 42px;
}
.card-title, .card-detail { overflow: hidden; text-overflow: ellipsis; }
.card-title { flex: 0 1 auto; min-width: 0; font-size: 15px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; }
.card-detail { flex: 0 1 auto; min-width: 0; max-width: 50%; font-size: 12px; color: #aeaea9; }
.card.on .card-head { padding: 10px 0 4px; }
.card.on .card-title, .card.on .card-detail { white-space: normal; overflow-wrap: anywhere; }
.card.on .card-detail { color: #c9c9c4; }
.card-meta { font-size: 12px; color: #c9c9c4; overflow-wrap: anywhere; }
.card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 18px;
  padding: 8px 0 0;
  font-size: 13px;
  font-weight: 500;
}
.card-actions button { height: 28px; }
.card:not(:last-child) .card-actions { padding-bottom: 8px; }
.drawer :is(.card-actions, .row-actions, .links, .folders, .save-form) button:hover { color: #fff; text-decoration: underline; text-underline-offset: 4px; }

.row:not(:first-child), .body > .row { border-top: 1px solid #2a2a2c; }
.row-head {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  align-items: baseline;
  width: 100%;
  padding: 8px 0;
  font-size: 12px;
  white-space: normal;
}
.row-title { font-size: 14px; font-weight: 600; line-height: 1.3; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.row-sub { display: block; margin-top: 1px; font-size: 12px; font-weight: 400; letter-spacing: 0; color: #b5b5b0; }
.row-side { padding-left: 12px; color: #b5b5b0; }
.row-actions { display: flex; gap: 16px; padding: 0 0 10px 24px; }
.row-actions button { text-decoration: underline; text-underline-offset: 4px; }

input[type="text"] {
  width: 100%;
  border: 0;
  border-bottom: 1px solid #5c5c60;
  border-radius: 0;
  background: transparent;
}
input[type="text"]:focus-visible { outline: 0; border-bottom: 1px solid #f3f3f0; }
input::placeholder { color: #8b8b86; opacity: 1; }
.stat-input { height: 36px; font-size: 14px; }

.setting {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 42px;
  border-top: 1px solid #2a2a2c;
}
.setting > span { font-size: 13px; font-weight: 500; }
.seg { display: flex; }
.seg button { height: 26px; padding: 0 10px; color: #b5b5b0; font-weight: 500; }
.seg button.active { background: #f3f3f0; color: #0b0b0b; }
.switch { width: 34px; height: 20px; padding: 2px; border-radius: 10px; background: #3a3a3c; }
.switch::before { content: ""; display: block; width: 16px; height: 16px; border-radius: 50%; background: #b5b5b0; transition: transform 0.15s ease-out; }
.switch[aria-checked="true"] { background: #f3f3f0; }
.switch[aria-checked="true"]::before { background: #0b0b0b; transform: translateX(14px); }
select { height: 28px; border: 0; background: transparent; text-align: right; cursor: pointer; }
option { background: #19191a; color: #f3f3f0; }
.links { display: flex; flex-wrap: wrap; gap: 8px 16px; padding-top: 14px; border-top: 1px solid #2a2a2c; }
.rate-status { margin-top: 12px; font-size: 12px; color: #9b9b96; }
.rate-status.warn { color: #ff6a3d; }

.toast-slot { flex: none; }
.toast { margin: 0 20px; padding: 8px 0; border-top: 1px solid #2a2a2c; font-weight: 500; }
.folders {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 14px;
  max-height: 100px;
  overflow-y: auto;
  padding: 8px 20px;
}
.folders button { max-width: 100%; height: 28px; overflow: hidden; text-overflow: ellipsis; }
.pick { color: #8b8b86; }
.pick.active { color: #f3f3f0; }
.push { margin-left: auto; }
.folders input { flex: 1; width: auto; min-width: 0; height: 28px; }
.primary-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 0 18px 0 20px;
  background: #f3f3f0;
  color: #0b0b0b;
  font-size: 14px;
  font-weight: 600;
}
.primary-btn:hover { background: #fff; }
.primary-btn:focus-visible { outline-offset: -4px; }
.save-form {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 10px 20px 12px;
  border-top: 1px solid #2a2a2c;
  background: #19191a;
}
.save-form input { height: 34px; font-size: 14px; font-weight: 500; }
.save-folders { display: flex; flex-wrap: wrap; gap: 2px 14px; max-height: 84px; overflow-y: auto; }
.save-folders button { height: 26px; }
.save-actions { display: flex; gap: 16px; }
.save-actions button { height: 28px; }
.save-actions button[type="submit"] { font-weight: 600; text-decoration: underline; text-underline-offset: 5px; }
.pob-section { padding: 12px 0; border-top: 1px solid #2a2a2c; }
.pob-section:first-child { border-top: 0; padding-top: 4px; }
.pob-title { font-size: 15px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.pob-sub { margin-top: 2px; font-size: 12px; color: #b5b5b0; overflow-wrap: anywhere; }
.pob-code {
  display: block;
  width: 100%;
  height: 96px;
  margin: 8px 0;
  padding: 8px;
  border: 1px solid #3a3a3c;
  background: #19191a;
  color: inherit;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 11px;
  resize: vertical;
  word-break: break-all;
}
.pob-code:focus-visible { outline: 0; border-color: #f3f3f0; }
.pob-hint { font-size: 12px; color: #9b9b96; }
.pob-actions { display: flex; align-items: center; gap: 16px; }
.pob-actions .primary-btn { height: 36px; }
.pob-actions .primary-btn[disabled] { opacity: 0.6; cursor: progress; }
.pob-error { margin-top: 8px; font-size: 12px; color: #ff6a3d; }
.pob-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; margin-top: 10px; }
.pob-stat span { display: block; font-size: 11px; color: #9b9b96; }
.pob-stat b { font-size: 15px; font-weight: 600; }
.pob-slot { margin-top: 10px; padding: 8px 10px; background: #19191a; }
.pob-slot-head { display: flex; justify-content: space-between; gap: 8px; font-weight: 600; white-space: nowrap; }
.pob-slot-head span { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 400; color: #9b9b96; }
.pob-kv { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin-top: 6px; font-size: 12px; }
.pob-kv dt { color: #9b9b96; }
.pob-kv dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
.pob-up { color: #7fd17f; }
.pob-down { color: #e07a6a; }
.pob-warn { margin-top: 6px; font-size: 12px; color: #e0b04f; }
.pob-unparsed { margin: 6px 0 0; padding-left: 16px; font-size: 11px; color: #9b9b96; }
@media (prefers-reduced-motion: reduce) {
  .drawer, .switch::before { transition: none; }
}
`;

const TABS = [
  ['bookmarks', '書籤'],
  ['history', '歷史'],
  ['stats', '詞綴'],
  ['settings', '設定'],
  ['pob', 'PoB']
];
const CARD_STEPS = ['#19191a', '#202021', '#272728', '#2e2e30'];

// Auto-generated titles read "物品 · 詞綴"; show the two halves separately.
function splitTitle(title) {
  const at = title.indexOf(' · ');
  return at > 0 ? [title.slice(0, at), title.slice(at + 3)] : [title, ''];
}

function formatWhen(ts) {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
}

export function createShadowDrawer({
  doc,
  onSettingsChange,
  onBookmarksChange,
  onClearHistory,
  onReplaySearch,
  onRefreshRates,
  onPobImport,
  onPobClear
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
    openId: undefined, // undefined: first entry open, null: all closed
    folderFilter: null,
    movingId: null,
    saving: false,
    saveFolderId: DEFAULT_FOLDER_ID,
    bookmarkTitleDraft: '',
    addingFolder: false,
    newFolderDraft: '',
    confirmClear: false,
    toast: '',
    pobBuild: null, // { meta, stats } of the loaded build
    pobBusy: '', // progress text while importing
    pobError: '',
    pobEditing: false,
    pobCodeDraft: '',
    pobConfirmClear: false,
    pobItem: null // { name, summary } of the item whose 比較 button was clicked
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
    tabBtnEl.setAttribute('aria-expanded', String(state.open));
    doc.documentElement?.classList?.toggle('poe2zh-drawer-open', state.open);
  }

  // data-k identifies a control across re-renders so keyboard focus survives them
  function swap(container, nodes) {
    const key = shadow.activeElement?.dataset.k;
    container.replaceChildren(...nodes.filter(Boolean));
    if (!key) return;
    const next = [...container.querySelectorAll('[data-k]')].find((n) => n.dataset.k === key);
    if (next && next !== shadow.activeElement) next.focus({ preventScroll: true });
  }

  function btn(key, textContent, onClick, attrs = {}) {
    return el('button', { type: 'button', 'data-k': key, textContent, onClick, ...attrs });
  }

  function icon(size, d) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    const path = doc.createElementNS(ns, 'path');
    for (const [k, v] of Object.entries({
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.6,
      'aria-hidden': 'true'
    })) {
      svg.setAttribute(k, v);
    }
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  function getBookmarks() {
    return state.bookmarks || { folders: [], bookmarks: [] };
  }

  function getOpenId(entries) {
    return state.openId === undefined ? entries[0]?.id : state.openId;
  }

  function toggleEntry(id, isOpen) {
    state.openId = isOpen ? null : id;
    state.movingId = null;
    renderBody();
  }

  function selectTab(key) {
    state.activeTab = key;
    state.openId = undefined;
    state.movingId = null;
    state.confirmClear = false;
    bodyEl.scrollTop = 0;
    renderTabs();
    renderBody();
    renderFoot();
  }

  function searchButtons(entry) {
    return [
      entry.queryId
        ? btn(`open:${entry.id}`, '開啟', () => openTradeSearch(entry.league, entry.queryId))
        : null,
      entry.payload
        ? btn(`replay:${entry.id}`, '重播', () => onReplaySearch(state.currentLeague, entry.payload), {
            title: `在目前賽季（${state.currentLeague}）重新搜尋`
          })
        : null
    ];
  }

  function folderPicks(prefix, activeId, onPick) {
    return getBookmarks().folders.map((f) =>
      btn(`${prefix}:${f.id}`, f.name, () => onPick(f.id), {
        className: `pick ${f.id === activeId ? 'active' : ''}`,
        'aria-pressed': String(f.id === activeId)
      })
    );
  }

  function renderTabs() {
    swap(
      tabsEl,
      TABS.map(([key, label]) =>
        btn(`tab:${key}`, label, () => selectTab(key), {
          className: state.activeTab === key ? 'active' : '',
          'aria-pressed': String(state.activeTab === key)
        })
      )
    );
    const count = { bookmarks: getBookmarks().bookmarks.length, history: state.history.length }[
      state.activeTab
    ];
    headEl.replaceChildren(
      el('h2', { textContent: TABS.find(([key]) => key === state.activeTab)[1] }),
      el('span', { className: 'count', textContent: count === undefined ? '' : String(count) })
    );
  }

  function renderBookmarkCard(bm, index, isOpen) {
    const bmState = getBookmarks();
    const [title, detail] = splitTitle(bm.title);
    const head = btn(`card:${bm.id}`, '', () => toggleEntry(bm.id, isOpen), {
      className: 'card-head',
      'aria-expanded': String(isOpen)
    });
    head.append(
      el('span', { className: 'card-title', textContent: title }),
      el('span', { className: 'card-detail', textContent: detail })
    );
    const card = el(
      'article',
      {
        className: `card ${isOpen ? 'on' : ''}`,
        style: `--step: ${CARD_STEPS[Math.min(index, CARD_STEPS.length - 1)]}`
      },
      [head]
    );
    if (!isOpen) return card;

    const folderName = bmState.folders.find((f) => f.id === bm.folderId)?.name;
    card.append(
      el('div', {
        className: 'card-meta',
        textContent: [folderName, bm.league, bm.payload ? '' : '僅連結'].filter(Boolean).join('，')
      })
    );
    const actions =
      state.movingId === bm.id
        ? [
            ...folderPicks('move', bm.folderId, (folderId) => {
              state.movingId = null;
              onBookmarksChange(moveBookmark(bmState, bm.id, folderId));
            }),
            btn('move-cancel', '取消', () => {
              state.movingId = null;
              renderBody();
            })
          ]
        : [
            ...searchButtons(bm),
            bmState.folders.length > 1
              ? btn(`moving:${bm.id}`, '移動', () => {
                  state.movingId = bm.id;
                  renderBody();
                })
              : null,
            btn(`del:${bm.id}`, '刪除', () => {
              state.openId = undefined;
              onBookmarksChange(removeBookmark(bmState, bm.id));
            })
          ];
    card.append(el('div', { className: 'card-actions' }, actions));
    return card;
  }

  function renderBookmarksTab() {
    const { bookmarks } = getBookmarks();
    const visible = state.folderFilter
      ? bookmarks.filter((b) => b.folderId === state.folderFilter)
      : bookmarks;
    if (!visible.length) {
      return [
        el('div', {
          className: 'empty',
          textContent: bookmarks.length ? '這個分類還沒有書籤。' : '還沒有書籤。搜尋後按下方按鈕收藏。'
        })
      ];
    }
    const openId = getOpenId(visible);
    return [
      el(
        'div',
        { className: 'stack' },
        visible.map((bm, i) => renderBookmarkCard(bm, i, bm.id === openId))
      )
    ];
  }

  function renderRow({ id, index, title, sub, side, isOpen, actions }) {
    const head = btn(`row:${id}`, '', () => toggleEntry(id, isOpen), {
      className: 'row-head',
      'aria-expanded': String(isOpen)
    });
    head.append(
      el('span', { textContent: String(index + 1) }),
      el('span', { className: 'row-title' }, [
        title,
        sub ? el('span', { className: 'row-sub', textContent: sub }) : null
      ]),
      el('span', { className: 'row-side', textContent: side })
    );
    return el('div', { className: 'row' }, [
      head,
      isOpen ? el('div', { className: 'row-actions' }, actions) : null
    ]);
  }

  function renderHistoryTab() {
    if (!state.history.length) {
      return [el('div', { className: 'empty', textContent: '還沒有搜尋紀錄，搜尋後會自動記錄。' })];
    }
    const openId = getOpenId(state.history);
    return state.history.map((h, index) => {
      const [title, detail] = splitTitle(h.title);
      const isOpen = h.id === openId;
      return renderRow({
        id: h.id,
        index,
        title,
        sub: [detail, isOpen ? h.league : ''].filter(Boolean).join('，'),
        side: [typeof h.total === 'number' ? `${h.total} 筆` : '', formatWhen(h.ts)]
          .filter(Boolean)
          .join('，'),
        isOpen,
        actions: [
          ...searchButtons(h),
          btn(`keep:${h.id}`, '存為書籤', () => {
            onBookmarksChange(
              addBookmark(getBookmarks(), {
                folderId: DEFAULT_FOLDER_ID,
                title: h.title,
                league: h.league,
                queryId: h.queryId,
                payload: h.payload
              })
            );
            showToast('已存為書籤');
          })
        ]
      });
    });
  }

  function renderStatSearchTab() {
    const listContainer = el('div', { className: 'stat-results' });
    const input = el('input', {
      type: 'text',
      className: 'stat-input',
      'data-k': 'stat-query',
      'aria-label': '搜尋詞綴',
      placeholder: '輸入中文或英文',
      value: state.statQuery,
      onInput: (e) => {
        state.statQuery = e.target.value;
        state.openId = undefined;
        renderResultsList();
      }
    });

    function renderResultsList() {
      const hits = searchStatsBilingual(state.statQuery, state.dictionary, 25).map((hit, i) => ({
        ...hit,
        id: String(i)
      }));
      if (!hits.length) {
        listContainer.replaceChildren(
          el('div', {
            className: 'empty',
            textContent: state.statQuery.trim()
              ? '找不到符合的詞綴。'
              : '例如「最大生命」或 Lightning。複製英文後可貼到市集篩選。'
          })
        );
        return;
      }
      const openId = getOpenId(hits);
      listContainer.replaceChildren(
        ...hits.map((hit, index) =>
          renderRow({
            id: hit.id,
            index,
            title: hit.tw,
            sub: hit.en,
            side: hit.type,
            isOpen: hit.id === openId,
            actions: [
              btn(
                `copy:${hit.id}`,
                '複製英文',
                async () => {
                  await navigator.clipboard.writeText(formatStatForClipboard(hit.en));
                  showToast('已複製英文詞綴');
                },
                { className: 'copy-btn' }
              )
            ]
          })
        )
      );
    }

    renderResultsList();
    return [input, listContainer];
  }

  function describeRates() {
    const r = state.rates;
    if (!r) return { text: `${state.currentLeague} 匯率載入中`, warn: false };
    if (r.status === 'ok') {
      const time = r.fetchedAt ? `，${formatWhen(r.fetchedAt)} 更新` : '';
      return { text: `${r.league} 匯率${time}${r.stale ? '（已過期）' : ''}`, warn: Boolean(r.stale) };
    }
    if (r.status === 'rate_limited') {
      return {
        text: `${r.league} 匯率更新太頻繁，請稍後再試${r.stale ? '（沿用舊匯率）' : ''}`,
        warn: true
      };
    }
    return { text: `${r.league} ${r.status === 'empty' ? '暫無匯率' : '匯率讀取失敗'}`, warn: true };
  }

  function renderSettingsTab() {
    const s = state.settings || {};
    const setting = (label, control) =>
      el('div', { className: 'setting' }, [el('span', { textContent: label }), control]);
    const toggle = (key, label) => {
      const isOn = s[key] !== false;
      return setting(
        label,
        btn(`set:${key}`, '', () => onSettingsChange({ [key]: !isOn }), {
          className: 'switch',
          role: 'switch',
          'aria-label': label,
          'aria-checked': String(isOn)
        })
      );
    };

    const modeSeg = el(
      'div',
      { className: 'seg' },
      [
        ['bilingual', '雙顯'],
        ['zh', '純中'],
        ['en', '原文']
      ].map(([val, label]) =>
        btn(`mode:${val}`, label, () => onSettingsChange({ displayMode: val }), {
          className: s.displayMode === val ? 'active' : '',
          'aria-pressed': String(s.displayMode === val)
        })
      )
    );

    const targetSelect = el(
      'select',
      {
        'data-k': 'set:target',
        'aria-label': '換算成',
        onChange: (e) => onSettingsChange({ currencyTarget: e.target.value })
      },
      [
        ['dual', '崇高石與神聖石'],
        ['exalted', '崇高石'],
        ['divine', '神聖石'],
        ['chaos', '混沌石']
      ].map(([val, label]) => {
        const opt = el('option', { value: val, textContent: label });
        if ((s.currencyTarget || 'dual') === val) opt.selected = true;
        return opt;
      })
    );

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

    const exportData = () => {
      const json = exportUserData(getBookmarks(), state.history);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      el('a', {
        href: url,
        download: `poe2-trade-backup-${new Date().toISOString().slice(0, 10)}.json`
      }).click();
      URL.revokeObjectURL(url);
    };

    const rate = describeRates();
    return [
      setting('顯示', modeSeg),
      toggle('highlightEnabled', '命中高亮'),
      toggle('currencyEnabled', '匯率換算'),
      setting('換算成', targetSelect),
      el('div', { className: 'links' }, [
        btn('refresh-rates', '更新匯率', () => onRefreshRates(state.currentLeague), {
          className: 'refresh-rates'
        }),
        btn('export', '匯出備份', exportData),
        btn('import', '匯入備份', () => fileInput.click()),
        btn(
          'clear-history',
          state.confirmClear ? '確定清空歷史？' : '清空歷史',
          () => {
            state.confirmClear = !state.confirmClear;
            if (!state.confirmClear) {
              onClearHistory();
              showToast('已清空歷史');
            }
            renderBody();
          },
          { className: 'clear-history' }
        ),
        fileInput
      ]),
      el('p', { className: `rate-status ${rate.warn ? 'warn' : ''}`, textContent: rate.text })
    ];
  }

  function renderPobTab() {
    const build = state.pobBuild;
    const sections = [];

    if (!build || state.pobEditing) {
      const textarea = el('textarea', {
        className: 'pob-code',
        'data-k': 'pob-code',
        'aria-label': 'PoB 匯出碼',
        placeholder: '貼上 PoB 匯出碼',
        spellcheck: 'false',
        onInput: (e) => {
          state.pobCodeDraft = e.target.value;
        }
      });
      textarea.value = state.pobCodeDraft;
      sections.push(
        el('div', { className: 'pob-section' }, [
          el('p', { className: 'pob-title', textContent: build ? '更換構築' : '匯入構築' }),
          el('p', {
            className: 'pob-hint',
            textContent: '在 Path of Building 2 按「Import/Export Build」→「Generate」，複製匯出碼後貼在這裡。'
          }),
          textarea,
          el('div', { className: 'pob-actions' }, [
            btn('pob-import', state.pobBusy || '匯入', () => onPobImport(state.pobCodeDraft), {
              className: 'primary-btn',
              ...(state.pobBusy ? { disabled: 'true' } : {})
            }),
            build
              ? btn('pob-cancel', '取消', () => {
                  state.pobEditing = false;
                  state.pobError = '';
                  renderBody();
                })
              : null
          ]),
          state.pobError ? el('p', { className: 'pob-error', role: 'alert', textContent: state.pobError }) : null
        ])
      );
    }

    if (build) {
      const m = build.meta || {};
      const stat = (label, value) =>
        el('div', { className: 'pob-stat' }, [el('span', { textContent: label }), el('b', { textContent: value })]);
      const n = (v) => Math.round(v).toLocaleString('en-US');
      sections.push(
        el('div', { className: 'pob-section' }, [
          el('p', {
            className: 'pob-title',
            textContent: [m.ascendancy || m.className, m.level ? `Lv${m.level}` : ''].filter(Boolean).join(' · ')
          }),
          m.mainSkill ? el('p', { className: 'pob-sub', textContent: `主技能：${m.mainSkill}` }) : null,
          el('div', { className: 'pob-stats' }, [
            stat('命中 DPS', n(build.stats.TotalDPS)),
            stat('有效生命（EHP）', n(build.stats.TotalEHP)),
            stat('生命', n(build.stats.Life)),
            stat('能量護盾', n(build.stats.EnergyShield))
          ]),
          state.pobEditing
            ? null
            : el('div', { className: 'links', style: 'margin-top:12px' }, [
                btn('pob-edit', '更換構築', () => {
                  state.pobEditing = true;
                  state.pobCodeDraft = '';
                  renderBody();
                }),
                btn('pob-clear', state.pobConfirmClear ? '確定移除構築？' : '移除構築', () => {
                  state.pobConfirmClear = !state.pobConfirmClear;
                  if (!state.pobConfirmClear) onPobClear();
                  renderBody();
                })
              ])
        ])
      );
    }

    if (build) {
      sections.push(
        state.pobItem
          ? renderPobItem(state.pobItem)
          : el('p', { className: 'empty', textContent: '滑鼠移到搜尋結果上，點左下角的「比較」，查看換上該物品的完整差值。' })
      );
    }
    return sections;
  }

  function renderPobItem({ name, summary }) {
    const children = [el('p', { className: 'pob-title', textContent: name })];
    if (summary.status === 'unsupported') {
      children.push(el('p', { className: 'pob-sub', textContent: `PoB 不認得這件物品的基底（${summary.detail}），無法比較。` }));
    }
    if (summary.status === 'error') {
      children.push(el('p', { className: 'pob-error', textContent: `PoB 無法比較這件物品：${summary.detail || summary.error}` }));
    }
    if (summary.status === 'no-slot') {
      children.push(el('p', { className: 'pob-sub', textContent: '目前使用中的武器組沒有可以放這件物品的槽位。' }));
    }
    const tone = (v) => ({ up: 'pob-up', down: 'pob-down' })[trend(v)] || '';
    const row = (label, text, value) => [
      el('dt', { textContent: label }),
      el('dd', { className: tone(value), textContent: text })
    ];
    for (const d of summary.slots || []) {
      const resists = d.resists.filter((r) => Math.round(r.delta) !== 0);
      children.push(
        el('div', { className: 'pob-slot' }, [
          el('div', { className: 'pob-slot-head' }, [
            d.slotLabel,
            el('span', {
              textContent: d.replacing ? `取代 ${d.replacing}` : '空槽位',
              title: d.replacing || ''
            })
          ]),
          el('dl', { className: 'pob-kv' }, [
            ...row('命中 DPS', formatPct(d.dps), d.dps),
            ...row('EHP', formatPct(d.ehp), d.ehp),
            ...row('生命', formatSigned(d.life), d.life),
            ...row('能量護盾', formatSigned(d.energyShield), d.energyShield),
            ...resists.flatMap((r) => row(`${r.label}抗性`, `${formatSigned(r.delta)}%`, r.delta))
          ]),
          ...d.warnings.map((w) => el('p', { className: 'pob-warn', textContent: `⚠ ${w}` }))
        ])
      );
    }
    if (summary.unparsed?.length) {
      children.push(
        el('p', { className: 'pob-warn', textContent: `⚠ 以下 ${summary.unparsed.length} 行詞綴 PoB 尚未支援，差值未計入：` }),
        el('ul', { className: 'pob-unparsed' }, summary.unparsed.map((line) => el('li', { textContent: line })))
      );
    }
    return el('div', { className: 'pob-section' }, children);
  }

  function renderBody() {
    const prevScrollTop = bodyEl.scrollTop;
    const render = {
      bookmarks: renderBookmarksTab,
      history: renderHistoryTab,
      stats: renderStatSearchTab,
      settings: renderSettingsTab,
      pob: renderPobTab
    }[state.activeTab];
    swap(bodyEl, render());
    bodyEl.scrollTop = prevScrollTop;
  }

  function renderFolderBar() {
    const bmState = getBookmarks();
    if (state.addingFolder) {
      const input = el('input', {
        type: 'text',
        'data-k': 'folder-name',
        'aria-label': '分類名稱',
        placeholder: '分類名稱',
        value: state.newFolderDraft,
        onInput: (e) => {
          state.newFolderDraft = e.target.value;
        }
      });
      const close = () => {
        state.addingFolder = false;
        state.newFolderDraft = '';
        renderFoot();
      };
      return el(
        'form',
        {
          className: 'folders',
          style: 'margin: 0',
          onSubmit: (e) => {
            e.preventDefault();
            const name = state.newFolderDraft;
            if (!name.trim()) return;
            close();
            onBookmarksChange(addFolder(bmState, name));
          }
        },
        [input, el('button', { type: 'submit', textContent: '新增' }), btn('folder-cancel', '取消', close)]
      );
    }

    const setFilter = (id) => {
      state.folderFilter = id;
      state.openId = undefined;
      state.movingId = null;
      renderBody();
      renderFoot();
    };
    const canRemove = state.folderFilter && state.folderFilter !== DEFAULT_FOLDER_ID;
    return el('div', { className: 'folders' }, [
      btn('filter:all', '全部', () => setFilter(null), {
        className: `pick ${state.folderFilter ? '' : 'active'}`,
        'aria-pressed': String(!state.folderFilter)
      }),
      ...folderPicks('filter', state.folderFilter, setFilter),
      canRemove
        ? btn(
            'folder-remove',
            '刪除分類',
            () => {
              const id = state.folderFilter;
              setFilter(null);
              onBookmarksChange(removeFolder(bmState, id));
              showToast('已刪除分類，書籤移到「常用裝備」');
            },
            { className: 'push' }
          )
        : null,
      btn(
        'folder-add',
        '新增分類',
        () => {
          state.addingFolder = true;
          renderFoot();
          footEl.querySelector('[data-k="folder-name"]').focus();
        },
        { className: canRemove ? 'add-folder' : 'add-folder push' }
      )
    ]);
  }

  function startSaving() {
    if (!state.currentSearch) {
      showToast('請先在市集執行一次搜尋再收藏');
      return;
    }
    state.saving = true;
    state.saveFolderId = state.folderFilter || DEFAULT_FOLDER_ID;
    if (state.activeTab === 'bookmarks') renderFoot();
    else selectTab('bookmarks');
    footEl.querySelector('[data-k="save-name"]').focus();
  }

  function renderSaveForm() {
    const close = () => {
      state.saving = false;
      state.bookmarkTitleDraft = '';
      renderFoot();
    };
    return el(
      'form',
      {
        className: 'save-form',
        onSubmit: (e) => {
          e.preventDefault();
          const { title, league, queryId, payload } = state.currentSearch;
          const next = addBookmark(getBookmarks(), {
            folderId: state.saveFolderId,
            title: state.bookmarkTitleDraft.trim() || title,
            league,
            queryId,
            payload
          });
          state.folderFilter = null;
          state.openId = undefined;
          bodyEl.scrollTop = 0;
          close();
          onBookmarksChange(next);
          showToast('已加入書籤');
        }
      },
      [
        el('input', {
          type: 'text',
          'data-k': 'save-name',
          'aria-label': '書籤名稱',
          placeholder: state.currentSearch?.title || '書籤名稱',
          value: state.bookmarkTitleDraft,
          onInput: (e) => {
            state.bookmarkTitleDraft = e.target.value;
          }
        }),
        el(
          'div',
          { className: 'save-folders' },
          folderPicks('save', state.saveFolderId, (id) => {
            state.saveFolderId = id;
            renderFoot();
          })
        ),
        el('div', { className: 'save-actions' }, [
          el('button', { type: 'submit', textContent: '儲存' }),
          btn('save-cancel', '取消', close)
        ])
      ]
    );
  }

  function renderFoot() {
    const saveBtn = btn('save', '收藏目前搜尋', startSaving, { className: 'primary-btn' });
    saveBtn.append(icon(18, 'M12 4v16M4 12h16'));
    const onBookmarks = state.activeTab === 'bookmarks';
    swap(footEl, [
      onBookmarks ? renderFolderBar() : null,
      onBookmarks && state.saving ? renderSaveForm() : saveBtn
    ]);
  }

  const backdropEl = el('div', {
    className: 'backdrop',
    onClick: () => setDrawerOpen(false)
  });

  const tabBtnEl = el('button', {
    type: 'button',
    className: 'toggle-tab',
    textContent: '助手',
    title: 'PoE2 繁中助手',
    'aria-expanded': 'false',
    onClick: () => setDrawerOpen(!state.open)
  });

  const tabsEl = el('div', { className: 'tabs' });
  const closeBtnEl = el(
    'button',
    { type: 'button', className: 'close-btn', 'aria-label': '收合', onClick: () => setDrawerOpen(false) },
    [icon(16, 'M6 6l12 12M18 6L6 18')]
  );
  const headEl = el('div', { className: 'head' });
  const toastSlotEl = el('div', { className: 'toast-slot', role: 'status' });
  const bodyEl = el('div', { className: 'body' });
  const footEl = el('div', { className: 'foot', style: 'flex: none; display: flex; flex-direction: column' });

  const drawerEl = el('aside', { className: 'drawer', 'aria-label': 'PoE2 繁中助手' }, [
    el('nav', { className: 'nav', 'aria-label': '助手分頁' }, [tabsEl, closeBtnEl]),
    headEl,
    bodyEl,
    toastSlotEl,
    footEl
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
        renderTabs();
        renderBody();
        renderFoot();
      }
    },
    update(patch) {
      const prevSearchId = state.currentSearch?.queryId;
      Object.assign(state, patch);

      const shouldUpdateBody = {
        bookmarks: 'bookmarks' in patch,
        history: 'history' in patch,
        stats: 'dictionary' in patch && !state.statQuery,
        settings: 'settings' in patch || 'rates' in patch || 'currentLeague' in patch,
        pob: Object.keys(patch).some((k) => k.startsWith('pob'))
      }[state.activeTab];

      if ('bookmarks' in patch) {
        const hasFolder = (id) => state.bookmarks.folders.some((f) => f.id === id);
        if (!hasFolder(state.folderFilter)) state.folderFilter = null;
        if (!hasFolder(state.saveFolderId)) state.saveFolderId = DEFAULT_FOLDER_ID;
      }
      if ('bookmarks' in patch || 'history' in patch) renderTabs();
      if (shouldUpdateBody) renderBody();
      if ('bookmarks' in patch || (state.saving && state.currentSearch?.queryId !== prevSearchId)) {
        renderFoot();
      }
    },
    notify: showToast,
    // 比較 button: show one item's full comparison, or with null just the PoB tab (to import a build).
    showPobItem(pobItem) {
      state.pobItem = pobItem;
      if (state.activeTab !== 'pob') selectTab('pob');
      else renderBody();
      setDrawerOpen(true);
    }
  };
}
