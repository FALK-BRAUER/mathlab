/**
 * Check of the simultaneous-equations chapter: exact fractions, lines, pairs, the step
 * scripts, and every word-problem family.
 *
 *   node tools/check-linear.mjs [samples]
 *
 * Every pair is solved twice — by Cramer's rule inside Linear, and by a separate float
 * elimination written here — and the two must agree with the answer the generator says it
 * built backwards from. Two derivations of one fact: if they disagree, one is wrong.
 *
 * It also asserts what makes a trap a trap: a wrong option must really be wrong. A "trap"
 * equation that the true answer satisfies would mark a correct line as a mistake.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(here, '..', 'shared', f), 'utf8');
const { MathLab, Linear: L, Stories } = new Function(
  src('engine.js') + '\n' + src('linear.js') + '\n' + src('stories.js') + '\nreturn { MathLab, Linear, Stories };',
)();

const N = Number(process.argv[2] || 300);
const failures = [];
const counts = {};
const fail = (where, msg, detail) => {
  counts[where] = (counts[where] || 0) + 1;
  if (counts[where] <= 3) failures.push(`${where}: ${msg}${detail ? '\n      ' + detail : ''}`);
};
let checks = 0;
const ok = (cond, where, msg, detail) => { checks++; if (!cond) fail(where, msg, detail); };

const f = (q) => q.n / q.d;
const txt = (e) => L.dispText(L.layoutStd(e, L.varsOf(e)));
/** What the kid sees, as plain text she could have typed. */
const plainDisp = (d) => L.dispText(d)
  .replace(/<span class="frac"><span class="num">(.*?)<\/span><span class="den">(.*?)<\/span><\/span>/g, '(($1)/($2))')
  .replace(/<[^>]+>/g, '').replace(/−/g, '-');

/** Independent solver: float elimination on the 2×2 system, no Linear involved. */
function floatSolve(e1, e2, [u, v]) {
  const a1 = f(e1.co[u] || L.Q(0)), b1 = f(e1.co[v] || L.Q(0)), c1 = f(e1.k);
  const a2 = f(e2.co[u] || L.Q(0)), b2 = f(e2.co[v] || L.Q(0)), c2 = f(e2.k);
  if (Math.abs(a1) < 1e-12) {
    if (Math.abs(b1) < 1e-12) return null;
    const vv = c1 / b1;
    if (Math.abs(a2) < 1e-12) return null;
    return { [u]: (c2 - b2 * vv) / a2, [v]: vv };
  }
  const m = a2 / a1;
  const b = b2 - m * b1, c = c2 - m * c1;
  if (Math.abs(b) < 1e-12) return null;
  const vv = c / b;
  return { [u]: (c1 - b1 * vv) / a1, [v]: vv };
}
const close = (a, b) => Math.abs(a - b) < 1e-9;

/* ---------------- fractions ---------------- */

for (let i = 0; i < N; i++) {
  const a = L.Q(MathLab.rndNonZero(-40, 40), MathLab.rnd(1, 12));
  const b = L.Q(MathLab.rndNonZero(-40, 40), MathLab.rnd(1, 12));
  ok(close(f(L.add(a, b)), f(a) + f(b)), 'Q', 'add');
  ok(close(f(L.mul(a, b)), f(a) * f(b)), 'Q', 'mul');
  ok(close(f(L.div(a, b)), f(a) / f(b)), 'Q', 'div');
  ok(L.eq(L.parseNumber(L.qText(a).replace('−', '-')), a), 'Q', 'parse(qText) round trip', L.qText(a));
}
for (const [s, want] of [['3', 3], ['-2', -2], ['−7', -7], ['3/4', 0.75], ['-1.5', -1.5], ['$2.90', 2.9], ['238 cm', 238], ['94°', 94], ['.5', 0.5]]) {
  const q = L.parseNumber(s);
  ok(q && close(f(q), want), 'parseNumber', JSON.stringify(s));
}
for (const s of ['', 'abc', '3/0', '1..2', '--3']) ok(L.parseNumber(s) === null, 'parseNumber', 'should refuse ' + JSON.stringify(s));

/* ---------------- typed equations ---------------- */

const parses = [
  ['5x - 2(3+x) = 0', L.std(3, 0, 6)],
  ['x/2 + y = 3', L.std(L.Q(1, 2), 1, 3)],
  ['1/2x + y = 3', L.std(L.Q(1, 2), 1, 3)],
  ['2(x - 3) = -(y + 1)', L.std(2, 1, 5)],
  ['y = 3x - 4', L.std(-3, 1, -4)],
  ['0.25m + 15 = c', L.E({ m: L.Q(1, 4), c: -1 }, -15)],
];
for (const [s, want] of parses) {
  const e = L.parseEquation(s);
  ok(e && L.equivalent(e, want), 'parseEquation', s, e && txt(e));
}
for (const s of ['x*y = 3', 'x^2 = 4', '3x + 2', '= 4', 'x = = 2', '2(x = 3)']) ok(L.parseEquation(s) === null, 'parseEquation', 'should refuse ' + s);

/* ---------------- lines ---------------- */

for (let i = 0; i < N; i++) {
  for (const frac of [false, true]) {
    const { eq: e, m, c } = L.mcLine({ frac });
    ok(L.eq(L.gradient(e), m) && L.eq(L.yIntercept(e), c), 'mcLine', 'gradient/intercept read back', txt(e));
    const p1 = { x: L.Q(m.d), y: L.add(c, m.n) }, p2 = { x: L.Q(-m.d), y: L.sub(c, m.n) };
    const onGrid = (p) => Math.abs(f(p.x)) <= 6 && Math.abs(f(p.y)) <= 6 && L.satisfies(e, p);
    ok(onGrid(p1) || onGrid(p2), 'mcLine', 'a second whole point on the ±6 grid', txt(e));
  }
  const { eq: e, xInt, yInt } = L.interceptLine();
  ok(L.satisfies(e, { x: xInt, y: L.Q(0) }) && L.satisfies(e, { x: L.Q(0), y: yInt }), 'interceptLine', 'passes through its intercepts', txt(e));
  ok(L.eq(L.xIntercept(e), xInt) && L.eq(L.yIntercept(e), yInt), 'interceptLine', 'intercepts read back', txt(e));

  // display round trip: what is shown parses back to the same line
  for (const how of ['std', 'zero']) {
    const shown = how === 'zero' ? L.layoutZero(e, ['x', 'y']) : L.layoutStd(e, ['x', 'y']);
    const back = L.parseEquation(L.dispText(shown).replace(/−/g, '-'));
    ok(back && L.equivalent(back, e), 'display', how + ' round trip', L.dispText(shown));
  }
}

/* ---------------- pairs ---------------- */

function checkPair(name, e1, e2, sol) {
  ok(L.satisfies(e1, sol) && L.satisfies(e2, sol), name, 'answer satisfies both', txt(e1) + ' | ' + txt(e2));
  const r = L.solve2(e1, e2, ['x', 'y']);
  ok(r.kind === 'one' && L.eq(r.sol.x, sol.x) && L.eq(r.sol.y, sol.y), name, 'Cramer agrees');
  const fl = floatSolve(e1, e2, ['x', 'y']);
  ok(fl && close(fl.x, f(sol.x)) && close(fl.y, f(sol.y)), name, 'independent elimination agrees', txt(e1) + ' | ' + txt(e2));
}

