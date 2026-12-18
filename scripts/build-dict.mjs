import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  UI_LABEL_OVERRIDES,
  buildStaticDictionary,
  buildStatsDictionary,
  extractFilterUiPairs,
  flattenTradeEntries
} from '../src/core/filters-dict.js';
import { buildTiersData } from '../src/core/tiers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');

const USER_AGENT = 'poe2-trade-zh-builder/0.1';

const UI_DICTIONARY = {
  // Navigation & Top Tabs
  'Search Listed Items': '搜尋市集物品',
  'Bulk Item Exchange': '以物易物市集',
  'About': '關於',
  'Settings': '設定',
  'Clear': '清除',
  'Search': '搜尋',
  'Show Filters': '顯示篩選',
  'Hide Filters': '隱藏篩選',
  'Stat Filters': '詞綴篩選',
  'Type Filters': '物品類型篩選',
  'Equipment Filters': '裝備數值篩選',
  'Requirements': '裝備需求',
  'Socket Filters': '插槽篩選',
  'Miscellaneous': '其他篩選',
  'Trade Filters': '交易篩選',
  // Group Combinators
  'And': '全部符合 (And)',
  'Count': '計數 (Count)',
  'Weighted Sum': '加權總和 (Weight)',
  'If': '條件 (If)',
  'Not': '排除 (Not)',
  // Status / Sale Types
  'Online Only': '僅顯示在線',
  'Online in League': '賽季內在線',
  'Instant Buyout Only': '僅限直購',
  'Instant Buyout and In Person': '直購與當面交易',
  'In Person Only': '僅限當面交易',
  'Any': '不限',
  'Buyout or Fixed Price': '直購或固定價格',
  'Exact Price': '固定價格',
  'Negotiable Price': '可議價',
  'No Price Listed': '未標價',
  // Common Item Attributes & Card Labels
  'Item Level': '物品等級',
  'Quality': '品質',
  'Armour': '護甲',
  'Evasion Rating': '閃避值',
  'Energy Shield': '能量護盾',
  'Spirit': '精魂',
  'Physical Damage': '物理傷害',
  'Elemental Damage': '元素傷害',
  'Critical Hit Chance': '暴擊率',
  'Attacks per Second': '每秒攻擊次數',
  'Requires': '需求',
  'Level': '等級',
  'Str': '力量',
  'Dex': '敏捷',
  'Int': '智慧',
  'Corrupted': '已汙染',
  'Mirrored': '已複製',
  'Unidentified': '未鑑定',
  // Listing Actions & Sorts
  'Direct Whisper': '直接密語',
  'Whisper': '密語',
  'Copied!': '已複製!',
  'Price': '價格',
  'Listed': '上架時間',
  'Online': '在線',
  'Offline': '離線',
  'AFK': '暫離',
  'Search Controls': '搜尋控制',
  'Add Stat Filter': '新增詞綴條件',
  '+ Add Stat Filter': '+ 新增詞綴條件',
  'Add Stat Group': '新增篩選群組',
  '+ Add Stat Group': '+ 新增篩選群組',
  'Add Filter Group': '新增條件群組',
  '+ Add Filter Group': '+ 新增條件群組',
  'Rarity': '稀有度',
  'Item Category': '物品分類',
  'Minimum': '最小值',
  'Maximum': '最大值',
  'min': '最小',
  'max': '最大',
  'weight': '權重',
  'Weight': '權重',
  'Search Items...': '搜尋物品名稱或關鍵字...',
  'Filter by Item Stats': '依物品詞綴篩選',
  'Yes': '是',
  'No': '否',
  'History': '歷史紀錄',
  'Activate Live Search': '開啟即時監控',
  'Deactivate Live Search': '停止即時監控',
  'Travel to Hideout': '前往藏身處',
  'Ignore Player': '封鎖玩家',
  'Copy Item': '複製物品',
  'Refresh': '重新整理',
  'Asking Price:': '直購價：',
  'Exact Price:': '定價：',
  'Price with Note:': '標價：',
  'No Price Set': '無定價',
  'Negotiable Price:': '可議價：',
  'Fee:': '手續費：',
  'Verified': '已驗證',
  'Requires:': '需求：',
  'Grants Skill': '賦予技能',
  'pseudo': '偽屬性',
  'explicit': '外顯',
  'implicit': '固定',
  'rune': '符文',
  'fractured': '破裂',
  'enchant': '附魔',
  'desecrated': '褻瀆',
  'crafted': '工藝',
  // Common Base Categories on Item Cards
  'Gloves': '手套',
  'Boots': '鞋子',
  'Helmet': '頭部',
  'Body Armour': '胸甲',
  'Ring': '戒指',
  'Amulet': '項鍊',
  'Belt': '腰帶',
  'Shield': '盾牌',
  'Focus': '法器',
  'Quiver': '箭袋',
  'Bow': '弓',
  'Crossbow': '十字弓',
  'Staff': '長杖',
  'Quarterstaff': '細杖',
  'Wand': '法杖',
  'Sceptre': '權杖',
  'Spear': '長矛',
  'Jewel': '珠寶',
  'Flask': '藥劑',
  'Charm': '護符',
  'Waystone': '換界石',
  // Rarities
  'Normal': '普通',
  'Magic': '魔法',
  'Rare': '稀有',
  'Unique': '傳奇',
  'Unique (Foil)': '傳奇 (閃耀)',
  'Currency': '通貨',
  'Gem': '技能寶石',
  // Common Filter Titles
  'Weapon Filters': '武器篩選',
  'Armour Filters': '防具篩選',
  'Map Filters': '換界石篩選',
  'Waystone Filters': '換界石篩選',
  'Seller Account': '賣家帳號',
  'Sale Type': '販售型式',
  'Buyout Price': '直購價格',
  'Exact Currency': '指定通貨',
  'Collapse Listings by Account': '依帳號折疊商品',
  'Live Search': '即時監控搜尋',
  'Load More': '載入更多',
  'Evasion': '閃避值',
  'Ward': '結界',
  'Base Percentile': '基礎百分位',
  'DPS': '每秒傷害',
  'Physical DPS': '物理秒傷',
  'Elemental DPS': '元素秒傷',
  'Chaos DPS': '混沌秒傷',
  'pDPS': '物理秒傷',
  'eDPS': '元素秒傷',
  'APS': '攻速',
  'Crit': '暴擊',
  'Block': '格擋',
  'PoE2 - Early Access': 'PoE2 - 搶先體驗',
  'PoE2 - HC Early Access': 'PoE2 - 專家模式 搶先體驗',
  'No elements found. Consider changing the search query.': '找不到符合項目，請嘗試其他關鍵字。',
  'Accessories': '飾品',
  'Weapons': '武器',
  'Gems': '技能寶石',
  'Jewels': '珠寶',
  'Flasks': '藥劑',
  'Charms': '護符',
  'Maps': '地圖',
  'Waystones': '換界石',
  'Tablets': '碑牌',
  'Relics': '聖物',
  'Runes': '符文',
  'Soul Cores': '靈魂核心',
  'Omens': '預兆',
  'Essences': '精髓',
  'Catalysts': '催化劑',
  'Distilled Emotions': '液態情感',
  'List is empty.': '清單為空。'
};

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

