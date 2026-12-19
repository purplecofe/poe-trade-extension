import { stripPoeMarkup } from './translator.js';

// Map RePoE mods_by_base class names to official Trade2 category option IDs.
export const CLASS_NAME_TO_TRADE2_CAT = {
  'One Hand Swords': 'weapon.onesword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  'Spears': 'weapon.spear',
  'Claws': 'weapon.claw',
  'Daggers': 'weapon.dagger',
  'Flails': 'weapon.flail',
  'Quarterstaves': 'weapon.warstaff',
  'Talismans': 'weapon.talisman',
  'Bows': 'weapon.bow',
  'Crossbows': 'weapon.crossbow',
  'Wands': 'weapon.wand',
  'Sceptres': 'weapon.sceptre',
  'Staves': 'weapon.staff',
  'Traps': 'weapon.trap',
  'Fishing Rods': 'weapon.rod',
  'Helmets': 'armour.helmet',
  'Body Armours': 'armour.chest',
  'Gloves': 'armour.gloves',
  'Boots': 'armour.boots',
  'Quivers': 'armour.quiver',
  'Tower Shields': 'armour.towershield',
  'Targes': 'armour.targe',
  'Crest Shields': 'armour.crestshield',
  'Foci': 'armour.focus',
  'Bucklers': 'armour.buckler',
  'Amulets': 'accessory.amulet',
  'Belts': 'accessory.belt',
  'Rings': 'accessory.ring',
  'Jewels': 'jewel',
  'Life Flasks': 'flask.life',
  'Mana Flasks': 'flask.mana',
  'Charms': 'flask.charm',
  'Waystones': 'map.waystone',
  'Tablet': 'map.tablet',
  'Relics': 'sanctum.relic'
};

// Map RePoE PoE1 mods_by_base class names to official Trade1 category option IDs.
export const CLASS_NAME_TO_TRADE1_CAT = {
  'One Hand Swords': 'weapon.onesword',
  'Thrusting One Hand Swords': 'weapon.rapier',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  'Sceptres': 'weapon.sceptre',
  'Claws': 'weapon.claw',
  'Daggers': 'weapon.dagger',
  'Rune Daggers': 'weapon.runedagger',
  'Staves': 'weapon.staff',
  'Warstaves': 'weapon.warstaff',
  'Bows': 'weapon.bow',
  'Wands': 'weapon.wand',
  'Fishing Rods': 'weapon.rod',
  'Helmets': 'armour.helmet',
  'Body Armours': 'armour.chest',
  'Gloves': 'armour.gloves',
  'Boots': 'armour.boots',
  'Shields': 'armour.shield',
  'Quivers': 'armour.quiver',
  'Amulets': 'accessory.amulet',
  'Belts': 'accessory.belt',
  'Rings': 'accessory.ring',
  'Jewels': 'jewel.base',
  'Abyss Jewels': 'jewel.abyss',
  'Life Flasks': 'flask',
  'Mana Flasks': 'flask',
  'Hybrid Flasks': 'flask',
  'Utility Flasks': 'flask',
  'Maps': 'map',
  'Tinctures': 'tincture'
};

export function getStatDivisor(statId) {
  if (!statId) return 1;
  if (statId.endsWith('_per_minute') || statId.includes('_per_minute_')) return 60;
  if (
    statId.endsWith('_permyriad') ||
    statId === 'local_critical_strike_chance' ||
    statId === 'additional_base_critical_strike_chance'
  ) {
    return 100;
  }
  if (statId.endsWith('_ms') || statId.includes('_ms_')) return 1000;
  if (statId === 'dodge_roll_base_travel_distance') return 10;
  return 1;
}

export function normalizeStatTextKey(text) {
  return stripPoeMarkup(text)
    .replace(/\+#/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeModTextForMatch(text) {
  return stripPoeMarkup(text)
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*-\s*-?\d+(?:\.\d+)?\s*\)/g, '#')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/\+#/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isDualMaxPairStat(statId) {
  return (
    statId.includes('maximum_added_') ||
    statId === 'thorns_maximum_base_physical_damage' ||
    statId.endsWith('_maximum_base_physical_damage')
  );
}

