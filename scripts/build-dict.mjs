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
import {
  COMMON_UI_DICTIONARY,
  buildCommunityFallbackMap,
  fetchJson,
  fetchText,
  tryFetchJson,
  tryFetchText
} from './dict-common.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');

const UI_DICTIONARY = {
  ...COMMON_UI_DICTIONARY,
  // Navigation & Top Tabs
  'Equipment Filters': '裝備數值篩選',
  // Common Item Attributes & Card Labels
  'Spirit': '精魂',
  // Listing Actions & Sorts
  'Grants Skill': '賦予技能',
  'rune': '符文',
  'desecrated': '褻瀆',
  // Common Base Categories on Item Cards
  'Focus': '法器',
  'Crossbow': '十字弓',
  'Quarterstaff': '細杖',
  'Spear': '長矛',
  'Charm': '護符',
  'Waystone': '換界石',
  // Common Filter Titles
  'Map Filters': '換界石篩選',
  'Waystone Filters': '換界石篩選',
  'PoE2 - Early Access': 'PoE2 - 搶先體驗',
  'PoE2 - HC Early Access': 'PoE2 - 專家模式 搶先體驗',
  'Charms': '護符',
  'Waystones': '換界石',
  'Tablets': '碑牌',
  'Relics': '聖物',
  'Runes': '符文',
  'Soul Cores': '靈魂核心',
  'Omens': '預兆',
  'Essences': '精髓',
  'Catalysts': '催化劑',
  'Distilled Emotions': '液態情感'
};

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
