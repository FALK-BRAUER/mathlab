/**
 * Check of the coordinate-geometry chapter: shared/coord.js, turn.js, writer.js and rules.js, every
 * round of Point Lab, Turn It, Line Writer and Rule Finder.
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
const { Coord: C, Linear: L, Turn: T, Writer: W, Rules: RF, Grid: G } = new Function(
  ['engine.js', 'linear.js', 'grid.js', 'coord.js', 'turn.js', 'writer.js', 'rules.js'].map(src).join('\n') + '\nreturn { MathLab, Linear, Grid, Coord, Turn, Writer, Rules };',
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
    case 'find:letter': case 'findk:letter': {
      // read back from the statement the player sees: which place of which bracket holds the letter k
      const m = /([AB])\(([^,()]+), ([^()]+)\)/g;
      for (const [, , x, y] of r.statement.matchAll(m)) { if (y.trim() === 'k') return 'high'; if (x.trim() === 'k') return 'across'; }
      throw new Error('no k in ' + r.statement);
    }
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

/** The "move the x-term across" line of ax + by = d, written here on its own: "4y = −x − 2". */
function fmtMove({ a, b, d }) {
  const t = (k, v) => (k === 1 ? '' : k === -1 ? '−' : k < 0 ? '−' + -k : '' + k) + v;
  return t(b, 'y') + ' = ' + t(-a, 'x') + (d < 0 ? ' − ' + -d : ' + ' + d);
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
      if (q.id === 'grad') return -l.a / l.b;
      if (q.id === 'move') return fmtMove(l);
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
    case 'findk:letter': return truthOf({ ...r, level: 'find' }, q);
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

/** Every string Line Writer can show, with markup dropped. A plain "1/3x" reads as 1/(3x). */
const BARE_FRACTION = /\d\/\d+[a-z]/;
function shownStrings(v, key, out = []) {
  if (typeof v === 'string') out.push(key === 'text' && W.disp ? W.disp(v) : v);
  else if (Array.isArray(v)) v.forEach((x) => shownStrings(x, key, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'val' && k !== 'truth') shownStrings(x, k, out);
  return out;
}
const bareFraction = (r) => shownStrings(r, '').map((t) => t.replace(/<[^>]*>/g, '')).find((t) => BARE_FRACTION.test(t));

/* ---------------- Stuck? ladders (Line Writer) ----------------
   Every question carries three rungs of at most 25 words. Rungs 1 and 2 must not hold the answer, rung 3
   must. Judged here without Writer's own text: the truth comes from writerTruth, a number is turned into
   text by a search for a small denominator, and an equation is read back through the parser and tested
   against the two points of the truth, so "y = 2x + 2" and "y = 2x+2" are the same and "y = 2x + 3" is not. */
const plainText = (h) => String(h).replace(/<span class="frac"><span class="num">([^<]*)<\/span><span class="den">([^<]*)<\/span><\/span>/g, '$1/$2')
  .replace(/<[^>]+>/g, '').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
const asFrac = (v) => { for (let d = 1; d <= 12; d++) if (close(v * d, Math.round(v * d))) return String(Math.round(v * d)) + (d === 1 ? '' : '/' + d); return String(v); };
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fragments = (say) => plainText(say).split(/\.\s+|\.$/).filter(Boolean).flatMap((t) => [t, ...t.split(': ')]);
const lastFragment = (say) => { const t = plainText(say).split(/\.\s+|\.$/).filter(Boolean).pop(); return t.split(': ').pop(); };
const lowerKeys = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
function equationOf(frag) { try { return L.parseEquation(frag.toLowerCase()); } catch { return null; } }
/** Is this fragment the equation the truth asks for? */
function isTheEquation(kind, frag, truth) {
  if (kind === 'line') {
    const e = equationOf(frag);
    return !!e && same('line', e, { pts: truth.pts.map(lowerKeys) });
  }
  if (!/=/.test(frag) || (truth.shape === 'mc' && !/^y\s*=/.test(frag))) return false;
  let t;
  try { t = fromText(frag); } catch { return false; }
  return truth.shape === 'general' ? close(t.a, truth.a) && close(t.b, truth.b) && close(t.d, truth.d)
    : close(-t.a / t.b, truth.m) && close(t.d / t.b, truth.c);
}
const points = (say) => [...plainText(say).matchAll(/\((-?\d+), (-?\d+)\)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
/** Does the rung give the answer away? Numbers are only named as the answer ("m = 2", "÷ … = 2"), never as one of her own numbers. */
function givesAnswer(kind, say, truth) {
  const text = plainText(say);
  if (kind === 'num' || kind === 'gradient') {
    const a = reEsc(asFrac(truth));
    return new RegExp('(?:\\b(?:m|c|gradient|y-intercept|start|rate)\\b\\s*(?:=|is)\\s*|÷[^.=]*=\\s*)\\(?' + a + '\\)?(?!\\d|[/.]\\d)').test(text);
  }
  if (kind === 'point') return text.replace(/\s/g, '').includes(`(${asFrac(truth.x)},${asFrac(truth.y)})`);
  if (kind === 'tag') return text.includes(String(truth).replace(/−/g, '-'));
  if (kind === 'onpoint') return points(say).some((p) => same('onpoint', p, truth));
  return fragments(say).some((fr) => isTheEquation(kind, fr, truth));
}
/** Does the rung hold the answer? Numbers: as a whole number or fraction, not inside another. */
function holdsAnswer(kind, say, truth) {
  const text = plainText(say);
  if (kind === 'num' || kind === 'gradient') {
    const a = asFrac(truth);
    return new RegExp('(?<![\\d./' + (a.startsWith('-') ? '' : '-') + '])' + reEsc(a) + '(?!\\d|[/.]\\d)').test(text);
  }
  if (kind === 'point') return text.replace(/\s/g, '').includes(`(${asFrac(truth.x)},${asFrac(truth.y)})`);
  if (kind === 'tag') return text.includes(String(truth).replace(/−/g, '-'));
  if (kind === 'onpoint') return points(say).some((p) => same('onpoint', p, truth));
  return isTheEquation(kind, lastFragment(say), truth);
}
const RUNG_WORDS = 25;
function checkRungs(w, q, truth) {
  ok(Array.isArray(q.rungs) && q.rungs.length === 3, w, `${(q.rungs || []).length} rungs, not 3`);
  if (!q.rungs || q.rungs.length !== 3) return;
  q.rungs.forEach((g, i) => {
    const t = plainText(g.say || '');
    ok(t.split(' ').filter(Boolean).length >= 4 && typeof g.look === 'string', w + ` rung ${i + 1}`, 'empty rung: "' + t + '"');
    ok(t.split(' ').filter(Boolean).length <= RUNG_WORDS, w + ` rung ${i + 1}`, `${t.split(' ').length} words: ${t}`);
    if (i < 2) ok(!givesAnswer(q.kind, g.say || '', truth), w + ` rung ${i + 1}`, 'gives the answer away: ' + t);
  });
  ok(holdsAnswer(q.kind, q.rungs[2].say || '', truth), w + ' rung 3', 'does not give the answer: ' + plainText(q.rungs[2].say || ''));
}
const turnTrapsSeen = new Set(), writerTrapsSeen = new Set();
for (const [rounds, seen] of [[C.ROUNDS, trapsSeen], [T.ROUNDS, turnTrapsSeen], [W.ROUNDS, writerTrapsSeen]]) for (const [level, make] of Object.entries(rounds)) {
  for (const stage of [1, 2, 3]) {
    for (let i = 0; i < N; i++) {
      const where = `${level} stage ${stage}`;
      let r;
      try { r = make(stage); } catch (e) { ok(false, where, 'threw ' + e.message); continue; }
      ok(r.qs.length > 0, where, 'no questions');
      if (rounds === W.ROUNDS) { const bad = bareFraction(r); ok(!bad, where, 'plain fraction before a letter reads as 1/(3x): ' + bad); }
      if (r.A) ok(!(r.A.x === r.B.x && r.A.y === r.B.y), where, 'A and B are the same point');
      if (r.P && r.dx !== undefined && level === 'parallel') ok(onGrid({ x: r.P.x + r.dx, y: r.P.y + r.dy }), where, 'the parallel step leaves the grid');
      if (level === 'through' && r.kind === 'parallel') { const l = fromText(r.text); ok(!close(l.a * r.P.x + l.b * r.P.y, l.d), where, 'P is on L: the parallel line would be L itself'); }
      if (level === 'equation') {
        // ④ is built backwards: the equation she reads passes through the two grid points drawn for it, and the
        // steps between them give the gradient. Read back from the text, not from the round's own a, b, d.
        const e = fromText(r.text), dX = r.B.x - r.A.x, dY = r.B.y - r.A.y;
        ok(onGrid(r.A) && onGrid(r.B), where, 'the line is drawn through a point off the grid');
        ok(close(e.a * r.A.x + e.b * r.A.y, e.d) && close(e.a * r.B.x + e.b * r.B.y, e.d), where, `"${r.text}" misses its drawn points ${JSON.stringify(r.A)}, ${JSON.stringify(r.B)}`);
        ok(dX !== 0 && close(dY / dX, -e.a / e.b) && close(dY / dX, f(r.g)), where, `gradient from the points ${dY}/${dX} is not the gradient of "${r.text}"`);
      }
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
          const hid = /([AB])\([^()]*\bk\b[^()]*\)/.exec(r.statement);
          ok(q.ask && /That is k\.$/.test(q.ask) && q.ask.includes(`${hid[1]}?`), w, 'the k = step does not say in words what k is: ' + q.ask);
          // the gradient AB must have: from the round's own m in Point Lab, from the statement in Turn It
          const m = level === 'findk' ? turnTruth(r, { id: 'need' }) : f(r.m);
          ok(close(gradientWith(r, f(q.truth)), m), w, `a = ${f(q.truth)} does not give gradient ${m}: ${r.statement}`);
          if (level === 'findk') {
            // the question's gradient belongs to the other line: every explanation must say how AB's gradient follows from it
            const gq = r.g.n / r.g.d, gWord = /with gradient ([^.]*)\./.exec(r.statement)[1];
            for (const [what, txt] of [['explanation', r.say], ['last rung', q.rungs[q.rungs.length - 1].say], ['miss', r.miss]])
              ok(txt && txt.includes(gWord) && txt.toLowerCase().includes(r.want), w, `${what} does not say AB is ${r.want} to the ${gWord} line: ${txt}`);
            const other = q.typed.find((t) => t.trap === 'used-other-gradient');
            if (other) ok(close(gradientWith(r, f(other.val)), gq), w, `used-other-gradient = ${f(other.val)} does not use ${gq}`);
            if (r.want === 'perpendicular' && !close(gq, m)) ok(other || q.typed.some((t) => close(gradientWith(r, f(t.val)), gq)) || close(gradientWith(r, f(q.truth)), gq), w, 'no typed trap for using the question gradient');
          }
          for (const t of q.typed) {
            seen.add('typed:' + t.trap);
            ok(!close(gradientWith(r, f(t.val)), m), w, `typed trap ${t.trap} = ${f(t.val)} is right after all: ${r.statement}`);
          }
          continue;
        }
        if (q.id === 'letter') {
          const at = r.qs.indexOf(q);
          ok(at === (level === 'findk' ? 1 : 0), w, `the letter question is step ${at + 1}, not the first (after "need" in Turn It)`);
          ok(q.opts.length === 3 && q.opts.some((o) => o.val === 'gradient'), w, 'letter question lacks the gradient option');
          const hid = /([AB])\([^()]*\bk\b[^()]*\)/.exec(r.statement);
          ok(hid && q.title.startsWith('In ' + hid[1] + '('), w, 'title names the wrong point: ' + q.title);
        }
        const truth = truthOf(r, q);
        const hits = q.opts.filter((o) => same(q.kind, o.val, truth));
        if (rounds === W.ROUNDS) checkRungs(w, q, truth);
        ok(q.opts.length >= 2, w, 'fewer than two options');
        // Turn It: a flat or straight-up line must not shrink a question to a coin toss
        if (rounds === T.ROUNDS && q.kind !== 'tag') ok(q.opts.length >= 3, w, `only ${q.opts.length} options: ${q.opts.map((o) => strip(o.text)).join(' / ')}`);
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

/** The wrong lines of a Point Lab "find the mistake", recomputed here with floats only. */
const coordWrongLines = (r) => r.lines.filter((l) => {
  const [a, b] = l.args.map(f);
  const c = Array.isArray(l.claim) ? null : f(l.claim);
  switch (l.op) {                                                    // recomputed here, floats only
    case 'sub': return !close(c, a - b);
    case 'subf': return !close(c, a - b);
    case 'add': return !close(c, a + b);
    case 'sqsum': return !close(c, a * a + b * b);
    case 'root': return !close(c, a);                                // the claim is the length squared
    case 'half': return !close(c, (a + b) / 2);
    case 'div': case 'divq': return !close(c, a / b);
    case 'mulq': return !close(c, a * b);
    case 'point': return false;
    default: return true;
  }
});
for (let i = 0; i < N * 3; i++) {
  const r = C.mistakeRound();
  const wrong = coordWrongLines(r);
  ok(wrong.length === 1, `mistake ${r.topic}`, `${wrong.length} wrong lines in: ${r.title} | ${r.lines.map((l) => l.text).join(' | ')}`);
  ok(r.lines.filter((l) => !C.lineRight(l)).length === 1, `mistake ${r.topic}`, 'Coord.lineRight disagrees on which line is wrong');
}

/** The wrong lines of a Turn It "find the mistake", recomputed here with floats only. */
const turnWrongLines = (r) => r.lines.filter((l) => {
  const [a, b] = l.args.map(f);
  const c = f(l.claim);
  switch (l.op) {
    case 'neg': return !close(c, -a);
    case 'divq': return !close(c, a / b);
    case 'recip': return !close(c, 1 / a);
    case 'perp': return !close(c * a, -1);
    default: return true;
  }
});
for (let i = 0; i < N * 3; i++) {
  const r = T.mistakeRound();
  const wrong = turnWrongLines(r);
  ok(wrong.length === 1, `turn mistake ${r.topic}`, `${wrong.length} wrong lines in: ${r.title} | ${r.lines.map((l) => l.text).join(' | ')}`);
  ok(r.lines.filter((l) => !T.lineRight(l)).length === 1, `turn mistake ${r.topic}`, 'Turn.lineRight disagrees on which line is wrong');
}

for (let i = 0; i < N * 3; i++) {
  const r = W.mistakeRound();
  { const bad = bareFraction({ ...r, lines: r.lines.map((l) => ({ text: l.text })) }); ok(!bad, `writer mistake ${r.topic}`, 'plain fraction before a letter: ' + bad); }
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
  {
    // Stuck? for Find the mistake: three rungs, none names the wrong line until the last
    const w = `writer mistake ${r.topic} ladder`, said = r.rungs.map((g) => plainText(g.say)), bad = plainText(wrong[0].text.replace(/\s*\{.*\}\s*$/, ''));
    ok(r.rungs.length === 3, w, `${r.rungs.length} rungs, not 3`);
    said.forEach((t, i) => { ok(t.split(' ').length >= 4 && t.split(' ').length <= RUNG_WORDS, w, `rung ${i + 1} has ${t.split(' ').length} words: ${t}`); });
    ok(said.slice(0, 2).every((t) => !t.includes(bad)), w, 'rung 1 or 2 shows the wrong line');
    ok(said[2].includes(bad), w, 'rung 3 does not show the wrong line: ' + said[2]);
  }
  for (const l of r.lines) if (l.op === 'final') {                  // the text must say what the line claims
    const e = L.parseEquation(l.text);
    ok(e && close(-f(e.co.x || 0) / f(e.co.y), l.claim[0]) && close(f(e.k) / f(e.co.y), l.claim[1]), `writer mistake ${r.topic}`, 'final line text does not match its claim: ' + l.text);
  }
}

/* ---------------- Turn It: the Stuck? ladders ----------------
   Every question of every round at every stage carries three rungs (look, think, do), each with words in it and at
   most 25 of them. Rungs 1 and 2 must not give the answer away; rung 3 must hold it. The answer is worked out here
   from the round's own numbers (turnTruth, floats), written as a fraction by code of its own, and looked for as a
   whole number or fraction in the rung text: "−3/2" is not "3" and not "3/2". A number the player already has on
   screen (the question, the triangle's labels, an earlier answer) may be quoted in rungs 1 and 2. */

const normText = (h) => String(h).replace(/<[^>]*>/g, ' ').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
const tokensOf = (h) => normText(h).match(/-?\d+(?:\/\d+)?/g) || [];
const wordsOf = (h) => normText(h).split(' ').filter(Boolean).length;
const asFraction = (x) => {                                          // 0.5 → "1/2", -2 → "-2": no Linear involved
  for (let d = 1; d <= 144; d++) { const p = Math.round(x * d); if (close(p / d, x)) return d === 1 ? String(p) : p + '/' + d; }
  return String(x);
};
const SELS = new Set([...Object.values(T.SEL), T.TITLE]);
const ladderTrouble = new Set();

/** The answer of a question as text: 'undef' → the word, a number → its fraction, a tag → itself. */
function answerOf(r, q) {
  if (q.kind === 'typed') {                                          // k, from the gradient AB must have and the known end
    const m = turnTruth(r, { id: 'need' }), dX = r.B.x - r.A.x, dY = r.B.y - r.A.y;
    return asFraction(r.unknown === 'y2' ? r.A.y + m * dX : r.unknown === 'x2' ? r.A.x + dY / m : r.B.y - m * dX);
  }
  const t = turnTruth(r, q);
  return typeof t === 'string' ? (t === 'undef' ? 'undefined' : t) : asFraction(t);
}
/** What she can already see when she asks: the question, the picture's labels, the titles, her earlier answers. */
function onScreen(r, stage, upTo) {
  const out = new Set(tokensOf(r.statement || ''));
  if (stage < 3 && (r.level === 'parallel' || r.level === 'turn')) for (const v of [r.dx, r.dy]) { out.add(String(v)); out.add(String(Math.abs(v))); }
  if (r.level === 'reciprocal') tokensOf(r.text).forEach((t) => out.add(t));
  r.qs.slice(0, upTo + 1).forEach((q) => tokensOf(q.title).forEach((t) => out.add(t)));   // the questions asked so far
  r.qs.slice(0, upTo).forEach((q) => out.add(answerOf(r, q)));
  return out;
}
const sayOf = (x) => (x && typeof x.say === 'string' ? x.say : '');

function checkTurnLadder(where, r, stage) {
  r.qs.forEach((q, qi) => {
    const w = `${where} ${q.id}`;
    ok(Array.isArray(q.rungs) && q.rungs.length === 3, w, 'not exactly 3 rungs');
    if (!Array.isArray(q.rungs)) return;
    const ans = answerOf(r, q);
    const seen = onScreen(r, stage, qi);
    const wordAns = typeof turnTruth(r, q.kind === 'typed' ? { id: 'need' } : q) === 'string' || ans === 'undefined';
    q.rungs.forEach((x, i) => {
      const t = normText(sayOf(x));
      ok(t.split(' ').filter((y) => /[A-Za-z]{3,}/.test(y)).length >= 3, w, `rung ${i + 1} has no words in it: "${t}"`);
      ok(wordsOf(sayOf(x)) <= 25, w, `rung ${i + 1} has ${wordsOf(sayOf(x))} words: "${t}"`);
      ok(x.pulse === undefined || SELS.has(x.pulse), w, `rung ${i + 1} lights "${x.pulse}", which is not a part of the card`);
      if (i < 2) {
        let gives;
        if (q.kind === 'tag') {                                      // saying the right word and not the other one points at it
          const others = q.opts.filter((o) => !o.ok).map((o) => strip(o.text));
          gives = new RegExp('\\b' + ans + '\\b', 'i').test(t) && !others.some((o) => new RegExp('\\b' + o + '\\b', 'i').test(t));
        } else if (wordAns) gives = /\bundefined\b/i.test(t) && !/\bundefined\b/i.test(r.statement || '');
        else gives = !seen.has(ans) && (tokensOf(t).includes(ans) || new RegExp('=\\s*' + ans.replace(/[/]/g, '\\/') + '(?![\\d/])').test(t));
        ok(!gives, w, `rung ${i + 1} gives the answer ${ans} away: "${t}"`);
      } else {
        const has = q.kind === 'tag' ? new RegExp('\\b' + ans + '\\b', 'i').test(t) : wordAns ? /\bundefined\b/i.test(t) : new RegExp('(=|:|\\bis|\\bto get|\\bbecomes)\\s*\\(?' + ans.replace(/[/]/g, '\\/') + '(?![\\d/])').test(t);   // stated as the result, not just mentioned
        ok(has, w, `rung 3 does not hold the answer ${ans}: "${t}"`);
      }
    });
    ladderTrouble.add(w);
  });
}
for (const [level, make] of Object.entries(T.ROUNDS)) for (const stage of [1, 2, 3]) for (let i = 0; i < N; i++) {
  checkTurnLadder(`ladder ${level} stage ${stage}`, make(stage), stage);
}
for (let i = 0; i < N * 3; i++) {
  const r = T.mistakeRound(), w = `ladder mistake ${r.topic}`, bad = turnWrongLines(r)[0];
  ok(Array.isArray(r.rungs) && r.rungs.length === 3, w, 'not exactly 3 rungs');
  if (!Array.isArray(r.rungs)) continue;
  r.rungs.forEach((x, k) => {
    const t = normText(sayOf(x));
    ok(wordsOf(sayOf(x)) <= 25 && /[A-Za-z]{3,}/.test(t), w, `rung ${k + 1}: ${wordsOf(sayOf(x))} words: "${t}"`);
    if (k < 2) ok(!t.includes(normText(bad.text)), w, `rung ${k + 1} shows the wrong line: "${t}"`);
    else ok(t.includes(normText(bad.text)), w, `rung 3 does not show the wrong line "${bad.text}": "${t}"`);
  });
}
for (const need of ['parallel', 'turn', 'reciprocal', 'equation', 'findk', 'check']) {
  ok([...ladderTrouble].some((w) => w.startsWith('ladder ' + need + ' ')), 'ladder', `no ladder was checked for ${need}`);
}

/* ---------------- every named trap must be reachable ---------------- */

const EXPECTED = ['across-up-swapped', 'added-coords', 'counted-dots', 'added-legs', 'forgot-root', 'root-of-legs',
  'subtracted-squares', 'surd-square-out', 'surd-dropped-k', 'surd-swapped', 'half-difference', 'no-halve',
  'coordinates-swapped', 'midpoint-of-given', 'wrong-side', 'step-not-point', 'added-points', 'midpoint-not-quarter',
  'wrong-end', 'step-sign', 'vertical-zero', 'vertical-rise', 'flat-undefined', 'flat-run', 'run-over-rise',
  'gradient-sign', 'undefined-guess', 'direction-guess', 'k-wrong-coordinate', 'k-is-gradient', 'gradient-flipped', 'forgot-gradient',
  'isosceles-means-right', 'triangle-kind', 'right-angle-on-longest',
  // what she can type in Find a: each must survive the filter that drops a "trap" equal to the answer
  'typed:step-sign', 'typed:stopped-at-step', 'typed:gradient-flipped'];
for (const t of EXPECTED) ok(trapsSeen.has(t), 'traps', `trap "${t}" never offered`);
for (const t of trapsSeen) ok(EXPECTED.includes(t), 'traps', `trap "${t}" offered but not on the list here`);

const EXPECTED_TURN = ['leans-one', 'leans-minus-one', 'flat-or-up', 'divided-gradients', 'product-flipped', 'same-gradient', 'sign-only', 'flip-only', 'parallel-sign', 'parallel-flipped', 'parallel-is-perpendicular',
  'run-over-rise', 'gradient-sign', 'vertical-zero', 'flat-undefined',
  'swap-no-sign', 'same-step', 'sign-no-swap', 'sign-on-both',
  'mixed-part-only', 'mixed-digits', 'not-flipped', 'flip-changed-sign',
  'rearrange-sign', 'b-over-a', 'intercept-not-gradient', 'first-number',
  'product-sign', 'added-gradients', 'said-perpendicular', 'said-parallel', 'said-neither',
  // ⑤ Find k reuses Point Lab's find round
  'direction-guess', 'k-wrong-coordinate', 'k-is-gradient', 'step-sign', 'gradient-flipped', 'forgot-gradient', 'typed:step-sign', 'typed:stopped-at-step', 'typed:gradient-flipped', 'typed:used-other-gradient'];
for (const t of EXPECTED_TURN) ok(turnTrapsSeen.has(t), 'turn traps', `trap "${t}" never offered`);
for (const t of turnTrapsSeen) ok(EXPECTED_TURN.includes(t), 'turn traps', `trap "${t}" offered but not on the list here`);

const EXPECTED_WRITER = ['move-sign-x', 'move-sign-number', 'move-sign-both', 'first-number', 'c-is-m', 'bracket-not-expanded', 'zero-c-as-1', 'not-divided', 'gradient-sign', 'c-sign',
  'm-slides', 'c-turns', 'fraction-one-term', 'x-negative', 'rearrange-sign', 'b-over-a',
  'gradient-is-a', 'c-is-d', 'coords-swapped', 'intercepts-swapped', 'intercept-sign', 'swapped-xy', 'c-is-y', 'm-c-swapped',
  'run-over-rise', 'subtraction-order', 'not-on-line', 'x-intercept-read', 'misread',
  'half-difference', 'not-halved', 'kept-L-numbers', 'not-through-midpoint', 'same-line',
  'flat-or-up', 'same-gradient', 'sign-only', 'flip-only', 'parallel-sign', 'parallel-flipped', 'parallel-is-perpendicular',
  'start-at-1', 'start-is-first-reading', 'rate-sign', 'rate-not-divided'];
for (const t of EXPECTED_WRITER) ok(writerTrapsSeen.has(t), 'writer traps', `trap "${t}" never offered`);
for (const t of writerTrapsSeen) ok(EXPECTED_WRITER.includes(t), 'writer traps', `trap "${t}" offered but not on the list here`);

/* ---------------- Rule Finder ----------------
   Every option's TEXT is read back here by an evaluator of its own (JavaScript arithmetic after a
   small rewrite), not by Rules.parse. The truths are the task's formulas written out again here;
   the always/sometimes/never verdicts are found by brute force over many triangles and lines. */

const LETTERS = ['p', 'q', 'a', 'b', 'd', 'h', 'k', 'x', 'y'];
/** "½√(p² + q²)", "−q²/p²", "3h − 2k", "2√29", "√29/2" → a JS function of the letters. */
function jsOf(text) {
  let s = String(text).replace(/<[^>]+>/g, '').replace(/\s+/g, '')
    .replace(/−/g, '-').replace(/×/g, '*').replace(/½/g, '(1/2)')
    .replace(/√\(/g, 'S(').replace(/√(\d+)/g, 'S($1)');
  // x² → (x**2), (…)² → ((…)**2): JS refuses -p**2, so every square gets its own brackets
  s = s.replace(/([a-z]|\d+)²/g, '($1**2)');
  for (let j = s.indexOf(')²'); j >= 0; j = s.indexOf(')²')) {
    let depth = 0, o = j;
    for (; o >= 0; o--) { if (s[o] === ')') depth++; if (s[o] === '(') depth--; if (depth === 0) break; }
    s = s.slice(0, o) + '(' + s.slice(o, j + 1) + '**2)' + s.slice(j + 2);
  }
  s = s.replace(/([0-9a-z)])(?=[a-z(S])/g, '$1*');                  // 3h, 2S(29), (1/2)S(…), )(
  return new Function(...LETTERS, 'S', 'return ' + s + ';');
}
const at = (fn, e) => fn(...LETTERS.map((v) => e[v]), Math.sqrt);
const evalText = (text, e) => at(jsOf(text), e);
/** An equation's text as a·x + b·y = k, read by evaluating left − right at three points. */
function eqnOf(text, e = {}) {
  const [l, r] = String(text).split('=');
  const F = (x, y) => evalText(l, { ...e, x, y }) - evalText(r, { ...e, x, y });
  const c0 = F(0, 0);
  return { a: F(1, 0) - c0, b: F(0, 1) - c0, k: -c0, F };
}
const sameLineF = (u, v) => close(u.a * v.b, u.b * v.a) && close(u.a * v.k, u.k * v.a) && close(u.b * v.k, u.k * v.b);
const pairOf = (text) => String(text).replace(/[()\s]/g, '').split(',').map(Number);
const surdF = (text) => evalText(text, {});                            // "2√29" → 10.77…

const rfTraps = new Set();
const rEnvPQ = () => ({ p: 1 + Math.floor(Math.random() * 12), q: 1 + Math.floor(Math.random() * 12) });
const nz = () => (1 + Math.floor(Math.random() * 6)) * (Math.random() < 0.5 ? -1 : 1);
const rEnvAB = () => ({ a: nz(), b: nz(), d: Math.floor(Math.random() * 25) - 12, h: Math.floor(Math.random() * 11) - 5, k: Math.floor(Math.random() * 11) - 5 });

/* ---- Stuck? ladders: three rungs per question, words only, never leaking, rung 3 right ----
   The answer is the ok option the rest of this section has already judged by its own evaluator, and
   the bold move in rung 3 is judged by that same evaluator again. */
const rNorm = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/−/g, '-').replace(/\s+/g, ' ').trim();
const rWords = (h) => rNorm(h).split(' ').filter(Boolean).length;
const rEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Does the rung say this text on its own (not inside a longer number or word)? */
const rSays = (rung, text) => {
  const a = rNorm(text);
  return !!a && new RegExp('(?<![A-Za-z0-9.²√/-])' + rEsc(a) + '(?![A-Za-z0-9²√/]|\\.\\d)').test(' ' + rNorm(rung.say) + ' ');
};
const lastBold = (rung) => { const m = [...String(rung.say).matchAll(/<b>(.*?)<\/b>/g)]; return m.length ? m[m.length - 1][1] : null; };
let ladderChecks = 0, ladderSkips = 0;
/**
 * rungs: the three rungs. answer: text of the right option. judge(text) → true if a text is the right move.
 * incidental: strings that may show up in rungs 1–2 because they are numbers of the case itself.
 */
function checkLadder(where, rungs, { answer, judge, incidental = [], cols, lastIsBold = true }) {
  ladderChecks++;
  ok(Array.isArray(rungs) && rungs.length === 3, where, `ladder has ${rungs && rungs.length} rungs, not 3`);
  if (!Array.isArray(rungs) || rungs.length !== 3) return;
  rungs.forEach((r, i) => {
    ok(rWords(r.say) >= 3, where, `rung ${i + 1} has no words: "${r.say}"`);
    ok(rWords(r.say) <= 25, where, `rung ${i + 1} has ${rWords(r.say)} words (max 25): "${rNorm(r.say)}"`);
    ok(!/\b(simply|just|obviously)\b/i.test(r.say), where, `rung ${i + 1} says simply/just/obviously`);
    if (r.pulse && cols) for (const m of String(r.pulse).matchAll(/nth-child\((\d+)\)/g)) ok(Number(m[1]) >= 1 && Number(m[1]) <= cols, where, `rung ${i + 1} lights column ${m[1]} of ${cols}`);
  });
  if (answer === undefined) return;
  const skip = incidental.some((s) => rNorm(s) === rNorm(answer));
  if (skip) ladderSkips++;
  else for (let i = 0; i < 2; i++) ok(!rSays(rungs[i], answer), where, `rung ${i + 1} gives the answer "${rNorm(answer)}": "${rNorm(rungs[i].say)}"`);
  ok(rSays(rungs[2], answer), where, `rung 3 does not give "${rNorm(answer)}": "${rNorm(rungs[2].say)}"`);
  if (lastIsBold && judge) {
    const b = lastBold(rungs[2]);
    ok(b !== null, where, `rung 3 shows no bold move: "${rNorm(rungs[2].say)}"`);
    if (b !== null) ok(judge(b), where, `the bold move "${rNorm(b)}" in rung 3 is not right`);
  }
}
/** Numbers of a case that may appear in its rungs: the values, their halves, and ±1 for p = q. */
function caseNumbers(c) {
  const out = [];
  for (const v of Object.values(c)) if (typeof v === 'number') out.push(String(v), String(-v), String(v / 2), String(-v / 2));
  if (c.p !== undefined && c.p === c.q) out.push('1', '-1');
  return out.map((s) => s.replace('-', '−'));
}

/** One choice question: exactly one ok, the ok one is the truth, every other option is not, no repeats. */
function checkChoice(where, q, isTruth) {
  const oks = q.opts.filter((o) => o.ok);
  ok(oks.length === 1, where, `${q.id}: ${oks.length} right options`);
  ok(q.opts.length >= 3, where, `${q.id}: only ${q.opts.length} options`);
  ok(new Set(q.opts.map((o) => strip(o.text))).size === q.opts.length, where, `${q.id}: two options look the same`);
  for (const o of q.opts) {
    const t = isTruth(o);
    ok(t === !!o.ok, where, `${q.id}: "${strip(o.text)}" is ${t ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
    if (!o.ok) { ok(!!o.trap && !!o.why, where, `${q.id}: "${strip(o.text)}" has no trap name or why`); rfTraps.add(o.trap); }
  }
}

/** The truth of a prediction for case c, worked out here. */
function predictTruth(kind, c, title) {
  if (kind === 'half') { const om = Math.hypot(c.p, c.q) / 2; return (o) => close(surdF(o.text), om); }
  if (kind === 'grad') { const v = /m\(AB\)/.test(title) ? -c.q / c.p : c.q / c.p; return (o) => close(evalText(o.text, {}), v); }
  if (kind === 'product') { const v = (-c.q / c.p) * (c.q / c.p); return (o) => close(evalText(o.text, {}), v); }
  // a line perpendicular to L (normals at right angles) through the point
  const P = kind === 'origin' ? { x: 0, y: 0 } : { x: c.h, y: c.k };
  return (o) => {
    const e = eqnOf(o.text);
    return close(e.a * c.a + e.b * c.b, 0) && close(e.F(P.x, P.y), 0);
  };
}
/** A table row read back: the cells against the case. */
function checkRow(kind, c, cells) {
  const where = 'rule-finder table ' + kind;
  if (RF.KINDS[kind].inv === 1) {
    ok(Number(cells[0].replace('−', '-')) === c.p && Number(cells[1].replace('−', '-')) === c.q, where, `p, q cells ${cells}`);
    const AB = Math.hypot(c.p, c.q);
    if (kind === 'half') {
      const [mx, my] = pairOf(cells[2]);
      ok(mx === c.p / 2 && my === c.q / 2, where, `M ${cells[2]} for p=${c.p}, q=${c.q}`);
      ok(close(surdF(cells[3]), AB) && close(surdF(cells[4]), AB / 2), where, `AB ${cells[3]}, OM ${cells[4]} for p=${c.p}, q=${c.q}`);
    } else if (kind === 'grad') {
      ok(close(evalText(cells[3], {}), (c.q - 0) / (0 - c.p)) && close(evalText(cells[4], {}), (c.q / 2) / (c.p / 2)), where, `gradients ${cells} for p=${c.p}, q=${c.q}`);
    } else {
      ok(close(evalText(cells[4], {}), evalText(cells[2], {}) * evalText(cells[3], {})) && close(evalText(cells[2], {}), -c.q / c.p), where, `product row ${cells}`);
    }
    return;
  }
  if (kind === 'origin') {
    const Le = eqnOf(cells[0]);
    ok(sameLineF(Le, { a: c.a, b: c.b, k: c.d }), where, `L ${cells[0]} is not ${c.a}x + ${c.b}y = ${c.d}`);
    ok(close(evalText(cells[3], {}), -c.a / c.b) && close(evalText(cells[4], {}) * evalText(cells[3], {}), -1), where, `gradients ${cells}`);
    const P = eqnOf(cells[5]);
    ok(close(P.F(0, 0), 0) && close(P.a * c.a + P.b * c.b, 0) && P.a > 0, where, `P ${cells[5]} for L ${cells[0]}`);
    return;
  }
  const P = eqnOf(cells[1]);
  ok(close(P.F(c.h, c.k), 0) && close(P.a * c.a + P.b * c.b, 0) && P.a > 0, where, `P ${cells[1]} through (${c.h}, ${c.k}), L ${c.a}x + ${c.b}y`);
  ok(close(Number(cells[2].replace('−', '-')), P.k), where, `constant ${cells[2]} vs ${cells[1]}`);
}

/** The rule with letters: the task's formula, written out here. */
const RULE = {
  half: (e) => Math.hypot(e.p, e.q) / 2,
  mAB: (e) => -e.q / e.p, mOM: (e) => e.q / e.p,
  product: (e) => -(e.q * e.q) / (e.p * e.p),
};
function ruleTruth(kind, q, r) {
  if (kind === 'half') return (o) => [rEnvPQ(), rEnvPQ(), rEnvPQ(), { p: 6, q: 10 }].every((e) => close(evalText(o.text, e), RULE.half(e)));
  if (kind === 'grad') { const f = /m\(AB\)/.test(q.title) ? RULE.mAB : RULE.mOM; return (o) => [rEnvPQ(), rEnvPQ(), { p: 6, q: 10 }, { p: 3, q: 7 }].every((e) => close(evalText(o.text, e), f(e))); }
  if (kind === 'product') return (o) => [rEnvPQ(), rEnvPQ(), { p: 6, q: 10 }, { p: 3, q: 7 }].every((e) => close(evalText(o.text, e), RULE.product(e)));
  if (q.id === 'constant') {
    const { a, b } = r.fixed;
    // the constant: the left side of the perpendicular through (h, k), worked out from the direction (a, b)
    return (o) => [{ h: 1, k: 4 }, { h: -2, k: 3 }, { h: 0, k: -5 }].every((e) => close(evalText(o.text, e), b * e.h - a * e.k));
  }
  const through = kind === 'origin' ? () => ({ x: 0, y: 0 }) : (e) => ({ x: e.h, y: e.k });
  return (o) => [rEnvAB(), rEnvAB(), rEnvAB(), { a: 2, b: 3, d: 6, h: 1, k: 4 }].every((e) => {
    const P = eqnOf(o.text, e), X = through(e);
    return close(P.a * e.a + P.b * e.b, 0) && close(P.F(X.x, X.y), 0) && !(close(P.a, 0) && close(P.b, 0));
  });
}

for (let i = 0; i < N; i++) for (const kind of Object.keys(RF.KINDS)) for (const stage of [1, 2, 3]) {
  const where = `rule-finder ${kind} stage ${stage}`;
  const r = RF.explore(kind, stage);
  const cases = stage < 3 ? [r.start] : r.rows;
  for (const c of cases) checkRow(kind, c, RF.KINDS[kind].cells(c));
  if (stage === 3) {
    ok(new Set(r.rows.map((c) => JSON.stringify(c))).size === 3, where, 'the given rows repeat');
    if (r.inv === 1) ok(r.rows.some((c) => c.p !== c.q), where, 'every given triangle has p = q');
    ok(!r.rows.some((c) => JSON.stringify(c) === JSON.stringify(r.verify)), where, 'the check case is already in the table');
  }
  // her own cases: the start and a few she could step to, each predicted
  const steps = [r.start || r.verify];
  if (stage < 3) {
    for (let j = 0; j < 4; j++) {
      const [v, [lo, hi, st]] = Object.entries(r.vary)[Math.floor(Math.random() * Object.keys(r.vary).length)];
      const c = { ...steps[steps.length - 1] };
      c[v] = lo + st * Math.floor(Math.random() * ((hi - lo) / st + 1));
      if (kind === 'origin' && c.b === 0) c.b = 1;
      if (kind === 'origin' && c.d === 0) c.d = -1;
      if (RF.inRange(c, kind)) { steps.push(c); checkRow(kind, c, RF.KINDS[kind].cells(c)); }
    }
  }
  for (const c of steps) { const q = RF.predict(kind, c); checkChoice(where + ' predict', q, predictTruth(kind, c, q.title)); }
  // the ladders: every question of the round, on every case she could be at
  const nCols = RF.KINDS[kind].cols.length;
  const ladderCases = stage < 3 ? steps : r.rows;
  if (stage < 3) for (const c of steps) checkLadder(where + ' ladder try', r.tryRungs(c), { cols: nCols });
  for (const c of steps) {
    const q = RF.predict(kind, c);
    checkLadder(where + ' ladder predict', q.rungs, { answer: q.opts.find((o) => o.ok).text, judge: (b) => predictTruth(kind, c, q.title)({ text: b }), incidental: caseNumbers(c), cols: nCols });
  }
  for (const q of r.qs) {
    const right = q.opts.find((o) => o.ok).text;
    if (q.id === 'verify') {
      checkLadder(where + ' ladder verify', q.rungs, { answer: right, judge: (b) => predictTruth(kind, r.verify, q.title)({ text: b }), incidental: caseNumbers(r.verify), cols: nCols });
      ok(!/picture/i.test(q.rungs[0].say), where + ' ladder verify', 'stage 3 has no picture, rung 1 talks about one');
      continue;
    }
    for (const c of ladderCases) for (const pic of [true, false]) {
      if (stage === 3 && pic) continue;                                  // the test has no picture
      const rungs = RF.rungsOf({ stage: pic ? 1 : 3 }, q, c);
      if (q.id === 'notice') {
        checkLadder(where + ' ladder notice', rungs, { answer: right, judge: (b) => rNorm(b) === rNorm(right), cols: nCols });
        // rung 2 shows the numbers of her newest row, not of some other case
        const cells = RF.KINDS[kind].cells(c);
        const shown = { half: [3, 4], grad: [3, 4], origin: [0, 5], point: [0, 1, 2] }[kind];
        if (shown) for (const i of shown) ok(rSays(rungs[1], cells[i]), where + ' ladder notice', `rung 2 does not show her row's "${cells[i]}": "${rNorm(rungs[1].say)}"`);
        if (kind === 'product') ok(rSays(rungs[1], cells[4]), where + ' ladder notice', `rung 2 does not show her row's "${cells[4]}"`);
      } else {
        checkLadder(where + ' ladder ' + q.id, rungs, { answer: right, judge: (b) => ruleTruth(kind, q, r)({ text: b }), cols: nCols });
        if (!pic) ok(!/picture/i.test(rungs[0].say), where + ' ladder ' + q.id, 'no picture at stage 3, rung 1 talks about one');
      }
    }
  }
  for (const q of r.qs) {
    if (q.id === 'notice') { checkChoice(where, q, (o) => o.val === { half: 'half', grad: 'opposite', product: 'p=q', origin: 'swap-flip', point: 'left-side' }[kind]); continue; }
    if (q.id === 'verify') { checkChoice(where + ' verify', q, predictTruth(kind, r.verify, q.title)); continue; }
    checkChoice(where, q, ruleTruth(kind, q, r));
  }
  // the typed rule: the truth passes, every trap meets a counterexample that really breaks it
  if (r.typed) {
    const rule = r.qs.find((q) => q.id === 'rule');
    const right = rule.opts.find((o) => o.ok);
    ok(RF.judge(r, right.text).ok, where + ' typed', `the right rule "${right.text}" is refused: ${RF.judge(r, right.text).say}`);
    const truth = ruleTruth(kind, rule, r);
    for (const o of rule.opts.filter((x) => !x.ok)) {
      const j = RF.judge(r, o.text);
      ok(!j.ok && !j.unread && j.res.at, where + ' typed', `trap "${o.text}" not refused with a counterexample`);
      if (j.res && j.res.at) {
        const e = j.res.at;
        const broke = rule.kind === 'rule'
          ? (() => { const P = eqnOf(o.text, e), X = kind === 'origin' ? { x: 0, y: 0 } : { x: e.h, y: e.k }; return !(close(P.a * e.a + P.b * e.b, 0) && close(P.F(X.x, X.y), 0)); })()
          : !close(evalText(o.text, e), kind === 'product' ? RULE.product(e) : (/m\(AB\)/.test(rule.title) ? RULE.mAB : RULE.mOM)(e));
        ok(broke, where + ' typed', `counterexample ${JSON.stringify(e)} does not break "${o.text}"`);
      }
      ok(truth(o) === false, where + ' typed', `trap "${o.text}" is a true rule`);
    }
    // the same rule written another way still counts
    const other = { grad: /m\(AB\)/.test(rule.title) ? 'q/(0-p)' : '(q/2)/(p/2)', product: '-(q/p)(q/p)', origin: 'ay = bx', point: 'ay - ak = bx - bh' }[kind];
    ok(RF.judge(r, other).ok, where + ' typed', `"${other}" is the same rule but refused`);
  }
}

/* why: every missing line against the task's own algebra */
const WHY = {
  M: (e) => [e.p / 2, e.q / 2],
  OM2: (e) => (e.p / 2) ** 2 + (e.q / 2) ** 2, OM2b: (e) => (e.p * e.p + e.q * e.q) / 4,
  OM: (e) => Math.hypot(e.p, e.q) / 2, AB: (e) => Math.hypot(e.p, e.q),
  mL: (e) => -e.a / e.b, mP: (e) => e.b / e.a, c: (e) => e.k - (e.b / e.a) * e.h,
};
for (let i = 0; i < N; i++) for (const topic of ['oab', 'perp']) for (const stage of [1, 2, 3]) {
  const w = topic === 'oab' ? RF.whyOAB(stage) : RF.whyPerp(stage);
  const where = `rule-finder why ${topic} stage ${stage}`;
  ok(w.qs.length === stage + 1, where, `${w.qs.length - 1} gaps, expected ${stage}`);
  for (const l of w.lines) if (l.q) {
    const envs = topic === 'oab' ? [rEnvPQ(), rEnvPQ(), { p: 6, q: 10 }] : [rEnvAB(), rEnvAB(), { a: 2, b: 3, d: 6, h: 1, k: 4 }];
    const isTrue = (o) => envs.every((e) => {
      if (l.id === 'M') { const [x, y] = String(o.text).replace(/[()]/g, '').split(',').map((t) => evalText(t, e)); return close(x, e.p / 2) && close(y, e.q / 2); }
      if (l.id === 'times') return sameLineF(eqnOf(o.text, e), { a: -e.b, b: e.a, k: e.a * e.k - e.b * e.h });   // ay = bx + ak − bh
      if (l.id === 'gen') return sameLineF(eqnOf(o.text, e), { a: e.b, b: -e.a, k: e.b * e.h - e.a * e.k }) && close(eqnOf(o.text, e).a, e.b);
      return close(evalText(o.text, e), WHY[l.id](e));
    });
    checkChoice(where, l.q, isTrue);
    checkLadder(where + ' ladder ' + l.id, l.q.rungs, { answer: l.q.opts.find((o) => o.ok).text, judge: (b) => rNorm(b) === rNorm(l.q.opts.find((o) => o.ok).text) && isTrue({ text: b }) });
  }
  checkLadder(where + ' ladder reason', w.reason.rungs, { answer: w.reason.opts.find((o) => o.ok).text, judge: (b) => rNorm(b) === rNorm(w.reason.opts.find((o) => o.ok).text) });
  checkChoice(where, w.reason, (o) => o.val === 'letters');
  // the number example follows the letters: its last line is right for its own numbers
  const last = w.lines[w.lines.length - 1].ex;
  if (topic === 'oab') { const [lhs, rhs] = last.replace(' ✓', '').split(' = ½ × ').map(Number); ok(close(lhs * 2, rhs), where, `example ends ${last}`); }
}

/* always / sometimes / never by brute force */
const PQS = []; for (let p = 1; p <= 12; p++) for (let q = 1; q <= 12; q++) PQS.push({ p, q });
const ABS = []; for (const a of [-6, -5, -3, -2, -1, 1, 2, 3, 4, 6]) for (const b of [-5, -4, -1, 1, 2, 3, 5]) for (const d of [-4, 0, 7]) ABS.push({ a, b, d, h: 2, k: -3 });
const eqLen = (u, v) => Math.abs(u - v) < 1e-9;
const CARD_TEST = {
  'om-half': (e) => eqLen(Math.hypot(e.p, e.q) / 2, Math.hypot(e.p / 2, e.q / 2)),
  'product-minus-one': (e) => eqLen((-e.q / e.p) * (e.q / e.p), -1),
  'om-perpendicular': (e) => eqLen((e.p / 2) * -e.p + (e.q / 2) * e.q, 0),                     // OM · AB by the dot product
  'gradients-opposite': (e) => eqLen(e.q / e.p, -(-e.q / e.p)),
  'om-equals-ab': (e) => eqLen(Math.hypot(e.p / 2, e.q / 2), Math.hypot(e.p, e.q)),
  'oab-isosceles': (e) => { const s = [e.p, e.q, Math.hypot(e.p, e.q)]; return eqLen(s[0], s[1]) || eqLen(s[0], s[2]) || eqLen(s[1], s[2]); },
  'oma-isosceles': (e) => { const OM = Math.hypot(e.p / 2, e.q / 2), MA = Math.hypot(e.p - e.p / 2, 0 - e.q / 2), OA = e.p; return eqLen(OM, MA) || eqLen(OM, OA) || eqLen(MA, OA); },
  'oab-equilateral': (e) => eqLen(e.p, e.q) && eqLen(e.p, Math.hypot(e.p, e.q)),
  'product-negative': (e) => (-e.q / e.p) * (e.q / e.p) < 0,
  'swap-perpendicular': (e) => eqLen(e.a * e.b + e.b * e.a, 0),                                 // normals (a, b) and (b, a)
  'origin-rule': (e) => eqLen(e.a * e.b + e.b * -e.a, 0),
  'd-changes-p': (e) => { const P = (dd) => [e.b, -e.a, e.b * e.h - e.a * e.k, dd]; return P(e.d)[2] !== P(e.d + 1)[2]; },
  'both-signs': (e) => eqLen(e.a * -e.b + e.b * -e.a, 0),
};
for (const cd of RF.CARDS) {
  const where = 'rule-finder cards';
  const test = CARD_TEST[cd.id];
  ok(!!test, where, `card ${cd.id} has no test here`);
  if (!test) continue;
  const res = (cd.inv === 1 ? PQS : ABS).map((e) => [e, test(e)]);
  const n = res.filter(([, v]) => v).length;
  const verdict = n === res.length ? 'always' : n === 0 ? 'never' : 'sometimes';
  ok(verdict === cd.verdict, where, `${cd.id}: marked ${cd.verdict}, brute force says ${verdict}`);
  if (verdict === 'sometimes') ok(res.every(([e, v]) => v === (e.p === e.q)), where, `${cd.id}: true exactly when p = q? no`);
  for (const stage of [1, 2, 3]) for (let i = 0; i < 3; i++) {
    const r = RF.card(stage, cd.id);
    checkChoice(where, r.qs[0], (o) => o.val === verdict);
    for (const q of r.qs.slice(1)) checkChoice(where, q, (o) => o.val === (q.id === 'when' ? 'p=q' : 'letters'));
    // the ladders: the verdict word only in rung 3, and it is the brute-force verdict
    const VW = { always: 'Always true', sometimes: 'Sometimes true', never: 'Never true' };
    checkLadder(where + ' ladder verdict', r.qs[0].rungs, { answer: VW[verdict], judge: (b) => rNorm(b) === rNorm(VW[verdict]) });
    for (const i of [0, 1]) ok(!/\b(always|sometimes|never)\b/i.test(r.qs[0].rungs[i].say), where + ' ladder verdict', `rung ${i + 1} says the verdict: "${rNorm(r.qs[0].rungs[i].say)}"`);
    for (const q of r.qs.slice(1)) {
      const right = q.opts.find((o) => o.ok).text;
      checkLadder(where + ' ladder ' + q.id, q.rungs, { answer: right, judge: (b) => rNorm(b) === rNorm(right) || rNorm(q.rungs[2].say).includes(rNorm(cd.why)) });
      // "when": the condition itself (p = q) belongs to rung 3 only
      if (q.id === 'when') {
        for (const i of [0, 1]) ok(!rSays(q.rungs[i], 'p = q'), where + ' ladder when', `rung ${i + 1} gives the condition: "${rNorm(q.rungs[i].say)}"`);
        ok(rSays(q.rungs[2], 'p = q'), where + ' ladder when', 'rung 3 does not give p = q');
      }
    }
    ok(r.qs.some((q) => q.id === 'when') === (verdict === 'sometimes'), where, `${cd.id}: "when?" ${verdict}`);
  }
}

/* find the mistake: every line recomputed here, exactly one wrong, and it is the named one */
for (let i = 0; i < N * 3; i++) {
  const r = RF.mistakeRound();
  const where = 'rule-finder mistake ' + r.topic;
  const g = r.lines[0].args;
  const claimOf = (op) => r.lines.find((l) => l.op === op).claim;
  const right = r.lines.map((l) => {
    const [u, v] = l.args;
    switch (l.op) {
      case 'given': return true;
      case 'mid': return u === g[0] && v === g[1] && l.claim[0] * 2 === u && l.claim[1] * 2 === v;
      case 'om2': return u === claimOf('mid')[0] && v === claimOf('mid')[1] && l.claim === Math.hypot(u, v) ** 2;
      case 'om': return u === claimOf('om2') && close(l.claim, Math.sqrt(u));
      case 'ab': return u === g[0] && v === g[1] && close(l.claim, Math.hypot(u, v));
      case 'mAB': return close(f(l.claim), (g[1] - 0) / (0 - g[0]));
      case 'mOM': return close(f(l.claim), (g[1] / 2) / (g[0] / 2));
      case 'prod': return f(u) === f(claimOf('mAB')) && f(v) === f(claimOf('mOM')) && close(f(l.claim), f(u) * f(v));
      case 'mL': return close(f(l.claim), -g[0] / g[1]);
      case 'mP': return f(u) === f(claimOf('mL')) && close(f(l.claim) * f(u), -1);
      case 'yP': return f(u) === f(claimOf('mP')) && f(l.claim) === f(u);
      case 'gen': return f(u) === f(claimOf('mP')) && l.claim[0] > 0 && close(l.claim[0] + l.claim[1] * f(u), 0);   // (1, m) on it
      default: return false;
    }
  });
  ok(right.filter((x) => !x).length === 1, where, `${right.filter((x) => !x).length} wrong lines (${r.err}): ${r.lines.map((l) => l.text).join(' | ')}`);
  r.lines.forEach((l, j) => ok(RF.lineRight(l) === right[j], where, `line "${l.text}": Rules says ${RF.lineRight(l)}, here ${right[j]}`));
  rfTraps.add(r.err);
  // the ladder: the wrong line named by its place, only in rung 3
  const badAt = right.findIndex((x) => !x);
  const badText = r.lines[badAt].text;
  checkLadder(where + ' ladder', r.rungs, { answer: badText, judge: (b) => rNorm(b) === rNorm(badText) });
  ok(rNorm(r.rungs[2].say).includes('The ' + ['1st', '2nd', '3rd', '4th', '5th', '6th'][badAt] + ' line down'), where + ' ladder', `rung 3 does not name line ${badAt + 1}: "${rNorm(r.rungs[2].say)}"`);
  ok(!/\b[1-6](st|nd|rd|th)\b/.test(rNorm(r.rungs[0].say + ' ' + r.rungs[1].say)), where + ' ladder', 'rungs 1–2 name a line');
  const need = r.topic === 'origin' ? [r.lines[0].args[2]] : r.lines[0].args.slice(0, 2);
  ok(need.every((v) => rSays(r.rungs[1], String(v))), where + ' ladder', 'rung 2 does not use the numbers of the round');
}

const EXPECTED_RULES = ['not-halved', 'add-not-pythagoras', 'quartered', 'lost-minus', 'sign-of-AB', 'upside-down', 'always-minus-one',
  'swap-no-flip', 'parallel', 'flip-only', 'carry-d', 'h-k-swapped', 'same-length', 'difference', 'same-gradient', 'flipped',
  'when-even', 'said-never', 'both-flip', 'L-side', 'add-hk', 'forgot-root', 'halved-gradient', 'forgot-square',
  'midpoint-swapped', 'square-of-sum', 'added-legs', 'square-half', 'lost-quarter', 'root-of-4', 'root-of-sum',
  'no-sign-change', 'not-flipped', 'c-sign', 'times-one-term', 'rearrange-sign', 'examples-not-proof', 'picture-not-proof',
  'said-always', 'said-sometimes', 'when-double', 'when-bigger', 'half-not-root', 'product-sign', 'added', 'x-positive-parallel'];
for (const t of EXPECTED_RULES) ok(rfTraps.has(t), 'rule-finder traps', `trap "${t}" never offered`);
for (const t of rfTraps) ok(EXPECTED_RULES.includes(t), 'rule-finder traps', `trap "${t}" offered but not on the list here`);

/* ---------------- Point Lab: her answer drawn on the picture ----------------
   Every option and every typed trap carries `draw`. Here each drawing is rebuilt from the round's points and the
   option's value alone, in plain floats, with no Coord code: the second derivation. Then
     - the right option's drawing, and the question's, equal the truth (its own maths: the step arrows of AB, the
       midpoint by averaging, a gradient line by cross-multiplying, the right angle by the dot product)
     - every wrong option's drawing equals what its value should look like, and is NOT the truth
     - a typed answer nobody listed (drawOf) is drawn where its value says */

const kindWord = (t) => { // the triangle's kind from the dot product and side lengths, not from Coord
  const [A, B, D] = t, d2 = (P, Q) => (Q.x - P.x) ** 2 + (Q.y - P.y) ** 2, dot = (P, Q, R) => (Q.x - P.x) * (R.x - P.x) + (Q.y - P.y) * (R.y - P.y);
  const right = dot(A, B, D) === 0 || dot(B, A, D) === 0 || dot(D, A, B) === 0;
  const iso = d2(A, B) === d2(B, D) || d2(B, D) === d2(D, A) || d2(D, A) === d2(A, B);
  return right ? (iso ? 'right-angled isosceles' : 'right-angled') : iso ? 'isosceles' : 'scalene';
};
/** What the answer `val` to question `id` should look like in round r, worked out here. */
function expectedDraw(r, id, val) {
  const v = f(val), { A, B } = r;
  const seg = (P, Q) => ({ kind: 'segment', from: P, to: Q });
  const corner = { x: B.x, y: A.y };
  const sg = (x) => (x < 0 ? -1 : 1);
  const len = Math.hypot(B.x - A.x, B.y - A.y);
  switch (r.level + ':' + id) {
    case 'distance:xstep': return seg(A, { x: A.x + sg(B.x - A.x) * v, y: A.y });
    case 'distance:ystep': return seg(corner, { x: corner.x, y: corner.y + sg(B.y - A.y) * v });
    case 'distance:length': case 'distance:simplify': { const L2 = Math.sqrt(v); return seg(A, { x: A.x + (B.x - A.x) / len * L2, y: A.y + (B.y - A.y) / len * L2 }); }
    case 'middle:midx': return { kind: 'line', through: { x: v, y: 0 }, dx: 0, dy: 1 };
    case 'middle:midy': return { kind: 'line', through: { x: 0, y: v }, dx: 1, dy: 0 };
    case 'middle:mid': case 'steps:goal': return { kind: 'point', at: { x: f(val.x), y: f(val.y) } };
    case 'steep:xstep': return seg(A, { x: A.x + v, y: A.y });
    case 'steep:ystep': return seg(corner, { x: corner.x, y: corner.y + v });
    case 'steep:gradient': return C.isUndef(val) ? { kind: 'line', through: A, dx: 0, dy: 1 } : { kind: 'line', through: A, dx: val.d, dy: val.n };
    case 'find:direction': {
      // on the hidden point's line, from the known point's level (column) to the edge on the side the word names
      const known = r.unknown === 'y1' ? B : A, hid = r.unknown === 'y1' ? A : B;
      return r.unknown === 'x2' ? seg({ x: known.x, y: hid.y }, { x: val === 'right' ? 5.8 : -5.8, y: hid.y })
        : seg({ x: hid.x, y: known.y }, { x: hid.x, y: val === 'higher' ? 5.8 : -5.8 });
    }
    case 'find:letter': {
      // the row (across) or column (high) of the hidden point, if k is that coordinate of it, else of the known point
      const known = r.unknown === 'y1' ? B : A, hid = r.unknown === 'y1' ? A : B;
      if (val === 'gradient') return { kind: 'tag', at: { x: 0, y: -4.5 }, text: 'the gradient is ' + asFrac(f(r.m)).replace('-', '\u2212') + ', not k' };
      return val === 'high' ? seg({ x: r.unknown === 'x2' ? known.x : hid.x, y: -5.8 }, { x: r.unknown === 'x2' ? known.x : hid.x, y: 5.8 })
        : seg({ x: -5.8, y: r.unknown === 'x2' ? hid.y : known.y }, { x: 5.8, y: r.unknown === 'x2' ? hid.y : known.y });
    }
    case 'find:step': {
      if (r.unknown === 'x2') return seg({ x: A.x, y: B.y }, { x: A.x + v, y: B.y });
      if (r.unknown === 'y2') return seg(corner, { x: corner.x, y: corner.y + v });
      return seg({ x: A.x, y: B.y - v }, { x: A.x, y: B.y });
    }
    case 'find:a': { const hid = r.unknown === 'y1' ? A : B; return { kind: 'point', at: r.unknown === 'x2' ? { x: v, y: hid.y } : { x: hid.x, y: v } }; }
    case 'triangle:kind': { return { kind: 'tag', at: { x: (A.x + B.x + r.C.x) / 3, y: (A.y + B.y + r.C.y) / 3 }, text: val === val && kindWord.names[val] }; }
    case 'triangle:corner': {
      const V = { A, B, C: r.C };
      return { kind: 'angle', at: V[val], to: ['A', 'B', 'C'].filter((k) => k !== val).map((k) => V[k]) };
    }
  }
  throw new Error('no expected drawing for ' + r.level + ':' + id);
}
kindWord.names = { 'right-iso': 'right-angled isosceles', right: 'right-angled', iso: 'isosceles', scalene: 'scalene' };
/** The truth of the question, from the points of the round alone (not from q.truth). */
function drawTruth(r, id) {
  const { A, B } = r;
  switch (r.level + ':' + id) {
    case 'distance:xstep': case 'steep:xstep': return f(B.x - A.x) * (r.level === 'distance' ? Math.sign(B.x - A.x) || 1 : 1) || 0;
    case 'distance:ystep': case 'steep:ystep': return (B.y - A.y) * (r.level === 'distance' ? Math.sign(B.y - A.y) || 1 : 1) || 0;
    case 'distance:length': case 'distance:simplify': return (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
    case 'middle:midx': return (A.x + B.x) / 2;
    case 'middle:midy': return (A.y + B.y) / 2;
    case 'middle:mid': return { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    case 'steps:goal': return r.quarter ? { x: A.x + (r.given.E.x - A.x) / 4, y: A.y + (r.given.E.y - A.y) / 4 } : { x: 2 * r.given.M.x - r.given.P.x, y: 2 * r.given.M.y - r.given.P.y };
    case 'steep:gradient': return r.dx === 0 ? C.UNDEF : { n: r.dy, d: r.dx };
    case 'find:direction': {
      const known = r.unknown === 'y1' ? B : A, hid = r.unknown === 'y1' ? A : B;
      return r.unknown === 'x2' ? (hid.x > known.x ? 'right' : 'left') : hid.y > known.y ? 'higher' : 'lower';
    }
    case 'find:letter': return r.unknown === 'x2' ? 'across' : 'high';
    case 'find:step': return r.unknown === 'x2' ? B.x - A.x : r.unknown === 'y2' ? B.y - A.y : B.y - A.y;
    case 'find:a': return r.unknown === 'x2' ? B.x : r.unknown === 'y2' ? B.y : A.y;
    case 'triangle:corner': {
      const T3 = [A, B, r.C], at = (P, Q, R) => (Q.x - P.x) * (R.x - P.x) + (Q.y - P.y) * (R.y - P.y) === 0;
      return at(A, B, r.C) ? 'A' : at(B, A, r.C) ? 'B' : 'C';
    }
  }
  throw new Error('no truth for ' + r.level + ':' + id);
}
const drawSeen = new Set();
function checkDraws(r, w) {
  for (const q of r.qs) {
    const where = `draws ${w} ${q.id}`;
    drawSeen.add(r.level + ':' + q.id);
    if (r.level === 'triangle' && q.id === 'kind') {
      // the kind comes from the dot product and the sides, here, and its tag says so in words
      const word = kindWord([r.A, r.B, r.C]);
      ok(q.draw && q.draw.kind === 'tag' && q.draw.text === word, where, `truth tag "${q.draw && q.draw.text}", should be "${word}"`);
      for (const o of q.opts) {
        ok(!!o.draw, where, `option "${o.text}" has no drawing`);
        if (!o.draw) continue;
        ok(o.draw.text === kindWord.names[o.val], where, `option ${o.val} says "${o.draw.text}"`);
        ok(o.ok === (o.draw.text === word), where, `option ${o.val}: right=${!!o.ok} but its tag "${o.draw.text}" vs truth "${word}"`);
        ok(o.ok || !G.sameDraw(o.draw, q.draw), where, `wrong option ${o.val} is drawn like the truth`);
      }
      continue;
    }
    const tv = drawTruth(r, q.id);
    const want = expectedDraw(r, q.id, tv);
    ok(G.sameDraw(q.draw, want), where, `truth drawn as ${JSON.stringify(q.draw)}, worked out here as ${JSON.stringify(want)}`);
    for (const o of q.opts || []) {
      ok(!!o.draw, where, `option "${strip(o.text)}" has no drawing`);
      if (!o.draw) continue;
      ok(G.sameDraw(o.draw, expectedDraw(r, q.id, o.val)), where, `option "${strip(o.text)}" is drawn as ${JSON.stringify(o.draw)}, expected ${JSON.stringify(expectedDraw(r, q.id, o.val))}`);
      if (r.level === 'steep' && q.id === 'gradient') {
        // what she READS on the button ("undefined", "5", "-5/3", a stacked fraction) against the slope of what is drawn for it:
        // the drawing is checked against the printed words, not against the option's own value field, which it was built from
        const words = String(o.text).replace(/<[^>]+>/g, ' ').replace(/[−–]/g, '-').trim();
        const nums = (words.match(/\d+/g) || []).map(Number);
        const d = o.draw;
        if (/undefined/.test(words)) ok(d.kind === 'line' && d.dx === 0 && d.dy !== 0, where, `"undefined" is not drawn straight up: ${JSON.stringify(d)}`);
        else {
          const read = (words.startsWith('-') ? -1 : 1) * nums[0] / (nums[1] || 1);
          ok(nums.length >= 1 && nums.length <= 2 && d.kind === 'line' && d.dx !== 0 && close(d.dy / d.dx, read) && d.through.x === r.A.x && d.through.y === r.A.y, where,
            `the button says ${words} (${read}) but the line drawn through A has gradient ${d.dy}/${d.dx}`);
        }
      }
      if (r.level === 'find' && q.id === 'direction') {
        // geometry, not formulas: the side drawn for the right word holds the hidden point; a wrong word's side does not
        const hid = r.unknown === 'y1' ? r.A : r.B, d = o.draw, [P, Q] = [d.from || d.a, d.to || d.b];
        const on = P && Q && Math.abs((Q.x - P.x) * (hid.y - P.y) - (Q.y - P.y) * (hid.x - P.x)) < 1e-9
          && Math.min(P.x, Q.x) - 1e-9 <= hid.x && hid.x <= Math.max(P.x, Q.x) + 1e-9 && Math.min(P.y, Q.y) - 1e-9 <= hid.y && hid.y <= Math.max(P.y, Q.y) + 1e-9;
        ok(!!P && on === !!o.ok, where, `"${strip(o.text)}" drawn ${JSON.stringify(d)}: ${o.ok ? 'misses' : 'holds'} the hidden point (${hid.x}, ${hid.y})`);
      }
      if (r.level === 'find' && q.id === 'letter' && o.val !== 'gradient') {
        // geometry: the line drawn for the right answer holds the hidden point; the other one does not
        const hid = r.unknown === 'y1' ? r.A : r.B, d = o.draw;
        const holds = (d.from.x === d.to.x ? d.from.x === hid.x : d.from.y === hid.y);
        ok(holds === !!o.ok, where, `"${strip(o.text)}" drawn ${JSON.stringify(d)}: ${o.ok ? 'misses' : 'holds'} the hidden point (${hid.x}, ${hid.y})`);
      }
      if (o.ok) ok(G.sameDraw(o.draw, q.draw), where, `the right option is not drawn as the truth`);
      else ok(!G.sameDraw(o.draw, q.draw), where, `wrong option "${strip(o.text)}" (${o.trap}) is drawn exactly like the truth`);
    }
    for (const t of q.typed || []) {
      ok(!!t.draw, where, `typed trap ${t.trap} has no drawing`);
      if (!t.draw) continue;
      ok(G.sameDraw(t.draw, expectedDraw(r, q.id, t.val)), where, `typed trap ${t.trap} is drawn in the wrong place`);
      ok(!G.sameDraw(t.draw, q.draw), where, `typed trap ${t.trap} is drawn exactly like the truth`);
    }
    if (q.drawOf && r.level === 'find' && q.id === 'a') for (const v of [-6, -2.5, 0, 1, 4, 5.5]) ok(G.sameDraw(q.drawOf(v), expectedDraw(r, q.id, v)), where, `a typed ${v} is not drawn where ${v} is`);
  }
}
for (const [level, make] of Object.entries(C.ROUNDS)) for (const stage of [1, 2, 3]) for (let i = 0; i < N; i++) checkDraws(make(stage), `${level} stage ${stage}`);
for (const need of ['distance:xstep', 'distance:ystep', 'distance:length', 'distance:simplify', 'middle:midx', 'middle:midy', 'middle:mid', 'steps:goal', 'steep:xstep',
  'steep:ystep', 'steep:gradient', 'find:direction', 'find:step', 'find:a', 'triangle:kind', 'triangle:corner']) ok(drawSeen.has(need), 'draws', `no drawing was checked for ${need}`);

/* ---------------- Turn It: her answer drawn on the picture ----------------
   The same idea as Point Lab above. Every gradient option of every round (and every step option of the turn, and the
   number steps and the verdict) carries `draw`. Each is rebuilt here from the round's points and the option's value, in
   plain floats with no Turn or Coord code. Then
     - the question's drawing and the right option's drawing equal the truth (turnTruth, also floats)
     - every wrong option's drawing equals what its value looks like, and is NOT the truth
     - a drawing is also checked against the WORDS on its button: the slope of the drawn line is the number printed on
       the button, a tag says the printed word. (The value an option was built from is not the witness.)
     - the lines of a pair of equations (⑥) pass through the grid points they are drawn on, and lines that meet cross there */

/** A gradient as a plain float, or 'undef', read from the words on a button ("−5/3", "undefined", "2", a stacked fraction). */
const readButton = (html) => {
  const words = String(html).replace(/<[^>]+>/g, ' ').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  if (/undefined/.test(words)) return 'undef';
  const nums = (words.match(/\d+/g) || []).map(Number);
  if (nums.length < 1 || nums.length > 2) return NaN;
  return (words.startsWith('-') ? -1 : 1) * nums[0] / (nums[1] || 1);
};
const lineThrough = (P, g) => (g === 'undef' ? { kind: 'line', through: P, dx: 0, dy: 1 } : { kind: 'line', through: P, dx: 1, dy: g });
const rot90 = (x, y) => [-y, x];                                           // a quarter turn anticlockwise
/** What the answer `val` to question `id` of a Turn It round should look like, worked out here. */
function expectedTurnDraw(r, id, val) {
  const key = r.level + ':' + id, v = val === 'undef' || typeof val === 'string' ? val : f(val);
  const gradient = (x) => (C.isUndef(x) ? 'undef' : f(x));
  switch (key) {
    case 'parallel:gradL': return lineThrough(r.A, C.isUndef(val) ? 'undef' : v);
    case 'parallel:parallel': return lineThrough(r.P, C.isUndef(val) ? 'undef' : v);
    case 'turn:newx': return { kind: 'segment', from: r.A, to: { x: r.A.x + v, y: r.A.y } };
    case 'turn:newy': { const [nx] = rot90(r.B.x - r.A.x, r.B.y - r.A.y); return { kind: 'segment', from: { x: r.A.x + nx, y: r.A.y }, to: { x: r.A.x + nx, y: r.A.y + v } }; }
    case 'turn:perp': return lineThrough(r.A, C.isUndef(val) ? 'undef' : v);
    case 'reciprocal:perp': return lineThrough({ x: 0, y: 0 }, C.isUndef(val) ? 'undef' : v);
    case 'equation:gradL': case 'equation:want': return lineThrough(r.A, C.isUndef(val) ? 'undef' : v);
    case 'findk:need': return lineThrough(r.unknown === 'y1' ? r.B : r.A, C.isUndef(val) ? 'undef' : v);
    case 'check:g1': return lineThrough(r.P1, C.isUndef(val) ? 'undef' : v);
    case 'check:g2': return lineThrough(r.P2, C.isUndef(val) ? 'undef' : v);
    case 'check:verdict': return { kind: 'tag', at: { x: (r.P1.x + r.P2.x) / 2, y: (r.P1.y + r.P2.y) / 2 }, text: val };
    case 'check:product': return { kind: 'tag', at: { x: (r.P1.x + r.P2.x) / 2, y: (r.P1.y + r.P2.y) / 2 }, text: null };
    case 'reciprocal:tofrac': case 'reciprocal:flip': return { kind: 'tag', at: { x: 0, y: -3 }, text: null };
    default: return expectedDraw({ ...r, level: 'find' }, id, val);        // findk:direction / step / a are Point Lab's, drawn by Coord
  }
}
/** A tag's number, read from its words, against the value it stands for. */
const tagNumber = (t) => { const m = String(t).replace(/[−–]/g, '-').match(/^(-?\d+)(?:\/(\d+))?$/); return m ? Number(m[1]) / Number(m[2] || 1) : NaN; };
const turnDrawSeen = new Set();
function checkTurnDraws(r, w) {
  if (r.level === 'check') {
    // ⑥ is built backwards: both lines pass through the grid points they are drawn on, and lines that meet cross at one of them
    const e1 = fromText(r.t1), e2 = fromText(r.t2);
    ok(close(e1.a * r.P1.x + e1.b * r.P1.y, e1.d), `turn draws ${w}`, `"${r.t1}" misses its point ${JSON.stringify(r.P1)}`);
    ok(close(e2.a * r.P2.x + e2.b * r.P2.y, e2.d), `turn draws ${w}`, `"${r.t2}" misses its point ${JSON.stringify(r.P2)}`);
    if (r.truth !== 'parallel') ok(r.P1.x === r.P2.x && r.P1.y === r.P2.y, `turn draws ${w}`, 'lines that meet are not drawn crossing at one grid point');
    ok(onGrid(r.P1) && onGrid(r.P2), `turn draws ${w}`, 'a line is built on a point off the grid');
  }
  for (const q of r.qs) {
    const where = `turn draws ${w} ${q.id}`, key = r.level + ':' + q.id;
    turnDrawSeen.add(key);
    const tv = r.level === 'findk' && q.id !== 'need' ? drawTruth({ ...r, level: 'find' }, q.id) : turnTruth(r, q);   // the find steps are Point Lab's: its own truth
    const isTag = key === 'check:verdict' || key === 'check:product' || key === 'reciprocal:tofrac' || key === 'reciprocal:flip';
    const want = key === 'check:verdict' ? expectedTurnDraw(r, q.id, tv) : expectedTurnDraw(r, q.id, tv === 'undef' ? C.UNDEF : tv);
    ok(!!q.draw, where, 'the question has no drawing');
    if (!q.draw) continue;
    if (isTag) {
      if (key === 'check:verdict') ok(G.sameDraw(q.draw, want) && q.draw.at.x === want.at.x && q.draw.at.y === want.at.y, where, `truth drawn as ${JSON.stringify(q.draw)}, worked out here as ${JSON.stringify(want)}`);
      else ok(close(tagNumber(q.draw.text), tv) && q.draw.at.x === want.at.x && q.draw.at.y === want.at.y, where, `truth tag says "${q.draw.text}", the truth is ${tv}`);
    } else ok(G.sameDraw(q.draw, expectedTurnDraw(r, q.id, tv === 'undef' ? C.UNDEF : tv)), where, `truth drawn as ${JSON.stringify(q.draw)}, worked out here as ${JSON.stringify(expectedTurnDraw(r, q.id, tv === 'undef' ? C.UNDEF : tv))}`);
    for (const o of q.opts || []) {
      ok(!!o.draw, where, `option "${strip(o.text)}" has no drawing`);
      if (!o.draw) continue;
      if (isTag) {
        if (key === 'check:verdict') {
          ok(o.draw.kind === 'tag' && o.draw.text === strip(o.text).replace(/\|/g, '').trim(), where, `the button says "${strip(o.text)}" but the tag says "${o.draw.text}"`);
        } else {
          // the number on the picture is the number on the button, and the right one is the truth
          const read = readButton(o.text);
          ok(close(tagNumber(o.draw.text), read), where, `the button says ${read} but the tag on the picture says "${o.draw.text}"`);
          ok(!!o.ok === close(read, tv), where, `option ${read}: right=${!!o.ok} but the truth is ${tv}`);
        }
        ok(!!o.ok === G.sameDraw(o.draw, q.draw) || key !== 'check:verdict', where, `option "${strip(o.text)}": right=${!!o.ok} but drawn ${G.sameDraw(o.draw, q.draw) ? 'like' : 'unlike'} the truth`);
        if (key !== 'check:verdict') ok(o.ok || tagNumber(o.draw.text) !== tagNumber(q.draw.text), where, `wrong option "${strip(o.text)}" is written like the truth`);
        continue;
      }
      const exp = expectedTurnDraw(r, q.id, o.val);
      ok(G.sameDraw(o.draw, exp), where, `option "${strip(o.text)}" is drawn as ${JSON.stringify(o.draw)}, expected ${JSON.stringify(exp)}`);
      if (q.kind === 'gradient') {
        // the drawing against the words on the button, not against the option's own value
        const read = readButton(o.text), d = o.draw;
        ok(d.kind === 'line' && (read === 'undef' ? d.dx === 0 && d.dy !== 0 : d.dx !== 0 && close(d.dy / d.dx, read)), where,
          `the button says ${strip(o.text)} (${read}) but the line drawn has gradient ${d.dy}/${d.dx}`);
      }
      if (o.ok) ok(G.sameDraw(o.draw, q.draw), where, 'the right option is not drawn as the truth');
      else ok(!G.sameDraw(o.draw, q.draw), where, `wrong option "${strip(o.text)}" (${o.trap}) is drawn exactly like the truth`);
    }
    if (key === 'findk:a') for (const v of [-6, -2.5, 0, 1, 4, 5.5]) ok(G.sameDraw(q.drawOf(v), expectedDraw({ ...r, level: 'find' }, 'a', v)), where, `a typed ${v} is not drawn where ${v} is`);
    for (const t of q.typed || []) {
      ok(!!t.draw && G.sameDraw(t.draw, expectedTurnDraw(r, q.id, t.val)), where, `typed trap ${t.trap} is not drawn where its value says`);
      ok(!G.sameDraw(t.draw, q.draw), where, `typed trap ${t.trap} is drawn exactly like the truth`);
    }
  }
}
for (const [level, make] of Object.entries(T.ROUNDS)) for (const stage of [1, 2, 3]) for (let i = 0; i < N; i++) checkTurnDraws(make(stage), `${level} stage ${stage}`);
for (const need of ['parallel:gradL', 'parallel:parallel', 'turn:newx', 'turn:newy', 'turn:perp', 'reciprocal:tofrac', 'reciprocal:flip', 'reciprocal:perp', 'equation:gradL',
  'equation:want', 'findk:need', 'findk:direction', 'findk:step', 'findk:a', 'check:g1', 'check:g2', 'check:product', 'check:verdict']) ok(turnDrawSeen.has(need), 'turn draws', `no drawing was checked for ${need}`);

/* ---------------- Line Writer: her answer drawn on the picture ----------------
   Every option carries `draw`; every question carries `draw` (the right answer) and `drawOf` (any typed equation).
   Each drawing is rebuilt here from the WORDS on the button (the text she reads, through the parser) and the round's own
   numbers, never from the option's value field it was built from, in plain floats with no Writer code:
     - the right option's drawing, and the question's, are the truth (the real line, the real point, the real bar)
     - every wrong option is drawn where its button says, and is NOT the truth. The one exception is a right line in
       the wrong form: it is the same line, so it is drawn as words ("same line, wrong form"), never as a second line
     - any equation she types is drawn where it says (a line, a vertical line, a bar), and nothing when it is no line */

const wPlain = (h) => String(h).replace(/<span class="frac"><span class="num">([^<]*)<\/span><span class="den">([^<]*)<\/span><\/span>/g, '$1/$2')
  .replace(/<[^>]+>/g, '').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
/** A number or a gradient as the button prints it: "-3", "2/3", "undefined". */
function wReadNum(text) {
  const t = wPlain(text);
  if (/undefined/.test(t)) return 'undef';
  const m = t.match(/^(-?\d+)(?:\/(\d+))?$/);
  if (!m) throw new Error('cannot read a number from "' + t + '"');
  return Number(m[1]) / (m[2] ? Number(m[2]) : 1);
}
/** A point as the button prints it: "(3, -2)". */
function wReadPoint(text) {
  const m = wPlain(text).match(/^\((-?\d+), (-?\d+)\)$/);
  if (!m) throw new Error('cannot read a point from "' + text + '"');
  return { x: Number(m[1]), y: Number(m[2]) };
}
/** An equation as the button prints it, to ax + by = d for the letters given. */
function wReadEq(text, xv = 'x', yv = 'y') {
  const e = L.parseEquation(wPlain(text).toLowerCase());
  if (!e) throw new Error('cannot read an equation from "' + text + '"');
  return { a: f(e.co[xv.toLowerCase()] || 0), b: f(e.co[yv.toLowerCase()] || 0), d: f(e.k) };
}
// the shapes a drawing can have, built here
const wLine = (P, slope) => (slope === 'undef' ? { kind: 'line', through: P, dx: 0, dy: 1 } : { kind: 'line', through: P, dx: 1, dy: slope });
const wEq = ({ a, b, d }) => (a === 0 && b === 0 ? null : b === 0 ? wLine({ x: d / a, y: 0 }, 'undef') : wLine({ x: 0, y: d / b }, -a / b));
const wBar = (start, rate) => ({ kind: 'bar', start, rate });
// a gradient drawn without its place: any line with that slope (Line Writer ① draws m before c is answered)
const wSame = (u, v) => (v && v.kind === 'slope' ? !!u && u.kind === 'line' && u.dx !== 0 && close(u.dy / u.dx, v.slope) : u && v && u.kind === 'bar' ? v.kind === 'bar' && close(u.start, v.start) && close(u.rate, v.rate) : G.sameDraw(u, v));
const wSameEq = (e1, e2) => wSame(wEq(e1), wEq(e2));

/** What reading `v` of question `q` of round `r` should look like. null: nothing (a typed non-line). `extra` carries the truth of other questions. */
let wFormOn = null;
function wExpected(r, q, v, where) {
  const T = (id) => writerTruth(r, { ...q, id });
  switch (r.level + ':' + q.id) {
    case 'read:m': return wLine({ x: 0, y: T('c') }, v);
    case 'read:c': return wLine({ x: 0, y: v }, T('m'));
    case 'read:change': return v === 'slides' ? wLine({ x: 0, y: T('c') + 2 }, T('m')) : 'turns';
    case 'form:toGeneral': case 'form:toMC': return wEq(v);
    case 'form:move': return { kind: 'tag', at: { x: -3, y: -4.5 }, text: v };      // her rearranged line, written on the picture
    case 'form:grad': return wLine(wFormOn, v);              // hung on a dot of the given line
    case 'intercepts:xint': case 'intercepts:yint': return { kind: 'point', at: v };
    case 'point:c': return wLine({ x: 0, y: v }, f(r.m));
    case 'two:grad': case 'graph:grad': return wLine(r.A, v);
    case 'two:c': case 'graph:c': return wLine({ x: 0, y: v }, (r.B.y - r.A.y) / (r.B.x - r.A.x));
    case 'graph:on': return { kind: 'point', at: v };
    case 'point:line': case 'two:line': case 'graph:line': case 'through:line': return wEq(v);
    case 'through:mid': return { kind: 'point', at: v };
    case 'through:gradL': return r.kind === 'bisector' ? wLine(r.A, v) : wEq(fromText(r.text));   // the truth is L (or AB) itself
    case 'through:want': return wLine(r.kind === 'bisector' ? { x: (r.A.x + r.B.x) / 2, y: (r.A.y + r.B.y) / 2 } : r.P, v);
    case 'through:c': return wLine({ x: 0, y: v }, T('want'));
    case 'story:start': return wBar(v, T('rate'));
    case 'story:rate': return wBar(T('start'), v);
    case 'story:line': return wBar(v.start, v.rate);
  }
  throw new Error('no expected Line Writer drawing for ' + r.level + ':' + q.id + ' ' + where);
}
/**
 * Questions whose drawing is held back: asked before the question whose answer the full drawing would give away.
 * Early form: m is a line of that slope anywhere (the leak check below says where it may not be); a start is a flat bar.
 * `late` (the full form, for after the next question is answered) is the old expectation.
 */
const wEarly = (r, q) => (r.level === 'read' && q.id === 'm') || (r.level === 'story' && q.id === 'start');
const wExpectedEarly = (r, q, v) => (r.level === 'read' ? { kind: 'slope', slope: v } : wBar(v, 0));
/** The truth as a reading, from writerTruth. */
function wTruthReading(r, q) {
  if (r.level === 'graph' && q.id === 'on') return r.A;                // she may read any corner the line passes through; the one offered is A
  const t = writerTruth(r, q);
  if (q.kind === 'line') {
    if (r.level === 'story') { const [P0, P1] = t.pts; return { start: P0[r.y], rate: P1[r.y] - P0[r.y] }; }
    const [P0, P1] = t.pts;                                       // two points of the line → ax + by = d
    const a = P0.y - P1.y, b = P1.x - P0.x;
    return { a, b, d: a * P0.x + b * P0.y };
  }
  if (q.kind === 'form') return t.shape === 'general' ? { a: t.a, b: t.b, d: t.d } : { a: -t.m, b: 1, d: t.c };
  return t;
}
/** The reading of an option from its button. */
function wOptReading(r, q, o) {
  if (q.kind === 'num' || q.kind === 'gradient') return wReadNum(o.text);
  if (q.kind === 'point' || q.kind === 'onpoint') return wReadPoint(o.text);
  if (q.kind === 'tag' && q.id === 'move') return o.text;
  if (q.kind === 'tag') return /slide/i.test(o.text) ? 'slides' : 'turns';
  if (q.kind === 'form') return wReadEq(o.text);
  if (q.kind === 'line' && r.level === 'story') { const e = wReadEq(o.text, r.x, r.y); return { start: e.d / e.b, rate: -e.a / e.b }; }
  if (q.kind === 'line') return wReadEq(o.text);
  throw new Error('no reading for kind ' + q.kind);
}
const wSeen = new Set();
function checkWriterDraws(r, w) {
  for (const q of r.qs) {
    const where = `writer draws ${w} ${q.id}`;
    wSeen.add(r.level + ':' + q.id);
    ok(!!q.draw && typeof q.drawOf === 'function', where, 'the question has no draw / drawOf');
    if (!q.draw) continue;
    if (r.level === 'form' && q.id === 'grad') {
      wFormOn = q.draw.through; const l = fromText(r.text);
      ok(close(l.a * wFormOn.x + l.b * wFormOn.y, l.d), where, `the gradient is hung on ${JSON.stringify(wFormOn)}, which is not on ${r.text}`);
    }
    const truthR = wTruthReading(r, q);
    let wantTruth = wEarly(r, q) ? wExpectedEarly(r, q, truthR) : wExpected(r, q, truthR, where);
    // the changed line: slides keeps the gradient and moves c up by 2; turns keeps c and changes the gradient. Judged on the line itself.
    const changeOk = (d, slides) => {
      const m0 = writerTruth(r, { ...q, id: 'm' }), c0 = writerTruth(r, { ...q, id: 'c' });
      if (!(d.kind === 'line' && d.dx !== 0)) return false;
      const m1 = d.dy / d.dx, c1 = d.through.y - d.through.x * m1;
      return slides ? close(m1, m0) && close(c1, c0 + 2) : !close(m1, m0) && close(c1, c0);
    };
    if (r.level === 'read' && q.id === 'change') ok(changeOk(q.draw, truthR === 'slides'), where, 'the right guess is not drawn as the line it describes');
    else if (wEarly(r, q)) {
      ok(wSame(q.draw, wExpectedEarly(r, q, truthR)), where, `truth drawn as ${JSON.stringify(q.draw)}, should be only the gradient / the start`);
      { const full = wExpected(r, q, truthR, where); ok(!!q.draw.late && wSame(q.draw.late, full) && wSame(q.drawLate, full), where, 'the held-back drawing has no full form (late / drawLate) that is the truth'); }
    } else ok(wSame(q.draw, wantTruth), where, `truth drawn as ${JSON.stringify(q.draw)}, worked out here as ${JSON.stringify(wantTruth)}`);
    for (const o of q.opts || []) {
      ok(!!o.draw, where, `option "${wPlain(o.text)}" has no drawing`);
      if (!o.draw) continue;
      const reading = wOptReading(r, q, o);
      let want;
      if (r.level === 'read' && q.id === 'change') { ok(changeOk(o.draw, reading === 'slides'), where, `the guess "${wPlain(o.text)}" is not drawn as what it says`); want = o.draw; }
      else if (r.level === 'through' && q.id === 'gradL') {
        // L (or AB) with the button's gradient, hung on a point that really lies on L (or on A)
        const on = o.draw.through;
        if (r.kind === 'bisector') ok(close(on.x, r.A.x) && close(on.y, r.A.y) || close(on.x, r.B.x) && close(on.y, r.B.y), where, `option "${wPlain(o.text)}" hangs on ${JSON.stringify(on)}, which is neither A nor B`);
        if (r.kind !== 'bisector') { const l = fromText(r.text); ok(close(l.a * on.x + l.b * on.y, l.d), where, `option "${wPlain(o.text)}" hangs on ${JSON.stringify(on)}, which is not on L`); }
        want = wLine(on, reading);
      } else if (wEarly(r, q)) {
        want = wExpectedEarly(r, q, reading);
        const full = wExpected(r, q, reading, where);
        ok(!!o.draw.late && wSame(o.draw.late, full), where, `option "${wPlain(o.text)}" has no full form in late, or it is not ${JSON.stringify(full)}`);
      } else {
        want = wExpected(r, q, reading, where);
        if (q.kind === 'form' && !o.ok && wSameEq(reading, truthR)) want = { kind: 'tag', at: o.draw.at, text: 'same line, wrong form' };   // same line: words
      }
      ok(wSame(o.draw, want), where, `option "${wPlain(o.text)}" is drawn as ${JSON.stringify(o.draw)}, the button says ${JSON.stringify(want)}`);
      if (want.kind === 'slope') want = { kind: 'line', through: o.draw.through, dx: o.draw.dx, dy: o.draw.dy };   // judged on the line as drawn: its slope is the button's
      if (o.ok) ok(wSame(o.draw, q.draw), where, 'the right option is not drawn as the truth');
      else ok(!wSame(o.draw, q.draw), where, `wrong option "${wPlain(o.text)}" (${o.trap}) is drawn exactly like the truth`);
      // the sentence under a wrong answer ("Your line goes down. The right one goes up.") says what the drawing shows: judged on the geometry the button gives
      if (!o.ok && o.draw.kind !== 'tag' && !(r.level === 'read' && q.id === 'change')) {
        const said = W.see(o.draw, q.draw), sl = (d) => (d.dx === 0 ? Infinity : d.dy / d.dx);
        const way = (v) => (v === Infinity ? 'goes straight up' : close(v, 0) ? 'is flat' : v > 0 ? 'goes up' : 'goes down');
        ok(said !== '' && said.split(/(?<=\.)\s/).every((x) => x.split(' ').length <= 14), where + ' says', `no short sentence for a wrong option (${o.trap}): "${said}"`);
        if (wantTruth.kind === 'slope') wantTruth = { kind: 'line', through: q.draw.through, dx: q.draw.dx, dy: q.draw.dy };
        if (want.kind === 'line' && wantTruth.kind === 'line') {
          const a = sl(want), b = sl(wantTruth), m = said.match(/^Your line (goes up|goes down|is flat|goes straight up)\. The right one (goes up|goes down|is flat|goes straight up)\.$/);
          if (m) ok(m[1] === way(a) && m[2] === way(b) && m[1] !== m[2], where + ' says', `"${said}" but yours is ${way(a)} and the right one ${way(b)}`);
          else if (/steeper|flatter/.test(said)) ok(way(a) === way(b) && (/steeper/.test(said) ? Math.abs(a) > Math.abs(b) : Math.abs(a) < Math.abs(b)), where + ' says', `"${said}" but the slopes are ${a} and ${b}`);
          else {
            const cut = (d, v) => (v === Infinity ? d.through.x : d.through.y - d.through.x * v);
            const sits = said.match(/sits (higher up|lower down|further right|further left)/);
            ok(!!sits && (a === b || close(a, b)) && (/higher|right/.test(sits[1]) ? cut(want, a) > cut(wantTruth, b) : cut(want, a) < cut(wantTruth, b)), where + ' says', `"${said}" but the slopes are ${a} and ${b}`);
          }
        } else if (want.kind === 'point') {
          const dx = want.at.x - wantTruth.at.x, dy = want.at.y - wantTruth.at.y;
          const m = said.match(/^Your dot is (?:(\d+) (right|left))?(?: and )?(?:(\d+) (up|down))? from the right one\.$/);
          ok(!!m && (m[1] ? Number(m[1]) * (m[2] === 'right' ? 1 : -1) : 0) === dx && (m[3] ? Number(m[3]) * (m[4] === 'up' ? 1 : -1) : 0) === dy, where + ' says', `"${said}" for a dot at ${dx}, ${dy} from the right one`);
        } else if (want.kind === 'bar') {
          const grows = (d) => d.rate > 0;
          if (/grow|shrink/.test(said)) ok(grows(want) !== grows(wantTruth) && (/make it grow/.test(said) ? grows(want) : !grows(want)), where + ' says', `"${said}" but rates are ${want.rate} and ${wantTruth.rate}`);
          else if (/faster|slower/.test(said)) ok(Math.sign(want.rate) === Math.sign(wantTruth.rate) && (/faster/.test(said) ? Math.abs(want.rate) > Math.abs(wantTruth.rate) : Math.abs(want.rate) < Math.abs(wantTruth.rate)), where + ' says', `"${said}" but rates are ${want.rate} and ${wantTruth.rate}`);
          else ok(/starts (higher|lower)/.test(said) && close(want.rate, wantTruth.rate) && (/higher/.test(said) ? want.start > wantTruth.start : want.start < wantTruth.start), where + ' says', `"${said}" for starts ${want.start} and ${wantTruth.start}`);
        }
      }
      if (q.kind === 'form' && o.draw.kind === 'tag') ok(o.trap === 'x-negative', where, `only the x-negative trap is the same line, not ${o.trap}`);
    }
    // a typed answer: every trap she may type is drawn like its option, and equations nobody listed are drawn where they say
    if (q.kind === 'line') {
      const x = r.level === 'story' ? r.x.toLowerCase() : 'x', y = r.level === 'story' ? r.y.toLowerCase() : 'y';
      const typed = [[y + ' = 2' + x + ' - 3', 2, -3], [y + ' = -1/2' + x + ' + 1', -0.5, 1], [y + ' = 4', 0, 4], [y + ' = ' + x, 1, 0], [y + ' = -3' + x, -3, 0]];
      for (const [text, m, c] of typed) {
        const got = q.drawOf(L.parseEquation(text));
        const want = r.level === 'story' ? wBar(c, m) : wLine({ x: 0, y: c }, m);
        ok(wSame(got, want), where, `typed "${text}" is drawn as ${JSON.stringify(got)}, should be ${JSON.stringify(want)}`);
      }
      if (r.level !== 'story') {
        for (const [text, a, b, d] of [['3x + 2y = 6', 3, 2, 6], ['x = 4', 1, 0, 4], ['x = -1', 1, 0, -1], ['2x + 3y = 0', 2, 3, 0], ['5 = 3x + y', 3, 1, 5]]) {
          const e = L.parseEquation(text);
          ok(wSame(q.drawOf(e), wEq({ a, b, d })), where, `typed "${text}" is not drawn as ${a}x + ${b}y = ${d}`);
        }
        ok(q.drawOf({ co: {}, k: { n: 3, d: 1 } }) === null, where, 'an equation with no x and no y was drawn');
      } else ok(q.drawOf(L.parseEquation('5 = ' + x)) === null, where, 'a story equation with no y was drawn as a bar');
    }
  }
}
/**
 * No drawing shown before question k is answered gives away the answer to k. Judged on the geometry, with k's answer from writerTruth:
 * a question for c must not have had a line drawn across the y-axis at c; a question for the rate must not have had a bar with that rate.
 * Drawings before k = every option of every earlier question (her wrong picks, and the right one that joins them) and the question's own.
 * The right gradient through a GIVEN point (two:grad, graph:grad, through:want) is the line itself, by definition: not judged, listed in the report.
 */
const wLeakExempt = new Set(['two:grad', 'graph:grad', 'through:want']);
const wLeakChecked = new Set();
function checkWriterLeaks(r, w) {
  r.qs.forEach((qk, k) => {
    if (!(qk.id === 'c' || (r.level === 'story' && qk.id === 'rate'))) return;
    const secret = writerTruth(r, qk), rate = r.level === 'story';
    // a crossing at c that is only a GIVEN point sitting on the y-axis at c (A = (0, c), or the question's own line L crossing there) is not a leak
    const givenAt = [r.A, r.B, r.P].filter(Boolean).map((p) => ({ x: p.x, y: p.y }));
    if (r.level === 'through' && r.kind !== 'bisector') { const l = fromText(r.text); if (l.b !== 0) givenAt.push({ x: 0, y: l.d / l.b }); }
    if (r.level === 'through' && r.kind === 'bisector' && r.A.x !== r.B.x) givenAt.push({ x: 0, y: r.A.y - r.A.x * (r.B.y - r.A.y) / (r.B.x - r.A.x) });   // the given line AB
    const onGiven = givenAt.some((p) => p.x === 0 && close(p.y, secret));
    const gives = (d) => !!d && !(onGiven && !rate) && (rate ? d.kind === 'bar' && close(d.rate, secret)
      : d.kind === 'line' && d.dx !== 0 && close(d.through.y - d.through.x * (d.dy / d.dx), secret));
    for (const qj of r.qs.slice(0, k)) {
      wLeakChecked.add(r.level + ':' + qk.id);
      const shown = [...(qj.opts || []).map((o) => [o.draw, 'option "' + wPlain(o.text) + '"']), [qj.draw, 'the right drawing']];
      for (const [d, what] of shown) {
        if (wLeakExempt.has(r.level + ':' + qj.id) && what === 'the right drawing') continue;
        if (wLeakExempt.has(r.level + ':' + qj.id) && qj.opts && qj.opts.some((o) => o.draw === d && o.ok)) continue;
        ok(!gives(d), `writer leak ${w} ${qj.id} -> ${qk.id}`, `[${r.kind} text=${r.text}] ${what} of ${qj.id} is drawn ${JSON.stringify(d)} before ${qk.id} = ${secret} is answered: it shows the answer`);
      }
    }
  });
}
for (const [level, make] of Object.entries(W.ROUNDS)) for (const stage of [1, 2, 3]) for (let i = 0; i < N; i++) { const r = make(stage); checkWriterDraws(r, `${level} stage ${stage}`); checkWriterLeaks(r, `${level} stage ${stage}`); }
for (const need of ['read:m', 'read:c', 'read:change', 'form:grad', 'form:toGeneral', 'form:toMC', 'intercepts:xint', 'intercepts:yint', 'point:c', 'point:line', 'two:grad', 'two:c', 'two:line',
  'graph:on', 'graph:grad', 'graph:c', 'graph:line', 'through:mid', 'through:gradL', 'through:want', 'through:c', 'through:line', 'story:start', 'story:rate', 'story:line']) ok(wSeen.has(need), 'writer draws', `no drawing was checked for ${need}`);
for (const need of ['read:c', 'two:c', 'graph:c', 'through:c', 'story:rate']) ok(wLeakChecked.has(need), 'writer leak', `no earlier drawing was checked against ${need}`);
// the given line of a form round is the line in its text
for (let i = 0; i < N; i++) for (const stage of [1, 2, 3]) {
  const r = W.ROUNDS.form(stage), l = fromText(r.text);
  ok(wSame(r.given, wEq(l)), 'writer draws form', `the given line is not the line of "${r.text}"`);
}

// "for ax + by = c the gradient is a": in every general-form round the a-trap is offered, is not the truth, and the truth is −a/b of the printed text
{
  let seen = 0;
  for (let i = 0; i < N * 3; i++) for (const stage of [1, 2, 3]) {
    const r = W.ROUNDS.form(stage);
    if (r.dir !== 'toMC') continue;
    seen++;
    const { a, b } = fromText(r.text), g = r.qs.find((q) => q.id === 'grad'), w = 'writer form gradient';
    ok(!!g && g === r.qs[stage === 1 ? 1 : 0], w, `no gradient question after the move step in ${r.text}`);
    if (!g) continue;
    const readings = g.opts.map((o) => ({ o, v: wReadNum(o.text) }));
    const t = readings.filter((x) => close(x.v, -a / b));
    ok(t.length === 1 && t[0].o.ok, w, `${r.text}: the right option is not exactly the one worth ${-a / b}`);
    const aTrap = readings.find((x) => x.o.trap === 'gradient-is-a');
    ok(!!aTrap && close(aTrap.v, a) && !aTrap.o.ok && !close(aTrap.v, -a / b), w, `${r.text}: the a-trap (${a}) is missing, is marked right, or equals the truth`);
    if (aTrap) ok(/not alone yet/.test(plainText(aTrap.o.why)) && plainText(aTrap.o.why).includes('The gradient is ' + asFrac(-a / b).replace('-', '-')), w, 'a-trap feedback: ' + plainText(aTrap.o.why));
    ok(plainText(g.rungs[1].say) === 'Get y alone first. Then the number in front of x is the gradient.', w, 'rung 2: ' + plainText(g.rungs[1].say));
  }
  ok(seen > 20, 'writer form gradient', `only ${seen} general-form rounds were played`);
  let yseen = 0;
  for (let i = 0; i < N * 3; i++) {
    const r = W.ROUNDS.intercepts(1), { b, d } = fromText(r.text), y = r.qs.find((q) => q.id === 'yint');
    const cTrap = y.opts.find((o) => o.trap === 'c-is-d');
    if (b === 1) continue;
    yseen++;
    ok(!!cTrap && !cTrap.ok && close(wReadPoint(cTrap.text).y, d) && close(wReadPoint(cTrap.text).x, 0) && !close(d / b, d), 'writer c-is-d', `${r.text}: the c trap (0, ${d}) is missing or wrong`);
  }
  ok(yseen > 20, 'writer c-is-d', 'too few rounds played');
}

/* ---------------- Point Lab: the Stuck? ladders ----------------
   Every question of every round at every stage carries three rungs (look, think, do): words, at most 25 of them,
   a `look` that names a part of the card. Rungs 1 and 2 must not give the answer away, rung 3 must state it, and
   its last bold move must BE the answer. The answer is worked out here, from the round's points, in floats, and
   written as text by code of its own (a brute-force surd, a search for a small denominator): nothing of Coord's
   text or maths is reused. A number she can already see (a given point, the title, an earlier answer) may be
   quoted in rungs 1 and 2. At stage 3 no picture is drawn, so every rung points at the words and none talks about
   a picture. */
const PL_LOOKS = new Set(['question', 'options', 'grid', 'AB', 'tri', 'tracks', 'sq', 'guide', 'work']);
const PL_PICTURE = new Set(['grid', 'AB', 'tri', 'tracks', 'sq', 'guide']);
const KIND_TEXT = { 'right-iso': 'Right-angled and isosceles (two equal sides)', right: 'Right-angled (no equal sides)', iso: 'Isosceles: two equal sides, no right angle', scalene: 'Scalene: no equal sides, no right angle' };
const surdOf = (M) => {                                              // brute force: biggest square factor
  let k = 1;
  for (let j = 1; j * j <= M; j++) if (M % (j * j) === 0) k = j;
  const r = M / (k * k);
  return r === 1 ? String(k) : (k === 1 ? '' : String(k)) + '√' + r;
};
const ptTextOf = (p) => `(${asFraction(p.x)}, ${asFraction(p.y)})`;
/** The right answer of a question as text, from the round's points and nothing else. */
function plAnswer(r, q, stage) {
  if (q.kind === 'typed') {                                          // k, from the gradient and the known end
    const m = f(r.m), dX = r.B.x - r.A.x, dY = r.B.y - r.A.y;
    return asFraction(r.unknown === 'y2' ? r.A.y + m * dX : r.unknown === 'x2' ? r.A.x + dY / m : r.B.y - m * dX);
  }
  const t = truthOf(r, q);
  switch (`${r.level}:${q.id}`) {
    case 'distance:length': return stage < 3 && /^\d+√/.test(surdOf(t)) ? '√' + t : surdOf(t);
    case 'distance:simplify': return surdOf(t);
    case 'middle:mid': case 'steps:goal': return ptTextOf(t);
    case 'steep:gradient': return t === 'undef' ? 'undefined' : asFraction(t);
    case 'triangle:kind': return KIND_TEXT[t];
    case 'triangle:corner': return 'at ' + t;
    case 'find:direction': return t;
    case 'find:letter': return (t === 'high' ? 'how high ' : 'how far across ') + /([AB])\([^()]*\bk\b[^()]*\)/.exec(r.statement)[1] + ' is';
    default: return asFraction(t);
  }
}
/** What she can already see when she asks: the given points, the question, the titles so far, her earlier answers. */
function plSeen(r, stage, upTo) {
  const out = new Set(tokensOf(r.statement || ''));
  const pts = r.given ? Object.values(r.given) : [r.A, r.B, r.C];
  for (const p of pts) if (p) { out.add(asFraction(p.x)); out.add(asFraction(p.y)); out.add(ptTextOf(p)); }
  r.qs.slice(0, upTo + 1).forEach((q) => tokensOf(q.title).forEach((x) => out.add(x)));
  r.qs.slice(0, upTo).forEach((q) => out.add(plAnswer(r, q, stage)));
  for (const x of [...out]) if (x.includes('/')) x.split('/').forEach((part) => out.add(part));   // a fraction on screen shows its top and bottom
  for (const x of [...out]) if (x.startsWith('-')) out.add(x.slice(1));                              // and a number with a sign shows its size
  return out;
}
const reEscape = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Is the answer in the text as a thing of its own, not inside a longer number, a power or a word? */
const plStands = (text, ans) => new RegExp('(?<![\\d./√²A-Za-z-])' + reEscape(ans) + '(?![\\d/²]|\\.\\d|[A-Za-z])').test(text.replace(/\s*,\s*/g, ', '));
const plLastBold = (h) => { const m = [...String(h).matchAll(/<b>(.*?)<\/b>/g)]; return m.length ? normText(m[m.length - 1][1]) : null; };
const plTrouble = new Set();

function checkPointLadder(where, r, stage) {
  r.qs.forEach((q, qi) => {
    const w = `${where} ${q.id}`;
    ok(Array.isArray(q.rungs) && q.rungs.length === 3, w, 'not exactly 3 rungs');
    if (!Array.isArray(q.rungs) || q.rungs.length !== 3) return;
    const ans = plAnswer(r, q, stage), seen = plSeen(r, stage, qi);
    q.rungs.forEach((x, i) => {
      const t = normText(sayOf(x));
      ok(t.split(' ').filter((y) => /^[A-Za-z]{2,}[.,:?]?$/.test(y)).length >= (i < 2 ? 3 : 2), w, `rung ${i + 1} has no words in it: "${t}"`);
      ok(wordsOf(sayOf(x)) <= 25, w, `rung ${i + 1} has ${wordsOf(sayOf(x))} words: "${t}"`);
      ok(!/\b(simply|just|obviously)\b/i.test(t), w, `rung ${i + 1} says simply/just/obviously`);
      ok(PL_LOOKS.has(x.look), w, `rung ${i + 1} looks at "${x.look}", which is not a part of the card`);
      if (stage === 3) ok(!PL_PICTURE.has(x.look), w, `rung ${i + 1} lights "${x.look}" but stage 3 draws no picture`);
      if (x.look === 'tracks') ok(stage === 1, w, 'only stage 1 draws the tracks');
      if (i === 0 && stage === 3) ok(!/\b(picture|dashed|drawn|grid|arrow)\b/i.test(t), w, 'rung 1 talks about a picture at stage 3: "' + t + '"');
      if (i < 2) {
        let gives;
        if (q.kind === 'tag') {
          const others = q.opts.filter((o) => !o.ok).map((o) => normText(o.text));
          const has = (s) => new RegExp(q.id === 'direction' ? '\\b' + s + '\\b' : reEscape(s), 'i').test(t);
          gives = has(ans) && !others.some(has);
        } else gives = !seen.has(ans) && plStands(t, ans);
        ok(!gives, w, `rung ${i + 1} gives the answer "${ans}" away: "${t}"`);
      } else {
        const has = q.kind === 'tag' ? new RegExp(q.id === 'direction' ? '\\b' + ans + '\\b' : reEscape(ans), 'i').test(t) : plStands(t, ans);
        ok(has, w, `rung 3 does not hold the answer "${ans}": "${t}"`);
        ok(plLastBold(x.say) === ans, w, `the bold move in rung 3 is "${plLastBold(x.say)}", not "${ans}"`);
      }
    });
    plTrouble.add(`${r.level}:${q.id}` + (r.level === 'steep' && q.id === 'gradient' ? ':' + r.kind : '') + (r.level === 'find' ? ':' + r.unknown : ''));
  });
}
for (const [level, make] of Object.entries(C.ROUNDS)) for (const stage of [1, 2, 3]) for (let i = 0; i < N; i++) {
  checkPointLadder(`point ladder ${level} stage ${stage}`, make(stage), stage);
}
for (let i = 0; i < N * 3; i++) {
  const r = C.mistakeRound(), w = `point ladder mistake ${r.topic} ${r.err}`, bad = coordWrongLines(r)[0];
  ok(Array.isArray(r.rungs) && r.rungs.length === 3, w, 'not exactly 3 rungs');
  if (!Array.isArray(r.rungs)) continue;
  r.rungs.forEach((x, k) => {
    const t = normText(sayOf(x));
    ok(wordsOf(sayOf(x)) <= 25 && t.split(' ').filter((y) => /[A-Za-z]{3,}/.test(y)).length >= 3, w, `rung ${k + 1}: ${wordsOf(sayOf(x))} words: "${t}"`);
    ok(x.look === 'work', w, `rung ${k + 1} looks at "${x.look}", not the lines`);
    if (k < 2) {
      ok(!t.includes(normText(bad.text)), w, `rung ${k + 1} shows the wrong line: "${t}"`);
      ok(!/\b(first|second|third|fourth|last|[1-6](st|nd|rd|th))\b/i.test(t.replace(/^Read the lines one at a time\./, '')), w, `rung ${k + 1} says which line: "${t}"`);
    } else ok(t.includes(normText(bad.text)), w, `rung 3 does not show the wrong line "${bad.text}": "${t}"`);
  });
}
for (const need of ['distance:xstep', 'distance:ystep', 'distance:length', 'distance:simplify', 'middle:midx', 'middle:midy', 'middle:mid', 'steps:goal',
  'steep:xstep', 'steep:ystep', 'steep:gradient:slope', 'steep:gradient:vertical', 'steep:gradient:flat', 'find:direction:x2', 'find:direction:y2', 'find:direction:y1',
  'find:step:x2', 'find:step:y2', 'find:step:y1', 'find:a:x2', 'find:a:y2', 'find:a:y1', 'triangle:kind', 'triangle:corner']) {
  ok(plTrouble.has(need), 'point ladder', `no ladder was checked for ${need}`);
}

/* ---------------- Rule Finder: her answer drawn on the picture ----------------
   Every option and every rule she can type is drawn for the case on the picture. Here each drawing is rebuilt from the
   WORDS on the button (or her typed text), read by this file's own evaluator, never from the option's value field, which
   the generator built the drawing from: the second derivation. A length is the unit vector along AB times the number; a
   gradient line is dx = 1, dy = gradient; a line ax + by = k is found from its foot of the perpendicular from O. Then
     - the right option's drawing, and the question's, equal the expected drawing of the truth
     - every wrong option's drawing equals the expected drawing of ITS words, for every case she can step to
     - a wrong option is drawn like the truth only where its own words give the truth too (a claim that happens to hold)
     - any text she types is drawn where its words say, and an unreadable text is not drawn */

const rfFoot = (a, b, k) => { const s = a * a + b * b; return { kind: 'line', through: { x: a * k / s, y: b * k / s }, dx: -b, dy: a }; };
const rfPlain = (o) => String(o.text === undefined ? o.val : o.text).replace(/<[^>]+>/g, '');
/** The drawing the words of option o ask for, for case c. Tags carry the text, or the number the text must equal. */
function rfExpect(kind, q, o, c) {
  const words = rfPlain(o), AB = Math.hypot(c.p || 0, c.q || 0), ab = /m\(AB\)/.test(q.title);
  const reachAt = (len) => ({ kind: 'segment', from: { x: 0, y: 0 }, to: { x: c.p / AB * len, y: c.q / AB * len } });
  const slopeAt = (g) => ({ kind: 'line', through: ab ? { x: c.p, y: 0 } : { x: 0, y: 0 }, dx: 1, dy: g });
  const fromA = (g) => ({ kind: 'line', through: { x: c.p, y: 0 }, dx: 1, dy: g });
  if (q.id === 'notice') {
    if (kind === 'half') {
      if (/same as AB/.test(words)) return reachAt(AB);
      if (/AB − 2/.test(words)) return reachAt(AB - 2);
      if (/half of p \+ q/.test(words)) return reachAt((c.p + c.q) / 2);
      if (/half of AB/.test(words)) return reachAt(AB / 2);
    } else if (kind === 'grad') {
      if (/opposite sign/.test(words)) return fromA(-c.q / c.p);
      if (/same/.test(words)) return fromA(c.q / c.p);
      if (/flipped/.test(words)) return fromA(c.p / c.q);
      if (/multiply to −1/.test(words)) return fromA(-c.p / c.q);
    } else if (kind === 'product') return { kind: 'tag', text: words };
    else if (kind === 'origin') {
      if (/change one sign/.test(words)) return rfFoot(c.b, -c.a, 0);
      if (/^Swap a and b$/.test(words)) return rfFoot(c.b, c.a, 0);
      if (/^Keep a and b/.test(words)) return rfFoot(c.a, c.b, 0);
      if (/both signs/.test(words)) return rfFoot(-c.a, -c.b, 0);
    } else {
      if (/left side of P/.test(words)) return rfFoot(c.b, -c.a, c.b * c.h - c.a * c.k);
      if (/the number of L/.test(words)) return rfFoot(c.b, -c.a, c.d);
      if (/left side of L/.test(words)) return rfFoot(c.b, -c.a, c.a * c.h + c.b * c.k);
      if (/h \+ k/.test(words)) return rfFoot(c.b, -c.a, c.h + c.k);
    }
    throw new Error('no expected drawing for notice ' + kind + ': ' + words);
  }
  const asked = q.id === 'predict' || q.id === 'verify';
  if (q.id === 'constant') return rfFoot(c.b, -c.a, evalText(words, { h: c.h, k: c.k }));
  if (kind === 'half') return reachAt(asked ? surdF(words) : evalText(words, c));
  if (kind === 'grad') return slopeAt(asked ? evalText(words, {}) : evalText(words, c));
  if (kind === 'product') return { kind: 'tag', num: asked ? evalText(words, {}) : evalText(words, c) };
  const e = eqnOf(words, asked ? {} : c);
  return rfFoot(e.a, e.b, e.k);
}
const rfSame = (d, e) => (!d || !e ? d === e : e.kind === 'tag'
  ? d.kind === 'tag' && (e.num !== undefined ? close(evalText(d.text, {}), e.num) : d.text === e.text)
  : G.sameDraw(d, e));
const rfDrawSeen = new Set();
let rfWrongDrawn = 0, rfWrongDiffer = 0;
function rfCheckQuestion(kind, q, c, where, sampled) {
  const w = `${where} ${q.id}`;
  rfDrawSeen.add(kind + ':' + q.id);
  const right = q.opts.find((o) => o.ok), want = rfExpect(kind, q, right, c);
  const drawn = (o) => (sampled ? o.draw : q.drawFor(o, c));
  ok(rfSame(sampled ? q.draw : q.drawFor(right, c), want), w, `the truth is drawn as ${JSON.stringify(sampled ? q.draw : q.drawFor(right, c))}, worked out here as ${JSON.stringify(want)}`);
  for (const o of q.opts) {
    const d = drawn(o);
    ok(!!d, w, `option "${rfPlain(o)}" has no drawing`);
    if (!d) continue;
    const e = rfExpect(kind, q, o, c);
    ok(rfSame(d, e), w, `option "${rfPlain(o)}" is drawn as ${JSON.stringify(d)}, its words say ${JSON.stringify(e)}`);
    if (o.ok) { ok(rfSame(d, want), w, 'the right option is not drawn as the truth'); continue; }
    rfWrongDrawn++;
    // its own words give the truth too: a claim that happens to hold here
    const sameWords = e.kind === 'tag' ? (e.num !== undefined ? close(e.num, want.num) : e.text === want.text) : G.sameDraw(e, want);
    ok(rfSame(d, drawn(right)) === sameWords, w, `wrong option "${rfPlain(o)}" (${o.trap}) ${sameWords ? 'should be drawn like the truth here, and is not' : 'is drawn exactly like the truth'}`);
    if (!sameWords) rfWrongDiffer++;
  }
}
for (let i = 0; i < N; i++) for (const kind of Object.keys(RF.KINDS)) for (const stage of [1, 2, 3]) {
  const where = `rule-finder draws ${kind} stage ${stage}`;
  const r = RF.explore(kind, stage);
  const here = stage < 3 ? r.start : r.verify;
  for (const q of r.qs) if (q.id !== 'verify') rfCheckQuestion(kind, q, here, where, true);
  // the cases she can step to, and the rows she is given: every question drawn for each, from its words
  const cases = [here];
  if (stage < 3) {
    for (let j = 0; j < 4; j++) {
      const [v, [lo, hi, st]] = Object.entries(r.vary)[Math.floor(Math.random() * Object.keys(r.vary).length)];
      const c = { ...cases[cases.length - 1] };
      c[v] = lo + st * Math.floor(Math.random() * ((hi - lo) / st + 1));
      if (kind === 'origin' && c.b === 0) c.b = 1;
      if (kind === 'origin' && c.d === 0) c.d = -1;
      if (RF.inRange(c, kind)) cases.push(c);
    }
  } else cases.push(...r.rows);
  for (const c of cases) {
    for (const q of r.qs) if (q.id !== 'verify') rfCheckQuestion(kind, q, c, where + ' stepped', false);
    rfCheckQuestion(kind, RF.predict(kind, c), c, where + ' predict', true);
  }
  if (stage === 3) rfCheckQuestion(kind, r.qs.find((q) => q.id === 'verify'), r.verify, where, true);
  // what she types at stage 3: a rule nobody listed is drawn from its words; a text that is no rule is not drawn
  const rule = r.qs.find((q) => q.id === 'rule');
  if (r.typed && stage === 3) {
    const c = r.verify, line = rule.kind === 'rule';
    const texts = line ? ['ay = bx', 'bx + 3y = 0', 'ax + by = 0', 'bx − ay = bh − ak + 1'] : kind === 'product' ? ['−q²/p²', '2q/p', '−1', 'p/q'] : ['q/p', '−q/p', '2q', 'p/(2q)'];
    for (const t of [...texts, ...rule.opts.map((o) => o.text)]) {
      if (kind === 'origin' && /[hk]/.test(t)) continue;
      const got = rule.drawFor({ val: t, text: t }, c), e = rfExpect(kind, rule, { text: t }, c);
      ok(rfSame(got, e), where + ' typed', `typed "${t}" is drawn as ${JSON.stringify(got)}, its words say ${JSON.stringify(e)}`);
    }
    for (const t of ['p+', 'z', '', '2x = ']) ok(rule.drawFor({ val: t, text: t }, c) === null, where + ' typed', `"${t}" is no rule, but it was drawn`);
  }
}
for (const need of ['half:predict', 'half:notice', 'half:rule', 'half:verify', 'grad:predict', 'grad:notice', 'grad:rule', 'grad:verify', 'product:predict', 'product:notice', 'product:rule',
  'product:verify', 'origin:predict', 'origin:notice', 'origin:rule', 'origin:verify', 'point:predict', 'point:notice', 'point:constant', 'point:rule', 'point:verify']) ok(rfDrawSeen.has(need), 'rule-finder draws', `no drawing was checked for ${need}`);
ok(rfWrongDrawn > 1000 && rfWrongDiffer / rfWrongDrawn > 0.9, 'rule-finder draws', `only ${rfWrongDiffer} of ${rfWrongDrawn} wrong options were drawn apart from the truth`);


/* ---------------- mental load: no big square or root in her head, the shortcut, the pieces ----------------
   At EVERY stage: every square she works out is 100 or less (the number 10 or less), every sum is 100 or less, every root
   she takes is of a number of 100 or less (a perfect square, or a small surd she only simplifies). The last rung and
   "How it works" show every piece anyway. All of it is worked out here from the coordinates, not from the generators' fields. */
const gcdN = (a, b) => (b ? gcdN(b, a % b) : Math.abs(a));
const isSq = (v) => Number.isInteger(Math.sqrt(v));
/** Is √N something she may have to take at stages 1 and 2? */
const rootOk = (v) => v <= 100;
/** The test's rule for a 3-4-5 or 5-12-13 multiple, from the sides alone. */
const wantShortcut = (a, b) => { const g = gcdN(a, b); if (g < 2) return false; const [x, y] = [a / g, b / g].sort((u, v) => u - v); return (x === 3 && y === 4) || (x === 5 && y === 12); };
/** Every piece of a Pythagoras sum, as a kid reads it. */
const piecesOf = (a, b) => { const N2 = a * a + b * b, r = Math.sqrt(N2); return [`${a}² = ${a * a}`, `${b}² = ${b * b}`, `${a * a} + ${b * b} = ${N2}`, isSq(N2) ? `√${N2} = ${r}` : `√${N2} =`]; };
const needsPieces = () => true;                      // kept even when every piece is small
const hasPieces = (text, a, b, upTo = 4) => piecesOf(a, b).slice(0, upTo).every((x) => rNorm(text).includes(x));
const shortcutSaid = (text) => /\d+ × \d+ and \d+ × \d+/.test(rNorm(text));

// Point Lab: length of AB, the triangle's sides, the distance mistake
for (let i = 0; i < N * 3; i++) for (const stage of [1, 2, 3]) {
  const r = C.ROUNDS.distance(stage), dx = Math.abs(r.B.x - r.A.x), dy = Math.abs(r.B.y - r.A.y), S = dx * dx + dy * dy;
  const where = `mental load distance stage ${stage}`;
  ok(dx <= 10 && dy <= 10, where, `steps ${dx}, ${dy} for A(${r.A.x}, ${r.A.y}) B(${r.B.x}, ${r.B.y})`);
  ok(rootOk(S), where, `√${S} has to be taken`);
  const len = r.qs.find((q) => q.id === 'length');
  const rung2 = len.rungs[1].say, rung3 = len.rungs[2].say;
  if (dx && dy) ok(shortcutSaid(rung2) === wantShortcut(dx, dy), where + ' shortcut', `steps ${dx}, ${dy}: shortcut ${shortcutSaid(rung2) ? 'shown' : 'missing'}: "${rNorm(rung2)}"`);
  if (needsPieces(dx, dy)) ok(hasPieces(rung3, dx, dy, isSq(S) ? 4 : 3), where + ' pieces', `${dx}, ${dy}: last rung has no pieces: "${rNorm(rung3)}"`);
}
for (let i = 0; i < N * 3; i++) for (const stage of [1, 2, 3]) {
  const r = C.ROUNDS.triangle(stage);
  for (const [P, Q2] of [[r.A, r.B], [r.B, r.C], [r.C, r.A]]) {
    const dx = Math.abs(P.x - Q2.x), dy = Math.abs(P.y - Q2.y), S = dx * dx + dy * dy;
    ok(dx <= 10 && dy <= 10, `mental load triangle stage ${stage}`, `a side with steps ${dx}, ${dy}`);
    ok(dx * dx <= 100 && dy * dy <= 100 && S <= 100, `mental load triangle stage ${stage}`, `a side squared is ${S} (steps ${dx}, ${dy})`);
  }
}
for (let i = 0; i < N * 3; i++) {
  const r = C.mistakeRound();
  for (const l of r.lines) if (l.op === 'sub') ok(Math.abs(l.claim) <= 10, 'mental load distance mistake', `a step of ${l.claim}`);
}

// Rule Finder, her own cases (stages 1 and 2): every p and q the steppers allow, squared and rooted
for (const stage of [1, 2]) {
  const r = RF.explore('half', stage), [pl, ph, ps] = r.vary.p, [ql, qh, qs] = r.vary.q;
  const where = `mental load rule-finder stage ${stage}`;
  ok(ph <= 10 && qh <= 10, where, `the steppers go to ${ph} and ${qh}`);
  for (let p = pl; p <= ph; p += ps) for (let q = ql; q <= qh; q += qs) {
    if (!RF.inRange({ p, q }, 'half')) continue;                // the stepper refuses these
    const S = p * p + q * q;
    ok(p * p <= 100 && q * q <= 100, where, `p = ${p}, q = ${q}: a square above 100`);
    ok(rootOk(S), where, `p = ${p}, q = ${q}: √${S} has to be taken`);
    ok(rootOk(S / 4), where, `p = ${p}, q = ${q}: OM² = ${S / 4}`);
    const q2 = RF.predict('half', { p, q }), rg = q2.rungs, ans = q2.opts.find((o) => o.ok).text;
    ok(shortcutSaid(rg[1].say) === wantShortcut(p, q), where + ' shortcut', `p = ${p}, q = ${q}: shortcut ${shortcutSaid(rg[1].say) ? 'shown' : 'missing'}: "${rNorm(rg[1].say)}"`);
    if (needsPieces(p, q)) ok(hasPieces(rg[2].say, p, q), where + ' pieces', `p = ${p}, q = ${q}: last rung has no pieces: "${rNorm(rg[2].say)}"`);
    if (shortcutSaid(rg[1].say)) ok(!rSays(rg[1], ans), where + ' shortcut', `p = ${p}, q = ${q}: the shortcut rung gives the answer ${ans}`);
  }
}

// Rule Finder, the test (stage 3): the check case and every case a predict could meet
for (let i = 0; i < N; i++) {
  const r = RF.explore('half', 3), v = r.verify, where = 'mental load rule-finder stage 3';
  const q = r.qs.find((x) => x.id === 'verify'), ans = q.opts.find((o) => o.ok).text;
  for (const c of [v, ...r.rows]) ok(c.p <= 10 && c.q <= 10 && c.p * c.p + c.q * c.q <= 100, where, `the case p = ${c.p}, q = ${c.q} needs a square or sum above 100`);
  ok(rootOk(v.p * v.p + v.q * v.q) && rootOk((v.p * v.p + v.q * v.q) / 4), where, `the check case ${v.p}, ${v.q}: a root above 100`);
  ok(wantShortcut(v.p, v.q) === shortcutSaid(q.rungs[1].say), where + ' shortcut', `${v.p}, ${v.q}: "${rNorm(q.rungs[1].say)}"`);
  if (shortcutSaid(q.rungs[1].say)) ok(!rSays(q.rungs[1], ans), where + ' shortcut', `${v.p}, ${v.q}: the shortcut rung gives ${ans}`);
  if (needsPieces(v.p, v.q)) {
    ok(hasPieces(q.rungs[2].say, v.p, v.q), where + ' pieces', `${v.p}, ${v.q}: last rung has no pieces: "${rNorm(q.rungs[2].say)}"`);
    ok(typeof r.explain === 'string' && hasPieces(r.explain, v.p, v.q), where + ' explain', `${v.p}, ${v.q}: "How it works" has no pieces: "${r.explain}"`);
    ok(hasPieces(q.opts.find((o) => o.ok).why, v.p, v.q), where + ' why', `${v.p}, ${v.q}: the right option's explanation has no pieces`);
  }
}
for (let p = 2; p <= 30; p += 2) for (let q = 2; q <= 30; q += 2) {
  const q2 = RF.predict('half', { p, q }), w = 'mental load rule-finder predict';
  ok(shortcutSaid(q2.rungs[1].say) === wantShortcut(p, q), w + ' shortcut', `${p}, ${q}: "${rNorm(q2.rungs[1].say)}"`);
  if (needsPieces(p, q)) ok(hasPieces(q2.rungs[2].say, p, q), w + ' pieces', `${p}, ${q}: "${rNorm(q2.rungs[2].say)}"`);
}
// the proof with numbers: small example before the test, pieces when it is big
for (let i = 0; i < N; i++) for (const stage of [1, 2, 3]) {
  const w = RF.whyOAB(stage), g = w.lines.find((l) => l.id === 'given').ex.match(/\((\d+), 0\), B = \(0, (\d+)\)/), p = +g[1], q = +g[2];
  ok(p <= 10 && q <= 10, `mental load why stage ${stage}`, `example ${p}, ${q}`);
  const ab = w.lines.find((l) => l.id === 'AB');
  if (ab.q && needsPieces(p, q)) ok(hasPieces(ab.q.rungs[2].say, p, q), `mental load why stage ${stage} pieces`, `${p}, ${q}`);
}
// Find the mistake in Rule Finder: the numbers she re-checks stay small
for (let i = 0; i < N * 3; i++) {
  const r = RF.mistakeRound();
  if (r.topic === 'om' || r.topic === 'grad') { const [p, q] = r.lines[0].args; ok(p <= 10 && q <= 10 && (r.topic === 'grad' || p * p + q * q <= 100), 'mental load rule-finder mistake', `A(${p}, 0), B(0, ${q})`); }
}

/* ---------------- Rule Finder: the line rules as pictured steps (Rules.guided, stages 1 and 2) ----------------
   Falk, 2026-12-06: "can you draw that thing on x y coord" — "step by step + visual". Every drawing is rebuilt here from the WORDS
   of its option or step (the title, the label, the dot's text), with plain floats and no Rules code:
     - L is read back from its text; the turned line is perpendicular to it (normals at right angles: a·A + b·B = 0)
     - every table line passes through its dot, every table line is parallel to the others, the (h, k) dot is not on L
     - the right option is the one whose words are true; every trap is false; a wrong answer is drawn apart from the right one
     - a typed number is judged by its own sum, and a wrong number is drawn as the line it says */

const gdTraps = new Set();
let gdWrong = 0, gdWrongApart = 0, gdBuilt = 0;
const gdPt = (text) => { const m = /\((−?\d+), (−?\d+)\)/.exec(text); return m ? { x: Number(m[1].replace('−', '-')), y: Number(m[2].replace('−', '-')) } : null; };
const gdNum = (s) => Number(String(s).replace('−', '-'));
/** The line Ax + By = k as the drawing the app takes: through a point on it, direction (B, −A). */
const gdLine = (A, B, k) => ({ kind: 'line', through: B ? { x: 0, y: k / B } : { x: k / A, y: 0 }, dx: B, dy: -A });
const gdOn = (s, A, B, k) => close(A * s.through.x + B * s.through.y, k);
const gdAllText = (g) => {
  const out = [g.explain];
  for (const s of g.steps) {
    out.push(s.q.title, ...s.q.rungs.map((r) => r.say));
    for (const o of s.q.opts || []) out.push(o.why || '');
  }
  return out;
};

function checkGuided(kind) {
  const g = RF.guided(kind), where = `rule-finder guided ${kind}`;
  gdBuilt++;
  const L0 = eqnOf(g.Lt);                                             // L: a·x + b·y = k, read back from its text
  const La = L0.a, Lb = L0.b, Lk = L0.k;
  ok(Number.isInteger(La) && Number.isInteger(Lb) && La >= 2 && La <= 5 && Lb >= 2 && Lb <= 5 && La !== Lb, where, `L "${g.Lt}" is not head-sized (2 to 5, different)`);
  ok(Math.abs(Lk) <= 100, where, `L's number ${Lk} is over 100`);
  ok(g.steps.length === (kind === 'point' ? 6 : 4), where, `${g.steps.length} steps`);
  const left = eqnOf(g.left + ' = 0');
  ok(close(left.a * La + left.b * Lb, 0) && left.a > 0, where, `the turned left side "${g.left}" is not at a right angle with L (normals ${left.a},${left.b} and ${La},${Lb})`);
  const A = left.a, B = left.b;

  // every scene: the specs are sane, every dot's words say where its drawing is, L is drawn where its text says
  const dots = {};
  for (const s of g.steps) for (const [part, specs] of [['base', s.scene.base], ['solved', s.scene.solved]]) {
    for (const sp of specs) {
      const w = `${where} ${s.id} ${part}`;
      if (sp.kind === 'line') {
        ok(sp.dx !== 0 || sp.dy !== 0, w, 'a line with no direction');
        if (sp.text === 'L') ok(gdOn(sp, La, Lb, Lk) && close(sp.dx * La + sp.dy * Lb, 0), w, 'L is not drawn where its text says');
      } else if (sp.kind === 'point') {
        ok(Math.abs(sp.at.x) <= 5 && Math.abs(sp.at.y) <= 5, w, `dot at ${JSON.stringify(sp.at)} is off the head-sized grid`);
        const p = gdPt(sp.text || '');
        if (p) ok(p.x === sp.at.x && p.y === sp.at.y, w, `dot says ${sp.text} but sits at ${JSON.stringify(sp.at)}`);
        else if (sp.text === 'O') ok(sp.at.x === 0 && sp.at.y === 0, w, 'the dot O is not the origin');
        if (part === 'base') dots[s.id] = dots[s.id] || [];
        if (part === 'base') dots[s.id].push(sp);
      } else if (sp.kind === 'walk') {
        ok(Math.abs(sp.to.x) <= 6 && Math.abs(sp.to.y) <= 6 && Math.abs(sp.from.x) <= 6 && Math.abs(sp.from.y) <= 6, w, 'an arrow leaves the picture');
        const m = /^(\d+) (right|up|down)$/.exec(sp.text);
        ok(!!m, w, `arrow words "${sp.text}"`);
        if (m) { const len = Number(m[1]), dxy = m[2] === 'right' ? [len, 0] : [0, m[2] === 'up' ? len : -len]; ok(close(sp.to.x - sp.from.x, dxy[0]) && close(sp.to.y - sp.from.y, dxy[1]), w, `arrow "${sp.text}" is drawn ${sp.to.x - sp.from.x}, ${sp.to.y - sp.from.y}`); }
      } else if (sp.kind === 'angle') {
        const u = [sp.to[0].x - sp.at.x, sp.to[0].y - sp.at.y], v = [sp.to[1].x - sp.at.x, sp.to[1].y - sp.at.y];
        ok(close(u[0] * v[0] + u[1] * v[1], 0), w, 'the right-angle corner is not a right angle');
        ok(close(La * sp.at.x + Lb * sp.at.y, Lk), w, 'the corner is not on L');
        ok(close(u[0] * La + u[1] * Lb, 0), w, 'the corner\'s first side does not run along L');
      }
    }
  }

  const look = g.steps.find((s) => s.id === 'look').q, turn = g.steps.find((s) => s.id === 'turn').q;
  // the dot of step 1 is on L, whatever the picture says
  const X0 = dots.look.find((d) => gdPt(d.text)).at;
  ok(close(La * X0.x + Lb * X0.y, Lk), where, `the dot ${JSON.stringify(X0)} of step 1 is not on L`);
  const across = Number(/Walk (\d+) right/.exec(look.title)[1]);
  ok(across === Lb, where, `step 1 walks ${across} right, L's y-number is ${Lb}`);
  for (const o of look.opts) {
    const m = /^(\d+) (up|down)$/.exec(o.text), dy = (m[2] === 'up' ? 1 : -1) * Number(m[1]);
    const truth = close(La * (X0.x + across) + Lb * (X0.y + dy), Lk);          // the end of the walk is on L again
    ok(truth === !!o.ok, `${where} look`, `"${o.text}" is ${truth ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
    ok(G.sameDraw(o.draw, { kind: 'line', through: X0, dx: across, dy }), `${where} look`, `"${o.text}" is drawn as ${JSON.stringify(o.draw)}`);
    if (o.trap) gdTraps.add(o.trap);
  }
  const lookSolved = g.steps.find((s) => s.id === 'look').scene.solved[0], lookBase = g.steps.find((s) => s.id === 'look').scene.base.find((x) => x.kind === 'walk');
  ok(close(lookSolved.to.x, X0.x + across) && close(lookSolved.to.y, X0.y - La) && close(La * lookSolved.to.x + Lb * lookSolved.to.y, Lk), `${where} look`, 'the finished walk does not end on L');
  ok(close(lookBase.to.x, X0.x + across), `${where} look`, 'the first arrow is not the walk across');

  // the turned line: through the dot (or O), at a right angle with L
  const thrDot = dots.turn.find((d) => d.kind === 'point').at;
  if (kind === 'point') ok(thrDot.x === X0.x && thrDot.y === X0.y, `${where} turn`, 'the turned line does not go through the step-1 dot');
  else ok(thrDot.x === 0 && thrDot.y === 0, `${where} turn`, 'P does not go through the origin');
  for (const o of turn.opts) {
    const e = eqnOf(o.text + ' = 0');
    const truth = close(e.a * La + e.b * Lb, 0);
    ok(truth === !!o.ok, `${where} turn`, `"${o.text}" is ${truth ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
    ok(G.sameDraw(o.draw, gdLine(e.a, e.b, e.a * thrDot.x + e.b * thrDot.y)), `${where} turn`, `"${o.text}" is drawn as ${JSON.stringify(o.draw)}`);
    if (o.trap) gdTraps.add(o.trap);
  }
  checkChoiceG(`${where} turn`, turn);
  checkChoiceG(`${where} look`, look);
  const turnSolved = g.steps.find((s) => s.id === 'turn').scene.solved;
  // the steps of the turned line: a right, then b up, end on it
  const [r1, r2] = turnSolved.filter((x) => x.kind === 'walk');
  ok(close(A * (r2.to.x - thrDot.x) + B * (r2.to.y - thrDot.y), 0), `${where} turn`, `the arrows "${r1.text}", "${r2.text}" do not end on the turned line`);

  // typed numbers
  for (const s of g.steps.filter((x) => x.q.kind === 'num')) {
    const q = s.q, w = `${where} ${s.id}`;
    let p;
    if (kind === 'point') p = s.id === 'num1' ? gdPt(/Table point 1 is (\([^)]*\))/.exec(q.title)[1]) : gdPt(/Row 3 is (\([^)]*\))/.exec(q.title)[1]);
    else p = { x: 0, y: 0 };
    const lab = eqnOf(q.label.replace(/ =$/, '') + ' = 0');
    ok(lab.a === A && lab.b === B, w, `the box says "${q.label}", the turned left side is ${A}, ${B}`);
    const want = A * p.x + B * p.y;
    ok(q.truth === want, w, `truth ${q.truth}, worked out here ${want}`);
    ok(q.check(want).ok && !q.check(want + 1).ok && !q.check(want - 1).ok, w, 'check does not judge by the sum');
    ok(q.read('−' + 5) === -5 && q.read('-5') === -5 && q.read('7') === 7 && q.read('') === null && q.read('x') === null, w, 'typed number read wrongly');
    ok(G.sameDraw(q.draw, gdLine(A, B, want)) && gdOn(q.draw, A, B, want), w, 'the truth is not drawn where its sum says');
    // the dot is on the right line, and on no wrong one
    for (let v = -30; v <= 30; v++) {
      const d = q.drawFor({ val: v });
      const through = close(A * p.x + B * p.y, v);
      ok(G.sameDraw(d, gdLine(A, B, v)), w, `typed ${v} is drawn as ${JSON.stringify(d)}`);
      ok(G.sameDraw(d, q.draw) === (v === want), w, `typed ${v}: drawn like the truth is ${G.sameDraw(d, q.draw)}`);
      ok(through === (v === want), w, 'the dot is on a wrong line');
    }
    for (const t of q.traps) {
      ok(t.val !== want, w, `trap ${t.trap} equals the truth`);
      const j = q.check(t.val);
      ok(!j.ok && j.trap === t.trap && /\w/.test(j.why), w, `trap ${t.trap} not named`);
      gdTraps.add(t.trap);
      gdWrong++; gdWrongApart++;
    }
    ok(!q.check(want + 3).ok && /Not quite/.test(q.check(want + 3).why), w, 'a plain wrong number has no feedback');
    // the sum shown in pieces ends in the answer
    const said = rNorm(q.check(want).why);
    ok(said.includes('= ' + rNorm(String(want))) , w, `the right answer's feedback does not show the sum: "${said}"`);
    // the lines in the scenes
    for (const sp of [...s.scene.base, ...s.scene.solved].filter((x) => x.kind === 'line' && x.text !== 'L')) {
      const m = /^(.+) = (−?\d+)$/.exec(sp.text);
      ok(!!m, w, `line words "${sp.text}"`);
      if (!m) continue;
      const e = eqnOf(m[1] + ' = 0'), k = gdNum(m[2]);
      ok(e.a === A && e.b === B && gdOn(sp, A, B, k), w, `the line "${sp.text}" is drawn off its words`);
    }
  }

  if (kind === 'point') {
    // the table: three dots, three parallel lines each through its dot, the (h, k) dot off L
    const n1 = g.steps.find((s) => s.id === 'num1'), n2 = g.steps.find((s) => s.id === 'num2'), w = `${where} table`;
    const T = [n1.scene.base.find((x) => x.kind === 'point'), ...n2.scene.base.filter((x) => x.kind === 'point')].map((x) => x.at);
    const row = (t) => ({ ...t, K: A * t.x + B * t.y, off: La * t.x + Lb * t.y - Lk });
    const rows = [T[0], ...n2.scene.base.filter((x) => x.kind === 'point').slice(1).map((x) => x.at)].map(row);
    ok(rows.length === 3 && new Set(rows.map((r) => r.K)).size === 3 && new Set(rows.map((r) => r.x + ',' + r.y)).size === 3, w, 'the three rows repeat');
    ok(rows.every((r) => r.off !== 0 && Math.abs(r.x) <= 5 && Math.abs(r.y) <= 5 && Math.abs(r.K) <= 100), w, 'a row is on L, or not head-sized');
    // lines of step 4: each through its dot, parallel, perpendicular to L
    const lines = n2.scene.base.filter((x) => x.kind === 'line' && x.text !== 'L');
    ok(lines.length === 2, w, `${lines.length} lines before the third`);
    const all = [...lines, ...n2.scene.solved.filter((x) => x.kind === 'line')];
    ok(all.every((l) => close(l.dx * Lb - l.dy * La, 0)), w, 'a table line does not run at a right angle with L');
    ok(all.every((l) => close(l.dx * all[0].dy - l.dy * all[0].dx, 0)), w, 'the table lines are not parallel');
    for (const l of all) { const m = /= (−?\d+)$/.exec(l.text), k = gdNum(m[1]); ok(rows.filter((r) => r.K === k).length === 1 && gdOn(l, A, B, k), w, `line "${l.text}" has no dot on it`); }
    ok(new Set(all.map((l) => l.text)).size === 3, w, 'two table lines are the same');
    // letters
    const ls = g.steps.find((s) => s.id === 'letters'), Hd = ls.scene.base.find((x) => x.kind === 'point');
    ok(Hd.text === '(h, k)' && La * Hd.at.x + Lb * Hd.at.y !== Lk, `${where} letters`, 'the (h, k) dot sits on L');
    ok(Hd.at.x !== Hd.at.y && Hd.at.x !== 0 && !rows.some((r) => r.x === Hd.at.x && r.y === Hd.at.y), `${where} letters`, 'the (h, k) dot is a table point or makes two options the same line');
    const envs = [{ h: Hd.at.x, k: Hd.at.y }, ...[1, 2, 3, 4, 5].map(() => ({ h: nz(), k: nz() }))];
    for (const o of ls.q.opts) {
      const truth = envs.every((e) => close(evalText(o.text, e), A * e.h + B * e.k));
      ok(truth === !!o.ok, `${where} letters`, `"${o.text}" is ${truth ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
      ok(G.sameDraw(o.draw, gdLine(A, B, evalText(o.text, envs[0]))), `${where} letters`, `"${o.text}" is drawn as ${JSON.stringify(o.draw)}`);
      if (o.trap) { gdTraps.add(o.trap); gdWrong++; if (!G.sameDraw(o.draw, ls.q.draw)) gdWrongApart++; }
    }
    checkChoiceG(`${where} letters`, ls.q);
    const solved = ls.scene.solved[0];
    ok(close(A * Hd.at.x + B * Hd.at.y, A * Hd.at.x + B * Hd.at.y) && gdOn(solved, A, B, A * Hd.at.x + B * Hd.at.y), `${where} letters`, 'the finished line misses the (h, k) dot');
    // the rule, typed
    const rs = g.steps.find((s) => s.id === 'rule'), q = rs.q;
    const H = Hd.at;
    for (const o of q.opts) {
      const truth = [...envs, ...[1, 2, 3].map(() => ({ h: nz(), k: nz() }))].every((e) => { const P = eqnOf(o.text, e); return close(P.a * La + P.b * Lb, 0) && close(P.F(e.h, e.k), 0); });
      ok(truth === !!o.ok, `${where} rule`, `"${o.text}" is ${truth ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
      const P = eqnOf(o.text, { h: H.x, k: H.y });
      ok(G.sameDraw(o.draw, gdLine(P.a, P.b, P.k)), `${where} rule`, `"${o.text}" is drawn as ${JSON.stringify(o.draw)}`);
      if (o.trap) { gdTraps.add(o.trap); gdWrong++; if (!G.sameDraw(o.draw, q.draw)) gdWrongApart++; }
    }
    checkChoiceG(`${where} rule`, q);
    const round = { kind: 'point', inv: 2, typed: rs.typed };
    const right = q.opts.find((o) => o.ok);
    ok(RF.judge(round, right.text).ok, `${where} typed`, `the right rule "${right.text}" is refused`);
    const other = `${A}x + (${B})y = ${A}h + (${B})k`;
    ok(RF.judge(round, other).ok, `${where} typed`, `"${other}" is the same rule but refused`);
    ok(RF.judge(round, `${A * 2}x + (${B * 2})y = ${A * 2}h + (${B * 2})k`).ok, `${where} typed`, 'the same rule doubled is refused');
    for (const o of q.opts.filter((x) => !x.ok)) { const j = RF.judge(round, o.text); ok(!j.ok && !j.unread && j.res.at, `${where} typed`, `trap "${o.text}" not refused with a counterexample`); }
    for (const t of ['3x', 'z = 1', '3x − 4y = 3h − 4z']) ok(!RF.judge(round, t).ok && RF.judge(round, t).unread, `${where} typed`, `"${t}" should be unread`);
    ok(q.drawFor({ text: '3x − 2y = 3h − 2k' }) !== undefined, where, 'drawFor');
  } else {
    const rs = g.steps.find((s) => s.id === 'rule'), q = rs.q;
    const c = { a: La, b: Lb, d: Lk };
    for (const o of q.opts) {
      const truth = [c, ...[1, 2, 3, 4].map(() => ({ a: nz(), b: nz(), d: 3 }))].every((e) => { const P = eqnOf(o.text, e); return close(P.a * e.a + P.b * e.b, 0) && close(P.F(0, 0), 0); });
      ok(truth === !!o.ok, `${where} rule`, `"${o.text}" is ${truth ? 'true' : 'false'} but marked ${o.ok ? 'right' : 'wrong'}`);
      const P = eqnOf(o.text, c);
      ok(G.sameDraw(o.draw, gdLine(P.a, P.b, P.k)), `${where} rule`, `"${o.text}" is drawn as ${JSON.stringify(o.draw)}`);
      if (o.trap) { gdTraps.add(o.trap); gdWrong++; if (!G.sameDraw(o.draw, q.draw)) gdWrongApart++; }
    }
    checkChoiceG(`${where} rule`, q);
    ok(G.sameDraw(q.draw, gdLine(A, B, 0)), `${where} rule`, 'the right rule is not drawn as the turned line through O');
  }

  // the Stuck? ladders: three rungs, words only, rungs 1-2 never give the answer, rung 3 does, in bold and right
  const near = [La, Lb, Lk, X0.x, X0.y, ...(kind === 'point' ? [...(g.T || [])].flatMap((p) => [p.x, p.y]) : []), g.H ? g.H.x : 0, g.H ? g.H.y : 0].map(String);
  for (const s of g.steps) {
    const q = s.q, w = `${where} ladder ${s.id}`;
    const right = q.opts ? q.opts.find((o) => o.ok).text : String(q.truth);
    const judge = q.kind === 'num' ? (b) => close(Number(rNorm(b)), q.truth)
      : s.typed ? (b) => RF.judge({ kind: 'point', inv: 2, typed: s.typed }, b).ok
        : q.id === 'rule' ? (b) => { const e = eqnOf(b, { a: 3, b: 5, d: 2 }); const r = eqnOf(right, { a: 3, b: 5, d: 2 }); return sameLineF(e, r); }
          : (b) => rNorm(b) === rNorm(right);
    checkLadder(w, q.rungs, { answer: right, judge, incidental: near });
    for (const r of q.rungs.slice(0, 2)) ok(!/\bright answer|the answer is\b/i.test(r.say), w, 'a rung says it gives the answer');
  }

  // words for a 13-year-old: short sentences, no hard words, no "simply"
  for (const t of gdAllText(g)) {
    const plain = rNorm(t);
    ok(!/\b(simply|just|obviously|coefficient|gradient|perpendicular|substitut|bracket)\w*/i.test(plain), `${where} words`, `hard or banned word in "${plain}"`);
    for (const sentence of plain.split(/(?<=[.?!])\s+(?=[A-Z])/)) ok(rWords(sentence) <= 20, `${where} words`, `sentence of ${rWords(sentence)} words: "${sentence}"`);
  }

  // How it works walks the steps with the numbers of the round
  const ex = rNorm(g.explain);
  ok(ex.includes(`${Lb} right and ${La} down`) && ex.includes(rNorm(g.left)), `${where} explain`, 'the walk or the turned line is missing');
  if (kind === 'point') {
    const T = g.T;
    for (const p of T) ok(ex.includes(`(${p.x}, ${p.y})`.replace('-', '-')) , `${where} explain`, `the point (${p.x}, ${p.y}) is missing from How it works`);
    for (const p of T) ok(new RegExp('(^| |=)' + (A * p.x + B * p.y) + '(?![0-9])').test(ex), `${where} explain`, `the number ${A * p.x + B * p.y} is missing from How it works`);
    ok(ex.includes(`${A}h`) && ex.includes('P: ' + rNorm(g.left) + ' = '), `${where} explain`, 'the letters step is missing');
  } else ok(ex.includes('= 0') && ex.includes('bx - ay = 0'), `${where} explain`, 'the zero or the letters rule is missing');
}
function checkChoiceG(where, q) {
  const oks = q.opts.filter((o) => o.ok);
  ok(oks.length === 1, where, `${oks.length} right options`);
  ok(q.opts.length >= 3, where, `only ${q.opts.length} options`);
  ok(new Set(q.opts.map((o) => strip(o.text))).size === q.opts.length, where, 'two options look the same');
  for (const o of q.opts) if (!o.ok) ok(!!o.trap && !!o.why, where, `"${o.text}" has no trap name or why`);
  ok(q.draw && G.sameDraw(q.draw, oks[0].draw), where, 'the question draw is not the right option');
  for (const o of q.opts.filter((x) => !x.ok)) { gdWrong++; if (!G.sameDraw(o.draw, q.draw)) gdWrongApart++; }
}
for (let i = 0; i < N; i++) for (const kind of ['point', 'origin']) checkGuided(kind);
// Dedicated sweep: the (h, k) dot and every table dot stay off L, the step-1 dot stays on it, in every generated round
{
  let swept = 0;
  for (let i = 0; i < 20000; i++) {
    const g = RF.guided('point'), l = eqnOf(g.Lt), w = 'rule-finder guided sweep';
    swept++;
    ok(l.a * g.H.x + l.b * g.H.y !== l.k, w, `(h, k) = ${JSON.stringify(g.H)} lies on L "${g.Lt}"`);
    ok(Math.abs(l.a * g.H.x + l.b * g.H.y - l.k) >= 3, w, `(h, k) = ${JSON.stringify(g.H)} is less than 3 off L "${g.Lt}"`);
    for (const t of g.T) ok(Math.abs(l.a * t.x + l.b * t.y - l.k) >= 3, w, `table dot ${JSON.stringify(t)} is less than 3 off L "${g.Lt}"`);
    ok(l.a * g.X0.x + l.b * g.X0.y === l.k, w, `the step-1 dot ${JSON.stringify(g.X0)} is not on L "${g.Lt}"`);
  }
  ok(swept === 20000, 'rule-finder guided sweep', 'sweep did not run');
}
const EXPECTED_GUIDED = ['up-not-down', 'steps-swapped', 'both-wrong', 'swap-no-flip', 'flip-no-swap', 'h-k-swapped', 'sign-slip', 'L-side', 'carry-d', 'parallel'];
for (const t of EXPECTED_GUIDED) ok(gdTraps.has(t), 'rule-finder guided traps', `trap "${t}" never offered`);
for (const t of gdTraps) ok(EXPECTED_GUIDED.includes(t), 'rule-finder guided traps', `trap "${t}" offered but not on the list here`);
ok(gdBuilt > 100 && gdWrong > 500 && gdWrongApart === gdWrong, 'rule-finder guided', `${gdWrongApart} of ${gdWrong} wrong answers were drawn apart from the right one`);

ok(ladderChecks > 1000, 'rule-finder ladders', `only ${ladderChecks} ladders were checked`);
ok(ladderSkips < ladderChecks * 0.1, 'rule-finder ladders', `${ladderSkips} of ${ladderChecks} ladders skipped the leak check`);

/* ---- Explain, don't just state (WRITING.md, second section) ----
   The mechanical half of the ten rules, over every round of Point Lab, Turn It and Line Writer at all three stages:
   - a right answer says what it means: at least 6 words, not a bare "Yes."
   - no sentence of a title, a right-answer line or a wrong-answer line runs past 20 words
   - the first question of a stage-1 round says why before it asks (a lead sentence)
   - Point Lab Find k: the step question shows where its known step comes from
   - Turn It Find k: the question says the number belongs to the other line */
const EX_SETS = [['point', C.ROUNDS], ['turn', T.ROUNDS], ['writer', W.ROUNDS]];
const plain = (h) => String(h ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const longest = (t) => Math.max(0, ...plain(t).split(/(?<=[.?!])\s+(?=[A-Z√(−0-9])/).map((x) => x.split(' ').filter(Boolean).length));
const LEAD_IDS = new Set(['xstep', 'midx', 'length', 'gradient', 'need', 'product', 'g1', 'grad', 'm', 'c', 'kind']);
for (let i = 0; i < Math.min(N, 120); i++) for (const [app, R] of EX_SETS) for (const [name, fn] of Object.entries(R)) for (const stage of [1, 2, 3]) {
  const r = fn(stage);
  for (const q of r.qs || []) {
    const w = `explain ${app}/${name}/${q.id}`;
    ok(longest(q.title) <= 20, w + ' title', 'sentence over 20 words: ' + plain(q.title));
    for (const o of q.opts || []) {
      if (o.ok) ok(plain(o.why).split(' ').length >= 6, w + ' right-why', `"${plain(o.why)}" does not say what it means`);
      ok(longest(o.why) <= 20, w + ' why', 'sentence over 20 words: ' + plain(o.why));
      if (!o.ok) ok(plain(o.why).split(/(?<=[.?!])\s+/).length >= 2, w + ' wrong-why', `"${plain(o.why)}" says what went wrong but not what to do`);
    }
    if (stage === 1 && ['distance', 'middle', 'steep', 'triangle', 'findk', 'check', 'two', 'read', 'point'].includes(name) && q === r.qs[0] && LEAD_IDS.has(q.id))
      ok(/font-weight:400/.test(q.title), w + ' lead', 'the first question has no why before it: ' + plain(q.title));
  }
  if (name === 'findk') ok(/other line/.test(plain(r.qs[0].title)), 'explain turn/findk need', 'the title does not say the number belongs to the other line: ' + plain(r.qs[0].title));
  if (app === 'point' && name === 'find' && stage === 1) {
    const st = r.qs.find((x) => x.id === 'step');
    ok(/The [xy]-step is .* = /.test(plain(st.title)), 'explain point/find step', 'the step title does not show where its known step comes from: ' + plain(st.title));
  }
}

if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`\n${Object.values(counts).reduce((a, b) => a + b, 0)} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`${checks} checks — all clear`);