function buildEe2StatMap(ndjsonText, tradeExplicitIds) {
  const byGameStatId = new Map();
  for (const line of String(ndjsonText || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      continue;
    }
    const entries = Array.isArray(obj.stats) ? obj.stats : [obj];
    for (const e of entries) {
      if (!e?.id) continue;
      const expIds = (e.trade?.ids?.explicit || []).filter((id) => tradeExplicitIds.has(id));
      if (expIds.length === 0) continue;
      if (!byGameStatId.has(e.id)) {
        byGameStatId.set(e.id, {
          tradeId: expIds[0],
          better: e.better ?? 1
        });
      }
    }
  }
  return byGameStatId;
}

function roundStatNumber(value) {
  return Number(value.toFixed(2));
}

function indexExplicitStats(enStatsRaw) {
  const explicitEntries = (enStatsRaw?.result || []).find((g) => g.id === 'explicit')?.entries || [];
  const tradeExplicitIds = new Set(explicitEntries.map((e) => e.id));
  const tradeExplicitByNormText = new Map();
  for (const e of explicitEntries) {
    const norm = normalizeStatTextKey(e.text);
    if (!tradeExplicitByNormText.has(norm)) tradeExplicitByNormText.set(norm, e);
  }
  return { tradeExplicitIds, tradeExplicitByNormText };
}

// pureRaw: Map<tradeId, Map<category, mods[]>> -> the compact `tiers` format both games' dictionaries store.
function encodeTiers(pureRaw, enFiltersRaw) {
  // Encode into Layout A2 (profile-deduped compact tuples: [t, min, max, ilvl, genFlag]).
  const profiles = [];
  const profileMap = new Map();
  const stats = {};
  const usedCategories = new Set();

  for (const [tradeId, byCat] of pureRaw.entries()) {
    const catOut = {};
    for (const [cat, list] of byCat.entries()) {
      const dedup = Array.from(new Map(list.map((x) => [x.modId, x])).values());
      dedup.sort((a, b) => {
        if (b.ilvl !== a.ilvl) return b.ilvl - a.ilvl;
        const scoreA = a.better >= 0 ? (a.min + a.max) / 2 : -(a.min + a.max) / 2;
        const scoreB = b.better >= 0 ? (b.min + b.max) / 2 : -(b.min + b.max) / 2;
        return scoreB - scoreA;
      });
      const counters = { P: 0, S: 0 };
      const tuples = dedup.map((item) => {
        counters[item.gen] = (counters[item.gen] || 0) + 1;
        return [counters[item.gen], item.min, item.max, item.ilvl, item.gen === 'P' ? 0 : 1];
      });
      const key = JSON.stringify(tuples);
      let pIdx = profileMap.get(key);
      if (pIdx === undefined) {
        pIdx = profiles.length;
        profileMap.set(key, pIdx);
        profiles.push(tuples);
      }
      catOut[cat] = pIdx;
      usedCategories.add(cat);
    }
    stats[tradeId] = catOut;
  }

  const categories = {};
  const typeGroup = (enFiltersRaw?.result || []).find((g) => g.id === 'type_filters');
  const catFilter = (typeGroup?.filters || []).find((f) => f.id === 'category');
  for (const opt of catFilter?.option?.options || []) {
    if (opt?.id && opt?.text && usedCategories.has(opt.id)) {
      categories[opt.text] = opt.id;
    }
  }

  return { categories, profiles, stats };
}

