import assert from 'node:assert/strict';
import test from 'node:test';
import {
  QUICK_FILTER_MODES,
  applyQuickFilter,
  findActiveGroupIndex,
  findOptionEntry,
  formatQuickFilterFeedback,
  groupHasActiveStat,
  hasActiveStatInGroups,
  normalizeQuickFilterMode
} from '../src/core/quick-filter.js';

function createMockTradeEnvironment({
  groups = [{ type: 'and', filters: [] }],
  availableOptions = [
    {
      label: 'Explicit',
      entries: [
        { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed' },
        { id: 'explicit.stat_1050105434', text: '+# to maximum Mana' },
        { id: 'explicit.stat_3891355829|1', text: 'Socketed Skill Gems get +#% Mana Cost Multiplier' }
      ]
    }
  ],
  mutations = { pushStatGroup: true, setStatFilter: true },
  hasPanel = true
} = {}) {
  const stats = groups;
  const commits = [];
  const selectFilterCalls = [];
  const selectStatGroupCalls = [];

  const store = {
    _mutations: mutations,
    state: {
      persistent: {
        stats
      }
    },
    commit(name, payload) {
      commits.push({ name, payload });
      if (name === 'pushStatGroup') {
        stats.push({ type: payload.type, filters: payload.filters ? [...payload.filters] : [] });
      } else if (name === 'setStatFilter') {
        stats[payload.group].filters.push(payload.value);
      }
    }
  };

  const panel = hasPanel
    ? {
        selectStatGroup(payload) {
          selectStatGroupCalls.push(payload);
          stats.push({ type: payload.type, filters: [] });
        }
      }
    : null;

  function findVms() {
    return {
      panel,
      groups: stats.map((group, idx) => ({
        group,
        availableOptions,
        selectFilter(entry) {
          selectFilterCalls.push({ groupIndex: idx, groupType: group.type, entry });
          group.filters.push({ id: entry.id, value: {} });
        },
        removeFilter() {}
      }))
    };
  }

  return {
    stats,
    store,
    commits,
    selectFilterCalls,
    selectStatGroupCalls,
    findVms,
    getStore: () => store,
    nextTick: async () => {}
  };
}

test('adds stat to existing active AND group passing the exact object reference from availableOptions', async () => {
  const env = createMockTradeEnvironment();
  const expectedEntry = env.findVms().groups[0].availableOptions[0].entries[0];

  const result = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });

  assert.deepEqual(result, { status: 'added' });
  assert.equal(env.selectFilterCalls.length, 1);
  assert.equal(env.selectFilterCalls[0].groupType, 'and');
  assert.equal(env.selectFilterCalls[0].entry, expectedEntry);
  assert.deepEqual(env.stats[0].filters, [{ id: 'explicit.stat_2250533757', value: {} }]);
});

test('excludes stat via NOT by creating NOT group through panel.selectStatGroup and waiting nextTick, then reuses it', async () => {
  const env = createMockTradeEnvironment();
  let tickCount = 0;

  const first = await applyQuickFilter({
    statId: 'explicit.stat_1050105434',
    mode: 'not',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: async () => {
      tickCount += 1;
    }
  });

  assert.deepEqual(first, { status: 'added' });
  assert.equal(tickCount, 1);
  assert.deepEqual(env.selectStatGroupCalls, [{ type: 'not' }]);
  assert.equal(env.stats.length, 2);
  assert.equal(env.stats[1].type, 'not');
  assert.deepEqual(env.stats[1].filters, [{ id: 'explicit.stat_1050105434', value: {} }]);

  const second = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'not',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: async () => {
      tickCount += 1;
    }
  });

  assert.deepEqual(second, { status: 'added' });
  assert.equal(env.selectStatGroupCalls.length, 1);
  assert.equal(env.stats.filter((g) => g.type === 'not').length, 1);
  assert.equal(env.stats[1].filters.length, 2);
});

test('when only weight/count or disabled and group exists, creates a fresh and group instead of mutating wrong group', async () => {
  const env = createMockTradeEnvironment({
    groups: [
      { type: 'weight', filters: [] },
      { type: 'count', filters: [] },
      { type: 'and', disabled: true, filters: [] }
    ]
  });

  const result = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });

  assert.deepEqual(result, { status: 'added' });
  assert.deepEqual(env.selectStatGroupCalls, [{ type: 'and' }]);
  assert.equal(env.stats[0].filters.length, 0);
  assert.equal(env.stats[1].filters.length, 0);
  assert.equal(env.stats[2].filters.length, 0);
  assert.equal(env.stats[3].type, 'and');
  assert.equal(env.stats[3].filters[0].id, 'explicit.stat_2250533757');
});

test('detects duplicate active stats in AND / NOT groups, while disabled filters do not block re-adding', async () => {
  const env = createMockTradeEnvironment({
    groups: [
      {
        type: 'and',
        filters: [
          { id: 'explicit.stat_2250533757', disabled: false },
          { id: 'explicit.stat_1050105434', disabled: true }
        ]
      }
    ]
  });

  const dup = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });
  assert.deepEqual(dup, { status: 'duplicate' });
  assert.equal(env.selectFilterCalls.length, 0);
  assert.equal(env.commits.length, 0);

  const readdDisabled = await applyQuickFilter({
    statId: 'explicit.stat_1050105434',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });
  assert.deepEqual(readdDisabled, { status: 'added' });
  assert.equal(env.selectFilterCalls.length, 1);
});

