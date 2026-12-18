import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  computeSlotDelta,
  formatPct,
  formatSigned,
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