for (let i = 0; i < N; i++) {
  const g = L.graphPair({});
  checkPair('graphPair', g.e1, g.e2, g.sol);
  ok(L.num(g.sol.x) !== 0 && L.num(g.sol.y) !== 0, 'graphPair', 'crossing is off the axes (else it is also an intercept)');
  for (const e of [g.e1, g.e2]) ok(Math.abs(f(L.yIntercept(e))) <= 5 && L.isInt(L.yIntercept(e)), 'graphPair', 'whole intercept on the grid', txt(e));

  for (const shape of ['match', 'one', 'both']) {
    const p = L.elimPair({ shape });
    checkPair('elimPair/' + shape, p.e1, p.e2, p.sol);
    const s1 = Math.abs(f(L.coef(p.e1, p.target))), s2 = Math.abs(f(L.coef(p.e2, p.target)));
    if (shape === 'match') ok(s1 === s2, 'elimPair/match', 'coefficients already match');
    if (shape === 'one') ok((s1 % s2 === 0 || s2 % s1 === 0) && s1 !== s2, 'elimPair/one', 'one multiplier needed');
    if (shape === 'both') ok(s1 % s2 !== 0 && s2 % s1 !== 0, 'elimPair/both', 'both need multiplying');
  }
  const q = L.subPair({});
  checkPair('subPair', q.eS, q.eO, q.sol);
  ok(L.eq(L.coef(q.eS, q.solved), 1), 'subPair', 'one equation already solved for a letter');

  for (const kind of ['none', 'infinite']) {
    const sp = L.specialPair(kind);
    ok(L.solve2(sp.e1, sp.e2, ['x', 'y']).kind === kind, 'specialPair/' + kind, 'Cramer classifies it');
    ok(floatSolve(sp.e1, sp.e2, ['x', 'y']) === null, 'specialPair/' + kind, 'independent: determinant is 0');
    // independent: same gradient; and same/different intercept
    const m1 = L.gradient(sp.e1), m2 = L.gradient(sp.e2);
    ok(m1 && m2 && L.eq(m1, m2), 'specialPair/' + kind, 'same gradient');
    const sameC = L.eq(L.yIntercept(sp.e1), L.yIntercept(sp.e2));
    ok(kind === 'infinite' ? sameC : !sameC, 'specialPair/' + kind, kind === 'infinite' ? 'same intercept' : 'different intercept');
  }
}

/* ---------------- step scripts ---------------- */

function checkScript(name, script, sol, eqs) {
  ok(L.eq(script.sol.x, sol.x) && L.eq(script.sol.y, sol.y), name, 'script ends at the answer');
  for (const raw of script.steps) {
    const st = L.present(raw);
    const where = name + ':' + st.kind;
    ok(st.options.filter((o) => o.ok).length >= 1, where, 'has a right option');
    // every right answer explains itself: that reason is what she reads after picking it
    for (const o of st.options.filter((x) => x.ok)) ok(o.why && !/undefined|NaN/.test(o.why), where, 'the right option says why it is right', st.prompt);
    if (st.kind !== 'pick') ok(st.because && !/undefined|NaN/.test(st.because), where, 'the step has a reason for the worked solution', st.prompt);
    if (st.kind !== 'pick') ok(st.options.filter((o) => o.ok).length === 1, where, 'exactly one right option', st.prompt);
    const htmls = st.options.map((o) => o.html);
    ok(new Set(htmls).size === htmls.length, where, 'options look different', htmls.join(' | '));
    ok(st.options.length >= 2 || st.confirm, where, 'there is something to choose between', st.prompt);
    ok(!/undefined|NaN|null/.test(htmls.join('') + st.prompt + st.writtenHTML), where, 'no undefined/NaN on screen', htmls.join(' | '));
    if (st.kind === 'value') {
      ok(L.eq(st.answer, sol[st.v]), where, 'value step lands on the answer', st.v + ' = ' + L.qText(st.answer));
      for (const o of st.options.filter((x) => !x.ok)) ok(!L.eq(o.value, st.answer), where, 'a trap value is really wrong', o.trap);
    }
    if (st.kind === 'eq' || st.kind === 'line' || st.kind === 'show') {
      ok(L.satisfies(st.answer, sol), where, 'step keeps the solution (value preserved)', L.dispText(L.layoutStd(st.answer, L.varsOf(st.answer))));
    }
    if (st.kind === 'eq') {
      for (const o of st.options.filter((x) => !x.ok)) ok(!L.satisfies(o.value, sol) || !L.identical(o.value, st.answer), where, 'a trap line is not the right line');
      for (const o of st.options.filter((x) => !x.ok)) ok(!L.satisfies(o.value, sol), where, 'a trap line is false at the answer', o.trap + ': ' + L.dispText(L.layoutStd(o.value, ['x', 'y'])));
    }
    if (st.kind === 'show') {
      // parse what is SHOWN for every option: the right one must be true at the answer, traps false
      for (const o of st.options) {
        const shown = plainDisp(o.disp);
        const e = L.parseEquation(shown);
        ok(!!e, where, 'shown line parses', shown);
        if (e) ok(L.satisfies(e, sol) === !!o.ok, where, o.ok ? 'shown right line holds at the answer' : 'shown trap line fails at the answer', (o.trap || 'right') + ': ' + shown);
      }
    }
    if (st.kind === 'line') {
      for (const o of st.options) {
        const shown = plainDisp(o.disp);
        const e = L.parseEquation(shown);
        ok(e && L.satisfies(e, sol) === !!o.ok, where, o.ok ? 'shown right line holds' : 'shown trap line fails', shown);
      }
    }
  }
  for (const e of eqs) ok(L.satisfies(e, script.sol), name, 'script answer satisfies the original pair');
}

for (let i = 0; i < N; i++) {
  for (const shape of ['match', 'one', 'both']) {
    const p = L.elimPair({ shape });
    checkScript('elimination/' + shape, L.eliminationScript(p.e1, p.e2, p.target), p.sol, [p.e1, p.e2]);
  }
  const q = L.subPair({});
  checkScript('substitution', L.substitutionScript(q.eS, q.eO, q.solved, q.free), q.sol, [q.eS, q.eO]);
  checkScript('substitution-as-elimination', L.eliminationScript(q.eS, q.eO, MathLab.pick(['x', 'y'])), q.sol, [q.eS, q.eO]);
}

/* ---------------- micro steps: one decision per screen, asked, never told ---------------- */

const strip = (h) => String(h).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const wordsOf = (h) => strip(h).split(' ').filter(Boolean).length;
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// words that name the method. Stage 1 and 2 ask; the method lives in the Stuck? ladder.
const METHOD = /\b(swap|substitut\w*|replac\w*|eliminat\w*)\b|add the (two )?(lines|equations)/i;
/** Evaluate "6(6) - 5(-1)" or "36 + 5" with plain JS, no Linear involved. */
const evalPlain = (t) => Function('return (' + t.replace(/−/g, '-').replace(/(\d|\))\s*\(/g, '$1*(') + ')')();

