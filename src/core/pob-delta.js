// Turns PoB engine output (base stats + per-slot stats) into structured comparison tables and button summaries.

const SLOT_LABELS = {
  'Weapon 1': '主手',
  'Weapon 2': '副手',
  'Weapon 1 Swap': '主手（第二組）',
  'Weapon 2 Swap': '副手（第二組）',
  Helmet: '頭盔',
  'Body Armour': '胸甲',
  Gloves: '手套',
  Boots: '鞋子',
  Amulet: '項鍊',
  'Ring 1': '左戒指',
  'Ring 2': '右戒指',
  'Ring 3': '第三戒指',
  Belt: '腰帶'
};

export function slotLabel(slot) {
  if (SLOT_LABELS[slot]) return SLOT_LABELS[slot];
  const flask = /^Flask (\d+)$/.exec(slot);
  if (flask) return `藥劑 ${flask[1]}`;
  const charm = /^Charm (\d+)$/.exec(slot);
  if (charm) return `護符 ${charm[1]}`;
  const jewel = /^Jewel (\d+)$/.exec(slot);
  if (jewel) return `珠寶槽 ${jewel[1]}`;
  const abyss = /^Abyssal Socket (\d+)$/.exec(slot);
  if (abyss) return `深淵槽 ${abyss[1]}`;
  return slot;
}

const ATTRIBUTES = [
  ['Str', '力量'],
  ['Dex', '敏捷'],
  ['Int', '智慧']
];
const RESISTS = [
  ['FireRes', '火焰'],
  ['ColdRes', '冰冷'],
  ['LightningRes', '閃電'],
  ['ChaosRes', '混沌']
];

export const STAT_GROUPS = ['攻擊面', '生存與承傷', '資源與回復', '防禦面', '抗性', '屬性與機動'];

export const POB_STAT_REGISTRY = [
  // 攻擊面
  { key: 'CombinedDPS', group: '攻擊面', label: '綜合 DPS', fmt: 'int', pct: true },
  { key: 'TotalDPS', group: '攻擊面', label: '擊中 DPS', fmt: 'int', pct: true },
  { key: 'TotalDotDPS', group: '攻擊面', label: '持續傷害 DPS', fmt: 'int', pct: true },
  { key: 'FullDPS', group: '攻擊面', label: '完整 DPS', fmt: 'int', pct: true, omitIfBothZero: true },
  { key: 'AverageDamage', group: '攻擊面', label: '單次平均傷害', fmt: 'int', pct: true },
  { key: 'Speed', group: '攻擊面', label: '攻擊 / 施放速度', fmt: 'dec2', pct: true },
  { key: 'CritChance', group: '攻擊面', label: '有效暴擊率', fmt: 'pctVal' },
  { key: 'CritMultiplier', group: '攻擊面', label: '暴擊傷害加成', fmt: 'multPct' },
  { key: 'HitChance', group: '攻擊面', label: '命中率', fmt: 'pctVal' },

  // 生存與承傷
  { key: 'TotalEHP', group: '生存與承傷', label: '有效生命（EHP）', fmt: 'int', pct: true },
  { key: 'PhysMaxHit', group: '生存與承傷', label: '物理最大承傷', fmt: 'int', pct: true },
  { key: 'EleMaxHit', group: '生存與承傷', label: '元素最大承傷', fmt: 'eleMaxHit', pct: true },
  { key: 'FireMaxHit', group: '生存與承傷', label: '火焰最大承傷', fmt: 'int', pct: true },
  { key: 'ColdMaxHit', group: '生存與承傷', label: '冰冷最大承傷', fmt: 'int', pct: true },
  { key: 'LightningMaxHit', group: '生存與承傷', label: '閃電最大承傷', fmt: 'int', pct: true },
  { key: 'ChaosMaxHit', group: '生存與承傷', label: '混沌最大承傷', fmt: 'int', pct: true },

  // 資源與回復
  { key: 'Life', group: '資源與回復', label: '最大生命', fmt: 'int', pct: true },
  { key: 'LifeRegen', group: '資源與回復', label: '生命回復 / 秒', fmt: 'dec1', pct: true },
  { key: 'LifeLeech', group: '資源與回復', label: '生命偷取 / 擊回', fmt: 'dec1', pct: true },
  { key: 'EnergyShield', group: '資源與回復', label: '能量護盾', fmt: 'int', pct: true, minBaseForPct: 20 },
  { key: 'ESRegen', group: '資源與回復', label: '護盾回復 / 秒', fmt: 'dec1', pct: true, minBaseForPct: 20 },
  { key: 'Mana', group: '資源與回復', label: '最大魔力', fmt: 'int', pct: true },
  { key: 'ManaUnreserved', group: '資源與回復', label: '未保留魔力', fmt: 'int', pct: false, omitIfBothZero: true },
  { key: 'ManaRegen', group: '資源與回復', label: '魔力回復 / 秒', fmt: 'dec1', pct: true },
  { key: 'Spirit', group: '資源與回復', label: '總精魂', fmt: 'int', pct: false, omitIfBothZero: true },
  { key: 'SpiritUnreserved', group: '資源與回復', label: '未保留精魂', fmt: 'int', pct: false, omitIfBothZero: true },
  { key: 'Ward', group: '資源與回復', label: '結界（Ward）', fmt: 'int', pct: true, minBaseForPct: 20 },

  // 防禦面
  { key: 'Armour', group: '防禦面', label: '護甲', fmt: 'int', pct: true, minBaseForPct: 20 },
  { key: 'PhysDR', group: '防禦面', label: '物理減傷', fmt: 'pctVal' },
  { key: 'Evasion', group: '防禦面', label: '閃避值', fmt: 'int', pct: true, minBaseForPct: 20 },
  { key: 'EvadeChance', group: '防禦面', label: '閃避率', fmt: 'evadePct' },
  { key: 'BlockChance', group: '防禦面', label: '格擋率', fmt: 'pctVal' },
  { key: 'SpellBlock', group: '防禦面', label: '法術格擋率', fmt: 'pctVal', omitIfBothZero: true },
  { key: 'SpellSuppression', group: '防禦面', label: '法術傷害壓制率', fmt: 'pctVal', omitIfBothZero: true },

  // 抗性
  { key: 'FireRes', group: '抗性', label: '火焰抗性', fmt: 'res', overCap: 'FireResOverCap' },
  { key: 'ColdRes', group: '抗性', label: '冰冷抗性', fmt: 'res', overCap: 'ColdResOverCap' },
  { key: 'LightningRes', group: '抗性', label: '閃電抗性', fmt: 'res', overCap: 'LightningResOverCap' },
  { key: 'ChaosRes', group: '抗性', label: '混沌抗性', fmt: 'res', overCap: 'ChaosResOverCap' },

  // 屬性與機動
  { key: 'Str', group: '屬性與機動', label: '力量', fmt: 'int', pct: false },
  { key: 'Dex', group: '屬性與機動', label: '敏捷', fmt: 'int', pct: false },
  { key: 'Int', group: '屬性與機動', label: '智慧', fmt: 'int', pct: false },
  { key: 'MoveSpeedMod', group: '屬性與機動', label: '移動速度加成', fmt: 'modPct' }
];

