// Renders the Chrome Web Store images into store-assets/real-ui/.
// The extension UI is the real, loaded extension; the page behind it is a mock of the trade site.
// Usage: npm run build && node scripts/store-assets.mjs   (needs `npx playwright install chromium`)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { buildMockTradeHtml, getServiceWorker } from './e2e-interactive.mjs';
import { summarizeQueryTitle } from '../src/core/bookmarks-history.js';
import { encodePobCode } from './pob/export-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'store-assets', 'real-ui');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const LEAGUE = 'Conquerors of Wraeclast';
const TRADE_URL = `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(LEAGUE)}`;

const readFixture = (name) => fs.readFile(path.join(FIXTURES, name), 'utf8');

// ---------- demo data ----------
const mod = (id, description, tier, min, max) => ({
  description,
  domain: 'explicit',
  hash: `stat.explicit.${id}`,
  mods: [{ name: '', tier, magnitudes: [{ min: String(min), max: String(max) }] }]
});
const MOVE = 'stat_2250533757';
const LIFE = 'stat_3299347043';
const COLD = 'stat_4220027924';
const FIRE = 'stat_3372524247';
const LIGHTNING = 'stat_1671376347';
const STUN = 'stat_915769802';
const ATTR_REQ = 'stat_3639275092';

const boots = (id, name, baseType, price, mods) => ({
  id,
  listing: { price: { type: '~b/o', ...price } },
  item: { id, name, baseType, typeLine: baseType, rarity: 'Rare', ilvl: 82, explicitMods: mods }
});
const ENTRIES = [
  boots('demo_1', 'Fate Track', 'Bulwark Greaves', { amount: 2, currency: 'divine' }, [
    mod(MOVE, '35% increased Movement Speed', 'P1', 35, 35),
    mod(LIFE, '+126 to maximum Life', 'P1', 120, 139),
    mod(COLD, '+38% to [Resistances|Cold Resistance]', 'S2', 36, 40),
    mod(STUN, '+105 to [StunThreshold|Stun Threshold]', 'S4', 96, 115),
    mod(ATTR_REQ, '30% reduced [Attributes|Attribute] Requirements', 'S2', 30, 30)
  ]),
  boots('demo_2', 'Blight Stride', 'Bound Sandals', { amount: 250, currency: 'exalted' }, [
    mod(MOVE, '30% increased Movement Speed', 'P2', 30, 30),
    mod(LIFE, '+113 to maximum Life', 'P2', 100, 119),
    mod(LIGHTNING, '+22% to [Resistances|Lightning Resistance]', 'S5', 21, 25)
  ]),
  boots('demo_3', 'Damnation Spur', 'Feathered Sandals', { amount: 40, currency: 'chaos' }, [
    mod(MOVE, '30% increased Movement Speed', 'P2', 30, 30),
    mod(LIFE, '+97 to maximum Life', 'P3', 80, 99),
    mod(FIRE, '+41% to [Resistances|Fire Resistance]', 'S1', 41, 45)
  ])
];
const SHIELD = {
  id: 'demo_shield',
  listing: { price: { type: '~b/o', amount: 12, currency: 'divine' } },
  item: {
    id: 'demo_shield',
    name: 'Sorrow Emblem',
    baseType: 'Tawhoan Tower Shield',
    typeLine: 'Tawhoan Tower Shield',
    rarity: 'Rare',
    ilvl: 82,
    properties: [
      { name: 'Tower Shield', values: [], displayMode: 0, type: 109 },
      { name: '[Quality]', values: [['+23%', 1]], displayMode: 0, type: 6 }
    ],
    sockets: [{ group: 0, type: 'rune' }, { group: 1, type: 'rune' }],
    socketedItems: [{ typeLine: 'Perfect Iron Rune', socket: 0 }, { typeLine: 'Perfect Iron Rune', socket: 1 }],
    runeMods: ['40% increased [Armour|Armour], [Evasion] and [EnergyShield|Energy Shield]'],
    explicitMods: [
      mod('stat_3484657501', '+306 to [Armour|Armour]', 'P1', 277, 310),
      mod('stat_1062208444', '109% increased [Armour|Armour]', 'P1', 101, 110),
      mod('stat_1062208444', '45% increased [Armour|Armour]', 'P1', 39, 45),
      mod('stat_3771516363', '8% additional [Physical|Physical] Damage Reduction', 'S1', 7, 8),
      mod(LIGHTNING, '+42% to [Resistances|Lightning Resistance]', 'S1', 41, 45),
      mod('stat_4080418644', '+33 to [Strength|Strength]', 'S1', 31, 33)
    ]
  }
};
const SEARCH = {
  query: {
    status: { option: 'securable' },
    stats: [
      {
        type: 'and',
        filters: [
          { id: `explicit.${MOVE}`, value: { min: 30 } },
          { id: `explicit.${LIFE}`, value: { min: 80 } }
        ]
      }
    ],
    filters: { type_filters: { filters: { category: { option: 'armour.boots' } } } }
  },
  sort: { price: 'asc' }
};

