// Query-based mod highlighter operating on canonical stat IDs, independent of UI language.

function extractBaseStatHash(statId) {
  if (typeof statId !== 'string') return '';
  const dotIdx = statId.indexOf('.');
  const raw = dotIdx >= 0 ? statId.slice(dotIdx + 1) : statId;
  const pipeIdx = raw.indexOf('|');
  return pipeIdx >= 0 ? raw.slice(0, pipeIdx) : raw;
}

export function extractActiveFilters(searchPayload) {
  const activeStatIds = new Set();
  const activeBaseIds = new Set();
  const weights = new Map();

  const statGroups = searchPayload?.query?.stats;
  if (!Array.isArray(statGroups)) {
    return { activeStatIds, activeBaseIds, weights };
  }

  for (const group of statGroups) {
    if (!group || group.disabled || group.type === 'not') continue;
    const filters = Array.isArray(group.filters) ? group.filters : [];

    for (const filter of filters) {
      if (!filter || filter.disabled || typeof filter.id !== 'string' || !filter.id) continue;
      activeStatIds.add(filter.id);
      const baseId = extractBaseStatHash(filter.id);
      if (baseId) activeBaseIds.add(baseId);

      const weight = filter.value?.weight;
      if (typeof weight === 'number' && Number.isFinite(weight)) {
        weights.set(filter.id, weight);
        if (baseId && !weights.has(baseId)) {
          weights.set(baseId, weight);
        }
      }
    }
  }

  return { activeStatIds, activeBaseIds, weights };
}

export function matchModToFilters(mod, activeFilters) {
  if (!mod || !activeFilters || activeFilters.activeStatIds.size === 0) {
    return { matched: false };
  }

  const statId = mod.statId || '';
  if (!statId) return { matched: false };

  if (activeFilters.activeStatIds.has(statId)) {
    const weight = activeFilters.weights.get(statId);
    return weight !== undefined ? { matched: true, weight } : { matched: true };
  }

  const baseId = extractBaseStatHash(statId);
  if (baseId && activeFilters.activeBaseIds.has(baseId)) {
    const weight = activeFilters.weights.get(baseId);
    return weight !== undefined ? { matched: true, weight } : { matched: true };
  }

  return { matched: false };
}
