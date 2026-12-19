import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_FOLDER_ID,
  addBookmark,
  addFolder,
  createDefaultBookmarksState,
  exportUserData,
  moveBookmark,
  recordHistory,
  removeBookmark,
  removeFolder,
  summarizeQueryTitle,
  validateAndParseImport
} from '../src/core/bookmarks-history.js';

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