export function buildTiersData({
  mods,
  modsByBase,
  baseItems,
  ee2StatsText,
  enStatsRaw,
  enFiltersRaw
}) {
  const { tradeExplicitIds, tradeExplicitByNormText } = indexExplicitStats(enStatsRaw);

  const byGameStatId = buildEe2StatMap(ee2StatsText, tradeExplicitIds);

  // Collect spawnable mod objects per Trade2 category from mods_by_base (excluding not_for_sale / unreleased bases).
  const catMods = new Map();
  for (const [clsName, tagSets] of Object.entries(modsByBase || {})) {
    const tradeCat = CLASS_NAME_TO_TRADE2_CAT[clsName];
    if (!tradeCat) continue;
    if (!catMods.has(tradeCat)) catMods.set(tradeCat, new Map());
    const catMap = catMods.get(tradeCat);

    for (const [tagKey, info] of Object.entries(tagSets || {})) {
      if (tagKey.includes('not_for_sale')) continue;
      const hasReleasedBase = (info.bases || []).some(
        (bPath) => baseItems?.[bPath]?.release_state === 'released'
      );
      if (!hasReleasedBase) continue;

      for (const gen of ['prefix', 'suffix']) {
        for (const modGroup of Object.values(info.mods?.[gen] || {})) {
          for (const modId of Object.keys(modGroup)) {
            if (!catMap.has(modId) && mods?.[modId]) {
              catMap.set(modId, mods[modId]);
            }
          }
        }
      }
    }
  }

  // Keep pure explicit mods only (single Trade2 stat per mod, collapsing min/max damage pairs).
  const pureRaw = new Map();
  for (const [cat, modMap] of catMods.entries()) {
    for (const [modId, mod] of modMap.entries()) {
      const stats = mod.stats || [];
      if (stats.length === 0) continue;

      const resolved = [];
      const seenTradeIds = new Set();
      let allMapped = true;

      for (const s of stats) {
        if (isDualMaxPairStat(s.id)) {
          const minId = s.id.replace('maximum_', 'minimum_');
          if (stats.some((x) => x.id === minId)) continue;
        }

        let mapped = byGameStatId.get(s.id);
        if (!mapped && stats.length === 1) {
          const tradeMatch = tradeExplicitByNormText.get(normalizeModTextForMatch(mod.text));
          if (tradeMatch) mapped = { tradeId: tradeMatch.id, better: 1 };
        }
        if (!mapped) {
          allMapped = false;
          continue;
        }

        const maxId = s.id.includes('minimum_') ? s.id.replace('minimum_', 'maximum_') : null;
        const maxStat = maxId ? stats.find((x) => x.id === maxId) : null;
        const div = getStatDivisor(s.id);
        const minVal = maxStat
          ? roundStatNumber((s.min + maxStat.min) / 2 / div)
          : roundStatNumber(Math.min(s.min, s.max) / div);
        const maxVal = maxStat
          ? roundStatNumber((s.max + maxStat.max) / 2 / div)
          : roundStatNumber(Math.max(s.min, s.max) / div);

        if (!seenTradeIds.has(mapped.tradeId)) {
          seenTradeIds.add(mapped.tradeId);
          resolved.push({
            tradeId: mapped.tradeId,
            better: mapped.better,
            min: minVal,
            max: maxVal
          });
        }
      }

      if (!allMapped || resolved.length !== 1) continue;
      const entry = resolved[0];
      if (!pureRaw.has(entry.tradeId)) pureRaw.set(entry.tradeId, new Map());
      const byCat = pureRaw.get(entry.tradeId);
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push({
        modId,
        gen: mod.generation_type === 'prefix' ? 'P' : 'S',
        ilvl: mod.required_level,
        min: entry.min,
        max: entry.max,
        better: entry.better
      });
    }
  }

  return encodeTiers(pureRaw, enFiltersRaw);
}

const POE1_EXCLUDED_TAG_RE = /not_for_sale|shaper|elder|crusader|eyrie|basilisk|adjudicator|influence/i;
const POE1_ALLOWED_MOD_DOMAINS = new Set(['item', 'flask', 'abyss_jewel', 'jewel', 'area', 'misc', 'tincture']);

// Sorted game stat ids joined by '|' -> Trade stat id.
function buildStatTranslationsMap(statTranslations, tradeExplicitIds) {
  const bySignature = new Map();
  for (const entry of statTranslations || []) {
    if (!Array.isArray(entry?.ids) || entry.ids.length === 0) continue;
    if (!Array.isArray(entry.trade_stats)) continue;
    const exp = entry.trade_stats.find((t) => t?.id && tradeExplicitIds.has(t.id));
    if (!exp) continue;
    const sig = [...entry.ids].sort().join('|');
    if (!bySignature.has(sig)) bySignature.set(sig, exp.id);
  }
  return bySignature;
}

