import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  formatCategoryGroupLabel,
  formatTierOptionLabel,
  getTierFilterUpdate,
  getTiersByStatId,
  lookupStatTierGroups,
  lookupStatTiers,
  resolveCategoryFilter,
  resolveCategoryId
} from '../src/core/tiers.js';
import { stripPoeMarkup } from '../src/core/translator.js';
import {
  applyTierSelectChange,
  patchInputPlaceholders,
  patchStatFilterTiers,
  patchUiLabels
} from '../src/content/dom-patcher.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'));
const fetchItems = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'));

test('resolveCategoryId maps concrete categories and returns null for Any or aggregate groups', () => {
  assert.equal(resolveCategoryId('Body Armour', dict), 'armour.chest');
  assert.equal(resolveCategoryId('Ring', dict), 'accessory.ring');
  assert.equal(resolveCategoryId('Bow', dict), 'weapon.bow');
  assert.equal(resolveCategoryId('Any', dict), null);
  assert.equal(resolveCategoryId('Any Armour', dict), null);
  assert.equal(resolveCategoryId('Any Weapon', dict), null);
});

test('resolveCategoryFilter handles Any, concrete, aggregate, and tierless categories', () => {
  assert.equal(resolveCategoryFilter('', dict), null);
  assert.equal(resolveCategoryFilter('Any', dict), null);
  assert.deepEqual(resolveCategoryFilter('Body Armour', dict), ['armour.chest']);

  const shields = resolveCategoryFilter('Any Shield', dict);
  assert.deepEqual(shields, [
    'armour.towershield',
    'armour.targe',
    'armour.crestshield',
    'armour.buckler'
  ]);

  const armours = resolveCategoryFilter('Any Armour', dict);
  assert.ok(Array.isArray(armours) && armours.includes('armour.chest') && armours.includes('armour.helmet'));

  const weapons = resolveCategoryFilter('Any Weapon', dict);
  assert.ok(Array.isArray(weapons) && weapons.includes('weapon.bow') && weapons.includes('weapon.wand'));

  assert.deepEqual(resolveCategoryFilter('Any Gem', dict), []);
  assert.deepEqual(resolveCategoryFilter('Any Currency', dict), []);
});

test('lookupStatTierGroups groups identical profiles and respects category filters', () => {
  // Single-category mod works with null categoryFilter
  const flaskRec = lookupStatTierGroups('#% increased Flask Life Recovery rate', null, dict);
  assert.equal(flaskRec?.groups.length, 1);
  assert.deepEqual(flaskRec.groups[0].categories, ['accessory.belt']);

  // Multi-category mod sharing a single profile stays 1 group
  const physPct = lookupStatTierGroups('#% increased Physical Damage', null, dict);
  assert.equal(physPct?.groups.length, 1);
  assert.ok(physPct.groups[0].categories.length > 1);

  // Multi-profile mod splits into distinct groups when unfiltered
  const lifeAll = lookupStatTierGroups('+# to maximum Life', null, dict);
  assert.ok(lifeAll && lifeAll.groups.length > 1);
  const chestGroup = lifeAll.groups.find((g) => g.categories.includes('armour.chest'));
  assert.ok(chestGroup);
  assert.deepEqual(chestGroup.tiers.slice(0, 2).map((t) => [t.t, t.min, t.max]), [
    [1, 225, 250],
    [2, 200, 224]
  ]);

  // Concrete category narrows to 1 group
  const lifeRing = lookupStatTierGroups('+# to maximum Life', ['accessory.ring'], dict);
  assert.equal(lifeRing?.groups.length, 1);
  assert.deepEqual(lifeRing.groups[0].categories, ['accessory.ring']);

  // Aggregate category narrows to subset
  const lifeShield = lookupStatTierGroups(
    '+# to maximum Life',
    resolveCategoryFilter('Any Shield', dict),
    dict
  );
  assert.ok(lifeShield && lifeShield.groups.length >= 1);
  assert.ok(lifeShield.groups.every((g) => g.categories.every((c) => c.startsWith('armour.'))));

  // Empty filter array yields null
  assert.equal(lookupStatTierGroups('+# to maximum Life', [], dict), null);
});

