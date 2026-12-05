/**
 * Check of "Make it the subject" (shared/subject.js): every round of every level at every stage,
 * and every Find-the-mistake.
 *
 *   node tools/check-subject.mjs [samples]
 *
 * Nothing here uses Subject's own maths. Every text she sees is read back by an evaluator of
 * its own (JavaScript arithmetic after a small rewrite), and an equation is judged by its
 * ROOTS: with the other letters fixed at random values, the values of x that make it true are
 * found by scanning and halving. A line of working is right when it has exactly the formula's
 * roots (only the positive ones when x > 0 is given). Then, for every question:
 *   - exactly one option is right, three or more options, no two the same, every trap named
 *   - 'op' and 'line' options: the right one keeps the roots, every trap changes them
 *   - 'answer' options: the right one is x = …, x gone from the right side, same roots
 *   - 'restrict' options: only the right value makes the answer's bottom 0
 *   - the chain pictures: the build chain applied to x gives the formula, the undo chain
 *     applied to y gives x back
 *   - typed answers: the right one accepted, written another way still accepted, every trap
 *     and a near miss refused
 *   - Find the mistake: exactly one line loses the roots of the line before it, the one marked
 *   - Stuck? ladders: every question and every Find-the-mistake has exactly 3 rungs with words,
 *     at most 25 words each; rungs 1 and 2 never contain the right answer, rung 3 does (or, for a
 *     typed lines answer, the first line); an undo rung names the step the checker finds by its own
 *     table; the lit tile is the step being undone; the restriction rung's bottom is 0 at its value
 *   - her answer drawn: every option, right or wrong, has a `draw`. A trip (x = …): the case is a real one of the
 *     formula, her answer run on it gives the numbers shown, and x comes back only for the right answer. A line
 *     (a step or a line of working): the numbers put in it make both sides equal only for a right one. A
 *     restriction: her value makes the bottom 0 only when right. A wrong line marks the part that differs from the
 *     right one. Typed answers get the same trip, Find the mistake draws every line it can be tapped on.
 * Every trap the game names must turn up at least once.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(here, '..', 'shared', f), 'utf8');
const { Subject: S } = new Function(['engine.js', 'subject.js'].map(src).join('\n') + '\nreturn { MathLab, Subject };')();

const N = Number(process.argv[2] || 80);
const failures = [];
const counts = {};
let checks = 0;
const ok = (cond, where, msg) => {
  checks++;
  if (cond) return;
  counts[where] = (counts[where] || 0) + 1;
  if (counts[where] <= 3) failures.push(`${where}: ${msg}`);
};

/* ---------- reading text back ---------- */

