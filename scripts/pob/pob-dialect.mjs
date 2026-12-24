// Transpile PoB's LuaJIT dialect (const declarations, compound assignment, safe navigation, continue) to Lua 5.3/5.4.
const KEYWORDS = new Set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while continue'.split(' '));
const STMT_END_KW = new Set(['end', 'else', 'elseif', 'until', 'local', 'return', 'if', 'for', 'while', 'do', 'repeat', 'break', 'goto', 'continue']);
const OPS = ['...', '..=', '..', '==', '~=', '<=', '>=', '<<', '>>', '//', '::', '+=', '-=', '*=', '/=', '%=', '^=', '?.', '?[',
	'+', '-', '*', '/', '%', '^', '#', '&', '~', '|', '<', '>', '=', '(', ')', '{', '}', '[', ']', ';', ':', ',', '.'];
const BINOPS = new Set(['+', '-', '*', '/', '%', '^', '..', '==', '~=', '<=', '>=', '<', '>', 'and', 'or', '&', '|', '~', '<<', '>>', '//', ',', '=']);

function tokenize(src) {
	const toks = [];
	let i = 0;
	const n = src.length;
	if (src[0] === '#') { i = src.indexOf('\n'); if (i < 0) i = n; toks.push({ t: 'ws', v: src.slice(0, i) }); }
	const longBracket = (at) => {
		const m = /^\[(=*)\[/.exec(src.slice(at, at + 64));
		if (!m) return -1;
		const close = ']' + m[1] + ']';
		const e = src.indexOf(close, at + m[0].length);
		return e < 0 ? n : e + close.length;
	};
	while (i < n) {
		const c = src[i];
		let j;
		if (/\s/.test(c)) { j = i; while (j < n && /\s/.test(src[j])) j++; toks.push({ t: 'ws', v: src.slice(i, j) }); i = j; continue; }
		if (c === '-' && src[i + 1] === '-') {
			const lb = src[i + 2] === '[' ? longBracket(i + 2) : -1;
			j = lb > 0 ? lb : (src.indexOf('\n', i) < 0 ? n : src.indexOf('\n', i));
			toks.push({ t: 'ws', v: src.slice(i, j) }); i = j; continue;
		}
		if (c === '[' && (src[i + 1] === '[' || src[i + 1] === '=')) {
			const lb = longBracket(i);
			if (lb > 0) { toks.push({ t: 'str', v: src.slice(i, lb) }); i = lb; continue; }
		}
		if (c === '"' || c === "'") {
			j = i + 1;
			while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; }
			toks.push({ t: 'str', v: src.slice(i, j + 1) }); i = j + 1; continue;
		}
		if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
			const m = /^(0[xX][0-9a-fA-F.]+([pP][+-]?\d+)?|[0-9]*\.?[0-9]+([eE][+-]?\d+)?)(ULL|LL|i)?/.exec(src.slice(i, i + 64));
			toks.push({ t: 'num', v: m[0] }); i += m[0].length; continue;
		}
		if (/[A-Za-z_]/.test(c)) {
			j = i; while (j < n && /[\w]/.test(src[j])) j++;
			const v = src.slice(i, j);
			toks.push({ t: KEYWORDS.has(v) ? 'kw' : 'name', v }); i = j; continue;
		}
		const op = OPS.find((o) => src.startsWith(o, i));
		if (!op) { toks.push({ t: 'raw', v: c }); i++; continue; }
		toks.push({ t: 'op', v: op }); i += op.length;
	}
	return toks;
}

// Walk back from position p (exclusive, index into toks) over a suffixed expression; returns start index.
function exprStart(toks, p) {
	let k = p - 1;
	while (k >= 0) {
		while (k >= 0 && toks[k].t === 'ws') k--;
		const t = toks[k];
		if (t.v === ']' || t.v === ')') {
			const open = t.v === ']' ? '[' : '(';
			let d = 0;
			for (; k >= 0; k--) { if (toks[k].v === t.v) d++; else if (toks[k].v === open || (open === '[' && toks[k].v === '?[')) { d--; if (d === 0) break; } }
			k--;
			continue;
		}
		if (t.t === 'name' || t.t === 'str') {
			// accept if preceded by . : ?. or nothing suffix-ish
			let q = k - 1; while (q >= 0 && toks[q].t === 'ws') q--;
			if (q >= 0 && (toks[q].v === '.' || toks[q].v === ':' || toks[q].v === '?.')) { k = q - 1; continue; }
			return k;
		}
		return k + 1;
	}
	return 0;
}

