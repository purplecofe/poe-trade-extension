import { normalizeMod } from './translator.js';

const POB_RARITY = { Normal: 'NORMAL', Magic: 'MAGIC', Rare: 'RARE', Unique: 'UNIQUE' };

function modLines(mods, tag = '') {
  return (mods || [])
    .map((m) => normalizeMod(m).plainEn)
    .flatMap((s) => s.split('\n'))
    .filter(Boolean)
    .map((line) => tag + line);
}

function explicitLines(mods) {
  return (mods || []).flatMap((m) => {
    const flags = (typeof m === 'object' && m?.flags) || {};
    if (flags.forgemark) return [];
    const tag = flags.fractured ? '{fractured}' : flags.desecrated ? '{desecrated}' : '';
    return modLines([m], tag);
  });
}

function parseQuality(prop) {
  const raw = prop?.values?.[0]?.[0];
  const n = raw ? parseInt(String(raw).replace(/[^\d]/g, ''), 10) : NaN;
  return Number.isFinite(n) ? n : null;
}

function qualityOf(item) {
  return parseQuality((item.properties || []).find((p) => /Quality/.test(p.name)));
}

// Rarity, name, base and item level; null when PoB cannot equip the item
// (currency, gems and other non-equipment carry their own rarity names).
function itemHeaderLines(item) {
  if (!item || typeof item !== 'object') return null;
  const rarity = item.rarity ? POB_RARITY[item.rarity] : 'RARE';
  if (!rarity) return null;
  const out = [`Rarity: ${rarity}`];
  if (rarity === 'RARE' || rarity === 'UNIQUE') out.push(item.name || item.typeLine);
  out.push(rarity === 'MAGIC' ? item.typeLine : item.baseType || item.typeLine);
  if (item.ilvl) out.push(`Item Level: ${item.ilvl}`);
  return out;
}

const INFLUENCE_LABELS = {
  shaper: 'Shaper Item',
  elder: 'Elder Item',
  crusader: 'Crusader Item',
  redeemer: 'Redeemer Item',
  hunter: 'Hunter Item',
  warlord: 'Warlord Item'
};

const VALID_POE1_SOCKET_COLOURS = new Set(['R', 'G', 'B', 'W', 'A', 'DV']);

function formatPoe1Sockets(sockets) {
  if (!Array.isArray(sockets) || sockets.length === 0) return null;
  const groups = new Map();
  for (const s of sockets) {
    const g = s?.group ?? 0;
    const rawCol = String(s?.sColour || 'R').toUpperCase();
    const col = VALID_POE1_SOCKET_COLOURS.has(rawCol) ? rawCol : 'R';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(col);
  }
  return Array.from(groups.keys())
    .sort((a, b) => a - b)
    .map((g) => groups.get(g).join('-'))
    .join(' ');
}

function poe1ExplicitLines(mods) {
  return (mods || []).flatMap((m) => {
    const flags = (typeof m === 'object' && m?.flags) || {};
    const domain = typeof m === 'object' ? m?.domain : '';
    const tag =
      flags.fractured || domain === 'fractured'
        ? '{fractured}'
        : flags.crafted || domain === 'crafted'
          ? '{crafted}'
          : '';
    return modLines([m], tag);
  });
}

function qualityLinesPoe1(item) {
  const props = Array.isArray(item.properties) ? item.properties : [];
  const out = [];
  for (const p of props) {
    if (!p?.name || !/Quality/.test(p.name)) continue;
    const n = parseQuality(p);
    if (n === null) continue;
    if (p.name === 'Quality') out.push(`Quality: ${n}`);
    else out.push(`${p.name}: +${n}%`);
  }
  return out;
}

function tradeItemToPob1Text(item) {
  const out = itemHeaderLines(item);
  if (!out) return null;
  out.push(...qualityLinesPoe1(item));

  const socketStr = formatPoe1Sockets(item.sockets);
  if (socketStr) out.push(`Sockets: ${socketStr}`);

  const enchant = modLines(item.enchantMods, '{enchant}');
  const scourge = modLines(item.scourgeMods, '{scourge}');
  const implicit = modLines(item.implicitMods);
  out.push(`Implicits: ${enchant.length + scourge.length + implicit.length}`);
  out.push(...enchant, ...scourge, ...implicit);
  out.push(...modLines(item.fracturedMods, '{fractured}'));
  out.push(...poe1ExplicitLines(item.explicitMods));
  out.push(...modLines(item.craftedMods, '{crafted}'));
  out.push(...modLines(item.crucibleMods, '{crucible}'));
  out.push(...modLines(item.utilityMods));

  if (item.influences && typeof item.influences === 'object') {
    for (const [key, label] of Object.entries(INFLUENCE_LABELS)) {
      if (item.influences[key]) out.push(label);
    }
  }
  if (item.searing) out.push('Searing Exarch Item');
  if (item.tangled) out.push('Eater of Worlds Item');
  if (item.synthesised) out.push('Synthesised Item');
  if (item.split) out.push('Split');
  if (item.duplicated) out.push('Mirrored');
  if (item.corrupted) out.push('Corrupted');
  return out.join('\n');
}

// Trade fetch `item` -> item text PoB parses with new("Item"):Item(text).
// For PoE2, runes are written as `Rune:` names; for PoE1, sockets keep colour/link groups and influences.
export function tradeItemToPobText(item, game = 'poe2') {
  if (game === 'poe1') return tradeItemToPob1Text(item);
  const out = itemHeaderLines(item);
  if (!out) return null;
  const quality = qualityOf(item);
  if (quality !== null) out.push(`Quality: ${quality}`);

  const socketCount = (item.sockets || []).length;
  if (socketCount) {
    out.push(`Sockets: ${Array(socketCount).fill('S').join(' ')}`);
    (item.socketedItems || [])
      .filter((s) => s.socket != null) // granted skill gems have no socket index
      .sort((a, b) => a.socket - b.socket)
      .forEach((s) => out.push(`Rune: ${s.typeLine}`));
  }

  const enchant = modLines(item.enchantMods, '{enchant}');
  const implicit = modLines(item.implicitMods);
  out.push(`Implicits: ${enchant.length + implicit.length}`);
  out.push(...enchant, ...implicit);
  out.push(...modLines(item.fracturedMods, '{fractured}'));
  out.push(...explicitLines(item.explicitMods));
  out.push(...modLines(item.desecratedMods, '{desecrated}'));
  out.push(...modLines(item.craftedMods, '{crafted}'));
  if (item.corrupted) out.push('Corrupted');
  return out.join('\n');
}
