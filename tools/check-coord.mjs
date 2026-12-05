/**
 * Check of the coordinate-geometry chapter: shared/coord.js, turn.js and writer.js, every round
 * of Point Lab, Turn It and Line Writer.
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
const { Coord: C, Linear: L, Turn: T, Writer: W } = new Function(
  ['engine.js', 'linear.js', 'coord.js', 'turn.js', 'writer.js'].map(src).join('\n') + '\nreturn { MathLab, Linear, Coord, Turn, Writer };',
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
    default: return turnTruth(r, q);
  }
}

/** Line Writer. Equations are read back from the text she sees, through the parser, then floats. */
function fromText(text) {
  const e = L.parseEquation(text.replace(/<[^>]+>/g, ''));
  if (!e) throw new Error('cannot read back: ' + text);
  return { a: f(e.co.x || 0), b: f(e.co.y || 0), d: f(e.k) };
}
/** Smallest whole a, b, d with the same line, a positive (a search, not the library's normal()). */
function wholeForm({ a, b, d }) {
  for (let k = 1; k <= 1000; k++) {
    const v = [a * k, b * k, d * k];
    if (!v.every((x) => close(x, Math.round(x)))) continue;
    let [A, B, D] = v.map(Math.round);
    let g = 0;
    for (const x of [A, B, D]) { let y = Math.abs(x), z = g; while (y) [z, y] = [y, z % y]; g = z; }
    [A, B, D] = [A / g, B / g, D / g];
    if (A < 0 || (A === 0 && B < 0)) [A, B, D] = [-A, -B, -D];
    return { shape: 'general', a: A, b: B, d: D };
  }
  throw new Error('no whole form');
}
const through = (P, m, x = 'x', y = 'y') => ({ pts: [{ [x]: P.x, [y]: P.y }, { [x]: P.x + 1, [y]: P.y + m }] });
function writerTruth(r, q) {
  switch (r.level) {
    case 'read': {
      const { a, b, d } = fromText(r.text);
      if (q.id === 'm') return -a / b;
      if (q.id === 'c') return d / b;
      return r.change === 'c' ? 'slides' : 'turns';
    }
    case 'form': {
      const l = fromText(r.text);
      return q.id === 'toGeneral' ? wholeForm(l) : { shape: 'mc', m: -l.a / l.b, c: l.d / l.b };
    }
    case 'intercepts': {
      const { a, b, d } = fromText(r.text);
      return q.id === 'xint' ? { x: d / a, y: 0 } : { x: 0, y: d / b };
    }
    case 'point': {
      const m = f(r.m);
      return q.id === 'c' ? r.P.y - m * r.P.x : through(r.P, m);
    }
    case 'two': case 'graph': {
      const m = (r.B.y - r.A.y) / (r.B.x - r.A.x);
      if (q.id === 'grad') return m;
      if (q.id === 'c') return r.A.y - m * r.A.x;
      return { pts: [{ x: r.A.x, y: r.A.y }, { x: r.B.x, y: r.B.y }] };
    }
    case 'through': {
      let g, P;
      if (r.kind === 'bisector') {
        P = { x: (r.A.x + r.B.x) / 2, y: (r.A.y + r.B.y) / 2 };
        g = (r.B.y - r.A.y) / (r.B.x - r.A.x);
        if (q.id === 'mid') return P;
      } else {
        const l = fromText(r.text);
        g = -l.a / l.b; P = r.P;
      }
      const w = r.kind === 'parallel' ? g : -1 / g;
      if (q.id === 'gradL') return g;
      if (q.id === 'want') return w;
      if (q.id === 'c') return P.y - w * P.x;
      return through(P, w);
    }
    case 'story': {
      const rate = r.readings ? (r.v2 - r.v1) / (r.t2 - r.t1) : r.rate;
      const start = r.readings ? r.v1 - rate * r.t1 : r.S;
      if (q.id === 'start') return start;
      if (q.id === 'rate') return rate;
      return { pts: [{ [r.x]: 0, [r.y]: start }, { [r.x]: 1, [r.y]: start + rate }] };
    }
    default: throw new Error('no independent truth for ' + r.level + ':' + q.id);
  }
}