test('formatCategoryGroupLabel folds common sets, translates zh/en, and truncates > 3 labels', () => {
  assert.equal(
    formatCategoryGroupLabel(
      ['armour.towershield', 'armour.targe', 'armour.crestshield', 'armour.buckler'],
      dict,
      'zh'
    ),
    '盾牌'
  );
  assert.equal(
    formatCategoryGroupLabel(
      ['armour.towershield', 'armour.targe', 'armour.crestshield', 'armour.buckler'],
      dict,
      'en'
    ),
    'Shields'
  );
  assert.equal(
    formatCategoryGroupLabel(
      [
        'weapon.claw',
        'weapon.dagger',
        'weapon.onesword',
        'weapon.oneaxe',
        'weapon.onemace',
        'weapon.spear',
        'weapon.flail'
      ],
      dict,
      'zh'
    ),
    '單手近戰'
  );
  assert.equal(
    formatCategoryGroupLabel(
      ['armour.helmet', 'armour.chest', 'armour.gloves', 'armour.boots'],
      dict,
      'zh'
    ),
    '頭盔 / 胸甲 / 手套 等4類'
  );
  assert.equal(
    formatCategoryGroupLabel(
      ['armour.helmet', 'armour.chest', 'armour.gloves', 'armour.boots'],
      dict,
      'en'
    ),
    'Helmet / Body Armour / Gloves +1'
  );
});

test('lookupStatTiers returns slot-specific T1/T2 ranges for maximum Life', () => {
  const chest = lookupStatTiers('+# to maximum Life', 'armour.chest', dict);
  assert.equal(chest?.statId, 'explicit.stat_3299347043');
  assert.deepEqual(chest.tiers.slice(0, 2).map((t) => [t.t, t.min, t.max]), [
    [1, 225, 250],
    [2, 200, 224]
  ]);

  const helmet = lookupStatTiers('# to maximum Life', 'armour.helmet', dict);
  assert.deepEqual(helmet.tiers.slice(0, 2).map((t) => [t.t, t.min, t.max]), [
    [1, 160, 179],
    [2, 140, 159]
  ]);

  const ring = lookupStatTiers('+# to maximum Life', 'accessory.ring', dict);
  assert.deepEqual(ring.tiers.slice(0, 2).map((t) => [t.t, t.min, t.max]), [
    [1, 120, 139],
    [2, 100, 119]
  ]);
});

test('lookupStatTiers disambiguates duplicate English stat names by item category', () => {
  const bowCrit = lookupStatTiers('#% increased Critical Hit Chance', 'weapon.bow', dict);
  const helmCrit = lookupStatTiers('#% increased Critical Hit Chance', 'armour.helmet', dict);
  assert.ok(bowCrit && helmCrit);
  assert.notEqual(bowCrit.statId, helmCrit.statId);

  const wandSpell = lookupStatTiers('#% more Spell Damage', 'weapon.wand', dict);
  const focusSpell = lookupStatTiers('#% more Spell Damage', 'armour.focus', dict);
  assert.ok(wandSpell && focusSpell);
  assert.notEqual(wandSpell.statId, focusSpell.statId);
});

test('dual-roll damage, unit-scaled regen, negative reductions, and dual P/S rarity behave accurately', () => {
  // Dual-roll physical damage average on Bow
  const bowPhys = lookupStatTiers('Adds # to # Physical Damage', 'weapon.bow', dict);
  assert.equal(bowPhys?.statId, 'explicit.stat_1940865751');
  assert.equal(bowPhys.tiers[0].min, 35);
  assert.equal(bowPhys.tiers[0].max, 52.5);
  assert.equal(formatTierOptionLabel(bowPhys.tiers[0]), 'T1 (35-52.5)');

  // Per-minute life regen scaled to per-second
  const regen = lookupStatTiers('# Life Regeneration per second', 'armour.chest', dict);
  assert.equal(regen?.statId, 'explicit.stat_3325883026');
  const lowestRegen = regen.tiers[regen.tiers.length - 1];
  assert.deepEqual([lowestRegen.min, lowestRegen.max], [1, 2]);

  // Negative reduction stat: T1 has lowest (most negative) values and fills max bound
  const poisonDur = lookupStatTiers('#% increased Poison Duration on you', 'armour.chest', dict);
  assert.equal(poisonDur?.statId, 'explicit.stat_3301100256');
  assert.ok(poisonDur.tiers[0].max < poisonDur.tiers[poisonDur.tiers.length - 1].max);
  assert.deepEqual(getTierFilterUpdate(poisonDur.tiers[0]), {
    field: 'max',
    value: String(poisonDur.tiers[0].max)
  });

  // Positive stat fills min only
  const chestLife = lookupStatTiers('+# to maximum Life', 'armour.chest', dict);
  assert.deepEqual(getTierFilterUpdate(chestLife.tiers[1]), { field: 'min', value: '200' });
  assert.deepEqual(getTierFilterUpdate(null, chestLife.tiers[0]), { field: 'min', value: '' });

  // Item Rarity on Ring has both Prefix and Suffix tiers numbered P1..Pn and S1..Sn
  const rarity = lookupStatTiers('#% increased Rarity of Items found', 'accessory.ring', dict);
  const gens = new Set(rarity.tiers.map((t) => t.gen));
  assert.equal(gens.size, 2);
  assert.equal(formatTierOptionLabel({ t: 1, min: 16, max: 19, gen: 'P' }, true), 'P1 (16-19)');
  assert.equal(formatTierOptionLabel({ t: 1, min: 15, max: 18, gen: 'S' }, true), 'S1 (15-18)');
});

