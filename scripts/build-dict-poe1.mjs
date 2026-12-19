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
import { buildPoe1TiersData } from '../src/core/tiers.js';
import {
  COMMON_UI_DICTIONARY,
  buildCommunityFallbackMap,
  fetchJson,
  tryFetchJson,
  tryFetchText
} from './dict-common.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');

const POE1_UI_DICTIONARY = {
  ...COMMON_UI_DICTIONARY,
  // Navigation & Top Tabs
  'Map Filters': '地圖篩選',
  'Heist Filters': '劫盜篩選',
  'Ultimatum Filters': '最後通牒篩選',
  'Sanctum Filters': '聖所篩選',
  'Influences': '勢力',
  // Common Item Attributes & Card Labels
  'Critical Strike Chance': '暴擊率',
  'Synthesised': '追憶',
  'Fractured': '破裂',
  'Split': '分裂',
  // Mod domains
  'veiled': '隱匿',
  'scourge': '天災',
  'crucible': '熔爐',
  'utility': '效用',
  'imbued': '灌注',
  'mercenary': '傭兵',
  'delve': '掘獄',
  'ultimatum': '最後通牒',
  'sanctum': '聖所',
  // Categories
  'Warstaff': '征戰長杖',
  'Claw': '爪',
  'Dagger': '匕首',
  'Rune Dagger': '符文匕首',
  'Base Jewel': '基礎珠寶',
  'Abyss Jewel': '深淵珠寶',
  'Cluster Jewel': '星團珠寶',
  'Map': '地圖',
  'Tincture': '萃取物'
};

const CORE_LEAGUE_FALLBACK = {
  Standard: '標準模式',
  Hardcore: '專家模式',
  Ruthless: '殘暴模式',
  'Hardcore Ruthless': '專家殘暴模式'
};

function buildPoe1ItemsMap({ aptTwItemsText, enBases, twBases, enUniques, twUniques, ggpkRaw, staticMap }) {
  const items = {};
  const add = (en, tw) => {
    if (typeof en === 'string' && typeof tw === 'string' && en.trim() && tw.trim() && !items[en.trim()]) {
      items[en.trim()] = tw.trim();
    }
  };

  // 1. Awakened PoE Trade cmn-Hant items.ndjson (ITEM, UNIQUE, GEM, DIVINATION_CARD, etc.)
  if (typeof aptTwItemsText === 'string' && aptTwItemsText) {
    for (const line of aptTwItemsText.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const obj = JSON.parse(trimmed);
        if (obj.refName && obj.name) add(obj.refName, obj.name);
      } catch {
        // Ignore malformed ndjson line
      }
    }
  }

  // 2. RePoE base_items paired by internal key
  if (enBases && twBases) {
    for (const [key, enVal] of Object.entries(enBases)) {
      const twVal = twBases[key];
      if (enVal?.name && twVal?.name) add(enVal.name, twVal.name);
    }
  }

  // 3. RePoE uniques paired by internal key
  if (enUniques && twUniques) {
    for (const [key, enVal] of Object.entries(enUniques)) {
      const twVal = twUniques[key];
      if (enVal?.name && twVal?.name) add(enVal.name, twVal.name);
    }
  }

  // 4. Community ggpk.json (items + legacyItems)
  if (ggpkRaw && typeof ggpkRaw === 'object') {
    for (const field of ['items', 'legacyItems']) {
      const bucket = ggpkRaw[field];
      if (!bucket || typeof bucket !== 'object') continue;
      for (const [en, entry] of Object.entries(bucket)) {
        const tw = typeof entry === 'string' ? entry : entry?.zh || entry?.name;
        if (tw) add(en, tw);
      }
    }
  }

  // 5. Official static dictionary (currencies, cards, scarabs, fragments, etc.)
  for (const entry of Object.values(staticMap || {})) {
    if (entry?.en && entry?.tw) add(entry.en, entry.tw);
  }

  return items;
}

function buildPoe1LeagueUiPairs(enLeaguesRaw, twLeaguesRaw) {
  const pairs = { ...CORE_LEAGUE_FALLBACK };
  const enPc = (enLeaguesRaw?.result || []).filter((l) => !l.realm || l.realm === 'pc');
  const twPc = (twLeaguesRaw?.result || []).filter((l) => !l.realm || l.realm === 'pc');

  for (let i = 0; i < enPc.length; i++) {
    const en = enPc[i];
    const enLabel = en?.text || en?.id;
    if (!enLabel) continue;
    if (CORE_LEAGUE_FALLBACK[enLabel]) continue;
    const tw = enPc.length === twPc.length ? twPc[i] : null;
    const twLabel = tw?.text || tw?.id;
    if (twLabel) {
      pairs[enLabel] = twLabel;
    }
  }
  return pairs;
}