const NAMES = 'abcdefghijklmnopqrstuvwxyz'.split('');
const cache = new Map();
/** "±√((y + 4)/m)", "6(w/m + 9)", "x²y" → [JS function of the letters] (two when there is a ±). */
function fns(text) {
  if (cache.has(text)) return cache.get(text);
  let s = String(text).replace(/\s+/g, '').replace(/−/g, '-').replace(/×/g, '*');
  s = s.replace(/√\(/g, 'R(').replace(/√([a-z0-9]+)/g, 'R($1)');
  // squares get their own brackets: x² → (x**2), (…)² → ((…)**2)
  s = s.replace(/([a-z]|\d+)²/g, '($1**2)');
  for (let j = s.indexOf(')²'); j >= 0; j = s.indexOf(')²')) {
    let depth = 0, o = j;
    for (; o >= 0; o--) { if (s[o] === ')') depth++; if (s[o] === '(') depth--; if (depth === 0) break; }
    s = s.slice(0, o) + '(' + s.slice(o, j + 1) + '**2)' + s.slice(j + 2);
  }
  s = s.replace(/([0-9a-z)])(?=[a-z(R])/g, '$1*');                      // 3x, xy, 6(…), )(
  const variants = s.includes('±') ? [s.replace(/±/g, '+'), s.replace(/±/g, '-')] : [s];
  const out = variants.map((v) => new Function(...NAMES, 'R', 'return ' + v.replace(/^\+/, '').replace(/([(=])\+/g, '$1') + ';'));
  cache.set(text, out);
  return out;
}
const at = (fn, env) => fn(...NAMES.map((v) => env[v]), Math.sqrt);
const values = (text, env) => fns(text).map((fn) => at(fn, env));
const lettersOf = (text) => [...new Set(String(text).match(/[a-z]/g) || [])];

/** The x that make "left = right" true, other letters fixed: scan −30…30, then halve. */
function roots(eq, env, pos) {
  const [l, r] = String(eq).split('=');
  const out = [];
  const lf = fns(l), rf = fns(r);
  for (const L of lf) for (const R of rf) {
    const F = (x) => { const e = { ...env, x }; const a = at(L, e), b = at(R, e); return { v: a - b, size: 1 + Math.abs(a) + Math.abs(b) }; };
    let x0 = -30, f0 = F(x0);
    for (let k = 1; k <= 3000; k++) {
      const x1 = -30 + k * 0.02, f1 = F(x1);
      if (Number.isFinite(f0.v) && Number.isFinite(f1.v) && (f0.v === 0 || f0.v * f1.v < 0)) {
        let lo = x0, hi = x1, flo = f0.v;
        if (f0.v === 0) hi = lo;
        for (let it = 0; it < 60 && hi - lo > 1e-12; it++) {
          const m = (lo + hi) / 2, fm = F(m).v;
          if (Math.sign(fm) === Math.sign(flo)) { lo = m; flo = fm; } else hi = m;
        }
        const m = (lo + hi) / 2, fm = F(m);
        if (Math.abs(fm.v) < 1e-7 * fm.size) out.push(m);           // a pole also changes sign: not a root
      }
      x0 = x1; f0 = f1;
    }
  }
  const uniq = [];
  for (const x of out.sort((a, b) => a - b)) if (!uniq.some((u) => Math.abs(u - x) < 1e-6)) uniq.push(x);
  return pos ? uniq.filter((x) => x > 1e-9) : uniq;
}
const sameRoots = (A, B) => A.length === B.length && A.every((a, i) => Math.abs(a - B[i]) < 1e-5 * Math.max(1, Math.abs(a)));

/** Random letters (not whole numbers, so nothing lines up by luck), until the formula has roots well inside the scan. */
function envFor(formula, pos, letters) {
  for (let t = 0; t < 400; t++) {
    const env = {};
    const scale = [12, 60, 300][t % 3];                                  // the result can be big: 8(x/9 + 7)
    for (const v of letters) if (v !== 'x') env[v] = v === 'y' || /^[psvw]$/.test(v) ? scale * (2 * Math.random() - 1) : 1.5 + 7 * Math.random();
    const R = roots(formula, env, pos);
    if (R.length && R.every((x) => Math.abs(x) < 25 && Math.abs(x) > 0.05)) return { env, R };
  }
  return null;
}

/** The line `next` has the roots of the line `prev` (x > 0 only when pos). */
const keepsFrom = (next, prev, env, pos) => sameRoots(roots(next, env, pos), roots(prev, env, pos));

/* ---------- Stuck? ladders ---------- */

const flat = (t) => String(t).replace(/<[^>]*>/g, ' ').replace(/−/g, '-').replace(/\s+/g, ' ').trim();
const words = (t) => flat(t).split(' ').filter(Boolean).length;
const INVERSE = { '+': '-', '-': '+', '×': '÷', '÷': '×' };
/** What undoes a build step, from the label alone: "+ 5" → "- 5", "÷ k" → "× k", "²" → "√" (±√ when two roots). */
const undoOf = (label, pm) => {
  const t = flat(label);
  return t === '²' ? (pm ? '±√' : '√') : INVERSE[t[0]] + t.slice(1);
};
const PULSES = /^(formula|prev|options|fwd:\d+)$/;

/**
 * q.rungs against what the checker knows. `forbid`: texts that must not be in rungs 1 and 2.
 * `must`: what rung 3 must contain. `more`: extra checks on the rungs.
 */
function checkRungs(where, q, r, { forbid, must }) {
  const id = q.id || 'round';
  const rs = q.rungs || [];
  ok(rs.length === 3, where + ' ladder', `${id}: ${rs.length} rungs, not 3`);
  if (rs.length !== 3) return;
  rs.forEach((g, i) => {
    ok(flat(g.say).length >= 8, where + ' ladder', `${id}: rung ${i + 1} is empty or tiny: "${g.say}"`);
    ok(words(g.say) <= 25, where + ' ladder', `${id}: rung ${i + 1} has ${words(g.say)} words: "${flat(g.say)}"`);
    ok(!g.pulse || PULSES.test(g.pulse), where + ' ladder', `${id}: rung ${i + 1} lights "${g.pulse}", which the app cannot find`);
  });
  for (const f of forbid) for (const i of [0, 1]) ok(!flat(rs[i].say).includes(flat(f)), where + ' ladder', `${id}: rung ${i + 1} gives away "${flat(f)}": "${flat(rs[i].say)}"`);
  for (const m of must) ok(flat(rs[2].say).includes(flat(m)), where + ' ladder', `${id}: rung 3 lacks "${flat(m)}": "${flat(rs[2].say)}"`);
  ok(!/\b(simply|just|obviously)\b/i.test(rs.map((g) => g.say).join(' ')), where + ' ladder', `${id}: a rung says simply / just / obviously`);
}

/* ---------- her answer, drawn ---------- */

const num = (t) => Number(String(t).replace(/−/g, '-'));
const uniqV = (vs) => vs.filter((v, i) => vs.findIndex((u) => Math.abs(u - v) < 1e-6 * Math.max(1, Math.abs(v))) === i);
/** "3 or −3" against the values found here: the same set, to the 2 places the game shows. */
const sameShown = (shown, vals) => {
  if (shown === 'no number') return !vals.some(Number.isFinite);
  const a = String(shown).split(' or ').map(num), u = uniqV(vals.filter(Number.isFinite));
  return a.length === u.length && a.every((x) => u.some((v) => Math.abs(x - v) < 0.006));
};
/** An equation at a case: some value of the left side equals some value of the right side. */
const holdsAt = (eq, env) => {
  const [l, r] = String(eq).split(' = ');
  const L = values(l, env), R = values(r, env);
  return L.some((a) => R.some((b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))));
};
const sides = (eq, env) => { const [l, r] = String(eq).split(' = '); return { L: values(l, env), R: values(r, env) }; };
const sentences = (t) => String(t).split(/(?<=[.!?])\s+/);
/** WRITING.md: every sentence 20 words or fewer, none of the banned words. */
const plain = (where, t) => {
  for (const x of sentences(t)) ok(words(x) <= 20, where, `sentence of ${words(x)} words: "${x}"`);
  ok(!/\b(simply|just|obviously|oopsie)\b/i.test(t), where, `banned word in "${t}"`);
};
/** hi marks what differs from the right text: what is left outside it is the right text's own start and end. */
function checkHi(where, text, right, hi) {
  ok(Array.isArray(hi) && hi.length === 2 && hi[0] >= 0 && hi[0] < hi[1] && hi[1] <= text.length, where, `bad range ${hi} in "${text}"`);
  if (!Array.isArray(hi)) return;
  const head = text.slice(0, hi[0]), tail = text.slice(hi[1]);
  ok(right.startsWith(head) && right.endsWith(tail) && head.length + tail.length <= right.length, where, `"${text}" outside ${hi} is not the start and end of "${right}"`);
  ok(text !== right, where, 'a wrong text equal to the right one');
}

/**
 * The draw of one option, read back here with the checker's own evaluator. `rightOf` is the right option of the question.
 * Nothing is taken from Subject but the case it chose (d.env) and the text it shows.
 */
function checkDraw(where, r, q, o, lhs) {
  const d = o.draw;
  const w = where + ' draw';
  ok(!!d, w, `${q.id}: "${o.text}" has no draw`);
  if (!d) return;
  ok(d.ok === !!o.ok, w, `${q.id}: "${o.text}" draw says ${d.ok ? 'right' : 'wrong'}, the option is ${o.ok ? 'right' : 'wrong'}`);
  ok(holdsAt(r.formula, d.env), w, `${q.id}: the case ${JSON.stringify(d.env)} does not fit ${r.formula}`);
  plain(w, d.say);
  const right = q.opts.find((x) => x.ok);
  if (q.kind === 'answer' && /x/.test(o.text.replace(/^x = /, ''))) {
    // x is still on the right: nothing to run back, and it is never the right answer
    ok(d.kind === 'still' && !o.ok, w, `${q.id}: "${o.text}" still has x on the right but is drawn as ${d.kind}`);
  } else if (q.kind === 'answer') {
    // trip: her answer run on the case. x comes back only when it is right
    ok(d.kind === 'trip', w, `${q.id}: an answer is drawn as ${d.kind}, not a trip`);
    const got = values(o.text.replace(/^x = /, ''), d.env);
    ok(sameShown(d.got, got), w, `${q.id}: "${o.text}" shows got ${d.got}, the numbers are ${got}`);
    const want = values(right.text.replace(/^x = /, ''), d.env);
    ok(want.some((v) => Math.abs(v - d.env.x) < 1e-6 * Math.max(1, Math.abs(v))), w, `${q.id}: x = ${d.env.x} is not among the roots ${want}`);
    ok(sameShown(d.want, want), w, `${q.id}: shows want ${d.want}, the roots are ${want}`);
    const back = uniqV(got.filter(Number.isFinite)).length === uniqV(want).length && uniqV(want).every((v) => got.some((u) => Math.abs(u - v) < 1e-6 * Math.max(1, Math.abs(v))));
    ok(back === !!o.ok, w, `${q.id}: "${o.text}" ${back ? 'gives x back' : 'does not give x back'} on its case but is marked ${o.ok ? 'right' : 'wrong'}`);
    // the case she is shown is the case that was run: every "k = v" of the start is the env, mid is the formula's result
    for (const m of d.start.matchAll(/([a-z]) = (\S+?)(?:,|$)/g)) ok(Math.abs(num(m[2]) - d.env[m[1]]) < 0.006, w, `${q.id}: start says ${m[1]} = ${m[2]}, the case has ${d.env[m[1]]}`);
    ok(d.mid.startsWith(r.res + ' = ') && Math.abs(num(d.mid.split(' = ')[1]) - d.env[r.res]) < 0.006, w, `${q.id}: mid "${d.mid}" is not ${r.res} = ${d.env[r.res]}`);
    ok(d.say.includes(d.got) && d.say.includes(d.start) && d.say.includes(d.mid), w, `${q.id}: the sentence leaves out a number of the trip: "${d.say}"`);
    if (!o.ok) checkHi(w, o.text, right.text, d.hi);
  } else if (q.kind === 'line' || q.kind === 'op') {
    const text = q.kind === 'op' ? o.eq : o.text;
    ok(d.text === text, w, `${q.id}: draws "${d.text}" for "${text}"`);
    ok(holdsAt(text, d.env) === !!o.ok, w, `${q.id}: "${text}" ${holdsAt(text, d.env) ? 'holds' : 'fails'} on its case but is marked ${o.ok ? 'right' : 'wrong'}`);
    const { L, R } = sides(text, d.env);
    ok(sameShown(d.left, L) && sameShown(d.right, R), w, `${q.id}: "${text}" shows ${d.left} | ${d.right}, the sides are ${L} | ${R}`);
    for (const m of d.given.matchAll(/([a-z]) = (\S+?)(?:,|$)/g)) ok(Math.abs(num(m[2]) - d.env[m[1]]) < 0.006, w, `${q.id}: given says ${m[1]} = ${m[2]}, the case has ${d.env[m[1]]}`);
    ok(d.say.includes(d.left) && (o.ok || d.say.includes(d.right)), w, `${q.id}: the sentence leaves out a side: "${d.say}"`);
    if (!o.ok) checkHi(w, text, q.kind === 'op' ? right.eq : right.text, d.hi);
    if (q.kind === 'op') {
      const idx = r.fwd.length - 1 - q.at, want = undoOf(r.fwd[idx], r.pm);
      ok(d.yours === o.text, w, `op ${q.at}: the tile shows "${d.yours}", the option is "${o.text}"`);
      ok((flat(d.yours) === flat(want)) === !!o.ok, w, `op ${q.at}: tile "${d.yours}" against the undo ${want} is ${o.ok ? 'wrong' : 'right'}`);
    }
  } else if (q.kind === 'restrict') {
    const y = values(o.text.split('≠')[1], d.env)[0];
    const at = values(d.bottom, { ...d.env, y })[0];
    ok(Math.abs(at) < 1e-9 === !!o.ok, w, `${q.id}: y = ${y} makes ${d.bottom} ${at}, option marked ${o.ok ? 'right' : 'wrong'}`);
    ok(Math.abs(num(d.y) - y) < 0.006 && Math.abs(num(d.at) - at) < 0.006, w, `${q.id}: shows y = ${d.y} and ${d.at}, the numbers are ${y} and ${at}`);
    ok(flat(r.answer).includes(flat(d.bottom)), w, `${q.id}: ${d.bottom} is not in the answer ${r.answer}`);
  }
}

/* ---------- one question ---------- */

const trapsSeen = new Set();
function checkQ(where, q, truthOf) {
  const oks = q.opts.filter((o) => o.ok);
  ok(oks.length === 1, where, `${q.id}: ${oks.length} right options`);
  ok(q.opts.length >= 3, where, `${q.id}: only ${q.opts.length} options`);
  ok(new Set(q.opts.map((o) => o.text)).size === q.opts.length, where, `${q.id}: two options show the same text`);
  for (const o of q.opts) {
    const t = truthOf(o);
    ok(t === !!o.ok, where, `${q.id}: "${o.text}"${o.eq ? ' [' + o.eq + ']' : ''} is ${t ? 'right' : 'wrong'} but marked ${o.ok ? 'right' : 'wrong'}${o.trap ? ' (' + o.trap + ')' : ''}`);
    if (!o.ok) { ok(!!o.trap && !!o.why, where, `${q.id}: "${o.text}" has no trap name or why`); trapsSeen.add(o.trap); }
  }
}

/** A chain label applied to a number: "× 3", "+ a", "÷ 2", "²", "√", "±√" (both signs). */
function applyLabel(label, vs, env) {
  const t = label.replace(/\s+/g, '').replace(/−/g, '-');
  if (t === '²') return vs.map((v) => v * v);
  if (t === '√') return vs.map(Math.sqrt);
  if (t === '±√') return vs.flatMap((v) => [Math.sqrt(v), -Math.sqrt(v)]);
  const k = values(t.slice(1), env)[0];
  return vs.map((v) => ({ '+': v + k, '-': v - k, '×': v * k, '÷': v / k }[t[0]]));
}

/* ---------- rounds ---------- */

for (let i = 0; i < N; i++) for (const level of [1, 2, 3, 4]) for (const stage of [1, 2, 3]) {
  const r = S.round(level, stage);
  const where = `level ${level} stage ${stage}`;
  const [lhs] = r.formula.split(' = ');
  const letters = lettersOf(r.formula + ' ' + r.answer);
  const got = envFor(r.formula, r.pos, letters);
  ok(!!got, where, `no case with roots for ${r.formula}`);
  if (!got) continue;
  const { env, R } = got;
  const keeps = (eq) => sameRoots(roots(eq, env, r.pos), R);
  ok(r.pos === (r.given === 'x > 0'), where, `given "${r.given}" but pos ${r.pos}`);
  // the cases the drawings run on are real: each fits the formula (x > 0 when that is given)
  for (let k = 0; k < 4; k++) {
    const e = r.sample();
    ok(holdsAt(r.formula, e) && (!r.pos || e.x > 0), where + ' sample', `case ${JSON.stringify(e)} does not fit ${r.formula}`);
  }

  // the pictures: the build chain gives the formula, the undo chain gives x back
  if (r.type === 'chain') {
    const x = r.pos ? 0.5 + 5 * Math.random() : -6 + 12 * Math.random();
    const fx = values(r.formula.split(' = ')[1], { ...env, x })[0];
    const built = r.fwd.reduce((vs, l) => applyLabel(l, vs, env), [x])[0];
    ok(Math.abs(built - fx) < 1e-7 * (1 + Math.abs(fx)), where, `build chain ${r.fwd.join(' ')} gives ${built}, formula ${r.formula} gives ${fx}`);
    const back = r.back.reduce((vs, l) => applyLabel(l, vs, env), [env[lhs]]).filter(Number.isFinite);
    ok(sameRoots([...new Set(back.map((v) => Math.round(v * 1e9) / 1e9))].sort((a, b) => a - b), R), where, `undo chain ${r.back.join(' ')} gives ${back}, roots ${R}`);
    ok(r.fwd.length === r.back.length, where, 'chains of different length');
  }
  // every line of the working keeps the roots
  for (const l of r.lines) ok(keeps(l), where, `working line "${l}" changes the roots of ${r.formula}`);
  ok(/^x = /.test(r.answer) && !r.rhs.includes('x'), where, `answer "${r.answer}" is not x = … without x`);
  ok(keeps(r.answer), where, `answer "${r.answer}" is wrong for ${r.formula}`);

  for (const q of r.qs) {
    if (q.kind === 'op') checkQ(where, q, (o) => keeps(o.eq));
    else if (q.kind === 'line') checkQ(where, q, (o) => keeps(o.text));
    else if (q.kind === 'answer') {
      checkQ(where, q, (o) => /^x = /.test(o.text) && !o.text.slice(4).includes('x') && keeps(o.text));
      // "do it to one term only", counted for each way a whole side gets divided, multiplied or rooted
      if (q.opts.some((o) => o.trap === 'one-term')) {
        if (/\([^()]* [+−] [^()]*\)\//.test(r.rhs)) trapsSeen.add('one-term:÷');
        if (/[0-9a-z]\([^()]* [+−] [^()]*\)/.test(r.rhs)) trapsSeen.add('one-term:×');
        if (/√\([^()]* [+−] [^()]*\)/.test(r.rhs)) trapsSeen.add('one-term:√');
      }
    }
    else if (q.kind === 'restrict') {
      checkQ(where, q, (o) => {
        const e = { ...env };
        e.y = values(o.text.split('≠')[1], env)[0];
        return values(r.rhs, e).every((v) => !Number.isFinite(v) || Math.abs(v) > 1e9);
      });
    } else ok(false, where, `question ${q.id} of unknown kind ${q.kind}`);
    // the ladder of this question
    const okText = q.opts.find((o) => o.ok).text;
    if (q.kind === 'op') {
      const idx = r.fwd.length - 1 - q.at;
      const want = undoOf(r.fwd[idx], r.pm);               // the checker's own table, not Subject's
      ok(flat(okText) === flat(want), where + ' ladder', `op ${q.at}: right option "${okText}" but the opposite of ${r.fwd[idx]} is ${want}`);
      checkRungs(where, q, r, { forbid: [want], must: [want] });
      ok(q.rungs[0].pulse === 'fwd:' + idx, where + ' ladder', `op ${q.at}: lights ${q.rungs[0].pulse}, the step being undone is fwd:${idx}`);
      ok(/²/.test(r.fwd[idx]) ? /square/.test(q.rungs[1].say) : flat(q.rungs[1].say).includes(flat(r.fwd[idx])), where + ' ladder', `op ${q.at}: rung 2 does not name ${r.fwd[idx]}: "${q.rungs[1].say}"`);
    } else if (q.kind === 'line') checkRungs(where, q, r, { forbid: [okText], must: [okText] });
    else if (q.kind === 'answer' && q.typed && r.type === 'lines') checkRungs(where, q, r, { forbid: [r.answer, r.lines[0]], must: [r.lines[0]] });
    else if (q.kind === 'answer') checkRungs(where, q, r, { forbid: [okText, r.rhs.length > 4 ? r.rhs : okText], must: [okText] });
    else if (q.kind === 'restrict') {
      checkRungs(where, q, r, { forbid: [okText], must: [okText] });
      // "The bottom X is 0 when y = V. So y ≠ V.": X is 0 at V, and X is the bottom of her answer
      const m = /^The bottom (.+) is 0 when y = (.+)\. So y ≠ (.+)\.$/.exec(flat((q.rungs[2] || {}).say || ""));
      ok(!!m && m[2] === m[3], where + ' ladder', `restrict rung 3 has the wrong shape: "${q.rungs[2].say}"`);
      if (m) {
        const v = values(m[2].replace(/^-/, '-'), env)[0];
        ok(Math.abs(values(m[1], { ...env, y: v })[0]) < 1e-9, where + ' ladder', `restrict: bottom ${m[1]} is not 0 at y = ${m[2]}`);
        const bot = flat(m[1]);
        ok(flat(r.answer).includes('/(' + bot + ')') || flat(r.answer).endsWith('/' + bot) || flat(r.answer).includes('/' + bot + ' '), where + ' ladder', `restrict: ${bot} is not a bottom of ${r.answer}`);
      }
    }
    for (const o of q.opts) checkDraw(where, r, q, o, lhs);
    // the op questions say which step to undo: the right one's line is the working line
    if (q.kind === 'op') ok(q.opts.find((o) => o.ok).eq === q.line, where, `op ${q.at}: right option's line "${q.opts.find((o) => o.ok).eq}" is not the working line "${q.line}"`);
  }
  // typed: the right answer passes, so does the same answer written another way; traps and a near miss do not
  const typedQ = r.qs.find((q) => q.typed);
  ok((stage === 3) === !!typedQ, where, `typed question ${typedQ ? 'at' : 'missing at'} stage ${stage}`);
  if (typedQ) {
    const j = S.judge(r, r.answer);
    ok(j.ok, where + ' typed', `right answer "${r.answer}" refused: ${j.say}`);
    const other = r.subj + ' = ((' + r.rhs + ')*2)/2';
    ok(S.judge(r, other).ok, where + ' typed', `"${other}" is the same answer but refused`);
    const tr = S.tripOf(r, r.answer);
    ok(!!tr && tr.ok && sameShown(tr.got, values(r.rhs, tr.env)), where + ' typed', `trip of the right answer: ${tr && tr.say}`);
    const near = S.judge(r, r.answer + ' + 1');
    ok(!!near.trip && near.trip.say === near.say && !near.trip.ok, where + ' typed', `the near miss has no trip, or it is not the sentence shown: ${near.say}`);
    if (near.trip) ok(sameShown(near.trip.got, values(r.rhs + ' + 1', near.trip.env)) && holdsAt(r.formula, near.trip.env), where + ' typed', `trip numbers of the near miss are off: ${near.say}`);
    ok(!near.ok && !near.unread && /Test it/.test(near.say), where + ' typed', `near miss "${r.answer} + 1" not refused with a case: ${near.say}`);
    for (const o of typedQ.opts.filter((x) => !x.ok)) {
      const t = S.judge(r, o.text);
      ok(!t.ok && !t.unread, where + ' typed', `trap "${o.text}" (${o.trap}) ${t.ok ? 'accepted' : 'not read'}: ${t.say}`);
    }
    for (const k of lettersOf(r.rhs)) ok(r.keys.includes(k), where + ' typed', `letter ${k} has no key`);
    if (r.rhs.includes('√')) ok(r.keys.includes('√'), where + ' typed', 'no √ key');
    if (r.rhs.includes('±')) ok(r.keys.includes('±'), where + ' typed', 'no ± key');
  }
}

/* ---------- find the mistake ---------- */

for (let i = 0; i < N * 3; i++) {
  const m = S.mistakeRound();
  const where = 'mistake ' + m.source;
  const letters = lettersOf(m.lines.join(' '));
  const got = envFor(m.lines[0], m.pos, letters);
  if (!got) { ok(false, where, `no case for ${m.lines[0]}`); continue; }
  const right = m.lines.map((l, j) => j === 0 || sameRoots(roots(l, got.env, m.pos), roots(m.lines[j - 1], got.env, m.pos)));
  const wrong = right.map((v, j) => (v ? -1 : j)).filter((j) => j >= 0);
  ok(wrong.length === 1 && wrong[0] === m.bad, where, `wrong lines ${wrong} but marked ${m.bad} (${m.err}): ${m.lines.join(' | ')}`);
  ok(/^x = /.test(m.lines[m.lines.length - 1]), where, `last line "${m.lines[m.lines.length - 1]}" is not x = …`);
  ok(!!S.MISTAKE_WHY[m.err], where, `no why for ${m.err}`);
  trapsSeen.add('mistake:' + m.err);
  // the line it should have been follows from the line above and is not the wrong one; hi marks the difference
  ok(keepsFrom(m.fixed, m.lines[m.bad - 1], got.env, m.pos), where, `fixed line "${m.fixed}" does not follow from "${m.lines[m.bad - 1]}"`);
  ok(m.fixed !== m.lines[m.bad] && !keepsFrom(m.lines[m.bad], m.lines[m.bad - 1], got.env, m.pos), where, `fixed line equals the wrong line "${m.fixed}"`);
  checkHi(where + ' draw', m.lines[m.bad], m.fixed, m.hi);
  // every line she can tap: before the wrong line the numbers make both sides equal, on the wrong line they do not, after it
  // the line only follows from the wrong one
  ok(m.draws.length === m.lines.length && m.draws[0] === null, where + ' draw', 'one draw for each line after the first');
  m.draws.forEach((d, j) => {
    if (!j) return;
    ok(!!d, where + ' draw', `line ${j} has no draw`);
    if (!d) return;
    plain(where + ' draw', d.say);
    if (j > m.bad) { ok(d.kind === 'after', where + ' draw', `line ${j} is after the wrong line but drawn as ${d.kind}`); return; }
    ok(d.kind === 'line' && holdsAt(m.lines[0], d.env), where + ' draw', `line ${j}: the case does not fit ${m.lines[0]}`);
    ok(holdsAt(m.lines[j], d.env) === (j < m.bad), where + ' draw', `line ${j} "${m.lines[j]}" ${holdsAt(m.lines[j], d.env) ? 'holds' : 'fails'} on its case, the wrong line is ${m.bad}`);
    const { L, R } = sides(m.lines[j], d.env);
    ok(sameShown(d.left, L) && sameShown(d.right, R), where + ' draw', `line ${j} shows ${d.left} | ${d.right}, the sides are ${L} | ${R}`);
  });
  checkRungs(where, m, null, { forbid: [m.lines[m.bad]], must: [m.lines[m.bad]] });
  ok(flat(m.rungs[1].say).includes(flat(S.MISTAKE_ASK[m.err])), where + ' ladder', `rung 2 does not ask the question for ${m.err}`);
}

/* The prompt asks, it does not tell: stage 1 is a question (the method is in the Stuck? ladder), stage 2 only says where. */
for (let level = 1; level <= 4; level++) {
  const p1 = S.prompt(level, 1);
  ok(/\?$/.test(p1), 'prompt', `stage 1 level ${level} is not a question: "${p1}"`);
  ok(!/undo|multiply|divide|factor|both sides|square root|collect|on its own|one side|first|then\b/i.test(p1), 'prompt', `stage 1 level ${level} gives the method: "${p1}"`);
  ok(p1 !== S.prompt(level, 2), 'prompt', `stage 1 and 2 level ${level} say the same`);
}
/* The prompt: stage 3 is the test, so it must not name the method. Stage 2 may say where the trouble is, not what to do. */
const METHOD = /undo|first|then|next|multiply|divide|factor|both sides|square root|last step|collect|on its own|one side/i;
for (let level = 1; level <= 4; level++) {
  const p3 = S.prompt(level, 3);
  ok(!METHOD.test(p3), 'prompt', `stage 3 level ${level} names the method: "${p3}"`);
  ok(/^Make x the subject of the formula\.$/.test(p3), 'prompt', `stage 3 level ${level} says more than the task: "${p3}"`);
  ok(!/both sides|factor|multiply|undo/i.test(S.prompt(level, 2)), 'prompt', `stage 2 level ${level} gives the method: "${S.prompt(level, 2)}"`);
  ok(S.prompt(level, 1) !== p3, 'prompt', `stage 1 level ${level} teaches nothing`);
}
// the app must draw her answer from the options' draw, not make up its own
const appSrc = readFileSync(join(here, '..', 'apps', 'make-subject.html'), 'utf8');
ok(/\.draw\b/.test(appSrc) && /pic\.yours\(/.test(appSrc) && /pic\.trip\(/.test(appSrc) && /write\.yours\(/.test(appSrc) && /r\.draws\[/.test(appSrc), 'draw', 'the app does not draw the options\' draw data');
// the app must take its prompt from here, not keep a text of its own
ok(/S\.prompt\(level, stg\)/.test(readFileSync(join(here, '..', 'apps', 'make-subject.html'), 'utf8')), 'prompt', 'the app does not use Subject.prompt');

const EXPECTED = [
  'same-op', 'wrong-kind', 'wrong-order', 'one-term', 'one-term:÷', 'one-term:×', 'one-term:√', 'lost-pm',
  'times-top', 'added', 'like-x-over-a', 'upside-down', 'subtracted', 'lost-square', 'halved-square', 'root-top-only',
  'times-one-term', 'into-bottom', 'divide-one-term', 'sign-not-changed', 'cancelled-x', 'factor-sign', 'lost-bracket',
  'x-left', 'expand-one-term', 'expand-sign', 'one-sign', 'wrong-restriction',
  'mistake:same-op', 'mistake:one-term', 'mistake:wrong-kind', 'mistake:lost-pm', 'mistake:times-one-term',
  'mistake:expand-one-term', 'mistake:sign-not-changed', 'mistake:factor-sign', 'mistake:divide-one-term',
];
for (const t of EXPECTED) ok(trapsSeen.has(t), 'traps', `trap "${t}" never offered`);
for (const t of trapsSeen) ok(EXPECTED.includes(t), 'traps', `trap "${t}" offered but not on the list here`);

if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`\n${Object.values(counts).reduce((a, b) => a + b, 0)} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`${checks} checks — all clear`);
