// Turns PoB engine output (base stats + per-slot stats) into what the 比較 button and side panel show.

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

function ratio(next, base) {
  return base > 0 ? next / base - 1 : null;
}

export function computeSlotDelta(base, slotResult) {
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
  return {
    slot: slotResult.slot,
    slotLabel: slotLabel(slotResult.slot),
    replacing: slotResult.replacing || null,
    dps: ratio(s.TotalDPS, base.TotalDPS),
    ehp: ratio(s.TotalEHP, base.TotalEHP),
    life: s.Life - base.Life,
    energyShield: s.EnergyShield - base.EnergyShield,
    resists: RESISTS.map(([key, label]) => ({ label, delta: s[key] - base[key] })),
    warnings
  };
}

function score(delta) {
  return (delta.dps ?? 0) + (delta.ehp ?? 0);
}

// One engine result -> the summary the button and side panel need. `best` is the slot with the largest combined gain.
export function summarizePobResult(base, result) {
  // PoB does not know the base (waystones, tablets, new bases): no button rather than a useless one.
  if (result?.error === 'UNKNOWN_BASE') return { status: 'unsupported', detail: result.detail };
  if (!result?.ok) return { status: 'error', error: result?.error || 'ENGINE_ERROR', detail: result?.detail };
  if (result.slots.length === 0) return { status: 'no-slot', unparsed: result.unparsed };
  const slots = result.slots.map((slot) => computeSlotDelta(base, slot));
  const best = slots.reduce((a, b) => (score(b) > score(a) ? b : a));
  return { status: 'ok', best, slots, unparsed: result.unparsed };
}

const MINUS = '−';

export function formatPct(value) {
  if (value === null || value === undefined) return '—';
  const pct = value * 100;
  if (Math.abs(pct) < 0.05) return '±0%';
  const abs = Math.abs(pct);
  const text = abs < 10 ? abs.toFixed(1) : String(Math.round(abs));
  return `${pct > 0 ? '+' : MINUS}${text}%`;
}

export function formatSigned(value) {
  const n = Math.round(value);
  if (n === 0) return '±0';
  return `${n > 0 ? '+' : MINUS}${Math.abs(n).toLocaleString('en-US')}`;
}

// 'up' | 'down' | 'flat', for colouring a change.
export function trend(value) {
  if (value === null || value === undefined || Math.abs(value) < 0.0005) return 'flat';
  return value > 0 ? 'up' : 'down';
}
