// Summarize bakeoff runs: correctness vs native, timing, parse rate, slot logic.
import fs from 'node:fs';
const runs = {};
for (const f of fs.readdirSync(process.env.RUNS_DIR || 'runs')) {
	const [rt, b] = f.replace('.json', '').split('-');
	(runs[rt] ||= {})[b] = JSON.parse(fs.readFileSync((process.env.RUNS_DIR || 'runs') + '/' + f, 'utf8'));
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const rng = (a) => `${Math.min(...a).toFixed(0)}–${Math.max(...a).toFixed(0)}`;
const STATS = ['CombinedDPS', 'FullDPS', 'TotalEHP', 'Life', 'EnergyShield', 'FireRes', 'ColdRes', 'LightningRes', 'ChaosRes'];
const report = { timing: {}, correctness: {} };
for (const [rt, bs] of Object.entries(runs)) {
	const cold = Object.values(bs).map((r) => r.wallColdMs), init = Object.values(bs).map((r) => r.cold.timing.initMs), load = Object.values(bs).map((r) => r.cold.timing.loadMs);
	const perCompare = Object.values(bs).flatMap((r) => r.cold.items.filter((i) => i.compares?.length).map((i) => i.calcMs / i.compares.length));
	const warmPer = Object.values(bs).flatMap((r) => r.warm.items.map((ms, k) => (r.cold.items[k].compares?.length ? ms / r.cold.items[k].compares.length : null)).filter((x) => x != null));
	report.timing[rt] = { builds: cold.length, coldMs: `${med(cold).toFixed(0)} (${rng(cold)})`, initMs: `${med(init).toFixed(0)} (${rng(init)})`, buildLoadMs: `${med(load).toFixed(0)} (${rng(load)})`, perSlotCompareMs_cold: med(perCompare).toFixed(1), perSlotCompareMs_warm: med(warmPer).toFixed(1), rssMB: `${(med(Object.values(bs).map((r) => r.rss)) / 1e6).toFixed(0)}` };
	if (rt === 'native' || rt === 'native026') continue;
	let n = 0, mismatches = [], errors = 0, maxRel = 0;
	for (const [b, r] of Object.entries(bs)) {
		const ref = (runs.native || runs.native026)?.[b];
		if (!ref) continue;
		const cmp = (x, y, where) => { for (const s of STATS) { const a = x?.[s] ?? 0, c = y?.[s] ?? 0; n++; const rel = Math.abs(a - c) / Math.max(1e-9, Math.abs(c)); if (rel > maxRel) maxRel = rel; if (rel > 1e-9 && Math.abs(a - c) > 1e-6) mismatches.push(`${b} ${where} ${s}: ${a} vs ${c}`); } };
		cmp(r.cold.base, ref.cold.base, 'base');
		r.cold.items.forEach((it, k) => { const ri = ref.cold.items[k]; if (it.error || ri.error) { if (!!it.error !== !!ri.error) errors++; return; }
			(it.compares || []).forEach((c) => { const rc = (ri.compares || []).find((x) => x.slot === c.slot); if (!rc) { mismatches.push(`${b} item${k} slot ${c.slot} missing in native`); return; } cmp(c.out, rc.out, `item${k}@${c.slot}`); }); });
	}
	report.correctness[rt] = { comparedValues: n, mismatches: mismatches.length, errorMismatch: errors, maxRelDiff: maxRel, sample: mismatches.slice(0, 5) };
}
console.log(JSON.stringify(report, null, 1));
