import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LuaFactory } from 'wasmoon';
import { tradeItemToClipboardText, tradeItemToPobText } from '../src/core/pob-item.js';
import { stripPoeMarkup } from '../src/core/translator.js';
import { createPobRuntime } from '../src/pob/pob-runtime.js';
import { engineIsCurrentForGame } from '../scripts/pob/build-engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(ROOT, '.cache/pob/engine');
const fixture = (name) => path.join(ROOT, 'tests/fixtures', name);
const { cases } = JSON.parse(fs.readFileSync(fixture('pob-trade-items.json'), 'utf8'));
// Produced by experiments/pob-trial/gen-golden.mjs on PoB2's own LuaJIT build.
const golden = JSON.parse(fs.readFileSync(fixture('pob-engine-golden.json'), 'utf8'));
const entries = cases.map((c) => ({ id: c.why, text: tradeItemToPobText(c.item) }));

const skip = (await engineIsCurrentForGame('poe2')) ? false : 'PoB engine missing or stale; run `npm run build:pob`';

let runtimePromise;
function runtime() {
  runtimePromise ??= (async () => {
    const index = JSON.parse(fs.readFileSync(path.join(ENGINE, 'engine.idx.json'), 'utf8'));
    const bundle = new Uint8Array(fs.readFileSync(path.join(ENGINE, 'engine.bin')));
    return createPobRuntime({ wasmUri: path.join(ENGINE, 'glue.wasm'), index, bundle });
  })();
  return runtimePromise;
}
test.after(async () => {
  if (runtimePromise) (await runtimePromise).close();
});

function assertStatsEqual(actual, expected, where) {
  for (const [key, want] of Object.entries(expected)) {
    assert.ok(Object.hasOwn(actual, key), `${where}: missing key ${key}`);
    const got = actual[key];
    const tol = Math.max(1e-9 * Math.abs(want), 1e-9);
    assert.ok(Math.abs(got - want) <= tol, `${where} ${key}: got ${got}, want ${want}`);
  }
}

test('all PoB2 Lua files in engine pass Lua 5.4 loadfile() syntax check', { skip }, async () => {
  const index = JSON.parse(fs.readFileSync(path.join(ENGINE, 'engine.idx.json'), 'utf8'));
  const bundle = new Uint8Array(fs.readFileSync(path.join(ENGINE, 'engine.bin')));
  const factory = new LuaFactory(path.join(ENGINE, 'glue.wasm'));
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
    assert.ok(luaFiles.length >= 1000, `Expected >=1000 Lua files, checked ${luaFiles.length}`);
  } finally {
    lua.global.close();
  }
});

for (const [buildName, want] of Object.entries(golden.builds)) {
  test(`wasm PoB matches native PoB ${golden.pobVersion}: ${buildName}`, { skip }, async () => {
    const pob = await runtime();
    assert.equal(pob.pobVersion, golden.pobVersion);
    const base = await pob.loadBuild(fs.readFileSync(fixture(buildName), 'utf8'));
    assert.equal(base.ok, true, base.error);
    assert.deepEqual(base.meta, want.base.meta);
    assertStatsEqual(base.stats, want.base.stats, 'base');

    const results = await pob.compare(entries);
    assert.equal(results.length, want.items.length);
    results.forEach((got, i) => {
      const exp = want.items[i];
      assert.equal(got.id, exp.id);
      assert.equal(got.ok, true, `${got.id}: ${got.detail}`);
      assert.deepEqual(got.unparsed, exp.unparsed, got.id);
      assert.deepEqual(got.slots.map((s) => [s.slot, s.replacing]), exp.slots.map((s) => [s.slot, s.replacing]), got.id);
      for (let j = 0; j < got.slots.length; j++) {
        assertStatsEqual(got.slots[j].stats, exp.slots[j].stats, `${got.id} ${got.slots[j].slot}`);
      }
    });
  });
}

test('compare reports an unknown base instead of throwing', { skip }, async () => {
  const pob = await runtime();
  await pob.loadBuild(fs.readFileSync(fixture('pob-build-warrior.xml'), 'utf8'));
  const [result] = await pob.compare([{ id: 'x', text: 'Rarity: RARE\nNot An Item\nNo Such Base\nImplicits: 0' }]);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'UNKNOWN_BASE');
});

test('loadBuild reports invalid XML instead of throwing', { skip }, async () => {
  const pob = await runtime();
  for (const xml of ['<PathOfBuilding2><Build', '<PathOfBuilding><Build/></PathOfBuilding>']) {
    const result = await pob.loadBuild(xml);
    assert.equal(result.ok, false, xml);
    assert.ok(result.error, xml);
    assert.equal(result.restart, undefined, `${xml}: rejected before PoB saw it`);
  }
  const reloaded = await pob.loadBuild(fs.readFileSync(fixture('pob-build-warrior.xml'), 'utf8'));
  assert.equal(reloaded.ok, true, 'a good build loads after a failed one');
  assertStatsEqual(reloaded.stats, golden.builds['pob-build-warrior.xml'].base.stats, 'reloaded base');
});