export function buildPoe1TiersData({
  mods,
  modsByBase,
  baseItems,
  statTranslations,
  enStatsRaw,
  enFiltersRaw
}) {
  const { tradeExplicitIds, tradeExplicitByNormText } = indexExplicitStats(enStatsRaw);

  const bySignature = buildStatTranslationsMap(statTranslations, tradeExplicitIds);

  const catMods = new Map();
  for (const [clsName, tagSets] of Object.entries(modsByBase || {})) {
    const tradeCat = CLASS_NAME_TO_TRADE1_CAT[clsName];
    if (!tradeCat) continue;
    if (!catMods.has(tradeCat)) catMods.set(tradeCat, new Map());
    const catMap = catMods.get(tradeCat);

    for (const [tagKey, info] of Object.entries(tagSets || {})) {
      if (POE1_EXCLUDED_TAG_RE.test(tagKey)) continue;
      const hasReleasedBase = (info.bases || []).some(
        (bPath) => !baseItems?.[bPath]?.release_state || baseItems[bPath].release_state === 'released'
      );
      if (!hasReleasedBase) continue;

      for (const gen of ['prefix', 'suffix']) {
        for (const modGroup of Object.values(info.mods?.[gen] || {})) {
          for (const modId of Object.keys(modGroup)) {
            if (!catMap.has(modId) && mods?.[modId]) {
              const mod = mods[modId];
              if (mod.domain && !POE1_ALLOWED_MOD_DOMAINS.has(mod.domain)) continue;
              if (mod.generation_type !== 'prefix' && mod.generation_type !== 'suffix') continue;
              catMap.set(modId, mod);
            }
          }
        }
      }
    }
  }

  const pureRaw = new Map();
  for (const [cat, modMap] of catMods.entries()) {
    for (const [modId, mod] of modMap.entries()) {
      const stats = mod.stats || [];
      if (stats.length === 0) continue;

      // Try exact stat_translations signature match first (handles both 1-stat and 2-stat dual damage / hybrid pairs).
      const sig = stats.map((s) => s.id).sort().join('|');
      let tradeId = bySignature.get(sig);
      let primaryStat = null;
      let maxPairStat = null;

      if (stats.length === 2) {
        const minStat = stats.find((s) => s.id.includes('minimum_'));
        const maxStat = stats.find((s) => s.id.includes('maximum_'));
        if (
          minStat &&
          maxStat &&
          minStat !== maxStat &&
          minStat.id.replace('minimum_', 'maximum_') === maxStat.id
        ) {
          primaryStat = minStat;
          maxPairStat = maxStat;
        }
      } else if (stats.length === 1) {
        primaryStat = stats[0];
      }

      if (!primaryStat) continue;

      // Text fallback supports both 1-stat and 2-stat min/max range mods.
      if (!tradeId && mod.text) {
        tradeId = tradeExplicitByNormText.get(normalizeModTextForMatch(mod.text))?.id;
      }
      if (!tradeId) continue;

      const div = getStatDivisor(primaryStat.id);
      const minVal = maxPairStat
        ? roundStatNumber((primaryStat.min + maxPairStat.min) / 2 / div)
        : roundStatNumber(Math.min(primaryStat.min, primaryStat.max) / div);
      const maxVal = maxPairStat
        ? roundStatNumber((primaryStat.max + maxPairStat.max) / 2 / div)
        : roundStatNumber(Math.max(primaryStat.min, primaryStat.max) / div);

      if (!pureRaw.has(tradeId)) pureRaw.set(tradeId, new Map());
      const byCat = pureRaw.get(tradeId);
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push({
        modId,
        gen: mod.generation_type === 'prefix' ? 'P' : 'S',
        ilvl: mod.required_level,
        min: minVal,
        max: maxVal,
        better: 1
      });
    }
  }

  return encodeTiers(pureRaw, enFiltersRaw);
}

