import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SETTINGS, normalizeDisplayMode, shouldBlockImeEnter, transformStatFuzzyInput } from '../src/core/protocol.js';
import {
  applyTemplate,
  buildBilingualSearchPayload,
  filterBilingualOptions,
  formatPlaceholder,
  formatSearchOptionLabel,
  normalizeFetchedEntry,
  normalizeMod,
  stripPoeMarkup,
  translateItemName,
  translateItemSearchLabel,
  translateListedTime,
  translateMod,
  translateStatSearchLabel,
  translateUiLabel
} from '../src/core/translator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'));
const fetchItems = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'));

test('stripPoeMarkup removes PoE2 bracket tags cleanly', () => {
  assert.equal(
    stripPoeMarkup('Adds 7 to 13 [Physical|Physical] Damage to [Attack|Attacks]'),
    'Adds 7 to 13 Physical Damage to Attacks'
  );
  assert.equal(stripPoeMarkup('[Gain] 32% of Damage as Extra [Fire] Damage'), 'Gain 32% of Damage as Extra Fire Damage');
});

test('applyTemplate substitutes single, multiple, and signed placeholders without double plus', () => {
  assert.equal(applyTemplate('+# 最大生命', ['+51']), '+51 最大生命');
  assert.equal(applyTemplate('+# 最大生命', ['-12']), '-12 最大生命');
  assert.equal(applyTemplate('+# 最大生命', ['51']), '+51 最大生命');
  assert.equal(applyTemplate('對攻擊附加 # 至 # 物理傷害', ['7', '13']), '對攻擊附加 7 至 13 物理傷害');
  // Never leaks raw # when values are insufficient
  assert.equal(applyTemplate('附加 # 至 # 物理傷害', ['7']), null);
});

test('translateMod handles static constant numbers like per 100 maximum Life correctly', () => {
  const miniDict = {
    stats: {
      'explicit.stat_999': {
        en: '#% increased Damage per 100 maximum Life',
        tw: '每 100 最大生命增加 #% 傷害'
      }
    }
  };
  const mod = normalizeMod({
    description: '4% increased Damage per 100 maximum Life',
    domain: 'explicit',
    hash: 'stat.explicit.stat_999'
  });
  const res = translateMod(mod, miniDict);
  assert.equal(res.matched, true);
  assert.equal(res.tw, '每 100 最大生命增加 4% 傷害');
});

test('translateMod falls back to plainEn on unknown stat ID without leaving #', () => {
  const mod = normalizeMod({
    description: '+99 to Unknown [Custom|Mechanic]',
    domain: 'explicit',
    hash: 'stat.explicit.stat_unknown_id'
  });
  const res = translateMod(mod, dict);
  assert.equal(res.matched, false);
  assert.equal(res.tw, '+99 to Unknown Mechanic');
});

test('translateMod processes all real PoE2 fixture items without exceptions or raw # leakage', () => {
  assert.ok(fetchItems.result.length > 0);
  let totalMods = 0;
  let translatedMods = 0;

  for (const entry of fetchItems.result) {
    const norm = normalizeFetchedEntry(entry);
    assert.ok(norm);
    for (const mods of Object.values(norm.modsByDomain)) {
      for (const mod of mods) {
        totalMods++;
        const out = translateMod(mod, dict);
        assert.ok(out.tw.length > 0);
        assert.equal(out.tw.includes('#'), false, `Raw # leaked in ${out.statId}: ${out.tw}`);
        if (out.matched) translatedMods++;
      }
    }
  }
  assert.ok(totalMods > 0);
  assert.ok(translatedMods > 0);
});

test('translateItemName resolves known entries', () => {
  const firstItem = fetchItems.result[0].item;
  const itemRes = translateItemName(firstItem.name, firstItem.baseType, dict);
  assert.equal(itemRes.baseType, firstItem.baseType);
});

test('DEFAULT_SETTINGS defaults to zh and normalizeDisplayMode maps legacy bilingual/unknown values to zh', () => {
  assert.equal(DEFAULT_SETTINGS.displayMode, 'zh');
  assert.equal(normalizeDisplayMode('en'), 'en');
  assert.equal(normalizeDisplayMode('zh'), 'zh');
  assert.equal(normalizeDisplayMode('bilingual'), 'zh');
  assert.equal(normalizeDisplayMode(undefined), 'zh');
});

