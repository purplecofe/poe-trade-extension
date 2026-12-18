import { stripPoeMarkup } from './translator.js';

const POB_RARITY = { Normal: 'NORMAL', Magic: 'MAGIC', Rare: 'RARE', Unique: 'UNIQUE' };

function modLines(mods, tag = '') {
  return (mods || [])
    .map((m) => stripPoeMarkup(typeof m === 'string' ? m : m?.description))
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

function qualityOf(item) {
  const prop = (item.properties || []).find((p) => /Quality/.test(p.name));
  const raw = prop?.values?.[0]?.[0];
  const n = raw ? parseInt(String(raw).replace(/[^\d]/g, ''), 10) : NaN;
  return Number.isFinite(n) ? n : null;
}

// Trade2 fetch `item` -> item text PoB2 parses with new("Item"):Item(text).
// Runes are written as `Rune:` names; PoB derives their mods from its own rune data.
export function tradeItemToPobText(item) {
  if (!item || typeof item !== 'object') return null;
  // Currency, gems and other non-equipment carry their own rarity names; PoB cannot equip them.
  const rarity = item.rarity ? POB_RARITY[item.rarity] : 'RARE';
  if (!rarity) return null;
  const out = [`Rarity: ${rarity}`];
  if (rarity === 'RARE' || rarity === 'UNIQUE') out.push(item.name || item.typeLine);
  out.push(rarity === 'MAGIC' ? item.typeLine : item.baseType || item.typeLine);
  if (item.ilvl) out.push(`Item Level: ${item.ilvl}`);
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
