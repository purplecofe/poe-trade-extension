import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  computeSlotDelta,
  formatPct,
  formatSigned,
  pickCoreKeys,
  slotLabel,
  summarizePobResult,
  trend
} from '../src/core/pob-delta.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pob-engine-golden.json'), 'utf8'));
const warrior = golden.builds['pob-build-warrior.xml'];
const base = warrior.base.stats;
const itemResult = (id) => warrior.items.find((i) => i.id === id);

const stats = (overrides = {}) => ({
  TotalDPS: 1000, TotalEHP: 10000, Life: 2000, EnergyShield: 0,
  FireRes: 75, ColdRes: 75, LightningRes: 75, ChaosRes: 0,
  Str: 100, Dex: 100, Int: 100, ReqStr: 50, ReqDex: 50, ReqInt: 50, SpiritUnreserved: 10,
  ...overrides
});

test('DPS and EHP deltas are relative to the build without the item', () => {
  const d = computeSlotDelta(stats(), { slot: 'Gloves', replacing: 'Old Gloves', stats: stats({ TotalDPS: 1100, TotalEHP: 8000, Life: 1950, FireRes: 60 }) });
  assert.equal(d.slotLabel, '手套');
  assert.equal(d.replacing, 'Old Gloves');
  assert.ok(Math.abs(d.dps - 0.1) < 1e-12);
  assert.ok(Math.abs(d.ehp + 0.2) < 1e-12);
  assert.equal(d.life, -50);
  assert.deepEqual(d.resists[0], { label: '火焰', delta: -15 });
});

test('a build with zero hit DPS reports no DPS change instead of dividing by zero', () => {
  const d = computeSlotDelta(stats({ TotalDPS: 0 }), { slot: 'Boots', stats: stats({ TotalDPS: 0 }) });
  assert.equal(d.dps, null);
  assert.equal(formatPct(d.dps), '—');
});

test('only requirement gaps the item causes are warned about', () => {
  const alreadyShort = stats({ Str: 40 }); // build already misses Str before the swap
  const swapped = stats({ Str: 40, Dex: 30 });
  const d = computeSlotDelta(alreadyShort, { slot: 'Helmet', stats: swapped });
  assert.deepEqual(d.warnings, ['敏捷需求不足（30/50）']);
  const spirit = computeSlotDelta(stats(), { slot: 'Helmet', stats: stats({ SpiritUnreserved: -20 }) });
  assert.deepEqual(spirit.warnings, ['精魂不足（-20）']);
  const alreadyNegative = computeSlotDelta(stats({ SpiritUnreserved: -99 }), { slot: 'Helmet', stats: stats({ SpiritUnreserved: -99 }) });
  assert.deepEqual(alreadyNegative.warnings, []);
});

test('the badge shows the slot with the largest combined gain', () => {
  // Real PoB output: a one-hand mace fits both of the warrior's hands.
  const summary = summarizePobResult(base, itemResult('one-hand mace'));
  assert.equal(summary.status, 'ok');
  assert.equal(summary.slots.length, 2);
  assert.equal(summary.best.slot, 'Weapon 1');
  assert.equal(formatPct(summary.best.dps), '−39%');
  assert.equal(formatPct(summary.best.ehp), '+1.4%');
  assert.equal(summary.unparsed.length, 1);
});

test('engine errors and items with no slot in this build are distinct states', () => {
  assert.deepEqual(summarizePobResult(base, { ok: false, error: 'UNKNOWN_BASE', detail: 'Foo' }), {
    status: 'unsupported', detail: 'Foo'
  });
  assert.deepEqual(summarizePobResult(base, { ok: false, error: 'ENGINE_ERROR', detail: 'boom' }), {
    status: 'error', error: 'ENGINE_ERROR', detail: 'boom'
  });
  assert.equal(summarizePobResult(base, { ok: true, slots: [], unparsed: [] }).status, 'no-slot');
});

test('formatting', () => {
  assert.equal(formatPct(0.0321), '+3.2%');
  assert.equal(formatPct(-0.646), '−65%');
  assert.equal(formatPct(0.0001), '±0%');
  assert.equal(formatSigned(1234.4), '+1,234');
  assert.equal(formatSigned(-50), '−50');
  assert.equal(formatSigned(0.2), '±0');
  assert.equal(trend(0.1), 'up');
  assert.equal(trend(-0.1), 'down');
  assert.equal(trend(null), 'flat');
  assert.equal(slotLabel('Weapon 2 Swap'), '副手（第二組）');
  assert.equal(slotLabel('Charm 2'), '護符 2');
  assert.equal(slotLabel('Something New'), 'Something New');
});

