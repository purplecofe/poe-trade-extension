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

test('PoE1 tradeItemToPobText preserves socket colors/links, crafted/fractured flags, influences, and skips Rune lines', () => {
  const poe1Boots = {
    rarity: 'Rare',
    name: 'Plague Stride',
    typeLine: 'Satin Slippers',
    baseType: 'Satin Slippers',
    ilvl: 84,
    properties: [{ name: 'Quality', values: [['+20%', 1]] }],
    sockets: [
      { group: 0, sColour: 'B' },
      { group: 0, sColour: 'G' },
      { group: 1, sColour: 'R' },
      { group: 1, sColour: 'A' }
    ],
    socketedItems: [
      { socket: 0, typeLine: 'Grace' },
      { socket: 3, typeLine: 'Murderous Eye Jewel' }
    ],
    explicitMods: [
      { description: '+110 to maximum Life', domain: 'explicit' },
      { description: '30% increased Movement Speed', flags: { crafted: true }, domain: 'crafted' },
      { description: '+40% to Fire Resistance', flags: { fractured: true }, domain: 'fractured' }
    ],
    crucibleMods: [{ description: '32% increased Spell Damage' }],
    influences: { shaper: true },
    corrupted: true
  };
  const out = tradeItemToPobText(poe1Boots, 'poe1');
  assert.ok(out.includes('Sockets: B-G R-A'));
  assert.ok(!out.includes('Rune:'));
  assert.ok(out.includes('Implicits: 0'));
  assert.ok(out.includes('{crafted}30% increased Movement Speed'));
  assert.ok(out.includes('{fractured}+40% to Fire Resistance'));
  assert.ok(out.includes('{crucible}32% increased Spell Damage'));
  assert.ok(out.includes('Shaper Item'));
  assert.ok(out.includes('Corrupted'));
});