const NOW = Date.now();
const payload = { query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [] }] } };
const bookmark = (i, folderId, title) => ({ id: `b${i}`, folderId, title, league: LEAGUE, queryId: `demo${i}`, payload, createdAt: NOW - i });
const BOOKMARKS = {
  folders: [
    { id: 'default', name: '常用裝備', collapsed: false },
    { id: 'f_war', name: '戰士', collapsed: false },
    { id: 'f_sell', name: '賣價參考', collapsed: false }
  ],
  bookmarks: [
    bookmark(1, 'f_war', '跑速生命鞋 · 移動速度 / 最大生命'),
    bookmark(2, 'default', '三抗戒指 · 火焰抗性 / 冰冷抗性'),
    bookmark(3, 'f_war', '塔盾 · 護甲 / 最大生命'),
    bookmark(4, 'f_sell', '近戰技能項鍊 · 近戰技能等級'),
    bookmark(5, 'default', '精魂胸甲 · 精魂 / 能量護盾'),
    bookmark(6, 'f_sell', '稀有度手套 · 物品稀有度')
  ]
};
// Titles come from the extension's own summarizer, so they read exactly as recorded searches do.
const DICT = JSON.parse(await fs.readFile(path.join(ROOT, 'src', 'data', 'dictionary.json'), 'utf8'));
const HISTORY = [
  ['Bulwark Greaves', [MOVE, LIFE], 1284, 4],
  ['Topaz Ring', [FIRE, COLD], 3920, 11],
  ['Phalanx Tower Shield', [LIFE, ATTR_REQ], 457, 26],
  ['Gold Amulet', ['stat_9187492'], 86, 38],
  ['Feathered Sandals', [MOVE, LIGHTNING], 612, 52],
  ['Marauding Mace', ['stat_9187492', 'stat_709508406'], 2075, 67],
  ['Sapphire Ring', [COLD, LIFE], 349, 81],
  ['Bound Sandals', [MOVE, FIRE], 918, 95]
].map(([type, stats, total, minutes], i) => {
  const search = { query: { type, stats: [{ type: 'and', filters: stats.map((id) => ({ id: `explicit.${id}` })) }] } };
  return { id: `h${i}`, league: LEAGUE, queryId: `hist${i}`, title: summarizeQueryTitle(search, DICT), total, payload: search, ts: NOW - minutes * 60000 };
});