const ONE_HANDED_MELEE_CATS = [
  'weapon.claw',
  'weapon.dagger',
  'weapon.onesword',
  'weapon.oneaxe',
  'weapon.onemace',
  'weapon.spear',
  'weapon.flail'
];
const POE1_ONE_HANDED_MELEE_CATS = [
  'weapon.claw',
  'weapon.dagger',
  'weapon.runedagger',
  'weapon.onesword',
  'weapon.rapier',
  'weapon.oneaxe',
  'weapon.onemace'
];
const TWO_HANDED_MELEE_CATS = [
  'weapon.twosword',
  'weapon.twoaxe',
  'weapon.twomace',
  'weapon.warstaff',
  'weapon.talisman'
];
const POE1_TWO_HANDED_MELEE_CATS = [
  'weapon.twosword',
  'weapon.twoaxe',
  'weapon.twomace',
  'weapon.warstaff'
];
const RANGED_WEAPON_CATS = ['weapon.bow', 'weapon.crossbow'];
const CASTER_WEAPON_CATS = ['weapon.wand', 'weapon.sceptre', 'weapon.staff'];
const SHIELD_CATS = [
  'armour.towershield',
  'armour.targe',
  'armour.crestshield',
  'armour.buckler'
];
const JEWEL_CATS = ['jewel', 'jewel.base', 'jewel.abyss'];
const ACCESSORY_CATS = ['accessory.amulet', 'accessory.belt', 'accessory.ring'];
const ENDGAME_ITEM_CATS = ['map.waystone', 'map.tablet', 'sanctum.relic'];

const FOLD_GROUPS = [
  {
    cats: [...ONE_HANDED_MELEE_CATS, ...TWO_HANDED_MELEE_CATS],
    zh: '近戰武器',
    en: 'Melee Weapons'
  },
  {
    cats: [...POE1_ONE_HANDED_MELEE_CATS, ...POE1_TWO_HANDED_MELEE_CATS],
    zh: '近戰武器',
    en: 'Melee Weapons'
  },
  { cats: ONE_HANDED_MELEE_CATS, zh: '單手近戰', en: '1H Melee' },
  { cats: POE1_ONE_HANDED_MELEE_CATS, zh: '單手近戰', en: '1H Melee' },
  { cats: TWO_HANDED_MELEE_CATS, zh: '雙手近戰', en: '2H Melee' },
  { cats: POE1_TWO_HANDED_MELEE_CATS, zh: '雙手近戰', en: '2H Melee' },
  { cats: SHIELD_CATS, zh: '盾牌', en: 'Shields' },
  { cats: CASTER_WEAPON_CATS, zh: '法術武器', en: 'Caster Weapons' },
  { cats: ACCESSORY_CATS, zh: '飾品', en: 'Accessories' }
];

const textIndexCache = new WeakMap();
const categoryMetaCache = new WeakMap();

function getTierTextIndex(dict) {
  if (!dict?.tiers?.stats || !dict?.stats) return null;
  let cached = textIndexCache.get(dict);
  if (cached && cached.tiersRef === dict.tiers && cached.statsRef === dict.stats) {
    return cached.index;
  }
  const index = new Map();
  for (const statId of Object.keys(dict.tiers.stats)) {
    const entry = dict.stats[statId];
    if (!entry) continue;
    const keys = [entry.en, ...(Array.isArray(entry.enAlts) ? entry.enAlts : [])]
      .map(normalizeStatTextKey)
      .filter(Boolean);
    for (const k of keys) {
      if (!index.has(k)) index.set(k, []);
      const list = index.get(k);
      if (!list.includes(statId)) list.push(statId);
    }
  }
  textIndexCache.set(dict, { tiersRef: dict.tiers, statsRef: dict.stats, index });
  return index;
}

