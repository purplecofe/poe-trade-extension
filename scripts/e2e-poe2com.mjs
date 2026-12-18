// Dual-origin E2E test for https://pathofexile2.com/trade/* using its real DOM & API contract:
// - NO #trade element; Vue 3 mounts on #app[data-v-app] with globalProperties.$store
// - .trade__navigation is teleported into .poe2-nav__breadcrumbs outside <main class="trade__main">
// - API endpoints use /api/trade/search/poe2/<league> and /api/trade/fetch/<ids>?query=<id>&realm=poe2
// Usage: npm run build && node scripts/e2e-poe2com.mjs
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServiceWorker, launchExtensionContext } from './e2e-interactive.mjs';
import { encodePobCode } from './pob/export-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const START_URL = 'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/Poe2Slug1';

function buildMockPoe2ComHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Trade - Path of Exile 2</title>
  <style>
    body { background: #0f1115; color: #dcdcdc; font-family: sans-serif; margin: 0; }
    .trade__main { max-width: 1180px; margin: 0 auto; padding: 12px 20px; }
    .results .row { position: relative; min-height: 96px; padding: 8px 12px 44px 12px; border: 1px solid #2b2d34; margin-bottom: 8px; }
    .results .row .refresh { position: absolute; top: 8px; left: 8px; width: 30px; height: 30px; display: none; }
    .results .row .copy { position: absolute; bottom: 8px; left: 8px; width: 30px; height: 30px; display: none; }
    .results .row .searchBy { position: absolute; bottom: 8px; left: 46px; width: 30px; height: 30px; display: none; }
    .results .row:hover .refresh,
    .results .row:hover .copy,
    .results .row:hover .searchBy { display: block; }
  </style>
</head>
<body>
  <div id="app" data-v-app="">
    <header class="poe2-nav">
      <div class="poe2-nav__breadcrumbs">
        <div class="trade__navigation">
          <ul class="main" role="tablist">
            <li class="menu-search active"><a href="/trade/search/poe2"><span>Search Listed Items</span></a></li>
            <li class="menu-exchange"><a href="/trade/exchange/poe2"><span>Bulk Item Exchange</span></a></li>
          </ul>
          <ul class="account" role="tablist">
            <li class="menu-about"><a href="/trade/about"><span>About</span></a></li>
            <li class="menu-settings"><a href="/trade/settings"><span>Settings</span></a></li>
          </ul>
        </div>
      </div>
    </header>
    <main class="trade__main">
      <div class="search-panel">
        <div class="search-bar">
          <input id="item-search" placeholder="Search Items..." />
          <button id="btn-search-fetch" class="btn search-btn" type="button">Search</button>
          <button id="btn-search-xhr" class="btn clear-btn" type="button">Clear</button>
        </div>
        <div class="filter-group">
          <div class="filter-group-header"><span class="title">Type Filters</span></div>
          <div class="filter-group-body">
            <div class="filter">
              <div class="filter-title">Item Category</div>
              <div class="multiselect"><span class="multiselect__single">Body Armour</span></div>
            </div>
          </div>
        </div>
        <div class="filter-group">
          <div class="filter-group-header"><span class="title">Stat Filters</span></div>
          <div class="filter-group-body">
            <div class="filter" id="life-filter">
              <div class="filter-title">+# to maximum Life</div>
              <span class="filter-body">
                <input id="life-min" placeholder="min" />
                <input id="life-max" placeholder="max" />
              </span>
            </div>
          </div>
        </div>
      </div>
      <div class="results">
        <h3>Showing 2 results (2 matched)</h3>
        <div class="resultset" id="resultset"></div>
      </div>
    </main>
  </div>
  <script>
    window.__storeMutations = [];
    const store = {
      state: {
        persistent: {
          stats: [
            { type: 'and', disabled: false, filters: [] }
          ]
        }
      },
      _mutations: {
        pushStatGroup: [() => {}],
        setStatFilter: [() => {}]
      },
      commit(name, payload) {
        window.__storeMutations.push({ name, payload });
        if (name === 'pushStatGroup') {
          store.state.persistent.stats.push({
            type: payload.type || 'and',
            disabled: false,
            filters: payload.filters || []
          });
        } else if (name === 'setStatFilter') {
          const group = store.state.persistent.stats[payload.index];
          if (group) {
            group.filters = group.filters || [];
            group.filters.push(payload.filter);
          }
        }
      }
    };

    const appEl = document.getElementById('app');
    appEl.__vue_app__ = {
      config: { globalProperties: { $store: store } },
      _container: { _vnode: null }
    };

    function renderItems(items) {
      const rs = document.getElementById('resultset');
      rs.innerHTML = '';
      for (const entry of items) {
        const row = document.createElement('div');
        row.className = 'row';
        row.setAttribute('data-id', entry.id);

        const copyBtn = document.createElement('button');
        copyBtn.className = 'copy';
        row.appendChild(copyBtn);
        const searchByBtn = document.createElement('button');
        searchByBtn.className = 'searchBy';
        row.appendChild(searchByBtn);

        const header = document.createElement('div');
        header.className = 'item-popup__header-line';
        header.textContent = entry.item.baseType || entry.item.typeLine || '';
        row.appendChild(header);

        const mods = entry.item.explicitMods || [];
        for (const mod of mods) {
          const modDiv = document.createElement('div');
          modDiv.className = 'item-mod item-mod--explicit';
          const span = document.createElement('span');
          span.className = 'lc';
          if (mod.hash) span.setAttribute('data-field', mod.hash);
          span.textContent = mod.description;
          modDiv.appendChild(span);
          row.appendChild(modDiv);
        }

        const price = document.createElement('div');
        price.className = 'price';
        price.innerHTML = '<span data-field="price"><span class="currency-text"><span class="amount">' + entry.listing.price.amount + '</span> ' + entry.listing.price.currency + '</span></span>';
        row.appendChild(price);

        rs.appendChild(row);
      }
    }

    function currentLeagueFromPath() {
      const m = location.pathname.match(/\\/trade\\/(?:search|exchange)\\/(?:poe2\\/)?([^/?#]+)/i);
      return m ? decodeURIComponent(m[1]) : 'Standard';
    }

    document.getElementById('btn-search-fetch').addEventListener('click', async () => {
      const league = currentLeagueFromPath();
      const sRes = await fetch('/api/trade/search/poe2/' + encodeURIComponent(league), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: {
            type: 'Plate Armour',
            stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043', value: { min: 40 } }] }]
          }
        })
      });
      const sData = await sRes.json();
      const fRes = await fetch('/api/trade/fetch/' + sData.result.join(',') + '?query=' + encodeURIComponent(sData.id) + '&realm=poe2');
      const fData = await fRes.json();
      renderItems(fData.result);
    });

    document.getElementById('btn-search-xhr').addEventListener('click', () => {
      const league = currentLeagueFromPath();
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/trade/search/poe2/' + encodeURIComponent(league));
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.addEventListener('load', () => {
        const sData = JSON.parse(xhr.responseText);
        const fXhr = new XMLHttpRequest();
        fXhr.open('GET', '/api/trade/fetch/' + sData.result.join(',') + '?query=' + encodeURIComponent(sData.id) + '&realm=poe2');
        fXhr.addEventListener('load', () => {
          const fData = JSON.parse(fXhr.responseText);
          renderItems(fData.result);
        });
        fXhr.send();
      });
      xhr.send(JSON.stringify({
        query: {
          type: 'Body Armour',
          stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043', value: { min: 50 } }] }]
        }
      }));
    });
  </script>
</body>
</html>`;
}

async function main() {
  const readJson = async (name) => JSON.parse(await fs.readFile(path.join(FIXTURES, name), 'utf8'));
  const [{ cases }, ninjaLeague, ninjaStd, ninjaHc, xml] = await Promise.all([
    readJson('pob-trade-items.json'),
    readJson('poe-ninja-league.json'),
    readJson('poe-ninja-standard.json'),
    readJson('poe-ninja-hardcore.json'),
    fs.readFile(path.join(FIXTURES, 'pob-build-warrior.xml'), 'utf8')
  ]);

  const armorCase = cases.find((c) => /Body Armour/i.test(c.item?.category || '') || /Armour|Robe|Vest|Plate|Cuirass|Jacket/i.test(c.item?.baseType || c.item?.typeLine || '')) || cases[0];
  const entries = [
    {
      id: 'poe2_item_1',
      listing: { price: { type: '~b/o', amount: 2, currency: 'divine' } },
      item: {
        ...armorCase.item,
        id: 'poe2_item_1',
        baseType: armorCase.item.baseType || armorCase.item.typeLine,
        explicitMods: [
          { description: '+62 to maximum Life', domain: 'explicit', hash: 'stat.explicit.stat_3299347043' },
          { description: '+24% to Fire Resistance', domain: 'explicit', hash: 'stat.explicit.stat_3372524247' }
        ]
      }
    },
    {
      id: 'poe2_item_2',
      listing: { price: { type: '~b/o', amount: 15, currency: 'exalted' } },
      item: {
        name: 'TestBoots',
        baseType: 'Fortress Sabatons',
        ilvl: 80,
        explicitMods: [
          { description: '25% increased Movement Speed', domain: 'explicit', hash: 'stat.explicit.stat_2250533757' }
        ]
      }
    }
  ];

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-e2e-poe2com-'));
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  let context = null;
  try {
    context = await launchExtensionContext(userDataDir);
    const sw = await getServiceWorker(context);
    const hasEngine = () => sw.evaluate(() => chrome.offscreen.hasDocument());
    const waitForEngine = (want) =>
      sw.evaluate(async (target) => {
        for (let i = 0; i < 100 && (await chrome.offscreen.hasDocument()) !== target; i++) {
          await new Promise((r) => setTimeout(r, 50));
        }
        return chrome.offscreen.hasDocument();
      }, want);

    const legacyRequests = [];
    const poe2ApiSearchUrls = [];
    let searchSeq = 0;

    await context.route('https://www.pathofexile.com/**', async (route) => {
      legacyRequests.push(route.request().url());
      await route.abort();
    });

    await context.route('https://pathofexile2.com/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (url.includes('/api/trade/search/') && method === 'POST') {
        poe2ApiSearchUrls.push(url);
        searchSeq += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: `poe2_q_${searchSeq}`,
            total: 2,
            result: entries.map((e) => e.id)
          })
        });
        return;
      }
      if (url.includes('/api/trade/fetch/')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ result: entries })
        });
        return;
      }
      if (url.includes('/trade/')) {
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: buildMockPoe2ComHtml()
        });
        return;
      }
      await route.abort();
    });

    await context.route('https://poe.ninja/poe2/api/**', async (route) => {
      const u = new URL(route.request().url());
      const league = u.searchParams.get('league') || '';
      const payload = league === 'Standard' ? ninjaStd : league === 'Hardcore' ? ninjaHc : ninjaLeague;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload.data)
      });
    });

    const pageErrors = [];
    const consoleErrors = [];
    const swErrors = [];
    sw.on('pageerror', (e) => swErrors.push(e.message));

    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    await page.goto(START_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#poe2zh-drawer-host', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(400);

    // 1. Mount without #trade & translate both main.trade__main and teleported .trade__navigation
    const mountInfo = await page.evaluate(() => ({
      hasTradeId: Boolean(document.getElementById('trade')),
      hasMainTrade: Boolean(document.querySelector('main.trade__main')),
      hasDrawer: Boolean(document.getElementById('poe2zh-drawer-host')),
      h3Zh: document.querySelector('main.trade__main h3 .poe2zh-ui-zh')?.textContent || '',
      navSearchZh: document.querySelector('.trade__navigation .menu-search .poe2zh-ui-zh')?.textContent || '',
      navExchangeZh: document.querySelector('.trade__navigation .menu-exchange .poe2zh-ui-zh')?.textContent || '',
      placeholder: document.getElementById('item-search')?.getAttribute('placeholder') || ''
    }));
    check('mounts without #trade via main.trade__main', !mountInfo.hasTradeId && mountInfo.hasMainTrade && mountInfo.hasDrawer, JSON.stringify(mountInfo));
    check('translates result count h3 in main.trade__main', mountInfo.h3Zh === '顯示 2 筆結果（共符合 2 筆）', mountInfo.h3Zh);
    check('translates teleported .trade__navigation tabs', Boolean(mountInfo.navSearchZh && mountInfo.navExchangeZh), JSON.stringify(mountInfo));

    // 2. Stat tier selector populates min input
    await page.waitForSelector('#life-filter .poe2zh-tier-select', { timeout: 5000 });
    const tierOptVal = await page.evaluate(() => {
      const sel = document.querySelector('#life-filter .poe2zh-tier-select');
      return sel.options.length > 1 ? sel.options[1].value : '';
    });
    if (tierOptVal) await page.selectOption('#life-filter .poe2zh-tier-select', tierOptVal);
    const minVal = await page.inputValue('#life-min');
    check('stat tier selector inserts and populates min input', Boolean(tierOptVal && minVal), `opt=${tierOptVal} min=${minVal}`);

    // 3. Intercept fetch POST /api/trade/search/poe2 and GET /api/trade/fetch
    await page.click('#btn-search-fetch');
    await page.waitForSelector('.resultset > div.row[data-id="poe2_item_1"] .poe2zh-mod-zh', { timeout: 10000 });
    await page.waitForTimeout(300);
    const fetchState = await page.evaluate(() => {
      const row = document.querySelector('.resultset > div.row[data-id="poe2_item_1"]');
      return {
        modsZh: [...row.querySelectorAll('.poe2zh-mod-zh')].map((el) => el.textContent),
        hits: row.querySelectorAll('[data-poe2zh-hit="1"]').length,
        priceEq: row.querySelector('.poe2zh-price-eq')?.textContent || '',
        qfButtons: row.querySelectorAll('.poe2zh-qf-btn').length
      };
    });
    check('fetch interception translates mods, highlights hit, converts currency', fetchState.modsZh.length >= 2 && fetchState.hits >= 1 && Boolean(fetchState.priceEq), JSON.stringify(fetchState));
    check('quick-filter buttons render on item mods', fetchState.qfButtons >= 4, JSON.stringify(fetchState));

    // 4. Quick-filter click mutates Vuex store discovered via #app.__vue_app__
    await page.locator('.resultset > div.row[data-id="poe2_item_1"] .item-mod').first().hover();
    await page.locator('.resultset > div.row[data-id="poe2_item_1"] .poe2zh-qf-not').first().click();
    await page.waitForTimeout(300);
    const mutations = await page.evaluate(() => window.__storeMutations);
    check('quick-filter mutates Vuex store from #app.__vue_app__', mutations.some((m) => m.name === 'pushStatGroup' || m.name === 'setStatFilter'), JSON.stringify(mutations));

    // 5. Intercept XHR search/fetch
    await page.evaluate(() => { document.getElementById('resultset').innerHTML = ''; });
    await page.click('#btn-search-xhr');
    await page.waitForSelector('.resultset > div.row[data-id="poe2_item_2"] .poe2zh-mod-zh', { timeout: 10000 });
    const xhrMod = await page.textContent('.resultset > div.row[data-id="poe2_item_2"] .poe2zh-mod-zh');
    check('XHR interception works on /api/trade/*', Boolean(xhrMod), xhrMod || '');

    // 6. EN/ZH toggle updates teleported .trade__navigation
    const shadow = (await page.locator('#poe2zh-drawer-host').elementHandle());
    await page.evaluate((host) => {
      host.shadowRoot.querySelector('.toggle-tab').click();
    }, shadow);
    await page.waitForTimeout(200);
    await page.evaluate((host) => {
      const buttons = [...host.shadowRoot.querySelectorAll('button')];
      const settingsTab = buttons.find((b) => b.textContent.trim() === '設定');
      if (settingsTab) settingsTab.click();
    }, shadow);
    await page.waitForTimeout(200);
    await page.evaluate((host) => {
      const buttons = [...host.shadowRoot.querySelectorAll('button')];
      const enBtn = buttons.find((b) => b.textContent.trim() === '英文');
      if (enBtn) enBtn.click();
    }, shadow);
    await page.waitForTimeout(200);
    const enModeCheck = await page.evaluate(() => {
      const span = document.querySelector('.trade__navigation .menu-search a > span');
      const zhSpan = span?.querySelector('.poe2zh-ui-zh');
      const directText = [...(span?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
      return {
        hasEnClass: document.documentElement.classList.contains('poe2zh-mode-en'),
        directText,
        zhDisplay: zhSpan ? getComputedStyle(zhSpan).display : null
      };
    });
    check('EN toggle switches html class and restores teleported nav text', enModeCheck.hasEnClass && enModeCheck.directText === 'Search Listed Items' && enModeCheck.zhDisplay === 'none', JSON.stringify(enModeCheck));
    await page.evaluate((host) => {
      const buttons = [...host.shadowRoot.querySelectorAll('button')];
      const zhBtn = buttons.find((b) => b.textContent.trim() === '中文');
      if (zhBtn) zhBtn.click();
    }, shadow);
    await page.waitForTimeout(150);

    // 7. Save bookmark, replay stays on pathofexile2.com/api/trade/search/poe2, open navigates same-origin
    await page.evaluate((host) => {
      const buttons = [...host.shadowRoot.querySelectorAll('button')];
      const bmTab = buttons.find((b) => b.textContent.trim() === '書籤');
      if (bmTab) bmTab.click();
    }, shadow);
    await page.waitForTimeout(150);
    await page.evaluate((host) => {
      const saveBtn = [...host.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.includes('收藏目前搜尋'));
      if (saveBtn) saveBtn.click();
    }, shadow);
    await page.waitForTimeout(150);
    await page.evaluate((host) => {
      const submitBtn = host.shadowRoot.querySelector('form button[type="submit"]');
      if (submitBtn) submitBtn.click();
    }, shadow);
    await page.waitForTimeout(300);

    const beforeReplayCount = poe2ApiSearchUrls.length;
    const cardDebug = await page.evaluate((host) => {
      const hasReplay = [...host.shadowRoot.querySelectorAll('button')].some((b) => b.textContent.trim() === '重播');
      const cards = [...host.shadowRoot.querySelectorAll('.card > button')];
      const allCardTexts = [...host.shadowRoot.querySelectorAll('.card')].map((c) => c.textContent.trim().slice(0, 80));
      if (!hasReplay && cards[0]) cards[0].click();
      return { hasReplay, cardCount: cards.length, allCardTexts };
    }, shadow);
    await page.waitForTimeout(200);
    const replayTriggered = await page.evaluate((host) => {
      const replayBtn = [...host.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.trim() === '重播');
      if (!replayBtn) return false;
      replayBtn.click();
      return true;
    }, shadow);
    await page.waitForTimeout(800);
    const afterReplayUrl = page.url();
    check(
      'bookmark replay posts to pathofexile2.com/api/trade/search/poe2 and navigates same-origin',
      replayTriggered &&
        poe2ApiSearchUrls.length > beforeReplayCount &&
        poe2ApiSearchUrls.at(-1).startsWith('https://pathofexile2.com/api/trade/search/poe2/') &&
        afterReplayUrl.startsWith('https://pathofexile2.com/trade/search/poe2/'),
      JSON.stringify({ cardDebug, replayTriggered, lastApi: poe2ApiSearchUrls.at(-1), afterReplayUrl })
    );
    check('zero requests sent to www.pathofexile.com', legacyRequests.length === 0, JSON.stringify(legacyRequests));

    // Re-wait after navigation
    await page.waitForSelector('#poe2zh-drawer-host', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(300);

    // 8. SPA pushState to /trade/search/poe2/Standard and /trade/exchange/poe2/Hardcore updates league
    const drawerAfterNav = await page.locator('#poe2zh-drawer-host').elementHandle();
    await page.evaluate((host) => {
      host.shadowRoot.querySelector('.toggle-tab').click();
      const settingsTab = [...host.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.trim() === '設定');
      if (settingsTab) settingsTab.click();
    }, drawerAfterNav);
    await page.waitForTimeout(200);
    await page.evaluate(() => { history.pushState({}, '', '/trade/search/poe2/Standard'); });
    await page.waitForTimeout(500);
    const stdLeagueText = await page.evaluate(() => document.getElementById('poe2zh-drawer-host').shadowRoot.textContent);
    await page.evaluate(() => { history.pushState({}, '', '/trade/exchange/poe2/Hardcore'); });
    await page.waitForTimeout(500);
    const hcLeagueText = await page.evaluate(() => document.getElementById('poe2zh-drawer-host').shadowRoot.textContent);
    check('SPA pushState updates league to Standard and Hardcore', stdLeagueText.includes('Standard') && hcLeagueText.includes('Hardcore'), JSON.stringify({ stdOk: stdLeagueText.includes('Standard'), hcOk: hcLeagueText.includes('Hardcore'), hcSample: hcLeagueText.slice(0, 120) }));

    // 9. PoB compare button CSS under main.trade__main + offscreen engine lifecycle tracking
    const code = await encodePobCode(xml);
    const pobBtnHost = await page.locator('#poe2zh-drawer-host').elementHandle();
    await page.evaluate((host) => {
      if (!host.shadowRoot.querySelector('.drawer.open')) {
        host.shadowRoot.querySelector('.toggle-tab').click();
      }
    }, pobBtnHost);
    await page.waitForTimeout(150);
    await page.evaluate((host) => {
      const pobTab = [...host.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.trim() === 'PoB');
      if (pobTab) pobTab.click();
    }, pobBtnHost);
    await page.waitForTimeout(150);
    await page.evaluate(({ host, c }) => {
      const ta = host.shadowRoot.querySelector('textarea');
      if (ta) {
        ta.value = c;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const btn = [...host.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.trim() === '匯入');
      if (btn) btn.click();
    }, { host: pobBtnHost, c: code });
    const engineStarted = await waitForEngine(true);
    check('PoB offscreen engine starts on pathofexile2.com/trade/*', engineStarted);

    // Close drawer so backdrop does not intercept page clicks on 1440px viewport
    await page.evaluate((host) => {
      host.shadowRoot.querySelector('.close-btn')?.click();
    }, pobBtnHost);
    await page.waitForTimeout(150);

    // Check PoB button style under main.trade__main
    await page.evaluate(() => { document.getElementById('resultset').innerHTML = ''; });
    await page.click('#btn-search-fetch');
    await page.waitForSelector('.resultset > div.row[data-id="poe2_item_1"] .poe2zh-pob-compare', { state: 'attached', timeout: 10000 });
    const pobStyleBeforeHover = await page.evaluate(() => {
      const btn = document.querySelector('.resultset > div.row[data-id="poe2_item_1"] .poe2zh-pob-compare');
      const cs = getComputedStyle(btn);
      return { position: cs.position, display: cs.display };
    });
    await page.hover('.resultset > div.row[data-id="poe2_item_1"]');
    await page.waitForTimeout(100);
    const pobStyleAfterHover = await page.evaluate(() => {
      const btn = document.querySelector('.resultset > div.row[data-id="poe2_item_1"] .poe2zh-pob-compare');
      const cs = getComputedStyle(btn);
      return { position: cs.position, display: cs.display };
    });
    check(
      'PoB compare button positions and shows on hover under main.trade__main',
      pobStyleBeforeHover.position === 'absolute' && pobStyleAfterHover.display === 'flex',
      JSON.stringify({ pobStyleBeforeHover, pobStyleAfterHover })
    );

    // Close an unrelated tab: engine MUST stay alive because pathofexile2.com/trade/* is still open
    const blankPage = await context.newPage();
    await blankPage.goto('about:blank');
    await blankPage.close();
    await page.waitForTimeout(400);
    check('PoB engine stays alive when unrelated tab closes while pathofexile2.com tab stays open', await hasEngine());

    // Close the pathofexile2.com trade tab: engine MUST close
    const keepOpen = await context.newPage();
    await keepOpen.goto('about:blank');
    await page.close();
    const engineClosed = await waitForEngine(false) === false;
    check('PoB engine closes after last pathofexile2.com/trade/* tab closes', engineClosed);
    await keepOpen.close();

    check('zero console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors));
    check('zero page errors', pageErrors.length === 0, JSON.stringify(pageErrors));
    check('zero service worker errors', swErrors.length === 0, JSON.stringify(swErrors));

    for (const c of checks) {
      console.log(`${c.ok ? 'PASS' : 'FAIL'} | ${c.name}${c.detail && !c.ok ? ` :: ${c.detail}` : ''}`);
    }
    const failed = checks.filter((c) => !c.ok);
    if (failed.length > 0) {
      process.exitCode = 1;
    } else {
      console.log(`\nALL ${checks.length} pathofexile2.com E2E CHECKS PASSED`);
    }
  } finally {
    if (context) await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