// ---------- stage: the e2e mock page, restyled ----------
const STAGE_CSS = `
  body { margin: 0; background: #0b0c0f; color: #dcd6c8; font: 15px/1.45 "Noto Sans TC", sans-serif; }
  [hidden] { display: none !important; }
  #trade { width: 900px; padding: 24px; }
  button { background: #22252e; color: #dcd6c8; border: 0; padding: 7px 12px; font: inherit; font-size: 13px; }
  .stat-panel { background: #14161c; padding: 14px 16px 16px; margin-bottom: 24px; }
  .group-name { margin: 12px 0 6px; font-size: 13px; color: #8f8a7f; }
  .filter { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 10px 0 14px; margin-bottom: 4px; background: #1d2028; }
  .filter.fresh-and { box-shadow: inset 3px 0 #6cc97f; }
  .filter.fresh-not { box-shadow: inset 3px 0 #e07a6a; }
  .filter-title { flex: 1; white-space: nowrap; }
  .filter-inputs { display: flex; gap: 4px; }
  .filter-inputs input { width: 58px; height: 30px; box-sizing: border-box; border: 1px solid #3a3e4a; background: #0b0c0f; color: #eee; text-align: center; font: inherit; font-size: 14px; }
  .poe2zh-tier-select { font-size: 13px !important; }
  .resultset { display: grid; gap: 16px; }
  .resultset > .row { position: relative; display: flex; background: #14161c; }
  .row .left { display: none; }
  .row .middle { width: 620px; padding: 14px 16px 16px; box-sizing: border-box; text-align: center; }
  .row .right { flex: 1; padding: 18px 20px; border-left: 1px solid #0b0c0f; }
  .row.demo-compare .middle > :not(.item-popup__header) { display: none; }
  .hidden { display: none !important; }
  .item-popup__header { padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid #33343a; }
  .item-popup__header-line { font-size: 20px; line-height: 1.35; font-weight: 600; color: #f0dc72; }
  .item-ilvl { font-size: 13px; color: #8f8a7f; margin-bottom: 6px; }
  .item-mod { position: relative; padding: 5px 84px; margin-top: 3px; color: #93a8f5; font-size: 16px; }
  .item-mod .lc.l { position: absolute; left: 12px; top: 8px; font-size: 13px; color: #8f8a7f; }
  .price { font-size: 19px; font-weight: 600; color: #f0dc72; }
  .price-label { display: block; font-size: 13px; font-weight: 400; color: #8f8a7f; }
  .price .poe2zh-price-eq { font-size: 15px; font-weight: 400; }
  .info { margin: 8px 0 14px; color: #8f8a7f; }
  .btn-group .ignore-btn { display: none; }
`;

const replaceOnce = (text, from, to) => {
  const parts = typeof from === 'string' ? text.split(from) : text.split(new RegExp(from.source, `${from.flags}g`));
  if (parts.length !== 2) throw new Error(`mock page changed, expected one match for: ${from}`);
  return parts.join(to);
};

function buildStageHtml() {
  let html = buildMockTradeHtml();
  const controls = [
    'btn-fetch-search', 'btn-xhr-search', 'btn-clear', 'btn-scroll-more', 'btn-push-standard', 'btn-push-hardcore', 'btn-render-before-fetch'
  ].map((id) => `<button id="${id}"></button>`).join('');
  html = replaceOnce(html, /<style>[\s\S]*?<\/style>/, `<style>${STAGE_CSS}</style>`);
  html = replaceOnce(html, /<ul class="nav-tabs">[\s\S]*?<\/ul>/, '');
  html = replaceOnce(
    html,
    /<section class="search-panel">[\s\S]*?<\/section>/,
    `<div hidden>${controls}<div class="multiselect filter-select-mutate"><input id="stat-fuzzy-input" /><span id="stat-fuzzy-match"></span></div>
      <div class="filter"><div class="filter-title">Item Category</div><span class="multiselect__single">Boots</span></div></div>
     <section class="stat-panel" id="stat-panel"></section>`
  );
  html = replaceOnce(html, '<h3 id="result-status">', '<h3 id="result-status" hidden>');
  html = replaceOnce(html, /<div>ilvl: ' \+ [\s\S]*?<\/div>';\n/, `<div class="item-ilvl">ilvl: ' + entry.item.ilvl + '</div>';\n`);
  // The trade site shows "[Resistances|Cold Resistance]" as "Cold Resistance".
  html = html.replaceAll("'<span>' + m.description + '</span>'", "'<span>' + m.description.replace(/\\[(?:[^|\\]]*\\|)?([^\\]]*)\\]/g, '$1') + '</span>'");
  html = replaceOnce(html, "' + p.currency + '", "' + ({ divine: 'Divine Orb', exalted: 'Exalted Orb', chaos: 'Chaos Orb' })[p.currency] + '");
  html = replaceOnce(html, "lcL.textContent = 'P1 [40—79]';", 'lcL.textContent = m.mods[0].tier;');
  html = replaceOnce(html, "lcR.textContent = 'Stout (≥24)';", '');
  html = replaceOnce(html, /const defaultPayload = \{[\s\S]*?\n {6}\};/, `const defaultPayload = ${JSON.stringify(SEARCH)};`);
  html = replaceOnce(html, "stats: [{ type: 'and', filters: [] }]", `stats: ${JSON.stringify(SEARCH.query.stats)}`);
  // The trade site redraws its filter panel from the store; so does the stage.
  return replaceOnce(
    html,
    '</body>',
    `<script>
      const NAMES = { '${MOVE}': '#% increased Movement Speed', '${LIFE}': '+# to maximum Life', '${COLD}': '+#% to Cold Resistance', '${ATTR_REQ}': '#% increased Attribute Requirements' };
      let drawn = '';
      const draw = () => {
        const groups = window.__getMockStatGroups();
        const sig = JSON.stringify(groups);
        if (sig === drawn) return;
        const first = !drawn;
        drawn = sig;
        document.getElementById('stat-panel').innerHTML = groups.map((g) =>
          '<div class="group-name">' + (g.type === 'not' ? '排除（NOT）' : '符合全部（AND）') + '</div>' + g.filters.map((f) =>
            '<div class="filter' + (!first && f.value?.min == null ? ' fresh-' + g.type : '') + '"><div class="filter-title">' + NAMES[f.id.split('.')[1]] + '</div><div class="filter-inputs"><input placeholder="min" value="' + (f.value?.min ?? '') + '"><input placeholder="max"></div></div>').join('')).join('');
      };
      draw();
      setInterval(draw, 50);
    </script></body>`
  );
}