export function transpile(src, opts = {}) {
	// LuaJIT ignores `local _ENV = nil`; 5.2+ honours it and PoB's dkjson then reads globals.
	src = src.replace(/^local _ENV = nil.*$/m, '-- (_ENV block removed)');
	const toks = tokenize(src);
	const stats = { compound: 0, safeNav: 0, lambda: 0, continue: 0, constDecl: 0 };
	// 0) const declaration (PoB LuaJIT dialect): const a[, b] = expr / const function f() -> local ...
	for (let i = 0; i < toks.length; i++) {
		const t = toks[i];
		if (t.t !== 'name' || t.v !== 'const') continue;
		let p = i - 1;
		while (p >= 0 && toks[p].t === 'ws') p--;
		let nx = i + 1;
		while (nx < toks.length && toks[nx].t === 'ws') nx++;
		const prev = p >= 0 ? toks[p] : null;
		const next = nx < toks.length ? toks[nx] : null;
		const validNext = next && (next.t === 'name' || (next.t === 'kw' && next.v === 'function'));
		const invalidPrev = prev && (
			prev.v === '.' || prev.v === ':' || prev.v === '?.' || prev.v === '#' ||
			prev.v === '(' || prev.v === '[' || prev.v === '{' || BINOPS.has(prev.v) ||
			(prev.t === 'kw' && ['local', 'function', 'goto', 'return', 'not'].includes(prev.v))
		);
		if (validNext && !invalidPrev) {
			toks[i] = { t: 'kw', v: 'local' };
			stats.constDecl++;
		}
	}
	// 1) safe navigation: X?.:method(args) -> (function(__o) if __o ~= nil then return __o:method(args) end end)(X)
	//                     X?.name -> (X or {}).name ; X?.[k] / X?[k] -> (X or {})[k]
	for (let i = 0; i < toks.length; i++) {
		const t = toks[i];
		if (t.t === 'op' && (t.v === '?.' || t.v === '?[')) {
			const s = exprStart(toks, i);
			let nx = i + 1; while (nx < toks.length && toks[nx].t === 'ws') nx++;
			if (t.v === '?.' && toks[nx]?.v === ':') {
				let mn = nx + 1; while (mn < toks.length && toks[mn].t === 'ws') mn++;
				const method = toks[mn]?.v || '';
				let ai = mn + 1; while (ai < toks.length && toks[ai].t === 'ws') ai++;
				let argEnd = ai;
				if (toks[ai]?.v === '(' || toks[ai]?.v === '{') {
					const open = toks[ai].v;
					const close = open === '(' ? ')' : '}';
					let d = 0;
					for (let k = ai; k < toks.length; k++) {
						if (toks[k].v === open) d++;
						else if (toks[k].v === close) { d--; if (d === 0) { argEnd = k + 1; break; } }
					}
				} else if (toks[ai]?.t === 'str') {
					argEnd = ai + 1;
				}
				const receiver = toks.slice(s, i).map((x) => x.v).join('').trim();
				const args = toks.slice(ai, argEnd).map((x) => x.v).join('');
				toks.splice(s, argEnd - s, { t: 'raw', v: `(function(__o) if __o ~= nil then return __o:${method}${args} end end)(${receiver})` });
				i = s;
				stats.safeNav++;
				continue;
			}
			const bracket = t.v === '?[' || toks[nx].v === '[';
			toks.splice(s, 0, { t: 'op', v: '(' });
			i++;
			const repl = [{ t: 'raw', v: ' or {}' }, { t: 'op', v: ')' }];
			if (t.v === '?[') repl.push({ t: 'op', v: '[' });
			else if (!bracket) repl.push({ t: 'op', v: '.' });
			toks.splice(i, 1, ...repl);
			i += repl.length - 1;
			stats.safeNav++;
		}
	}
	// 1b) lambda: |a, b| -> expr  ->  function(a, b) return expr end
	for (let i = 0; i < toks.length; i++) {
		if (toks[i].v !== '|') continue;
		let p = i - 1; while (p >= 0 && toks[p].t === 'ws') p--;
		if (p >= 0 && !['=', '(', ',', '{', 'return'].includes(toks[p].v)) continue;
		let j = i + 1; while (j < toks.length && toks[j].v !== '|' && toks[j].v !== '\n') j++;
		let a = j + 1; while (toks[a].t === 'ws') a++;
		if (toks[a].v !== '-' || toks[a + 1]?.v !== '>') continue;
		const params = toks.slice(i + 1, j).map((x) => x.v).join('');
		let e = a + 2, depth = 0;
		for (; e < toks.length; e++) {
			const x = toks[e];
			if (x.t === 'ws') { if (depth === 0 && x.v.includes('\n')) break; continue; }
			if (['(', '[', '{'].includes(x.v)) depth++;
			else if ([')', ']', '}'].includes(x.v)) { if (depth === 0) break; depth--; }
			else if (depth === 0 && (x.v === ',' || x.v === ';' || (x.t === 'kw' && STMT_END_KW.has(x.v)))) break;
		}
		let ee = e; while (toks[ee - 1].t === 'ws') ee--;
		const body = toks.slice(a + 2, ee).map((x) => x.v).join('').trim();
		toks.splice(i, ee - i, { t: 'raw', v: `function(${params}) return ${body} end` });
		stats.lambda++;
	}
	// 2) compound assignment: LV op= EXPR -> LV = LV op (EXPR)
	for (let i = 0; i < toks.length; i++) {
		const t = toks[i];
		if (t.t === 'op' && /^(\+|-|\*|\/|%|\^|\.\.)=$/.test(t.v)) {
			const s = exprStart(toks, i);
			const lv = toks.slice(s, i).map((x) => x.v).join('').trim();
			// expression end
			let e = i + 1, depth = 0, lastSig = null;
			for (; e < toks.length; e++) {
				const x = toks[e];
				if (x.t === 'ws') {
					if (depth === 0 && x.v.includes('\n') && lastSig && !BINOPS.has(lastSig.v)) {
						let q = e + 1; while (q < toks.length && toks[q].t === 'ws') q++;
						if (q >= toks.length || !(BINOPS.has(toks[q].v) && toks[q].v !== '=') ) break;
					}
					continue;
				}
				if (['(', '[', '{', '?['].includes(x.v)) depth++;
				else if ([')', ']', '}'].includes(x.v)) { if (depth === 0) break; depth--; }
				else if (depth === 0 && (x.v === ';' || (x.t === 'kw' && STMT_END_KW.has(x.v)))) break;
				else if (depth === 0 && x.t === 'kw' && x.v === 'function') { /* function expr: skip to matching end */ let d = 1; e++; for (; e < toks.length && d; e++) { const y = toks[e]; if (y.t === 'kw' && ['function', 'if', 'do', 'repeat'].includes(y.v)) d++; else if (y.t === 'kw' && (y.v === 'end' || y.v === 'until')) d--; } e--; }
				lastSig = x;
			}
			let ee = e; while (ee > i + 1 && toks[ee - 1].t === 'ws') ee--;
			const ex = toks.slice(i + 1, ee).map((x) => x.v).join('').trim();
			const op = t.v.slice(0, -1);
			toks.splice(s, ee - s, { t: 'raw', v: `${lv} = ${lv} ${op} (${ex})` });
			i = s;
			stats.compound++;
		}
	}
	// 2b) optional: integer literals -> floats (LuaJIT numbers are all doubles; fengari integers are 32-bit)
	if (opts.floatLiterals) for (const t of toks) {
		if (t.t !== 'num' || /[.eEpP]/.test(t.v.replace(/^0[xX]/, '')) && !/^0[xX]/.test(t.v)) continue;
		if (/^0[xX][0-9a-fA-F]+$/.test(t.v)) t.v = parseInt(t.v, 16).toString() + '.0';
		else if (/^[0-9]+$/.test(t.v)) t.v = t.v + '.0';
	}
	// 3) continue -> goto __continue_N with label before loop's closing end/until
	const stack = []; // {kind:'loop'|'block'|'repeat', id, used}
	let pendingLoop = false, labelId = 0;
	const out = [];
	for (let i = 0; i < toks.length; i++) {
		const t = toks[i];
		if (t.t === 'kw') {
			if (t.v === 'for' || t.v === 'while') pendingLoop = true;
			else if (t.v === 'do') { stack.push({ kind: pendingLoop ? 'loop' : 'block', id: ++labelId, used: false }); pendingLoop = false; }
			else if (t.v === 'repeat') stack.push({ kind: 'repeat', id: ++labelId, used: false });
			else if (t.v === 'function' || t.v === 'if') stack.push({ kind: 'block' });
			else if (t.v === 'end' || t.v === 'until') {
				const b = stack.pop();
				if (b && b.used) out.push({ t: 'raw', v: ` ::__continue_${b.id}:: ` });
			} else if (t.v === 'continue' && !(() => { let q = out.length - 1; while (q >= 0 && out[q].t === 'ws') q--; return q >= 0 && (out[q].v === 'goto' || out[q].v === '::'); })()) {
				for (let k = stack.length - 1; k >= 0; k--) {
					if (stack[k].kind === 'loop' || stack[k].kind === 'repeat') { stack[k].used = true; out.push({ t: 'raw', v: `goto __continue_${stack[k].id}` }); stats.continue++; break; }
				}
				continue;
			}
		}
		out.push(t);
	}
	return { code: out.map((x) => x.v).join(''), stats };
}