test('returns unavailable when stat is missing from availableOptions and never calls selectFilter', async () => {
  const env = createMockTradeEnvironment();

  const result = await applyQuickFilter({
    statId: 'explicit.stat_unmapped_999999',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });

  assert.equal(result.status, 'unavailable');
  assert.equal(env.selectFilterCalls.length, 0);
  assert.equal(env.commits.length, 0);
});

test('resolves and adds pipe-format stat IDs cleanly', async () => {
  const env = createMockTradeEnvironment();
  const pipeEntry = env.findVms().groups[0].availableOptions[0].entries[2];

  const result = await applyQuickFilter({
    statId: 'explicit.stat_3891355829|1',
    mode: 'and',
    findVms: env.findVms,
    getStore: env.getStore,
    nextTick: env.nextTick
  });

  assert.deepEqual(result, { status: 'added' });
  assert.equal(env.selectFilterCalls[0].entry, pipeEntry);
});

test('Vuex-only fallback path creates NOT group and commits setStatFilter, and rejects missing mutations', async () => {
  const env = createMockTradeEnvironment();
  const result = await applyQuickFilter({
    statId: 'explicit.stat_1050105434',
    mode: 'not',
    findVms: () => ({ panel: null, groups: [] }),
    getStore: env.getStore,
    nextTick: env.nextTick
  });

  assert.deepEqual(result, { status: 'added' });
  assert.deepEqual(env.commits, [
    { name: 'pushStatGroup', payload: { type: 'not', filters: [] } },
    { name: 'setStatFilter', payload: { group: 1, value: { id: 'explicit.stat_1050105434' } } }
  ]);

  const incompatibleEnv = createMockTradeEnvironment({
    mutations: { pushStatGroup: true }
  });
  const incompatible = await applyQuickFilter({
    statId: 'explicit.stat_1050105434',
    mode: 'and',
    findVms: () => ({ panel: null, groups: [] }),
    getStore: incompatibleEnv.getStore,
    nextTick: incompatibleEnv.nextTick
  });
  assert.equal(incompatible.status, 'error');
  assert.equal(incompatibleEnv.commits.length, 0);
});

test('returns descriptive error when both panel and store are missing or inputs are invalid', async () => {
  const missingBoth = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'and',
    findVms: () => ({ panel: null, groups: [] }),
    getStore: () => null
  });
  assert.equal(missingBoth.status, 'error');
  assert.ok(missingBoth.error.length > 0);

  const invalidMode = await applyQuickFilter({
    statId: 'explicit.stat_2250533757',
    mode: 'or'
  });
  assert.equal(invalidMode.status, 'error');

  const emptyStat = await applyQuickFilter({
    statId: '   ',
    mode: 'and'
  });
  assert.equal(emptyStat.status, 'error');
});

test('formatQuickFilterFeedback returns expected Traditional Chinese text, truncation, and tone for all statuses', () => {
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'added', mode: 'and', label: '移動速度' }),
    { text: '已加入 AND 篩選：移動速度', tone: 'ok' }
  );
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'added', mode: 'not', label: '最大魔力' }),
    { text: '已加入 NOT 排除：最大魔力', tone: 'ok' }
  );
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'duplicate', mode: 'and', label: '移動速度' }),
    { text: '已在 AND 篩選中：移動速度', tone: 'warn' }
  );
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'duplicate', mode: 'not', label: '最大魔力' }),
    { text: '已在 NOT 排除中：最大魔力', tone: 'warn' }
  );
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'unavailable', mode: 'and', label: '未知詞綴' }),
    { text: '官方篩選清單不支援此詞綴', tone: 'warn' }
  );
  assert.deepEqual(
    formatQuickFilterFeedback({ status: 'error', error: '自訂錯誤' }),
    { text: '自訂錯誤', tone: 'error' }
  );

  const longLabel = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十';
  const truncated = formatQuickFilterFeedback({ status: 'added', mode: 'and', label: longLabel });
  assert.equal(truncated.tone, 'ok');
  assert.equal(truncated.text, `已加入 AND 篩選：${longLabel.slice(0, 35)}…`);
});

test('helper functions normalize modes, locate options, and inspect active groups', () => {
  assert.equal(normalizeQuickFilterMode('and'), 'and');
  assert.equal(normalizeQuickFilterMode('not'), 'not');
  assert.equal(normalizeQuickFilterMode('count'), null);
  assert.equal(QUICK_FILTER_MODES.and.symbol, '+');
  assert.equal(QUICK_FILTER_MODES.not.symbol, '−');

  const flatEntry = { id: 'flat.stat' };
  assert.equal(findOptionEntry([flatEntry], 'flat.stat'), flatEntry);
  assert.equal(findOptionEntry(null, 'flat.stat'), null);

  const groups = [
    { type: 'and', disabled: true, filters: [{ id: 'a' }] },
    { type: 'and', disabled: false, filters: [{ id: 'b', disabled: true }, { id: 'c' }] }
  ];
  assert.equal(findActiveGroupIndex(groups, 'and'), 1);
  assert.equal(groupHasActiveStat(groups[1], 'b'), false);
  assert.equal(hasActiveStatInGroups(groups, 'and', 'c'), true);
});
