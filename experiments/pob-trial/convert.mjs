// Trade2 fetch JSON item -> PoB2 item text.
const stripMarkup = (s) => s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
const lines = (arr) => (arr || []).map((m) => stripMarkup(typeof m === 'string' ? m : m.description)).flatMap((s) => s.split('\n'));
const RARITY = { Normal: 'NORMAL', Magic: 'MAGIC', Rare: 'RARE', Unique: 'UNIQUE' };

export function tradeItemToPob(item, { runeMode = 'names' } = {}) {
	const out = [];
	out.push(`Rarity: ${RARITY[item.rarity] || (item.frameType === 3 ? 'UNIQUE' : 'RARE')}`);
	if (item.rarity === 'Rare' || item.rarity === 'Unique') out.push(item.name || item.typeLine);
	out.push(item.typeLine && item.rarity === 'Magic' ? item.typeLine : item.baseType || item.typeLine);
	if (item.ilvl) out.push(`Item Level: ${item.ilvl}`);
	const q = (item.properties || []).find((p) => /Quality/.test(p.name));
	if (q) out.push(`Quality: ${parseInt(q.values[0][0].replace(/[^\d]/g, ''), 10)}`);
	const sockets = (item.sockets || []).length;
	if (sockets) {
		out.push('Sockets: ' + Array(sockets).fill('S').join(' '));
		if (runeMode !== 'lines') (item.socketedItems || []).filter((s) => s.socket != null).sort((a, b) => a.socket - b.socket).forEach((s) => out.push(`Rune: ${s.typeLine}`));
	}
	const rune = runeMode === 'names' ? [] : lines(item.runeMods).map((l) => '{rune}' + l);
	const ench = lines(item.enchantMods).map((l) => '{enchant}' + l);
	const impl = lines(item.implicitMods);
	out.push(`Implicits: ${rune.length + ench.length + impl.length}`);
	out.push(...rune, ...ench, ...impl);
	out.push(...lines(item.fracturedMods).map((l) => '{fractured}' + l));
	out.push(...lines(item.desecratedMods).map((l) => '{desecrated}' + l));
	// explicitMods carry fractured/desecrated flags inline; forgemark entries are markers, not stats
	for (const m of item.explicitMods || []) {
		const f = (typeof m === 'object' && m.flags) || {};
		if (f.forgemark) continue;
		const tag = f.fractured ? '{fractured}' : f.desecrated ? '{desecrated}' : '';
		out.push(...lines([m]).map((l) => tag + l));
	}
	out.push(...lines(item.craftedMods).map((l) => '{crafted}' + l));
	if (item.corrupted) out.push('Corrupted');
	return out.join('\n');
}