test('translateMod flips increased/reduced polarity correctly and never inverts meaning', () => {
  const reducedMod = normalizeMod({
    description: '30% reduced [Attributes|Attribute] Requirements',
    domain: 'explicit',
    hash: 'stat.explicit.stat_3639275092'
  });
  const res = translateMod(reducedMod, dict);
  assert.equal(res.matched, true);
  assert.equal(res.tw, '減少30%能力值需求');

  // If TW template lacks polarity word to flip safely, fall back to English
  const unsafeDict = {
    stats: {
      'explicit.stat_unsafe': {
        en: '#% increased Light Radius',
        tw: '照亮範圍 #% 強化'
      }
    }
  };
  const unsafeMod = normalizeMod({
    description: '10% reduced Light Radius',
    domain: 'explicit',
    hash: 'stat.explicit.stat_unsafe'
  });
  const unsafeRes = translateMod(unsafeMod, unsafeDict);
  assert.equal(unsafeRes.matched, false);
  assert.equal(unsafeRes.tw, '10% reduced Light Radius');
});

test('translateUiLabel resolves stat filter templates cleanly', () => {
  const lifeTw = translateUiLabel('+# to maximum Life', dict);
  assert.equal(lifeTw, '+#最大生命');
});

test('translateUiLabel resolves all official filters, options, placeholders, and case variants', () => {
  const requiredCases = [
    ['Type Filters', '類別過濾'],
    ['Item Category', '道具分類'],
    ['Item Rarity', '物品稀有度'],
    ['Item Level', '物品等級'],
    ['Item Quality', '道具品質'],
    ['Equipment Filters', '裝備篩選器'],
    ['Requirements', '物品需求'],
    ['Endgame Filters', '終局篩選器'],
    ['Miscellaneous', '其它'],
    ['Trade Filters', '交易過濾'],
    ['Seller Account', '賣家帳號'],
    ['Enter account name...', '輸入帳號名稱...'],
    ['Collapse Listings by Account', '透過帳號摺疊名單'],
    ['Listed', '上架時間'],
    ['Sale Type', '販售型式'],
    ['Gold Fee', '金幣手續費'],
    ['Buyout Price', '直購價'],
    ['ANY', '任何'],
    ['No', '否'],
    ['ANY TIME', '任何時間'],
    ['BUYOUT OR FIXED PRICE', '直購價或定價'],
    ['Price with Note', '標價'],
    ['Exalted Orb Equivalent', '等同崇高石'],
    ['Search Items...', '搜尋物品名稱或關鍵字...'],
    ['min', '最小'],
    ['max', '最大'],
    ['Divine Orb', '神聖石']
  ];

  for (const [en, expectedTw] of requiredCases) {
    assert.equal(translateUiLabel(en, dict), expectedTw, `Mismatch for "${en}"`);
  }

  assert.equal(formatPlaceholder('min', '最小'), '最小');
  assert.equal(formatPlaceholder('Search Items...', '搜尋物品名稱或關鍵字...'), '搜尋物品名稱或關鍵字...');
  assert.equal(formatPlaceholder('Search Items...', '搜尋物品名稱或關鍵字...', 'zh'), '搜尋物品名稱或關鍵字...');
  assert.equal(formatPlaceholder('Search Items...', '搜尋物品名稱或關鍵字...', 'en'), 'Search Items...');
});

test('translateUiLabel covers Load More, Ignore Player, and card footer stats', () => {
  const extraCases = [
    ['Load More', '載入更多'],
    ['Ignore Player', '封鎖玩家'],
    ['Evasion', '閃避'],
    ['Ward', '結界'],
    ['Base Percentile', '基礎百分位'],
    ['pDPS', '物理秒傷'],
    ['eDPS', '元素秒傷']
  ];
  for (const [en, expectedTw] of extraCases) {
    assert.equal(translateUiLabel(en, dict), expectedTw, `Mismatch for "${en}"`);
  }
});

