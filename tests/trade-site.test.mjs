import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TRADE_SITES,
  TRADE_TAB_MATCH_PATTERNS,
  buildTradeApiSearchUrl,
  buildTradeSearchUrl,
  detectLeagueFromUrl,
  detectSearchSlugFromUrl,
  getRealmPrefixForUrl,
  isTradeApiFetch,
  matchTradeApiSearch,
  parseTradePageUrl,
  resolveTradeSite
} from '../src/core/trade-site.js';

test('TRADE_SITES registry exposes all three supported site entries and tab match patterns', () => {
  assert.equal(TRADE_SITES.length, 3);
  assert.deepEqual(TRADE_TAB_MATCH_PATTERNS, [
    'https://www.pathofexile.com/trade2/*',
    'https://pathofexile2.com/trade/*',
    'https://www.pathofexile.com/trade/*'
  ]);
});

test('resolveTradeSite selects canonical site by hostname and pathname with safe fallback', () => {
  assert.equal(resolveTradeSite('https://www.pathofexile.com/trade2/search/Standard').id, 'pathofexile');
  assert.equal(resolveTradeSite('https://www.pathofexile.com/trade2/search/Standard').game, 'poe2');
  assert.equal(resolveTradeSite('https://www.pathofexile.com/trade/search/Standard').id, 'pathofexile1');
  assert.equal(resolveTradeSite('https://www.pathofexile.com/trade/search/Standard').game, 'poe1');
  assert.equal(resolveTradeSite('https://www.pathofexile.com/api/trade/search/Standard').game, 'poe1');
  assert.equal(resolveTradeSite('https://www.pathofexile.com/api/trade2/search/Standard').game, 'poe2');
  assert.equal(resolveTradeSite('https://pathofexile2.com/trade/search/poe2').id, 'pathofexile2');
  assert.equal(resolveTradeSite('https://pathofexile2.com/trade/search/poe2').game, 'poe2');
  assert.equal(resolveTradeSite('https://PATHOFEXILE2.COM/trade/exchange/poe2/Standard').id, 'pathofexile2');
  assert.equal(resolveTradeSite('not-a-valid-url').id, 'pathofexile');
  assert.equal(resolveTradeSite('').id, 'pathofexile');
});