test('all pure explicit mods in tests/fixtures/fetch-items.json match dictionary.tiers 100%', () => {
  let pureTotal = 0;
  let pureMatched = 0;
  for (const entry of fetchItems.result || []) {
    const propName = stripPoeMarkup(entry.item?.properties?.[0]?.name || '');
    const cat = resolveCategoryId(propName, dict);
    assert.ok(cat, `Missing category for ${entry.item?.baseType} (${propName})`);

    // Hybrid mods in GGG fetch JSON split across 2+ explicitMod lines sharing the same mod name + tier.
    const modKeyCounts = new Map();
    for (const expMod of entry.item?.explicitMods || []) {
      const g = expMod.mods?.[0];
      if (!g) continue;
      const k = `${g.name}|${g.tier}`;
      modKeyCounts.set(k, (modKeyCounts.get(k) || 0) + 1);
    }

    for (const expMod of entry.item?.explicitMods || []) {
      const subMods = expMod.mods || [];
      if (subMods.length !== 1) continue;
      const ggg = subMods[0];
      if ((modKeyCounts.get(`${ggg.name}|${ggg.tier}`) || 0) > 1) continue;
      const m = /^([PS])(\d+)$/i.exec(ggg.tier || '');
      if (!m) continue;

      const statId = String(expMod.hash || '').replace(/^stat\./, '');
      const tiers = getTiersByStatId(statId, cat, dict);
      assert.ok(tiers, `Missing tiers for ${statId} on ${cat}`);

      const mags = ggg.magnitudes || [];
      const minMag =
        mags.length === 2
          ? (Number(mags[0].min) + Number(mags[1].min)) / 2
          : Math.min(Number(mags[0].min), Number(mags[0].max));
      const maxMag =
        mags.length === 2
          ? (Number(mags[0].max) + Number(mags[1].max)) / 2
          : Math.max(Number(mags[0].min), Number(mags[0].max));

      pureTotal++;
      const matched = tiers.find((t) => t.t === Number(m[2]) && t.gen === m[1].toUpperCase());
      assert.ok(matched, `Missing tier ${ggg.tier} for ${statId} on ${cat}`);
      assert.equal(matched.min, minMag, `Min mismatch on ${statId} ${ggg.tier}`);
      assert.equal(matched.max, maxMag, `Max mismatch on ${statId} ${ggg.tier}`);
      pureMatched++;
    }
  }
  assert.ok(pureTotal >= 15, `Expected >=15 pure explicit mods in fixture, got ${pureTotal}`);
  assert.equal(pureMatched, pureTotal);
});