test('translateMod handles PoE2 Bonded rune prefix and league UI entries exist', () => {
  const bondedMod = normalizeMod({
    description: 'Bonded: +40 to maximum Life',
    domain: 'rune',
    hash: 'stat.rune.stat_3299347043'
  });
  const miniDict = {
    stats: {
      'rune.stat_3299347043': dict.stats['explicit.stat_3299347043']
    }
  };
  const res = translateMod(bondedMod, miniDict);
  assert.equal(res.matched, true);
  assert.equal(res.tw, '已繫結：+40最大生命');

  assert.ok(translateUiLabel('PoE2 - Conquerors of Wraeclast', dict));
  assert.equal(translateUiLabel('Asking Price:', dict), '直購價：');
  assert.equal(translateUiLabel('Exact Price:', dict), '定價：');
  assert.equal(translateUiLabel('Price with Note:', dict), '標價：');
  assert.equal(translateUiLabel('No Price Set', dict), '無定價');
  assert.equal(translateUiLabel('Activate Live Search', dict), '開啟即時監控');
});

test('translateListedTime translates relative listing timestamps cleanly', () => {
  assert.equal(translateListedTime('listed 45 minutes ago'), '45 分鐘前上架');
  assert.equal(translateListedTime('listed 1 hour ago'), '1 小時前上架');
  assert.equal(translateListedTime('listed an hour ago'), '1 小時前上架');
  assert.equal(translateListedTime('listed a few seconds ago'), '幾秒前上架');
  assert.equal(translateListedTime('listed 2 days ago'), '2 天前上架');
  assert.equal(translateListedTime('just some text'), null);
});

test('multi-line Abyss stats, duplicate-ID alts, and cross-domain stats resolve cleanly', () => {
  assert.equal(
    translateUiLabel('Adds Abysses to a Map # use remaining', dict),
    '在地圖內加入一個深淵\n剩餘#次使用次數'
  );
  assert.equal(
    translateUiLabel('# additional Rare Monsters are spawned from Abysses', dict),
    '地圖內的深淵生成#隻額外稀有怪物'
  );
  assert.ok(Object.keys(dict.stats).length > 9300);
  assert.equal(translateUiLabel('Arcane Archery', dict), '秘能箭術');
  assert.ok(
    translateUiLabel('#% of Damage Taken Recouped as Life, Mana and Energy Shield', dict)
  );
});

test('transformStatFuzzyInput prepends ~ only when needed and clears cleanly on backspace', () => {
  assert.equal(transformStatFuzzyInput('max mana', 'insertText'), '~max mana');
  assert.equal(transformStatFuzzyInput('~max mana', 'insertText'), null);
  assert.equal(transformStatFuzzyInput('~', 'deleteContentBackward'), '');
  assert.equal(transformStatFuzzyInput('"max mana', 'insertText'), null);
  assert.equal(transformStatFuzzyInput('最大魔力', 'insertText'), null);
  assert.equal(transformStatFuzzyInput('', 'deleteContentBackward'), null);
});

