// node make-corpus.mjs <runeMode> -> corpus-items-<mode>.json + corpus-meta.json
import fs from 'node:fs'; import { tradeItemToPob } from './convert.mjs';
const mode = process.argv[2] || 'names';
const texts = [], meta = [];
for (const f of fs.readdirSync('corpus').sort()) {
	for (const r of JSON.parse(fs.readFileSync('corpus/' + f)).result || []) {
		const it = r.item; texts.push(tradeItemToPob(it, { runeMode: mode }));
		const prop = (re) => { const p = (it.properties || []).find((x) => re.test(x.name)); return p && p.values[0] && p.values[0][0]; };
		meta.push({ cat: f.replace('.json', ''), name: it.name, base: it.baseType, rarity: it.rarity, sockets: (it.sockets || []).length, runeMods: (it.runeMods || []).length,
			armour: prop(/^\[Armour\]$/), evasion: prop(/Evasion/), es: prop(/EnergyShield/), phys: prop(/^\[Physical\] Damage$/), aps: prop(/Attacks per Second/), crit: prop(/Critical/), quality: prop(/Quality/), ext: it.extended });
	}
}
fs.writeFileSync(`corpus-items-${mode}.json`, JSON.stringify(texts)); fs.writeFileSync('corpus-meta.json', JSON.stringify(meta));
console.log(mode, texts.length);
