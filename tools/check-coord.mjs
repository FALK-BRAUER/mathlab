/**
 * Check of the coordinate-geometry chapter: shared/coord.js and every Point Lab round.
 *
 *   node tools/check-coord.mjs [samples]
 *
 * Every fact is computed twice: once by Coord, once here in plain floats with no Coord or
 * Linear involved (right angles by the dot product, not Pythagoras; the midpoint by working
 * back to the other end; a found coordinate by putting it back into the gradient). Then for
 * every question in every round, at every stage:
 *   - exactly one option is marked right, and it is the only one equal to the truth
 *   - no two options show the same text or mean the same value
 *   - every typed trap is really wrong
 *   - every point she has to tap is on the grid
 * and every "find the mistake" has exactly one wrong line. Every trap the game names must
 * turn up at least once, so a trap that can never be offered is a failure, not a silence.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(here, '..', 'shared', f), 'utf8');
const { Coord: C, Linear: L } = new Function(
  src('engine.js') + '\n' + src('linear.js') + '\n' + src('coord.js') + '\nreturn { MathLab, Linear, Coord };',
)();

const N = Number(process.argv[2] || 400);
const failures = [];
const counts = {};
let checks = 0;
const ok = (cond, where, msg) => {
  checks++;
  if (cond) return;
  counts[where] = (counts[where] || 0) + 1;
  if (counts[where] <= 3) failures.push(`${where}: ${msg}`);
};

const f = (v) => (v && typeof v === 'object' && 'n' in v ? v.n / v.d : v);
const close = (a, b) => Math.abs(a - b) < 1e-9;
const strip = (h) => String(h).replace(/<[^>]+>/g, '|');

/* ---------------- exact maths, two ways ---------------- */

for (let M = 0; M <= 400; M++) {
  const s = C.sqfree(M);
  let k = 1;
  for (let j = 1; j * j <= M; j++) if (M % (j * j) === 0) k = j;          // biggest square factor, by brute force
  const r = M === 0 ? 1 : M / (k * k);
  ok(M === 0 ? s.k === 0 : s.k === k && s.r === r, 'sqfree', `${M} → ${s.k}√${s.r}, expected ${k}√${r}`);
  ok(C.square(s) === M, 'sqfree', `${M}: square back gives ${C.square(s)}`);
}
ok(C.surdText(C.sqfree(68)) === '2√17', 'surdText', '√68 should read 2√17, got ' + C.surdText(C.sqfree(68)));
ok(C.surdText(C.sqfree(25)) === '5', 'surdText', '√25 should read 5');
ok(C.surdText(C.sqfree(17)) === '√17', 'surdText', '√17 should read √17');

const rp = () => ({ x: Math.floor(Math.random() * 13) - 6, y: Math.floor(Math.random() * 13) - 6 });
for (let i = 0; i < N * 5; i++) {
  const A = rp(), B = rp(), D = rp();
  ok(C.dist2(A, B) === Math.round(Math.hypot(B.x - A.x, B.y - A.y) ** 2), 'dist2', `${JSON.stringify([A, B])}`);
  const M = C.midpoint(A, B);
  ok(close(2 * f(M.x) - A.x, B.x) && close(2 * f(M.y) - A.y, B.y), 'midpoint', `M of ${JSON.stringify([A, B])} does not lead back to B`);
  if (A.x === B.x && A.y === B.y) continue;
  const g = C.gradient(A, B);
  if (A.x === B.x) ok(C.isUndef(g), 'gradient', `vertical ${JSON.stringify([A, B])} should be undefined`);
  else {
    ok(!C.isUndef(g) && g.n * (B.x - A.x) === g.d * (B.y - A.y), 'gradient', `${JSON.stringify([A, B])} → ${g.n}/${g.d}`);
    const p = C.perpendicular(g);
    if (g.n === 0) ok(C.isUndef(p), 'perpendicular', 'flat line: perpendicular should be undefined');
    else ok(!C.isUndef(p) && close(f(p) * f(g), -1), 'perpendicular', `${g.n}/${g.d} → ${p.n}/${p.d}`);
  }
  // triangle: right angle by dot product at each corner, equal sides by own lengths
  const cross = (B.x - A.x) * (D.y - A.y) - (D.x - A.x) * (B.y - A.y);
  if (cross === 0) continue;
  const t = C.triangle(A, B, D);
  const dot = (P, Q, R) => (Q.x - P.x) * (R.x - P.x) + (Q.y - P.y) * (R.y - P.y);
  const at = dot(A, B, D) === 0 ? 'A' : dot(B, A, D) === 0 ? 'B' : dot(D, A, B) === 0 ? 'C' : null;
  ok(t.rightAt === at, 'triangle', `${JSON.stringify([A, B, D])}: right angle ${t.rightAt}, dot product says ${at}`);
  const ls = [[A, B], [B, D], [D, A]].map(([P, Q]) => (Q.x - P.x) ** 2 + (Q.y - P.y) ** 2);
  ok(t.isosceles === (ls[0] === ls[1] || ls[1] === ls[2] || ls[2] === ls[0]), 'triangle', `${JSON.stringify([A, B, D])}: isosceles ${t.isosceles}`);
  ok(!t.equilateral, 'triangle', 'an equilateral triangle on grid points cannot exist');
}

