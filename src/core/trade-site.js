export const TRADE_SITES = Object.freeze([
  Object.freeze({
    id: 'pathofexile',
    game: 'poe2',
    origin: 'https://www.pathofexile.com',
    hostname: 'www.pathofexile.com',
    pagePrefix: '/trade2',
    apiPrefix: '/api/trade2',
    tabMatchPattern: 'https://www.pathofexile.com/trade2/*',
    realms: ['poe2'],
    requireRealmPrefix: false
  }),
  Object.freeze({
    id: 'pathofexile2',
    game: 'poe2',
    origin: 'https://pathofexile2.com',
    hostname: 'pathofexile2.com',
    pagePrefix: '/trade',
    apiPrefix: '/api/trade',
    tabMatchPattern: 'https://pathofexile2.com/trade/*',
    realms: ['poe2'],
    requireRealmPrefix: true
  }),
  Object.freeze({
    id: 'pathofexile1',
    game: 'poe1',
    origin: 'https://www.pathofexile.com',
    hostname: 'www.pathofexile.com',
    pagePrefix: '/trade',
    apiPrefix: '/api/trade',
    tabMatchPattern: 'https://www.pathofexile.com/trade/*',
    realms: ['xbox', 'sony'],
    requireRealmPrefix: false
  })
]);

export const TRADE_TAB_MATCH_PATTERNS = Object.freeze(
  TRADE_SITES.map((site) => site.tabMatchPattern)
);

const KNOWN_REALMS = new Set(TRADE_SITES.flatMap((site) => site.realms));
const API_SEARCH_PATH_RE = new RegExp(
  `^/api/trade2?/search/(?:(?:${[...KNOWN_REALMS].join('|')})/)?([^/?#]+)`,
  'i'
);
const API_FETCH_PATH_RE = /\/api\/trade2?\/fetch\//i;
const DEFAULT_SITE = TRADE_SITES[0];

function matchesPathPrefix(lowerPath, prefix) {
  const lowerPrefix = prefix.toLowerCase();
  return lowerPath === lowerPrefix || lowerPath.startsWith(`${lowerPrefix}/`);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseUrl(urlString) {
  if (typeof urlString !== 'string' || !urlString) return null;
  try {
    return new URL(urlString, DEFAULT_SITE.origin);
  } catch {
    return null;
  }
}

export function resolveTradeSite(urlString) {
  const parsed = parseUrl(urlString);
  if (!parsed) return DEFAULT_SITE;
  const host = parsed.hostname.toLowerCase();
  const candidates = TRADE_SITES.filter((site) => site.hostname === host);
  const lowerPath = parsed.pathname.toLowerCase();
  return (
    candidates.find(
      (site) =>
        matchesPathPrefix(lowerPath, site.pagePrefix) ||
        matchesPathPrefix(lowerPath, site.apiPrefix)
    ) ||
    candidates[0] ||
    DEFAULT_SITE
  );
}

export function resolveTradeGame(urlString) {
  return resolveTradeSite(urlString).game;
}

export function parseTradePageUrl(urlString) {
  const site = resolveTradeSite(urlString);
  const parsed = parseUrl(urlString);
  if (!parsed) return null;

  const pathname = parsed.pathname || '';
  const lowerPath = pathname.toLowerCase();
  if (!matchesPathPrefix(lowerPath, site.pagePrefix)) {
    return null;
  }

  const tail = pathname.slice(site.pagePrefix.length);
  const segments = tail.split('/').filter(Boolean);
  const tab = segments[0]?.toLowerCase() || null;
  if (tab !== 'search' && tab !== 'exchange') {
    return { site, game: site.game, tab, realm: '', league: null, queryId: null };
  }

  let rest = segments.slice(1);
  let realm = '';
  const firstSeg = rest[0]?.toLowerCase() || '';
  if (site.realms.includes(firstSeg)) {
    realm = firstSeg;
    rest = rest.slice(1);
  }

  const leagueRaw = rest[0] ? safeDecode(rest[0]).trim() : '';
  const league = leagueRaw || null;
  const queryRaw = rest[1] ? safeDecode(rest[1]).trim() : '';
  const queryId = !queryRaw || queryRaw.toLowerCase() === 'live' ? null : queryRaw;

  return { site, game: site.game, tab, realm, league, queryId };
}

export function detectLeagueFromUrl(urlString) {
  return parseTradePageUrl(urlString)?.league || 'Standard';
}

export function detectSearchSlugFromUrl(urlString) {
  const parsed = parseTradePageUrl(urlString);
  if (!parsed?.league || !parsed?.queryId) return null;
  return { league: parsed.league, queryId: parsed.queryId };
}

export function getRealmPrefixForUrl(urlString) {
  const site = resolveTradeSite(urlString);
  if (site.requireRealmPrefix) return 'poe2/';
  const parsed = parseTradePageUrl(urlString);
  return parsed?.realm ? `${parsed.realm}/` : '';
}

export function buildTradeSearchUrl(league, queryId, currentUrlString) {
  const site = resolveTradeSite(currentUrlString);
  const realmPrefix = getRealmPrefixForUrl(currentUrlString);
  return `${site.origin}${site.pagePrefix}/search/${realmPrefix}${encodeURIComponent(league)}/${encodeURIComponent(queryId)}`;
}

export function buildTradeApiSearchUrl(league, currentUrlString) {
  const site = resolveTradeSite(currentUrlString);
  const realmPrefix = getRealmPrefixForUrl(currentUrlString);
  return `${site.origin}${site.apiPrefix}/search/${realmPrefix}${encodeURIComponent(league)}`;
}

export function matchTradeApiSearch(urlString) {
  if (typeof urlString !== 'string' || !urlString) return null;
  const parsed = parseUrl(urlString);
  const pathname = parsed ? parsed.pathname : urlString;
  const match = API_SEARCH_PATH_RE.exec(pathname);
  if (!match) return null;
  const league = safeDecode(match[1]).trim();
  if (!league || KNOWN_REALMS.has(league.toLowerCase())) return null;
  return { league };
}

export function isTradeApiFetch(urlString) {
  return Boolean(typeof urlString === 'string' && API_FETCH_PATH_RE.test(urlString));
}
