import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LuaFactory } from 'wasmoon';
import { tradeItemToClipboardText, tradeItemToPobText } from '../src/core/pob-item.js';
import { createPobRuntime } from '../src/pob/pob-runtime.js';
import { engineIsCurrentForGame, POB1_ENGINE_DIR } from '../scripts/pob/build-engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skip = (await engineIsCurrentForGame('poe1'))
  ? false
  : 'PoB1 engine missing or stale; run `node scripts/pob/build-engine.mjs poe1`';

const readFixture = (name) => fs.readFileSync(path.join(ROOT, 'tests/fixtures', name), 'utf8');
const BASE_BUILD_330 = readFixture('pob-build-poe1-330.xml');

let runtimePromise;
function runtime() {
  runtimePromise ??= (async () => {
    const index = JSON.parse(fs.readFileSync(path.join(POB1_ENGINE_DIR, 'engine.idx.json'), 'utf8'));
    const bundle = new Uint8Array(fs.readFileSync(path.join(POB1_ENGINE_DIR, 'engine.bin')));
    return createPobRuntime({ wasmUri: path.join(POB1_ENGINE_DIR, 'glue.wasm'), index, bundle });
  })();
  return runtimePromise;
}

test.after(async () => {
  if (runtimePromise) (await runtimePromise).close();
});

test('all PoB1 Lua files in engine-poe1 pass Lua 5.4 loadfile() syntax check', { skip }, async () => {
  const index = JSON.parse(fs.readFileSync(path.join(POB1_ENGINE_DIR, 'engine.idx.json'), 'utf8'));
  const bundle = new Uint8Array(fs.readFileSync(path.join(POB1_ENGINE_DIR, 'engine.bin')));
  const factory = new LuaFactory(path.join(POB1_ENGINE_DIR, 'glue.wasm'));
  const luaFiles = [];
  for (const [name, offset, length] of index.files) {
    if (!name.endsWith('.lua')) continue;
    await factory.mountFile(name, bundle.subarray(offset, offset + length));
    luaFiles.push(name);
  }
  const lua = await factory.createEngine({ injectObjects: false, enableProxy: false });
  try {
    const fileList = luaFiles.map((f) => JSON.stringify(f)).join(',');
    const errsText = await lua.doString(`
      local files = { ${fileList} }
      local errs = {}
      for i = 1, #files do
        local f = files[i]
        local fn, e = loadfile(f)
        if not fn then errs[#errs + 1] = f .. ": " .. tostring(e) end
      end
      return table.concat(errs, "\\n")
    `);
    assert.equal(errsText, '', `Lua 5.4 syntax errors:\n${errsText}`);
    assert.ok(luaFiles.length >= 250, `Expected >=250 Lua files, checked ${luaFiles.length}`);
  } finally {
    lua.global.close();
  }
});

test('PoB1 loads 3.30 build, compares weapon slots (non-empty), and reports unparsed lines', { skip }, async () => {
  const pob = await runtime();
  assert.equal(pob.game, 'poe1');

  const base = await pob.loadBuild(BASE_BUILD_330);
  assert.equal(base.ok, true, base.error);
  assert.equal(base.meta.className, 'Marauder');
  assert.equal(base.meta.ascendancy, 'Juggernaut');
  assert.equal(typeof base.stats.FireResMax, 'number');
  assert.equal(typeof base.stats.SpellSuppression, 'number');
  assert.equal(typeof base.stats.ManaUnreserved, 'number');

  const swordText = [
    'Rarity: RARE',
    'Test Foil',
    'Jewelled Foil',
    'Item Level: 84',
    'Implicits: 0',
    '+50 to maximum Life',
    'Completely unknown fake mod line'
  ].join('\n');

  const [res] = await pob.compare([{ id: 'foil', text: swordText }]);
  assert.equal(res.ok, true, res.detail);
  assert.ok(res.slots.length >= 2, `Expected Weapon 1 and Weapon 2 slots, got ${JSON.stringify(res.slots)}`);
  const slotNames = res.slots.map((s) => s.slot);
  assert.ok(slotNames.includes('Weapon 1') && slotNames.includes('Weapon 2'), `Got slots: ${slotNames}`);
  assert.deepEqual(res.unparsed, ['Completely unknown fake mod line']);
});

