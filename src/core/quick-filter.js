export const QUICK_FILTER_MODES = Object.freeze({
  and: Object.freeze({
    mode: 'and',
    groupType: 'and',
    symbol: '+',
    buttonLabel: '加入篩選（AND）',
    addedLabel: '已加入 AND 篩選',
    duplicateLabel: '已在 AND 篩選中'
  }),
  not: Object.freeze({
    mode: 'not',
    groupType: 'not',
    symbol: '−',
    buttonLabel: '排除詞綴（NOT）',
    addedLabel: '已加入 NOT 排除',
    duplicateLabel: '已在 NOT 排除中'
  })
});

export function normalizeQuickFilterMode(mode) {
  return mode === 'and' || mode === 'not' ? mode : null;
}

export function findOptionEntry(availableOptions, statId) {
  if (!Array.isArray(availableOptions) || typeof statId !== 'string' || !statId) return null;
  for (const item of availableOptions) {
    if (!item || typeof item !== 'object') continue;
    if (Array.isArray(item.entries)) {
      for (const entry of item.entries) {
        if (entry && entry.id === statId) return entry;
      }
    } else if (item.id === statId) {
      return item;
    }
  }
  return null;
}

export function findActiveGroupIndex(groups, targetType) {
  if (!Array.isArray(groups) || !targetType) return -1;
  return groups.findIndex((g) => g && !g.disabled && g.type === targetType);
}

export function groupHasActiveStat(group, statId) {
  if (!group || !Array.isArray(group.filters) || !statId) return false;
  return group.filters.some((f) => f && !f.disabled && f.id === statId);
}

export function hasActiveStatInGroups(groups, targetType, statId) {
  if (!Array.isArray(groups) || !targetType || !statId) return false;
  return groups.some(
    (g) => g && !g.disabled && g.type === targetType && groupHasActiveStat(g, statId)
  );
}

function hasMutation(store, name) {
  return !store?._mutations || Object.prototype.hasOwnProperty.call(store._mutations, name);
}

function findTargetGroupVm(groups, mode) {
  return groups.find((g) => g && g.group?.type === mode && !g.group?.disabled) || null;
}

function isStoreFallbackAvailable(store) {
  return Boolean(
    store &&
      typeof store.commit === 'function' &&
      Array.isArray(store.state?.persistent?.stats)
  );
}

export async function applyQuickFilter({ statId, mode, findVms, getStore, nextTick } = {}) {
  const normalizedMode = normalizeQuickFilterMode(mode);
  const normalizedStatId = typeof statId === 'string' ? statId.trim() : '';
  if (!normalizedMode || !normalizedStatId) {
    return { status: 'error', error: '無效的篩選條件' };
  }

  const store = typeof getStore === 'function' ? getStore() : null;
  let vms = typeof findVms === 'function' ? findVms() : { panel: null, groups: [] };
  const waitNextTick = typeof nextTick === 'function' ? nextTick : async () => {};

  if (Array.isArray(vms?.groups) && vms.groups.length > 0) {
    const groupWithOptions = vms.groups.find(
      (g) => Array.isArray(g?.availableOptions) && g.availableOptions.length > 0
    );
    let entry;
    if (groupWithOptions) {
      entry = findOptionEntry(groupWithOptions.availableOptions, normalizedStatId);
      if (!entry) {
        return { status: 'unavailable', error: '官方篩選清單不支援此詞綴' };
      }
    } else {
      entry = { id: normalizedStatId };
    }

    const isDuplicate = Array.isArray(store?.state?.persistent?.stats)
      ? hasActiveStatInGroups(store.state.persistent.stats, normalizedMode, normalizedStatId)
      : vms.groups.some(
          (g) =>
            g &&
            g.group?.type === normalizedMode &&
            !g.group?.disabled &&
            groupHasActiveStat({ filters: g.filters || g.group?.filters }, normalizedStatId)
        );
    if (isDuplicate) {
      return { status: 'duplicate' };
    }

    let target = findTargetGroupVm(vms.groups, normalizedMode);
    if (!target) {
      if (vms.panel && typeof vms.panel.selectStatGroup === 'function') {
        vms.panel.selectStatGroup({ type: normalizedMode });
        await waitNextTick();
        vms = typeof findVms === 'function' ? findVms() : { panel: null, groups: [] };
        target = Array.isArray(vms?.groups) ? findTargetGroupVm(vms.groups, normalizedMode) : null;
      } else if (
        store &&
        typeof store.commit === 'function' &&
        hasMutation(store, 'pushStatGroup')
      ) {
        store.commit('pushStatGroup', { type: normalizedMode, filters: [] });
        await waitNextTick();
        vms = typeof findVms === 'function' ? findVms() : { panel: null, groups: [] };
        target = Array.isArray(vms?.groups) ? findTargetGroupVm(vms.groups, normalizedMode) : null;
      }
    }

    if (target) {
      target.selectFilter(entry);
      return { status: 'added' };
    }

    if (!isStoreFallbackAvailable(store)) {
      return {
        status: 'error',
        error: normalizedMode === 'not' ? '無法建立 NOT 排除群組' : '找不到 AND 篩選群組'
      };
    }
  }

  if (isStoreFallbackAvailable(store)) {
    if (!hasMutation(store, 'setStatFilter')) {
      return { status: 'error', error: '市集篩選介面不相容' };
    }
    if (hasActiveStatInGroups(store.state.persistent.stats, normalizedMode, normalizedStatId)) {
      return { status: 'duplicate' };
    }

    let groupIdx = findActiveGroupIndex(store.state.persistent.stats, normalizedMode);
    if (groupIdx < 0) {
      if (!hasMutation(store, 'pushStatGroup')) {
        return { status: 'error', error: '無法建立篩選群組' };
      }
      store.commit('pushStatGroup', { type: normalizedMode, filters: [] });
      groupIdx = findActiveGroupIndex(store.state.persistent.stats, normalizedMode);
      if (groupIdx < 0) {
        return { status: 'error', error: '建立篩選群組失敗' };
      }
    }

    store.commit('setStatFilter', { group: groupIdx, value: { id: normalizedStatId } });
    return { status: 'added' };
  }

  return { status: 'error', error: '找不到市集篩選面板，請確認頁面已載入完成' };
}

function truncateLabel(label) {
  if (typeof label !== 'string') return '';
  const trimmed = label.trim();
  if (trimmed.length <= 36) return trimmed;
  return `${trimmed.slice(0, 35)}…`;
}

export function formatQuickFilterFeedback({ status, mode, label, error } = {}) {
  const modeInfo = QUICK_FILTER_MODES[normalizeQuickFilterMode(mode)];
  const shortLabel = truncateLabel(label);
  const suffix = shortLabel ? `：${shortLabel}` : '';

  if (status === 'added') {
    return {
      text: `${modeInfo ? modeInfo.addedLabel : '已加入篩選'}${suffix}`,
      tone: 'ok'
    };
  }
  if (status === 'duplicate') {
    return {
      text: `${modeInfo ? modeInfo.duplicateLabel : '已在篩選中'}${suffix}`,
      tone: 'warn'
    };
  }
  if (status === 'unavailable') {
    return {
      text: error || '官方篩選清單不支援此詞綴',
      tone: 'warn'
    };
  }
  return {
    text: error || '加入篩選失敗',
    tone: 'error'
  };
}
