// League-isolated currency conversion and rate-limit backoff logic.

const SHORT_CURRENCY_NAMES = {
  divine: 'Div',
  exalted: 'Ex',
  chaos: 'Chaos'
};

export function normalizeLeagueName(rawLeague) {
  if (typeof rawLeague !== 'string') return '';
  let clean = rawLeague.trim();
  clean = clean.replace(/^poe2\//i, '').replace(/^PoE2\s*-\s*/i, '').trim();
  if (!clean || /^poe2$/i.test(clean)) return '';
  return clean;
}

export function parsePoeNinjaOverview(league, rawJson, fetchedAt = Date.now()) {
  if (!league || !rawJson || typeof rawJson !== 'object' || !rawJson.core?.primary) {
    return {
      league: league || '',
      primary: '',
      ratesToPrimary: {},
      fetchedAt,
      status: 'error',
      error: 'Invalid overview payload'
    };
  }

  const primary = rawJson.core.primary;
  const lines = Array.isArray(rawJson.lines) ? rawJson.lines : [];
  if (lines.length === 0) {
    return {
      league,
      primary,
      ratesToPrimary: { [primary]: 1 },
      fetchedAt,
      status: 'empty'
    };
  }

  const ratesToPrimary = { [primary]: 1 };
  for (const line of lines) {
    if (line && typeof line.id === 'string' && typeof line.primaryValue === 'number' && line.primaryValue > 0) {
      ratesToPrimary[line.id] = line.primaryValue;
    }
  }

  // Fallback to core.rates if a core currency line was omitted.
  if (rawJson.core.rates && typeof rawJson.core.rates === 'object') {
    for (const [id, perPrimary] of Object.entries(rawJson.core.rates)) {
      if (typeof perPrimary === 'number' && perPrimary > 0 && !ratesToPrimary[id]) {
        ratesToPrimary[id] = 1 / perPrimary;
      }
    }
  }

  return {
    league,
    primary,
    ratesToPrimary,
    fetchedAt,
    status: 'ok'
  };
}

export function hasUsableRates(leagueRates) {
  if (!leagueRates || typeof leagueRates !== 'object' || !leagueRates.primary) return false;
  if (leagueRates.status === 'ok') return true;
  return (
    leagueRates.stale === true &&
    Object.keys(leagueRates.ratesToPrimary || {}).length > 1
  );
}

export function convertCurrency(amount, fromId, targetId, leagueRates) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
  if (!fromId || !targetId || !hasUsableRates(leagueRates)) return null;

  const fromRate = leagueRates.ratesToPrimary?.[fromId];
  const targetRate = leagueRates.ratesToPrimary?.[targetId];
  if (typeof fromRate !== 'number' || fromRate <= 0) return null;
  if (typeof targetRate !== 'number' || targetRate <= 0) return null;

  return (amount * fromRate) / targetRate;
}

export function formatAmount(value) {
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  // Prevent sub-1 amounts like 0.9956 from rounding up to a misleading "1"
  if (value < 1 && Number(value.toFixed(2)) >= 1) return '0.99';
  return value.toFixed(2).replace(/\.?0+$/, '');
}

function getCurrencyLabel(id) {
  return SHORT_CURRENCY_NAMES[id] || id;
}

export function getCurrencyTargetCycle(game = 'poe2') {
  return game === 'poe1'
    ? ['dual', 'chaos', 'divine', 'exalted']
    : ['dual', 'exalted', 'divine', 'chaos'];
}

// The two currencies "dual" mode shows, in order.
function getDualCurrencies(game) {
  return getCurrencyTargetCycle(game).slice(1, 3);
}

export function getDualCurrencyLabel(game) {
  return game === 'poe1' ? '混沌石與神聖石' : '崇高石與神聖石';
}

export function formatEquivalentPrice(price, leagueRates, targetMode = 'dual', game = 'poe2') {
  if (!price || typeof price.amount !== 'number' || !price.currency) return null;
  if (!hasUsableRates(leagueRates)) return null;

  const from = price.currency;
  const targets =
    targetMode === 'dual'
      ? getDualCurrencies(game).filter((t) => t !== from)
      : targetMode === from
        ? []
        : [targetMode];

  const parts = [];
  for (const target of targets) {
    const converted = convertCurrency(price.amount, from, target, leagueRates);
    if (converted === null) continue;
    // Skip tiny sub-0.01 Divine noise when showing dual mode unless explicitly requested.
    if (targetMode === 'dual' && target === 'divine' && converted < 0.01) continue;
    parts.push(`${formatAmount(converted)} ${getCurrencyLabel(target)}`);
  }

  if (parts.length === 0) return null;
  return `≈ ${parts.join(' / ')}`;
}

export function parseRetryAfterMs(headerValue, nowMs = Date.now()) {
  if (headerValue === null || headerValue === undefined || headerValue === '') {
    return nowMs + 60_000;
  }
  const trimmed = String(headerValue).trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return nowMs + Math.ceil(seconds * 1000);
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return Math.max(nowMs, parsedDate);
  }
  return nowMs + 60_000;
}

export function isRateLimited(backoffState, nowMs = Date.now()) {
  return Boolean(backoffState && typeof backoffState.retryAfterUntil === 'number' && backoffState.retryAfterUntil > nowMs);
}