function checkMicro(name, script, stage, pair, kind) {
  const steps = script.steps.map(L.present);
  const names = steps.map((st) => st.name).join(' ');
  const where = name + '/stage' + stage;
  // 1. the chain, in order. Counted from the equations, not copied from the generator.
  let want;
  if (kind === 'sub') {
    const bc = f(L.coef(pair.eO, pair.solved)) * f(pair.eS.k);
    const rest = 'open collect' + (bc ? ' move' : '') + ' value-free';
    want = (stage < 3 ? 'which-line what-is-letter ' : '') + 'put-in ' + (stage === 2 ? 'solve-free' : rest) + ' value-solved' + (stage < 3 ? ' check' : '');
  } else {
    const plan = (v) => { const a = Math.abs(f(L.coef(pair.e1, v))), b = Math.abs(f(L.coef(pair.e2, v))); let t = Math.max(a, b); while (t % a || t % b) t++; return { f1: t / a, f2: t / b }; };
    const pl = plan(script.target);
    const sc = [pl.f1 !== 1, pl.f2 !== 1].filter(Boolean).length;
    want = (stage < 3 || steps[0].name === 'which-letter' ? 'which-letter ' : '') + (sc ? 'multipliers ' + Array(sc).fill('scale').join(' ') + ' ' : '') +
      'add-or-take combine value-first ' + (stage === 2 ? 'back-value' : 'back-line back-value') + (stage < 3 ? ' check' : '');
  }
  ok(names === want, where, 'the chain is complete and in order', names + '  <>  ' + want);
  // a wrong answer says what went wrong, then what to do: never a bare "Check the sign."
  for (const st of steps) for (const o of st.options.filter((x) => !x.ok && x.why)) ok(!/^(check|watch)\b/i.test(strip(o.why)) && wordsOf(o.why) >= 6, where + ':wrong-wording', 'a wrong answer explains what went wrong', st.name + ': ' + strip(o.why));
  // stages 1 and 2 say why before every question: one plain sentence, 30 words at most
  if (stage < 3) for (const st of steps) ok(!!st.why && wordsOf(st.why) <= 30, where + ':why', 'every step says why in 30 words or fewer', st.name + ': ' + st.why);

  for (const st of steps) {
    const at = where + ':' + st.name;
    if (stage < 3) ok(!METHOD.test(strip(st.prompt)), at, 'the question does not name the method', strip(st.prompt));
    // 2. every step has a 3-rung ladder, short, and the first two do not give the answer
    ok(Array.isArray(st.ladder) && st.ladder.length === 3, at, 'three Stuck? rungs');
    if (!st.ladder) continue;
    st.ladder.forEach((r, i) => ok(wordsOf(r) <= 25 && !/undefined|NaN/.test(r), at, 'rung ' + (i + 1) + ' is 25 words or fewer', strip(r)));
    const right = st.options.find((o) => o.ok);
    let given = null;
    if (st.kind === 'value') given = new RegExp('\\b' + st.v + ' = ' + escRe(L.qText(st.answer)).replace(/[-−]/g, '[-−]') + '(?![\\d/])');
    else if (st.kind === 'pick' && !st.confirm) given = new RegExp(escRe(strip(right.html).replace(/^[①②]\s*/, '')));
    else if (st.writtenHTML) given = new RegExp(escRe(strip(st.writtenHTML)));
    // the last rung shows every partial result: the number she lands on is in it, with the working before it
    if (st.kind === 'value') ok(strip(st.ladder[2]).replace(/−/g, '-').includes(L.qText(st.answer).replace(/−/g, '-')) && /[×÷]|\+|−/.test(strip(st.ladder[2])), at, 'last rung shows the partial results and the answer', strip(st.ladder[2]));
    if (given) for (const i of [0, 1]) ok(!given.test(strip(st.ladder[i])), at, 'rung ' + (i + 1) + ' does not say the answer', strip(st.ladder[i]));
    // every wrong option says what went wrong, in words
    for (const o of st.options.filter((x) => !x.ok)) ok(o.why && o.why.length > 15 && !/undefined|NaN/.test(o.why), at, 'a trap says why it is wrong', o.trap);
  }

  // 3. step 1 and 2 truths, derived from the equations, not from the generator's own flags
  if (kind === 'sub' && stage < 3) {
    const [s1, s2] = steps;
    for (const o of s1.options) {
      const shown = strip(o.html).replace(/^[①②]\s*/, '');
      const letterAlone = /^[xy]$/.test(shown.split('=')[0].trim());
      ok(letterAlone === !!o.ok, name + ':which-line', 'the right line is the one with a letter alone on the left', strip(o.html));
    }
    const nonzero = (e) => ['x', 'y'].filter((v) => !L.isZero(L.coef(e, v))).length;
    ok(nonzero(pair.eS) === 2 && L.eq(L.coef(pair.eS, pair.solved), 1), name + ':which-line', 'line one has ' + pair.solved + ' with 1 in front');
    ok(s1.options.some((o) => o.ok), name + ':which-line', 'at least one right answer');
    for (const o of s2.options) {
      const e = L.parseEquation(strip(o.html).replace(/−/g, '-'));
      ok(!!e, name + ':what-is-letter', 'option parses as an equation', strip(o.html));
      if (e) ok(L.equivalent(e, pair.eS) === !!o.ok, name + ':what-is-letter', o.ok ? 'the right option is line one rearranged' : 'a trap is a genuinely different line', (o.trap || 'right') + ': ' + strip(o.html));
    }
  }
  // 4. the check step: numbers worked out by the checker itself
  const chk = steps.find((st) => st.name === 'check');
  if (stage < 3) {
    ok(!!chk, where, 'ends with a check');
    if (chk) {
      const text = strip(chk.context).replace(/^[①②]\s*/, '');
      ok(text.endsWith('✓'), where + ':check', 'the check comes out true', text);
      const parts = text.replace(/\s*✓$/, '').split('=').map((x) => x.trim());
      ok(parts.length === 3 || parts.length === 2, where + ':check', 'shows the sum then the total', text);
      if (parts.length === 2) ok(close(evalPlain(parts[0]), evalPlain(parts[1])) && close(evalPlain(parts[1]), f(chk.eq.k)), where + ':check', 'the plain sum equals the right-hand side', text);
      if (parts.length === 3) {
        const [a1, a2, a3] = parts.map(evalPlain);
        ok(close(a1, a2) && close(a2, a3) && close(a3, f(chk.eq.k)), where + ':check', 'both ways of working it out agree with the right-hand side', text);
      }
      const direct = ['x', 'y'].reduce((acc, v) => acc + f(L.coef(chk.eq, v)) * f(script.sol[v]), 0);
      ok(close(direct, f(chk.eq.k)), where + ':check', 'the solution makes the checked equation true');
    }
  } else ok(!chk, where, 'stage 3 has no check step');
}

for (let i = 0; i < Math.min(N, 200); i++) {
  for (const stage of [1, 2, 3]) {
    const q = L.subPair({});
    const sub = L.substitutionScript(q.eS, q.eO, q.solved, q.free, stage);
    checkScript('sub-micro/' + stage, sub, q.sol, [q.eS, q.eO]);
    checkMicro('sub-micro', sub, stage, q, 'sub');
    headSize('sub/stage' + stage, q, 'sub');
    for (const shape of ['match', 'one', 'both']) {
      const p = L.elimPair({ shape });
      const el = L.eliminationScript(p.e1, p.e2, p.target, stage);
      checkScript('elim-micro/' + stage, el, p.sol, [p.e1, p.e2]);
      checkMicro('elim-micro/' + shape, el, stage, p, 'elim');
      headSize('elim/' + shape + '/stage' + stage, p, 'elim');
    }
  }
}

