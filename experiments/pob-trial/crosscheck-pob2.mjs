// Cross-check harness deltas against `pob2 what-if equip` (reference implementation, same engine, different harness).
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const texts = JSON.parse(fs.readFileSync('corpus-items.json'));
const plan = JSON.parse(process.argv[2]); // [{build:"b1", picks:[[itemIdx, slot],...]}]
const rows = [];
const pct = (a, b) => (b ? (a / b - 1) * 100 : 0);
for (const { build, picks } of plan) {
	const mine = JSON.parse(fs.readFileSync(`runs/native-${build}.json`)).cold;
	execFileSync('pob2', ['load', `builds/${build}.xml`], { stdio: 'pipe' });
	for (const [k, slot] of picks) {
		fs.writeFileSync('cc-item.txt', texts[k]);
		let out = '';
		try { out = execFileSync('pob2', ['what-if', 'equip', '--slot', slot, '--item-file', 'cc-item.txt'], { stdio: 'pipe' }).toString(); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
		const grab = (stat) => { const m = new RegExp(`- ${stat}: ([\\d.]+) -> ([\\d.]+)`).exec(out); return m ? [+m[1], +m[2]] : null; };
		const c = mine.items[k].compares.find((x) => x.slot === slot);
		for (const stat of ['CombinedDPS', 'TotalEHP', 'Life']) {
			const ref = grab(stat);
			const myBase = mine.base[stat], myNew = c && c.out[stat];
			rows.push({ build, item: k, slot, stat, mine: c ? +pct(myNew, myBase).toFixed(3) : null, pob2: ref ? +pct(ref[1], ref[0]).toFixed(3) : 0, pob2Base: ref ? ref[0] : null, myBase });
		}
	}
}
const bad = rows.filter((r) => r.mine != null && Math.abs(r.mine - r.pob2) > 0.01);
console.log(JSON.stringify({ checks: rows.length, agree: rows.length - bad.length, disagreements: bad }, null, 1));
