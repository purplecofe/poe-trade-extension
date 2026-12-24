import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');
const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  '/Users/kai.huang/.gemini/antigravity/brain/d4d97575-b021-4d85-895a-496cc0d8400f/scratch/e2e-screenshots';

export function buildMockTradeHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Path of Exile 2 Trade</title>
  <style>
    body { margin: 0; background: #0d0e12; color: #dcd6c8; font-family: Arial, sans-serif; font-size: 13px; }
    #trade { max-width: 1180px; margin: 0 auto; padding: 14px 20px 60px; }
    ul.nav-tabs { display: flex; gap: 16px; list-style: none; border-bottom: 1px solid #353944; padding: 0 0 8px; margin: 0 0 12px; }
    ul.nav-tabs a { color: #e2c785; text-decoration: none; font-weight: 700; }
    .search-panel { background: #161820; border: 1px solid #313541; padding: 12px; margin-bottom: 14px; }
    .search-bar { display: flex; gap: 8px; margin-bottom: 10px; align-items: center; }
    .search-bar .search-left { flex: 1; display: flex; gap: 6px; align-items: center; }
    .search-bar input { flex: 1; padding: 6px 10px; background: #0e1015; color: #eee; border: 1px solid #444a58; }
    .controls { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
    button { background: #262a35; color: #eee; border: 1px solid #555b6c; padding: 6px 12px; cursor: pointer; }
    button.search-btn { background: #7f5d24; border-color: #c8963e; font-weight: 700; }
    .search-advanced-pane { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
    .filter-group { background: #12141a; border: 1px solid #2b2f3a; padding: 8px; }
    .filter-group-header .title { font-weight: 700; color: #c7b897; margin-bottom: 6px; }
    .filter { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 3px 0; }
    .filter-title { color: #c8c2b6; font-size: 12px; padding: 2px 0; }
    .filter-tip { display: none; }
    .mutate-type { background: #3b2d1b; color: #f0cf82; padding: 1px 4px; font-style: normal; font-size: 11px; border-radius: 2px; }
    .filter-inputs { display: flex; gap: 4px; align-items: center; }
    .filter-inputs input { width: 54px; padding: 3px 6px; background: #0e1015; color: #eee; border: 1px solid #444a58; font-size: 11px; }
    .multiselect__single, .multiselect__placeholder { background: #0e1015; border: 1px solid #444a58; padding: 3px 8px; font-size: 12px; color: #dcd6c8; }
    .resultset { display: grid; gap: 10px; }
    .resultset > div.row {
      position: relative; display: flow-root;
      background: #15171e; border: 1px solid #2b303c; padding: 10px 12px;
    }
    .row .left { float: left; width: 130px; }
    .row .middle { float: left; width: calc(100% - 342px); }
    .row .right { float: right; width: 200px; }
    .newItemContainer { width: 94px; height: 141px; margin: 30px auto 0; background: #232733; }
    .hidden { display: none !important; }
    /* The trade site's own row buttons: absolute in .row, shown on row hover, 38px apart at the bottom. */
    #trade .results .row .refresh{background:#3d4f73;width:30px;height:30px;position:absolute;border:0;padding:0;top:8px;left:8px;display:none}
    #trade .results .row .copy{background:#3d7356;width:30px;height:30px;position:absolute;border:0;padding:0;bottom:8px;left:8px;display:none}
    #trade .results .row .searchBy{background:#73563d;width:30px;height:30px;position:absolute;border:0;padding:0;bottom:8px;left:8px;display:none}
    #trade .results .row .copy:not(.hidden)+.searchBy{left:46px}
    #trade .results .row:hover .refresh,#trade .results .row:hover .copy,#trade .results .row:hover .searchBy{display:block}
    .item-popup__header { border-bottom: 1px solid #2d323e; padding-bottom: 4px; margin-bottom: 6px; text-align: center; }
    .item-popup__header-line { font-weight: 700; color: #f6e07d; }
    .item-mod { padding: 2px 0; color: #88aaff; }
    .item-mod .lc.l, .item-mod .lc.r { color: #7e8797; font-size: 11px; margin-left: 6px; }
    .price-block { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .price { color: #e8c376; font-weight: 700; }
    .whisper-btn { font-size: 12px; margin-top: 6px; }
  </style>
</head>
<body>
  <div id="trade">
    <ul class="nav-tabs">
      <li class="menu-search active"><a href="#search"><span>Search Listed Items</span></a></li>
      <li class="menu-exchange"><a href="#exchange"><span>Bulk Item Exchange</span></a></li>
      <li class="menu-about"><a href="#about"><span>About</span></a></li>
      <li class="menu-settings"><a href="#settings"><span>Settings</span></a></li>
      <li class="menu-history"><a href="#history"><span>History</span></a></li>
    </ul>
    <section class="search-panel">
      <div class="search-bar">
        <div class="search-left">
          <input id="trade-search-input" type="text" placeholder="Search Items..." />
          <span class="multiselect__placeholder">Search Items...</span>
          <span class="multiselect__single">PoE2 - Conquerors of Wraeclast</span>
          <span class="multiselect__single">Instant Buyout</span>
          <div class="multiselect__content-wrapper" style="display:flex; gap:4px;">
            <span class="multiselect__option multiselect__option--group" id="opt-search-group"><span>Armour</span></span>
            <span class="multiselect__option" id="opt-search-ring"><span>Iron <strong>Ring</strong></span></span>
            <span class="multiselect__option" id="opt-search-unique"><span>The Wanderer Leather Vest</span></span>
          </div>
        </div>
        <button id="btn-fetch-search" class="btn search-btn"><span>Search</span></button>
        <button id="btn-xhr-search">XHR Search</button>
        <button id="btn-clear" class="btn clear-btn"><span>Clear</span></button>
      </div>
      <div class="controls">
        <button class="btn livesearch-btn"><span class="plus"></span><span>Activate Live Search</span></button>
        <button id="btn-scroll-more">Load More Items</button>
        <button id="btn-push-standard">PushState Standard</button>
        <button id="btn-push-hardcore">PushState Hardcore</button>
        <button id="btn-render-before-fetch">Render Row Before Fetch</button>
      </div>
      <div class="search-advanced-pane">
        <div class="filter-group">
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Type Filters</span></span></div>
          <div class="filter-group-body">
            <div class="filter"><div class="filter-title">Item Category</div><span class="multiselect__single" id="sel-category">Any</span><span class="multiselect__option" id="opt-filter-category"><div><span>Body Armour</span></div></span></div>
            <div class="filter"><div class="filter-title">Item Rarity</div><span class="multiselect__single" id="sel-rarity">Any</span><span class="multiselect__option" id="opt-filter-rare"><div><span>Rare</span></div></span></div>
            <div class="filter"><div class="filter-title">Item Level</div><div class="filter-inputs"><input placeholder="min" /><input placeholder="max" /></div></div>
            <div class="filter"><div class="filter-title">Item Quality</div><div class="filter-inputs"><input placeholder="min" /><input placeholder="max" /></div></div>
          </div>
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Equipment Filters</span></span></div>
          <div class="filter-group-body">
            <div class="filter"><div class="filter-title">Armour <div class="filter-tip"><p>Includes base value</p></div></div><div class="filter-inputs"><input placeholder="min" /><input placeholder="max" /></div></div>
          </div>
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Requirements</span></span></div>
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Endgame Filters</span></span></div>
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Miscellaneous</span></span></div>
        </div>
        <div class="filter-group">
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Trade Filters</span></span></div>
          <div class="filter-group-body">
            <div class="filter"><div class="filter-title">Seller Account</div><div class="filter-inputs"><input style="width:150px" placeholder="Enter account name..." /></div></div>
            <div class="filter"><div class="filter-title">Collapse Listings by Account</div><span class="multiselect__single">No</span></div>
            <div class="filter"><div class="filter-title">Listed</div><span class="multiselect__single">Any Time</span></div>
            <div class="filter"><div class="filter-title">Sale Type</div><span class="multiselect__single">Buyout or Fixed Price</span><span class="multiselect__option" id="opt-filter-sale"><div><span>Buyout or Fixed Price</span></div></span></div>
            <div class="filter"><div class="filter-title">Gold Fee</div><div class="filter-inputs"><input placeholder="min" /><input placeholder="max" /></div></div>
            <div class="filter"><div class="filter-title">Buyout Price</div><span class="multiselect__single">Exalted Orb Equivalent</span></div>
          </div>
          <div class="filter-group-header"><span class="filter-title filter-title-clickable"><span>Stat Filters</span></span></div>
          <div class="filter-group-body">
            <div class="filter"><div class="filter-title filter-title-clickable"><i class="mutate-type">pseudo</i> <span>+#% total to Fire Resistance</span></div></div>
            <div class="filter"><div class="filter-title">+# to maximum Life</div></div>
            <div class="filter"><span class="multiselect__placeholder">+ Add Stat Filter</span><div class="multiselect filter-select-mutate"><input id="stat-fuzzy-input" placeholder="+ Add Stat Filter" /><span id="stat-fuzzy-match"></span></div><span class="multiselect__option" id="opt-stat-cold"><i class="mutate-type">pseudo</i> <div><span>+#% total to Cold Resistance</span></div></span><span class="multiselect__option" id="opt-stat-abyss"><i class="mutate-type">implicit</i> <div><span><strong>Adds Abysses to a Map</strong> </span><span># use remaining</span></div></span></div>
          </div>
        </div>
      </div>
    </section>
    <div class="results">
      <h3 id="result-status">Showing 100 results (10000 matched)</h3>
      <div class="resultset" id="resultset"></div>
    </div>
    <div class="controls" style="justify-content:center; margin-top:10px;"><button class="btn load-more-btn"><span>Load More</span></button></div>
  </div>
  <script>
    (function () {
      const resultset = document.getElementById('resultset');
      const statusEl = document.getElementById('result-status');
      let currentLeague = decodeURIComponent((location.pathname.match(/\\/trade2\\/search\\/(?:poe2\\/)?([^/?#]+)/i) || [])[1] || 'Conquerors of Wraeclast');
      let nextBatchIndex = 0;
      let rendered = [];

      function renderItems(entries, startIndex = 0) {
        rendered.push(...entries);
        entries.forEach((entry, i) => {
          const row = document.createElement('div');
          row.className = 'row';
          row.setAttribute('data-id', entry.id);

          // Like the trade site: .copy is usually class-hidden and v-show'd off (inline display:none);
          // .searchBy is v-show'd off for items with nothing to filter by. Row 1 of each 3 shows .copy,
          // row 2 hides .searchBy.
          const k = resultset.children.length % 3;
          const left = document.createElement('div');
          left.className = 'left';
          left.innerHTML = '<button class="refresh" title="Refresh Item"></button>' +
            (k === 1 ? '<button class="copy" title="Copy Item"></button>'
              : '<button class="copy hidden" title="Copy Item" style="display: none;"></button>') +
            '<button class="searchBy" title="Filter by Item Stats"' + (k === 2 ? ' style="display: none;"' : '') +
            '></button><div class="newItemContainer"></div>';

          const mid = document.createElement('div');
          mid.className = 'middle';
          const headerHtml = entry.item.name
            ? '<div class="item-popup__header-line">' + entry.item.name + '</div><div class="item-popup__header-line">' + entry.item.baseType + '</div>'
            : '<div class="item-popup__header-line">' + entry.item.baseType + '</div>';
          mid.innerHTML = '<div class="item-popup__header">' + headerHtml + '</div><div>ilvl: ' + (entry.item.ilvl || 75) + '</div><div class="item-popup__property item-popup__property--requirements"><span class="lc">Requires: <span data-field="lvl"><span>Level</span> <span>51</span></span>, <span data-field="str"><span>45</span> <span>Str</span></span></span></div><div class="itemPopupAdditional"><span data-field="ar" class="s lc s aug">Armour<span class="colourAugmented">262</span></span> <span data-field="es" class="s lc s aug">Energy Shield<span class="colourAugmented">230</span></span></div>';

          (entry.item.implicitMods || []).forEach((m) => {
            const d = document.createElement('div');
            d.className = 'item-mod item-mod--implicit';
            const lc = document.createElement('span');
            lc.className = 's lc';
            lc.setAttribute('data-field', m.hash || '');
            lc.innerHTML = '<span>' + m.description + '</span>';
            d.appendChild(lc);
            mid.appendChild(d);
          });
          (entry.item.explicitMods || []).forEach((m, idx) => {
            const d = document.createElement('div');
            d.className = 'item-mod item-mod--explicit';
            const lc = document.createElement('span');
            lc.className = 's lc';
            lc.setAttribute('data-field', m.hash || '');
            lc.innerHTML = '<span>' + m.description + '</span>';
            d.appendChild(lc);
            // Include real PoE2 .lc.l and .lc.r tier/affix tags to verify zh mode preserves them!
            const lcL = document.createElement('span');
            lcL.className = 'lc l pr';
            lcL.textContent = 'P1 [40—79]';
            const lcR = document.createElement('span');
            lcR.className = 'lc r pr';
            lcR.textContent = 'Stout (≥24)';
            d.appendChild(lcL);
            d.appendChild(lcR);
            mid.appendChild(d);
          });

          const right = document.createElement('div');
          right.className = 'right price-block';
          const p = entry.listing?.price;
          right.innerHTML = '<div class="price" data-field="price"><span class="price-label">Asking Price:</span> ' +
            (p ? p.amount + ' <span class="currency-text"><span>' + p.currency + '</span></span>' : 'No price') +
            '</div><div class="info"><small>listed 45 minutes ago</small></div><div class="btn-group"><button class="btn direct-btn">Travel to Hideout</button><button class="btn ignore-btn">Ignore Player</button></div>';

          row.appendChild(left);
          row.appendChild(mid);
          row.appendChild(right);
          resultset.appendChild(row);
        });
      }

      const defaultPayload = {
        query: {
          status: { option: 'securable' },
          stats: [
            {
              type: 'weight',
              filters: [
                { id: 'explicit.stat_3299347043', value: { min: 40, weight: 2.5 } }
              ]
            }
          ]
        },
        sort: { price: 'asc' }
      };

      async function runFetchSearch() {
        resultset.innerHTML = '';
        rendered = [];
        nextBatchIndex = 0;
        const sRes = await fetch('/api/trade2/search/poe2/' + encodeURIComponent(currentLeague), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(defaultPayload)
        });
        const sData = await sRes.json();
        statusEl.textContent = 'Found ' + sData.total + ' results (' + sData.id + ')';
        const fRes = await fetch('/api/trade2/fetch/' + sData.result.slice(0, 10).join(',') + '?query=' + encodeURIComponent(sData.id));
        const fData = await fRes.json();
        renderItems(fData.result, 0);
      }

      function runXhrSearch() {
        resultset.innerHTML = '';
        rendered = [];
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/trade2/search/' + encodeURIComponent(currentLeague));
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onload = function () {
          const sData = JSON.parse(xhr.responseText);
          statusEl.textContent = 'XHR Found ' + sData.total + ' (' + sData.id + ')';
          const xhrFetch = new XMLHttpRequest();
          xhrFetch.open('GET', '/api/trade2/fetch/' + sData.result.slice(0, 5).join(',') + '?query=' + encodeURIComponent(sData.id));
          xhrFetch.onload = function () {
            const fData = JSON.parse(xhrFetch.responseText);
            renderItems(fData.result, 0);
          };
          xhrFetch.send();
        };
        xhr.send(JSON.stringify(defaultPayload));
      }

      async function loadMoreBatch() {
        nextBatchIndex += 1;
        const fRes = await fetch('/api/trade2/fetch/batch_' + nextBatchIndex + '?query=q_batch');
        const fData = await fRes.json();
        renderItems(fData.result, nextBatchIndex);
      }

      const mockStatOptions = [
        { id: 'explicit.stat_1050105434', type: 'explicit', text: '+# to maximum Mana' },
        { id: 'explicit.stat_2748665614', type: 'explicit', text: '#% increased maximum Mana' },
        { id: 'explicit.stat_3299347043', type: 'explicit', text: '+# to maximum Life' },
        { id: 'implicit.stat_2369421690', type: 'implicit', text: 'Adds Abysses to a Map \\n# use remaining' }
      ];
      const mockGroupedStatOptions = [
        {
          label: 'Explicit',
          entries: [
            { id: 'explicit.stat_2250533757', type: 'explicit', text: '#% increased Movement Speed' },
            { id: 'explicit.stat_3299347043', type: 'explicit', text: '+# to maximum Life' },
            { id: 'explicit.stat_1050105434', type: 'explicit', text: '+# to maximum Mana' },
            { id: 'explicit.stat_3362812763', type: 'explicit', text: '+#% of Armour also applies to Elemental Damage' },
            { id: 'explicit.stat_3325883026', type: 'explicit', text: '# Life Regeneration per second' },
            { id: 'explicit.stat_915769802', type: 'explicit', text: '+# to Stun Threshold' },
            { id: 'explicit.stat_3321629045', type: 'explicit', text: '#% increased Armour and Energy Shield' },
            { id: 'explicit.stat_3639275092', type: 'explicit', text: '#% reduced Attribute Requirements' },
            { id: 'explicit.stat_2481353198', type: 'explicit', text: '#% increased Block chance' },
            { id: 'explicit.stat_4220027924', type: 'explicit', text: '+#% to Cold Resistance' },
            { id: 'explicit.stat_2748665614', type: 'explicit', text: '#% increased maximum Mana' }
          ]
        },
        {
          label: 'Implicit',
          entries: [
            { id: 'implicit.stat_2369421690', type: 'implicit', text: 'Adds Abysses to a Map \\n# use remaining' }
          ]
        }
      ];
      const mockStore = {
        _mutations: { pushStatGroup: true, setStatFilter: true },
        state: {
          persistent: {
            stats: [{ type: 'and', filters: [] }]
          }
        },
        commit(name, payload) {
          if (name === 'pushStatGroup') {
            mockStore.state.persistent.stats.push({
              type: payload?.type || 'and',
              disabled: Boolean(payload?.disabled),
              filters: Array.isArray(payload?.filters) ? payload.filters.slice() : []
            });
            syncMockGroupVnodes();
          } else if (name === 'setStatFilter') {
            const target = mockStore.state.persistent.stats[payload?.group];
            if (target && payload?.value) {
              target.filters.push({ id: payload.value.id, value: payload.value.value || {}, disabled: false });
            }
          }
        }
      };
      const mockPanelProxy = {
        selectStatGroup(payload) {
          mockStore.commit('pushStatGroup', { type: payload?.type || 'and', filters: [] });
        }
      };
      const mockSubTree = { children: [] };
      function syncMockGroupVnodes() {
        const panelVnode = {
          component: {
            type: { name: 'item-filter-panel' },
            ctx: mockPanelProxy,
            proxy: mockPanelProxy
          }
        };
        const groupVnodes = mockStore.state.persistent.stats.map((group) => {
          const proxy = {
            group,
            availableOptions: mockGroupedStatOptions,
            selectFilter(entry) {
              if (!entry || !entry.id) return;
              group.filters.push({ id: entry.id, value: {}, disabled: false });
            },
            removeFilter(idx) {
              group.filters.splice(idx, 1);
            }
          };
          return {
            component: {
              type: { name: 'stat-filter-group' },
              ctx: proxy,
              proxy
            }
          };
        });
        mockSubTree.children = [panelVnode, ...groupVnodes];
      }
      syncMockGroupVnodes();
      window.__getMockStatGroups = () => JSON.parse(JSON.stringify(mockStore.state.persistent.stats));
      const mockMixin = {
        methods: {
          filterOptions: function origFilter(opts, q) {
            const s = (q || '').toLowerCase().trim();
            return s ? opts.filter((o) => o.text.toLowerCase().includes(s)) : opts;
          }
        }
      };
      const mockMsCtx = {
        filterOptions: mockMixin.methods.filterOptions,
        filteringSortFunc: null,
        $store: mockStore,
        $nextTick(cb) {
          setTimeout(cb, 0);
        }
      };
      document.getElementById('trade').__vue_app__ = {
        config: {
          globalProperties: {
            $store: mockStore
          }
        },
        _container: {
          _vnode: {
            component: {
              type: { mixins: [mockMixin], methods: {} },
              ctx: mockMsCtx,
              proxy: mockMsCtx,
              subTree: mockSubTree
            }
          }
        }
      };
      document.getElementById('stat-fuzzy-input').addEventListener('input', (ev) => {
        const val = ev.target.value;
        const out = document.getElementById('stat-fuzzy-match');
        const matched = mockMsCtx.filterOptions(mockStatOptions, val, 'text', (o) => o.text);
        out.textContent = matched.length > 0 ? matched.map((m) => m.id).join(',') : 'none';
      });
      window.__poe2zhMultiselectEnterCount = 0;
      document.querySelector('.multiselect.filter-select-mutate').addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') window.__poe2zhMultiselectEnterCount++;
      });
      document.getElementById('btn-fetch-search').addEventListener('click', runFetchSearch);
      document.getElementById('btn-xhr-search').addEventListener('click', runXhrSearch);
      document.getElementById('btn-scroll-more').addEventListener('click', loadMoreBatch);
      document.getElementById('btn-clear').addEventListener('click', () => { resultset.innerHTML = ''; rendered = []; });
      // Re-render every row from data, as Vue does when the results change.
      window.__mockRerender = () => {
        const entries = rendered;
        rendered = [];
        resultset.innerHTML = '';
        renderItems(entries);
      };
      document.getElementById('btn-push-standard').addEventListener('click', () => {
        currentLeague = 'Standard';
        history.pushState({}, '', '/trade2/search/Standard');
      });
      document.getElementById('btn-push-hardcore').addEventListener('click', () => {
        currentLeague = 'Hardcore';
        history.pushState({}, '', '/trade2/search/Hardcore');
      });
      document.getElementById('btn-render-before-fetch').addEventListener('click', async () => {
        // Simulate Vue rendering skeleton/row with data-id slightly BEFORE ITEMS_CAPTURED resolves
        const preId = 'pre_row_1';
        renderItems([{
          id: preId,
          listing: { price: { amount: 2, currency: 'divine' } },
          item: {
            name: 'PreRendered',
            baseType: 'Fortress Sabatons',
            ilvl: 80,
            explicitMods: [{ description: '+51 to maximum Life', hash: 'stat.explicit.stat_3299347043' }]
          }
        }], 99);
        await new Promise((r) => setTimeout(r, 120));
        await fetch('/api/trade2/fetch/' + preId + '?query=q_pre');
      });

      // If opened with a saved slug URL, auto-fetch items WITHOUT POST /search (real PoE2 behavior!)
      const slugMatch = location.pathname.match(/\\/trade2\\/search\\/(?:poe2\\/)?[^/]+\\/([^/?#]+)/i);
      if (slugMatch) {
        (async () => {
          const fRes = await fetch('/api/trade2/fetch/direct_slug_items?query=' + encodeURIComponent(slugMatch[1]));
          const fData = await fRes.json();
          renderItems(fData.result, 0);
        })();
      }
    })();
  </script>
</body>
</html>`;
}

export async function getServiceWorker(context) {
  const [sw] = context.serviceWorkers();
  return sw || context.waitForEvent('serviceworker', { timeout: 8000 });
}

export async function launchExtensionContext(userDataDir) {
  return chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1440, height: 900 },
    args: [
      '--headless=new',
      `--disable-extensions-except=${DIST}`,
      `--load-extension=${DIST}`,
      '--no-first-run',
      '--no-default-browser-check'
    ]
  });
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  const [fetchFixture, searchFixture, ninjaLeague, ninjaStandard, ninjaHardcore] = await Promise.all([
    fs.readFile(path.join(FIXTURES_DIR, 'fetch-items.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES_DIR, 'search-payload.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES_DIR, 'poe-ninja-league.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES_DIR, 'poe-ninja-standard.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES_DIR, 'poe-ninja-hardcore.json'), 'utf8').then(JSON.parse)
  ]);

  // Enrich fixture items with reduced polarity mod + untranslated stat + diverse currencies
  const baseEntries = fetchFixture.result.map((entry, idx) => {
    const clone = structuredClone(entry);
    if (idx === 0) {
      clone.listing.price = { type: '~b/o', amount: 250, currency: 'exalted' };
      clone.item.explicitMods.push({
        description: '+99 to Unmapped [Future|Stat]',
        domain: 'explicit',
        hash: 'stat.explicit.stat_unmapped_999999'
      });
    } else if (idx === 1) {
      clone.listing.price = { type: '~b/o', amount: 2, currency: 'divine' };
      clone.item.explicitMods.push({
        description: '30% reduced [Attributes|Attribute] Requirements',
        domain: 'explicit',
        hash: 'stat.explicit.stat_3639275092'
      });
    } else if (idx === 2) {
      clone.listing.price = { type: '~b/o', amount: 15, currency: 'chaos' };
    }
    return clone;
  });

  const batch60 = Array.from({ length: 60 }, (_, i) => {
    const template = structuredClone(baseEntries[i % baseEntries.length]);
    template.id = `batch_item_${i}`;
    template.item.id = template.id;
    return template;
  });

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-e2e-'));
  const findings = [];
  const report = {};
  let context = null;

  try {
    context = await launchExtensionContext(userDataDir);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: 'https://www.pathofexile.com'
    });

    const sw = await getServiceWorker(context);
    const extensionId = new URL(sw.url()).host;

    let poeNinjaRequestCount = 0;
    let poeNinjaForce429 = false;
    let replayForce429 = false;
    let searchCounter = 0;

    await context.route('https://www.pathofexile.com/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.includes('/api/trade2/search/') && method === 'POST') {
        if (replayForce429) {
          await route.fulfill({
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '45' },
            body: JSON.stringify({ error: { code: 3, message: 'Rate limit exceeded' } })
          });
          return;
        }
        searchCounter++;
        const queryId = `q_live_${searchCounter}`;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: queryId,
            total: 65,
            result: baseEntries.map((e) => e.id)
          })
        });
        return;
      }

      if (url.includes('/api/trade2/fetch/')) {
        if (url.includes('batch_')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ result: batch60 })
          });
          return;
        }
        if (url.includes('pre_row_1')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              result: [{
                id: 'pre_row_1',
                listing: { price: { amount: 2, currency: 'divine' } },
                item: {
                  name: 'PreRendered',
                  baseType: 'Fortress Sabatons',
                  ilvl: 80,
                  explicitMods: [{ description: '+51 to maximum Life', domain: 'explicit', hash: 'stat.explicit.stat_3299347043' }]
                }
              }]
            })
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ result: baseEntries })
        });
        return;
      }

      if (url.includes('/trade2/')) {
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: buildMockTradeHtml()
        });
        return;
      }

      await route.abort();
    });

    await context.route('https://poe.ninja/poe2/api/**', async (route) => {
      poeNinjaRequestCount++;
      if (poeNinjaForce429) {
        await route.fulfill({
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '30' },
          body: JSON.stringify({ error: 'rate limited' })
        });
        return;
      }
      const u = new URL(route.request().url());
      const league = u.searchParams.get('league');
      if (league === 'Standard') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ninjaStandard.data) });
      } else if (league === 'Hardcore') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ninjaHardcore.data) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ninjaLeague.data) });
      }
    });

    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    // --- TEST A: Direct slug entry with /poe2/ prefix without POST /search ---
    await page.goto('https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/ExistingSlug123', {
      waitUntil: 'networkidle'
    });
    await page.waitForTimeout(800);

    const directSlugState = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('.toggle-tab').click();
      const cards = host.shadowRoot.querySelectorAll('.card').length;
      const modsTranslated = document.querySelectorAll('.poe2zh-mod-zh').length;
      const eqBadges = document.querySelectorAll('.poe2zh-price-eq').length;
      host.shadowRoot.querySelector('[data-k="tab:settings"]').click();
      const rateText = host.shadowRoot.querySelector('.rate-status')?.textContent || '';
      host.shadowRoot.querySelector('.primary-btn').click();
      const toast = host.shadowRoot.querySelector('.toast')?.textContent || '';
      return { cards, modsTranslated, eqBadges, rateText, bookmarkClickToast: toast };
    });
    report.directSlugEntry = directSlugState;
    if (!directSlugState.rateText.includes('Conquerors of Wraeclast')) {
      findings.push({
        id: 'BUG-10-POE2-LEAGUE-SLUG',
        severity: 'High',
        area: 'Currency Rate League Extraction',
        detail: `Expected league "Conquerors of Wraeclast" on /trade2/search/poe2/..., got rateText="${directSlugState.rateText}"`
      });
    }
    if (directSlugState.bookmarkClickToast.includes('請先在市集執行一次搜尋再收藏')) {
      findings.push({
        id: 'UX-01',
        severity: 'High',
        area: 'Direct URL / Bookmark',
        detail: `Opening an existing trade URL (/trade2/search/<League>/<slug>) only triggers GET /fetch without POST /search, so items translate (${directSlugState.modsTranslated} mods) but clicking "收藏目前搜尋" fails with "${directSlugState.bookmarkClickToast}" and search history records nothing.`
      });
    }

    // --- TEST B: Fetch Search + 60-row Batch + Performance + Observer Loop ---
    await page.goto('https://www.pathofexile.com/trade2/search/Conquerors%20of%20Wraeclast', {
      waitUntil: 'networkidle'
    });
    await page.waitForTimeout(600);

    // Verify drawer starts collapsed, uses backdrop at 1440px (no squishing), and pushes body at 1680px
    const startsCollapsed = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      return !host?.shadowRoot?.querySelector('.drawer.open');
    });
    await page.click('#btn-fetch-search');
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 1680, height: 960 });
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host?.shadowRoot?.querySelector('.toggle-tab')?.click();
    });
    await page.waitForTimeout(250);
    const desktopOverlap = await page.evaluate((collapsed) => {
      const host = document.getElementById('poe2zh-drawer-host');
      const drawer = host?.shadowRoot?.querySelector('.drawer');
      const isOpen = drawer?.classList.contains('open');
      const drawerRect = drawer?.getBoundingClientRect();
      const xhrBtnRect = document.getElementById('btn-xhr-search')?.getBoundingClientRect();
      const priceRect = document.querySelector('.price')?.getBoundingClientRect();
      return {
        startsCollapsed: collapsed,
        isOpen,
        drawerLeft: drawerRect?.left ?? null,
        xhrBtnRight: xhrBtnRect?.right ?? null,
        priceRight: priceRect?.right ?? null,
        overlapsSearchBar: Boolean(isOpen && xhrBtnRect && drawerRect && xhrBtnRect.right > drawerRect.left),
        overlapsPriceCol: Boolean(isOpen && priceRect && drawerRect && priceRect.right > drawerRect.left)
      };
    }, startsCollapsed);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);
    report.desktopOverlap1680 = desktopOverlap;
    if (!desktopOverlap.startsCollapsed || desktopOverlap.overlapsSearchBar || desktopOverlap.overlapsPriceCol) {
      findings.push({
        id: 'UX-04',
        severity: 'High',
        area: 'Drawer Layout / Viewport Overlap',
        detail: `At 1680x960, drawer layout issue: startsCollapsed=${desktopOverlap.startsCollapsed}, overlapsSearchBar=${desktopOverlap.overlapsSearchBar}, overlapsPriceCol=${desktopOverlap.overlapsPriceCol}.`
      });
    }

    // Close drawer so page buttons underneath can be clicked naturally
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      if (host?.shadowRoot?.querySelector('.drawer.open')) {
        host.shadowRoot.querySelector('.close-btn')?.click();
      }
    });
    await page.waitForTimeout(250);

    await page.evaluate(() => {
      window.__poe2zhLongTasks = [];
      if (window.PerformanceObserver) {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__poe2zhLongTasks.push(Math.round(entry.duration));
          }
        }).observe({ entryTypes: ['longtask'] });
      }
      window.__poe2zhMutCount = 0;
      new MutationObserver(() => {
        window.__poe2zhMutCount++;
      }).observe(document.getElementById('trade'), { childList: true, subtree: true });
    });

    await page.click('#btn-fetch-search');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-zh.png') });

    // Check UI label & placeholder translation coverage across ALL real PoE2 selectors
    const uiCoverage = await page.evaluate(() => {
      const titles = Array.from(
        document.querySelectorAll(
          'li[class^="menu-"] a > span:not(.poe2zh-ui-zh), .filter-title.filter-title-clickable > span:not(.poe2zh-ui-zh), .filter-title:not(.filter-title-clickable), .mutate-type, .multiselect__placeholder, .multiselect__single, .search-bar button > span:not(.poe2zh-ui-zh), .controls button > span:not(.poe2zh-ui-zh), .ignore-btn, .results h3'
        )
      ).filter((el) => el.textContent.trim().length > 0);
      const untranslated = titles
        .filter((el) => !el.querySelector('.poe2zh-ui-zh'))
        .map((el) => el.textContent.trim());
      const placeholders = Array.from(document.querySelectorAll('#trade input[placeholder]')).map((inp) => ({
        orig: inp.getAttribute('data-poe2zh-orig-ph'),
        current: inp.getAttribute('placeholder')
      }));
      const getDirectText = (el) =>
        Array.from(el.childNodes || [])
          .filter((n) => n.nodeType === 3)
          .map((n) => n.nodeValue || '')
          .join('')
          .trim();
      const uiPureCheck = [
        document.querySelector('[data-poe2zh-ui-pure="1"]'),
        document.querySelector('.price-label'),
        document.querySelector('.load-more-btn > span'),
        document.querySelector('.ignore-btn'),
        document.querySelector('.itemPopupAdditional > span[data-poe2zh-add-matched="1"]')
      ]
        .filter(Boolean)
        .map((el) => {
          const zh = el.querySelector('.poe2zh-ui-zh, .poe2zh-add-zh');
          return {
            src: el.getAttribute('data-poe2zh-ui-src') || el.getAttribute('data-poe2zh-add-src'),
            directText: getDirectText(el),
            zhDisplay: zh ? getComputedStyle(zh).display : null,
            zhFs: zh ? getComputedStyle(zh).fontSize : null
          };
        });
      const additionalTranslated = Array.from(document.querySelectorAll('.itemPopupAdditional > span[data-poe2zh-add-matched="1"] .poe2zh-add-zh')).map((s) => s.textContent);
      const itemHeaderBi = (() => {
        const line = document.querySelector('.item-popup__header-line[data-poe2zh-item-translated="1"]');
        const zh = line?.querySelector('.poe2zh-item-zh');
        return zh ? { directText: getDirectText(line), zhDisplay: getComputedStyle(zh).display } : null;
      })();
      const listedBi = (() => {
        const s = document.querySelector('.info > small');
        const zh = s?.querySelector('.poe2zh-ui-zh');
        return s ? { directText: getDirectText(s), zhText: zh?.textContent || null } : null;
      })();
      const reqBi = (() => {
        const lc = document.querySelector('.item-popup__property--requirements > .lc');
        const zh = lc?.querySelector('.poe2zh-req-zh');
        return lc ? { hasRequires: /Requires:/i.test(getDirectText(lc)), zhText: zh?.textContent || null } : null;
      })();
      const dropdownOptsBi = (() => {
        const fOpt = document.getElementById('opt-filter-rare');
        const fDiv = fOpt?.querySelector('div');
        const fSpan = fDiv?.querySelector('span:not(.poe2zh-ui-zh)');
        const cOpt = document.getElementById('opt-filter-category');
        const cDiv = cOpt?.querySelector('div');
        const cSpan = cDiv?.querySelector('span:not(.poe2zh-ui-zh)');
        const saleOpt = document.getElementById('opt-filter-sale');
        const saleDiv = saleOpt?.querySelector('div');
        const sOpt = document.getElementById('opt-stat-cold');
        const sDiv = sOpt?.querySelector('div');
        const sSpan = sDiv?.querySelector('span:not(.poe2zh-ui-zh)');
        const abOpt = document.getElementById('opt-stat-abyss');
        const abDiv = abOpt?.querySelector('div');
        const abSpan1 = abDiv?.querySelector('span:not(.poe2zh-ui-zh)');
        const aOpt = document.getElementById('opt-search-ring');
        const aSpan = aOpt?.querySelector('span');
        const strongEl = aSpan?.querySelector('strong');
        const uOpt = document.getElementById('opt-search-unique');
        const uSpan = uOpt?.querySelector('span');
        const gOpt = document.getElementById('opt-search-group');
        const gSpan = gOpt?.querySelector('span');
        const listedTitle = Array.from(document.querySelectorAll('#trade .filter-title')).find(
          (el) => el.getAttribute('data-poe2zh-ui-src') === 'Listed'
        );
        const saleTypeTitle = Array.from(document.querySelectorAll('#trade .filter-title')).find(
          (el) => el.getAttribute('data-poe2zh-ui-src') === 'Sale Type'
        );
        return {
          filterOuterSrc: fOpt?.getAttribute('data-poe2zh-ui-src') || null,
          filterSpanDisplay: fSpan ? getComputedStyle(fSpan).display : null,
          filterZh: fDiv?.querySelector(':scope > .poe2zh-ui-zh')?.textContent || null,
          categorySpanDisplay: cSpan ? getComputedStyle(cSpan).display : null,
          categoryZh: cDiv?.querySelector(':scope > .poe2zh-ui-zh')?.textContent || null,
          saleZh: saleDiv?.querySelector(':scope > .poe2zh-ui-zh')?.textContent || null,
          statOuterSrc: sOpt?.getAttribute('data-poe2zh-ui-src') || null,
          statSpanDisplay: sSpan ? getComputedStyle(sSpan).display : null,
          statZh: sDiv?.querySelector(':scope > .poe2zh-ui-zh')?.textContent || null,
          abyssOuterSrc: abOpt?.getAttribute('data-poe2zh-ui-src') || null,
          abyssSpan1Display: abSpan1 ? getComputedStyle(abSpan1).display : null,
          abyssZh: abDiv?.querySelector(':scope > .poe2zh-ui-zh')?.textContent || null,
          searchDirect: aSpan ? getDirectText(aSpan) : null,
          searchStrongDisplay: strongEl ? getComputedStyle(strongEl).display : null,
          searchZh: aSpan?.querySelector('.poe2zh-ui-zh')?.textContent || null,
          uniqueDirect: uSpan ? getDirectText(uSpan) : null,
          uniqueZh: uSpan?.querySelector('.poe2zh-ui-zh')?.textContent || null,
          groupZh: gSpan?.querySelector('.poe2zh-ui-zh')?.textContent || null,
          listedZh: listedTitle?.querySelector('.poe2zh-ui-zh')?.textContent || null,
          saleTypeZh: saleTypeTitle?.querySelector('.poe2zh-ui-zh')?.textContent || null
        };
      })();
      return { total: titles.length, translated: titles.length - untranslated.length, untranslated, placeholders, uiPureCheck, additionalTranslated, itemHeaderBi, listedBi, reqBi, dropdownOptsBi };
    });
    report.uiCoverage = uiCoverage;
    if (uiCoverage.uiPureCheck.some((u) => u.directText !== '' || u.zhDisplay !== 'inline' || !u.zhFs || parseFloat(u.zhFs) <= 0)) {
      findings.push({
        id: 'BUG-11-UI-CHINESE-ONLY',
        severity: 'High',
        area: 'UI Chinese-Only Display',
        detail: `Expected top/price UI labels to blank EN text node in zh mode: ${JSON.stringify(uiCoverage.uiPureCheck)}`
      });
    }
    if (uiCoverage.itemHeaderBi?.directText !== '' || uiCoverage.itemHeaderBi?.zhDisplay !== 'inline') {
      findings.push({
        id: 'BUG-12-HEADER-CHINESE-ONLY',
        severity: 'High',
        area: 'ZH Item Header Replace',
        detail: `Expected .poe2zh-item-zh inline replacing EN in zh mode, got ${JSON.stringify(uiCoverage.itemHeaderBi)}`
      });
    }
    if (uiCoverage.listedBi?.directText !== '' || uiCoverage.listedBi?.zhText !== '45 分鐘前上架') {
      findings.push({
        id: 'BUG-16-LISTED-TIME',
        severity: 'High',
        area: 'Listed Relative Time',
        detail: `Expected listed time Chinese-only, got ${JSON.stringify(uiCoverage.listedBi)}`
      });
    }
    if (uiCoverage.reqBi?.hasRequires || uiCoverage.reqBi?.zhText !== '需求：') {
      findings.push({
        id: 'BUG-17-REQUIRES-PREFIX',
        severity: 'High',
        area: 'Requirements Prefix',
        detail: `Expected Requires prefix replaced by 需求：, got ${JSON.stringify(uiCoverage.reqBi)}`
      });
    }
    const dOpts = uiCoverage.dropdownOptsBi;
    if (
      dOpts?.filterOuterSrc !== null ||
      dOpts?.filterSpanDisplay !== 'none' ||
      dOpts?.filterZh !== '稀有 (Rare)' ||
      dOpts?.categorySpanDisplay !== 'none' ||
      dOpts?.categoryZh !== '胸甲 (Body Armour)' ||
      dOpts?.saleZh !== '直購價或定價' ||
      dOpts?.statOuterSrc !== null ||
      dOpts?.statSpanDisplay !== 'none' ||
      dOpts?.statZh !== '+#% 冰冷抗性 (+#% total to Cold Resistance)' ||
      dOpts?.abyssOuterSrc !== null ||
      dOpts?.abyssSpan1Display !== 'none' ||
      dOpts?.abyssZh !== '在地圖內加入一個深淵\n剩餘#次使用次數 (Adds Abysses to a Map # use remaining)' ||
      dOpts?.searchDirect !== '' ||
      dOpts?.searchStrongDisplay !== 'none' ||
      dOpts?.searchZh !== '鍛鐵戒指 (Iron Ring)' ||
      dOpts?.uniqueDirect !== '' ||
      dOpts?.uniqueZh !== '漂泊旅者 皮革背心 (The Wanderer Leather Vest)' ||
      dOpts?.groupZh !== '護甲' ||
      dOpts?.listedZh !== '上架時間' ||
      dOpts?.saleTypeZh !== '販售型式'
    ) {
      findings.push({
        id: 'BUG-18-DROPDOWN-OPTS',
        severity: 'High',
        area: 'Dropdown Option Localization',
        detail: `Expected bilingual search/stat/category/rarity options and pure-Chinese groups/other filters in zh mode, got ${JSON.stringify(dOpts)}`
      });
    }
    if (!uiCoverage.additionalTranslated.includes('護甲') || !uiCoverage.additionalTranslated.includes('能量護盾')) {
      findings.push({
        id: 'BUG-13-ADDITIONAL-STATS',
        severity: 'High',
        area: 'Card Footer Translation',
        detail: `Expected itemPopupAdditional armour/es translation, got ${JSON.stringify(uiCoverage.additionalTranslated)}`
      });
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-filters-zh.png') });

    const missingFilterLabels = uiCoverage.untranslated.filter(
      (t) =>
        !['XHR Search', 'Load More Items', 'PushState Standard', 'PushState Hardcore', 'Render Row Before Fetch'].includes(t) &&
        !/^Found \d+ results/i.test(t)
    );
    if (missingFilterLabels.length > 0) {
      findings.push({
        id: 'BUG-06-FILTER-COVERAGE',
        severity: 'High',
        area: 'Filter & Dropdown Localization',
        detail: `Untranslated filter/dropdown labels: ${JSON.stringify(missingFilterLabels)}`
      });
    }
    if (uiCoverage.placeholders.some((p) => p.orig === p.current)) {
      findings.push({
        id: 'BUG-07-PLACEHOLDERS',
        severity: 'Medium',
        area: 'Placeholder Localization',
        detail: `Untranslated placeholders in zh mode: ${JSON.stringify(uiCoverage.placeholders.filter((p) => p.orig === p.current))}`
      });
    }

    // Verify bilingual multi-keyword search via patched Vue multiselect filterOptions
    await page.fill('#stat-fuzzy-input', '最大 魔力');
    await page.waitForTimeout(100);
    const fuzzyZhVal = await page.inputValue('#stat-fuzzy-input');
    const fuzzyZhMatch = await page.textContent('#stat-fuzzy-match');

    await page.fill('#stat-fuzzy-input', 'max mana');
    await page.waitForTimeout(100);
    const fuzzyEnVal = await page.inputValue('#stat-fuzzy-input');
    const fuzzyEnMatch = await page.textContent('#stat-fuzzy-match');

    await page.fill('#stat-fuzzy-input', '固定 深淵');
    await page.waitForTimeout(100);
    const fuzzyDomainMatch = await page.textContent('#stat-fuzzy-match');

    await page.fill('#stat-fuzzy-input', '最大 mana');
    await page.waitForTimeout(100);
    const fuzzyMixedMatch = await page.textContent('#stat-fuzzy-match');

    await page.fill('#stat-fuzzy-input', '');
    report.statFuzzySearch = {
      fuzzyZhVal,
      fuzzyZhMatch,
      fuzzyEnVal,
      fuzzyEnMatch,
      fuzzyDomainMatch,
      fuzzyMixedMatch
    };
    if (
      fuzzyZhVal !== '最大 魔力' ||
      fuzzyZhMatch !== 'explicit.stat_1050105434,explicit.stat_2748665614' ||
      fuzzyEnVal !== 'max mana' ||
      fuzzyEnMatch !== 'explicit.stat_1050105434,explicit.stat_2748665614' ||
      fuzzyDomainMatch !== 'implicit.stat_2369421690' ||
      fuzzyMixedMatch !== 'explicit.stat_1050105434,explicit.stat_2748665614'
    ) {
      findings.push({
        id: 'BUG-19-STAT-FUZZY-SEARCH',
        severity: 'High',
        area: 'Bilingual Multiselect Fuzzy Search',
        detail: `Expected Chinese/English/mixed/domain multi-keyword fuzzy filtering via patched Vue multiselect, got ${JSON.stringify(report.statFuzzySearch)}`
      });
    }

    // Verify CJK IME Enter guard prevents premature dropdown selection while allowing deliberate Enter
    const imeEnterGuard = await page.evaluate(async () => {
      const inp = document.getElementById('stat-fuzzy-input');
      window.__poe2zhMultiselectEnterCount = 0;

      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const composingEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      Object.defineProperty(composingEv, 'isComposing', { value: true });
      inp.dispatchEvent(composingEv);
      const countAfterComposing = window.__poe2zhMultiselectEnterCount;
      const composingDefaultPrevented = composingEv.defaultPrevented;

      inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      const raceEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      inp.dispatchEvent(raceEv);
      const countAfterRace = window.__poe2zhMultiselectEnterCount;
      const raceDefaultPrevented = raceEv.defaultPrevented;

      await new Promise((r) => setTimeout(r, 150));
      const normalEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      inp.dispatchEvent(normalEv);
      const countAfterNormal = window.__poe2zhMultiselectEnterCount;

      return {
        countAfterComposing,
        composingDefaultPrevented,
        countAfterRace,
        raceDefaultPrevented,
        countAfterNormal
      };
    });
    report.imeEnterGuard = imeEnterGuard;
    if (
      imeEnterGuard.countAfterComposing !== 0 ||
      imeEnterGuard.composingDefaultPrevented !== false ||
      imeEnterGuard.countAfterRace !== 0 ||
      imeEnterGuard.raceDefaultPrevented !== false ||
      imeEnterGuard.countAfterNormal !== 1
    ) {
      findings.push({
        id: 'BUG-20-IME-ENTER-SELECT',
        severity: 'High',
        area: 'CJK IME Enter Guard',
        detail: `Expected IME Enter blocked without preventDefault and deliberate Enter to reach multiselect, got ${JSON.stringify(imeEnterGuard)}`
      });
    }

    // Verify dynamic Vue dropdown text change via characterData updates translation
    await page.evaluate(() => {
      const sel = document.getElementById('sel-rarity');
      if (sel?.firstChild) sel.firstChild.nodeValue = 'Rare';
    });
    await page.waitForTimeout(200);
    const dynamicDropdownZh = await page.evaluate(
      () => document.getElementById('sel-rarity')?.querySelector('.poe2zh-ui-zh')?.textContent || null
    );
    report.dynamicDropdownZh = dynamicDropdownZh;
    if (dynamicDropdownZh !== '稀有') {
      findings.push({
        id: 'BUG-08-DYNAMIC-DROPDOWN',
        severity: 'Medium',
        area: 'Dynamic Dropdown Update',
        detail: `Expected dropdown switch to update to 稀有, got ${dynamicDropdownZh}`
      });
    }

    // Trigger 60-row scroll batch
    await page.click('#btn-scroll-more');
    await page.waitForTimeout(1000);
    const perfStats = await page.evaluate(() => {
      const rows = document.querySelectorAll('.resultset > div.row[data-id]');
      const patched = document.querySelectorAll('.resultset > div.row[data-poe2zh-patched="1"]');
      return {
        totalRows: rows.length,
        patchedRows: patched.length,
        longTasks: window.__poe2zhLongTasks,
        mutationCallbacks: window.__poe2zhMutCount
      };
    });
    report.batch60Perf = perfStats;

    // Check XHR search interception
    await page.click('#btn-xhr-search');
    await page.waitForTimeout(500);
    const xhrResult = await page.evaluate(() => ({
      rows: document.querySelectorAll('.resultset > div.row[data-poe2zh-patched="1"]').length,
      hits: document.querySelectorAll('[data-poe2zh-hit="1"]').length,
      weightBadges: document.querySelectorAll('.poe2zh-weight-badge').length
    }));
    report.xhrSearch = xhrResult;

    // Check render-before-fetch timing
    await page.click('#btn-render-before-fetch');
    await page.waitForTimeout(500);
    const preRenderResult = await page.evaluate(() => {
      const preRow = document.querySelector('.row[data-id="pre_row_1"]');
      return {
        patched: preRow?.getAttribute('data-poe2zh-patched'),
        modZh: preRow?.querySelector('.poe2zh-mod-zh')?.textContent || null,
        priceEq: preRow?.querySelector('.poe2zh-price-eq')?.textContent || null
      };
    });
    report.renderBeforeFetch = preRenderResult;
    if (!preRenderResult.modZh) {
      findings.push({
        id: 'BUG-01',
        severity: 'Medium',
        area: 'Timing / Hydration',
        detail: 'Row rendered before ITEMS_CAPTURED was not translated after fetch resolved.'
      });
    }

    // --- TEST C: Display modes (zh / en) & Geometry & Unmapped Mod ---
    await page.click('#btn-fetch-search');
    await page.waitForTimeout(500);

    const modeChecks = {};
    for (const [label, key] of [['英文', 'en'], ['中文', 'zh']]) {
      await page.evaluate((btnLabel) => {
        const host = document.getElementById('poe2zh-drawer-host');
        if (!host.shadowRoot.querySelector('.drawer.open')) {
          host.shadowRoot.querySelector('.toggle-tab').click();
        }
        host.shadowRoot.querySelector('[data-k="tab:settings"]').click();
        const btns = Array.from(host.shadowRoot.querySelectorAll('.seg button'));
        btns.find((b) => b.textContent === btnLabel)?.click();
      }, label);
      await page.waitForTimeout(250);

      modeChecks[key] = await page.evaluate(() => {
        const firstRow = document.querySelector('.resultset > div.row');
        const mods = Array.from(firstRow.querySelectorAll('.item-mod--explicit'));
        const modStates = mods.map((m) => {
          const lcS = m.querySelector('.lc.s');
          const lcL = m.querySelector('.lc.l');
          const zh = m.querySelector('.poe2zh-mod-zh');
          const mStyle = getComputedStyle(m);
          const zhStyle = zh ? getComputedStyle(zh) : null;
          const lcStyle = lcS ? getComputedStyle(lcS) : null;
          const tierStyle = lcL ? getComputedStyle(lcL) : null;
          return {
            text: m.textContent.trim().slice(0, 60),
            translated: m.getAttribute('data-poe2zh-translated'),
            hasSLc: m.getAttribute('data-poe2zh-has-s-lc'),
            parentFontSize: mStyle.fontSize,
            lcSDisplay: lcStyle?.display || null,
            tierDisplay: tierStyle?.display || null,
            zhDisplay: zhStyle?.display || null,
            zhFontSize: zhStyle?.fontSize || null,
            hit: m.getAttribute('data-poe2zh-hit'),
            hasWeightBadge: Boolean(m.querySelector('.poe2zh-weight-badge'))
          };
        });
        const getDirectText = (el) =>
          Array.from(el?.childNodes || [])
            .filter((n) => n.nodeType === 3)
            .map((n) => n.nodeValue || '')
            .join('')
            .trim();
        const headerLine = firstRow.querySelector('.item-popup__header-line[data-poe2zh-item-translated="1"]');
        const headerZh = headerLine?.querySelector('.poe2zh-item-zh');
        const navSpan = document.querySelector('[data-poe2zh-ui-pure="1"]');
        const navZh = navSpan?.querySelector('.poe2zh-ui-zh');
        const badgeRect = firstRow.querySelector('.poe2zh-price-eq')?.getBoundingClientRect() || null;
        const listedSmall = firstRow.querySelector('.info > small');
        const reqLc = firstRow.querySelector('.item-popup__property--requirements > .lc');
        const searchSpan = document.querySelector('#opt-search-ring > span');
        const searchStrong = searchSpan?.querySelector('strong');
        const statOptSpan = document.querySelector('#opt-stat-cold div > span:not(.poe2zh-ui-zh)');
        const abyssOptDiv = document.querySelector('#opt-stat-abyss > div');
        const abyssSpan1 = abyssOptDiv?.querySelector('span:not(.poe2zh-ui-zh)');
        return {
          htmlClasses: Array.from(document.documentElement.classList),
          modStates,
          badgeRect,
          headerDirectText: getDirectText(headerLine),
          headerZhDisplay: headerZh ? getComputedStyle(headerZh).display : null,
          navDirectText: getDirectText(navSpan),
          navZhDisplay: navZh ? getComputedStyle(navZh).display : null,
          listedDirectText: listedSmall ? getDirectText(listedSmall) : null,
          reqDirectText: reqLc ? getDirectText(reqLc) : null,
          searchOptDirect: searchSpan ? getDirectText(searchSpan) : null,
          searchOptStrongDisplay: searchStrong ? getComputedStyle(searchStrong).display : null,
          statOptSpanDisplay: statOptSpan ? getComputedStyle(statOptSpan).display : null,
          statOptDirect: statOptSpan ? getDirectText(statOptSpan) : null,
          abyssOptSpanDisplay: abyssSpan1 ? getComputedStyle(abyssSpan1).display : null
        };
      });

      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `e2e-mode-${key}.png`) });
    }
    report.modeChecks = modeChecks;

    // Check if un-wrapped mod in zh mode had font-size:0 affecting weight badge or anything
    const zhUnwrappedMod = modeChecks.zh?.modStates?.[1];
    if (zhUnwrappedMod?.hasLc === '0' && zhUnwrappedMod?.parentFontSize === '0px') {
      // Check weight badge visibility on unwrapped mod if it was hit
      report.zhUnwrappedModNote = zhUnwrappedMod;
    }

    const reducedModZh = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.resultset > div.row .poe2zh-mod-zh')).map(
        (el) => el.textContent
      );
    });
    report.reducedModZh = reducedModZh.slice(0, 12);
    if (!reducedModZh.includes('減少30%能力值需求')) {
      findings.push({
        id: 'BUG-01-POLARITY',
        severity: 'High',
        area: 'Polarity Translation',
        detail: `Expected 減少30%能力值需求 for 30% reduced Attribute Requirements, got: ${JSON.stringify(reducedModZh)}`
      });
    }

    if (uiCoverage.untranslated.some((t) => t.includes('maximum Life') || t.includes('Lightning Resistance'))) {
      findings.push({
        id: 'BUG-05-FILTER-UI',
        severity: 'Medium',
        area: 'Filter Title Translation',
        detail: `Stat filter titles remained untranslated: ${JSON.stringify(uiCoverage.untranslated)}`
      });
    }

    // Ensure .lc.l tier/range tag is NOT hidden in zh mode!
    if (modeChecks.zh?.headerDirectText !== '' || modeChecks.zh?.headerZhDisplay !== 'inline') {
      findings.push({
        id: 'BUG-14-ZH-HEADER-ONLY',
        severity: 'High',
        area: 'ZH Mode Item Header',
        detail: `Expected header line to blank EN text node and show inline ZH in zh mode, got ${JSON.stringify(modeChecks.zh)}`
      });
    }
    if (
      !modeChecks.en?.headerDirectText ||
      modeChecks.en?.headerZhDisplay !== 'none' ||
      !modeChecks.en?.navDirectText ||
      modeChecks.en?.navZhDisplay !== 'none' ||
      modeChecks.en?.listedDirectText !== 'listed 45 minutes ago' ||
      !/Requires:/i.test(modeChecks.en?.reqDirectText || '') ||
      modeChecks.en?.searchOptDirect !== 'Iron' ||
      modeChecks.en?.searchOptStrongDisplay === 'none' ||
      modeChecks.en?.statOptSpanDisplay === 'none' ||
      modeChecks.en?.statOptDirect !== '+#% total to Cold Resistance' ||
      modeChecks.en?.abyssOptSpanDisplay === 'none'
    ) {
      findings.push({
        id: 'BUG-15-EN-RESTORE',
        severity: 'High',
        area: 'EN Mode Text Restore',
        detail: `Expected EN mode to restore original text nodes and hide ZH spans, got ${JSON.stringify({ headerDirectText: modeChecks.en?.headerDirectText, headerZhDisplay: modeChecks.en?.headerZhDisplay, navDirectText: modeChecks.en?.navDirectText, navZhDisplay: modeChecks.en?.navZhDisplay, listedDirectText: modeChecks.en?.listedDirectText, reqDirectText: modeChecks.en?.reqDirectText })}`
      });
    }

    if (modeChecks.zh?.modStates?.[0]?.tierDisplay === 'none') {
      findings.push({
        id: 'BUG-09-TIER-HIDDEN',
        severity: 'High',
        area: 'ZH Mode Tier Tag',
        detail: 'Tier/range .lc.l span was hidden in zh mode!'
      });
    }

    if (
      modeChecks.zh?.modStates?.[0]?.zhDisplay !== 'block' ||
      modeChecks.zh?.modStates?.[0]?.lcSDisplay === 'none'
    ) {
      findings.push({
        id: 'BUG-05-BILINGUAL-ZH',
        severity: 'Medium',
        area: 'ZH Mode Mod Display',
        detail: `Expected .poe2zh-mod-zh display block with English .lc.s visible in zh mode, got ${JSON.stringify(modeChecks.zh?.modStates?.[0])}`
      });
    }

    // Close drawer before clicking page price badge in Test D
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      if (host?.shadowRoot?.querySelector('.drawer.open')) {
        host.shadowRoot.querySelector('.close-btn')?.click();
      }
    });
    await page.waitForTimeout(250);

    // --- TEST D: Currency cycle, pushState league switch, 429 Retry-After ---
    const beforeCycle = await page.locator('.poe2zh-price-eq').first().textContent();
    await page.locator('.poe2zh-price-eq').first().click();
    await page.waitForTimeout(250);
    const afterCycle = await page.locator('.poe2zh-price-eq').first().textContent();
    report.currencyCycle = { beforeCycle, afterCycle };

    // Test history.pushState WITHOUT DOM mutation inside #trade
    await page.click('#btn-push-standard');
    await page.waitForTimeout(600);
    const afterPushStandard = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const rateText = host.shadowRoot.querySelector('.rate-status')?.textContent || '';
      return { url: location.pathname, rateText };
    });
    report.afterPushStandard = afterPushStandard;
    if (!afterPushStandard.rateText.includes('Standard')) {
      findings.push({
        id: 'BUG-02',
        severity: 'High',
        area: 'SPA Navigation / League Detection',
        detail: `history.pushState to /trade2/search/Standard without mutating #trade DOM did not switch currency rates (drawer still shows "${afterPushStandard.rateText}").`
      });
    }

    // Test 429 + Retry-After backoff
    poeNinjaForce429 = true;
    const reqBefore429 = poeNinjaRequestCount;
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('.refresh-rates').click();
    });
    await page.waitForTimeout(400);
    const reqAfterFirst429 = poeNinjaRequestCount;
    const rateStatus429 = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      return {
        text: host.shadowRoot.querySelector('.rate-status')?.textContent,
        badgeClass: document.querySelector('.poe2zh-price-eq')?.className || ''
      };
    });
    // Click refresh again immediately; backoff should block network request
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('.refresh-rates').click();
    });
    await page.waitForTimeout(300);
    const reqAfterSecondClick = poeNinjaRequestCount;
    report.rateLimit429 = { reqBefore429, reqAfterFirst429, reqAfterSecondClick, rateStatus429 };
    if (!rateStatus429.badgeClass.includes('poe2zh-price-stale')) {
      findings.push({
        id: 'BUG-03-STALE',
        severity: 'High',
        area: '429 Stale Price Badge',
        detail: `Expected stale price badge to remain visible during 429 backoff, got badgeClass="${rateStatus429.badgeClass}"`
      });
    }

    // --- TEST G: Quick-Filter (+ AND / - NOT) on result mods (with drawer collapsed!) ---
    const qfDrawerCollapsed = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      return !host?.shadowRoot?.querySelector('.drawer.open');
    });
    const qfRow = page.locator('.resultset > div.row').first();
    const moveMod = qfRow.locator('[data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_2250533757"])');
    const qfDefaultStyle = await moveMod.evaluate((el) => {
      const wrap = el.querySelector('.poe2zh-qf-wrap');
      const addBtn = el.querySelector('.poe2zh-qf-add');
      const notBtn = el.querySelector('.poe2zh-qf-not');
      const wrapStyle = wrap ? getComputedStyle(wrap) : null;
      return {
        opacity: wrapStyle?.opacity ?? null,
        pointerEvents: wrapStyle?.pointerEvents ?? null,
        addColor: addBtn ? getComputedStyle(addBtn).color : null,
        notColor: notBtn ? getComputedStyle(notBtn).color : null
      };
    });
    await moveMod.hover();
    await page.waitForTimeout(200);
    const qfHoverOpacity = await moveMod.locator('.poe2zh-qf-wrap').evaluate((el) => getComputedStyle(el).opacity);

    await moveMod.locator('.poe2zh-qf-add').click();
    await page.waitForTimeout(180);
    const qfAfterAdd = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const toast = host?.shadowRoot?.querySelector('.page-toast');
      const mod = document.querySelector('.resultset > div.row [data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_2250533757"])');
      return {
        groups: window.__getMockStatGroups(),
        flash: mod?.getAttribute('data-poe2zh-qf-flash') || null,
        toastOpen: toast?.classList.contains('open') || false,
        toastTone: toast?.getAttribute('data-tone') || null,
        toastText: toast?.textContent || ''
      };
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-quick-filter.png') });

    await moveMod.locator('.poe2zh-qf-add').click();
    await page.waitForTimeout(180);
    const qfAfterDup = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const toast = host?.shadowRoot?.querySelector('.page-toast');
      return {
        groups: window.__getMockStatGroups(),
        toastTone: toast?.getAttribute('data-tone') || null,
        toastText: toast?.textContent || ''
      };
    });

    const manaMod = qfRow.locator('[data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_1050105434"])');
    await manaMod.hover();
    await page.waitForTimeout(180);
    await manaMod.locator('.poe2zh-qf-not').click();
    await page.waitForTimeout(180);

    const elemMod = qfRow.locator('[data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_3362812763"])');
    await elemMod.hover();
    await page.waitForTimeout(180);
    await elemMod.locator('.poe2zh-qf-not').click();
    await page.waitForTimeout(180);
    const qfAfterNot = await page.evaluate(() => window.__getMockStatGroups());

    const unmappedMod = qfRow.locator('[data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_unmapped_999999"])');
    await unmappedMod.hover();
    await page.waitForTimeout(180);
    await unmappedMod.locator('.poe2zh-qf-add').click();
    await page.waitForTimeout(180);
    const qfAfterUnmapped = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const toast = host?.shadowRoot?.querySelector('.page-toast');
      return {
        groups: window.__getMockStatGroups(),
        toastTone: toast?.getAttribute('data-tone') || null,
        toastText: toast?.textContent || ''
      };
    });

    const qfModeChecks = {};
    for (const [label, key] of [['英文', 'en'], ['中文', 'zh']]) {
      await page.evaluate((btnLabel) => {
        const host = document.getElementById('poe2zh-drawer-host');
        if (!host.shadowRoot.querySelector('.drawer.open')) {
          host.shadowRoot.querySelector('.toggle-tab').click();
        }
        host.shadowRoot.querySelector('[data-k="tab:settings"]').click();
        const btns = Array.from(host.shadowRoot.querySelectorAll('.seg button'));
        btns.find((b) => b.textContent === btnLabel)?.click();
        if (host.shadowRoot.querySelector('.drawer.open')) {
          host.shadowRoot.querySelector('.close-btn').click();
        }
      }, label);
      await page.waitForTimeout(250);
      await moveMod.hover();
      await page.waitForTimeout(180);
      qfModeChecks[key] = await page.evaluate(() => {
        const mod = document.querySelector('.resultset > div.row [data-poe2zh-qf="1"]:has([data-poe2zh-stat-id="explicit.stat_2250533757"])');
        const wrap = mod?.querySelector('.poe2zh-qf-wrap');
        const addBtn = wrap?.querySelector('.poe2zh-qf-add');
        const notBtn = wrap?.querySelector('.poe2zh-qf-not');
        const allQfMods = Array.from(document.querySelectorAll('.resultset > div.row [data-poe2zh-qf="1"]'));
        return {
          opacity: wrap ? getComputedStyle(wrap).opacity : null,
          addFontSize: addBtn ? parseFloat(getComputedStyle(addBtn).fontSize) : 0,
          notFontSize: notBtn ? parseFloat(getComputedStyle(notBtn).fontSize) : 0,
          singleWrapPerMod: allQfMods.every((el) => el.querySelectorAll('.poe2zh-qf-wrap').length === 1)
        };
      });
    }

    report.quickFilter = {
      qfDrawerCollapsed,
      qfDefaultStyle,
      qfHoverOpacity,
      qfAfterAdd,
      qfAfterDup,
      qfAfterNot,
      qfAfterUnmapped,
      qfModeChecks
    };

    const andFilters = qfAfterAdd.groups.find((g) => g.type === 'and')?.filters || [];
    const dupAndFilters = qfAfterDup.groups.find((g) => g.type === 'and')?.filters || [];
    const notGroups = qfAfterNot.filter((g) => g.type === 'not');
    const unmappedFound = qfAfterUnmapped.groups.some((g) =>
      g.filters.some((f) => f.id === 'explicit.stat_unmapped_999999')
    );
    if (
      !qfDrawerCollapsed ||
      qfDefaultStyle.opacity !== '1' ||
      qfDefaultStyle.pointerEvents !== 'auto' ||
      qfDefaultStyle.addColor !== 'rgb(108, 201, 127)' ||
      qfDefaultStyle.notColor !== 'rgb(224, 122, 106)' ||
      qfHoverOpacity !== '1' ||
      andFilters.length !== 1 ||
      andFilters[0]?.id !== 'explicit.stat_2250533757' ||
      qfAfterAdd.flash !== 'ok' ||
      !qfAfterAdd.toastOpen ||
      qfAfterAdd.toastTone !== 'ok' ||
      !qfAfterAdd.toastText.includes('已加入 AND 篩選') ||
      dupAndFilters.length !== 1 ||
      qfAfterDup.toastTone !== 'warn' ||
      !qfAfterDup.toastText.includes('已在 AND 篩選中') ||
      notGroups.length !== 1 ||
      notGroups[0].filters.map((f) => f.id).join(',') !== 'explicit.stat_1050105434,explicit.stat_3362812763' ||
      unmappedFound ||
      qfAfterUnmapped.toastTone !== 'warn' ||
      !qfAfterUnmapped.toastText.includes('官方篩選清單不支援此詞綴') ||
      Object.values(qfModeChecks).some(
        (m) => m.opacity !== '1' || m.addFontSize <= 0 || m.notFontSize <= 0 || !m.singleWrapPerMod
      )
    ) {
      findings.push({
        id: 'QUICK-FILTER',
        severity: 'High',
        area: 'Mod Quick-Filter (+ / -)',
        detail: JSON.stringify(report.quickFilter)
      });
    }

    // --- TEST E: Shadow Drawer tabs/settings check, bookmarks CRUD, replay, history ---
    // Re-open drawer for Test E
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      if (!host?.shadowRoot?.querySelector('.drawer.open')) {
        host.shadowRoot.querySelector('.toggle-tab')?.click();
      }
      host.shadowRoot.querySelector('[data-k="tab:settings"]')?.click();
    });
    await page.waitForTimeout(250);

    const drawerStructure = await page.evaluate(() => {
      const sr = document.getElementById('poe2zh-drawer-host').shadowRoot;
      return {
        tabs: Array.from(sr.querySelectorAll('.tabs button')).map((b) => b.textContent),
        hasStatsTab: Boolean(sr.querySelector('[data-k="tab:stats"]')),
        modeButtons: Array.from(sr.querySelectorAll('.seg button')).map((b) => b.textContent),
        hasBilingualMode: Boolean(sr.querySelector('[data-k="mode:bilingual"]'))
      };
    });
    report.drawerStructure = drawerStructure;
    if (
      drawerStructure.tabs.join(',') !== '書籤,歷史,設定,PoB' ||
      drawerStructure.hasStatsTab ||
      drawerStructure.modeButtons.join(',') !== '中文,英文' ||
      drawerStructure.hasBilingualMode
    ) {
      findings.push({
        id: 'DRAWER-TABS-MODES',
        severity: 'High',
        area: 'Drawer Tabs & Display Mode Labels',
        detail: JSON.stringify(drawerStructure)
      });
    }

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-drawer-settings.png') });

    // 3. Bookmarks CRUD + Replay + Import/Export
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('[data-k="tab:bookmarks"]').click();
    });
    await page.waitForTimeout(200);

    // Create folder, save bookmark, export JSON, import invalid JSON
    const bookmarkFlow = await page.evaluate(async () => {
      const host = document.getElementById('poe2zh-drawer-host');
      const sr = host.shadowRoot;
      const type = (selector, value) => {
        const input = sr.querySelector(selector);
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      sr.querySelector('.add-folder').click();
      type('.folders input', '防具分類');
      sr.querySelector('.folders [type="submit"]').click();
      await new Promise((r) => setTimeout(r, 150));
      for (const name of ['守護者巨盔 · 最大生命', '我的高血搜尋']) {
        sr.querySelector('.primary-btn').click();
        type('.save-form input', name);
        Array.from(sr.querySelectorAll('.save-folders button')).at(-1).click();
        sr.querySelector('.save-form [type="submit"]').click();
        await new Promise((r) => setTimeout(r, 200));
      }
      const read = () => ({
        folders: Array.from(sr.querySelectorAll('.folders .pick')).map((n) => n.textContent),
        bookmarks: Array.from(sr.querySelectorAll('.card-title')).map((n) => n.textContent),
        meta: sr.querySelector('.card-meta')?.textContent,
        count: sr.querySelector('.count').textContent
      });
      const saved = read();
      const action = (label) =>
        Array.from(sr.querySelectorAll('.card-actions button')).find((b) => b.textContent === label).click();
      action('移動');
      action('常用裝備');
      await new Promise((r) => setTimeout(r, 200));
      const moved = read();
      Array.from(sr.querySelectorAll('.folders .pick')).at(-1).click();
      return { saved, moved, filtered: read().bookmarks };
    });
    const { saved, moved, filtered } = bookmarkFlow;
    if (
      saved.bookmarks.join() !== '我的高血搜尋,守護者巨盔' ||
      saved.count !== '2' ||
      !saved.meta.startsWith('防具分類') ||
      !moved.meta.startsWith('常用裝備') ||
      filtered.join() !== '守護者巨盔'
    ) {
      findings.push({
        id: 'BOOKMARK-CARDS',
        severity: 'High',
        area: 'Bookmark cards save / move / filter',
        detail: JSON.stringify(bookmarkFlow)
      });
    }
    report.bookmarkFlow = bookmarkFlow;
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-drawer-bookmarks.png') });

    // Replay 429 test
    replayForce429 = true;
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const btns = Array.from(host.shadowRoot.querySelectorAll('.card-actions button'));
      btns.find((b) => b.textContent === '重播')?.click();
    });
    await page.waitForTimeout(400);
    const replay429Toast = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      return host.shadowRoot.querySelector('.toast')?.textContent || '';
    });
    report.replay429Toast = replay429Toast;

    // History tab check & screenshot
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('[data-k="tab:history"]').click();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-drawer-history.png') });

    // Narrow viewport (1024x768) overlap check
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(200);
    const narrowOverlap = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const drawerRect = host.shadowRoot.querySelector('.drawer').getBoundingClientRect();
      const backdropOpen = host.shadowRoot.querySelector('.backdrop')?.classList.contains('open');
      return {
        drawerLeft: drawerRect.left,
        backdropOpen: Boolean(backdropOpen)
      };
    });
    report.narrowOverlap = narrowOverlap;
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-narrow-1024.png') });

    // Verify Escape closes drawer cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const closedByEscape = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      return !host.shadowRoot.querySelector('.drawer.open');
    });
    report.closedByEscape = closedByEscape;

    // --- TEST F: Popup <-> Content Script Live Sync ---
    await page.setViewportSize({ width: 1440, height: 900 });
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 420 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup/popup.html`, {
      waitUntil: 'domcontentloaded'
    });
    await popupPage.waitForTimeout(500);
    await popupPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-popup.png') });

    const popupModeButtons = await popupPage.$$eval('#mode-group button', (els) => els.map((b) => b.textContent));
    if (popupModeButtons.join(',') !== '中文,英文') {
      findings.push({
        id: 'POPUP-MODES',
        severity: 'High',
        area: 'Popup Display Mode Labels',
        detail: JSON.stringify(popupModeButtons)
      });
    }
    await popupPage.click('#mode-group button[data-mode="en"]');
    await popupPage.waitForTimeout(300);
    const syncedEn = await page.evaluate(() => document.documentElement.classList.contains('poe2zh-mode-en'));
    await popupPage.click('#mode-group button[data-mode="zh"]');
    await popupPage.waitForTimeout(300);
    const syncedZh = await page.evaluate(() => document.documentElement.classList.contains('poe2zh-mode-zh'));
    report.popupLiveSync = { popupModeButtons, syncedEn, syncedZh };

    // Test Clear History persistence across reload
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('[data-k="tab:settings"]').click();
      host.shadowRoot.querySelector('.clear-history').click();
      host.shadowRoot.querySelector('.clear-history').click();
    });
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const historyAfterReload = await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host.shadowRoot.querySelector('[data-k="tab:history"]').click();
      return host.shadowRoot.querySelector('.count').textContent;
    });
    report.historyAfterReload = historyAfterReload;

    report.pageErrors = pageErrors;
    report.consoleErrors = consoleErrors;
    report.findings = findings;

    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (context) await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
