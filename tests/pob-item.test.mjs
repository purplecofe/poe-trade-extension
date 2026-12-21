import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { tradeItemToClipboardText, tradeItemToPobText } from '../src/core/pob-item.js';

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

test('PoE2 tradeItemToClipboardText produces in-game Ctrl+C format with sections, tags, runes, and requirements', () => {
  const bow = byWhy('quality weapon with implicit');
  const out = tradeItemToClipboardText(bow, 'poe2');
  assert.ok(out.startsWith('Item Class: Bows\nRarity: Rare\nGhoul Twine\nWarbow\n--------\n'));
  assert.ok(out.includes('Quality: +40% (augmented)'));
  assert.ok(out.includes('Physical Damage: 108-181 (augmented)'));
  assert.ok(out.includes('Elemental Damage: 33-48 (fire), 2-55 (lightning)'));
  assert.ok(out.includes('\n--------\nSockets: S S S\n--------\nItem Level: 82\n--------\n'));
  assert.ok(out.includes('36% increased Physical Damage (rune)'));
  assert.ok(out.includes('Bonded: 40% increased effect of Fully Broken Armour (rune)'));
  assert.ok(out.includes('+20% to Maximum Quality (implicit)'));
  assert.ok(out.includes('Adds 33 to 48 Fire Damage (fractured)'));
  assert.ok(!/Forgemark/i.test(out));
  assert.ok(!/\[[^\]]*\]/.test(out));

  const fetchItems = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'));
  const buckler = fetchItems.result.find((r) => r.item.baseType === 'Ornate Buckler').item;
  const bucklerOut = tradeItemToClipboardText(buckler, 'poe2');
  assert.ok(bucklerOut.startsWith('Item Class: Bucklers\nRarity: Rare\n'));
  assert.ok(bucklerOut.includes('Requires: Level 54, 53 Dex'));
  assert.ok(bucklerOut.includes('\n--------\nGrants Skill: Parry\n--------\n'));
});

test('PoE1 tradeItemToClipboardText produces in-game Ctrl+C format with requirements, sockets, tags, and influences', () => {
  const poe1Fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe1-fetch-items.json'), 'utf8'));
  const sword = poe1Fixtures.result.find((r) => r.item.baseType === 'Gemstone Sword').item;
  const swordOut = tradeItemToClipboardText(sword, 'poe1');
  assert.ok(swordOut.startsWith('Item Class: One Hand Swords\nRarity: Rare\nDragon Skewer\nGemstone Sword\n--------\n'));
  assert.ok(swordOut.includes('Requirements:\nLevel: 56\nStr: 96\nDex: 96'));
  assert.ok(swordOut.includes('\n--------\nSockets: G-R-G\n--------\nItem Level: 70\n--------\n'));
  assert.ok(swordOut.includes('+400 to Accuracy Rating (implicit)'));
  assert.ok(swordOut.endsWith('\n--------\nShaper Item'));

  const boots = poe1Fixtures.result.find((r) => r.item.baseType === 'Trapper Boots').item;
  const bootsOut = tradeItemToClipboardText(boots, 'poe1');
  assert.ok(bootsOut.includes('80% chance to Avoid being Frozen (crafted)'));

  const flask = poe1Fixtures.result.find((r) => r.item.baseType === 'Quicksilver Flask').item;
  const flaskOut = tradeItemToClipboardText(flask, 'poe1');
  assert.ok(flaskOut.includes('Item Class: Utility Flasks\nRarity: Unique\nRotgut\nQuicksilver Flask'));
  assert.ok(flaskOut.includes('Consumes 56 of 60 Charges on use'));
  assert.ok(flaskOut.includes('40% increased Movement Speed'));
});

test('tradeItemToClipboardText handles unidentified, magic, normal, and rejects non-equipment', () => {
  assert.equal(tradeItemToClipboardText(null), null);
  assert.equal(tradeItemToClipboardText({ rarity: 'Currency', typeLine: 'Divine Orb' }), null);
  assert.equal(tradeItemToClipboardText({ rarity: 'Gem', typeLine: 'Spark' }), null);

  const unid = tradeItemToClipboardText({ rarity: 'Unique', identified: false, name: '', typeLine: 'Gold Ring', baseType: 'Gold Ring', ilvl: 70 });
  assert.equal(unid, 'Item Class: Rings\nRarity: Unique\nGold Ring\n--------\nItem Level: 70\n--------\nUnidentified');

  const magic = tradeItemToClipboardText({ rarity: 'Magic', typeLine: 'Sturdy Scale Mail of the Fox', baseType: 'Scale Mail' });
  assert.equal(magic, 'Rarity: Magic\nSturdy Scale Mail of the Fox');
});
