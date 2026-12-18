// Polite trade2 corpus fetch. Writes corpus/<cat>.json (raw fetch results).
import fs from 'node:fs';
const LEAGUE = 'Conquerors%20of%20Wraeclast', UA = 'poe-trade-ext-experiment/0.1';
const cats = [
 ['weapon.bow','rare'],['weapon.crossbow','rare'],['weapon.wand','rare'],['weapon.staff','rare'],['weapon.warstaff','rare'],['weapon.onemace','rare'],['weapon.twomace','rare'],['weapon.spear','rare'],['weapon.sceptre','rare'],
 ['armour.chest','rare'],['armour.helmet','rare'],['armour.gloves','rare'],['armour.boots','rare'],['armour.shield','rare'],['armour.focus','rare'],['armour.quiver','rare'],['armour.buckler','rare'],
 ['accessory.ring','rare'],['accessory.amulet','rare'],['accessory.belt','rare'],['jewel','rare'],
 ['armour.chest','unique'],['accessory.ring','unique'],['accessory.amulet','unique'],['weapon.bow','unique'],['jewel','unique'],['flask','magic'],['accessory.charm','magic'],
];
fs.mkdirSync('corpus', { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function req(url, init) {
	for (;;) {
		const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, 'Content-Type': 'application/json', ...(init?.headers || {}) } });
		if (r.status === 429) { const w = +(r.headers.get('retry-after') || 30); console.log('429, wait', w); await sleep(w * 1000 + 500); continue; }
		return r;
	}
}
for (const [cat, rarity] of cats) {
	const file = `corpus/${cat}-${rarity}.json`;
	if (fs.existsSync(file)) continue;
	const body = { query: { status: { option: 'any' }, filters: { type_filters: { filters: { category: { option: cat }, rarity: { option: rarity } } } } }, sort: { price: 'desc' } };
	const s = await req(`https://www.pathofexile.com/api/trade2/search/poe2/${LEAGUE}`, { method: 'POST', body: JSON.stringify(body) });
	const sj = await s.json();
	if (!sj.result) { console.log(cat, rarity, 'search failed', JSON.stringify(sj).slice(0, 200)); await sleep(12000); continue; }
	const ids = sj.result.slice(0, 10);
	await sleep(1500);
	const f = await req(`https://www.pathofexile.com/api/trade2/fetch/${ids.join(',')}?query=${sj.id}&realm=poe2`);
	const fj = await f.json();
	fs.writeFileSync(file, JSON.stringify(fj));
	console.log(cat, rarity, (fj.result || []).length, 'state', s.headers.get('x-rate-limit-ip-state'));
	await sleep(11000);
}
console.log('done');
