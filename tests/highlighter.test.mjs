import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractActiveFilters, matchModToFilters } from '../src/core/highlighter.js';
import { normalizeFetchedEntry, translateMod } from '../src/core/translator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'));
const searchFixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/search-payload.json'), 'utf8'));
const fetchItems = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'));

test('extractActiveFilters handles and, count, weight, and ignores disabled/not groups', () => {
  const filters = extractActiveFilters({
    query: {
      stats: [
        {
          type: 'and',
          filters: [
            { id: 'explicit.stat_3299347043', value: { min: 50 } },
            { id: 'explicit.stat_disabled', disabled: true }
          ]
        },
        {
          type: 'weight',
          filters: [{ id: 'explicit.stat_1671376347', value: { weight: 2.5 } }]
        },
        {
          type: 'not',
          filters: [{ id: 'explicit.stat_excluded' }]
        },
        {
          type: 'and',
          disabled: true,
          filters: [{ id: 'explicit.stat_group_disabled' }]
        }
      ]
    }
  });

  assert.equal(filters.activeStatIds.has('explicit.stat_3299347043'), true);
  assert.equal(filters.activeStatIds.has('explicit.stat_1671376347'), true);
  assert.equal(filters.activeStatIds.has('explicit.stat_disabled'), false);
  assert.equal(filters.activeStatIds.has('explicit.stat_excluded'), false);
  assert.equal(filters.activeStatIds.has('explicit.stat_group_disabled'), false);
  assert.equal(filters.weights.get('explicit.stat_1671376347'), 2.5);
});

test('matchModToFilters hits the searched stat on the real fixture and its translation stays valid', () => {
  const filters = extractActiveFilters(searchFixture.payload);
  const normItem = normalizeFetchedEntry(fetchItems.result[0]);

  const hits = normItem.modsByDomain.explicit.filter((mod) => matchModToFilters(mod, filters).matched);
  assert.ok(hits.length > 0);

  // Verify highlighted mod translations still produce valid output in zh/bilingual/en
  for (const mod of hits) {
    assert.equal(mod.statId, 'explicit.stat_3299347043');
    const translated = translateMod(mod, dict);
    assert.ok(translated.en.length > 0);
    assert.ok(translated.tw.length > 0);
  }
});
