import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  convertCurrency,
  formatAmount,
  formatEquivalentPrice,
  hasUsableRates,
  isRateLimited,
  normalizeLeagueName,
  parsePoeNinjaOverview,
  parseRetryAfterMs
} from '../src/core/currency.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ninjaLeague = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe-ninja-league.json'), 'utf8'));
const ninjaStandard = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe-ninja-standard.json'), 'utf8'));
const ninjaHardcore = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe-ninja-hardcore.json'), 'utf8'));

test('parsePoeNinjaOverview preserves league-specific core.primary (divine vs exalted)', () => {
  const leagueRates = parsePoeNinjaOverview(ninjaLeague.league, ninjaLeague.data, 1000);
  const standardRates = parsePoeNinjaOverview(ninjaStandard.league, ninjaStandard.data, 1000);

  assert.equal(leagueRates.status, 'ok');
  assert.equal(standardRates.status, 'ok');
  assert.notEqual(leagueRates.league, standardRates.league);
  assert.equal(leagueRates.primary, ninjaLeague.data.core.primary);
  assert.equal(standardRates.primary, ninjaStandard.data.core.primary);
  assert.notEqual(leagueRates.primary, standardRates.primary);

  // Verify conversion differs between active league and Standard
  const oneChaosInLeague = convertCurrency(1, 'chaos', 'exalted', leagueRates);
  const oneChaosInStd = convertCurrency(1, 'chaos', 'exalted', standardRates);
  assert.ok(oneChaosInLeague > 0 && oneChaosInStd > 0);
  assert.notEqual(oneChaosInLeague.toFixed(2), oneChaosInStd.toFixed(2));
});

test('parsePoeNinjaOverview marks empty Hardcore lines as empty and skips conversion safely', () => {
  const hcRates = parsePoeNinjaOverview(ninjaHardcore.league, ninjaHardcore.data, 1000);
  assert.equal(hcRates.status, 'empty');
  assert.equal(convertCurrency(1, 'divine', 'exalted', hcRates), null);
  assert.equal(formatEquivalentPrice({ amount: 5, currency: 'chaos' }, hcRates, 'dual'), null);
});

test('formatEquivalentPrice formats dual, single target, and omits source currency duplicate', () => {
  const leagueRates = parsePoeNinjaOverview(ninjaLeague.league, ninjaLeague.data, 1000);

  const chaosPrice = formatEquivalentPrice({ amount: 10, currency: 'chaos' }, leagueRates, 'dual');
  assert.ok(chaosPrice && chaosPrice.startsWith('≈ ') && chaosPrice.includes('Ex'));

  // When already priced in exalted and target is exalted, return null to avoid redundant "10 Ex ≈ 10 Ex"
  assert.equal(formatEquivalentPrice({ amount: 10, currency: 'exalted' }, leagueRates, 'exalted'), null);

  // When priced in exalted and dual mode, shows Div equivalent if >= 0.01 Div
  const divPrice = formatEquivalentPrice({ amount: 500, currency: 'exalted' }, leagueRates, 'dual');
  assert.ok(divPrice && divPrice.includes('Div'));
});

test('parseRetryAfterMs and isRateLimited honor integer seconds and HTTP-date', () => {
  const now = 1_700_000_000_000;
  const untilSec = parseRetryAfterMs('45', now);
  assert.equal(untilSec, now + 45_000);
  assert.equal(isRateLimited({ retryAfterUntil: untilSec }, now + 10_000), true);
  assert.equal(isRateLimited({ retryAfterUntil: untilSec }, now + 46_000), false);

  const futureDate = new Date(now + 30_000).toUTCString();
  const untilDate = parseRetryAfterMs(futureDate, now);
  assert.equal(untilDate, now + 30_000);
});

test('hasUsableRates retains stale cached rates during 429 and formatAmount avoids rounding 0.9956 to 1', () => {
  const deterministicRates = {
    league: 'TestLeague',
    primary: 'divine',
    ratesToPrimary: { divine: 1, exalted: 0.0039824 },
    fetchedAt: 1000,
    status: 'rate_limited',
    stale: true
  };

  assert.equal(hasUsableRates(deterministicRates), true);
  const eq = formatEquivalentPrice({ amount: 250, currency: 'exalted' }, deterministicRates, 'dual');
  assert.equal(eq, '≈ 0.99 Div');
  assert.equal(formatAmount(0.9956), '0.99');
});

test('normalizeLeagueName strips poe2 prefixes and rejects bare poe2 slug', () => {
  assert.equal(normalizeLeagueName('poe2/Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
  assert.equal(normalizeLeagueName('PoE2 - Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
  assert.equal(normalizeLeagueName('poe2'), '');
  assert.equal(normalizeLeagueName('Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
});

test('formatEquivalentPrice uses Chaos/Div dual pair for PoE1 including Hardcore without exalted', () => {
  const poe1Covens = {
    league: 'Covens',
    primary: 'chaos',
    ratesToPrimary: { chaos: 1, divine: 235.4, exalted: 1.28 },
    fetchedAt: 1000,
    status: 'ok'
  };
  assert.equal(formatEquivalentPrice({ amount: 1, currency: 'divine' }, poe1Covens, 'dual', 'poe1'), '≈ 235 Chaos');
  assert.equal(formatEquivalentPrice({ amount: 100, currency: 'chaos' }, poe1Covens, 'dual', 'poe1'), '≈ 0.42 Div');

  const poe1Hardcore = {
    league: 'Hardcore',
    primary: 'chaos',
    ratesToPrimary: { chaos: 1, divine: 241 },
    fetchedAt: 1000,
    status: 'ok'
  };
  assert.equal(formatEquivalentPrice({ amount: 2, currency: 'divine' }, poe1Hardcore, 'dual', 'poe1'), '≈ 482 Chaos');
  // PoE2 default stays Ex/Div
  assert.equal(formatEquivalentPrice({ amount: 1, currency: 'divine' }, poe1Covens, 'dual'), '≈ 184 Ex');
});
