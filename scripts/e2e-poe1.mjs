// End-to-end verification of PoE1 full support, PoE1/PoE2 simultaneous `Standard` isolation,
// legacy PoE2 storage migration + 10 MB quota safety, and single-active-engine PoB1/PoB2 switching.
// Usage: node scripts/build.mjs && node scripts/e2e-poe1.mjs
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockTradeHtml, getServiceWorker, launchExtensionContext } from './e2e-interactive.mjs';
import { encodePobCode } from './pob/export-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const POE1_URL = 'https://www.pathofexile.com/trade/search/Standard/Poe1Slug1';
const POE2_URL = 'https://www.pathofexile.com/trade2/search/Standard/Poe2Slug1';

// Open the drawer, click `opener` to show the import form (the PoB tab, or the edit button once a build is loaded), and import.
async function importPobBuild(page, code, opener = '[data-k="tab:pob"]') {
  const click = (selector) =>
    page.evaluate((sel) => document.getElementById('poe2zh-drawer-host').shadowRoot.querySelector(sel).click(), selector);
  await click('.toggle-tab');
  await click(opener);
  await page.evaluate((c) => {
    const ta = document.getElementById('poe2zh-drawer-host').shadowRoot.querySelector('textarea.pob-code');
    ta.value = c;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }, code);
  await click('[data-k="pob-import"]');
}

function buildMockPoe1Html() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Trade - Path of Exile</title>
  <style>
    body { background: #101012; color: #ddd; font-family: sans-serif; margin: 0; }
    #trade { max-width: 1180px; margin: 0 auto; padding: 12px 20px; }
    .results .row { position: relative; min-height: 96px; padding: 8px 12px 44px 12px; border: 1px solid #333; margin-bottom: 8px; }
    .results .row .searchBy { display: inline-block; margin-right: 4px; }
  </style>
</head>
<body>
  <div id="trade">
    <div class="nav-tabs"><a href="/trade/search/Standard">Search Listed Items</a></div>
    <div class="search-panel">
      <div class="search-bar">
        <input id="item-search" placeholder="Search Items..." />
        <button id="btn-search-fetch" type="button">Search</button>
      </div>
      <div class="filter-group">
        <div class="filter-group-header"><span class="title">Map Filters</span></div>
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
            <span class="filter-inputs">
              <input id="life-min" placeholder="min" />
              <input id="life-max" placeholder="max" />
            </span>
          </div>
        </div>
      </div>
      <div class="multiselect" id="bilingual-dd">
        <input id="dd-input" />
        <div id="dd-out"></div>
      </div>
    </div>
    <div class="results">
      <h3>Showing 6 results (6 matched)</h3>
      <div class="resultset" id="resultset"></div>
    </div>
  </div>
  <script>
    window.__storeMutations = [];
    const store = {
      state: { persistent: { stats: [{ type: 'and', disabled: false, filters: [] }] } },
      _mutations: { pushStatGroup: [() => {}], setStatFilter: [() => {}] },
      commit(name, payload) {
        window.__storeMutations.push({ name, payload });
        if (name === 'pushStatGroup') store.state.persistent.stats.push({ type: payload.type || 'and', disabled: false, filters: [] });
        else if (name === 'setStatFilter') {
          const g = store.state.persistent.stats[payload.group];
          if (g) g.filters.push(payload.value);
        }
      }
    };
    const sampleOpts = [
      { id: 'explicit.stat_3299347043', type: 'explicit', text: '+# to maximum Life' },
      { id: 'explicit.stat_3372524247', type: 'explicit', text: '+#% to Fire Resistance' }
    ];
    // Simulate Vue 2 component tree with filterOptions method
    const multiselectVm = {
      filterOptions(opts, search) {
        return opts.filter((o) => o.text.toLowerCase().includes(String(search || '').toLowerCase()));
      },
      $options: { methods: {} },
      $children: []
    };
    multiselectVm.$options.methods.filterOptions = multiselectVm.filterOptions;
    window.app = { $store: store, $children: [multiselectVm] };
    window.__runDdFilter = (q) => multiselectVm.filterOptions(sampleOpts, q).map((o) => o.id);

    function renderItems(entries) {
      const rs = document.getElementById('resultset');
      rs.innerHTML = '';
      for (const e of entries) {
        const row = document.createElement('div');
        row.className = 'row';
        row.setAttribute('data-id', e.id);
        const left = document.createElement('div');
        left.className = 'left';
        const sb = document.createElement('button');
        sb.className = 'searchBy';
        sb.textContent = 'Search';
        left.appendChild(sb);
        row.appendChild(left);

        const mid = document.createElement('div');
        mid.className = 'middle';
        const hdr = document.createElement('div');
        hdr.className = 'itemHeader';
        const nm = document.createElement('div');
        nm.className = 'itemName';
        nm.textContent = [e.item.name, e.item.baseType || e.item.typeLine].filter(Boolean).join(' ');
        hdr.appendChild(nm);
        mid.appendChild(hdr);
        for (const [cls, field] of [['implicitMod', 'implicitMods'], ['explicitMod', 'explicitMods'], ['utilityMod', 'utilityMods'], ['veiledMod', 'veiledMods'], ['crucibleMod', 'crucibleMods']]) {
          for (const m of e.item[field] || []) {
            const d = document.createElement('div');
            d.className = cls;
            d.textContent = typeof m === 'string' ? m : (m.description || '');
            mid.appendChild(d);
          }
        }
        row.appendChild(mid);

        const right = document.createElement('div');
        right.className = 'right';
        const price = document.createElement('div');
        price.className = 'price';
        price.innerHTML = '<span data-field="price"><span>1</span></span> <span class="currency-text"><img alt="' + (e.listing?.price?.currency || 'divine') + '"/></span>';
        right.appendChild(price);
        row.appendChild(right);
        rs.appendChild(row);
      }
    }

    document.getElementById('btn-search-fetch').addEventListener('click', async () => {
      const sRes = await fetch('/api/trade/search/Standard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: {
              stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3372524247', value: { min: 10, weight: 2 } }] }]
            }
          })
      });
      const sJson = await sRes.json();
      const fRes = await fetch('/api/trade/fetch/' + sJson.result.join(',') + '?query=' + sJson.id);
      const fJson = await fRes.json();
      renderItems(fJson.result);
    });
  </script>