/** Turn It. A quarter turn by the rotation matrix, not by "flip and change the sign". */
const slope = (dx, dy) => (dx === 0 ? 'undef' : dy / dx);
const perpOf = (g) => (g === 'undef' ? 0 : g === 0 ? 'undef' : -1 / g);
function valueOf(r) {                                      // ③: the number she is shown, from its parts
  if (r.kind === 'undefined') return 'undef';
  if (r.kind === 'zero') return 0;
  if (r.kind === 'fraction') return r.p / r.q;
  return r.sign * (r.whole + r.p / r.q);
}
function turnTruth(r, q) {
  const rot = (x, y) => [Math.round(x * Math.cos(Math.PI / 2) - y * Math.sin(Math.PI / 2)), Math.round(x * Math.sin(Math.PI / 2) + y * Math.cos(Math.PI / 2))];
  switch (`${r.level}:${q.id}`) {
    case 'parallel:gradL': case 'parallel:parallel': return slope(r.B.x - r.A.x, r.B.y - r.A.y);
    case 'turn:newx': return rot(r.B.x - r.A.x, r.B.y - r.A.y)[0];
    case 'turn:newy': return rot(r.B.x - r.A.x, r.B.y - r.A.y)[1];
    case 'turn:perp': { const [x, y] = rot(r.B.x - r.A.x, r.B.y - r.A.y); return slope(x, y); }
    case 'reciprocal:tofrac': return valueOf(r);
    case 'reciprocal:flip': return 1 / valueOf(r);
    case 'reciprocal:perp': return perpOf(valueOf(r));
    case 'equation:gradL': return r.form === 'general' ? -r.a / r.b : r.m;
    case 'equation:want': { const g = r.form === 'general' ? -r.a / r.b : r.m; return r.want === 'parallel' ? g : perpOf(g); }
    case 'findk:need': { const g = r.g.n / r.g.d; return r.want === 'parallel' ? g : perpOf(g); }
    case 'findk:step': return truthOf({ ...r, level: 'find' }, q);
    case 'findk:direction': return truthOf({ ...r, level: 'find' }, q);
    case 'check:g1': return -r.a1 / r.b1;
    case 'check:g2': return -r.a2 / r.b2;
    case 'check:product': return (-r.a1 / r.b1) * (-r.a2 / r.b2);
    case 'check:verdict': return r.a1 * r.a2 + r.b1 * r.b2 === 0 ? 'perpendicular' : r.a1 * r.b2 === r.a2 * r.b1 ? 'parallel' : 'neither';
    default: return writerTruth(r, q);
  }
}