const MINUS = '−';

function ratio(next, base) {
  return base > 0 ? next / base - 1 : null;
}

export function formatPct(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const pct = value * 100;
  if (Math.abs(pct) < 0.05) return '±0%';
  const abs = Math.abs(pct);
  const text = abs < 10 ? abs.toFixed(1) : String(Math.round(abs));
  return `${pct > 0 ? '+' : MINUS}${text}%`;
}

export function formatSigned(value, decimals = 0, suffix = '') {
  if (value === null || value === undefined || !Number.isFinite(value)) return `—`;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  if (Math.abs(rounded) < 0.5 / factor) return `±0${suffix}`;
  const absText = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${rounded > 0 ? '+' : MINUS}${absText}${suffix}`;
}

function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

// 'up' | 'down' | 'flat', for colouring a change.
export function trend(value) {
  if (value === null || value === undefined || !Number.isFinite(value) || Math.abs(value) < 0.0005) return 'flat';
  return value > 0 ? 'up' : 'down';
}

function elementsEqual(stats) {
  const f = stats.FireMaxHit ?? 0;
  const c = stats.ColdMaxHit ?? 0;
  const l = stats.LightningMaxHit ?? 0;
  return Math.abs(f - c) < 0.5 && Math.abs(c - l) < 0.5;
}

function pickPrimaryDpsKey(base) {
  if ((base.CombinedDPS || 0) > 0) return 'CombinedDPS';
  if ((base.TotalDPS || 0) > 0) return 'TotalDPS';
  if ((base.TotalDotDPS || 0) > 0) return 'TotalDotDPS';
  return 'CombinedDPS';
}

function readEvadeChance(stats) {
  return (stats.EvadeChance || 0) > 0 ? stats.EvadeChance : (stats.MeleeEvadeChance || 0);
}

function buildStatRow(def, base, next) {
  if (def.key === 'EleMaxHit') {
    const bVal = base.FireMaxHit ?? 0;
    const nVal = next.FireMaxHit ?? 0;
    return formatScalarRow(def, bVal, nVal);
  }
  if (def.fmt === 'evadePct') {
    const bVal = readEvadeChance(base);
    const nVal = readEvadeChance(next);
    return formatPctPointRow(def, bVal, nVal);
  }

  const bRaw = base[def.key] ?? 0;
  const nRaw = next[def.key] ?? 0;
  if (def.omitIfBothZero && Math.abs(bRaw) < 0.5 && Math.abs(nRaw) < 0.5) return null;

  if (def.fmt === 'res') {
    const bOver = base[def.overCap] ?? 0;
    const nOver = next[def.overCap] ?? 0;
    const bTotal = bRaw + bOver;
    const nTotal = nRaw + nOver;
    const capDelta = nRaw - bRaw;
    const totalDelta = nTotal - bTotal;
    const curText = bOver > 0 ? `${Math.round(bRaw)}% (+${Math.round(bOver)})` : `${Math.round(bRaw)}%`;
    const nextText = nOver > 0 ? `${Math.round(nRaw)}% (+${Math.round(nOver)})` : `${Math.round(nRaw)}%`;

    let diffText = '±0%';
    if (Math.round(capDelta) !== 0) {
      diffText = formatSigned(capDelta, 0, '%');
      if (Math.round(totalDelta) !== Math.round(capDelta)) {
        diffText += ` (總 ${formatSigned(totalDelta, 0, '%')})`;
      }
    } else if (Math.round(totalDelta) !== 0) {
      diffText = `${formatSigned(totalDelta, 0, '%')} 超上限`;
    }

    const changed = Math.round(capDelta) !== 0 || Math.round(totalDelta) !== 0;
    const trendSignal = Math.round(capDelta) !== 0 ? capDelta : totalDelta;
    return {
      key: def.key,
      group: def.group,
      label: def.label,
      curText,
      nextText,
      diffText,
      trend: trend(trendSignal),
      changed,
      capDrop: capDelta < -0.5,
      rawDelta: totalDelta
    };
  }

  if (def.fmt === 'modPct') {
    // PoB stores EffectiveMovementSpeedMod as a multiplier around 1.0 (e.g. 1.647 -> +64.7%).
    // Fallback gracefully if a test fixture provides 0.
    const bPct = bRaw ? (bRaw - 1) * 100 : 0;
    const nPct = nRaw ? (nRaw - 1) * 100 : 0;
    const dPct = nPct - bPct;
    return {
      key: def.key,
      group: def.group,
      label: def.label,
      curText: bPct >= 0 ? `+${formatNumber(bPct, 1)}%` : `${MINUS}${formatNumber(Math.abs(bPct), 1)}%`,
      nextText: nPct >= 0 ? `+${formatNumber(nPct, 1)}%` : `${MINUS}${formatNumber(Math.abs(nPct), 1)}%`,
      diffText: formatSigned(dPct, 1, '%'),
      trend: trend(dPct),
      changed: Math.abs(dPct) >= 0.05,
      capDrop: false,
      rawDelta: dPct
    };
  }

  if (def.fmt === 'multPct') {
    const bPct = bRaw * 100;
    const nPct = nRaw * 100;
    const dPct = nPct - bPct;
    return {
      key: def.key,
      group: def.group,
      label: def.label,
      curText: `${formatNumber(bPct, 0)}%`,
      nextText: `${formatNumber(nPct, 0)}%`,
      diffText: formatSigned(dPct, 0, '%'),
      trend: trend(dPct),
      changed: Math.abs(dPct) >= 0.5,
      capDrop: false,
      rawDelta: dPct
    };
  }

  if (def.fmt === 'pctVal') {
    return formatPctPointRow(def, bRaw, nRaw);
  }

  return formatScalarRow(def, bRaw, nRaw);
}

function formatPctPointRow(def, bRaw, nRaw) {
  const delta = nRaw - bRaw;
  const decimals = Math.abs(bRaw % 1) > 0.05 || Math.abs(nRaw % 1) > 0.05 ? 1 : 0;
  return {
    key: def.key,
    group: def.group,
    label: def.label,
    curText: `${formatNumber(bRaw, decimals)}%`,
    nextText: `${formatNumber(nRaw, decimals)}%`,
    diffText: formatSigned(delta, decimals, '%'),
    trend: trend(delta),
    changed: Math.abs(delta) >= 0.05,
    capDrop: false,
    rawDelta: delta
  };
}

function formatScalarRow(def, bRaw, nRaw) {
  const decimals = def.fmt === 'dec2' ? 2 : def.fmt === 'dec1' ? 1 : 0;
  const delta = nRaw - bRaw;
  const minBase = def.minBaseForPct ?? 0;
  let pctStr = null;
  if (def.pct && bRaw > 0 && bRaw >= minBase) {
    const rel = ratio(nRaw, bRaw);
    // Suppress extreme relative percentages (>999%, e.g. 9 -> 478 showing +5211%) that distort readability.
    if (rel !== null && Math.abs(rel * 100) <= 999) {
      pctStr = formatPct(rel);
    }
  }
  const signedStr = formatSigned(delta, decimals);
  const diffText = pctStr && pctStr !== '—' ? `${signedStr} (${pctStr})` : signedStr;
  const threshold = decimals === 2 ? 0.005 : decimals === 1 ? 0.05 : 0.5;
  return {
    key: def.key,
    group: def.group,
    label: def.label,
    curText: formatNumber(bRaw, decimals),
    nextText: formatNumber(nRaw, decimals),
    diffText,
    trend: trend(delta),
    changed: Math.abs(delta) >= threshold,
    capDrop: false,
    rawDelta: delta
  };
}

export function pickCoreKeys(itemTraits, replacingTraits, base, next, { mergeElemental = false } = {}) {
  const core = new Set();
  const dpsKey = pickPrimaryDpsKey(base);

  const isWeapon = Boolean(itemTraits?.isWeapon || replacingTraits?.isWeapon);
  const hasArmour = (itemTraits?.armour || 0) > 0 || (replacingTraits?.armour || 0) > 0;
  const hasEvasion = (itemTraits?.evasion || 0) > 0 || (replacingTraits?.evasion || 0) > 0;
  const hasEs = (itemTraits?.energyShield || 0) > 0 || (replacingTraits?.energyShield || 0) > 0;
  const hasWard = (itemTraits?.ward || 0) > 0 || (replacingTraits?.ward || 0) > 0;
  const hasBlock = (itemTraits?.blockChance || 0) > 0 || (replacingTraits?.blockChance || 0) > 0;

  if (isWeapon) {
    core.add(dpsKey);
    core.add('Speed');
    if ((base.CritChance || 0) > 0 || (next.CritChance || 0) > 0) core.add('CritChance');
  }
  if (hasArmour || hasEvasion || hasEs || hasWard || hasBlock) {
    core.add('TotalEHP');
  }
  if (hasEs || Math.abs((next.EnergyShield || 0) - (base.EnergyShield || 0)) >= 1) core.add('EnergyShield');
  if (hasArmour || Math.abs((next.Armour || 0) - (base.Armour || 0)) >= 10) core.add('Armour');
  if (hasEvasion || Math.abs((next.Evasion || 0) - (base.Evasion || 0)) >= 10) core.add('Evasion');
  if (hasWard || Math.abs((next.Ward || 0) - (base.Ward || 0)) >= 1) core.add('Ward');
  if (hasBlock || Math.abs((next.BlockChance || 0) - (base.BlockChance || 0)) >= 0.5) core.add('BlockChance');

  if (Math.abs((next.Life || 0) - (base.Life || 0)) >= 1 || ((base.Life || 0) > 0 && !isWeapon)) {
    core.add('Life');
  }
  if (itemTraits?.type === 'Boots' || Math.abs((next.MoveSpeedMod || 0) - (base.MoveSpeedMod || 0)) >= 0.005) {
    core.add('MoveSpeedMod');
  }
  if (Math.abs((next.SpiritUnreserved || 0) - (base.SpiritUnreserved || 0)) >= 1) {
    core.add('SpiritUnreserved');
  }

  if ((base[dpsKey] || 0) > 0 && Math.abs((next[dpsKey] || 0) / base[dpsKey] - 1) >= 0.005) {
    core.add(dpsKey);
  }
  if ((base.TotalEHP || 0) > 0 && Math.abs((next.TotalEHP || 0) / base.TotalEHP - 1) >= 0.005) {
    core.add('TotalEHP');
  }

  // Always surface resist changes and overcap drops >= 5%
  for (const [rKey] of RESISTS) {
    const capDelta = (next[rKey] ?? 0) - (base[rKey] ?? 0);
    const overKey = `${rKey}OverCap`;
    const totalDelta = (next[rKey] ?? 0) + (next[overKey] ?? 0) - ((base[rKey] ?? 0) + (base[overKey] ?? 0));
    if (capDelta < -0.5 || Math.abs(capDelta) >= 1 || totalDelta <= -5) {
      core.add(rKey);
    }
  }

  // Always surface significant Max Hit regressions (>= 5% drop)
  const maxHitKeys = mergeElemental
    ? ['PhysMaxHit', 'EleMaxHit', 'ChaosMaxHit']
    : ['PhysMaxHit', 'FireMaxHit', 'ColdMaxHit', 'LightningMaxHit', 'ChaosMaxHit'];
  for (const mk of maxHitKeys) {
    const statKey = mk === 'EleMaxHit' ? 'FireMaxHit' : mk;
    const bVal = base[statKey] || 0;
    const nVal = next[statKey] || 0;
    if (bVal > 0 && nVal / bVal - 1 <= -0.05) {
      core.add(mk);
    }
  }

  // Fallback: if an item produces no matching traits or deltas, keep DPS & EHP so Core is never empty.
  if (core.size === 0) {
    core.add(dpsKey);
    core.add('TotalEHP');
  }

  return core;
}

export function computeSlotDelta(base, slotResult, itemTraits = null) {
  const s = slotResult.stats;
  const warnings = [];
  for (const [key, label] of ATTRIBUTES) {
    // Only gaps this item causes: many builds already miss a requirement before any swap.
    if (base[key] >= base[`Req${key}`] && s[key] < s[`Req${key}`]) {
      warnings.push(`${label}需求不足（${Math.round(s[key])}/${Math.round(s[`Req${key}`])}）`);
    }
  }
  if (base.SpiritUnreserved >= 0 && s.SpiritUnreserved < 0) {
    warnings.push(`精魂不足（${Math.round(s.SpiritUnreserved)}）`);
  }
  for (const [rKey, label] of RESISTS) {
    const cap = base[`${rKey}Max`] || 75;
    const nextCap = s[`${rKey}Max`] || cap;
    if ((base[rKey] ?? 0) >= cap && (s[rKey] ?? 0) < nextCap) {
      warnings.push(`${label}抗性跌破上限（${Math.round(base[rKey])}% → ${Math.round(s[rKey])}%）`);
    }
  }
  const skillDisabled = Boolean(slotResult.skillDisabled);
  if (skillDisabled) {
    warnings.push('主技能無法使用（可能缺少對應武器或盾牌）');
  }

  const mergeElemental = elementsEqual(base) && elementsEqual(s);
  const activeDefs = POB_STAT_REGISTRY.filter((def) => {
    if (def.key === 'EleMaxHit') return mergeElemental;
    if (def.key === 'FireMaxHit' || def.key === 'ColdMaxHit' || def.key === 'LightningMaxHit') return !mergeElemental;
    return true;
  });

  const allRows = activeDefs.map((def) => buildStatRow(def, base, s)).filter(Boolean);
  const coreKeys = pickCoreKeys(itemTraits, slotResult.replacingTraits || null, base, s, { mergeElemental });
  const coreRows = allRows.filter((r) => coreKeys.has(r.key));
  const detailRows = allRows.filter((r) => !coreKeys.has(r.key));
  const detailChangedCount = detailRows.filter((r) => r.changed).length;

  return {
    slot: slotResult.slot,
    slotLabel: slotLabel(slotResult.slot),
    replacing: slotResult.replacing || null,
    skillDisabled,
    dps: ratio(s.TotalDPS, base.TotalDPS),
    ehp: ratio(s.TotalEHP, base.TotalEHP),
    life: s.Life - base.Life,
    energyShield: s.EnergyShield - base.EnergyShield,
    resists: RESISTS.map(([key, label]) => ({ label, delta: s[key] - base[key] })),
    warnings,
    coreRows,
    detailRows,
    detailChangedCount
  };
}

function score(delta) {
  return (delta.dps ?? 0) + (delta.ehp ?? 0);
}

// One engine result -> the summary the button and comparison modal need. `best` is the slot with the largest combined gain.
export function summarizePobResult(base, result) {
  // PoB does not know the base (waystones, tablets, new bases): no button rather than a useless one.
  if (result?.error === 'UNKNOWN_BASE') return { status: 'unsupported', detail: result.detail };
  if (!result?.ok) return { status: 'error', error: result?.error || 'ENGINE_ERROR', detail: result?.detail };
  if (result.slots.length === 0) return { status: 'no-slot', unparsed: result.unparsed };
  const slots = result.slots.map((slot) => computeSlotDelta(base, slot, result.traits || null));
  const best = slots.reduce((a, b) => (score(b) > score(a) ? b : a));
  return { status: 'ok', best, slots, unparsed: result.unparsed };
}
