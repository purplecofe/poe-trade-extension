import { normalizeMod, stripPoeMarkup } from './translator.js';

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
    let tag = '';
    if (flags.fractured) tag = '{fractured}';
    else if (flags.desecrated) tag = '{desecrated}';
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
    let tag = '';
    if (flags.fractured || domain === 'fractured') tag = '{fractured}';
    else if (flags.crafted || domain === 'crafted') tag = '{crafted}';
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
    const runes = (item.socketedItems || [])
      .filter((s) => s.socket != null) // granted skill gems have no socket index
      .sort((a, b) => a.socket - b.socket);
    for (const s of runes) out.push(`Rune: ${s.typeLine}`);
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

const CLIPBOARD_RARITY = { Normal: 'Normal', Magic: 'Magic', Rare: 'Rare', Unique: 'Unique' };
const FRAME_RARITY = { 0: 'Normal', 1: 'Magic', 2: 'Rare', 3: 'Unique', 9: 'Unique' };

const PROPERTY_TO_ITEM_CLASS = {
  Boots: 'Boots',
  'Body Armour': 'Body Armours',
  Helmet: 'Helmets',
  Gloves: 'Gloves',
  Shield: 'Shields',
  'Tower Shield': 'Shields',
  Targe: 'Shields',
  'Crest Shield': 'Shields',
  Buckler: 'Bucklers',
  Focus: 'Foci',
  Quiver: 'Quivers',
  Bow: 'Bows',
  Crossbow: 'Crossbows',
  Quarterstaff: 'Quarterstaves',
  Staff: 'Staves',
  Warstaff: 'Warstaves',
  Wand: 'Wands',
  Sceptre: 'Sceptres',
  Spear: 'Spears',
  Flail: 'Flails',
  Talisman: 'Talismans',
  Dagger: 'Daggers',
  'Rune Dagger': 'Rune Daggers',
  Claw: 'Claws',
  'One Hand Mace': 'One Hand Maces',
  'One Handed Mace': 'One Hand Maces',
  'Two Hand Mace': 'Two Hand Maces',
  'Two Handed Mace': 'Two Hand Maces',
  'One Hand Sword': 'One Hand Swords',
  'One Handed Sword': 'One Hand Swords',
  'Thrusting One Hand Sword': 'Thrusting One Hand Swords',
  'Thrusting One Handed Sword': 'Thrusting One Hand Swords',
  'Two Hand Sword': 'Two Hand Swords',
  'Two Handed Sword': 'Two Hand Swords',
  'One Hand Axe': 'One Hand Axes',
  'One Handed Axe': 'One Hand Axes',
  'Two Hand Axe': 'Two Hand Axes',
  'Two Handed Axe': 'Two Hand Axes',
  'Fishing Rod': 'Fishing Rods'
};

const BASE_SUFFIX_TO_ITEM_CLASS = [
  [/\bLife Flask$/i, 'Life Flasks'],
  [/\bMana Flask$/i, 'Mana Flasks'],
  [/\bHybrid Flask$/i, 'Hybrid Flasks'],
  [/\bFlask$/i, 'Utility Flasks'],
  [/\bCharm$/i, 'Charms'],
  [/\bJewel$/i, 'Jewels'],
  [/\bRing$/i, 'Rings'],
  [/\bAmulet$/i, 'Amulets'],
  [/\bBelt$/i, 'Belts'],
  [/\bQuiver$/i, 'Quivers']
];

const POE2_VALUE_SUFFIX = { 1: ' (augmented)', 4: ' (fire)', 5: ' (cold)', 6: ' (lightning)', 7: ' (chaos)' };
const POE1_VALUE_SUFFIX = { 1: ' (augmented)', 4: ' (augmented)', 5: ' (augmented)', 6: ' (augmented)', 7: ' (augmented)' };