/* ---------------- head-sized numbers, every stage ----------------
   Every multiplication is a times-table fact (factors 12 or less), every total and every
   step result is 100 or less, every division is exact. Worked out here with plain JS numbers,
   from the two equations alone: not from the script. */
function headSize(name, pair, kind) {
  const nums = [];       // every number she meets on the way
  const factors = [];    // every number she multiplies
  const divs = [];       // [top, bottom] of every division
  const v = (e, k) => f(L.coef(e, k)), K = (e) => f(e.k);
  const sx = f(pair.sol.x), sy = f(pair.sol.y);
  factors.push(sx, sy);
  if (kind === 'sub') {
    const free = pair.free, solved = pair.solved;
    const m = -v(pair.eS, free), c = K(pair.eS), a = v(pair.eO, free), b = v(pair.eO, solved), k = K(pair.eO);
    const fV = f(pair.sol[free]);
    factors.push(m, c, a, b);
    nums.push(b * m, b * c, a + b * m, k, k - b * c, m * fV, m * fV + c);
    divs.push([k - b * c, a + b * m]);
    factors.push(a + b * m);
  } else {
    const t = pair.target;
    const o = t === 'x' ? 'y' : 'x';
    const lcm = (p, q) => { let r = Math.max(p, q); while (r % p || r % q) r++; return r; };
    const a1 = Math.abs(v(pair.e1, t)), a2 = Math.abs(v(pair.e2, t));
    const Lc = lcm(a1, a2), g1 = Lc / a1, g2 = Lc / a2;
    factors.push(v(pair.e1, 'x'), v(pair.e1, 'y'), v(pair.e2, 'x'), v(pair.e2, 'y'), g1, g2);
    const s1 = [v(pair.e1, 'x'), v(pair.e1, 'y'), K(pair.e1)].map((q) => q * g1);
    const s2 = [v(pair.e2, 'x'), v(pair.e2, 'y'), K(pair.e2)].map((q) => q * g2);
    nums.push(...s1, ...s2, K(pair.e1), K(pair.e2));
    const sameSign = Math.sign(v(pair.e1, t)) === Math.sign(v(pair.e2, t));
    const comb = (i) => (sameSign ? s1[i] - s2[i] : s1[i] + s2[i]);
    const iO = o === 'x' ? 0 : 1;
    nums.push(comb(iO), comb(2));
    divs.push([comb(2), comb(iO)]);
    factors.push(comb(iO));
  }
  const where = name + '/head';
  for (const n of factors) ok(Math.abs(n) <= 12, where, 'a factor is a times-table number (12 or less)', String(n));
  for (const n of nums) ok(Math.abs(n) <= 100, where, 'a total or a step result is 100 or less', String(n));
  for (const [top, bottom] of divs) ok(bottom !== 0 && Number.isInteger(top / bottom) && Math.abs(top / bottom) <= 12, where, 'the division is exact and small', top + ' ÷ ' + bottom);
}

/* ---------------- elimination: the method, and numbers a kid can work in her head ---------------- */

/** Independent cost of removing letter v: equations to multiply, then the matched size. */
function cost(e1, e2, v) {
  const a = Math.abs(f(L.coef(e1, v))), b = Math.abs(f(L.coef(e2, v)));
  let m = Math.max(a, b);
  while (m % a || m % b) m++;                 // smallest common multiple, by counting up
  return [(m !== a) + (m !== b), m];
}
const cheaper = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
/** a·x + b·y = k as floats, for comparing two lines without Linear's own arithmetic. */
const vec = (e) => [f(L.coef(e, 'x')), f(L.coef(e, 'y')), f(e.k)];
const sameLine = (p, q) => {
  const i = p.findIndex((v) => Math.abs(v) > 1e-12);
  if (i < 0 || Math.abs(q[i]) < 1e-12) return false;
  const r = q[i] / p[i];
  return p.every((v, j) => close(v * r, q[j]));
};

function checkElim(name, p, caps) {
  const { e1, e2 } = p;
  const o = p.target === 'x' ? 'y' : 'x';
  ok(cheaper(cost(e1, e2, p.target), cost(e1, e2, o)), name, 'the letter to remove is the quicker one',
    txt(e1) + ' | ' + txt(e2) + ' target ' + p.target);
  const script = L.eliminationScript(e1, e2, p.target);
  const steps = script.steps.map(L.present);
  // the first decision is the letter, the second the multipliers — asked, not told
  const first = steps[0];
  ok(first.kind === 'pick' && first.options.find((x) => x.ok).value === p.target, name, 'first she picks which letter to remove', first.prompt);
  const [n1, n2] = cost(e1, e2, p.target)[0] ? (() => { const c = cost(e1, e2, p.target)[1]; return [c / Math.abs(f(L.coef(e1, p.target))), c / Math.abs(f(L.coef(e2, p.target)))]; })() : [1, 1];
  if (n1 !== 1 || n2 !== 1) {
    const st = steps[1];
    ok(st.kind === 'pick', name, 'then she picks the multipliers', st.prompt);
    const mult = (label) => [1, 2].map((k) => { const m = new RegExp((k === 1 ? '①' : '②') + ' × (\\d+)').exec(label); return m ? Number(m[1]) : 1; });
    const a1 = Math.abs(f(L.coef(e1, p.target))), a2 = Math.abs(f(L.coef(e2, p.target)));
    for (const opt of st.options) {
      const [g1, g2] = mult(opt.label);
      ok((a1 * g1 === a2 * g2) === !!opt.ok, name, opt.ok ? 'the right multipliers make the terms match' : 'a multiplier trap leaves them unequal', opt.label);
    }
  }
  // every tag tells the truth: ③ = ① × 5 is ① times 5, and ③ + ④ is those two added
  const named = { '①': vec(e1), '②': vec(e2) };
  for (const st of steps.filter((x) => x.kind === 'eq')) {
    let m;
    if ((m = /^(③|④) = (①|②) × (\d+)$/.exec(st.tag))) {
      const want = named[m[2]].map((v) => v * Number(m[3]));
      ok(sameLine(want, vec(st.answer)) && close(vec(st.answer)[2], want[2]), name, 'the scaled line is what its tag says', st.tag);
      named[m[1]] = want;
    } else if ((m = /^(\S) ([+−]) (\S)$/.exec(st.tag))) {
      const A = named[m[1]], B = named[m[3]];
      ok(A && B, name, 'a combine step names lines that exist', st.tag);
      if (!A || !B) continue;
      const want = A.map((v, j) => (m[2] === '+' ? v + B[j] : v - B[j]));
      ok(sameLine(want, vec(st.answer)), name, 'the combined line is what its tag says', st.tag + ': ' + txt(st.answer));
      const iu = p.target === 'x' ? 0 : 1;
      ok(close(want[iu], 0), name, 'the combine removes the chosen letter', st.tag);
      ok(Math.abs(want[1 - iu]) >= 2 && Math.abs(want[1 - iu]) <= caps.maxW, name, 'the last division is real and small', st.tag + ' leaves ' + want[1 - iu]);
      ok(Math.abs(want[2]) <= caps.maxK, name, 'the number on the right stays small', String(want[2]));
      for (const v of Object.values(named)) ok(v.every((x) => Math.abs(x) <= caps.maxK), name, 'no number on the way is too big', v.join(', '));
    }
  }
}