function getCategoryMeta(dict) {
  if (!dict?.tiers?.categories) return null;
  const cached = categoryMetaCache.get(dict);
  if (cached && cached.tiersRef === dict.tiers) return cached;

  const byId = new Map();
  const validIds = new Set();
  const byPrefix = {
    'weapon.': [],
    'armour.': [],
    'accessory.': [],
    'flask.': []
  };
  let order = 0;
  for (const [en, id] of Object.entries(dict.tiers.categories)) {
    if (!id) continue;
    validIds.add(id);
    if (!byId.has(id)) {
      byId.set(id, { en, order: order++ });
    }
    for (const prefix of Object.keys(byPrefix)) {
      if (id.startsWith(prefix)) byPrefix[prefix].push(id);
    }
  }

  const filterValid = (list) => list.filter((id) => validIds.has(id));
  const aggregateMap = new Map([
    ['any weapon', byPrefix['weapon.']],
    ['any one-handed melee weapon', filterValid([...new Set([...ONE_HANDED_MELEE_CATS, ...POE1_ONE_HANDED_MELEE_CATS])])],
    ['any two-handed melee weapon', filterValid([...new Set([...TWO_HANDED_MELEE_CATS, ...POE1_TWO_HANDED_MELEE_CATS])])],
    ['any one-handed sword', filterValid(['weapon.onesword', 'weapon.rapier'])],
    ['any dagger', filterValid(['weapon.dagger', 'weapon.runedagger'])],
    ['any staff', filterValid(['weapon.staff', 'weapon.warstaff'])],
    ['any ranged weapon', filterValid(RANGED_WEAPON_CATS)],
    ['any caster weapon', filterValid(CASTER_WEAPON_CATS)],
    ['any armour', byPrefix['armour.']],
    ['any shield', filterValid(['armour.shield', ...SHIELD_CATS])],
    ['any accessory', byPrefix['accessory.']],
    ['any jewel', filterValid(JEWEL_CATS)],
    ['any flask', byPrefix['flask.'].length ? byPrefix['flask.'] : filterValid(['flask'])],
    ['any endgame item', filterValid(ENDGAME_ITEM_CATS)]
  ]);

  const meta = { tiersRef: dict.tiers, byId, aggregateMap };
  categoryMetaCache.set(dict, meta);
  return meta;
}

export function resolveCategoryId(enCategoryLabel, dict) {
  if (!enCategoryLabel || !dict?.tiers?.categories) return null;
  const trimmed = String(enCategoryLabel).trim();
  if (dict.tiers.categories[trimmed]) return dict.tiers.categories[trimmed];
  const lower = trimmed.toLowerCase();
  for (const [label, id] of Object.entries(dict.tiers.categories)) {
    if (label.toLowerCase() === lower) return id;
  }
  return null;
}

// Category IDs that group several item classes; dict.tiers.categories only lists classes that have tiers.
const CATEGORY_GROUP_LABELS = {
  weapon: '武器',
  'weapon.onemelee': '單手近戰武器',
  'weapon.twomelee': '雙手近戰武器',
  'weapon.ranged': '遠程武器',
  'weapon.caster': '法術武器',
  armour: '防具',
  'armour.shield': '盾牌',
  accessory: '飾品',
  gem: '寶石',
  jewel: '珠寶',
  flask: '藥劑',
  map: '終局物品',
  'map.waystone': '換界石',
  currency: '通貨'
};

// Label for a category ID such as "armour.boots"; unknown IDs fall back to their parent group, then ''.
export function getCategoryLabel(catId, dict) {
  if (typeof catId !== 'string') return '';
  if (CATEGORY_GROUP_LABELS[catId]) return CATEGORY_GROUP_LABELS[catId];
  const en = getCategoryMeta(dict)?.byId.get(catId)?.en;
  if (en) return dict.ui?.[en] || en;
  return CATEGORY_GROUP_LABELS[catId.split('.')[0]] || '';
}

export function resolveCategoryFilter(enCategoryLabel, dict) {
  if (!enCategoryLabel) return null;
  const trimmed = String(enCategoryLabel).trim();
  if (!trimmed || trimmed.toLowerCase() === 'any') return null;

  const singleId = resolveCategoryId(trimmed, dict);
  if (singleId) return [singleId];

  const meta = getCategoryMeta(dict);
  if (!meta) return null;
  const agg = meta.aggregateMap.get(trimmed.toLowerCase());
  if (agg) return agg.slice();
  return [];
}

function decodeTierTuples(pIdx, dict) {
  if (pIdx === undefined || !dict?.tiers?.profiles) return null;
  const tuples = dict.tiers.profiles[pIdx];
  if (!Array.isArray(tuples) || tuples.length === 0) return null;
  return tuples.map(([t, min, max, ilvl, genFlag]) => ({
    t,
    min,
    max,
    ilvl,
    gen: genFlag === 1 ? 'S' : 'P'
  }));
}

export function getTiersByStatId(statId, categoryId, dict) {
  if (!statId || !categoryId || !dict?.tiers?.stats) return null;
  const pIdx = dict.tiers.stats[statId]?.[categoryId];
  return decodeTierTuples(pIdx, dict);
}

