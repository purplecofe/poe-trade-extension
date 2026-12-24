// Pure translation and bilingual stat search logic (zero DOM or Chrome API dependencies).

const MOD_DOMAINS = [
  'implicitMods',
  'explicitMods',
  'enchantMods',
  'fracturedMods',
  'runeMods',
  'desecratedMods',
  'craftedMods',
  'pseudoMods',
  'utilityMods',
  'veiledMods',
  'scourgeMods',
  'crucibleMods',
  'mutatedMods',
  'imbuedMods'
];

const enRegexCache = new Map();
const uiIndexCache = new WeakMap();
const itemIndexCache = new WeakMap();
const statLabelIndexCache = new WeakMap();
const statTemplateIndexCache = new WeakMap();

const POLARITY_PAIRS = [
  ['increased', 'reduced', '增加', '減少'],
  ['more', 'less', '更多', '更少']
];

export function stripPoeMarkup(text) {
  if (typeof text !== 'string') return '';
  // Convert [Key|Display] -> Display and [Display] -> Display
  return text.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
}

export function extractNumbers(plainText) {
  if (typeof plainText !== 'string') return [];
  const matches = plainText.match(/[+-]?\d+(?:\.\d+)?/g);
  return matches ? matches : [];
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileEnTemplateRegex(enTemplate) {
  let cached = enRegexCache.get(enTemplate);
  if (cached) return cached;

  // Replace optional sign + # placeholder with capture group; keep regex flexible for line breaks.
  const escaped = escapeRegex(enTemplate)
    .replace(/\\\+#/g, '([+-]?\\d+(?:\\.\\d+)?)')
    .replace(/#/g, '([+-]?\\d+(?:\\.\\d+)?)')
    .replace(/\s+/g, '\\s+');

  cached = new RegExp(`^${escaped}$`, 'i');
  enRegexCache.set(enTemplate, cached);
  return cached;
}

export function applyTemplate(twTemplate, values) {
  if (typeof twTemplate !== 'string' || !twTemplate) return null;
  const placeholderCount = (twTemplate.match(/#/g) || []).length;
  if (placeholderCount === 0) return twTemplate;
  if (!Array.isArray(values) || values.length < placeholderCount) return null;

  let idx = 0;
  const result = twTemplate.replace(/(\+)?#/g, (_, plusPrefix) => {
    const raw = String(values[idx++]);
    if (plusPrefix) {
      if (raw.startsWith('+') || raw.startsWith('-')) return raw;
      return `+${raw}`;
    }
    return raw;
  });

  return result.includes('#') ? null : result;
}

export function normalizeMod(rawMod) {
  const isObject = rawMod && typeof rawMod === 'object';
  const description = isObject ? rawMod.description : String(rawMod ?? '');
  const hash = isObject && typeof rawMod.hash === 'string' ? rawMod.hash : '';
  const out = {
    statId: hash.startsWith('stat.') ? hash.slice(5) : hash,
    plainEn: stripPoeMarkup(description).trim()
  };
  if (isObject && typeof rawMod.domain === 'string' && rawMod.domain) {
    out.domain = rawMod.domain;
  }
  if (isObject && rawMod.flags && typeof rawMod.flags === 'object') {
    out.flags = rawMod.flags;
  }
  return out;
}

export function normalizeFetchedEntry(entry) {
  if (!entry || typeof entry !== 'object' || !entry.item) return null;
  const item = entry.item;
  const extHashes = item.extended?.hashes || null;
  const modsByDomain = {};

  for (const field of MOD_DOMAINS) {
    const list = item[field];
    if (!Array.isArray(list) || list.length === 0) continue;
    const domain = field.replace(/Mods$/, '');
    const indexToStatId = new Map();
    const domainHashes = extHashes && Array.isArray(extHashes[domain]) ? extHashes[domain] : null;
    if (domainHashes) {
      for (const pair of domainHashes) {
        if (!Array.isArray(pair) || typeof pair[0] !== 'string' || !Array.isArray(pair[1])) continue;
        for (const idx of pair[1]) {
          if (typeof idx === 'number' && !indexToStatId.has(idx)) {
            indexToStatId.set(idx, pair[0]);
          }
        }
      }
    }
    modsByDomain[domain] = list.map((m, idx) => {
      const mod = normalizeMod(m);
      if (!mod.statId && indexToStatId.has(idx)) {
        mod.statId = indexToStatId.get(idx);
      }
      return mod;
    });
  }

  return {
    id: entry.id,
    name: item.name || '',
    baseType: item.baseType || item.typeLine || '',
    price: entry.listing?.price || null,
    modsByDomain
  };
}

function tryMatchWithPolarity(enTemplate, twTemplate, plainEn) {
  for (const [enPos, enNeg, twPos, twNeg] of POLARITY_PAIRS) {
    for (const [enFrom, enTo, twFrom, twTo] of [
      [enPos, enNeg, twPos, twNeg],
      [enNeg, enPos, twNeg, twPos]
    ]) {
      const fromRe = new RegExp(`\\b${enFrom}\\b`, 'i');
      const toRe = new RegExp(`\\b${enTo}\\b`, 'i');
      if (!fromRe.test(enTemplate) || !toRe.test(plainEn)) continue;
      if (!twTemplate.includes(twFrom)) return { matched: false, polarityConflict: true };

      const match = compileEnTemplateRegex(enTemplate.replace(fromRe, enTo)).exec(plainEn);
      if (!match) return { matched: false, polarityConflict: true };
      return {
        matched: true,
        values: match.slice(1),
        twTemplate: twTemplate.replace(twFrom, twTo)
      };
    }
  }
  return { matched: false, polarityConflict: false };
}

function buildStatTemplateIndex(dict) {
  if (!dict?.stats) return null;
  const cached = statTemplateIndexCache.get(dict);
  if (cached && cached.statsRef === dict.stats) return cached.index;

  const exact = new Map();
  const byPattern = new Map();
  const addTemplate = (statId, enRaw, entry) => {
    const key = normalizeLookupKey(enRaw);
    if (!key) return;
    if (!key.includes('#')) {
      if (!exact.has(key)) exact.set(key, { statId, entry });
      return;
    }
    const patternKey = key.replace(/[+-]?#/g, '#');
    if (!byPattern.has(patternKey)) byPattern.set(patternKey, { statId, entry });
  };

  for (const [statId, entry] of Object.entries(dict.stats)) {
    if (!entry?.tw) continue;
    addTemplate(statId, entry.en, entry);
    if (Array.isArray(entry.enAlts)) {
      for (const alt of entry.enAlts) addTemplate(statId, alt, entry);
    }
  }

  const index = { exact, byPattern };
  statTemplateIndexCache.set(dict, { statsRef: dict.stats, index });
  return index;
}

function lookupHashlessModStat(plainEn, dict) {
  const index = buildStatTemplateIndex(dict);
  if (!index || !plainEn) return null;
  const lower = normalizeLookupKey(plainEn);
  const exactHit = index.exact.get(lower);
  if (exactHit) return exactHit;

  const patternKey = lower.replace(/[+-]?\d+(?:\.\d+)?/g, '#');
  const patternHit = index.byPattern.get(patternKey);
  if (patternHit) return patternHit;
  // Also try flipping increased/reduced or more/less polarity
  for (const [enPos, enNeg] of POLARITY_PAIRS) {
    for (const [from, to] of [
      [enPos, enNeg],
      [enNeg, enPos]
    ]) {
      const re = new RegExp(`\\b${from}\\b`, 'i');
      if (re.test(patternKey)) {
        const flippedHit = index.byPattern.get(patternKey.replace(re, to));
        if (flippedHit) return flippedHit;
      }
    }
  }
  return null;
}

export function translateMod(mod, dict) {
  const plainEn = mod?.plainEn || '';
  let statId = mod?.statId || '';

  // Handle PoE2 bonded rune mods ("Bonded: +40 to maximum Life")
  const bondedPrefix = /^Bonded:\s*/i;
  if (bondedPrefix.test(plainEn)) {
    const innerRes = translateMod({ ...mod, plainEn: plainEn.replace(bondedPrefix, '') }, dict);
    if (innerRes.matched) {
      return { statId, en: plainEn, tw: `已繫結：${innerRes.tw}`, matched: true };
    }
    return { statId, en: plainEn, tw: plainEn, matched: false };
  }

  let statEntry = statId && dict?.stats ? dict.stats[statId] : null;

  // Fallback for hashless mods (e.g. PoE1 crucibleMods / utilityMods / imbued)
  if (plainEn && !statId) {
    const fallback = lookupHashlessModStat(plainEn, dict);
    if (fallback) {
      statId = fallback.statId;
      statEntry = fallback.entry;
    } else {
      const uiTw = translateUiLabel(plainEn, dict);
      if (uiTw && !uiTw.includes('#')) {
        return { statId, en: plainEn, tw: uiTw, matched: true };
      }
    }
  }

  if (!statEntry || !statEntry.tw) {
    return { statId, en: plainEn, tw: plainEn, matched: false };
  }

  let twTemplate = stripPoeMarkup(statEntry.tw);
  if (!twTemplate.includes('#')) {
    return { statId, en: plainEn, tw: twTemplate, matched: true };
  }

  const enTemplate = stripPoeMarkup(statEntry.en || '');
  let values = null;
  let polarityConflict = false;

  if (enTemplate.includes('#')) {
    const match = compileEnTemplateRegex(enTemplate).exec(plainEn);
    if (match) {
      values = match.slice(1);
    } else {
      const flipped = tryMatchWithPolarity(enTemplate, twTemplate, plainEn);
      if (flipped.matched) {
        values = flipped.values;
        twTemplate = flipped.twTemplate;
      } else {
        polarityConflict = flipped.polarityConflict;
      }
    }
  }

  if (!values && !polarityConflict) {
    const extracted = extractNumbers(plainEn);
    const twPlaceholders = (twTemplate.match(/#/g) || []).length;
    if (extracted.length === twPlaceholders) {
      values = extracted;
    }
  }

  const rendered = values ? applyTemplate(twTemplate, values) : null;
  if (!rendered) {
    return { statId, en: plainEn, tw: plainEn, matched: false };
  }

  return { statId, en: plainEn, tw: rendered, matched: true };
}

export function translateItemName(name, baseType, dict) {
  const items = dict?.items || {};
  const twName = name && items[name] ? items[name] : null;
  const twBase = baseType && items[baseType] ? items[baseType] : null;
  return {
    name: name || '',
    baseType: baseType || '',
    twName,
    twBase
  };
}

function normalizeLookupKey(text) {
  if (typeof text !== 'string') return '';
  return stripPoeMarkup(text).replace(/\s+/g, ' ').trim().toLowerCase();
}

export function buildUiLookupIndex(dict) {
  if (!dict || typeof dict !== 'object') return new Map();
  const cached = uiIndexCache.get(dict);
  if (cached) return cached;

  const index = new Map();
  const add = (en, tw) => {
    const key = normalizeLookupKey(en);
    if (key && typeof tw === 'string' && tw && !index.has(key)) {
      index.set(key, tw);
    }
  };

  for (const [en, tw] of Object.entries(dict.ui || {})) {
    add(en, tw);
  }
  for (const entry of Object.values(dict.static || {})) {
    if (entry?.en && entry?.tw) add(entry.en, entry.tw);
  }
  for (const entry of Object.values(dict.stats || {})) {
    if (!entry?.tw) continue;
    const twClean = stripPoeMarkup(entry.tw);
    if (entry.en) add(entry.en, twClean);
    if (Array.isArray(entry.enAlts)) {
      for (const alt of entry.enAlts) {
        add(alt, twClean);
      }
    }
  }
  for (const [en, tw] of Object.entries(dict.items || {})) {
    add(en, tw);
  }

  uiIndexCache.set(dict, index);
  return index;
}

function buildItemLookupIndex(dict) {
  if (!dict || typeof dict !== 'object') return new Map();
  const cached = itemIndexCache.get(dict);
  if (cached && cached.itemsRef === dict.items && cached.staticRef === dict.static) {
    return cached.index;
  }

  const index = new Map();
  const add = (en, tw) => {
    const key = normalizeLookupKey(en);
    if (key && typeof tw === 'string' && tw.trim() && !index.has(key)) {
      index.set(key, tw);
    }
  };

  for (const [en, tw] of Object.entries(dict.items || {})) {
    add(en, tw);
  }
  for (const entry of Object.values(dict.static || {})) {
    if (entry?.en && entry?.tw) add(entry.en, entry.tw);
  }

  itemIndexCache.set(dict, { itemsRef: dict.items, staticRef: dict.static, index });
  return index;
}

function buildStatLookupIndex(dict) {
  if (!dict || typeof dict !== 'object') return new Map();
  const cached = statLabelIndexCache.get(dict);
  if (cached && cached.statsRef === dict.stats) return cached.index;

  const index = new Map();
  const add = (en, tw) => {
    const key = normalizeLookupKey(en);
    if (key && typeof tw === 'string' && tw.trim() && !index.has(key)) {
      index.set(key, tw);
    }
  };

  for (const entry of Object.values(dict.stats || {})) {
    if (!entry?.tw) continue;
    const twClean = stripPoeMarkup(entry.tw);
    if (entry.en) add(entry.en, twClean);
    if (Array.isArray(entry.enAlts)) {
      for (const alt of entry.enAlts) add(alt, twClean);
    }
  }

  statLabelIndexCache.set(dict, { statsRef: dict.stats, index });
  return index;
}

export function translateStatSearchLabel(text, dict) {
  if (typeof text !== 'string' || !dict) return null;
  const key = normalizeLookupKey(text);
  if (!key) return null;
  const index = buildStatLookupIndex(dict);
  if (index.has(key)) return index.get(key);
  if (key.startsWith('+#')) {
    const unsigned = index.get(key.slice(1));
    if (unsigned) return unsigned.startsWith('#') ? `+${unsigned}` : unsigned;
  }
  return null;
}

export function translateItemSearchLabel(text, dict) {
  if (typeof text !== 'string' || !dict) return null;
  const rawKey = normalizeLookupKey(text);
  if (!rawKey) return null;
  const index = buildItemLookupIndex(dict);
  if (index.has(rawKey)) return index.get(rawKey);

  const parenMatch = /^(.+?)\s+\(([^()]+)\)$/.exec(rawKey);
  let baseKey = rawKey;
  let suffixTw = '';
  if (parenMatch) {
    const candidateBase = parenMatch[1].trim();
    const inner = parenMatch[2].trim();
    if (inner === 'legacy') {
      baseKey = candidateBase;
      suffixTw = ' (舊版)';
    } else {
      const innerTw = index.get(inner) || index.get(`${inner} map`);
      if (innerTw) {
        baseKey = candidateBase;
        suffixTw = ` (${innerTw})`;
      }
    }
    if (suffixTw && index.has(baseKey)) {
      return `${index.get(baseKey)}${suffixTw}`;
    }
  }

  const words = baseKey.split(' ');
  for (let i = 1; i < words.length; i++) {
    const twLeft = index.get(words.slice(0, i).join(' '));
    const twRight = index.get(words.slice(i).join(' '));
    if (twLeft && twRight) {
      return `${twLeft} ${twRight}${suffixTw}`;
    }
  }

  return null;
}

export function formatSearchOptionLabel(tw, rawEn) {
  if (typeof tw !== 'string') return '';
  const cleanTw = tw.trim();
  if (!cleanTw) return '';
  const cleanEn = typeof rawEn === 'string' ? rawEn.replace(/\s+/g, ' ').trim() : '';
  if (!cleanEn || cleanTw.toLowerCase() === cleanEn.toLowerCase()) return cleanTw;
  return `${cleanTw} (${cleanEn})`;
}

export function translateUiLabel(text, dict) {
  if (typeof text !== 'string' || !dict) return null;
  const key = normalizeLookupKey(text);
  if (!key) return null;
  const index = buildUiLookupIndex(dict);
  if (index.has(key)) return index.get(key);
  if (key.startsWith('+#')) {
    const unsigned = index.get(key.slice(1));
    if (unsigned) return unsigned.startsWith('#') ? `+${unsigned}` : unsigned;
  }
  return translateItemSearchLabel(text, dict);
}

const LISTED_TIME_UNITS = {
  second: '秒',
  minute: '分鐘',
  hour: '小時',
  day: '天',
  week: '週',
  month: '個月',
  year: '年'
};

export function translateListedTime(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (/^listed\s+a\s+few\s+seconds?\s+ago$/i.test(trimmed)) return '幾秒前上架';
  if (/^listed\s+just\s+now$/i.test(trimmed)) return '剛剛上架';
  const match = /^listed\s+(a|an|\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i.exec(trimmed);
  if (!match) return null;
  const count = /^(a|an)$/i.test(match[1]) ? '1' : match[1];
  const unit = LISTED_TIME_UNITS[match[2].toLowerCase()];
  return unit ? `${count} ${unit}前上架` : null;
}

export function formatPlaceholder(origPlaceholder, tw, displayMode = 'zh') {
  if (!tw || displayMode === 'en') return origPlaceholder || '';
  return tw;
}

const DOMAIN_ZH_LABELS = {
  pseudo: '偽屬性',
  implicit: '固定',
  explicit: '外顯',
  rune: '符文',
  fractured: '破裂',
  crafted: '工藝',
  enchant: '附魔',
  desecrated: '褻瀆',
  augment: '增幅',
  sanctum: '聖所',
  skill: '技能',
  veiled: '隱匿',
  scourge: '天災',
  crucible: '熔爐',
  utility: '效用',
  mutated: '異變',
  imbued: '灌注',
  mercenary: '傭兵',
  delve: '掘獄',
  ultimatum: '最後通牒'
};

export function buildBilingualSearchPayload(dict) {
  if (!dict || typeof dict !== 'object') return { statsById: {}, enToTw: {} };
  const statsById = {};
  for (const [id, entry] of Object.entries(dict.stats || {})) {
    if (entry?.tw) {
      statsById[id] = normalizeLookupKey(entry.tw);
    }
  }
  const index = buildUiLookupIndex(dict);
  const enToTw = {};
  for (const [enKey, tw] of index.entries()) {
    if (enKey && tw) {
      enToTw[enKey] = String(tw).replace(/\s+/g, ' ').trim().toLowerCase();
    }
  }
  return { statsById, enToTw };
}

export function filterBilingualOptions(
  options,
  rawSearch,
  getEnLabel,
  searchIndex,
  sortFunc = null
) {
  if (!Array.isArray(options)) return options;
  const q = String(rawSearch || '').toLowerCase().trim();
  if (!q) return options;

  const isExactQuote = q.startsWith('"');
  const exactStr = isExactQuote ? q.replace(/^"+|"+$/g, '').trim() : '';
  const clean = isExactQuote ? '' : (q.startsWith('~') ? q.slice(1).trim() : q);
  if (!isExactQuote && !clean) return options;
  const tokens = clean ? clean.split(/\s+/).filter(Boolean) : [];

  const contiguous = [];
  const scattered = [];

  for (const opt of options) {
    if (!opt || (typeof opt !== 'object' && typeof opt !== 'string')) continue;
    const rawEn = typeof getEnLabel === 'function' ? getEnLabel(opt) : opt?.text ?? opt;
    const enNorm = normalizeLookupKey(String(rawEn || ''));

    const twParts = [];
    if (opt && typeof opt === 'object') {
      if (opt.id && searchIndex?.statsById?.[opt.id]) {
        twParts.push(searchIndex.statsById[opt.id]);
      }
      if (opt.name) {
        const twName = searchIndex?.enToTw?.[String(opt.name).toLowerCase().trim()];
        if (twName) twParts.push(twName);
      }
      if (opt.type) {
        const typeKey = String(opt.type).toLowerCase().trim();
        if (DOMAIN_ZH_LABELS[typeKey]) twParts.push(DOMAIN_ZH_LABELS[typeKey]);
        const twType = searchIndex?.enToTw?.[typeKey];
        if (twType) twParts.push(twType);
      }
    }
    if (enNorm) {
      const twDirect =
        searchIndex?.enToTw?.[enNorm] ||
        (enNorm.startsWith('+#') ? searchIndex?.enToTw?.[enNorm.slice(1)] : null);
      if (twDirect) twParts.push(twDirect);
    }

    const twJoined = twParts.join(' ');
    if (isExactQuote) {
      if (!exactStr || enNorm.includes(exactStr) || twJoined.includes(exactStr)) {
        contiguous.push(opt);
      }
      continue;
    }

    const haystack = `${enNorm} ${twJoined}`;
    if (!tokens.every((token) => haystack.includes(token))) continue;

    if (enNorm.includes(clean) || twJoined.includes(clean)) {
      contiguous.push(opt);
    } else {
      scattered.push(opt);
    }
  }

  const combined = [...contiguous, ...scattered];
  return typeof sortFunc === 'function' ? combined.sort(sortFunc) : combined;
}