test('filterBilingualOptions supports Chinese, English, mixed multi-keyword, domain prefix, exact quote, and item search', () => {
  const searchIndex = buildBilingualSearchPayload(dict);
  const sampleStats = [
    { id: 'explicit.stat_1050105434', type: 'explicit', text: '+# to maximum Mana' },
    { id: 'explicit.stat_2748665614', type: 'explicit', text: '#% increased maximum Mana' },
    { id: 'explicit.stat_3299347043', type: 'explicit', text: '+# to maximum Life' },
    { id: 'explicit.stat_3372524247', type: 'explicit', text: '+#% to Fire Resistance' },
    { id: 'implicit.stat_2369421690', type: 'implicit', text: 'Adds Abysses to a Map \n# use remaining' },
    { id: 'pseudo.pseudo_total_cold_resistance', type: 'pseudo', text: '+#% total to Cold Resistance' }
  ];
  const getEn = (o) => o.text;

  // Chinese multi-keyword
  const zhMana = filterBilingualOptions(sampleStats, '最大 魔力', getEn, searchIndex);
  assert.deepEqual(zhMana.map((o) => o.id), ['explicit.stat_1050105434', 'explicit.stat_2748665614']);

  // Chinese domain + keyword
  const zhAbyss = filterBilingualOptions(sampleStats, '固定 深淵', getEn, searchIndex);
  assert.deepEqual(zhAbyss.map((o) => o.id), ['implicit.stat_2369421690']);

  // Chinese contiguous phrase comes first
  const zhLife = filterBilingualOptions(sampleStats, '最大生命', getEn, searchIndex);
  assert.equal(zhLife[0].id, 'explicit.stat_3299347043');

  // English multi-keyword without ~
  const enMana = filterBilingualOptions(sampleStats, 'max mana', getEn, searchIndex);
  assert.deepEqual(enMana.map((o) => o.id), ['explicit.stat_1050105434', 'explicit.stat_2748665614']);

  // English with ~
  const enFire = filterBilingualOptions(sampleStats, '~fire res', getEn, searchIndex);
  assert.equal(enFire[0].id, 'explicit.stat_3372524247');

  // Mixed Chinese + English
  const mixed = filterBilingualOptions(sampleStats, '最大 mana', getEn, searchIndex);
  assert.deepEqual(mixed.map((o) => o.id), ['explicit.stat_1050105434', 'explicit.stat_2748665614']);

  // Exact quote mode
  assert.equal(filterBilingualOptions(sampleStats, '"max mana"', getEn, searchIndex).length, 0);
  const quotedZh = filterBilingualOptions(sampleStats, '"最大魔力"', getEn, searchIndex);
  assert.deepEqual(quotedZh.map((o) => o.id), ['explicit.stat_1050105434', 'explicit.stat_2748665614']);

  // Item search
  const items = [
    { name: '', type: 'Iron Ring', text: 'Iron Ring' },
    { name: 'Waveshaper', type: 'Tideseer Mantle', text: 'Waveshaper Tideseer Mantle' }
  ];
  assert.deepEqual(
    filterBilingualOptions(items, '鍛鐵 戒', getEn, searchIndex).map((o) => o.text),
    ['Iron Ring']
  );
  assert.deepEqual(
    filterBilingualOptions(items, '浪湧 披肩', getEn, searchIndex).map((o) => o.text),
    ['Waveshaper Tideseer Mantle']
  );
});

test('shouldBlockImeEnter guards IME Enter composition and macOS post-compositionend race without blocking normal Enter', () => {
  const idleState = { isComposing: false, lastCompositionEndAt: -Infinity };
  assert.equal(shouldBlockImeEnter({ key: 'Enter', isComposing: true }, idleState, 20), true);
  assert.equal(shouldBlockImeEnter({ key: 'Process', code: 'Enter', keyCode: 229 }, idleState, 20), true);
  assert.equal(
    shouldBlockImeEnter({ key: 'Enter', isComposing: false }, { isComposing: true, lastCompositionEndAt: 0 }, 20),
    true
  );
  // macOS Chrome race: compositionend fires just before committing Enter keydown
  assert.equal(
    shouldBlockImeEnter({ key: 'Enter', isComposing: false }, { isComposing: false, lastCompositionEndAt: 1000 }, 1040),
    true
  );
  // Deliberate second Enter after composition window still selects normally
  assert.equal(
    shouldBlockImeEnter({ key: 'Enter', isComposing: false }, { isComposing: false, lastCompositionEndAt: 1000 }, 1150),
    false
  );
  // Fresh page state with normal Enter
  assert.equal(shouldBlockImeEnter({ key: 'Enter', isComposing: false }, idleState, 20), false);
  // Non-Enter keys are never blocked
  assert.equal(shouldBlockImeEnter({ key: 'ArrowDown', isComposing: true }, idleState, 20), false);
});

