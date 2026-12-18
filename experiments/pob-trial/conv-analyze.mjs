import fs from 'node:fs';
const meta = JSON.parse(fs.readFileSync('corpus-meta.json'));
const num = (s) => (s == null ? null : parseFloat(String(s).replace(/[^\d.\-]/g, '')));
for (const m of process.argv.slice(2)) {
	const r = JSON.parse(fs.readFileSync(`conv-${m}.json`)).cold;
	let lines = 0, unp = 0, errs = 0, badBase = 0; const unpList = {}; const fields = { armour: [0, 0], evasion: [0, 0], es: [0, 0], phys: [0, 0], aps: [0, 0], crit: [0, 0] }; const off = [];
	r.items.forEach((it, k) => {
		const mt = meta[k];
		if (it.error) { errs++; off.push(`ERR ${mt.cat} ${mt.name}: ${it.error.slice(0, 100)}`); return; }
		if (!it.validBase) badBase++;
		lines += it.modLines; unp += it.unparsed.length; for (const u of it.unparsed) unpList[u] = (unpList[u] || 0) + 1;
		const L = it.localStats || {};
		const chk = (f, pob, trade) => { if (trade == null || pob == null) return; fields[f][0]++; if (Math.abs(pob - trade) <= Math.max(1, Math.abs(trade) * 0.005)) fields[f][1]++; else off.push(`${f} ${mt.cat} ${mt.name} runes=${mt.sockets}/${mt.runeMods}: pob ${pob} trade ${trade}`); };
		chk('armour', L.armour, num(mt.armour)); chk('evasion', L.evasion, num(mt.evasion)); chk('es', L.es, num(mt.es));
		if (mt.phys) { const [a, b] = mt.phys.split('-').map(Number); chk('phys', (L.physMin + L.physMax) / 2, (a + b) / 2); }
		chk('aps', L.aps, num(mt.aps)); chk('crit', L.crit, num(mt.crit));
	});
	console.log(`\n== ${m}: items ${r.items.length}, errors ${errs}, unknown base ${badBase}, mod lines ${lines}, unparsed ${unp} (${(100 * unp / lines).toFixed(1)}%)`);
	console.log('local stat match (matched/checked):', Object.entries(fields).map(([k, [n, ok]]) => `${k} ${ok}/${n}`).join(', '));
	console.log('top unparsed:', Object.entries(unpList).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([l, c]) => `${c}× ${l}`).join('\n  '));
	console.log('mismatches:', off.slice(0, 12).join('\n  '));
}
