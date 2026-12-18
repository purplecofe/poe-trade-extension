import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { tradeItemToPobText } from '../src/core/pob-item.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { cases } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pob-trade-items.json'), 'utf8'));
const byWhy = (why) => cases.find((c) => c.why === why).item;
const lines = (item) => tradeItemToPobText(item).split('\n');

for (const { why, item, expected } of cases) {
  test(`tradeItemToPobText matches PoB-validated text: ${why}`, () => {
    assert.equal(tradeItemToPobText(item), expected);
  });
}

test('granted skill gems are not written as runes', () => {
  const item = byWhy('runes + granted skill gem socket');
  const runes = lines(item).filter((l) => l.startsWith('Rune: '));
  assert.equal(runes.length, item.socketedItems.filter((s) => s.socket != null).length);
  for (const gem of item.socketedItems.filter((s) => s.socket == null)) {
    assert.ok(!runes.includes(`Rune: ${gem.typeLine}`));
  }
});

test('forgemark marker lines are dropped and fractured mods are tagged', () => {
  const out = lines(byWhy('fractured + forgemark in explicitMods'));
  assert.ok(!out.some((l) => /Forgemark/i.test(l)));
  assert.ok(out.some((l) => l.startsWith('{fractured}')));
});

test('nameless rare still gets a name line before the base', () => {
  const item = byWhy('nameless rare');
  const out = lines(item);
  assert.equal(out[0], 'Rarity: RARE');
  assert.equal(out[1], item.typeLine);
  assert.equal(out[2], item.baseType || item.typeLine);
});

test('markup is stripped from every mod line', () => {
  for (const { item } of cases) {
    assert.ok(!/\[[^\]]*\]/.test(tradeItemToPobText(item)));
  }
});

test('invalid input and non-equipment return null', () => {
  assert.equal(tradeItemToPobText(null), null);
  assert.equal(tradeItemToPobText('x'), null);
  assert.equal(tradeItemToPobText({ rarity: 'Currency', typeLine: 'Exalted Orb', baseType: 'Exalted Orb' }), null);
  assert.equal(tradeItemToPobText({ rarity: 'Gem', typeLine: 'Spark', baseType: 'Spark' }), null);
});