test('dynamic core rows follow item/replaced-item traits and suppress tiny-base % distortion', () => {
  const fullBase = stats({
    CombinedDPS: 10000, TotalDPS: 9500, TotalDotDPS: 500, Speed: 1.5, CritChance: 12, CritMultiplier: 2.3, HitChance: 100,
    TotalEHP: 50000, PhysMaxHit: 8000, FireMaxHit: 16000, ColdMaxHit: 16000, LightningMaxHit: 16000, ChaosMaxHit: 12000,
    Life: 3000, EnergyShield: 0, Armour: 20000, Evasion: 9, Ward: 0, BlockChance: 25,
    FireResOverCap: 20, ColdResOverCap: 20, LightningResOverCap: 20, ChaosResOverCap: 4,
    MoveSpeedMod: 1.4
  });
  const nextBoots = {
    ...fullBase,
    TotalEHP: 42000, PhysMaxHit: 7400, FireMaxHit: 15000, ColdMaxHit: 9000, LightningMaxHit: 15000, ChaosMaxHit: 8000,
    Life: 2800, EnergyShield: 153, Armour: 17000, Evasion: 478,
    ColdRes: 50, ColdResOverCap: 0, ChaosRes: 57, ChaosResOverCap: 0, MoveSpeedMod: 1.45
  };
  const d = computeSlotDelta(
    fullBase,
    { slot: 'Boots', replacing: 'Old Boots', replacingTraits: { armour: 500 }, stats: nextBoots },
    { type: 'Boots', isWeapon: false, armour: 0, evasion: 361, energyShield: 118, ward: 0, blockChance: 0 }
  );

  const byKey = Object.fromEntries(d.coreRows.map((r) => [r.key, r]));
  // Core includes traits from both new item (ES, Evasion) and replaced item (Armour) + Boots MoveSpeed + regressions
  assert.ok(byKey.TotalEHP);
  assert.ok(byKey.EnergyShield);
  assert.ok(byKey.Armour);
  assert.ok(byKey.Evasion);
  assert.ok(byKey.MoveSpeedMod);
  assert.ok(byKey.ColdRes && byKey.ColdRes.capDrop);
  assert.ok(byKey.ColdMaxHit); // split elemental MaxHit because Cold dropped below Fire/Lightning
  assert.ok(byKey.ChaosMaxHit); // >5% drop surfaced automatically
  // Tiny base (Evasion 9 -> 478) must NOT emit +5211%
  assert.equal(byKey.Evasion.diffText, '+469');
  // Warnings surface resist cap drop
  assert.ok(d.warnings.some((w) => w.includes('冰冷抗性跌破上限')));
  // Detail rows carry all remaining non-core stats across groups without duplicating core keys
  const overlap = d.detailRows.filter((r) => byKey[r.key]);
  assert.equal(overlap.length, 0);
  assert.ok(d.detailRows.some((r) => r.group === '攻擊面'));
});

test('elemental max hit merges when equal in both base and next, and overcap-only resist change is flagged clearly', () => {
  const fullBase = stats({
    CombinedDPS: 5000, PhysMaxHit: 5000, FireMaxHit: 10000, ColdMaxHit: 10000, LightningMaxHit: 10000, ChaosMaxHit: 7000,
    FireRes: 75, FireResOverCap: 30, ColdRes: 75, ColdResOverCap: 10, LightningRes: 75, LightningResOverCap: 10, ChaosRes: 75, ChaosResOverCap: 0
  });
  const next = {
    ...fullBase,
    FireResOverCap: 12 // lost 18 overcap while capped stays 75%
  };
  const d = computeSlotDelta(fullBase, { slot: 'Ring 1', skillDisabled: true, stats: next }, { type: 'Ring', isWeapon: false });
  const fireRow = d.coreRows.find((r) => r.key === 'FireRes');
  assert.equal(fireRow.curText, '75% (+30)');
  assert.equal(fireRow.nextText, '75% (+12)');
  assert.equal(fireRow.diffText, '−18% 超上限');
  assert.equal(fireRow.capDrop, false);
  const allRows = [...d.coreRows, ...d.detailRows];
  assert.ok(allRows.some((r) => r.key === 'EleMaxHit'));
  assert.ok(!allRows.some((r) => r.key === 'FireMaxHit'));
  assert.ok(d.warnings.includes('主技能無法使用（可能缺少對應武器或盾牌）'));
});

test('weapon core keys prioritize DPS, speed, and crit chance', () => {
  const baseWep = stats({ CombinedDPS: 20000, Speed: 1.5, CritChance: 8 });
  const keys = pickCoreKeys({ type: 'One Hand Mace', isWeapon: true }, null, baseWep, baseWep);
  assert.ok(keys.has('CombinedDPS'));
  assert.ok(keys.has('Speed'));
  assert.ok(keys.has('CritChance'));
});

test('PoE1 dynamic resist cap warnings, slot labels, and omit-if-zero PoE1/PoE2 stats', () => {
  const poe1Base = stats({
    FireRes: 80, FireResMax: 80,
    ColdRes: 75, ColdResMax: 75,
    LightningRes: 75, LightningResMax: 75,
    ChaosRes: 75, ChaosResMax: 75,
    Spirit: 0, SpiritUnreserved: 0,
    SpellSuppression: 100, SpellBlock: 50, ManaUnreserved: 240
  });
  const poe1Next = { ...poe1Base, FireRes: 76, SpellSuppression: 85 };
  const d = computeSlotDelta(poe1Base, { slot: 'Jewel 32763', stats: poe1Next }, { type: 'Jewel', isWeapon: false });
  assert.equal(d.slotLabel, '珠寶槽 32763');
  assert.equal(slotLabel('Abyssal Socket 1'), '深淵槽 1');
  assert.ok(d.warnings.some((w) => w.includes('火焰抗性跌破上限（80% → 76%）')));
  const allRows = [...d.coreRows, ...d.detailRows];
  assert.ok(allRows.some((r) => r.key === 'SpellSuppression'));
  assert.ok(allRows.some((r) => r.key === 'ManaUnreserved'));
  assert.ok(!allRows.some((r) => r.key === 'Spirit'));
  assert.ok(!allRows.some((r) => r.key === 'SpiritUnreserved'));
});