async function tryFetchJson(url) {
  try {
    return await fetchJson(url);
  } catch {
    return null;
  }
}

async function tryFetchText(url) {
  try {
    return await fetchText(url);
  } catch {
    return null;
  }
}

function buildCommunityFallbackMap(ee2StatsText, ggpk2Raw) {
  const byId = new Map();
  const bySuffix = new Map();
  const byEn = new Map();

  if (typeof ee2StatsText === 'string' && ee2StatsText) {
    for (const line of ee2StatsText.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const obj = JSON.parse(trimmed);
        const twStr = obj.matchers?.[0]?.string;
        if (!twStr) continue;
        if (obj.ref && !byEn.has(obj.ref.toLowerCase())) {
          byEn.set(obj.ref.toLowerCase(), twStr);
        }
        for (const ids of Object.values(obj.trade?.ids || {})) {
          for (const id of ids || []) {
            if (!byId.has(id)) byId.set(id, twStr);
            const dot = id.indexOf('.');
            if (dot > 0 && !bySuffix.has(id.slice(dot + 1))) {
              bySuffix.set(id.slice(dot + 1), twStr);
            }
          }
        }
      } catch {
        // Ignore malformed ndjson line
      }
    }
  }

  if (ggpk2Raw && typeof ggpk2Raw === 'object') {
    for (const [id, entry] of Object.entries(ggpk2Raw.statById || {})) {
      const twStr = typeof entry === 'string' ? entry : entry?.zh;
      if (!twStr) continue;
      if (!byId.has(id)) byId.set(id, twStr);
      const dot = id.indexOf('.');
      const suf = dot > 0 ? id.slice(dot + 1) : id;
      if (suf && !bySuffix.has(suf)) bySuffix.set(suf, twStr);
    }
    for (const [en, entry] of Object.entries(ggpk2Raw.statMap || {})) {
      const twStr = typeof entry === 'string' ? entry : entry?.zh;
      if (twStr && !byEn.has(en.toLowerCase())) {
        byEn.set(en.toLowerCase(), twStr);
      }
    }
  }

  return { byId, bySuffix, byEn };
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(FIXTURES_DIR, { recursive: true });

  console.log('Fetching PoE2 EN & TW trade2 data...');
  const [
    enStatsRaw,
    twStatsRaw,
    enStaticRaw,
    twStaticRaw,
    enFiltersRaw,
    twFiltersRaw,
    ee2ItemsNdjson,
    leaguesRaw,
    twLeaguesRaw,
    ee2TwStatsText,
    ggpk2Raw,
    modsRaw,
    modsByBaseRaw,
    baseItemsRaw,
    ee2EnStatsText
  ] = await Promise.all([
    fetchJson('https://www.pathofexile.com/api/trade2/data/stats'),
    fetchJson('https://pathofexile.tw/api/trade2/data/stats'),
    fetchJson('https://www.pathofexile.com/api/trade2/data/static'),
    fetchJson('https://pathofexile.tw/api/trade2/data/static'),
    fetchJson('https://www.pathofexile.com/api/trade2/data/filters'),
    fetchJson('https://pathofexile.tw/api/trade2/data/filters'),
    fetchText(
      'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/cmn-Hant/items.ndjson'
    ),
    fetchJson('https://www.pathofexile.com/api/trade2/data/leagues'),
    fetchJson('https://pathofexile.tw/api/trade2/data/leagues'),
    tryFetchText(
      'https://raw.githubusercontent.com/Hsiung-Shao/Exiled-Exchange-2-zh-TW/master/renderer/public/data/cmn-Hant/stats.ndjson'
    ),
    tryFetchJson('https://raw.githubusercontent.com/Hsiung-Shao/poe-market-zh/main/data/ggpk2.json'),
    fetchJson('https://repoe-fork.github.io/poe2/mods.min.json'),
    fetchJson('https://repoe-fork.github.io/poe2/mods_by_base.min.json'),
    fetchJson('https://repoe-fork.github.io/poe2/base_items.min.json'),
    fetchText(
      'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson'
    )
  ]);

  const enStats = flattenTradeEntries(enStatsRaw.result);
  const fallbackMap = buildCommunityFallbackMap(ee2TwStatsText, ggpk2Raw);
  const stats = buildStatsDictionary(enStatsRaw.result, twStatsRaw.result, {}, fallbackMap);

  const enStatic = flattenTradeEntries(enStaticRaw.result);
  const staticMap = buildStaticDictionary(enStaticRaw.result, twStaticRaw.result);

  const items = {};
  for (const line of ee2ItemsNdjson.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const obj = JSON.parse(trimmed);
    if (obj.refName && obj.name && !items[obj.refName]) {
      items[obj.refName] = obj.name;
    }
  }

  const leagueUiPairs = {};
  const enLeagues = leaguesRaw?.result || [];
  const twLeagues = twLeaguesRaw?.result || [];
  const twLeaguesById = new Map(twLeagues.map((l) => [l.id, l.text || l.id]));
  for (let i = 0; i < enLeagues.length; i++) {
    const l = enLeagues[i];
    if (!l?.id) continue;
    const enLabel = l.text || l.id;
    const twFallback =
      enLeagues.length === twLeagues.length ? twLeagues[i]?.text || twLeagues[i]?.id : null;
    const twLabel = twLeaguesById.get(l.id) || twFallback || enLabel;
    leagueUiPairs[enLabel] = twLabel;
    leagueUiPairs[`PoE2 - ${enLabel}`] = `PoE2 - ${twLabel}`;
  }

  const filterUiPairs = extractFilterUiPairs(enFiltersRaw, twFiltersRaw);
  const tiers = buildTiersData({
    mods: modsRaw,
    modsByBase: modsByBaseRaw,
    baseItems: baseItemsRaw,
    ee2StatsText: ee2EnStatsText,
    enStatsRaw,
    enFiltersRaw
  });
  const nowIso = new Date().toISOString();
  const dictionary = {
    schemaVersion: 3,
    bundledBuildId: nowIso,
    version: nowIso.slice(0, 10),
    stats,
    static: staticMap,
    items,
    ui: { ...UI_DICTIONARY, ...filterUiPairs, ...leagueUiPairs, ...UI_LABEL_OVERRIDES },
    tiers
  };

  const dictOutPath = path.join(DATA_DIR, 'dictionary.json');
  const dictJson = JSON.stringify(dictionary);
  await fs.writeFile(dictOutPath, dictJson, 'utf8');

  const coveragePct = ((Object.keys(stats).length / enStats.size) * 100).toFixed(2);
  console.log(
    `Dictionary written to ${dictOutPath}: stats=${Object.keys(stats).length}/${enStats.size} (${coveragePct}%), static=${Object.keys(staticMap).length}/${enStatic.size}, items=${Object.keys(items).length}, ui=${Object.keys(dictionary.ui).length}, tiers=${Object.keys(tiers.stats).length} (${tiers.profiles.length} profiles), size=${Buffer.byteLength(dictJson).toLocaleString()} bytes`
  );

  // Capture live fixtures for offline tests
  console.log('Fetching live fixtures for tests/fixtures/...');
  const activeLeague = (leaguesRaw.result || []).find((l) => l.id && !l.id.startsWith('HC') && l.id !== 'Standard' && l.id !== 'Hardcore')?.id || 'Standard';

  const searchPayload = {
    query: {
      status: { option: 'securable' },
      stats: [
        {
          type: 'and',
          filters: [
            { id: 'explicit.stat_3299347043', value: { min: 40 } }
          ]
        }
      ],
      filters: {
        type_filters: {
          filters: {
            rarity: { option: 'rare' }
          }
        }
      }
    },
    sort: { price: 'asc' }
  };

  const searchRes = await fetchJson(
    `https://www.pathofexile.com/api/trade2/search/${encodeURIComponent(activeLeague)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(searchPayload)
    }
  );

  const sampleIds = (searchRes.result || []).slice(0, 5);
  let fetchItemsRes = { result: [] };
  if (sampleIds.length > 0) {
    fetchItemsRes = await fetchJson(
      `https://www.pathofexile.com/api/trade2/fetch/${sampleIds.join(',')}?query=${encodeURIComponent(searchRes.id)}`
    );
  }

  const [ninjaLeague, ninjaStandard, ninjaHardcore] = await Promise.all([
    fetchJson(
      `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(activeLeague)}&type=Currency`
    ),
    fetchJson(
      'https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Standard&type=Currency'
    ),
    fetchJson(
      'https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Hardcore&type=Currency'
    )
  ]);

  await Promise.all([
    fs.writeFile(
      path.join(FIXTURES_DIR, 'search-payload.json'),
      JSON.stringify({ league: activeLeague, queryId: searchRes.id, total: searchRes.total, payload: searchPayload }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'fetch-items.json'),
      JSON.stringify(fetchItemsRes, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe-ninja-league.json'),
      JSON.stringify({ league: activeLeague, data: ninjaLeague }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe-ninja-standard.json'),
      JSON.stringify({ league: 'Standard', data: ninjaStandard }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe-ninja-hardcore.json'),
      JSON.stringify({ league: 'Hardcore', data: ninjaHardcore }, null, 2)
    )
  ]);

  console.log(`Fixtures saved (league=${activeLeague}, items=${fetchItemsRes.result.length}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
