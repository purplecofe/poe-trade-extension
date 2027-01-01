import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import {
  DEFAULT_FOLDER_ID,
  addBookmark,
  addFolder,
  createDefaultBookmarksState,
  decodeTradeQuerySlug,
  exportUserData,
  formatHistoryDisplay,
  moveBookmark,
  recordHistory,
  removeBookmark,
  removeFolder,
  repairBookmarksState,
  repairHistoryList,
  summarizeQueryTitle,
  validateAndParseImport
} from '../src/core/bookmarks-history.js';

function encodeQuerySlug(obj, { stripPadding = false } = {}) {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(obj), 'utf8'));
  const b64 = gz.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  return stripPadding ? b64.replace(/=+$/g, '') : b64;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'));
const searchFixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/search-payload.json'), 'utf8'));

test('bookmark folder and item CRUD preserves default folder and migrates deleted folder items', () => {
  let state = createDefaultBookmarksState();
  state = addFolder(state, '開荒防具');
  const customFolder = state.folders.find((f) => f.name === '開荒防具');
  assert.ok(customFolder);

  state = addBookmark(state, {
    folderId: customFolder.id,
    title: '高血手套',
    league: searchFixture.league,
    queryId: searchFixture.queryId,
    payload: searchFixture.payload
  }, 1000);
  assert.equal(state.bookmarks.length, 1);

  const bmId = state.bookmarks[0].id;
  state = removeFolder(state, customFolder.id);
  assert.equal(state.folders.some((f) => f.id === customFolder.id), false);
  assert.equal(state.bookmarks[0].folderId, DEFAULT_FOLDER_ID);

  state = addFolder(state, '武器');
  const weaponFolder = state.folders.find((f) => f.name === '武器');
  state = moveBookmark(state, bmId, weaponFolder.id);
  assert.equal(state.bookmarks[0].folderId, weaponFolder.id);

  state = removeBookmark(state, bmId);
  assert.equal(state.bookmarks.length, 0);
});

test('recordHistory deduplicates by league+queryId and caps at maxItems', () => {
  let list = [];
  list = recordHistory(list, { league: 'Standard', queryId: 'q1', title: 'first', ts: 1 }, 3);
  list = recordHistory(list, { league: 'Standard', queryId: 'q2', title: 'second', ts: 2 }, 3);
  list = recordHistory(list, { league: 'Standard', queryId: 'q1', title: 'first-updated', ts: 3 }, 3);
  assert.equal(list.length, 2);
  assert.equal(list[0].title, 'first-updated');

  list = recordHistory(list, { league: 'Standard', queryId: 'q3', title: 'third', ts: 4 }, 3);
  list = recordHistory(list, { league: 'Standard', queryId: 'q4', title: 'fourth', ts: 5 }, 3);
  assert.equal(list.length, 3);
  assert.equal(list.some((h) => h.queryId === 'q2'), false);
});

test('summarizeQueryTitle generates Chinese stat summary from search payload', () => {
  const title = summarizeQueryTitle(searchFixture.payload, dict);
  assert.ok(title.includes('最大生命'));
});

test('summarizeQueryTitle shows category names instead of raw category IDs', () => {
  const titleFor = (option) =>
    summarizeQueryTitle(
      { query: { filters: { type_filters: { filters: { category: { option } } } } } },
      dict
    );
  assert.equal(titleFor('armour.boots'), '鞋子');
  assert.equal(titleFor('accessory.ring'), '戒指');
  assert.equal(titleFor('weapon'), '武器');
  assert.equal(titleFor('gem.somethingnew'), '寶石');
  assert.equal(titleFor('unknown.category'), '市集搜尋');
  for (const id of Object.values(dict.tiers.categories)) {
    assert.notEqual(titleFor(id), id);
    assert.notEqual(titleFor(id), '市集搜尋');
  }
});

test('exportUserData and validateAndParseImport round-trip and reject malformed JSON', () => {
  let state = createDefaultBookmarksState();
  state = addBookmark(state, {
    folderId: DEFAULT_FOLDER_ID,
    title: '測試書籤',
    league: searchFixture.league,
    queryId: searchFixture.queryId,
    payload: searchFixture.payload
  });
  const history = recordHistory([], { league: searchFixture.league, queryId: searchFixture.queryId, title: '歷史' });
  const exported = exportUserData(state, history);
  const imported = validateAndParseImport(exported);

  assert.equal(imported.ok, true);
  assert.equal(imported.bookmarksState.bookmarks.length, 1);
  assert.equal(imported.bookmarksState.bookmarks[0].payload.query.stats.length, 1);
  assert.equal(imported.history.length, 1);

  assert.equal(validateAndParseImport('not json').ok, false);
  assert.equal(validateAndParseImport('{"schemaVersion":99}').ok, false);
});

