/* mathlab subject — "Make x the subject of the formula" (textbook 10C, chapter A).

   Pure: no DOM, so tools/check-subject.mjs plays every round in node. Depends on MathLab only.
   Same round contract as the other shared modules: each question lists its options, exactly
   one marked ok, every wrong option names the mistake (`trap`) and says why.

   Two kinds of round:
     chain  ① ②   x goes through 1–3 operations (× 3, + 5, ², ÷ a …). The chain is undone in
                  reverse: the last thing done to x is undone first. Every op option carries
                  the line it would give (`eq`), so the checker can test it.
     lines  ③ ④   x in a fraction, x twice. A chain cannot do these: multiply by the bottom,
                  collect the x terms, factor x out. Each step is the next line.
   A restriction (y ≠ 2) is asked wherever the answer has a bottom that can be 0.

   Every question carries `kind` for the checker: 'op' and 'line' options are equations that
   must keep the formula's solutions (the ok one) or lose them (every trap); 'answer' options
   are x = …, right only when x is gone from the right side; 'restrict' options are y ≠ value.

   Typed answers (stage 3) are read by a small float parser here and tested on cases built
   backwards: pick x and the letters, work out y, then the typed rule must give x back. */

const Subject = (() => {
  const { rnd, pick, shuffle } = MathLab;
  const M = '−';

  /* ================= writing ================= */

  /** A number or a letter that a formula uses: { t: '3' | 'a', v: 3 | null }. */
  const num = (v) => ({ t: String(v), v });
  const let_ = (t) => ({ t, v: null });
  /** A whole expression with what writing it needs: sum (brackets before × ÷ ²), atom (no brackets ever). */
  const atom = (t) => ({ t, atom: true });

  /** One step of a chain, done to E. */
  function apply(E, o, pm) {
    const k = o.k ? o.k.t : '';
    const br = (X) => (X.atom ? X.t : '(' + X.t + ')');
    switch (o.op) {
      case 'add': return { t: E.t + ' + ' + k, sum: true, head: E, s: '+', tail: k };
      case 'sub': return { t: E.t + ' ' + M + ' ' + k, sum: true, head: E, s: M, tail: k };
      case 'mul': {
        if (E.sum || E.root) return { t: k + '(' + E.t + ')', prod: true };
        const lead = E.t.match(/^\d+/);                         // 3s times n is 3ns, times 4 is 4(3s)
        if (lead) return { t: /\d/.test(k) ? k + '(' + E.t + ')' : lead[0] + k + E.t.slice(lead[0].length), prod: true };
        return { t: k + E.t, prod: true };
      }
      case 'div': return { t: (E.sum || E.root || E.frac ? '(' + E.t + ')' : E.t) + '/' + k, frac: true };
      case 'sq': return { t: br(E) + '²', pow: true };
      case 'root': return { t: (pm ? '±' : '') + '√' + br(E), root: true };
      default: throw new Error('op ' + o.op);
    }
  }
  const INV = { add: 'sub', sub: 'add', mul: 'div', div: 'mul', sq: 'root' };
  const SAME = { add: 'add', sub: 'sub', mul: 'mul', div: 'div', sq: 'sq' };
  /** The step a kid mixes it up with: + ↔ ÷, × ↔ −, ² ↔ ÷ 2. */
  const KIND = { add: 'div', sub: 'div', mul: 'sub', div: 'sub' };
  const FWD_LABEL = { add: '+ ', sub: M + ' ', mul: '× ', div: '÷ ' };
  const opLabel = (o, pm) => (o.op === 'sq' ? '²' : o.op === 'root' ? (pm ? '±√' : '√') : FWD_LABEL[o.op] + o.k.t);
  const inv = (o) => ({ op: INV[o.op], k: o.k });

  /** Signed terms [{ s: ±1, c: par or null, v: 'xy' | 'x' | 'y' | '' }] → "xy − 3x", "5 + 3y". */
  function sumT(terms) {
    // whole-number constants are added up: 9 − 8 is written 1
    const nums = terms.filter((t) => !t.v && t.c && t.c.v !== null);
    let merged = terms;
    if (nums.length > 1) {
      const tot = nums.reduce((a, t) => a + t.s * t.c.v, 0);
      const at = terms.indexOf(nums[0]);
      merged = terms.filter((t) => !nums.includes(t));
      if (tot) merged.splice(at, 0, { s: Math.sign(tot), c: num(Math.abs(tot)), v: '' });
    }
    const ts = merged.filter((t) => t.s);
    const first = ts.findIndex((t) => t.s > 0);
    const order = first > 0 ? [ts[first], ...ts.filter((_, i) => i !== first)] : ts;   // a + term first
    let out = '';
    for (const t of order) {
      const c = t.c ? t.c.t : '';
      const body = t.v ? (c === '1' ? '' : c) + t.v : (c || '1');
      out += out ? (t.s < 0 ? ' ' + M + ' ' : ' + ') + body : (t.s < 0 ? M : '') + body;
    }
    return out || '0';
  }
  const T = (s, c, v = '') => ({ s, c, v });
  const flip = (t) => ({ ...t, s: -t.s });
  /** top/bottom with a sign in front: "−3/(y − 2)", "(5 + 3y)/(y − 2)". */
  function frac(top, bottom, sign = 1) {
    const w = (x) => (/[ +−]/.test(x.replace(/^−/, '')) || /^−/.test(x) ? '(' + x + ')' : x);
    return (sign < 0 ? M : '') + w(top) + '/' + w(bottom);
  }

  /* ================= numbers and letters ================= */

  const LETTERS = ['a', 'b', 'c', 'k', 'm', 'n'];
  /** Distinct parameters: whole numbers 2–9, or letters when `letters` says so. */
  function pars(count, pLetter) {
    const used = new Set(), out = [];
    const free = shuffle(LETTERS.slice());
    for (let i = 0; i < count; i++) {
      if (Math.random() < pLetter) { out.push(let_(free.pop())); continue; }
      let v;
      do v = rnd(2, 9); while (used.has(v));
      used.add(v);
      out.push(num(v));
    }
    return out;
  }
  const letterRate = (stage) => [0, 0.15, 0.35, 0.5][stage] || 0.5;

  /** Options: the right one listed first, repeats dropped (by text), at most `max`, shuffled. */
  function options(list, max = 4) {
    const seen = new Set(), out = [];
    for (const o of list) {
      if (!o || seen.has(o.text) || out.length >= max) continue;
      seen.add(o.text);
      out.push(o);
    }
    return shuffle(out);
  }

  /* ================= ① ② chains ================= */

  const GROUP = { add: 'add', sub: 'add', mul: 'mul', div: 'mul' };
  /** ①: 1–3 steps, never two of the same kind in a row (3x then ×2 would just be 6x). */
  function linearOps(stage) {
    const len = stage === 1 ? rnd(1, 3) : rnd(2, 3);
    const ps = pars(len, letterRate(stage));
    let g = pick(['add', 'mul']);
    const ops = [];
    for (let i = 0; i < len; i++) {
      const op = g === 'add' ? pick(['add', 'sub']) : (Math.random() < 0.65 ? 'mul' : 'div');
      ops.push({ op, k: ps[i] });
      g = g === 'add' ? 'mul' : 'add';
    }
    if (ops.length === 1 && ops[0].op === 'sub' && stage > 1) ops[0].op = 'add';
    return ops;
  }
  /** ②: a square somewhere in the chain. Shapes from the textbook: x² + b, ax², ax² + b, x²/a − b, (x + b)², a(x − b)². */
  function squareOps(stage) {
    const ps = pars(3, letterRate(stage));
    const [a, b, c] = ps;
    const shape = pick(['sq+', 'a·sq', 'a·sq+', 'sq/a−', '(x+b)²', 'a(x−b)²', '(x−b)²+c']);
    const O = (op, k) => ({ op, k });
    const ops = {
      'sq+': [O('sq'), O(pick(['add', 'sub']), b)],
      'a·sq': [O('sq'), O('mul', a)],
      'a·sq+': [O('sq'), O('mul', a), O(pick(['add', 'sub']), b)],
      'sq/a−': [O('sq'), O('div', a), O(pick(['add', 'sub']), b)],
      '(x+b)²': [O('add', b), O('sq')],
      'a(x−b)²': [O('sub', b), O('sq'), O('mul', a)],
      '(x−b)²+c': [O('sub', b), O('sq'), O('add', c)],
    }[shape];
    return { ops, pos: ops[0].op === 'sq' && Math.random() < 0.5 };
  }

  /** The undo, step by step. `err` puts one mistake in at undo step err.at; it carries on from there. */
  function undo(ops, res, pm, err) {
    let L = atom(res);
    const steps = [];
    for (let i = ops.length - 1, at = 0; i >= 0; i--, at++) {
      const o = ops[i], u = inv(o);
      const rest = ops.slice(0, i);
      let next = apply(L, u, pm);
      if (err && err.at === at) next = wrongStep(L, o, pm, err.kind) || next;
      steps.push({ o, u, before: L, L: next, rest });
      L = next;
    }
    return { steps, L };
  }
  /** One undo step done wrong: same op again, one term only, the wrong kind of op, ± lost. */
  function wrongStep(L, o, pm, kind) {
    if (kind === 'same-op') return o.op === 'sq' ? apply(L, { op: 'sq' }) : apply(L, { op: SAME[o.op], k: o.k });
    if (kind === 'wrong-kind') return o.op === 'sq' ? apply(L, { op: 'div', k: num(2) }) : apply(L, { op: KIND[o.op], k: o.k });
    if (kind === 'lost-pm') return o.op === 'sq' && pm ? apply(L, { op: 'root' }, false) : null;
    if (kind === 'one-term') {
      if (!L.sum || !['mul', 'div', 'sq'].includes(o.op)) return null;
      // (y − 5)/3 written as y − 5/3; 3(y − 5) as 3y − 5; √(y − 1) as √y − 1
      if (o.op === 'mul') return { t: L.head.t + ' ' + L.s + ' ' + L.tail + '/' + o.k.t, sum: true, head: L.head, s: L.s, tail: L.tail + '/' + o.k.t };
      if (o.op === 'div') { const h = apply(L.head, { op: 'mul', k: o.k }); return { t: h.t + ' ' + L.s + ' ' + L.tail, sum: true, head: h, s: L.s, tail: L.tail }; }
      const h = apply(L.head, { op: 'root' }, pm);
      return { t: h.t + ' ' + L.s + ' ' + L.tail, sum: true, head: h, s: L.s, tail: L.tail };
    }
    return null;
  }
  /** x rebuilt from a list of ops: the right side of a line. */
  const build = (ops, subj) => ops.reduce((E, o) => apply(E, o), atom(subj));
  const line = (L, R) => L.t + ' = ' + R.t;

  /** A step as she reads it in a rung: "+ 5", or "the square (²)". */
  const named = (o) => (o.op === 'sq' ? 'the square (²)' : opLabel(o));

  const WHY_OP = {
    'same-op': 'That does the step again. Undo it with the opposite: + ↔ −, × ↔ ÷, ² ↔ √.',
    'wrong-kind': 'Undo a step with its own opposite: + ↔ −, × ↔ ÷, ² ↔ √.',
    'wrong-order': 'Undo the LAST thing done to x first, like taking off shoes before socks.',
    'one-term': 'Do it to the whole side, not one term. Put a bracket round the side first.',
    'lost-pm': 'A square has two roots: 3² = 9 and (−3)² = 9. Write ±√.',
  };

  function chainRound(level, stage) {
    const subj = 'x', res = pick(['y', 'p', 's', 'v', 'w']);
    let ops, pos = false;
    if (level === 1) ops = linearOps(stage);
    else ({ ops, pos } = squareOps(stage));
    const pm = ops.some((o) => o.op === 'sq') && !pos;
    const R = build(ops, subj);
    const formula = res + ' = ' + R.t;
    const right = undo(ops, res, pm);
    const answer = subj + ' = ' + right.L.t;

    // each undo step: which op? the ok one is the inverse of the last op still on x
    const opQs = right.steps.map((st, at) => {
      const first = st.rest.length ? (() => { const o1 = [...st.rest, st.o][0]; return o1 === st.o ? null : o1; })() : null;
      const restRight = build(st.rest, subj);
      const opt = (o, eqL, eqR, extra) => ({ text: o, eq: line(eqL, eqR), ...extra });
      const list = [
        opt(opLabel(st.u, pm), st.L, restRight, { ok: true, why: 'Yes: the last step done to x was ' + opLabel(st.o) + ', so undo it with ' + opLabel(st.u, pm) + '.' }),
        st.o.op === 'sq' && pm ? opt('√', apply(st.before, { op: 'root' }, false), restRight, { trap: 'lost-pm', why: WHY_OP['lost-pm'] }) : null,
        first ? opt(opLabel(inv(first), pm), apply(st.before, inv(first), pm), build([...st.rest, st.o].slice(1), subj), { trap: 'wrong-order', why: WHY_OP['wrong-order'] }) : null,
        opt(opLabel(st.o.op === 'sq' ? st.o : { op: SAME[st.o.op], k: st.o.k }), wrongStep(st.before, st.o, pm, 'same-op'), restRight, { trap: 'same-op', why: WHY_OP['same-op'] }),
        opt(st.o.op === 'sq' ? '÷ 2' : opLabel({ op: KIND[st.o.op], k: st.o.k }), wrongStep(st.before, st.o, pm, 'wrong-kind'), restRight, { trap: 'wrong-kind', why: st.o.op === 'sq' ? 'Squaring is not doubling: undo ² with √, not ÷ 2.' : WHY_OP['wrong-kind'] }),
      ];
      const lit = at === 0 ? 'the last step done to x' : 'the last step still on x';
      return {
        // look: the lit tile in the Build row. think: name that step. do: its opposite.
        rungs: [
          { say: 'Look at the Build row. The lit step is ' + lit + '.', pulse: 'fwd:' + (ops.length - 1 - at) },
          { say: 'The lit step is ' + named(st.o) + '. What undoes it?' },
          { say: 'Undo ' + opLabel(st.o) + ' with ' + opLabel(st.u, pm) + '.' + (st.o.op === 'sq' && pm ? ' A square has two roots: use ±.' : ' Last on, first off.') },
        ],
        id: 'op' + at, kind: 'op', at,
        title: at === 0 ? 'What do you undo first?' : 'What do you undo next?',
        opts: options(list),
        line: line(st.L, restRight),
      };
    });

    // the answer, with the mistakes carried through to the end
    const variants = [];
    for (let at = 0; at < ops.length; at++) for (const kind of ['one-term', 'lost-pm', 'same-op', 'wrong-kind']) {
      const w = undo(ops, res, pm, { at, kind });
      if (w.L.t !== right.L.t) variants.push({ text: subj + ' = ' + w.L.t, trap: kind, why: WHY_OP[kind] });
    }
    const fwdOrder = ops.reduce((L, o) => apply(L, inv(o), pm), atom(res));
    const ansList = [
      { text: answer, ok: true, why: 'Undo in reverse: ' + right.steps.map((s) => opLabel(s.u, pm)).join(', then ') + '.' },
      ops.length > 1 && fwdOrder.t !== right.L.t ? { text: subj + ' = ' + fwdOrder.t, trap: 'wrong-order', why: WHY_OP['wrong-order'] } : null,
      ...shuffle(variants.filter((v) => v.trap === 'one-term' || v.trap === 'lost-pm')),
      ...shuffle(variants.filter((v) => v.trap !== 'one-term' && v.trap !== 'lost-pm')),
    ];
    const ansQ = {
      id: 'answer', kind: 'answer', title: 'So ' + subj + ' = ?', opts: options(ansList),
      // the whole chain, in words: what was done, the last step, then the reverse with the answer
      rungs: [
        { say: 'Look at the formula. List what is done to x, in order: ' + ops.map(named).join(', then ') + '.', pulse: 'formula' },
        { say: 'The last step done to x is ' + named(ops[ops.length - 1]) + '. Undo it first, then work back to the start.' },
        { say: 'Undo in reverse: ' + right.steps.map((s) => opLabel(s.u, pm)).join(', then ') + '. So ' + answer + '.' },
      ],
    };

    const qs = stage === 1 ? [...opQs, ansQ] : stage === 2 ? [opQs[0], ansQ] : [{ ...ansQ, typed: true }];
    const letters = [res, ...ops.filter((o) => o.k && o.k.v === null).map((o) => o.k.t)];
    return decorate({
      level, stage, type: 'chain', subj, res, formula, given: pos ? subj + ' > 0' : '', pos, pm,
      ops, fwd: ops.map((o) => opLabel(o)), back: right.steps.map((s) => opLabel(s.u, pm)),
      lines: right.steps.map((s) => line(s.L, build(s.rest, subj))),
      answer, rhs: right.L.t, qs, letters,
      sample: () => sampleChain(ops, pos, res),
      keys: [...letters, ...(level === 2 ? ['√', '²', ...(pm ? ['±'] : [])] : [])],
    });
  }
  /** A case built backwards: x and the letters first, then the result. */
  function sampleChain(ops, pos, res) {
    const env = {};
    for (const o of ops) if (o.k && o.k.v === null) env[o.k.t] = rnd(2, 9);
    let x;
    do x = (pos ? rnd(1, 12) : rnd(-12, 12)) / 2; while (x === 0);
    let y = x, atSq = null;
    const kOf = (o) => (o.k ? (o.k.v === null ? env[o.k.t] : o.k.v) : 0);
    ops.forEach((o, i) => {
      if (o.op === 'sq') atSq = { i, v: y };
      y = o.op === 'add' ? y + kOf(o) : o.op === 'sub' ? y - kOf(o) : o.op === 'mul' ? y * kOf(o) : o.op === 'div' ? y / kOf(o) : y * y;
    });
    env[res] = y;
    // two roots when there is a square and no x > 0: half the cases come back as the other one, the -v that squares to the same
    if (atSq && !pos && Math.random() < 0.5) {
      let v = -atSq.v;
      for (let i = atSq.i - 1; i >= 0; i--) {
        const o = ops[i];
        v = o.op === 'add' ? v - kOf(o) : o.op === 'sub' ? v + kOf(o) : o.op === 'mul' ? v / kOf(o) : v * kOf(o);
      }
      x = v;
    }
    env.x = x;
    return env;
  }

  /* ================= ③ ④ lines ================= */

  const SG = (s) => (s > 0 ? ' + ' : ' ' + M + ' ');
  /** A signed parameter: { p: par, s: ±1 }. */
  // Find the mistake builds a wrong and a right version of one family: the signs drawn for the first are replayed for the second
  let signLog = null, signQueue = null;
  const nextSign = () => {
    if (signQueue) return signQueue.shift();
    const s = pick([1, -1]);
    if (signLog) signLog.push(s);
    return s;
  };
  const signed = (p) => ({ p, s: nextSign() });
  const val = (p, env) => (p.v === null ? env[p.t] : p.v);

  /**
   * The x-in-a-fraction and x-twice families. Each gives its formula, the lines to the answer
   * (each with the traps a kid writes at that step), the restriction and a case builder.
   * `err` (Find the mistake) switches the derivation onto a wrong path from line err.at on.
   */
  const FAMILIES = {
    /* y = k/x */
    recip(P, err) {
      const [k] = P;
      return {
        level: 3, formula: 'y = ' + k.t + '/x',
        lines: [
          { text: 'xy = ' + k.t, because: 'Multiply both sides by the bottom, x.', traps: [
            ['y = ' + k.t + 'x', 'times-top', 'Multiply both sides by the bottom (x). The x then cancels on the right.'],
            ['x + y = ' + k.t, 'added', 'x is on the bottom: multiply by it, do not add it.'] ] },
          { text: 'x = ' + k.t + '/y', because: 'Divide both sides by y.', traps: [
            ['x = ' + k.t + 'y', 'like-x-over-a', k.t + '/x is not like x/' + k.t + '. Multiply by x first: xy = ' + k.t + '.'],
            ['x = y/' + k.t, 'upside-down', 'xy = ' + k.t + ', so x = ' + k.t + ' ÷ y.'],
            ['x = ' + k.t + ' ' + M + ' y', 'subtracted', 'xy means x times y. Undo × y with ÷ y.'] ] },
        ],
        help: [
          ['Look at the formula. Where is x? It is on the bottom of ' + k.t + '/x.', 'To get x off the bottom, multiply. What do you multiply both sides by?'],
          ['Look at the last line. x is multiplied by y: xy.', 'What undoes × y? Do that to both sides.'],
        ],
        pos: false, pm: false,
        case: (env) => { env.y = val(k, env) / env.x; },
      };
    },
    /* y = k/x² */
    recipSq(P, err, pos) {
      const [k] = P;
      const r = (pos ? '' : '±') + '√(' + k.t + '/y)';
      return {
        level: 3, formula: 'y = ' + k.t + '/x²',
        lines: [
          { text: 'x²y = ' + k.t, because: 'Multiply both sides by the bottom, x².', traps: [
            ['y = ' + k.t + 'x²', 'times-top', 'Multiply both sides by the bottom (x²). It cancels on the right.'],
            ['xy = ' + k.t, 'lost-square', 'The bottom is x², not x. Multiply by all of it.'] ] },
          { text: 'x² = ' + k.t + '/y', because: 'Divide both sides by y.', traps: [
            ['x² = ' + k.t + 'y', 'like-x-over-a', 'x²y = ' + k.t + ': undo × y with ÷ y.'],
            ['x² = y/' + k.t, 'upside-down', 'x²y = ' + k.t + ', so x² = ' + k.t + ' ÷ y.'] ] },
          { text: 'x = ' + r, because: pos ? 'Square root both sides. x > 0, so only the + root.' : 'Square root both sides: ± because (−x)² = x² too.', traps: [
            pos ? null : ['x = √(' + k.t + '/y)', 'lost-pm', WHY_OP['lost-pm']],
            ['x = ' + k.t + '/(2y)', 'halved-square', 'Undo ² with √, not ÷ 2.'],
            ['x = ' + (pos ? '' : '±') + '√' + k.t + '/y', 'root-top-only', 'Root the whole fraction: √(' + k.t + '/y).'] ] },
        ],
        help: [
          ['Look at the formula. x is on the bottom, and it is squared.', 'Clear the whole bottom. What do you multiply both sides by?'],
          ['Look at the last line. x² is multiplied by y.', 'What undoes × y? Do that to both sides.'],
          ['Look at the last line. x² is on its own, but you need x.', pos ? 'What undoes a square? x > 0 is given.' : 'What undoes a square? Both 3² and (' + M + '3)² make 9.'],
        ],
        pos, pm: !pos,
        case: (env) => { env.y = val(k, env) / (env.x * env.x); },
      };
    },
    /* y = k/(x ± b) */
    recipShift(P) {
      const [k, bp] = P, b = signed(bp);
      const xb = 'x' + SG(b.s) + bp.t;
      const minusB = SG(-b.s) + bp.t;
      return {
        level: 3, formula: 'y = ' + k.t + '/(' + xb + ')',
        lines: [
          { text: 'y(' + xb + ') = ' + k.t, because: 'Multiply both sides by the bottom, (' + xb + ').', traps: [
            ['yx' + SG(b.s) + bp.t + ' = ' + k.t, 'times-one-term', 'Multiply the WHOLE bottom by y: y(' + xb + ').'],
            ['y = ' + k.t + '(' + xb + ')', 'times-top', 'Multiply both sides by the bottom. It then cancels on the right.'] ] },
          { text: xb + ' = ' + k.t + '/y', because: 'Divide both sides by y.', traps: [
            [xb + ' = ' + k.t + 'y', 'like-x-over-a', 'y(' + xb + ') = ' + k.t + ': undo × y with ÷ y.'],
            [xb + ' = y/' + k.t, 'upside-down', 'y(' + xb + ') = ' + k.t + ', so ' + xb + ' = ' + k.t + ' ÷ y.'] ] },
          { text: 'x = ' + k.t + '/y' + minusB, because: (b.s > 0 ? 'Take ' : 'Add ') + bp.t + (b.s > 0 ? ' from' : ' to') + ' both sides.', traps: [
            ['x = ' + k.t + '/(y' + minusB + ')', 'into-bottom', 'Only ' + k.t + '/y is a fraction. The ' + bp.t + ' goes outside it.'],
            ['x = ' + k.t + '/y' + SG(b.s) + bp.t, 'same-op', WHY_OP['same-op']] ] },
        ],
        help: [
          ['Look at the formula. The bottom is (' + xb + '). x is inside it.', 'Multiply both sides by the whole bottom. Which bracket is that?'],
          ['Look at the last line. The bracket (' + xb + ') is multiplied by y.', 'What undoes × y? Do that to both sides.'],
          ['Look at the last line. x has ' + (b.s > 0 ? '+ ' : M + ' ') + bp.t + ' with it.', 'What undoes ' + (b.s > 0 ? '+ ' : M + ' ') + bp.t + '? Do that to both sides.'],
        ],
        restrict: { ok: '0', bottom: 'y', why: 'y = 0 makes the bottom of ' + k.t + '/y zero. You cannot divide by 0.', traps: [bp.t, M + bp.t, k.t] },
        pos: false, pm: false,
        case: (env) => { env.y = val(k, env) / (env.x + b.s * val(bp, env)); },
      };
    },
    /* y = k/x ± b */
    recipPlus(P, err) {
      const [k, bp] = P, b = signed(bp);
      // a wrong line at err.at sends the rest down the wrong path
      const e = err ? err.kind : null, at = err ? err.at : 99;
      const s1 = e === 'same-op' ? b.s : -b.s;                  // the sign b gets on the left
      const yb = 'y' + SG(s1) + bp.t;
      const lines = [
        { text: yb + ' = ' + k.t + '/x', because: (b.s > 0 ? 'Take ' : 'Add ') + bp.t + (b.s > 0 ? ' from' : ' to') + ' both sides: get the fraction on its own.', traps: [
          ['y' + SG(b.s) + bp.t + ' = ' + k.t + '/x', 'same-op', WHY_OP['same-op']],
          ['y/' + bp.t + ' = ' + k.t + '/x', 'wrong-kind', WHY_OP['wrong-kind']] ] },
      ];
      if (e === 'times-one-term' && at === 1) {
        lines.push({ text: 'xy' + SG(s1) + bp.t + ' = ' + k.t, wrong: true });
        lines.push({ text: 'x = ' + frac(sumT([T(1, k), T(-s1, bp)]), 'y') });
      } else {
        lines.push({ text: 'x(' + yb + ') = ' + k.t, because: 'Multiply both sides by the bottom, x.', traps: [
          ['xy' + SG(s1) + bp.t + ' = ' + k.t, 'times-one-term', 'Multiply the WHOLE left side by x: x(' + yb + ').'],
          [yb + ' = ' + k.t + 'x', 'times-top', 'Multiply both sides by the bottom (x). It cancels on the right.'] ] });
        lines.push(e === 'divide-one-term' && at === 2
          ? { text: 'x = ' + k.t + '/y' + SG(s1) + bp.t, wrong: true }
          : { text: 'x = ' + k.t + '/(' + yb + ')', because: 'Divide both sides by the bracket (' + yb + ').', traps: [
            ['x = ' + k.t + '/y' + SG(s1) + bp.t, 'divide-one-term', 'Divide by the WHOLE bracket (' + yb + ').'],
            ['x = (' + yb + ')/' + k.t, 'upside-down', 'x(' + yb + ') = ' + k.t + ', so x = ' + k.t + ' ÷ (' + yb + ').'] ] });
      }
      return {
        level: 3, formula: 'y = ' + k.t + '/x' + SG(b.s) + bp.t,
        lines,
        help: [
          ['Look at the formula. The fraction ' + k.t + '/x has ' + (b.s > 0 ? '+ ' : M + ' ') + bp.t + ' with it.', 'First get the fraction on its own. What undoes ' + (b.s > 0 ? '+ ' : M + ' ') + bp.t + '?'],
          ['Look at the last line. x is on the bottom.', 'What do you multiply both sides by to clear the bottom? Use a bracket for the left.'],
          ['Look at the last line. x is multiplied by the bracket (' + yb + ').', 'What undoes × (' + yb + ')? Do that to both sides.'],
        ],
        restrict: { ok: (s1 < 0 ? '' : M) + bp.t, bottom: yb, why: 'That value makes the bracket (' + yb + ') zero. You cannot divide by 0.', traps: ['0', (s1 < 0 ? M : '') + bp.t, k.t] },
        pos: false, pm: false,
        case: (env) => { env.y = val(k, env) / env.x + b.s * val(bp, env); },
      };
    },
    /* xy = ax ± b */
    twiceA(P, err) {
      const [a, bp] = P, b = signed(bp);
      const e = err ? err.kind : null, at = err ? err.at : 99;
      const sa = (i) => ((e === 'sign-not-changed' && i >= 0 && at <= i) || (e === 'factor-sign' && at <= i && i >= 1) ? 1 : -1);
      const rhs = sumT([T(b.s, bp)]);
      const lines = [];
      lines.push({ text: sumT([T(1, null, 'xy'), T(sa(0), a, 'x')]) + ' = ' + rhs, because: 'Get every x term on the left: ' + M + ' ' + a.t + 'x from both sides.', traps: [
        [sumT([T(1, null, 'xy'), T(1, a, 'x')]) + ' = ' + rhs, 'sign-not-changed', 'A term that crosses the = changes its sign: +' + a.t + 'x becomes ' + M + a.t + 'x.'],
        ['y' + SG(-1) + a.t + ' = ' + rhs, 'cancelled-x', 'You cannot cross out x here: ' + bp.t + ' has no x. Factor x out instead.'] ] });
      const ya = (i) => 'y' + SG(sa(i)) + a.t;
      lines.push({ text: 'x(' + ya(1) + ') = ' + rhs, because: 'Factor out x: xy ' + M + ' ' + a.t + 'x = x(y ' + M + ' ' + a.t + ').', traps: [
        ['x(y + ' + a.t + ') = ' + rhs, 'factor-sign', 'Check by expanding: x(y + ' + a.t + ') = xy + ' + a.t + 'x. You need ' + M + a.t + 'x.'],
        ['xy' + SG(-1) + a.t + ' = ' + rhs, 'lost-bracket', 'Factor x out of BOTH terms: x(y ' + M + ' ' + a.t + ').'] ] });
      lines.push(e === 'divide-one-term'
        ? { text: 'x = ' + frac(bp.t, 'y', b.s) + SG(-sa(2)) + a.t, wrong: true }
        : { text: 'x = ' + frac(bp.t, ya(2), b.s), because: 'Divide both sides by the bracket (y ' + M + ' ' + a.t + ').', traps: [
          ['x = ' + frac(sumT([T(1, a, 'x'), T(b.s, bp)]), 'y'), 'x-left', 'x is still on the right, so it is not the subject yet. Collect the x terms first.'],
          ['x = ' + frac(bp.t, 'y', b.s) + ' + ' + a.t, 'divide-one-term', 'Divide by the WHOLE bracket (y ' + M + ' ' + a.t + ').'],
          ['x = ' + frac(ya(2), bp.t, b.s), 'upside-down', 'x(y ' + M + ' ' + a.t + ') = …, so x = … ÷ (y ' + M + ' ' + a.t + ').'] ] });
      return {
        level: 4, formula: 'xy = ' + sumT([T(1, a, 'x'), T(b.s, bp)]),
        lines,
        help: [
          ['Look at the formula. x is in two places: in xy and in ' + a.t + 'x.', 'Get both x terms on one side. What undoes + ' + a.t + 'x on the right?'],
          ['Look at the last line. Both x terms are on the left.', 'Take x outside a bracket. What is left of xy and ' + M + a.t + 'x?'],
          ['Look at the last line. x is multiplied by the bracket (' + ya(2) + ').', 'What undoes × (' + ya(2) + ')? Do that to both sides.'],
        ],
        restrict: { ok: a.t, bottom: ya(2), why: 'y = ' + a.t + ' makes the bottom (y ' + M + ' ' + a.t + ') zero. You cannot divide by 0.', traps: ['0', M + a.t, b.s > 0 ? bp.t : M + bp.t] },
        pos: false, pm: false,
        case: (env) => { env.y = (val(a, env) * env.x + b.s * val(bp, env)) / env.x; },
      };
    },
    /* y = (ax ± b)/(x ± d) */
    twiceB(P, err) {
      const [a, bp, dp] = P, b = signed(bp), d = signed(dp);
      const e = err ? err.kind : null, at = err ? err.at : 99;
      const from = (k, i) => e === k && at <= i;
      const top = sumT([T(1, a, 'x'), T(b.s, bp)]), xd = sumT([T(1, null, 'x'), T(d.s, dp)]);
      const dyConst = (i) => from('times-one-term', i) || from('expand-one-term', i);     // d lost its y
      const dTerm = (i, s) => T(s, dp, dyConst(i) ? '' : 'y');
      const aS = (i) => (from('sign-not-changed', i) || from('factor-sign', i) ? 1 : -1);
      const dyS = (i) => (from('sign-not-changed', i) ? d.s : -d.s);
      const right = (i) => sumT([T(b.s, bp), dTerm(i, dyS(i))]);
      const lines = [];
      lines.push(from('times-one-term', 0)
        ? { text: sumT([T(1, null, 'yx'), T(d.s, dp)]) + ' = ' + top, wrong: true }
        : { text: 'y(' + xd + ') = ' + top, because: 'Multiply both sides by the bottom, (' + xd + ').', traps: [
          [sumT([T(1, null, 'yx'), T(d.s, dp)]) + ' = ' + top, 'times-one-term', 'Multiply the WHOLE bottom by y: y(' + xd + ').'],
          ['y = (' + top + ')(' + xd + ')', 'times-top', 'Multiply both sides by the bottom. It then cancels on the right.'] ] });
      lines.push(from('expand-one-term', 1) && !from('times-one-term', 0)
        ? { text: sumT([T(1, null, 'xy'), T(d.s, dp)]) + ' = ' + top, wrong: true }
        : { text: sumT([T(1, null, 'xy'), dTerm(1, d.s)]) + ' = ' + top, because: 'Expand: y × x and y × ' + dp.t + '.', traps: [
          [sumT([T(1, null, 'xy'), T(d.s, dp)]) + ' = ' + top, 'expand-one-term', 'y multiplies BOTH terms in the bracket: y × ' + dp.t + ' too.'],
          [sumT([T(1, null, 'xy'), T(-d.s, dp, 'y')]) + ' = ' + top, 'expand-sign', 'y × (' + (d.s > 0 ? '+' : M) + dp.t + ') keeps the sign: ' + (d.s > 0 ? '+' : M) + dp.t + 'y.'] ] });
      lines.push(e === 'sign-not-changed' && at === 2
        ? { text: sumT([T(1, null, 'xy'), T(1, a, 'x')]) + ' = ' + right(2), wrong: true }
        : { text: sumT([T(1, null, 'xy'), T(aS(2), a, 'x')]) + ' = ' + right(2), because: 'x terms to the left, the rest to the right. A term that crosses the = changes its sign.', traps: [
          [sumT([T(1, null, 'xy'), T(1, a, 'x')]) + ' = ' + sumT([T(b.s, bp), dTerm(2, d.s)]), 'sign-not-changed', 'A term that crosses the = changes its sign.'],
          [sumT([T(1, null, 'xy'), T(-1, a, 'x')]) + ' = ' + sumT([T(b.s, bp), dTerm(2, d.s)]), 'one-sign', 'BOTH terms that cross change sign: ' + a.t + 'x and the ' + dp.t + (dyConst(2) ? '' : 'y') + '.'] ] });
      const ya = (i) => 'y' + SG(aS(i)) + a.t;
      lines.push(e === 'factor-sign' && at === 3
        ? { text: 'x(y + ' + a.t + ') = ' + right(3), wrong: true }
        : { text: 'x(' + ya(3) + ') = ' + right(3), because: 'Factor out x.', traps: [
          ['x(y + ' + a.t + ') = ' + right(3), 'factor-sign', 'Check by expanding: x(y + ' + a.t + ') = xy + ' + a.t + 'x. You need ' + M + a.t + 'x.'],
          ['xy' + SG(-1) + a.t + ' = ' + right(3), 'lost-bracket', 'Factor x out of BOTH terms: x(y ' + M + ' ' + a.t + ').'] ] });
      lines.push(e === 'divide-one-term'
        ? { text: 'x = ' + sumT([T(b.s, bp)]) + SG(dyS(4)) + frac(dp.t + (dyConst(4) ? '' : 'y'), ya(4)), wrong: true }
        : { text: 'x = ' + frac(right(4), ya(4)), because: 'Divide both sides by the bracket.', traps: [
          ['x = ' + frac(sumT([T(1, a, 'x'), T(b.s, bp), dTerm(4, dyS(4))]), 'y'), 'x-left', 'x is still on the right, so it is not the subject yet. Collect the x terms first.'],
          ['x = ' + sumT([T(b.s, bp)]) + SG(dyS(4)) + frac(dp.t + 'y', ya(4)), 'divide-one-term', 'Divide the WHOLE right side by the bracket: put a bracket round it.'],
          ['x = ' + frac(ya(4), right(4)), 'upside-down', 'x(bracket) = right side, so x = right side ÷ bracket.'] ] });
      return {
        level: 4, formula: 'y = (' + top + ')/(' + xd + ')',
        lines,
        help: [
          ['Look at the formula. x is on the top and on the bottom.', 'Clear the bottom first. What do you multiply both sides by? Use a bracket.'],
          ['Look at the last line. y multiplies the bracket (' + xd + ').', 'Open the bracket. y multiplies each term inside. What do you get on the left?'],
          ['Look at the last line. x is in two places: in xy and in ' + a.t + 'x.', 'Which terms have x? They go on the left. Which sign does ' + a.t + 'x get?',
            'Terms with x go left, the rest go right. Crossing = flips the sign.'],
          ['Look at the last line. Both x terms are on the left.', 'Take x outside a bracket. What is left of xy and ' + M + a.t + 'x?'],
          ['Look at the last line. x is multiplied by the bracket (' + ya(4) + ').', 'What undoes × (' + ya(4) + ')? Do that to both sides.'],
        ],
        restrict: { ok: a.t, bottom: ya(4), why: 'y = ' + a.t + ' makes the bottom (y ' + M + ' ' + a.t + ') zero. You cannot divide by 0.', traps: ['0', M + a.t, d.s > 0 ? M + dp.t : dp.t] },
        pos: false, pm: false,
        case: (env) => { env.y = (val(a, env) * env.x + b.s * val(bp, env)) / (env.x + d.s * val(dp, env)); },
        degenerate: (env) => Math.abs(val(a, env) * d.s * val(dp, env) - b.s * val(bp, env)) < 1e-9,
      };
    },
  };
  const LEVEL_FAMILIES = { 3: ['recip', 'recipSq', 'recipShift', 'recipPlus'], 4: ['twiceA', 'twiceB'] };

  /**
   * Parameters for a family: numbers 2–9 or letters. twiceB with numbers never has a·d = b
   * (whatever the signs), so y really depends on x; with letters the cases skip it (sampleLines).
   */
  function famPars(name, stage) {
    for (;;) {
      const P = pars(3, name === 'recip' || name === 'recipSq' ? letterRate(stage) : letterRate(stage) * 0.6);
      if (name !== 'twiceB') return P;
      if (P.some((p) => p.v === null)) return P;
      const [a, b, d] = P;
      if (a.v * d.v !== b.v) return P;
    }
  }

  function linesRound(level, stage, name) {
    name = name || pick(LEVEL_FAMILIES[level]);
    const P = famPars(name, stage);
    const pos = name === 'recipSq' && Math.random() < 0.5;
    const fam = FAMILIES[name](P, null, pos);
    const subj = 'x', res = 'y';
    const all = fam.lines;
    const last = all[all.length - 1];
    const prevText = (i) => (i === 0 ? fam.formula : all[i - 1].text);
    /** The three rungs of one step: look (lights the line above), think (a question), do (names the move and the line). */
    const stepRungs = (i) => {
      const [look, think, doo] = fam.help[i];
      return [
        { say: look, pulse: 'prev' },
        { say: think },
        { say: (doo || all[i].because) + ' That gives ' + all[i].text + '.' },
      ];
    };
    const qs = all.map((l, i) => {
      const isAns = i === all.length - 1;
      return {
        rungs: stepRungs(i),
        id: isAns ? 'answer' : 'line' + i, kind: isAns ? 'answer' : 'line', at: i,
        title: isAns ? 'So x = ?' : 'Next line?',
        prev: prevText(i),
        opts: options([{ text: l.text, ok: true, why: l.because }, ...l.traps.filter(Boolean).map(([text, trap, why]) => ({ text, trap, why }))]),
      };
    });
    let rq = null;
    if (fam.restrict) {
      const r = fam.restrict;
      rq = {
        id: 'restrict', kind: 'restrict', title: 'Which value can y never be?',
        rungs: [
          { say: 'Look at your answer, ' + last.text + '. What is on the bottom of the fraction?', pulse: 'prev' },
          { say: 'You cannot divide by 0. Which value of y makes the bottom ' + r.bottom + ' equal 0?' },
          { say: 'The bottom ' + r.bottom + ' is 0 when y = ' + r.ok + '. So y ≠ ' + r.ok + '.' },
        ],
        opts: options([
          { text: 'y ≠ ' + r.ok, val: r.ok, ok: true, why: r.why },
          ...r.traps.filter((t) => t && t !== r.ok).map((t) => ({ text: 'y ≠ ' + t, val: t, trap: 'wrong-restriction', why: 'Put y = ' + t + ' into the answer: the bottom is not 0, so that value is fine.' })),
        ]),
      };
    }
    let pick_;
    if (stage === 1) pick_ = qs;
    else if (stage === 2) pick_ = [qs[0], qs[qs.length - 1]];
    else {
      // typed, no steps on screen: the ladder starts her on the first move, then she is on her own
      const first = stepRungs(0);
      first[2] = { say: first[2].say + ' Then carry on from there.' };
      pick_ = [{ ...qs[qs.length - 1], typed: true, rungs: first }];
    }
    const letters = [res, ...P.filter((p) => p.v === null).map((p) => p.t)].filter((t, i, a) => a.indexOf(t) === i && fam.formula.includes(t));
    return decorate({
      level, stage, type: 'lines', family: name, subj, res, formula: fam.formula,
      given: fam.pos ? 'x > 0' : '', pos: fam.pos, pm: fam.pm,
      lines: all.map((l) => l.text), because: all.map((l) => l.because),
      answer: last.text, rhs: last.text.replace(/^x = /, ''),
      qs: rq ? [...pick_, rq] : pick_, letters,
      sample: () => sampleLines(fam, P),
      keys: [...letters, ...(name === 'recipSq' ? ['√', '²', ...(fam.pm ? ['±'] : [])] : [])],
      bottom: fam.restrict ? fam.restrict.bottom : null,
    });
  }
  function sampleLines(fam, P) {
    for (;;) {
      const env = {};
      for (const p of P) if (p.v === null) env[p.t] = rnd(2, 9);
      let x;
      do x = (fam.pos ? rnd(1, 12) : rnd(-12, 12)) / 2; while (x === 0);
      env.x = x;
      fam.case(env);
      if (fam.degenerate && fam.degenerate(env)) continue;
      if (Number.isFinite(env.y) && Math.abs(env.y) > 1e-9 && Math.abs(env.y) < 1e6) return env;
    }
  }

  /** A round of level 1–4 at a stage. */
  const round = (level, stage) => (level <= 2 ? chainRound(level, stage) : linesRound(level, stage));

  /* ================= 🔍 find the mistake ================= */

  const MISTAKE_WHY = {
    'same-op': 'Undo a step with its opposite: + ↔ −, × ↔ ÷.',
    'one-term': 'Do it to the WHOLE side: put a bracket round it.',
    'wrong-kind': 'Undo a step with its own opposite: + ↔ −, × ↔ ÷, ² ↔ √.',
    'lost-pm': 'A square has two roots: write ±√.',
    'times-one-term': 'Multiply the whole bracket, not one term.',
    'expand-one-term': 'Multiply every term in the bracket.',
    'sign-not-changed': 'A term that crosses the = changes its sign.',
    'factor-sign': 'Expand to check: the bracket must give back the same terms.',
    'divide-one-term': 'Divide by the whole bracket.',
  };
  /** What to ask of every step, by the kind of mistake: a question, never the line. */
  const MISTAKE_ASK = {
    'same-op': 'Was every step undone with its opposite?',
    'one-term': 'Was every step done to the whole side, with a bracket?',
    'wrong-kind': 'Was every step undone with its own opposite: + and −, × and ÷?',
    'lost-pm': 'Did the square root keep both answers, with ±?',
    'times-one-term': 'Was the whole bracket multiplied, not only one term?',
    'expand-one-term': 'Does y multiply every term in the bracket?',
    'sign-not-changed': 'Did every term that crossed the = change its sign?',
    'factor-sign': 'Expand the bracket. Does it give back what you had before?',
    'divide-one-term': 'Was the whole side divided by the whole bracket?',
  };
  /** Three rungs for the whole round: how to check, what to ask, then the line. */
  function mistakeRungs(m) {
    return [
      { say: 'Check the lines one by one. Each line must follow from the line above it.', pulse: 'options' },
      { say: 'Ask of each step: ' + MISTAKE_ASK[m.err] },
      { say: 'The wrong line is ' + m.lines[m.bad] + '. Check it against the line above.' },
    ];
  }
  function mistakeRound() {
    const m = mistakeRound0();
    m.rungs = mistakeRungs(m);
    mistakeDraws(m);
    return m;
  }
  /**
   * Every line she can tap, drawn: a line above the wrong one is tested with a known x and y (both sides match),
   * the wrong one fails the same test, a line after it follows from the wrong one so the test says nothing.
   * The wrong line also gets the line it should have been (`fixed`) and the part that differs (`hi`).
   */
  function mistakeDraws(m) {
    const ls = lettersIn(m.lines.join(' ')).filter((k) => k !== 'x');
    const keys = ['x', ...ls];
    m.hi = diffRange(m.lines[m.bad], m.fixed);
    m.draws = m.lines.map((l, j) => {
      if (j === 0) return null;
      if (j > m.bad) return { kind: 'after', ok: true, say: 'This line follows from the line above it. The mistake is higher up.' };
      return lineOf(l, m.sample, ls, keys, j < m.bad, false);
    });
  }
  function mistakeRound0() {
    const which = pick(['chain', 'chain', 'recipPlus', 'twiceA', 'twiceB']);
    if (which === 'chain') {
      for (;;) {
        const level = pick([1, 2]);
        const r = chainRound(level, 2);
        const kinds = ['same-op', 'one-term', 'wrong-kind', ...(r.pm ? ['lost-pm'] : [])];
        const kind = pick(kinds);
        // ± can only be lost at the √ step: undo step (ops after the square) counts back to it
        const at = kind === 'lost-pm' ? r.ops.length - 1 - r.ops.findIndex((o) => o.op === 'sq') : rnd(0, r.ops.length - 1);
        const w = undo(r.ops, r.res, r.pm, { at, kind });
        const good = undo(r.ops, r.res, r.pm);
        if (w.steps[at].L.t === good.steps[at].L.t) continue;
        const lines = [r.formula, ...w.steps.map((s) => line(s.L, build(s.rest, 'x')))];
        lines.push('x = ' + w.L.t);
        lines.splice(lines.length - 2, 1);                       // "… = x" and "x = …" say the same: keep the last
        const n = r.ops.length;
        const fixed = at === n - 1 ? 'x = ' + good.L.t : line(good.steps[at].L, build(good.steps[at].rest, 'x'));
        return { title: r.formula + (r.given ? ', ' + r.given : ''), lines, bad: at + 1, err: kind, pos: r.pos, source: 'chain', fixed, sample: r.sample };
      }
    }
    const fam = FAMILIES[which];
    const errs = {
      recipPlus: [['same-op', 0], ['times-one-term', 1], ['divide-one-term', 2]],
      twiceA: [['sign-not-changed', 0], ['factor-sign', 1], ['divide-one-term', 2]],
      twiceB: [['times-one-term', 0], ['expand-one-term', 1], ['sign-not-changed', 2], ['factor-sign', 3], ['divide-one-term', 4]],
    }[which];
    const [kind, at] = pick(errs);
    const P = famPars(which, 2);
    // the signs drawn for the wrong version are replayed for the right one, so the two differ only by the mistake
    signLog = [];
    let f, g;
    try { f = fam(P, { kind, at }); signQueue = signLog.slice(); signLog = null; g = fam(P, null); } finally { signLog = null; signQueue = null; }
    // the family puts the wrong line at line `at`; every line after it follows from the wrong one
    return { title: f.formula, lines: [f.formula, ...f.lines.map((l) => l.text)], bad: at + 1, err: kind, pos: false, source: which, fixed: g.lines[at].text, sample: () => sampleLines(g, P) };
  }

  /* ================= typed answers ================= */

  /** A small float parser: numbers, letters, + − × · / ÷ ( ) √ ², side-by-side multiplies. */
  function parse(src) {
    const s = String(src).replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/[×·*]/g, '*').replace(/÷/g, '/');
    let i = 0;
    const peek = () => s[i];
    function expr() {
      let a = term();
      while (peek() === '+' || peek() === '-' || peek() === '±') {
        const op = s[i++]; const b = term(); const x = a;
        a = op === '+' ? (e) => x(e) + b(e) : op === '-' ? (e) => x(e) - b(e) : (e) => x(e) + e.$s * b(e);   // ± is a sign, $s = ±1
      }
      return a;
    }
    function term() {
      let a = unary();
      for (;;) {
        const p = peek();
        if (p === '*' || p === '/') { i++; const b = unary(); const x = a; a = p === '*' ? (e) => x(e) * b(e) : (e) => x(e) / b(e); }
        else if (p && /[a-z(√0-9.]/.test(p)) { const b = power(); const x = a; a = (e) => x(e) * b(e); }
        else return a;
      }
    }
    function unary() {
      if (peek() === '-') { i++; const a = unary(); return (e) => -a(e); }
      if (peek() === '±') { i++; const a = unary(); return (e) => e.$s * a(e); }
      if (peek() === '+') { i++; return unary(); }
      return power();
    }
    function power() {
      let a = atomP();
      while (peek() === '²') { i++; const x = a; a = (e) => x(e) ** 2; }
      return a;
    }
    function atomP() {
      const c = peek();
      if (c === undefined) throw new Error('end');
      if (c === '(') { i++; const a = expr(); if (s[i++] !== ')') throw new Error(')'); return a; }
      if (c === '√') { i++; const a = power(); return (e) => Math.sqrt(a(e)); }
      if (/[0-9.]/.test(c)) { let t = ''; while (/[0-9.]/.test(s[i] || '')) t += s[i++]; const v = Number(t); if (!Number.isFinite(v)) throw new Error('num'); return () => v; }
      if (/[a-z]/.test(c)) { i++; return (e) => { if (!(c in e)) throw new Error('letter ' + c); return e[c]; }; }
      throw new Error('char ' + c);
    }
    try {
      const f = expr();
      if (i !== s.length) return null;
      return f;
    } catch { return null; }
  }
  const lettersIn = (text) => [...new Set(String(text).match(/[a-z]/g) || [])];
  const show = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Math.round(v * 100) / 100)).replace('-', M);

  /**
   * Her typed answer for round r. Tested on cases built backwards (x known), the first that
   * breaks it is shown to her. Returns { ok, say, unread?, at? }.
   */
  /** Both values of an expression with ± in it (one value twice when there is no ±). */
  const both = (f, env) => [f({ ...env, $s: 1 }), f({ ...env, $s: -1 })];
  const near = (u, v) => Math.abs(u - v) <= 1e-6 * Math.max(1, Math.abs(v));
  const sameSet = (A, B) => A.every((u) => B.some((v) => near(u, v))) && B.every((v) => A.some((u) => near(u, v)));

  /**
   * Her typed answer for round r. Tested on cases built backwards (x known), the first that
   * breaks it is shown to her. With ± the pair of values must be the pair of roots: the right
   * answer, read with both signs, gives them (and one of them is the x the case was built from).
   * Returns { ok, say, unread?, at? }.
   */
  function judge(r, text) {
    let t = String(text).replace(/\s+/g, '');
    t = t.replace(new RegExp('^' + r.subj + '='), '');
    const pm = t.includes('±');
    if (!t) return { ok: false, unread: true, say: 'Write what ' + r.subj + ' equals.' };
    if (t.includes(r.subj)) return { ok: false, say: r.subj + ' is still on the right, so it is not the subject yet. Get ' + r.subj + ' on its own.' };
    const extra = lettersIn(t).filter((v) => !r.letters.includes(v));
    if (extra.length) return { ok: false, unread: true, say: 'There is no ' + extra[0] + ' in this formula. Use the letters on the keys.' };
    const f = parse(t), truth = parse(r.rhs);
    if (!f) return { ok: false, unread: true, say: 'I cannot read that. Check the brackets.' };
    if (pm && !r.pm) return { ok: false, say: r.subj + ' > 0 is given, so only the + root: no ±.' };
    const roots = (env) => {
      const R = both(truth, env);
      if (!R.some((v) => near(v, env[r.subj]))) throw new Error('round ' + r.answer + ' does not give back x');
      return R;
    };
    const cases = Array.from({ length: 40 }, () => r.sample());
    let bad;
    try { bad = cases.filter((env) => !sameSet(both(f, env).map((v) => (Number.isFinite(v) ? v : NaN)), roots(env))); }
    catch (e) { if (/does not give back/.test(e.message)) throw e; return { ok: false, unread: true, say: 'I cannot read that. Use the keys.' }; }
    if (bad.length) {
      if (r.pm && !pm && cases.every((env) => roots(env).some((v) => near(v, f({ ...env, $s: 1 }))))) return { ok: false, say: WHY_OP['lost-pm'] };
      // show the case with the friendliest numbers: whole numbers if there is one
      const whole = (env) => r.letters.every((k) => Number.isInteger(env[k]));
      const env = bad.find(whole) || bad[0];
      const trip = tripFrom(r, f, env);
      return { ok: false, at: env, trip, say: trip.say };
    }
    return { ok: true, say: 'Tested on ' + cases.length + ' cases: it gives ' + r.subj + ' back every time.' };
  }


  /* ================= her answer, drawn ================= */

  /*
   * Every option, right or wrong, carries `draw`: data the app turns into a picture, built here so the
   * checker can read it. Three kinds:
   *   trip      x = … (an answer): start from a known x, run the formula, run her answer back. Does x come back?
   *   line      a line of working or an undo step: put a known x and y in it. Are the two sides the same?
   *   restrict  y ≠ …: put her value in the bottom. Is it 0?
   * `env` is the case used, so the checker can run the same numbers its own way. `hi` is the part of her
   * text that differs from the right one: [from, to) in `text`.
   */

  const uniqNums = (list) => list.filter((v, i) => list.findIndex((u) => near(u, v)) === i);
  /** "x = 3, a = 2": only the letters the text uses. */
  const givenOf = (env, keys, text) => keys.filter((k) => new RegExp(k).test(text)).map((k) => k + ' = ' + show(env[k])).join(', ');
  /** A case, built backwards, where `test` holds. Whole numbers when there is one. */
  function caseWhere(sample, letters, test) {
    let any = null;
    for (let i = 0; i < 80; i++) {
      const env = sample();
      if (!test(env)) continue;
      if (letters.every((k) => Number.isInteger(env[k]))) return env;
      any = any || env;
    }
    return any;
  }
  /** Where `text` differs from `right`: the characters between the shared start and end, widened to whole words. */
  function diffRange(text, right) {
    let a = 0;
    while (a < text.length && a < right.length && text[a] === right[a]) a++;
    let b = text.length, c = right.length;
    while (b > a && c > a && text[b - 1] === right[c - 1]) { b--; c--; }
    while (a > 0 && text[a - 1] !== ' ') a--;
    while (b < text.length && text[b] !== ' ') b++;
    if (b <= a) { a = 0; b = text.length; }
    return [a, b];
  }

  /** Her x = … run back through the formula: the numbers (f is her parsed answer, env a case). */
  function tripFrom(r, f, env) {
    const truth = parse(r.rhs);
    const got = uniqNums(both(f, env).filter(Number.isFinite));
    const want = uniqNums(both(truth, env));
    const ok = got.length > 0 && sameSet(both(f, env).map((v) => (Number.isFinite(v) ? v : NaN)), want);
    const start = [r.subj, ...r.letters.filter((k) => k !== r.res)].map((k) => k + ' = ' + show(env[k])).join(', ');
    const mid = r.res + ' = ' + show(env[r.res]);
    const gotT = got.length ? got.map(show).join(' or ') : 'no number';
    const wantT = want.map(show).join(' or ');
    const say = 'Test it. Start with ' + start + '. The formula gives ' + mid + '. Put ' + r.res + ' = ' + show(env[r.res]) + ' in yours. ' +
      (ok ? 'You get ' + r.subj + ' = ' + gotT + ' back.' : 'You get ' + r.subj + ' = ' + gotT + ', not ' + wantT + '.');
    return { kind: 'trip', ok, env: { ...env }, start, mid, got: gotT, want: wantT, say };
  }
  /** The trip of an answer text; null when it cannot be read. */
  function tripOf(r, text) {
    const t = String(text).replace(/\s+/g, '').replace(new RegExp('^' + r.subj + '='), '');
    const f = parse(t), truth = parse(r.rhs);
    if (!f || !truth) return null;
    // x is still on the right: running it back would use the very x it started from, so there is no trip to draw
    if (t.includes(r.subj)) return { kind: 'still', ok: false, env: { ...r.sample() }, say: r.subj + ' is still on the right side. Get ' + r.subj + ' on its own.' };
    const holds = (env) => sameSet(both(f, env).map((v) => (Number.isFinite(v) ? v : NaN)), both(truth, env));
    // a wrong answer is shown on a case that breaks it; a right one on any case
    const env = caseWhere(r.sample, r.letters, (e) => !holds(e)) || caseWhere(r.sample, r.letters, () => true);
    return tripFrom(r, f, env);
  }

  /** Both sides of a line at a case: lists of numbers (two with ±), or null if unreadable. */
  function sidesAt(text, env) {
    const [L, R] = String(text).split(' = ');
    const fl = parse(L), fr = parse(R);
    if (!fl || !fr) return null;
    return { left: uniqNums(both(fl, env).filter(Number.isFinite)), right: uniqNums(both(fr, env).filter(Number.isFinite)) };
  }
  const sidesMatch = (s) => s.left.some((u) => s.right.some((v) => near(u, v)));
  /** A line with a known x and y put in it: do the two sides match? */
  function lineFrom(text, env, keys, mine = true) {
    const s = sidesAt(text, env);
    const ok = sidesMatch(s);
    const given = givenOf(env, keys, text);
    const l = s.left.map(show).join(' or ') || 'no number', rr = s.right.map(show).join(' or ') || 'no number';
    // a √ of a negative number gives no number at all
    const say = 'Put ' + given + ' in ' + (ok ? 'this line. Both sides are ' + l + '.' : (mine ? 'your line' : 'this line') + '. The left side is ' + l + ' and the right side is ' + rr + '. They must match.' +
      (l === 'no number' || rr === 'no number' ? ' You cannot take the √ of a negative number.' : ''));
    return { kind: 'line', ok, env: { ...env }, given, left: l, right: rr, say };
  }
  /** A line drawn for her: tested at a case where it fails (when it is wrong) or holds (when it is right). */
  function lineOf(text, sample, letters, keys, wantOk, mine = true) {
    const env = caseWhere(sample, letters, (e) => { const s = sidesAt(text, e); return s && sidesMatch(s) === wantOk; });
    return env ? lineFrom(text, env, keys, mine) : null;
  }

  function decorate(r) {
    const keys = [r.subj, ...r.letters];
    for (const q of r.qs) {
      const right = q.opts.find((o) => o.ok);
      for (const o of q.opts) {
        let d = null;
        if (q.kind === 'op') {
          d = lineOf(o.eq, r.sample, r.letters, keys, !!o.ok);
          if (d) { d.yours = o.text; d.hi = o.ok ? null : diffRange(o.eq, right.eq); d.text = o.eq; }
        } else if (q.kind === 'line') {
          d = lineOf(o.text, r.sample, r.letters, keys, !!o.ok);
          if (d) { d.text = o.text; d.hi = o.ok ? null : diffRange(o.text, right.text); }
        } else if (q.kind === 'answer') {
          d = tripOf(r, o.text);
          if (d) { d.text = o.text; d.hi = o.ok ? null : diffRange(o.text, right.text); }
        } else if (q.kind === 'restrict') d = restrictDraw(r, o);
        o.draw = d;
      }
    }
    return r;
  }
  /** y ≠ v put in the bottom of the answer: 0 only for the right value. */
  function restrictDraw(r, o) {
    const bot = parse(r.bottom), val = parse(o.val);
    if (!bot || !val) return null;
    // a letter can equal a number by chance (b = 2): use a case where the bottom is 0 exactly when the value is right
    const zero = (e) => Math.abs(bot({ ...e, y: val(e) })) < 1e-9;
    const env = caseWhere(r.sample, r.letters, (e) => zero(e) === !!o.ok) || r.sample();
    const y = val(env);
    const at = bot({ ...env, y });
    const lets = lettersIn(o.val + r.bottom).filter((k) => k !== 'y' && k in env).map((k) => k + ' = ' + show(env[k]));
    const ok = Math.abs(at) < 1e-9;
    const say = (lets.length ? 'Say ' + lets.join(', ') + '. ' : '') + 'Put y = ' + show(y) + ' in the bottom, ' + r.bottom + '. ' + (ok ? 'You get 0, so y cannot be ' + show(y) + '.' : 'You get ' + show(at) + ', not 0. So y can be ' + show(y) + '.');
    return { kind: 'restrict', ok, env: { ...env }, y: show(y), bottom: r.bottom, at: show(at), say, text: o.text };
  }

  /**
   * The line above the formula. It asks and never tells: the method lives in the Stuck? ladder. Stage 1 asks where
   * to look, stage 2 only says where the trouble is, stage 3 says nothing: choosing the method is the test.
   */
  const PROMPTS = {
    1: [
      'Make x the subject of the formula. Which step was done to x last?',
      'Make x the subject of the formula. What is done to x, step by step?',
      'Make x the subject of the formula. Where is x stuck?',
      'Make x the subject of the formula. How many times is x in it?',
    ],
    2: [
      'Make x the subject of the formula. Think about the order of the steps.',
      'Make x the subject of the formula. There is a square in it.',
      'Make x the subject of the formula. x is on the bottom.',
      'Make x the subject of the formula. x is in two places.',
    ],
    3: ['Make x the subject of the formula.', 'Make x the subject of the formula.', 'Make x the subject of the formula.', 'Make x the subject of the formula.'],
  };
  const prompt = (level, stage) => PROMPTS[stage][level - 1];

  return {
    prompt, round, chainRound, linesRound, mistakeRound, judge, parse, tripOf, diffRange, FAMILIES, LEVEL_FAMILIES, MISTAKE_WHY, MISTAKE_ASK,
    undo, apply, opLabel,
  };
})();