/** Does an option's value equal the truth? Own comparison per kind, floats only. */
function same(kind, val, truth) {
  if (kind === 'tag') return val === truth;
  if (kind === 'onpoint') {                                         // the point lies on the line through A and B
    const [P0, P1] = truth.pts;
    return close((P1.x - P0.x) * (f(val.y) - P0.y) - (P1.y - P0.y) * (f(val.x) - P0.x), 0);
  }
  if (kind === 'line') {                                            // both truth points satisfy it, and it is a real line
    const vars = Object.keys(truth.pts[0]);
    if (Object.keys(val.co).some((v) => !vars.includes(v) && f(val.co[v]) !== 0)) return false;
    if (vars.every((v) => !val.co[v] || f(val.co[v]) === 0)) return false;
    return truth.pts.every((p) => close(vars.reduce((acc, v) => acc + (val.co[v] ? f(val.co[v]) : 0) * p[v], 0), f(val.k)));
  }
  if (kind === 'form') {
    if (val.shape !== truth.shape) return false;
    return truth.shape === 'general' ? val.a === truth.a && val.b === truth.b && val.d === truth.d
      : close(f(val.m), truth.m) && close(f(val.c), truth.c);
  }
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

const turnTrapsSeen = new Set(), writerTrapsSeen = new Set();
for (const [rounds, seen] of [[C.ROUNDS, trapsSeen], [T.ROUNDS, turnTrapsSeen], [W.ROUNDS, writerTrapsSeen]]) for (const [level, make] of Object.entries(rounds)) {
  for (const stage of [1, 2, 3]) {
    for (let i = 0; i < N; i++) {
      const where = `${level} stage ${stage}`;
      let r;
      try { r = make(stage); } catch (e) { ok(false, where, 'threw ' + e.message); continue; }
      ok(r.qs.length > 0, where, 'no questions');
      if (r.A) ok(!(r.A.x === r.B.x && r.A.y === r.B.y), where, 'A and B are the same point');
      if (r.P && r.dx !== undefined && level === 'parallel') ok(onGrid({ x: r.P.x + r.dx, y: r.P.y + r.dy }), where, 'the parallel step leaves the grid');
      if (level === 'through' && r.kind === 'parallel') { const l = fromText(r.text); ok(!close(l.a * r.P.x + l.b * r.P.y, l.d), where, 'P is on L: the parallel line would be L itself'); }
      if (level === 'parallel') ok((r.P.x - r.A.x) * r.dy !== (r.P.y - r.A.y) * r.dx, where, 'P is on L: the parallel line would be L itself');
      if (level === 'check' && r.truth === 'parallel') ok(r.d2 * r.a1 !== r.d1 * r.a2, where, 'the two parallel lines are the same line');
      for (const p of [r.A, r.B, r.C, r.M, r.goal, r.P, r.T].filter(Boolean)) ok(onGrid(p), where, 'point off the grid ' + JSON.stringify(p));
      if (level === 'triangle') {
        const cr = (r.B.x - r.A.x) * (r.C.y - r.A.y) - (r.C.x - r.A.x) * (r.B.y - r.A.y);
        ok(cr !== 0, where, 'the three corners are on one line');
      }
      for (const q of r.qs) {
        const w = `${where} ${q.id}`;
        if (q.kind === 'typed') {
          // the gradient AB must have: from the round's own m in Point Lab, from the statement in Turn It
          const m = level === 'findk' ? turnTruth(r, { id: 'need' }) : f(r.m);
          ok(close(gradientWith(r, f(q.truth)), m), w, `a = ${f(q.truth)} does not give gradient ${m}: ${r.statement}`);
          for (const t of q.typed) {
            seen.add('typed:' + t.trap);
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
        for (const o of q.opts) if (!o.ok) { ok(!!o.trap, w, 'a wrong option without a trap name'); seen.add(o.trap); }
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

for (let i = 0; i < N * 3; i++) {
  const r = T.mistakeRound();
  const wrong = r.lines.filter((l) => {
    const [a, b] = l.args.map(f);
    const c = f(l.claim);
    switch (l.op) {                                                  // recomputed here, floats only
      case 'neg': return !close(c, -a);
      case 'divq': return !close(c, a / b);
      case 'recip': return !close(c, 1 / a);
      case 'perp': return !close(c * a, -1);
      default: return true;
    }
  });
  ok(wrong.length === 1, `turn mistake ${r.topic}`, `${wrong.length} wrong lines in: ${r.title} | ${r.lines.map((l) => l.text).join(' | ')}`);
  ok(r.lines.filter((l) => !T.lineRight(l)).length === 1, `turn mistake ${r.topic}`, 'Turn.lineRight disagrees on which line is wrong');
}

for (let i = 0; i < N * 3; i++) {
  const r = W.mistakeRound();
  const wrong = r.lines.filter((l) => {
    const [a, b] = l.args;
    switch (l.op) {                                                  // recomputed here, plain numbers
      case 'mul': return l.claim !== a * b;
      case 'sub': return l.claim !== a - b;
      case 'neg': return l.claim !== -a;
      case 'final': return !(l.claim[0] === a && l.claim[1] === b);
      default: return true;
    }
  });
  ok(wrong.length === 1, `writer mistake ${r.topic}`, `${wrong.length} wrong lines in: ${r.title} | ${r.lines.map((l) => l.text).join(' | ')}`);
  ok(r.lines.filter((l) => !W.lineRight(l)).length === 1, `writer mistake ${r.topic}`, 'Writer.lineRight disagrees on which line is wrong');
  for (const l of r.lines) if (l.op === 'final') {                  // the text must say what the line claims
    const e = L.parseEquation(l.text);
    ok(e && close(-f(e.co.x || 0) / f(e.co.y), l.claim[0]) && close(f(e.k) / f(e.co.y), l.claim[1]), `writer mistake ${r.topic}`, 'final line text does not match its claim: ' + l.text);
  }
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

const EXPECTED_TURN = ['same-gradient', 'sign-only', 'flip-only', 'parallel-sign', 'parallel-flipped', 'parallel-is-perpendicular',
  'run-over-rise', 'gradient-sign', 'vertical-zero', 'flat-undefined',
  'swap-no-sign', 'same-step', 'sign-no-swap', 'sign-on-both',
  'mixed-part-only', 'mixed-digits', 'not-flipped', 'flip-changed-sign',
  'rearrange-sign', 'b-over-a', 'intercept-not-gradient', 'first-number',
  'product-sign', 'added-gradients', 'said-perpendicular', 'said-parallel', 'said-neither',
  // ⑤ Find k reuses Point Lab's find round
  'direction-guess', 'step-sign', 'gradient-flipped', 'forgot-gradient', 'typed:step-sign', 'typed:stopped-at-step', 'typed:gradient-flipped'];
for (const t of EXPECTED_TURN) ok(turnTrapsSeen.has(t), 'turn traps', `trap "${t}" never offered`);
for (const t of turnTrapsSeen) ok(EXPECTED_TURN.includes(t), 'turn traps', `trap "${t}" offered but not on the list here`);

const EXPECTED_WRITER = ['first-number', 'c-is-m', 'bracket-not-expanded', 'zero-c-as-1', 'not-divided', 'gradient-sign', 'c-sign',
  'm-slides', 'c-turns', 'fraction-one-term', 'x-negative', 'rearrange-sign', 'b-over-a',
  'coords-swapped', 'intercepts-swapped', 'intercept-sign', 'swapped-xy', 'c-is-y', 'm-c-swapped',
  'run-over-rise', 'subtraction-order', 'not-on-line', 'x-intercept-read', 'misread',
  'half-difference', 'not-halved', 'kept-L-numbers', 'not-through-midpoint', 'same-line',
  'same-gradient', 'sign-only', 'flip-only', 'parallel-sign', 'parallel-flipped', 'parallel-is-perpendicular',
  'start-at-1', 'start-is-first-reading', 'rate-sign', 'rate-not-divided'];
for (const t of EXPECTED_WRITER) ok(writerTrapsSeen.has(t), 'writer traps', `trap "${t}" never offered`);
for (const t of writerTrapsSeen) ok(EXPECTED_WRITER.includes(t), 'writer traps', `trap "${t}" offered but not on the list here`);

if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`\n${Object.values(counts).reduce((a, b) => a + b, 0)} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`${checks} checks — all clear`);