for (let i = 0; i < N; i++) {
  for (const shape of ['match', 'one', 'both']) checkElim('elim-method/' + shape, L.elimPair({ shape }), { maxW: 12, maxK: 60 });
  // a pair from elsewhere, with a random letter asked for: the script still teaches the quicker one
  const q = L.subPair({});
  const asked = MathLab.pick(['x', 'y']);
  const cx = cost(q.eS, q.eO, 'x'), cy = cost(q.eS, q.eO, 'y');
  const quick = cheaper(cx, cy) ? 'x' : cheaper(cy, cx) ? 'y' : asked;
  ok(L.eliminationScript(q.eS, q.eO, asked).target === quick, 'elim-method/any-pair', 'removes the quicker letter, whatever was asked',
    txt(q.eS) + ' | ' + txt(q.eO) + ' asked ' + asked);
  checkElim('elim-method/spicy', L.elimPair({ shape: 'both', range: 8, maxCo: 8, maxW: 20, maxK: 120 }), { maxW: 20, maxK: 120 });
}

/* ---------------- word problems ---------------- */

for (const fam of Object.keys(Stories.FAMILY)) {
  for (let i = 0; i < N; i++) {
    const s = Stories.make(fam);
    const where = 'story/' + fam;
    const plain = s.text.replace(/<[^>]+>/g, '');
    ok(!/undefined|NaN|null|\[object/.test(plain + s.sentence), where, 'no undefined/NaN in the text', plain);
    ok(s.eqs.length >= 1 && s.eqs.length <= 2, where, 'one or two equations');
    for (const e of s.eqs) {
      ok(L.satisfies(e.eq, s.sol), where, 'answer satisfies the equation', e.prompt + ' ' + txt(e.eq));
      ok(e.because && !/undefined|NaN/.test(e.because), where, 'the equation says why it is right', e.prompt);
      const right = e.options.filter((o) => o.ok);
      ok(right.length === 1 && L.equivalent(right[0].eq, e.eq), where, 'exactly one right option and it is the equation');
      ok(e.options.length >= 2, where, 'a choice to make', e.prompt);
      for (const o of e.options.filter((x) => !x.ok)) {
        ok(!L.equivalent(o.eq, e.eq), where, 'trap differs from the right equation', o.trap);
        ok(!L.satisfies(o.eq, s.sol), where, 'trap is false at the answer', o.trap + ': ' + txt(o.eq) + ' — ' + plain.slice(0, 90));
        if (o.disp) {
          const shown = L.parseEquation(plainDisp(o.disp));
          if (shown) ok(L.equivalent(shown, o.eq), where, 'a trap shows what it means', o.trap + ': ' + L.dispText(o.disp) + ' vs ' + txt(o.eq));
        }
      }
      if (right[0] && right[0].disp) {
        const shown = L.parseEquation(plainDisp(right[0].disp));
        if (shown) ok(L.equivalent(shown, e.eq), where, 'the right option shows what it means', L.dispText(right[0].disp));
      }
    }
    // unique answer: two equations pin both letters down
    if (s.eqs.length === 2) {
      const vars = s.order;
      const r = L.solve2(s.eqs[0].eq, s.eqs[1].eq, vars);
      ok(r.kind === 'one', where, 'the pair has exactly one answer');
      const fl = floatSolve(s.eqs[0].eq, s.eqs[1].eq, vars);
      ok(fl && vars.every((v) => close(fl[v], f(s.sol[v]))), where, 'independent elimination agrees', plain.slice(0, 80));
    }
    for (const v of s.whole || []) ok(L.isInt(s.sol[v]) && L.sign(s.sol[v]) >= 0, where, v + ' is a whole count', L.qText(s.sol[v]));
    for (const v of s.positive || []) ok(L.sign(s.sol[v]) > 0, where, v + ' is positive');
    if (s.derived) for (const d of s.derived) {
      const val = d.value(s.sol);
      ok(L.sign(val) > 0, where, 'derived ' + d.label + ' is positive', L.qText(val));
    }
    if (s.final && s.final.value) for (const t of s.final.traps || []) ok(!L.eq(t.value, s.final.value), where, 'hence-trap differs from the answer');
    if (s.final && s.final.options) ok(s.final.options.filter((o) => o.ok).length === 1, where, 'one right decision');
    if (s.graph) ok(L.eq(L.Q(s.graph.nStar), s.sol[s.graph.L]), where, 'graph crossing = answer');
  }
}

// make() quietly drops a trap that happens to be true; the generators should rarely need it
const made = Object.keys(Stories.FAMILY).length * N;
ok(Stories.prunedCount() <= made * 0.01, 'story', 'generators rarely produce a true "trap"', Stories.prunedCount() + ' pruned in ' + made + ' stories');

/* ---------------- Story Solver: the step-by-step solve, in the story's words ----------------
   Independent of the generators' own head-size test: every number printed in any prompt, reason or
   rung is read back from the text; every coefficient is read from the equations. */

const storyApp = readFileSync(join(here, '..', 'apps', 'story-solver.html'), 'utf8');
ok(!/Solve on paper/i.test(storyApp), 'story-micro:app', 'no "Solve on paper" in the app');
ok(!/by substitution or elimination/i.test(storyApp.replace(/\/\*[\s\S]*?\*\//g, '')), 'story-micro:app', 'no method names in the prompts');

const scriptedFams = {};
for (const fam of Object.keys(Stories.FAMILY)) {
  for (let i = 0; i < Math.min(N, 120); i++) {
    const s = Stories.make(fam);
    for (const stage of [1, 2, 3]) {
      const sc = Stories.microScript(s, stage);
      if (!sc) continue;
      scriptedFams[fam] = (scriptedFams[fam] || 0) + 1;
      const where = 'story-micro/' + fam + '/' + stage;
      const steps = sc.steps.map(L.present);
      const [e1, e2] = s.eqs.map((e) => e.eq);
      // numbers in front of the letters: times-table size
      for (const e of s.eqs.map((x) => x.eq)) for (const v of s.order) ok(Math.abs(f(L.coef(e, v))) <= 12, where + ':coef', 'every number in front of a letter is 12 or less', JSON.stringify(e));
      // every number printed anywhere in the steps: 100 or less
      const bigs = [];
      for (const st of steps) {
        const texts = [st.prompt, st.why, st.because, st.context, ...(st.ladder || []), ...st.options.filter((o) => o.ok).map((o) => (o.html || '') + ' ' + (o.why || '') + ' ' + (o.because || ''))];   // wrong options may show a slip's big result
        for (const t of texts) for (const m of strip(String(t || '').replace(/<\/span><span class="den">/g, '/')).match(/\d+(?:\.\d+)?/g) || []) if (Number(m) > 100 && !(s.angle && (Number(m) === 360 || (Number(m) <= 180 && Number(m) % 10 === 0)))) bigs.push(m);   // angle sums: 180, 360 and round tens up to 180
      }
      ok(!bigs.length, where + ':head-size', 'no number above 100 in any step text', bigs.join(',') + ' | ' + s.text.replace(/<[^>]+>/g, ''));
      // every value step answers the story's own solution
      for (const st of steps.filter((x) => x.kind === 'value')) ok(L.eq(st.answer, s.sol[st.v]), where + ':value', 'a value step gives the story solution', st.v);
      // every step says why, once, short; rungs short
      if (stage < 3) {
        for (const st of steps) {
          ok(!!st.why && wordsOf(st.why) <= 30, where + ':why', 'each step says why, in 30 words or fewer', st.name + ': ' + st.why);
          ok(!METHOD.test(strip(st.prompt)), where + ':prompt', 'no method word in a prompt', strip(st.prompt));
          ok(!/solve on paper/i.test(strip(st.prompt) + strip(st.why || '')), where + ':prompt', 'no "solve on paper"', st.name);
        }
      }
      // the check reads in the story: nouns, then the total
      const chk = steps.find((x) => x.name === 'check');
      if (chk && stage < 3 && chk.storyCheck) {
        const txt = strip(chk.context);
        ok(s.letters.every((l) => txt.includes(String(l.means).replace(/^the number of /, ''))) && txt.endsWith('✓'), where + ':check', 'the check names what is counted', txt);
      }
      // stage 3: the typed boxes' last rung shows every partial result
      if (stage === 3 && s.story && s.story.kind === 'more-value') {
        const { pa, k, V, pb, b } = s.story;
        const p = Stories.partials(s);
        ok(p.includes(pa + ' × ' + k + ' = ' + pa * k) && p.includes(V + ' − ' + pa * k + ' = ' + (V - pa * k)) && p.includes('÷ ' + (pa + pb) + ' = ' + b), where + ':partials', 'partial results are in the last rung', p);
      }
      if (s.story && s.story.kind === 'chain') {
        // each step's right line is true at the answer, every wrong line is false there (counted by hand, no Linear)
        const atN = (terms) => terms.reduce((acc, t) => acc + f(t.c) * (t.v ? s.story.n : 1), 0);
        for (const st of steps.filter((x) => x.kind === 'show')) {
          for (const o of st.options) {
            const holds = Math.abs(atN(o.disp.L) - atN(o.disp.R)) < 1e-9;
            ok(holds === !!o.ok, where + ':chain-truth', 'the right line is true at n and each trap is false', st.name + ': ' + strip(o.html) + ' @n=' + s.story.n);
          }
        }
        const nm = steps.map((x) => x.name).join();
        ok(nm === (stage === 2 ? 'solve-free' : 'open,collect,move,value-free'), where + ':chain', 'one-letter chain in order', nm);
        const { vA, vB, vC, k, d, n, V } = s.story;
        ok(vA * k + vB + vC <= 12 && vC * d <= 100 && V + vC * d <= 100 && (V + vC * d) === (vA * k + vB + vC) * n, where + ':chain', 'chain numbers are head-sized and consistent', JSON.stringify(s.story));
        if (stage === 3) ok(Stories.partials(s).includes(vC * d + ' ') && Stories.partials(s).includes('÷ ' + (vA * k + vB + vC) + ' = ' + n), where + ':partials', 'chain partials', Stories.partials(s));
      }
      if (stage === 1 && s.story && s.story.kind === 'more-value') {
        const names = steps.map((x) => x.name);
        const want = ['which-line', 'what-is-letter', 'put-in', 'open', 'collect'].concat(names.includes('move') ? ['move'] : [], ['value-free', 'value-solved', 'check']);
        ok(names.join() === want.join(), where + ':chain', 'relation chain in order', names.join());
        const op = steps.find((x) => x.name === 'open');
        ok(strip(op.because).includes(s.story.k + ' extra ' + s.story.na), where + ':feedback', 'opening the bracket names the extra ones in the story', op.because);
        const right = steps[0].options.find((o) => o.ok);
        ok(strip(right.because || right.why).includes('more ' + s.story.na.split(' ')[0]) || strip(right.because || right.why).includes(s.story.na), where + ':feedback', 'the right answer says it in the story', right.because);
      }
    }
  }
}
// the generators build head-sized numbers themselves: a story that must have a script always has one
for (const [fam, must] of [['count-value', () => true], ['age', () => true], ['relation', (s) => !!s.story]]) {
  let missing = 0, total = 0;
  for (let i = 0; i < Math.min(N, 200); i++) { const s = Stories.make(fam); if (!must(s)) continue; total++; if (!Stories.microScript(s, 1)) missing++; }
  ok(missing === 0, 'story-micro:' + fam, 'every story is head-sized (built so, not filtered)', missing + ' of ' + total + ' have no step-by-step script');
}
{
  let missing = 0, total = 0;
  for (let i = 0; i < Math.max(N, 600); i++) { const s = Stories.make("number"); if (s.eqs.length !== 2) continue; total++; if (!Stories.microScript(s, 1)) missing++; }
  ok(missing <= total * 0.15, 'story-micro:number', 'two-equation number stories are head-sized', missing + ' of ' + total);
}
// angle-sum shapes (triangle, isosceles): always a chain; 180 and 360 are the only big constants, everything else head-sized
{
  let seen = 0, tri = 0, iso = 0;
  for (let i = 0; i < Math.max(N * 8, 600) && seen < Math.max(N, 150); i++) {
    const s = Stories.make('shape');
    if (!s.angle) continue;
    seen++;
    const isIso = /isosceles/i.test(s.text);
    if (isIso) iso++; else tri++;
    // the sum equation: its right side is read back from the printed correct option, not from the generator
    const sumOpt = s.eqs[1].options.find((o) => o.ok);
    ok(sumOpt.disp.R.length === 1 && f(sumOpt.disp.R[0].c) === 180, 'story-micro:angle', 'the sum line adds up to 180', JSON.stringify(sumOpt.disp.R));
    for (const stage of [1, 2, 3]) {
      const sc = Stories.microScript(s, stage);
      ok(!!sc, 'story-micro:angle', 'every triangle and isosceles story has the step-by-step chain (built so, not filtered)', stage + ': ' + strip(s.text));
      if (!sc) continue;
      const steps = sc.steps.map(L.present);
      // the first step names the fact, in the words a 13-year-old reads
      if (stage < 3) ok(/angles in a triangle add to 180°/.test(strip(steps[0].why || '')), 'story-micro:angle', 'the first step says the triangle fact', strip(steps[0].why || ''));
      const first = steps.find((x) => x.kind === 'show' || x.kind === 'pick');
      ok(!!first, 'story-micro:angle', 'has a first decision', strip(s.text));
    }
    // her answers are round tens and fit a triangle
    ok(['x', 'y'].every((v) => f(s.sol[v]) % 10 === 0 && f(s.sol[v]) > 0 && f(s.sol[v]) < 180), 'story-micro:angle', 'angles are round tens inside a triangle', JSON.stringify(s.sol));
    const p3 = Stories.partials(s);
    ok(!!p3 && p3.includes('= ' + f(s.sol.y)) && p3.includes('= ' + f(s.sol.x)), 'story-micro:angle', 'stage-3 partial results are in the last rung', String(p3));
    if (!isIso) {
      const nums = (strip(s.sentence).match(/\d+/g) || []).map(Number);
      ok(nums.length === 3 && nums[0] + nums[1] + nums[2] === 180, 'story-micro:angle', 'the three angles add to 180', strip(s.sentence));
    }
  }
  ok(tri >= 20 && iso >= 20, 'story-micro:angle', 'both angle shapes are generated', tri + ' triangle, ' + iso + ' isosceles');
}
for (const fam of ['relation', 'count-value', 'age', 'number']) ok((scriptedFams[fam] || 0) > N * 0.2, 'story-micro:' + fam, 'most rounds have the step-by-step chain', String(scriptedFams[fam] || 0));

/* ---------------- Line Lab and Crossing: her answer drawn ----------------
   Every drawing is rebuilt here from the numbers and the words of the button, with plain floats and no Linear.Pic:
   the right drawing is the truth, a wrong one is not, and each one matches what its own words say. */

const fz = (q) => (q ? f(q) : 0);
/** An equation as a float line: { vert, x } or { m, c }. Independent of Pic.line. */
const eqF = (e) => {
  const a = fz(e.co.x), b = fz(e.co.y), k = f(e.k);
  return Math.abs(b) < 1e-12 ? { vert: true, x: k / a } : { m: -a / b, c: k / b };
};
/** A drawing spec as a float line. */
const specF = (s) => (s.dx === 0 ? { vert: true, x: s.through.x } : { m: s.dy / s.dx, c: s.through.y - (s.through.x * s.dy) / s.dx });
const sameF = (u, v) => (u.vert ? !!v.vert && close(u.x, v.x) : !v.vert && close(u.m, v.m) && close(u.c, v.c));
const onF = (ln, p) => (ln.vert ? close(p.x, ln.x) : close(p.y, ln.m * p.x + ln.c));
const mcF = (m, c) => ({ m: f(m), c: f(c) });
const samePt = (s, p) => !!s && s.kind === 'point' && close(s.at.x, p.x) && close(s.at.y, p.y);

// typed m and c (Line Lab ① ②): her line is y = (her m)x + (her c), the right one y = mx + c
for (let i = 0; i < N; i++) {
  const { m, c } = L.mcLine({ frac: i % 2 === 0, cRange: 6 });
  const slips = [[L.neg(m), c], [m, L.neg(c)], [c, m], [L.Q(0), c], [m, L.Q(MathLab.rnd(-6, 6))], [L.Q(MathLab.rnd(-4, 4)), L.Q(MathLab.rnd(-6, 6))], [m, c]];
  if (!L.isZero(m)) slips.push([m, L.div(L.neg(c), m)]);
  for (const [gm, gc] of slips) {
    const p = L.readPicture(m, c, gm, gc);
    const same = L.eq(gm, m) && L.eq(gc, c);
    ok(sameF(specF(p.right), mcF(m, c)), 'draw-read', 'the right drawing is y = mx + c', L.qText(m) + ', ' + L.qText(c));
    ok(sameF(specF(p.yours), mcF(gm, gc)), 'draw-read', 'her drawing is y = (her m)x + (her c)', L.qText(gm) + ', ' + L.qText(gc));
    ok(same === sameF(specF(p.yours), specF(p.right)), 'draw-read', 'her line differs from the right one exactly when her answer does', L.qText(gm) + ', ' + L.qText(gc) + ' vs ' + L.qText(m) + ', ' + L.qText(c));
    if (!same) ok(p.see.length > 0, 'draw-read', 'a wrong line gets a sentence on what differs', L.qText(gm) + ', ' + L.qText(gc));
    // the sentence says the true thing: opposite directions are named, a shifted line is higher or lower
    if (!same && p.see) {
      const a = f(gm), b = f(m);
      if (a > 0 && b < 0) ok(/Your line goes up\. The right one goes down/.test(p.see), 'draw-read', 'sentence names the direction', p.see);
      if (a < 0 && b > 0) ok(/Your line goes down\. The right one goes up/.test(p.see), 'draw-read', 'sentence names the direction', p.see);
      if (close(a, b)) ok(f(gc) > f(c) ? /higher up/.test(p.see) : /lower down/.test(p.see), 'draw-read', 'sentence says which side it sits', p.see);
    }
  }
}

// the line the equation makes (Pic.line) and the line through two dots (Pic.twoDots)
for (let i = 0; i < N; i++) {
  const { eq: e, m, c } = L.mcLine({ frac: i % 3 === 0, cRange: 6 });
  ok(sameF(specF(L.Pic.line(e)), mcF(m, c)), 'draw-line', 'Pic.line of y = mx + c');
  const k = MathLab.rndNonZero(-6, 6);
  ok(sameF(specF(L.Pic.line(L.vertical(k))), { vert: true, x: k }), 'draw-line', 'x = k is straight up');
  ok(sameF(specF(L.Pic.line(L.horizontal(k))), { m: 0, c: k }), 'draw-line', 'y = k is flat');
  const P = { x: MathLab.rnd(-6, 6), y: MathLab.rnd(-6, 6) }, Qp = { x: MathLab.rnd(-6, 6), y: MathLab.rnd(-6, 6) };
  if (P.x === Qp.x && P.y === Qp.y) continue;
  const d = L.Pic.twoDots(P, Qp), ln = specF(d);
  ok(onF(ln, P) && onF(ln, Qp), 'draw-twodots', 'her line goes through both dots she tapped', JSON.stringify([P, Qp]));
  // wrong ≠ truth: her line is the right line exactly when both dots are on the right line
  const rl = specF(L.Pic.line(e));
  ok(sameF(ln, rl) === (onF(rl, P) && onF(rl, Qp)), 'draw-twodots', 'her line is the right line exactly when both dots are on the right line');
}

// Line Lab ⑤ special lines: each kind's drawing says what its label says; the right one is the line asked about
for (let i = 0; i < N; i++) {
  const k = MathLab.rndNonZero(-6, 6);
  const kinds = L.specialKinds(k);
  ok(kinds.length === 4 && new Set(kinds.map((x) => x.label)).size === 4, 'draw-kinds', 'four different kinds');
  for (const kd of kinds) {
    const ln = specF(kd.draw);
    const w = kd.label;
    if (/^Vertical/.test(w)) ok(ln.vert && close(ln.x, k), 'draw-kinds', 'vertical is straight up at x = k', JSON.stringify(ln));
    if (/^Horizontal/.test(w)) ok(!ln.vert && close(ln.m, 0) && close(ln.c, k), 'draw-kinds', 'horizontal is flat at y = k', JSON.stringify(ln));
    if (/^Slanted, through/.test(w)) ok(!ln.vert && !close(ln.m, 0) && close(ln.c, 0), 'draw-kinds', 'slanted through the origin', JSON.stringify(ln));
    if (/^Slanted, not/.test(w)) ok(!ln.vert && !close(ln.m, 0) && close(ln.c, k) && !onF(ln, { x: 0, y: 0 }), 'draw-kinds', 'slanted, misses the origin', JSON.stringify(ln));
    ok(sameF(specF(L.Pic.line(kd.e)), ln), 'draw-kinds', 'the kind draws its own line');
  }
  // wrong ≠ truth: no two kinds are the same line, so a wrong pick never hides behind the right one
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) ok(!sameF(specF(kinds[a].draw), specF(kinds[b].draw)), 'draw-kinds', 'two kinds draw one line', kinds[a].label + ' / ' + kinds[b].label);
}

// Crossing ③ intercept or crossing: each label's dot is where its words say, solved here by hand
for (let i = 0; i < N; i++) {
  const { e1, e2 } = L.graphPair({ frac: i % 4 === 0 });
  const fs = floatSolve(e1, e2, ['x', 'y']);
  const S = { x: L.Q(Math.round(fs.x)), y: L.Q(Math.round(fs.y)) };
  const A = [fz(e1.co.x), fz(e1.co.y), f(e1.k)], B = [fz(e2.co.x), fz(e2.co.y), f(e2.k)];
  ok(L.CROSS_LABELS.length === 5, 'draw-cross', 'five things the orange point can be');
  const cr = L.crossDraw(L.CROSS_LABELS[0], e1, e2, S);
  for (const lab of L.CROSS_LABELS) {
    const d = L.crossDraw(lab, e1, e2, S);
    let want;
    if (/two lines cross/.test(lab)) want = { x: fs.x, y: fs.y };
    else {
      const [a, b, k] = /line A/.test(lab) ? A : B;
      want = /x-axis/.test(lab) ? (Math.abs(a) < 1e-12 ? null : { x: k / a, y: 0 }) : (Math.abs(b) < 1e-12 ? null : { x: 0, y: k / b });
    }
    if (want) ok(samePt(d, want), 'draw-cross', 'the dot is where "' + lab + '" is', JSON.stringify(d) + ' vs ' + JSON.stringify(want));
    else ok(d && d.kind === 'tag', 'draw-cross', 'a line that never meets the axis says so');
    // the dot is on the line(s) its words name, and on the axis its words name
    if (want && /line A/.test(lab)) ok(close(A[0] * want.x + A[1] * want.y, A[2]), 'draw-cross', 'dot is on line A');
    if (want && /line B/.test(lab)) ok(close(B[0] * want.x + B[1] * want.y, B[2]), 'draw-cross', 'dot is on line B');
    if (want && /x-axis/.test(lab)) ok(want.y === 0, 'draw-cross', 'dot is on the x-axis');
    if (want && /y-axis/.test(lab)) ok(want.x === 0, 'draw-cross', 'dot is on the y-axis');
    // wrong ≠ truth: an intercept dot is the crossing dot only when the crossing really is on that axis
    if (lab !== L.CROSS_LABELS[0] && d.kind === 'point' && samePt(d, cr.at)) ok(cr.at.x === 0 || cr.at.y === 0, 'draw-cross', 'an intercept sits on the crossing only when the crossing is on an axis');
  }
}

// Crossing ④ how many: the claim is drawn as the words on its button, one row each
{
  const words = { one: 'Exactly one', none: 'None', infinite: 'Infinitely many' };
  const ds = Object.keys(words).map((k) => [k, L.countDraw(k)]);
  for (const [k, d] of ds) ok(d.kind === 'tag' && d.text === words[k], 'draw-count', 'the claim is its own words', JSON.stringify(d));
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) ok(ds[a][1].text !== ds[b][1].text && ds[a][1].at.y !== ds[b][1].at.y, 'draw-count', 'two claims share a row or words');
  for (let i = 0; i < N; i++) {
    const kind = i % 2 ? 'none' : 'infinite';
    const { e1, e2 } = L.specialPair(kind);
    const A = eqF(e1), B = eqF(e2);
    const parallel = A.vert ? !!B.vert : !B.vert && close(A.m, B.m);
    const same = parallel && (A.vert ? close(A.x, B.x) : close(A.c, B.c));
    const truth = !parallel ? 'one' : same ? 'infinite' : 'none';
    ok(truth === kind, 'draw-count', 'the pair is what the generator said', truth + ' vs ' + kind);
    for (const k of Object.keys(words)) if (k !== truth) ok(L.countDraw(k).text !== L.countDraw(truth).text, 'draw-count', 'a wrong claim differs from the truth');
  }
}

// Crossing ⑤ does it work: yes is the point she called the solution, no is a word; the right picture is the true solution
for (let i = 0; i < N; i++) {
  const { e1, e2, sol } = L.elimPair({ range: 6, maxCo: 5 });
  const fs = floatSolve(e1, e2, ['x', 'y']);
  const kind = ['right', 'one', 'swap', 'sign'][i % 4];
  let cand = sol;
  if (kind === 'one') cand = { x: L.add(sol.x, e1.co.y), y: L.sub(sol.y, e1.co.x) };
  else if (kind === 'swap') cand = { x: sol.y, y: sol.x };
  else if (kind === 'sign') cand = { x: L.neg(sol.x), y: sol.y };
  const cf = { x: f(cand.x), y: f(cand.y) };
  const A = [fz(e1.co.x), fz(e1.co.y), f(e1.k)], B = [fz(e2.co.x), fz(e2.co.y), f(e2.k)];
  const onA = close(A[0] * cf.x + A[1] * cf.y, A[2]), onB = close(B[0] * cf.x + B[1] * cf.y, B[2]);
  const pic = L.checkPicture(e1, e2, sol, cand);
  ok(pic.works === (onA && onB), 'draw-check', 'works means on both lines');
  ok(samePt(pic.yes, cf), 'draw-check', '"Yes" draws the point she called the solution');
  ok(pic.no.kind === 'tag' && pic.no.text === 'No', 'draw-check', '"No" is its own word');
  ok(samePt(pic.right, pic.works ? cf : { x: fs.x, y: fs.y }), 'draw-check', 'the right picture is the true solution', JSON.stringify(pic.right));
  // wrong ≠ truth: whichever answer is wrong draws something other than the right picture
  const wrong = pic.works ? pic.no : pic.yes;
  ok(wrong.kind !== 'point' || !samePt(pic.right, wrong.at), 'draw-check', 'the wrong answer draws the right picture');
  const sentence = L.missSentence(e1, e2, cand, ['①', '②']);
  if (onA && onB) ok(sentence === '', 'draw-check', 'a point on both lines has nothing to say');
  else if (onA) ok(/on line ①, but not on line ②/.test(sentence), 'draw-check', 'names the line it misses', sentence);
  else if (onB) ok(/on line ②, but not on line ①/.test(sentence), 'draw-check', 'names the line it misses', sentence);
  else ok(/neither/.test(sentence), 'draw-check', 'neither line', sentence);
}

// a tapped crossing (Crossing ①, ②, Mixed): the sentence names the line the point misses
for (let i = 0; i < N; i++) {
  const { e1, e2 } = L.graphPair({});
  const fs = floatSolve(e1, e2, ['x', 'y']);
  const p = { x: MathLab.rnd(-6, 6), y: MathLab.rnd(-6, 6) };
  const onA = onF(eqF(e1), p), onB = onF(eqF(e2), p);
  const s = L.missSentence(e1, e2, p);
  if (onA && onB) ok(s === '' && close(p.x, fs.x) && close(p.y, fs.y), 'draw-tap', 'both lines means it is the crossing');
  else if (onA) ok(/line A, but not on line B/.test(s), 'draw-tap', 'on A only', s);
  else if (onB) ok(/line B, but not on line A/.test(s), 'draw-tap', 'on B only', s);
  else ok(/neither/.test(s), 'draw-tap', 'on neither', s);
}

/* ---------------- report ---------------- */

if (failures.length) {
  console.log(failures.join('\n'));
  console.log('\nfailures by kind:');
  for (const [k, n] of Object.entries(counts)) console.log(`  ${k}: ${n}`);
  console.log(`\n${checks} checks, ${Object.values(counts).reduce((a, b) => a + b, 0)} failed`);
  process.exit(1);
}
console.log(`${checks} checks — all clear`);