async function fetchSample(league, query) {
  const searchRes = await fetchJson(
    `https://www.pathofexile.com/api/trade/search/${encodeURIComponent(league)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, sort: { price: 'asc' } })
    }
  );
  const id = (searchRes.result || [])[0];
  if (!id) return null;
  const fetchRes = await fetchJson(
    `https://www.pathofexile.com/api/trade/fetch/${encodeURIComponent(id)}?query=${encodeURIComponent(searchRes.id)}`
  );
  return (fetchRes.result || [])[0] || null;
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(FIXTURES_DIR, { recursive: true });

  console.log('Fetching PoE1 EN & TW Trade1 data, RePoE, and community fallbacks...');
  const [
    enStatsRaw,
    twStatsRaw,
    enStaticRaw,
    twStaticRaw,
    enFiltersRaw,
    twFiltersRaw,
    enItemsRaw,
    enLeaguesRaw,
    twLeaguesRaw,
    aptTwStatsText,
    aptTwItemsText,
    ggpkRaw,
    modsRaw,
    modsByBaseRaw,
    baseItemsRaw,
    twBaseItemsRaw,
    uniquesRaw,
    twUniquesRaw,
    statTranslationsRaw
  ] = await Promise.all([
    fetchJson('https://www.pathofexile.com/api/trade/data/stats'),
    fetchJson('https://pathofexile.tw/api/trade/data/stats'),
    fetchJson('https://www.pathofexile.com/api/trade/data/static'),
    fetchJson('https://pathofexile.tw/api/trade/data/static'),
    fetchJson('https://www.pathofexile.com/api/trade/data/filters'),
    fetchJson('https://pathofexile.tw/api/trade/data/filters'),
    fetchJson('https://www.pathofexile.com/api/trade/data/items'),
    fetchJson('https://www.pathofexile.com/api/trade/data/leagues'),
    fetchJson('https://pathofexile.tw/api/trade/data/leagues'),
    tryFetchText(
      'https://raw.githubusercontent.com/SnosMe/awakened-poe-trade/master/renderer/public/data/cmn-Hant/stats.ndjson'
    ),
    tryFetchText(
      'https://raw.githubusercontent.com/SnosMe/awakened-poe-trade/master/renderer/public/data/cmn-Hant/items.ndjson'
    ),
    tryFetchJson('https://raw.githubusercontent.com/Hsiung-Shao/poe-market-zh/main/data/ggpk.json'),
    fetchJson('https://repoe-fork.github.io/mods.min.json'),
    fetchJson('https://repoe-fork.github.io/mods_by_base.min.json'),
    fetchJson('https://repoe-fork.github.io/base_items.min.json'),
    tryFetchJson('https://repoe-fork.github.io/Traditional%20Chinese/base_items.min.json'),
    tryFetchJson('https://repoe-fork.github.io/uniques.min.json'),
    tryFetchJson('https://repoe-fork.github.io/Traditional%20Chinese/uniques.min.json'),
    fetchJson('https://repoe-fork.github.io/stat_translations.min.json')
  ]);

  const enStats = flattenTradeEntries(enStatsRaw.result);
  const fallbackMap = buildCommunityFallbackMap(aptTwStatsText, { statMap: ggpkRaw?.statMap });
  const stats = buildStatsDictionary(enStatsRaw.result, twStatsRaw.result, {}, fallbackMap);

  const enStatic = flattenTradeEntries(enStaticRaw.result);
  const staticMap = buildStaticDictionary(enStaticRaw.result, twStaticRaw.result);

  const items = buildPoe1ItemsMap({
    aptTwItemsText,
    enBases: baseItemsRaw,
    twBases: twBaseItemsRaw,
    enUniques: uniquesRaw,
    twUniques: twUniquesRaw,
    ggpkRaw,
    staticMap
  });

  // Measure official Trade1 EN item coverage
  const officialItemNames = new Set();
  for (const g of enItemsRaw.result || []) {
    for (const e of g.entries || []) {
      if (e.name) officialItemNames.add(e.name);
      if (e.type) officialItemNames.add(e.type);
    }
  }
  const matchedOfficialItems = [...officialItemNames].filter((n) => Boolean(items[n])).length;
  const itemCoveragePct = ((matchedOfficialItems / officialItemNames.size) * 100).toFixed(1);

  const leagueUiPairs = buildPoe1LeagueUiPairs(enLeaguesRaw, twLeaguesRaw);
  const filterUiPairs = extractFilterUiPairs(enFiltersRaw, twFiltersRaw);
  const tiers = buildPoe1TiersData({
    mods: modsRaw,
    modsByBase: modsByBaseRaw,
    baseItems: baseItemsRaw,
    statTranslations: statTranslationsRaw,
    enStatsRaw,
    enFiltersRaw
  });

  const nowIso = new Date().toISOString();
  const dictionary = {
    schemaVersion: 3,
    game: 'poe1',
    bundledBuildId: nowIso,
    version: nowIso.slice(0, 10),
    stats,
    static: staticMap,
    items,
    ui: { ...filterUiPairs, ...POE1_UI_DICTIONARY, ...leagueUiPairs, ...UI_LABEL_OVERRIDES },
    tiers
  };

  const dictOutPath = path.join(DATA_DIR, 'dictionary-poe1.json');
  const dictJson = JSON.stringify(dictionary);
  await fs.writeFile(dictOutPath, dictJson, 'utf8');

  const statsCoveragePct = ((Object.keys(stats).length / enStats.size) * 100).toFixed(2);
  console.log(
    `PoE1 dictionary written to ${dictOutPath}: stats=${Object.keys(stats).length}/${enStats.size} (${statsCoveragePct}%), static=${Object.keys(staticMap).length}/${enStatic.size}, items=${Object.keys(items).length} (official ${matchedOfficialItems}/${officialItemNames.size} = ${itemCoveragePct}%), ui=${Object.keys(dictionary.ui).length}, tiers=${Object.keys(tiers.stats).length} (${tiers.profiles.length} profiles, ${Object.keys(tiers.categories).length} cats), size=${Buffer.byteLength(dictJson).toLocaleString()} bytes`
  );
  console.log('PoE1 league UI pairs:', leagueUiPairs);
  console.log('PoE1 core tier checks:', {
    localAddedPhys: Boolean(tiers.stats['explicit.stat_1940865751']),
    attackAddedPhys: Boolean(tiers.stats['explicit.stat_3032590688']),
    maxLife: Boolean(tiers.stats['explicit.stat_3299347043']),
    fireRes: Boolean(tiers.stats['explicit.stat_3372524247']),
    moveSpeed: Boolean(tiers.stats['explicit.stat_2250533757']),
    spellSuppress: Boolean(tiers.stats['explicit.stat_3680664274'])
  });

  // Capture live PoE1 fixtures for offline tests & E2E
  console.log('Fetching live PoE1 fixtures for tests/fixtures/...');
  const enPcLeagues = (enLeaguesRaw.result || []).filter((l) => !l.realm || l.realm === 'pc');
  const activeLeague =
    enPcLeagues.find(
      (l) => l.id && !/Hardcore|Ruthless|^HC /i.test(l.id) && l.id !== 'Standard'
    )?.id || 'Standard';

  const fixtureQueries = [
    [
      'crafted_boots',
      {
        filters: {
          type_filters: { filters: { category: { option: 'armour.boots' }, rarity: { option: 'rare' } } },
          misc_filters: { filters: { crafted: { option: 'true' } } }
        }
      }
    ],
    [
      'fractured_wand',
      {
        filters: {
          type_filters: { filters: { category: { option: 'weapon.wand' }, rarity: { option: 'rare' } } },
          misc_filters: { filters: { fractured_item: { option: 'true' } } }
        }
      }
    ],
    [
      'shaper_weapon',
      {
        filters: {
          type_filters: { filters: { category: { option: 'weapon.onesword' }, rarity: { option: 'rare' } } },
          misc_filters: { filters: { shaper_item: { option: 'true' } } }
        }
      }
    ],
    [
      'utility_flask',
      {
        type: 'Quicksilver Flask',
        filters: { type_filters: { filters: { category: { option: 'flask' } } } }
      }
    ],
    [
      'veiled_item',
      { filters: { misc_filters: { filters: { veiled: { option: 'true' } } } } }
    ],
    [
      'crucible_item',
      { filters: { misc_filters: { filters: { crucible_item: { option: 'true' } } } } }
    ]
  ];

  const collected = [];
  for (const [label, q] of fixtureQueries) {
    try {
      const entry = await fetchSample('Standard', q);
      if (entry) collected.push({ ...entry, _fixtureLabel: label });
    } catch (err) {
      console.warn(`Warning: fixture ${label} failed:`, err.message);
    }
  }

  const [ninjaLeague, ninjaStandard, ninjaHardcore] = await Promise.all([
    fetchJson(
      `https://poe.ninja/poe1/api/economy/exchange/current/overview?league=${encodeURIComponent(activeLeague)}&type=Currency`
    ),
    fetchJson(
      'https://poe.ninja/poe1/api/economy/exchange/current/overview?league=Standard&type=Currency'
    ),
    fetchJson(
      'https://poe.ninja/poe1/api/economy/exchange/current/overview?league=Hardcore&type=Currency'
    )
  ]);

  await Promise.all([
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe1-fetch-items.json'),
      JSON.stringify({ result: collected }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe1-poe-ninja-league.json'),
      JSON.stringify({ league: activeLeague, data: ninjaLeague }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe1-poe-ninja-standard.json'),
      JSON.stringify({ league: 'Standard', data: ninjaStandard }, null, 2)
    ),
    fs.writeFile(
      path.join(FIXTURES_DIR, 'poe1-poe-ninja-hardcore.json'),
      JSON.stringify({ league: 'Hardcore', data: ninjaHardcore }, null, 2)
    )
  ]);

  console.log(`PoE1 fixtures saved (activeLeague=${activeLeague}, items=${collected.length}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