test('parseTradePageUrl handles search, exchange, realm, live suffix, trailing slash, and malformed encoding', () => {
  assert.deepEqual(
    parseTradePageUrl('https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/AbC123'),
    {
      site: TRADE_SITES[0],
      game: 'poe2',
      tab: 'search',
      realm: 'poe2',
      league: 'Conquerors of Wraeclast',
      queryId: 'AbC123'
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://www.pathofexile.com/trade2/search/Standard/'),
    {
      site: TRADE_SITES[0],
      game: 'poe2',
      tab: 'search',
      realm: '',
      league: 'Standard',
      queryId: null
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/Slug99/live'),
    {
      site: TRADE_SITES[1],
      game: 'poe2',
      tab: 'search',
      realm: 'poe2',
      league: 'Conquerors of Wraeclast',
      queryId: 'Slug99'
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://pathofexile2.com/trade/search/poe2'),
    {
      site: TRADE_SITES[1],
      game: 'poe2',
      tab: 'search',
      realm: 'poe2',
      league: null,
      queryId: null
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://pathofexile2.com/trade/exchange/poe2/Hardcore/ExSlug'),
    {
      site: TRADE_SITES[1],
      game: 'poe2',
      tab: 'exchange',
      realm: 'poe2',
      league: 'Hardcore',
      queryId: 'ExSlug'
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://pathofexile2.com/trade/settings'),
    {
      site: TRADE_SITES[1],
      game: 'poe2',
      tab: 'settings',
      realm: '',
      league: null,
      queryId: null
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://pathofexile2.com/trade/search/poe2/Bad%E0%A4%A/live'),
    {
      site: TRADE_SITES[1],
      game: 'poe2',
      tab: 'search',
      realm: 'poe2',
      league: 'Bad%E0%A4%A',
      queryId: null
    }
  );
  assert.equal(parseTradePageUrl('https://pathofexile2.com/news'), null);
  assert.deepEqual(
    parseTradePageUrl('https://www.pathofexile.com/trade/search/Standard'),
    {
      site: TRADE_SITES[2],
      game: 'poe1',
      tab: 'search',
      realm: '',
      league: 'Standard',
      queryId: null
    }
  );
  assert.deepEqual(
    parseTradePageUrl('https://www.pathofexile.com/trade/search/xbox/Covens/Abc1'),
    {
      site: TRADE_SITES[2],
      game: 'poe1',
      tab: 'search',
      realm: 'xbox',
      league: 'Covens',
      queryId: 'Abc1'
    }
  );
});

test('detectLeagueFromUrl and detectSearchSlugFromUrl cover both domains', () => {
  assert.equal(detectLeagueFromUrl('https://www.pathofexile.com/trade2/search/poe2'), 'Standard');
  assert.equal(detectLeagueFromUrl('https://pathofexile2.com/trade/search/poe2'), 'Standard');
  assert.equal(detectLeagueFromUrl('https://pathofexile2.com/trade/search/poe2/Hardcore%20SSF'), 'Hardcore SSF');
  assert.equal(detectLeagueFromUrl('https://www.pathofexile.com/trade2/exchange/Standard'), 'Standard');
  assert.equal(detectLeagueFromUrl('https://pathofexile2.com/trade/exchange/poe2/Dawn%20of%20the%20Hunt'), 'Dawn of the Hunt');

  assert.equal(detectSearchSlugFromUrl('https://pathofexile2.com/trade/search/poe2/Standard'), null);
  assert.equal(detectSearchSlugFromUrl('https://pathofexile2.com/trade/search/poe2/Standard/live'), null);
  assert.deepEqual(
    detectSearchSlugFromUrl('https://pathofexile2.com/trade/search/poe2/Standard/xyz123'),
    { league: 'Standard', queryId: 'xyz123' }
  );
  assert.deepEqual(
    detectSearchSlugFromUrl('https://www.pathofexile.com/trade2/search/Conquerors%20of%20Wraeclast/q456'),
    { league: 'Conquerors of Wraeclast', queryId: 'q456' }
  );
});

test('getRealmPrefixForUrl, buildTradeSearchUrl, and buildTradeApiSearchUrl stay same-origin', () => {
  assert.equal(getRealmPrefixForUrl('https://www.pathofexile.com/trade2/search/Standard'), '');
  assert.equal(getRealmPrefixForUrl('https://www.pathofexile.com/trade2/search/poe2/Standard'), 'poe2/');
  assert.equal(getRealmPrefixForUrl('https://pathofexile2.com/trade/search/Standard'), 'poe2/');
  assert.equal(getRealmPrefixForUrl('https://pathofexile2.com/trade/search/poe2/Standard'), 'poe2/');

  assert.equal(
    buildTradeSearchUrl('Conquerors of Wraeclast', 'q1', 'https://www.pathofexile.com/trade2/search/Standard'),
    'https://www.pathofexile.com/trade2/search/Conquerors%20of%20Wraeclast/q1'
  );
  assert.equal(
    buildTradeSearchUrl('Conquerors of Wraeclast', 'q1', 'https://www.pathofexile.com/trade2/search/poe2/Standard'),
    'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/q1'
  );
  assert.equal(
    buildTradeSearchUrl('Conquerors of Wraeclast', 'q1', 'https://pathofexile2.com/trade/search/poe2/Standard'),
    'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/q1'
  );
  assert.equal(
    buildTradeApiSearchUrl('Conquerors of Wraeclast', 'https://www.pathofexile.com/trade2/search/Standard'),
    'https://www.pathofexile.com/api/trade2/search/Conquerors%20of%20Wraeclast'
  );
  assert.equal(
    buildTradeApiSearchUrl('Conquerors of Wraeclast', 'https://www.pathofexile.com/trade2/search/poe2/Standard'),
    'https://www.pathofexile.com/api/trade2/search/poe2/Conquerors%20of%20Wraeclast'
  );
  assert.equal(
    buildTradeApiSearchUrl('Conquerors of Wraeclast', 'https://pathofexile2.com/trade/search/poe2/Standard'),
    'https://pathofexile2.com/api/trade/search/poe2/Conquerors%20of%20Wraeclast'
  );
  assert.equal(
    buildTradeApiSearchUrl('Standard', 'https://pathofexile2.com/trade/exchange/poe2/Standard'),
    'https://pathofexile2.com/api/trade/search/poe2/Standard'
  );
  assert.equal(
    buildTradeSearchUrl('Covens', 'q9', 'https://www.pathofexile.com/trade/search/Standard'),
    'https://www.pathofexile.com/trade/search/Covens/q9'
  );
  assert.equal(
    buildTradeApiSearchUrl('Covens', 'https://www.pathofexile.com/trade/search/Standard'),
    'https://www.pathofexile.com/api/trade/search/Covens'
  );
  assert.equal(
    buildTradeApiSearchUrl('Covens', 'https://www.pathofexile.com/trade/search/sony/Standard'),
    'https://www.pathofexile.com/api/trade/search/sony/Covens'
  );
});

test('matchTradeApiSearch and isTradeApiFetch accept both /api/trade and /api/trade2 URLs', () => {
  assert.deepEqual(
    matchTradeApiSearch('/api/trade2/search/Conquerors%20of%20Wraeclast'),
    { league: 'Conquerors of Wraeclast' }
  );
  assert.deepEqual(
    matchTradeApiSearch('https://www.pathofexile.com/api/trade2/search/poe2/Standard'),
    { league: 'Standard' }
  );
  assert.deepEqual(
    matchTradeApiSearch('/api/trade/search/poe2/Hardcore%20SSF'),
    { league: 'Hardcore SSF' }
  );
  assert.deepEqual(
    matchTradeApiSearch('https://pathofexile2.com/api/trade/search/poe2/Standard'),
    { league: 'Standard' }
  );
  assert.deepEqual(
    matchTradeApiSearch('https://www.pathofexile.com/api/trade/search/xbox/Covens'),
    { league: 'Covens' }
  );
  assert.equal(matchTradeApiSearch('/api/trade/search/poe2'), null);
  assert.equal(matchTradeApiSearch('/api/trade/search/xbox'), null);
  assert.equal(matchTradeApiSearch('/api/trade/fetch/abc?query=q1'), null);
  assert.equal(matchTradeApiSearch('/api/other/search/Standard'), null);

  assert.equal(isTradeApiFetch('/api/trade2/fetch/abc?query=q1'), true);
  assert.equal(isTradeApiFetch('https://pathofexile2.com/api/trade/fetch/abc,def?query=q1&realm=poe2'), true);
  assert.equal(isTradeApiFetch('/api/trade/search/poe2/Standard'), false);
  assert.equal(isTradeApiFetch(''), false);
});
