// Pure extractor pairing EN and TW entries from /api/trade2/data/filters & stats.

export const UI_LABEL_OVERRIDES = {
  Listed: '上架時間',
  'Price with Note': '標價',
  'Reload Time': '重新裝填時間'
};

export function buildStatsDictionary(
  enStatsGroups,
  twStatsGroups,
  baseStats = {},
  fallbackMap = null
) {
  const twById = new Map();
  const twBySuffix = new Map();

  for (const g of twStatsGroups || []) {
    for (const e of g.entries || []) {
      if (!e.id || !e.text) continue;
      twById.set(e.id, e);
      const dot = e.id.indexOf('.');
      if (dot > 0) {
        const suffix = e.id.slice(dot + 1);
        if (!twBySuffix.has(suffix) || e.id.startsWith('explicit.')) {
          twBySuffix.set(suffix, e.text);
        }
      }
    }
  }

  const stats = { ...baseStats };
  for (const g of enStatsGroups || []) {
    for (const e of g.entries || []) {
      if (!e.id || !e.text) continue;
      const dot = e.id.indexOf('.');
      const suffix = dot > 0 ? e.id.slice(dot + 1) : '';
      const twDirect = twById.get(e.id);
      const fallbackTw =
        fallbackMap &&
        (fallbackMap.byId?.get(e.id) ||
          (suffix ? fallbackMap.bySuffix?.get(suffix) : null) ||
          fallbackMap.byEn?.get(e.text.toLowerCase()));
      const twText = twDirect?.text || (suffix ? twBySuffix.get(suffix) : null) || fallbackTw;
      if (!twText) continue;

      const existing = stats[e.id];
      if (!existing) {
        stats[e.id] = {
          en: e.text,
          tw: twText,
          type: e.type || twDirect?.type || 'explicit'
        };
      } else if (existing.en !== e.text) {
        const alts = Array.isArray(existing.enAlts) ? existing.enAlts : [];
        if (!alts.includes(e.text)) {
          stats[e.id] = {
            ...existing,
            enAlts: [...alts, e.text]
          };
        }
      }
    }
  }

  return stats;
}

export function extractFilterUiPairs(enFiltersRaw, twFiltersRaw) {
  const pairs = {};
  const enGroups = new Map((enFiltersRaw?.result || []).map((g) => [g.id, g]));
  const twGroups = new Map((twFiltersRaw?.result || []).map((g) => [g.id, g]));

  for (const [gid, enGroup] of enGroups.entries()) {
    const twGroup = twGroups.get(gid);
    if (!twGroup) continue;

    if (enGroup.title && twGroup.title) {
      pairs[enGroup.title] = twGroup.title;
    }

    const enFields = new Map((enGroup.filters || []).map((f) => [f.id, f]));
    const twFields = new Map((twGroup.filters || []).map((f) => [f.id, f]));

    for (const [fid, enField] of enFields.entries()) {
      const twField = twFields.get(fid);
      if (!twField) continue;

      if (enField.text && twField.text) {
        pairs[enField.text] = twField.text;
      }

      if (enField.input?.placeholder && twField.input?.placeholder) {
        pairs[enField.input.placeholder] = twField.input.placeholder;
      }

      const enOptions = enField.option?.options || [];
      const twOptions = new Map(
        (twField.option?.options || []).map((o) => [String(o.id ?? ''), o.text])
      );
      for (const enOpt of enOptions) {
        const twText = twOptions.get(String(enOpt.id ?? ''));
        if (enOpt.text && twText) {
          pairs[enOpt.text] = twText;
        }
      }
    }
  }

  return pairs;
}

export function flattenTradeEntries(groups) {
  const map = new Map();
  for (const group of groups || []) {
    for (const entry of group.entries || []) {
      if (entry.id && entry.text) map.set(entry.id, entry);
    }
  }
  return map;
}

export function buildStaticDictionary(enGroups, twGroups, baseStatic = {}) {
  const twEntries = flattenTradeEntries(twGroups);
  const staticMap = { ...baseStatic };
  for (const [id, enEntry] of flattenTradeEntries(enGroups)) {
    const twEntry = twEntries.get(id);
    if (twEntry) staticMap[id] = { en: enEntry.text, tw: twEntry.text };
  }
  return staticMap;
}
