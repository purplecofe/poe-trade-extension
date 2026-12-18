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

export function buildTiersData({
  mods,
  modsByBase,
  baseItems,
  ee2StatsText,
  enStatsRaw,
  enFiltersRaw
}) {
  const explicitEntries = (enStatsRaw?.result || []).find((g) => g.id === 'explicit')?.entries || [];
  const tradeExplicitIds = new Set(explicitEntries.map((e) => e.id));
  const tradeExplicitByNormText = new Map();
  for (const e of explicitEntries) {
    const norm = normalizeStatTextKey(e.text);
    if (!tradeExplicitByNormText.has(norm)) tradeExplicitByNormText.set(norm, e);
  }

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

const textIndexCache = new WeakMap();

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

export function getTiersByStatId(statId, categoryId, dict) {
  if (!statId || !categoryId || !dict?.tiers?.stats || !dict?.tiers?.profiles) return null;
  const pIdx = dict.tiers.stats[statId]?.[categoryId];
  if (pIdx === undefined) return null;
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