test('decodeTradeQuerySlug decodes gzipped PoE2 queryId fixture and rejects malformed slugs', async () => {
  const decoded = await decodeTradeQuerySlug(searchFixture.queryId);
  assert.ok(decoded);
  assert.equal(decoded.isExchange, false);
  assert.deepEqual(decoded.replayPayload?.query?.stats, searchFixture.payload.query.stats);
  assert.deepEqual(decoded.replayPayload?.sort, { price: 'asc' });
  const title = summarizeQueryTitle(decoded.summaryPayload, dict);
  assert.ok(title.includes('最大生命'));

  const unpaddedSlug = encodeQuerySlug(
    { status: { option: 'securable' }, filters: { type_filters: { filters: { category: { option: 'armour.boots' } } } } },
    { stripPadding: true }
  );
  const decodedUnpadded = await decodeTradeQuerySlug(unpaddedSlug);
  assert.ok(decodedUnpadded);
  assert.equal(summarizeQueryTitle(decodedUnpadded.summaryPayload, dict), '鞋子');

  const exchangeSlug = encodeQuerySlug({ want: ['divine'], have: ['exalted'] }, { stripPadding: true });
  const decodedExchange = await decodeTradeQuerySlug(exchangeSlug);
  assert.ok(decodedExchange);
  assert.equal(decodedExchange.isExchange, true);
  assert.equal(decodedExchange.replayPayload, null);
  assert.equal(summarizeQueryTitle(decodedExchange.summaryPayload, dict), '通貨市集 · 神聖石 ← 崇高石');

  assert.equal(await decodeTradeQuerySlug('AbC123'), null);
  assert.equal(await decodeTradeQuerySlug('H4sIAAAAAAAA'), null);
  assert.equal(await decodeTradeQuerySlug('H4sIAAAAAAAAA1WO0QqD$bad!'), null);
  assert.equal(await decodeTradeQuerySlug('H4sIAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), null);
});

test('summarizeQueryTitle handles object name/type, term, cross-domain/pipe stats, unknown stats, newlines, not-groups, and rarity fallback', () => {
  const title = summarizeQueryTitle(
    {
      query: {
        name: { option: 'Iron Ring' },
        type: { option: 'Iron Ring' },
        term: 'Ignored Term',
        stats: [
          {
            type: 'and',
            filters: [
              { id: 'explicit.stat_9999999999' },
              { id: 'pseudo.stat_3299347043|alt' },
              { id: 'explicit.stat_603021645' }
            ]
          }
        ]
      }
    },
    dict
  );
  assert.equal(title.includes('stat_9999999999'), false);
  assert.equal(title.includes('\n'), false);
  assert.ok(title.includes('最大生命'));
  assert.equal(title.split(' · ')[0], dict.items['Iron Ring'] || 'Iron Ring');
  assert.equal(title.split(' · ').length, 2);

  assert.equal(
    summarizeQueryTitle({ query: { term: 'Topaz Ring' } }, dict),
    dict.items['Topaz Ring'] || 'Topaz Ring'
  );

  const notTitle = summarizeQueryTitle(
    {
      query: {
        stats: [{ type: 'not', filters: [{ id: 'explicit.stat_3299347043' }] }]
      }
    },
    dict
  );
  assert.ok(notTitle.startsWith('排除 '));
  assert.ok(notTitle.includes('最大生命'));

  assert.equal(
    summarizeQueryTitle(
      { query: { filters: { type_filters: { filters: { rarity: { option: 'unique' } } } } } },
      dict
    ),
    '傳奇物品'
  );
  assert.equal(
    summarizeQueryTitle(
      { query: { filters: { type_filters: { filters: { category: { option: 'unknown.category' } } } } } },
      dict
    ),
    '市集搜尋'
  );
});

test('recordHistory preserves richer existing entries and rejects broken fallback titles', () => {
  let list = [];
  list = recordHistory(
    list,
    {
      id: 'h_keep',
      league: searchFixture.league,
      queryId: searchFixture.queryId,
      title: '胸甲 · 最大生命',
      total: 42,
      payload: searchFixture.payload,
      ts: 100
    },
    10
  );
  list = recordHistory(
    list,
    {
      league: searchFixture.league,
      queryId: searchFixture.queryId,
      title: `${searchFixture.league} · ${searchFixture.queryId.slice(0, 12)}`,
      total: null,
      payload: null,
      ts: 200
    },
    10
  );
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'h_keep');
  assert.equal(list[0].title, '胸甲 · 最大生命');
  assert.equal(list[0].total, 42);
  assert.deepEqual(list[0].payload, searchFixture.payload);
  assert.equal(list[0].ts, 200);

  let upgraded = [];
  upgraded = recordHistory(
    upgraded,
    { league: 'Standard', queryId: 'q_slug', title: '市集搜尋', total: null, payload: null, ts: 1 },
    10
  );
  upgraded = recordHistory(
    upgraded,
    {
      league: 'Standard',
      queryId: 'q_slug',
      title: '戒指 · 火焰抗性',
      total: 18,
      payload: searchFixture.payload,
      ts: 2
    },
    10
  );
  assert.equal(upgraded[0].title, '戒指 · 火焰抗性');
  assert.equal(upgraded[0].total, 18);
  assert.deepEqual(upgraded[0].payload, searchFixture.payload);

  const freshBroken = recordHistory(
    [],
    { league: 'Standard', queryId: 'AbC123', title: 'Standard · AbC123', total: null, payload: null, ts: 3 },
    10
  );
  assert.equal(freshBroken[0].title, '市集搜尋');
});

test('repairHistoryList and repairBookmarksState fix broken titles without overwriting custom bookmarks', async () => {
  const repairedHist = await repairHistoryList(
    [
      {
        id: 'h1',
        league: searchFixture.league,
        queryId: searchFixture.queryId,
        title: `${searchFixture.league} · H4sIAAAAAAAA`,
        total: null,
        payload: null,
        ts: 1
      },
      {
        id: 'h2',
        league: 'Standard',
        queryId: 'AbC123',
        title: 'Standard · AbC123',
        total: null,
        payload: null,
        ts: 2
      },
      {
        id: 'h3',
        league: searchFixture.league,
        queryId: 'q3',
        title: 'armour.boots · explicit.stat_3299347043',
        total: 5,
        payload: {
          query: {
            filters: { type_filters: { filters: { category: { option: 'armour.boots' } } } },
            stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043' }] }]
          }
        },
        ts: 3
      },
      {
        id: 'h4',
        league: searchFixture.league,
        queryId: 'q4',
        title: '鞋子 · 最大生命',
        total: 10,
        payload: null,
        ts: 4
      }
    ],
    dict
  );
  assert.equal(repairedHist.changed, true);
  assert.ok(repairedHist.history[0].title.includes('最大生命'));
  assert.ok(repairedHist.history[0].payload);
  assert.equal(repairedHist.history[1].title, '市集搜尋');
  assert.ok(repairedHist.history[2].title.startsWith('鞋子 · '));
  assert.ok(repairedHist.history[2].title.includes('最大生命'));
  assert.equal(repairedHist.history[3].title, '鞋子 · 最大生命');

  const untouched = await repairHistoryList([repairedHist.history[3]], dict);
  assert.equal(untouched.changed, false);

  const bmState = {
    folders: createDefaultBookmarksState().folders,
    bookmarks: [
      {
        id: 'b_custom',
        folderId: DEFAULT_FOLDER_ID,
        title: '我的愛鞋',
        league: searchFixture.league,
        queryId: searchFixture.queryId,
        payload: null,
        createdAt: 1
      },
      {
        id: 'b_broken',
        folderId: DEFAULT_FOLDER_ID,
        title: `${searchFixture.league} · H4sIAAAAAAAA`,
        league: searchFixture.league,
        queryId: searchFixture.queryId,
        payload: null,
        createdAt: 2
      },
      {
        id: 'b_opaque',
        folderId: DEFAULT_FOLDER_ID,
        title: 'Standard · AbC123',
        league: 'Standard',
        queryId: 'AbC123',
        payload: null,
        createdAt: 3
      }
    ]
  };
  const repairedBm = await repairBookmarksState(bmState, dict);
  assert.equal(repairedBm.changed, true);
  assert.equal(repairedBm.bookmarksState.bookmarks[0].title, '我的愛鞋');
  assert.equal(repairedBm.bookmarksState.bookmarks[0].payload, null);
  assert.ok(repairedBm.bookmarksState.bookmarks[1].title.includes('最大生命'));
  assert.ok(repairedBm.bookmarksState.bookmarks[1].payload);
  assert.equal(repairedBm.bookmarksState.bookmarks[2].title, '未命名搜尋');
});

test('formatHistoryDisplay sanitizes broken titles and avoids duplicate league names', () => {
  const broken = {
    league: 'Conquerors of Wraeclast',
    queryId: searchFixture.queryId,
    title: 'Conquerors of Wraeclast · H4sIAAAAAAAA'
  };
  assert.deepEqual(formatHistoryDisplay(broken, false), {
    displayTitle: '市集搜尋',
    title: '市集搜尋',
    detail: '',
    sub: ''
  });
  assert.deepEqual(formatHistoryDisplay(broken, true), {
    displayTitle: '市集搜尋',
    title: '市集搜尋',
    detail: '',
    sub: 'Conquerors of Wraeclast'
  });

  const sameLeagueTitle = {
    league: 'Standard',
    queryId: 'q1',
    title: 'Standard'
  };
  assert.equal(formatHistoryDisplay(sameLeagueTitle, true).sub, '');

  const normal = {
    league: 'Conquerors of Wraeclast',
    queryId: 'q2',
    title: '鞋子 · 增加%物理傷害 / 全部近戰技能的等級'
  };
  assert.deepEqual(formatHistoryDisplay(normal, false), {
    displayTitle: '鞋子 · 增加%物理傷害 / 全部近戰技能的等級',
    title: '鞋子',
    detail: '增加%物理傷害 / 全部近戰技能的等級',
    sub: '增加%物理傷害 / 全部近戰技能的等級'
  });
  assert.deepEqual(formatHistoryDisplay(normal, true), {
    displayTitle: '鞋子 · 增加%物理傷害 / 全部近戰技能的等級',
    title: '鞋子',
    detail: '增加%物理傷害 / 全部近戰技能的等級',
    sub: '增加%物理傷害 / 全部近戰技能的等級，Conquerors of Wraeclast'
  });
});