test('PoE1 dictionary translates real Trade1 fixture mods across explicit, crafted, fractured, utility, veiled, and crucible domains with zero # leakage', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));
  const poe1Items = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe1-fetch-items.json'), 'utf8'));
  assert.ok(Object.keys(poe1Dict.stats).length > 18000);
  assert.equal(translateUiLabel('Map Filters', poe1Dict), '地圖篩選');
  assert.equal(translateUiLabel('Standard', poe1Dict), '標準模式');
  assert.equal(translateUiLabel('Hardcore', poe1Dict), '專家模式');

  let total = 0;
  let matched = 0;
  const seenDomains = new Set();
  for (const entry of poe1Items.result) {
    const norm = normalizeFetchedEntry(entry);
    for (const [dom, list] of Object.entries(norm.modsByDomain)) {
      seenDomains.add(dom);
      for (const mod of list) {
        total++;
        const out = translateMod(mod, poe1Dict);
        assert.equal(out.tw.includes('#'), false, `Raw # leaked in PoE1 ${dom} ${out.statId}: ${out.tw}`);
        if (out.matched) matched++;
      }
    }
  }
  assert.ok(seenDomains.has('utility'), 'utilityMods must be normalized');
  assert.ok(seenDomains.has('veiled'), 'veiledMods must be normalized');
  assert.ok(seenDomains.has('crucible'), 'crucibleMods must be normalized');
  assert.ok(matched / total >= 0.9, `Expected >=90% translation on PoE1 fixture, got ${matched}/${total}`);
});

test('translateItemSearchLabel handles PoE2 and PoE1 direct, compound unique, and parenthetical items', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));

  assert.equal(translateItemSearchLabel('Iron Ring', dict), '鍛鐵戒指');
  assert.equal(translateItemSearchLabel('The Wanderer Leather Vest', dict), '漂泊旅者 皮革背心');
  assert.equal(translateItemSearchLabel('The Wanderer Runemastered Leather Vest', dict), '漂泊旅者 符煉皮革背心');
  assert.equal(translateItemSearchLabel('Midnight Braid Rawhide Belt (Legacy)', dict), '午夜護鏈 生皮腰帶 (舊版)');

  assert.equal(translateItemSearchLabel('Auxium Chain Belt (Legacy)', poe1Dict), '奧術之符 扣鏈腰帶 (舊版)');
  assert.equal(translateItemSearchLabel('Vaal Arc (Arc of Surging)', poe1Dict), '瓦爾．電弧 (電弧．波動)');
  assert.equal(translateItemSearchLabel('Blighted Map (Strand)', poe1Dict), '凋落的 地圖 (致命岩灘)');

  assert.equal(translateItemSearchLabel('Custom Search', dict), null);
  assert.equal(translateItemSearchLabel('Instant Buyout Only', dict), null);
  assert.equal(translateItemSearchLabel('No elements found. Consider changing the search query.', dict), null);

  assert.equal(translateUiLabel('The Wanderer Leather Vest', dict), '漂泊旅者 皮革背心');
});

test('formatSearchOptionLabel formats bilingual labels, normalizes whitespace, and handles edge cases', () => {
  assert.equal(formatSearchOptionLabel('鍛鐵戒指', 'Iron Ring'), '鍛鐵戒指 (Iron Ring)');
  assert.equal(formatSearchOptionLabel('  漂泊旅者 皮革背心  ', 'The   Wanderer\n  Leather Vest'), '漂泊旅者 皮革背心 (The Wanderer Leather Vest)');
  assert.equal(formatSearchOptionLabel('Iron Ring', 'iron ring'), 'Iron Ring');
  assert.equal(formatSearchOptionLabel('鍛鐵戒指', ''), '鍛鐵戒指');
  assert.equal(formatSearchOptionLabel('   ', 'Iron Ring'), '');
  assert.equal(formatSearchOptionLabel(null, 'Iron Ring'), '');
});

test('translateStatSearchLabel resolves PoE2 and PoE1 stats and returns null for non-stat labels', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));

  assert.equal(translateStatSearchLabel('+#% total to Cold Resistance', dict), '+#% 冰冷抗性');
  assert.equal(translateStatSearchLabel('+# to maximum Life', dict), '+#最大生命');
  assert.equal(
    translateStatSearchLabel('Adds Abysses to a Map # use remaining', dict),
    '在地圖內加入一個深淵\n剩餘#次使用次數'
  );

  assert.equal(translateStatSearchLabel('+#% total to Cold Resistance', poe1Dict), '+#% 冰冷抗性');
  assert.equal(translateStatSearchLabel('+# to maximum Life', poe1Dict), '+# 最大生命');

  for (const label of [
    'No elements found. Consider changing the search query.',
    'Any',
    'Rare',
    'Iron Ring',
    'Explicit'
  ]) {
    assert.equal(translateStatSearchLabel(label, dict), null, `Expected null for "${label}"`);
  }
});