// Independent oracle: the local defences and weapon stats PoB derives must equal what the trade site lists.
const PROPERTY_STATS = {
  Armour: ['armour'],
  'Evasion Rating': ['evasion'],
  'Energy Shield': ['energyShield'],
  'Physical Damage': ['physMin', 'physMax'],
  'Attacks per Second': ['attackRate'],
  'Critical Hit Chance': ['critChance']
};

for (const { why, item } of cases) {
  test(`PoB local stats equal trade-listed stats: ${why}`, { skip }, async () => {
    const pob = await runtime();
    const info = await pob.itemInfo(tradeItemToPobText(item));
    assert.deepEqual(info, golden.itemInfo[why]);
    let checked = 0;
    for (const prop of item.properties || []) {
      const keys = PROPERTY_STATS[stripPoeMarkup(prop.name)];
      if (!keys) continue;
      const listed = String(prop.values[0][0]).match(/[\d.]+/g).map(Number);
      for (let k = 0; k < keys.length; k++) {
        assert.equal(Math.round(info[keys[k]] * 100) / 100, listed[k], `${why} ${keys[k]}`);
      }
      checked++;
    }
    assert.ok(checked > 0, `${why}: no comparable trade property`);
  });
}

test('PoB engine returns expanded stats, item traits, replacingTraits, and skillDisabled flag', { skip }, async () => {
  const pob = await runtime();
  const base = await pob.loadBuild(fs.readFileSync(fixture('pob-build-warrior.xml'), 'utf8'));
  assert.equal(base.ok, true);
  for (const k of ['CombinedDPS', 'PhysMaxHit', 'FireMaxHit', 'Armour', 'Evasion', 'BlockChance', 'FireResOverCap', 'MoveSpeedMod']) {
    assert.equal(typeof base.stats[k], 'number', `missing base stat ${k}`);
  }
  const results = await pob.compare(entries);
  const mace = results.find((r) => r.id === 'one-hand mace');
  assert.equal(mace.traits.isWeapon, true);
  const mh = mace.slots.find((s) => s.slot === 'Weapon 1');
  const oh = mace.slots.find((s) => s.slot === 'Weapon 2');
  assert.equal(mh.skillDisabled, false);
  assert.equal(oh.skillDisabled, true);
  assert.ok((oh.replacingTraits?.blockChance || 0) > 0);
  const boots = results.find((r) => r.id === 'runes + granted skill gem socket');
  assert.equal(boots.traits.type, 'Boots');
  assert.ok(boots.traits.energyShield > 0 && boots.traits.evasion > 0);
});

test('PoB2 parses tradeItemToClipboardText identically to golden PoB results for all fixtures', { skip }, async () => {
  const pob = await runtime();
  const buildName = 'pob-build-warrior.xml';
  const want = golden.builds[buildName];
  const base = await pob.loadBuild(fs.readFileSync(fixture(buildName), 'utf8'));
  assert.equal(base.ok, true, base.error);

  const clipEntries = cases.map((c) => ({ id: c.why, text: tradeItemToClipboardText(c.item, 'poe2') }));
  const results = await pob.compare(clipEntries);
  assert.equal(results.length, want.items.length);
  for (let i = 0; i < results.length; i++) {
    const got = results[i];
    const exp = want.items[i];
    assert.equal(got.ok, true, `${got.id}: ${got.detail}`);
    assert.deepEqual(got.unparsed, exp.unparsed, got.id);
    assert.deepEqual(got.slots.map((s) => [s.slot, s.replacing]), exp.slots.map((s) => [s.slot, s.replacing]), got.id);
    for (let j = 0; j < got.slots.length; j++) {
      assertStatsEqual(got.slots[j].stats, exp.slots[j].stats, `clipboard ${got.id} ${got.slots[j].slot}`);
    }
    const info = await pob.itemInfo(clipEntries[i].text);
    assert.deepEqual(info, golden.itemInfo[got.id], `clipboard itemInfo ${got.id}`);
  }

  const realFetch = JSON.parse(fs.readFileSync(fixture('fetch-items.json'), 'utf8'));
  const fetchResults = await pob.compare(
    realFetch.result.map((r) => ({ id: r.item.baseType, text: tradeItemToClipboardText(r.item, 'poe2') }))
  );
  for (const r of fetchResults) {
    assert.equal(r.ok, true, `${r.id}: ${r.detail}`);
    assert.deepEqual(r.unparsed, [], `${r.id}: unexpected unparsed ${JSON.stringify(r.unparsed)}`);
  }
});