function decodeExtendedItemClass(b64) {
  if (typeof b64 !== 'string' || !b64) return null;
  try {
    const firstLine = atob(b64).split(/\r?\n/, 1)[0] || '';
    const m = /^Item Class:\s*(.+)$/.exec(firstLine.trim());
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

function inferItemClass(item) {
  const fromExtended = decodeExtendedItemClass(item.extended?.text);
  if (fromExtended) return fromExtended;
  for (const prop of item.properties || []) {
    if (!prop?.name || (Array.isArray(prop.values) && prop.values.length > 0)) continue;
    const mapped = PROPERTY_TO_ITEM_CLASS[stripPoeMarkup(prop.name).trim()];
    if (mapped) return mapped;
  }
  const base = String(item.baseType || item.typeLine || '').trim();
  for (const [re, cls] of BASE_SUFFIX_TO_ITEM_CLASS) {
    if (re.test(base)) return cls;
  }
  return null;
}

function resolveClipboardRarity(item) {
  if (item.rarity) return CLIPBOARD_RARITY[item.rarity] || null;
  if (typeof item.frameType === 'number') return FRAME_RARITY[item.frameType] || null;
  return 'Rare';
}

function formatPropertyLines(item, game) {
  const suffixes = game === 'poe1' ? POE1_VALUE_SUFFIX : POE2_VALUE_SUFFIX;
  const out = [];
  for (const prop of item.properties || []) {
    if (!prop?.name || !Array.isArray(prop.values) || prop.values.length === 0) continue;
    const name = stripPoeMarkup(prop.name).trim();
    if (!name) continue;
    // PoB1's flask charge filter matches `^Consumes %d+ of %d+ Charges on use$` without `(augmented)`.
    const omitSuffix = game === 'poe1' && prop.displayMode === 3 && /^Consumes \{0\} of \{1\} Charges on use$/.test(name);
    const vals = prop.values.map(([raw, type]) => {
      const val = stripPoeMarkup(String(raw ?? '')).trim();
      return omitSuffix ? val : val + (suffixes[type] || '');
    });
    if (prop.displayMode === 3) {
      out.push(name.replace(/\{(\d+)\}/g, (_, i) => vals[Number(i)] ?? ''));
    } else if (prop.displayMode === 1) {
      out.push(`${vals.join(', ')} ${name}`);
    } else {
      out.push(`${name}: ${vals.join(', ')}`);
    }
  }
  if (game === 'poe1') {
    if (item.memoryStrands) out.push(`Memory Strands: ${item.memoryStrands}`);
    if (item.intangibility) out.push(`Intangibility: ${item.intangibility}%`);
    out.push(...taggedModLines(item.utilityMods));
  }
  return out;
}

function formatRequirementLines(item, game) {
  const reqs = [];
  for (const req of item.requirements || []) {
    const name = stripPoeMarkup(req?.name || '').trim();
    const val = stripPoeMarkup(String(req?.values?.[0]?.[0] ?? '')).trim();
    if (name && val) reqs.push([name, val]);
  }
  if (!reqs.length) return [];
  if (game === 'poe1') {
    return ['Requirements:', ...reqs.map(([name, val]) => `${name}: ${val}`)];
  }
  const parts = reqs.map(([name, val]) => (name === 'Level' ? `Level ${val}` : `${val} ${name}`));
  return [`Requires: ${parts.join(', ')}`];
}

function taggedModLines(mods, suffix = '') {
  return (mods || [])
    .map((m) => normalizeMod(m).plainEn)
    .flatMap((s) => s.split('\n'))
    .filter(Boolean)
    .map((line) => line + suffix);
}

function clipboardModSuffix(mod, game) {
  const flags = (typeof mod === 'object' && mod?.flags) || {};
  const domain = typeof mod === 'object' ? mod?.domain : '';
  if (flags.fractured || domain === 'fractured') return ' (fractured)';
  if (game !== 'poe1' && (flags.desecrated || domain === 'desecrated')) return ' (desecrated)';
  if (flags.mutated || domain === 'mutated') return ' (mutated)';
  if (flags.crafted || domain === 'crafted') return ' (crafted)';
  return '';
}

function clipboardExplicitLines(mods, game) {
  return (mods || []).flatMap((m) => {
    if (game !== 'poe1' && typeof m === 'object' && m?.flags?.forgemark) return [];
    return taggedModLines([m], clipboardModSuffix(m, game));
  });
}

function formatGrantedSkillLines(item, existingLines) {
  const seen = new Set(existingLines.map((l) => l.replace(/ \([a-z]+\)$/, '').toLowerCase()));
  const out = [];
  for (const g of item.grantedSkills || []) {
    const skill = stripPoeMarkup(String(g?.values?.[0]?.[0] ?? '')).trim();
    if (!skill) continue;
    const line = `Grants Skill: ${skill}`;
    if (!seen.has(line.toLowerCase())) out.push(line);
  }
  return out;
}

function clipboardPoe1Sections(item, unidentified, pushSection) {
  pushSection(taggedModLines(item.scourgeMods, ' (scourge)'));
  pushSection(taggedModLines(item.enchantMods, ' (enchant)'));
  pushSection(taggedModLines(item.implicitMods, ' (implicit)'));
  pushSection([
    ...taggedModLines(item.fracturedMods, ' (fractured)'),
    ...clipboardExplicitLines(item.explicitMods, 'poe1'),
    ...taggedModLines(item.craftedMods, ' (crafted)'),
    ...taggedModLines(item.veiledMods)
  ]);
  pushSection(taggedModLines(item.crucibleMods, ' (crucible)'));

  const footer = [];
  if (item.influences && typeof item.influences === 'object') {
    for (const [key, label] of Object.entries(INFLUENCE_LABELS)) {
      if (item.influences[key]) footer.push(label);
    }
  }
  if (item.searing) footer.push('Searing Exarch Item');
  if (item.tangled) footer.push('Eater of Worlds Item');
  if (item.synthesised) footer.push('Synthesised Item');
  if (item.fractured) footer.push('Fractured Item');
  if (item.split) footer.push('Split');
  if (item.duplicated) footer.push('Mirrored');
  if (item.corrupted) footer.push('Corrupted');
  if (unidentified) footer.push('Unidentified');
  pushSection(footer);
}

function clipboardPoe2Sections(item, unidentified, pushSection) {
  pushSection(taggedModLines(item.enchantMods, ' (enchant)'));
  pushSection(taggedModLines(item.runeMods, ' (rune)'));
  const implicits = taggedModLines(item.implicitMods, ' (implicit)');
  pushSection(implicits);
  const explicits = [
    ...taggedModLines(item.fracturedMods, ' (fractured)'),
    ...clipboardExplicitLines(item.explicitMods, 'poe2'),
    ...taggedModLines(item.desecratedMods, ' (desecrated)'),
    ...taggedModLines(item.craftedMods, ' (crafted)'),
    ...taggedModLines(item.mutatedMods, ' (mutated)')
  ];
  pushSection(formatGrantedSkillLines(item, [...implicits, ...explicits]));
  pushSection(explicits);

  const footer = [];
  if (item.sanctified) footer.push('Sanctified');
  if (item.duplicated) footer.push('Mirrored');
  if (item.doubleCorrupted) footer.push('Twice Corrupted');
  else if (item.corrupted) footer.push('Corrupted');
  if (unidentified) footer.push('Unidentified');
  pushSection(footer);
}

// Trade fetch `item` -> in-game Ctrl+C clipboard text (pasteable directly into desktop PoB1 & PoB2).
export function tradeItemToClipboardText(item, game = 'poe2') {
  if (!item || typeof item !== 'object') return null;
  const rarity = resolveClipboardRarity(item);
  if (!rarity) return null;

  const unidentified = item.identified === false;
  const header = [];
  const itemClass = inferItemClass(item);
  if (itemClass) header.push(`Item Class: ${itemClass}`);
  header.push(`Rarity: ${rarity}`);
  if (!unidentified && (rarity === 'Rare' || rarity === 'Unique')) {
    header.push(item.name || item.typeLine);
    header.push(item.baseType || item.typeLine);
  } else {
    header.push(item.typeLine || item.baseType);
  }

  const sections = [header];
  const pushSection = (lines) => {
    if (lines.length) sections.push(lines);
  };

  pushSection(formatPropertyLines(item, game));
  pushSection(formatRequirementLines(item, game));

  if (game === 'poe1') {
    const socketStr = formatPoe1Sockets(item.sockets);
    if (socketStr) pushSection([`Sockets: ${socketStr}`]);
  } else if (Array.isArray(item.sockets) && item.sockets.length > 0) {
    const socketStr = item.sockets.map((s) => (s?.type === 'jewel' ? 'J' : 'S')).join(' ');
    pushSection([`Sockets: ${socketStr}`]);
  }

  if (item.ilvl) pushSection([`Item Level: ${item.ilvl}`]);

  if (game === 'poe1') clipboardPoe1Sections(item, unidentified, pushSection);
  else clipboardPoe2Sections(item, unidentified, pushSection);

  return sections.map((lines) => lines.join('\n')).join('\n--------\n');
}