/* ---------------- every round, every stage ---------------- */

const trapsSeen = new Set();
const onGrid = (p) => Math.abs(f(p.x)) <= 6 && Math.abs(f(p.y)) <= 6;
const kindTruth = (A, B, D) => {
  const dot = (P, Q, R) => (Q.x - P.x) * (R.x - P.x) + (Q.y - P.y) * (R.y - P.y);
  const right = dot(A, B, D) === 0 || dot(B, A, D) === 0 || dot(D, A, B) === 0;
  const ls = [[A, B], [B, D], [D, A]].map(([P, Q]) => Math.hypot(Q.x - P.x, Q.y - P.y));
  const iso = close(ls[0], ls[1]) || close(ls[1], ls[2]) || close(ls[2], ls[0]);
  return right ? (iso ? 'right-iso' : 'right') : iso ? 'iso' : 'scalene';
};

/** The truth for one question, computed here from the round's points, not from Coord. */
function truthOf(r, q) {
  const { A, B } = r;
  switch (`${r.level}:${q.id}`) {
    case 'distance:xstep': return Math.abs(B.x - A.x);
    case 'distance:ystep': return Math.abs(B.y - A.y);
    case 'distance:length': case 'distance:simplify': return (B.x - A.x) ** 2 + (B.y - A.y) ** 2;   // compared as squares
    case 'middle:midx': return (A.x + B.x) / 2;
    case 'middle:midy': return (A.y + B.y) / 2;
    case 'middle:mid': return { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    case 'steps:goal': return r.quarter
      ? { x: r.given.A.x + (r.given.E.x - r.given.A.x) / 4, y: r.given.A.y + (r.given.E.y - r.given.A.y) / 4 }
      : { x: 2 * r.given.M.x - r.given.P.x, y: 2 * r.given.M.y - r.given.P.y };
    case 'steep:xstep': return B.x - A.x;
    case 'steep:ystep': return B.y - A.y;
    case 'steep:gradient': return B.x === A.x ? 'undef' : (B.y - A.y) / (B.x - A.x);
    case 'find:step': return r.unknown === 'x2' ? B.x - A.x : B.y - A.y;
    case 'find:direction': return r.unknown === 'x2' ? (B.x > A.x ? 'right' : 'left')
      : r.unknown === 'y2' ? (B.y > A.y ? 'higher' : 'lower') : (A.y > B.y ? 'higher' : 'lower');
    case 'triangle:kind': return kindTruth(r.A, r.B, r.C);
    case 'triangle:corner': {
      const dot = (P, Q, R) => (Q.x - P.x) * (R.x - P.x) + (Q.y - P.y) * (R.y - P.y);
      return dot(r.A, r.B, r.C) === 0 ? 'A' : dot(r.B, r.A, r.C) === 0 ? 'B' : 'C';
    }
    default: throw new Error('no independent truth for ' + r.level + ':' + q.id);
  }
}

/** Does an option's value equal the truth? Own comparison per kind, floats only. */
function same(kind, val, truth) {
  if (kind === 'tag') return val === truth;
  if (kind === 'point') return close(f(val.x), truth.x) && close(f(val.y), truth.y);
  if (kind === 'gradient') return truth === 'undef' ? !!val.undef : !val.undef && close(f(val), truth);
  return close(f(val), truth);                                    // num and surd (as squares)
}

/** Put a found coordinate back in and see whether the gradient comes out right. */
function gradientWith(r, a) {
  const A = { ...r.A }, B = { ...r.B };
  if (r.unknown === 'y2') B.y = a; else if (r.unknown === 'x2') B.x = a; else A.y = a;
  return B.x === A.x ? NaN : (B.y - A.y) / (B.x - A.x);
}

for (const [level, make] of Object.entries(C.ROUNDS)) {
  for (const stage of [1, 2, 3]) {
    for (let i = 0; i < N; i++) {
      const where = `${level} stage ${stage}`;
      let r;
      try { r = make(stage); } catch (e) { ok(false, where, 'threw ' + e.message); continue; }
      ok(r.qs.length > 0, where, 'no questions');
      ok(!(r.A.x === r.B.x && r.A.y === r.B.y), where, 'A and B are the same point');
      for (const p of [r.A, r.B, r.C, r.M, r.goal].filter(Boolean)) ok(onGrid(p), where, 'point off the grid ' + JSON.stringify(p));
      if (level === 'triangle') {
        const cr = (r.B.x - r.A.x) * (r.C.y - r.A.y) - (r.C.x - r.A.x) * (r.B.y - r.A.y);
        ok(cr !== 0, where, 'the three corners are on one line');
      }
      for (const q of r.qs) {
        const w = `${where} ${q.id}`;
        if (q.kind === 'typed') {
          const m = f(r.m);
          ok(close(gradientWith(r, f(q.truth)), m), w, `a = ${f(q.truth)} does not give gradient ${m}: ${r.statement}`);
          for (const t of q.typed) {
            trapsSeen.add('typed:' + t.trap);
            ok(!close(gradientWith(r, f(t.val)), m), w, `typed trap ${t.trap} = ${f(t.val)} is right after all: ${r.statement}`);
          }
          continue;
        }
        const truth = truthOf(r, q);
        const hits = q.opts.filter((o) => same(q.kind, o.val, truth));
        ok(q.opts.length >= 2, w, 'fewer than two options');
        ok(q.opts.filter((o) => o.ok).length === 1, w, 'not exactly one option marked right');
        ok(hits.length === 1 && hits[0].ok, w, `options equal to the truth: ${hits.map((o) => strip(o.text)).join(', ')}; marked: ${q.opts.filter((o) => o.ok).map((o) => strip(o.text))}`);
        ok(new Set(q.opts.map((o) => strip(o.text))).size === q.opts.length, w, 'two options show the same text: ' + q.opts.map((o) => strip(o.text)).join(' / '));
        ok(q.opts.every((o) => o.why), w, 'an option without a reason');
        for (const o of q.opts) if (!o.ok) { ok(!!o.trap, w, 'a wrong option without a trap name'); trapsSeen.add(o.trap); }
        if (q.tap) ok(onGrid(truth), w, 'the point to tap is off the grid');
      }
    }
  }
}

for (let i = 0; i < N * 3; i++) {
  const r = C.mistakeRound();
  const wrong = r.lines.filter((l) => {
    const [a, b] = l.args.map(f);
    const c = Array.isArray(l.claim) ? null : f(l.claim);
    switch (l.op) {                                                  // recomputed here, floats only
      case 'sub': return !close(c, a - b);
      case 'subf': return !close(c, a - b);
      case 'add': return !close(c, a + b);
      case 'sqsum': return !close(c, a * a + b * b);
      case 'root': return !close(c, a);                              // the claim is the length squared
      case 'half': return !close(c, (a + b) / 2);
      case 'div': case 'divq': return !close(c, a / b);
      case 'mulq': return !close(c, a * b);
      case 'point': return false;
      default: return true;
    }
  });
  ok(wrong.length === 1, `mistake ${r.topic}`, `${wrong.length} wrong lines in: ${r.title} | ${r.lines.map((l) => l.text).join(' | ')}`);
  ok(r.lines.filter((l) => !C.lineRight(l)).length === 1, `mistake ${r.topic}`, 'Coord.lineRight disagrees on which line is wrong');
}

/* ---------------- every named trap must be reachable ---------------- */

const EXPECTED = ['across-up-swapped', 'added-coords', 'counted-dots', 'added-legs', 'forgot-root', 'root-of-legs',
  'subtracted-squares', 'surd-square-out', 'surd-dropped-k', 'surd-swapped', 'half-difference', 'no-halve',
  'coordinates-swapped', 'midpoint-of-given', 'wrong-side', 'step-not-point', 'added-points', 'midpoint-not-quarter',
  'wrong-end', 'step-sign', 'vertical-zero', 'vertical-rise', 'flat-undefined', 'flat-run', 'run-over-rise',
  'gradient-sign', 'undefined-guess', 'direction-guess', 'gradient-flipped', 'forgot-gradient',
  'isosceles-means-right', 'triangle-kind', 'right-angle-on-longest',
  // what she can type in Find a: each must survive the filter that drops a "trap" equal to the answer
  'typed:step-sign', 'typed:stopped-at-step', 'typed:gradient-flipped'];
for (const t of EXPECTED) ok(trapsSeen.has(t), 'traps', `trap "${t}" never offered`);
for (const t of trapsSeen) ok(EXPECTED.includes(t), 'traps', `trap "${t}" offered but not on the list here`);

if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`\n${Object.values(counts).reduce((a, b) => a + b, 0)} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`${checks} checks — all clear`);