export function lookupStatTiers(statText, categoryId, dict) {
  if (!statText || !categoryId) return null;
  const index = getTierTextIndex(dict);
  if (!index) return null;
  const candidates = index.get(normalizeStatTextKey(statText));
  if (!candidates || candidates.length === 0) return null;
  for (const statId of candidates) {
    const tiers = getTiersByStatId(statId, categoryId, dict);
    if (tiers) return { statId, tiers };
  }
  return null;
}

export function lookupStatTierGroups(statText, categoryFilter, dict) {
  if (!statText || (Array.isArray(categoryFilter) && categoryFilter.length === 0)) return null;
  const index = getTierTextIndex(dict);
  if (!index || !dict?.tiers?.stats) return null;

  const candidates = index.get(normalizeStatTextKey(statText));
  if (!candidates || candidates.length === 0) return null;

  const allowed =
    typeof categoryFilter === 'string'
      ? new Set([categoryFilter])
      : Array.isArray(categoryFilter)
        ? new Set(categoryFilter)
        : null;

  const meta = getCategoryMeta(dict);
  const orderOf = (catId) => meta?.byId.get(catId)?.order ?? Number.MAX_SAFE_INTEGER;
  const byProfile = new Map();

  for (const statId of candidates) {
    const catMap = dict.tiers.stats[statId];
    if (!catMap) continue;
    for (const [catId, pIdx] of Object.entries(catMap)) {
      if (allowed && !allowed.has(catId)) continue;
      let group = byProfile.get(pIdx);
      if (!group) {
        const tiers = decodeTierTuples(pIdx, dict);
        if (!tiers) continue;
        group = { statId, catId, pIdx, categories: new Set(), tiers };
        byProfile.set(pIdx, group);
      }
      group.categories.add(catId);
    }
  }

  if (byProfile.size === 0) return null;

  const groups = Array.from(byProfile.values()).map((group) => {
    const categories = Array.from(group.categories).sort((a, b) => orderOf(a) - orderOf(b));
    return {
      statId: group.statId,
      catId: categories[0],
      pIdx: group.pIdx,
      categories,
      tiers: group.tiers
    };
  });

  groups.sort((a, b) => orderOf(a.categories[0]) - orderOf(b.categories[0]));
  return { groups };
}

export function formatCategoryGroupLabel(catIds, dict, displayMode = 'zh') {
  if (!Array.isArray(catIds) || catIds.length === 0) return '';
  const meta = getCategoryMeta(dict);
  const orderOf = (catId) => meta?.byId.get(catId)?.order ?? Number.MAX_SAFE_INTEGER;
  const sorted = Array.from(new Set(catIds)).sort((a, b) => orderOf(a) - orderOf(b));
  const remaining = new Set(sorted);
  const isEn = displayMode === 'en';
  const labels = [];

  for (const fold of FOLD_GROUPS) {
    if (fold.cats.every((id) => remaining.has(id))) {
      for (const id of fold.cats) remaining.delete(id);
      labels.push(isEn ? fold.en : fold.zh);
    }
  }

  for (const catId of sorted) {
    if (!remaining.has(catId)) continue;
    const en = meta?.byId.get(catId)?.en || catId;
    labels.push(isEn ? en : dict?.ui?.[en] || en);
  }

  if (labels.length > 3) {
    const rest = labels.length - 3;
    const suffix = isEn ? ` +${rest}` : ` 等${labels.length}類`;
    return `${labels.slice(0, 3).join(' / ')}${suffix}`;
  }
  return labels.join(' / ');
}

function formatNum(n) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function formatTierOptionLabel(tier, hasBothGen = false) {
  const prefix = hasBothGen ? tier.gen : 'T';
  const range =
    tier.min === tier.max
      ? formatNum(tier.min)
      : `${formatNum(tier.min)}-${formatNum(tier.max)}`;
  return `${prefix}${tier.t} (${range})`;
}

export function getTierFilterUpdate(tier, fallbackSampleTier = null) {
  const refTier = tier || fallbackSampleTier;
  const isNegReduction = Boolean(refTier && refTier.max <= 0 && refTier.min < 0);
  const field = isNegReduction ? 'max' : 'min';
  if (!tier) return { field, value: '' };
  const bound = isNegReduction ? tier.max : tier.min;
  return { field, value: formatNum(bound) };
}