function createTierDomHarness() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.attrs = new Map();
      this.classes = new Set();
      this._text = '';
      this.value = '';
      this.events = [];
      this.parentNode = null;
      this.classList = {
        add: (...n) => n.forEach((x) => this.classes.add(x)),
        remove: (...n) => n.forEach((x) => this.classes.delete(x)),
        toggle: (x, f) => {
          const on = f === undefined ? !this.classes.has(x) : Boolean(f);
          if (on) this.classes.add(x);
          else this.classes.delete(x);
        },
        contains: (x) => this.classes.has(x)
      };
    }
    set className(v) { this.classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return Array.from(this.classes).join(' '); }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this.children.length ? this._text + this.children.map((c) => c.textContent).join('') : this._text; }
    set _textContent(v) { this._text = v; }
    get _textContent() { return this._text; }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'placeholder') this.placeholder = String(v);
    }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) {
      c.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, c);
      else this.children.push(c);
      return c;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length
        ? this.parentNode.children[idx + 1]
        : null;
    }
    remove() {
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
    dispatchEvent(e) { this.events.push(e.type); }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel.startsWith('.') && cur.classes.has(sel.slice(1))) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    matches(sel) {
      if (sel === 'input[placeholder]') return this.tagName === 'INPUT' && this.hasAttribute('placeholder');
      if (sel === 'input') return this.tagName === 'INPUT';
      if (sel === '.filter-title.filter-title-clickable > span') {
        return this.tagName === 'SPAN' && this.parentNode?.classes.has('filter-title-clickable');
      }
      if (sel.startsWith('.')) return this.classes.has(sel.slice(1));
      if (/^[a-z]+$/i.test(sel)) return this.tagName === sel.toUpperCase();
      return false;
    }
    querySelectorAll(selector) {
      const sels = selector.split(',').map((s) => s.trim());
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (sels.some((s) => c.matches(s))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const root = new El('div');
  const addFilter = (titleText, { mutateType = null, singleText = null, hasInputs = true } = {}) => {
    const row = new El('div');
    row.className = 'filter';
    const title = new El('div');
    title.className = mutateType ? 'filter-title filter-title-clickable' : 'filter-title';
    if (mutateType) {
      const i = new El('i');
      i.className = 'mutate-type';
      i.textContent = mutateType;
      title.appendChild(i);
      const sp = new El('span');
      sp.textContent = titleText;
      title.appendChild(sp);
    } else {
      title.textContent = titleText;
    }
    row.appendChild(title);
    let single = null;
    if (singleText !== null) {
      single = new El('span');
      single.className = 'multiselect__single';
      single.textContent = singleText;
      row.appendChild(single);
    }
    let minInput = null;
    let maxInput = null;
    if (hasInputs) {
      const inputs = new El('span');
      inputs.className = 'filter-inputs';
      minInput = new El('input');
      minInput.setAttribute('placeholder', 'min');
      maxInput = new El('input');
      maxInput.setAttribute('placeholder', 'max');
      inputs.appendChild(minInput);
      inputs.appendChild(maxInput);
      row.appendChild(inputs);
    }
    root.appendChild(row);
    return { row, single, minInput, maxInput };
  };

  return {
    doc: { createElement: (t) => new El(t) },
    root,
    addFilter
  };
}

test('patchStatFilterTiers shows flat or optgroup tiers by stat availability, narrows on category, clears on tierless categories, and writes min only', () => {
  const { doc, root, addFilter } = createTierDomHarness();
  const cat = addFilter('Item Category', { singleText: 'Any', hasInputs: false });
  const life = addFilter('+# to maximum Life', { mutateType: 'explicit' });
  const physPct = addFilter('#% increased Physical Damage', { mutateType: 'explicit' });
  const pseudoRes = addFilter('+#% total to Fire Resistance', { mutateType: 'pseudo' });

  // Simulate dom-patcher translation in zh mode before patching tiers
  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchInputPlaceholders(root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict, { displayMode: 'zh' });

  // When Any: multi-profile stat uses <optgroup>, single-profile stat is flat <option>, pseudo skipped
  const lifeSelect = life.row.querySelector('.poe2zh-tier-select');
  const physSelect = physPct.row.querySelector('.poe2zh-tier-select');
  assert.ok(lifeSelect);
  assert.ok(physSelect);
  assert.equal(pseudoRes.row.querySelector('.poe2zh-tier-select'), null);
  assert.ok(lifeSelect.querySelectorAll('optgroup').length > 1);
  assert.equal(physSelect.querySelectorAll('optgroup').length, 0);
  assert.ok(physSelect.querySelectorAll('option').length > 1);

  // Pick a grouped option under Ring (or chest) when Item Category is Any -> fills min only
  const lifeOpts = lifeSelect.querySelectorAll('option');
  const chestT1Opt = lifeOpts.find((o) => o.value.includes('|armour.chest|0'));
  assert.ok(chestT1Opt);
  assert.equal(chestT1Opt.textContent, 'T1 (225-250)');
  lifeSelect.value = chestT1Opt.value;
  assert.equal(applyTierSelectChange(lifeSelect, dict), true);
  assert.equal(life.minInput.value, '225');
  assert.deepEqual(life.minInput.events, ['input', 'change']);

  // Select Body Armour -> explicit Life narrows to flat Chest tiers without optgroup
  cat.single.textContent = 'Body Armour';
  cat.single.removeAttribute('data-poe2zh-ui-src');
  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict, { displayMode: 'zh' });

  assert.equal(lifeSelect.querySelectorAll('optgroup').length, 0);
  assert.equal(lifeSelect.children[1].textContent, 'T1 (225-250)');
  assert.equal(lifeSelect.children[2].textContent, 'T2 (200-224)');
  // Physical % is weapon-only, so selecting Body Armour removes its tier select
  assert.equal(physPct.row.querySelector('.poe2zh-tier-select'), null);

  // Choose T2 -> fills min=200 only, keeps max untouched
  life.maxInput.value = '999';
  lifeSelect.value = '1';
  assert.equal(applyTierSelectChange(lifeSelect, dict), true);
  assert.equal(life.minInput.value, '200');
  assert.equal(life.maxInput.value, '999');

  // Switch category to Ring -> updates dropdown options to Ring tiers
  cat.single.textContent = 'Ring';
  cat.single.removeAttribute('data-poe2zh-ui-src');
  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict, { displayMode: 'zh' });
  assert.equal(lifeSelect.children[1].textContent, 'T1 (120-139)');

  // Switch to tierless category (Any Gem) -> removes all tier selects
  cat.single.textContent = 'Any Gem';
  cat.single.removeAttribute('data-poe2zh-ui-src');
  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict, { displayMode: 'zh' });
  assert.equal(root.querySelectorAll('.poe2zh-tier-select').length, 0);

  // Switch back to Any -> restores grouped select, and selecting "" clears minInput
  cat.single.textContent = 'Any';
  cat.single.removeAttribute('data-poe2zh-ui-src');
  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict, { displayMode: 'zh' });
  const restoredLifeSelect = life.row.querySelector('.poe2zh-tier-select');
  assert.ok(restoredLifeSelect);
  assert.ok(restoredLifeSelect.querySelectorAll('optgroup').length > 1);
  assert.ok(physPct.row.querySelector('.poe2zh-tier-select'));
  restoredLifeSelect.value = '';
  assert.equal(applyTierSelectChange(restoredLifeSelect, dict), true);
  assert.equal(life.minInput.value, '');
});