</body>
</html>`;
}

async function main() {
  const [poe1Items, poe1NinjaStd, poe2Items, poe2NinjaStd, poe2Xml] = await Promise.all([
    fs.readFile(path.join(FIXTURES, 'poe1-fetch-items.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES, 'poe1-poe-ninja-standard.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES, 'fetch-items.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES, 'poe-ninja-standard.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(FIXTURES, 'pob-build-warrior.xml'), 'utf8')
  ]);

  // Normalize PoE1 fixture prices to 1 divine so dual-mode Chaos/Div check is deterministic
  const poe1Entries = poe1Items.result.map((e, i) => ({
    ...e,
    id: e.id || `poe1_${i}`,
    listing: { ...(e.listing || {}), price: { type: '~b/o', amount: 1, currency: 'divine' } }
  }));

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe1zh-e2e-'));
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
  let context = null;

  try {
    context = await launchExtensionContext(userDataDir);
    const sw = await getServiceWorker(context);
    const swErrors = [];
    const pageErrors = [];
    const consoleErrors = [];
    sw.on('pageerror', (e) => swErrors.push(e.message));

    // 1. Wait for onInstalled to finish initial setup, THEN simulate pre-upgrade legacy PoE2 storage
    await sw.evaluate(async () => {
      for (let i = 0; i < 50; i++) {
        const cur = await chrome.storage.local.get(['poe2zh_bookmarks', 'poe2zh_settings']);
        if (cur.poe2zh_bookmarks && cur.poe2zh_settings) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      await chrome.storage.local.set({
        poe2zh_bookmarks: {
          folders: [{ id: 'default', name: '常用裝備', collapsed: false }],
          bookmarks: [{ id: 'leg_bm_1', folderId: 'default', title: '舊版PoE2書籤', league: 'Standard', queryId: 'legacyQ1', payload: null, createdAt: 1 }]
        },
        poe2zh_history: [{ id: 'leg_h_1', league: 'Standard', queryId: 'legacyQ1', title: '舊版PoE2歷史', total: 10, payload: null, ts: 1 }],
        poe2zh_rates: { Standard: { league: 'Standard', primary: 'exalted', ratesToPrimary: { exalted: 1, divine: 100 }, fetchedAt: Date.now(), status: 'ok' } },
        poe2zh_dict: { version: '2025-01-01', schemaVersion: 3, stats: { 'explicit.stat_1': { en: 'a', tw: 'b' } }, pad: 'x'.repeat(1_500_000) }
      });
    });

    await context.route('https://www.pathofexile.com/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/api/trade2/search/')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'Poe2Slug1', total: poe2Items.result.length, result: poe2Items.result.map((x) => x.id) }) });
      } else if (url.includes('/api/trade2/fetch/')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(poe2Items) });
      } else if (url.includes('/api/trade/search/')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'Poe1Slug1', total: poe1Entries.length, result: poe1Entries.map((x) => x.id) }) });
      } else if (url.includes('/api/trade/fetch/')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: poe1Entries }) });
      } else if (url.includes('/trade2/')) {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: buildMockTradeHtml() });
      } else if (url.includes('/trade/')) {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: buildMockPoe1Html() });
      } else {
        await route.abort();
      }
    });
    await context.route('https://poe.ninja/poe1/api/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(poe1NinjaStd.data) })
    );
    await context.route('https://poe.ninja/poe2/api/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(poe2NinjaStd.data) })
    );

    const watchPage = (p) => {
      p.on('pageerror', (e) => pageErrors.push(e.message));
      p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      return p;
    };

    // 2. Open PoE1 tab and PoE2 tab simultaneously on `Standard`
    const poe1Page = watchPage(await context.newPage());
    await poe1Page.goto(POE1_URL, { waitUntil: 'domcontentloaded' });
    await poe1Page.waitForSelector('#poe2zh-drawer-host', { state: 'attached', timeout: 15000 });
    await poe1Page.waitForTimeout(600);

    const poe2Page = watchPage(await context.newPage());
    await poe2Page.goto(POE2_URL, { waitUntil: 'domcontentloaded' });
    await poe2Page.waitForSelector('#poe2zh-drawer-host', { state: 'attached', timeout: 15000 });
    await poe2Page.waitForTimeout(600);

    // 3. Verify legacy PoE2 data preserved & legacy poe2zh_dict reclaimed
    const storageCheck = await sw.evaluate(async () => {
      const s = await chrome.storage.local.get(['poe2zh_dict', 'poe2zh_bookmarks', 'poe2zh_history', 'poe2zh_rates', 'poe1zh_rates', 'poe1zh_bookmarks', 'poe1zh_history']);
      return {
        hasLegacyDict: 'poe2zh_dict' in s,
        poe2BmCount: s.poe2zh_bookmarks?.bookmarks?.length,
        poe2BmTitle: s.poe2zh_bookmarks?.bookmarks?.[0]?.title,
        poe2HasLegacyHist: (s.poe2zh_history || []).some((h) => h.id === 'leg_h_1'),
        poe2StdPrimary: s.poe2zh_rates?.Standard?.primary,
        poe1StdPrimary: s.poe1zh_rates?.Standard?.primary,
        poe1HasPoe2LegacyHist: (s.poe1zh_history || []).some((h) => h.id === 'leg_h_1')
      };
    });
    check('legacy poe2zh_dict reclaimed', !storageCheck.hasLegacyDict, JSON.stringify(storageCheck));
    check('legacy PoE2 bookmarks preserved', storageCheck.poe2BmTitle === '舊版PoE2書籤', JSON.stringify(storageCheck));
    check('legacy PoE2 history preserved & isolated from PoE1', storageCheck.poe2HasLegacyHist && !storageCheck.poe1HasPoe2LegacyHist, JSON.stringify(storageCheck));
    check('PoE1 and PoE2 Standard currency rates isolated', storageCheck.poe1StdPrimary === 'chaos' && storageCheck.poe2StdPrimary === 'exalted', JSON.stringify(storageCheck));

    // 4. Verify PoE1 UI labels, Tiers dropdown, Vue 2 bilingual search, search results, Chaos/Div badge, hit highlight & quick-filter
    const mapFilterZh = await poe1Page.locator('.filter-group-header .title .poe2zh-ui-zh').first().textContent();
    check('PoE1 Map Filters shows 地圖篩選 (not 換界石篩選)', mapFilterZh?.trim() === '地圖篩選', mapFilterZh);

    const tierCount = await poe1Page.locator('#life-filter .poe2zh-tier-select option').count();
    check('PoE1 Tiers dropdown populated for +# to maximum Life', tierCount > 5, String(tierCount));

    const ddRes = await poe1Page.evaluate(() => window.__runDdFilter('火焰抗性'));
    check('PoE1 Vue 2 bilingual dropdown search matches Chinese query', ddRes.includes('explicit.stat_3372524247'), JSON.stringify(ddRes));

    await poe1Page.click('#btn-search-fetch');
    await poe1Page.waitForSelector('.resultset > div.row[data-id] .poe2zh-price-eq', { timeout: 10000 });
    await poe1Page.waitForTimeout(400);

    const eqBadges = await poe1Page.locator('.poe2zh-price-eq').allTextContents();
    check('PoE1 dual badge shows Chaos (never Ex)', eqBadges.length > 0 && eqBadges.every((t) => t.includes('Chaos') && !t.includes('Ex')), JSON.stringify(eqBadges));

    const qfBtnCount = await poe1Page.locator('.poe2zh-qf-btn').count();
    check('PoE1 quick-filter +/- buttons injected', qfBtnCount > 0, String(qfBtnCount));

    const hitCount = await poe1Page.locator('[data-poe2zh-hit="1"]').count();
    check('PoE1 hit highlight applied for searched Life stat', hitCount > 0, String(hitCount));

    const modZhCount = await poe1Page.locator('.poe2zh-mod-zh').count();
    check('PoE1 item mods translated across domains', modZhCount >= 10, String(modZhCount));

    // Quick-filter click writes mutation into PoE1 Vue store
    await poe1Page.locator('.poe2zh-qf-btn[data-poe2zh-qf-mode="not"]').first().click();
    await poe1Page.waitForTimeout(300);
    const mutations = await poe1Page.evaluate(() => window.__storeMutations);
    check('PoE1 quick-filter NOT writes into store', mutations.some((m) => m.name === 'pushStatGroup' && m.payload?.type === 'not'), JSON.stringify(mutations));

    // 5. PoB1 import + Timeless warning + compare + switch to PoE2 PoB2 compare + switch back to PoE1
    const poe1Code = encodePobCode(await fs.readFile(path.join(FIXTURES, 'pob-build-poe1-330.xml'), 'utf8'));
    const poe1TimelessCode = encodePobCode(await fs.readFile(path.join(FIXTURES, 'pob-build-poe1-timeless.xml'), 'utf8'));
    const poe2Code = encodePobCode(poe2Xml);

    await importPobBuild(poe1Page, poe1Code);
    await poe1Page.waitForFunction(() => {
      const btns = [...document.querySelectorAll('.poe2zh-pob-compare')];
      return btns.length > 0 && btns.every((b) => b.getAttribute('data-state') === 'idle');
    }, { timeout: 25000 });
    check('PoB1 3.30 build imported via drawer', true);

    // Close drawer, hover first PoE1 convertible row, and click compare
    await poe1Page.evaluate(() => document.getElementById('poe2zh-drawer-host').shadowRoot.querySelector('.close-btn').click());
    const firstRow = poe1Page.locator('.resultset > div.row[data-id]').first();
    await firstRow.hover();
    const firstBtn = firstRow.locator('.poe2zh-pob-compare');
    await firstBtn.click();
    await poe1Page.waitForFunction(() => {
      const b = document.querySelector('.poe2zh-pob-compare');
      return b && ['ok', 'no-slot'].includes(b.getAttribute('data-state'));
    }, { timeout: 20000 });
    const poe1BtnState = await firstBtn.getAttribute('data-state');
    const poe1ModalOpen = await poe1Page.evaluate(() => Boolean(document.getElementById('poe2zh-pob-modal-host')?.shadowRoot?.querySelector('dialog')?.open));
    check('PoB1 compare completed and modal opened', poe1BtnState === 'ok' && poe1ModalOpen, `state=${poe1BtnState} modal=${poe1ModalOpen}`);

    const buildStored = await sw.evaluate(async () => {
      const r = await chrome.storage.local.get(['poe1zh_pob_build']);
      return Boolean(r.poe1zh_pob_build);
    });
    check('PoB1 build persisted under poe1zh_pob_build', buildStored);

    // Import PoE2 build on PoE2 tab -> engine switches cleanly to PoB2!
    await importPobBuild(poe2Page, poe2Code);
    await poe2Page.waitForFunction(() => {
      const sr = document.getElementById('poe2zh-drawer-host').shadowRoot;
      return sr.textContent.includes('Lv') && sr.querySelector('[data-k="pob-edit"]');
    }, { timeout: 25000 });
    check('Engine switched cleanly from PoB1 to PoB2 on PoE2 tab', true);

    // Switch back to PoE1 Timeless build via drawer
    await importPobBuild(poe1Page, poe1TimelessCode, '[data-k="pob-edit"]');
    await poe1Page.waitForFunction(() => {
      const sr = document.getElementById('poe2zh-drawer-host').shadowRoot;
      return sr.textContent.includes('永恆珠寶');
    }, { timeout: 25000 });
    check('Engine switched back to PoB1 and displayed Timeless Jewel warning', true);

    // 6. Storage quota check with both games initialized + both PoB XMLs saved
    const bytesUsed = await sw.evaluate(async () => ({
      bytes: await chrome.storage.local.getBytesInUse(),
      quota: chrome.storage.local.QUOTA_BYTES
    }));
    const usedMB = +(bytesUsed.bytes / 1048576).toFixed(3);
    check('chrome.storage.local usage well under 5 MB budget', usedMB < 5, `${usedMB} MB / ${(bytesUsed.quota / 1048576).toFixed(0)} MB`);

    // 7. Close all trade tabs -> offscreen document closes cleanly
    await poe1Page.close();
    await poe2Page.close();
    const closed = await sw.evaluate(async () => {
      for (let i = 0; i < 60 && (await chrome.offscreen.hasDocument()); i++) {
        await new Promise((r) => setTimeout(r, 100));
      }
      return !(await chrome.offscreen.hasDocument());
    });
    check('offscreen document closed after all trade tabs closed', closed);

    check('0 console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors));
    check('0 page errors', pageErrors.length === 0, JSON.stringify(pageErrors));
    check('0 service worker errors', swErrors.length === 0, JSON.stringify(swErrors));

    console.log(JSON.stringify({ passed: checks.filter((c) => c.ok).length, total: checks.length, checks }, null, 2));
    if (checks.some((c) => !c.ok)) process.exit(1);
  } finally {
    await context?.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