test('PoB1 parses tradeItemToPobText(poe1) with linked colored sockets, crafted flags, influences, and zero Implicits error', { skip }, async () => {
  const pob = await runtime();
  await pob.loadBuild(BASE_BUILD_330);

  const realBoots = {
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
      { description: '30% increased Movement Speed', flags: { crafted: true }, domain: 'crafted' }
    ],
    influences: { shaper: true },
    corrupted: true
  };

  const text = tradeItemToPobText(realBoots, 'poe1');
  assert.ok(text && !text.includes('Rune:'));
  const [res] = await pob.compare([{ id: 'boots', text }]);
  assert.equal(res.ok, true, res.detail);
  assert.deepEqual(res.slots.map((s) => s.slot), ['Boots']);
  assert.deepEqual(res.unparsed, [], `Unexpected unparsed lines: ${JSON.stringify(res.unparsed)}`);
  assert.ok(res.slots[0].stats.Life > 0);
});

test('PoB1 gracefully handles Timeless Jewel build with warning instead of crashing', { skip }, async () => {
  const pob = await runtime();
  const res = await pob.loadBuild(readFixture('pob-build-poe1-timeless.xml'));
  assert.equal(res.ok, true, res.error);
  assert.ok(Array.isArray(res.warnings) && res.warnings.length > 0, 'Expected Timeless Jewel warning');
  assert.ok(res.warnings[0].includes('永恆珠寶'));
});

test('PoB1 rejects outdated treeVersion and PoE2 XML without setting restart', { skip }, async () => {
  const pob = await runtime();
  const oldTree = BASE_BUILD_330.replace('treeVersion="3_30"', 'treeVersion="3_25"');
  const rOld = await pob.loadBuild(oldTree);
  assert.equal(rOld.ok, false);
  assert.equal(rOld.restart, undefined);
  assert.match(rOld.error, /3\.30/);
  assert.match(rOld.error, /3\.25/);

  const rPoe2 = await pob.loadBuild('<PathOfBuilding2><Build/></PathOfBuilding2>');
  assert.equal(rPoe2.ok, false);
  assert.equal(rPoe2.restart, undefined);

  // Confirm Lua state stayed completely clean
  const rGood = await pob.loadBuild(BASE_BUILD_330);
  assert.equal(rGood.ok, true, rGood.error);
});

test('PoB1 parses tradeItemToClipboardText for all real PoE1 trade fixtures with exact defences and clean mods', { skip }, async () => {
  const pob = await runtime();
  await pob.loadBuild(BASE_BUILD_330);

  const poe1Fetch = JSON.parse(readFixture('poe1-fetch-items.json'));
  const clipEntries = poe1Fetch.result.map((r) => ({
    id: r.item.baseType,
    text: tradeItemToClipboardText(r.item, 'poe1')
  }));
  const results = await pob.compare(clipEntries);

  for (const r of results) {
    assert.equal(r.ok, true, `${r.id}: ${r.detail}`);
    assert.ok(r.slots.length > 0, `${r.id}: expected at least one valid slot`);
  }

  const byBase = new Map(results.map((r) => [r.id, r]));
  assert.deepEqual(byBase.get('Trapper Boots').unparsed, []);
  assert.equal(byBase.get('Trapper Boots').traits.evasion, 130);
  assert.equal(byBase.get('Trapper Boots').traits.energyShield, 28);
  assert.deepEqual(byBase.get("Demon's Horn").unparsed, []);
  assert.deepEqual(byBase.get('Gemstone Sword').unparsed, []);
  assert.ok(!byBase.get('Quicksilver Flask').unparsed.some((l) => /Consumes \d+ of \d+ Charges on use/.test(l)));
});