test('patchStatFilterTiers mounts .poe2zh-tier-wrap as sibling before min cell when min/max have separate wrapper cells', () => {
  const { doc, root, addFilter } = createTierDomHarness();
  addFilter('Item Category', { singleText: 'Body Armour', hasInputs: false });

  // Build PoE2 Trade2 real Bootstrap-style separate min/max wrapper cells inside .filter-body
  const row = doc.createElement('div');
  row.className = 'filter';
  const body = doc.createElement('div');
  body.className = 'filter-body';
  const title = doc.createElement('div');
  title.className = 'filter-title filter-title-clickable';
  const mut = doc.createElement('i');
  mut.className = 'mutate-type';
  mut.textContent = 'explicit';
  const sp = doc.createElement('span');
  sp.textContent = '+# to maximum Life';
  title.appendChild(mut);
  title.appendChild(sp);
  body.appendChild(title);

  const minCell = doc.createElement('span');
  minCell.className = 'input-group-btn';
  const minInput = doc.createElement('input');
  minInput.setAttribute('placeholder', 'min');
  minCell.appendChild(minInput);

  const maxCell = doc.createElement('span');
  maxCell.className = 'input-group-btn';
  const maxInput = doc.createElement('input');
  maxInput.setAttribute('placeholder', 'max');
  maxCell.appendChild(maxInput);

  body.appendChild(minCell);
  body.appendChild(maxCell);
  row.appendChild(body);
  root.appendChild(row);

  patchUiLabels(doc, root, dict, { displayMode: 'zh' });
  patchStatFilterTiers(doc, root, dict);

  const wrap = row.querySelector('.poe2zh-tier-wrap');
  assert.ok(wrap);
  assert.equal(wrap.parentNode, body);
  assert.equal(wrap.nextSibling, minCell);
  assert.equal(minCell.querySelector('.poe2zh-tier-select'), null);
});

test('PoE1 dictionary.tiers resolves local weapon phys, attack phys, body armour life, and spell suppression', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));
  const swordPhys = lookupStatTiers('Adds # to # Physical Damage (Local)', 'weapon.onesword', poe1Dict);
  assert.equal(swordPhys?.statId, 'explicit.stat_1940865751');
  assert.ok(swordPhys.tiers.length >= 6);

  const ringPhys = lookupStatTiers('Adds # to # Physical Damage to Attacks', 'accessory.ring', poe1Dict);
  assert.equal(ringPhys?.statId, 'explicit.stat_3032590688');
  assert.ok(ringPhys.tiers.length >= 6);

  const chestLife = lookupStatTiers('+# to maximum Life', 'armour.chest', poe1Dict);
  assert.equal(chestLife?.statId, 'explicit.stat_3299347043');
  assert.ok(chestLife.tiers[0].min >= 170);

  const shieldCat = resolveCategoryFilter('Shield', poe1Dict);
  assert.deepEqual(shieldCat, ['armour.shield']);
  assert.deepEqual(resolveCategoryFilter('Any One-Handed Sword', poe1Dict), ['weapon.onesword']);
  assert.deepEqual(resolveCategoryFilter('Rapier', poe1Dict), ['weapon.rapier']);
  assert.deepEqual(resolveCategoryFilter('Rune Dagger', poe1Dict), ['weapon.runedagger']);
});