// ---------- capture ----------
async function capture(shotDir) {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-store-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 2,
    args: ['--headless=new', `--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--no-first-run', '--no-default-browser-check']
  });
  try {
    const ninja = JSON.parse(await readFixture('poe-ninja-league.json'));
    const stage = buildStageHtml();
    let entries = ENTRIES;
    await context.route('https://www.pathofexile.com/**', (route) => {
      const url = route.request().url();
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      if (url.includes('/api/trade2/search/')) return json({ id: 'demo', total: 1284, result: entries.map((e) => e.id) });
      if (url.includes('/api/trade2/fetch/')) return json({ result: entries });
      if (url.includes('/trade2/')) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: stage });
      return route.abort();
    });
    await context.route('https://poe.ninja/poe2/api/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ninja.data) })
    );
    const sw = await getServiceWorker(context);
    const extensionId = new URL(sw.url()).host;
    const store = (data) => sw.evaluate((d) => chrome.storage.local.set(d), data);
    const file = (name) => path.join(shotDir, `${name}.png`);

    const openStage = async ({ search = true } = {}) => {
      const page = await context.newPage();
      await page.goto(TRADE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#poe2zh-drawer-host', { state: 'attached' });
      if (!search) return page;
      await page.evaluate(() => document.getElementById('btn-fetch-search').click());
      await page.waitForSelector('.row[data-poe2zh-patched="1"]');
      await page.waitForSelector('.poe2zh-price-eq');
      await page.waitForTimeout(500);
      return page;
    };
    const row = (id) => `.row[data-id="${id}"]`;

    let page = await openStage();
    await page.locator(`${row('demo_1')} .middle`).screenshot({ path: file('item-zh') });
    const narrow = await page.addStyleTag({ content: '.row .middle { width: 400px } .item-mod { padding: 5px 60px 5px 34px }' });
    const hits = await page.locator(`${row('demo_1')} [data-poe2zh-hit="1"]`).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    await page.screenshot({ path: file('hits'), clip: { x: hits[0].x, y: hits[0].y, width: hits[0].width, height: hits.at(-1).bottom - hits[0].y } });
    await narrow.evaluate((el) => el.remove());
    await page.addStyleTag({ content: '.row .item-mod, .row .item-ilvl { display: none } .row .middle { width: 380px; padding-bottom: 0; align-self: center } #resultset { width: 700px } .row { min-height: 130px } .item-popup__header { border: 0 } .row .info, .row .btn-group { display: none } .row .right { align-self: center }' });
    await page.locator('#resultset').screenshot({ path: file('prices') });
    await page.close();

    // Quick filter: click + and − on the first item, then open the new filter's tier menu.
    page = await openStage();
    const modRow = (text) => page.locator(`${row('demo_1')} .item-mod`, { hasText: text });
    await modRow('Cold Resistance').locator('[data-poe2zh-qf-mode="and"]').click();
    await page.waitForSelector('.fresh-and .poe2zh-tier-select');
    await modRow('Attribute').locator('[data-poe2zh-qf-mode="not"]').click();
    await page.waitForSelector('.fresh-not');
    await page.waitForTimeout(1200);
    await page.locator('#stat-panel').screenshot({ path: file('filters') });
    // Native menus are drawn by the OS and never reach a screenshot, so draw the same options in the page.
    await page.addStyleTag({
      content: `
        .fresh-and .poe2zh-tier-select, .fresh-and .poe2zh-tier-select::picker(select) { appearance: base-select; }
        .fresh-and .poe2zh-tier-select { display: inline-flex; align-items: center; border-color: #c8963e; outline: 0 }
        .fresh-and .poe2zh-tier-select::picker(select) { background: #14171f; border: 1px solid #4c4331; font-size: 14px; padding: 4px 0; box-shadow: 0 16px 40px rgb(0 0 0 / .6); max-height: none; position-area: block-end span-inline-start; margin-top: 4px }
        .fresh-and .poe2zh-tier-select option { padding: 4px 14px; min-height: 0 }
        .fresh-and .poe2zh-tier-select option::checkmark { display: none }`
    });
    await page.click('.fresh-and .poe2zh-tier-select');
    await page.waitForTimeout(400);
    const panel = await page.locator('#stat-panel').boundingBox();
    await page.screenshot({ path: file('tiers'), clip: { x: panel.x, y: panel.y, width: panel.width, height: 860 } });
    await page.close();

    // Same item, English mode.
    await store({ poe2zh_settings: { displayMode: 'en', highlightEnabled: true, currencyEnabled: true, currencyTarget: 'dual' } });
    page = await openStage();
    await page.locator(`${row('demo_1')} .middle`).screenshot({ path: file('item-en') });
    await page.close();

    // Drawer tabs, with bookmarks and history filled in.
    await store({
      poe2zh_settings: { displayMode: 'zh', highlightEnabled: true, currencyEnabled: true, currencyTarget: 'dual' },
      poe2zh_bookmarks: BOOKMARKS,
      poe2zh_history: HISTORY
    });
    page = await openStage({ search: false });
    await page.setViewportSize({ width: 1280, height: 696 });
    await page.waitForTimeout(300);
    await page.click('button.toggle-tab');
    for (const tab of ['bookmarks', 'history']) {
      await page.click(`button[data-k="tab:${tab}"]`);
      await page.mouse.move(10, 10);
      await page.waitForTimeout(400);
      await page.locator('.drawer').screenshot({ path: file(tab) });
    }

    // PoB comparison, computed by the bundled engine.
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.click('button[data-k="tab:pob"]');
    await page.fill('textarea[data-k="pob-code"]', encodePobCode(await readFixture('pob-build-warrior.xml')));
    await page.click('button[data-k="pob-import"]');
    await page.waitForSelector('.pob-stats', { timeout: 60000 });
    await page.close();
    entries = [SHIELD];
    page = await openStage();
    await page.addStyleTag({ content: '.row .left { display: block !important } .row .poe2zh-pob-compare { display: inline-flex !important }' });
    await page.click('.poe2zh-pob-compare');
    await page.waitForSelector('dialog[open] tbody tr', { timeout: 90000 });
    await page.waitForTimeout(400);
    await page.mouse.move(5, 5);
    await page.evaluate(() => document.activeElement?.shadowRoot?.activeElement?.blur());
    await page.locator('dialog').screenshot({ path: file('pob') });
    await page.close();

    page = await context.newPage();
    await page.setViewportSize({ width: 300, height: 400 });
    await page.goto(`chrome-extension://${extensionId}/popup/popup.html`);
    await page.waitForTimeout(500);
    await page.locator('body').screenshot({ path: file('popup') });
  } finally {
    await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

// ---------- compose ----------
const COMPOSE_CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; overflow: hidden; background: #f3f3f0; color: #0f0f10; font-family: "Noto Sans TC", sans-serif; }
  h1 { position: absolute; font-size: 58px; line-height: 1.18; font-weight: 800; letter-spacing: -0.02em; }
  p { position: absolute; font-size: 25px; line-height: 1.5; color: #45454a; }
  img { position: absolute; display: block; }
`;
const ASSETS = [
  {
    name: 'screenshot-1-localization', size: [1280, 800],
    body: `<h1 style="left:64px;top:52px">市集詞綴，直接看中文</h1>
      <p style="left:66px;top:132px">中英對照顯示，符合搜尋條件的詞綴自動標亮</p>
      <img src="item-en.png" style="left:64px;top:232px;width:470px">
      <img src="item-zh.png" style="left:558px;top:232px;width:722px">`
  },
  {
    name: 'screenshot-2-quick-filter', size: [1280, 800],
    body: `<h1 style="left:56px;top:212px">點一下，<br>就是搜尋<br>條件</h1>
      <p style="left:58px;top:446px;width:330px">＋ 加入條件，− 排除詞綴<br>再用階級選單帶入數值</p>
      <img src="tiers.png" style="left:428px;top:0;width:852px">`
  },
  {
    name: 'screenshot-3-pob', size: [1280, 800],
    body: `<h1 style="left:64px;top:52px">買之前，先用 PoB 試裝</h1>
      <p style="left:66px;top:132px">匯入構築後按「比較」，換裝前後的差異在本機算好</p>
      <img src="pob.png" style="left:64px;top:214px;width:1152px">`
  },
  {
    name: 'screenshot-4-currency', size: [1280, 800],
    body: `<h1 style="left:64px;top:52px">不同通貨，一眼比價</h1>
      <p style="left:66px;top:132px">依 poe.ninja 賽季行情換算，基準幣種自己選</p>
      <img src="prices.png" style="left:0;top:262px;width:820px">
      <img src="popup.png" style="left:844px;top:262px;width:372px;border:1px solid #0f0f10">`
  },
  {
    name: 'screenshot-5-bookmarks', size: [1280, 800],
    body: `<h1 style="left:56px;top:212px">常用搜尋，<br>不用重打</h1>
      <p style="left:58px;top:378px;width:360px">書籤可分類、可重播<br>歷史紀錄自動保存</p>
      <img src="bookmarks.png" style="left:478px;top:0;height:800px">
      <img src="history.png" style="left:880px;top:0;height:800px">`
  },
  {
    name: 'promo-small-440x280', size: [440, 280],
    body: `<h1 style="left:28px;top:24px;font-size:39px">PoE2 市集，<br>直接看中文</h1>
      <img src="hits.png" style="left:28px;top:138px;width:412px">`
  },
  {
    name: 'promo-marquee-1400x560', size: [1400, 560],
    body: `<h1 style="left:72px;top:150px;font-size:68px">PoE2 市集，<br>直接看中文</h1>
      <p style="left:75px;top:336px;font-size:27px">詞綴對照、通貨換算、PoB 試裝</p>
      <img src="item-zh.png" style="left:540px;top:0;width:860px">`
  }
];

async function compose(dir) {
  await fs.mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const { name, size: [width, height], body } of ASSETS) {
      const page = await browser.newPage({ viewport: { width, height } });
      const html = path.join(dir, `${name}.html`);
      await fs.writeFile(html, `<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><style>${COMPOSE_CSS} body { width: ${width}px; height: ${height}px; }</style><body>${body}</body></html>`);
      await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
      await page.screenshot({ path: path.join(OUT, `${name}.png`) });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

const shotDir = process.env.STORE_SHOT_DIR || (await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-shots-')));
await fs.mkdir(shotDir, { recursive: true });
await capture(shotDir);
await compose(shotDir);
console.log(`Wrote ${OUT}`);
