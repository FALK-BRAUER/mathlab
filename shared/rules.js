/* mathlab rules — Rule Finder (Criterion B investigations): find a rule from your own cases,
   write it with letters, test it, say why it always works.

   Pure: no DOM, so tools/check-coord.mjs plays every round in node. Depends on MathLab, Linear
   and Coord. Same contract as Coord's, Turn's and Writer's rounds: each question lists its
   options with a `val`, exactly one marked ok; every wrong option names the mistake (`trap`).

   Two investigations, both from the school's practice tasks:
     1  Triangles on the axes: O, A(p, 0), B(0, q), M the midpoint of AB.
        OM = ½ AB, m(AB) = −q/p, m(OM) = q/p, m(AB) × m(OM) = −q²/p².
     2  Perpendicular partners: L is ax + by = d, P is perpendicular to L.
        Through the origin P is bx − ay = 0; through (h, k) it is bx − ay = bh − ak.

   A rule she types is read by a small exact parser (letters, fractions, powers) and tested on
   a fixed list of cases, the awkward ones first, so a wrong rule meets its counterexample at
   once. A rule written as an equation (P: …) is judged as a line: any equation of the same
   line counts. Options with letters carry their text as their value; the checker reads the
   text back with its own evaluator. */

const Rules = (() => {
  const { rnd, pick, shuffle } = MathLab;
  const L = Linear, C = Coord;
  const { Q, MINUS } = L;
  const { n, pt, options } = C;
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

  /* ================= letter expressions ================= */

  const SYM = { '−': '-', '-': '-', '+': '+', '×': '*', '·': '*', '*': '*', '/': '/', '÷': '/', '²': '²', '^': '^', '(': '(', ')': ')', '√': '√', '½': '½', '=': '=' };

  function tokens(src) {
    const s = String(src).replace(/\s+/g, '');
    const out = [];
    for (let i = 0; i < s.length;) {
      const c = s[i];
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        out.push({ t: 'n', v: s.slice(i, j) });
        i = j;
      } else if (/[a-z]/.test(c)) { out.push({ t: 'v', v: c }); i++; }
      else if (SYM[c]) { out.push({ t: SYM[c] }); i++; }
      else return null;
    }
    return out;
  }

  /** An expression as a tree, or null. Writing two things side by side multiplies: 3h, ½√(…), (b/a)x. */
  function parse(src) {
    const tk = tokens(src);
    if (!tk || !tk.length) return null;
    let i = 0;
    const peek = () => tk[i] && tk[i].t;
    function expr() {
      let a = term();
      while (peek() === '+' || peek() === '-') { const op = tk[i++].t; a = { op, a, b: term() }; }
      return a;
    }
    function term() {
      let a = unary();
      for (;;) {
        const p = peek();
        if (p === '*' || p === '/') { i++; a = { op: p, a, b: unary() }; }
        else if (p === 'v' || p === '(' || p === '√' || p === '½') a = { op: '*', a, b: power() };
        else return a;
      }
    }
    function unary() {
      if (peek() === '-') { i++; return { op: 'neg', a: unary() }; }
      if (peek() === '+') { i++; return unary(); }
      return power();
    }
    function power() {
      let a = atom();
      for (;;) {
        if (peek() === '²') { i++; a = { op: '^', a, k: 2 }; }
        else if (peek() === '^' && tk[i + 1] && tk[i + 1].t === 'n' && /^[1-9]$/.test(tk[i + 1].v)) { a = { op: '^', a, k: Number(tk[i + 1].v) }; i += 2; }
        else return a;
      }
    }
    function atom() {
      const x = tk[i++];
      if (!x) throw new Error('end');
      if (x.t === 'n') { if (!/^\d+(\.\d+)?$/.test(x.v)) throw new Error('number'); return { op: 'num', v: x.v }; }
      if (x.t === '½') return { op: 'half' };
      if (x.t === 'v') return { op: 'var', v: x.v };
      if (x.t === '√') return { op: 'sqrt', a: power() };
      if (x.t === '(') {
        const e = expr();
        if (!tk[i] || tk[i].t !== ')') throw new Error('bracket');
        i++;
        return e;
      }
      throw new Error('token');
    }
    try {
      const e = expr();
      return i === tk.length ? e : null;
    } catch { return null; }
  }

  /** "left = right" as two trees, or null. */
  function parseRule(src) {
    const parts = String(src).split('=');
    if (parts.length !== 2) return null;
    const l = parse(parts[0]), r = parse(parts[1]);
    return l && r ? { l, r } : null;
  }

  function lettersOf(e, out = new Set()) {
    if (!e) return out;
    if (e.op === 'var') out.add(e.v);
    lettersOf(e.a, out); lettersOf(e.b, out);
    return out;
  }

  /** Exact value at env (whole numbers for the letters). A root has no exact value here: it throws. */
  function exact(e, env) {
    switch (e.op) {
      case 'num': return L.parseNumber(e.v);
      case 'half': return Q(1, 2);
      case 'var':
        if (!(e.v in env)) throw new Error('letter ' + e.v);
        return Q(env[e.v]);
      case 'neg': return L.neg(exact(e.a, env));
      case '+': return L.add(exact(e.a, env), exact(e.b, env));
      case '-': return L.sub(exact(e.a, env), exact(e.b, env));
      case '*': return L.mul(exact(e.a, env), exact(e.b, env));
      case '/': return L.div(exact(e.a, env), exact(e.b, env));
      case '^': { let r = Q(1); const a = exact(e.a, env); for (let j = 0; j < e.k; j++) r = L.mul(r, a); return r; }
      default: throw new Error('no exact ' + e.op);
    }
  }
  /** Float value, for options with a root in them (only to tell options apart, never to judge her). */
  function approx(e, env) {
    switch (e.op) {
      case 'sqrt': return Math.sqrt(approx(e.a, env));
      case 'neg': return -approx(e.a, env);
      case '+': return approx(e.a, env) + approx(e.b, env);
      case '-': return approx(e.a, env) - approx(e.b, env);
      case '*': return approx(e.a, env) * approx(e.b, env);
      case '/': return approx(e.a, env) / approx(e.b, env);
      case '^': return approx(e.a, env) ** e.k;
      default: return L.num(exact(e, env));
    }
  }
  const tryExact = (e, env) => { try { return exact(e, env); } catch { return null; } };

  /** The straight line a rule gives at env: { co: {x, y}, k }, or null when it is not one. */
  function lineAt(rule, env) {
    try {
      const F = (x, y) => { const v = { ...env, x, y }; return L.sub(exact(rule.l, v), exact(rule.r, v)); };
      const c0 = F(0, 0), cx = L.sub(F(1, 0), c0), cy = L.sub(F(0, 1), c0);
      for (const [x, y] of [[2, 3], [-1, 5], [4, -2], [3, 3]]) {
        if (!L.eq(F(x, y), L.add(c0, L.add(L.mul(cx, x), L.mul(cy, y))))) return null;
      }
      if (L.isZero(cx) && L.isZero(cy)) return null;
      return L.E({ x: cx, y: cy }, L.neg(c0));
    } catch { return null; }
  }

  /* ---------- the test cases: the awkward ones first ---------- */

  const PQ_CASES = [[6, 10], [8, 6], [2, 6], [12, 4], [5, 5], [3, 7]].map(([p, q]) => ({ p, q }));
  for (let p = 1; p <= 9; p++) for (let q = 1; q <= 9; q++) PQ_CASES.push({ p, q });

  const AB_CASES = [
    { a: 2, b: 3, d: 6, h: 1, k: 4 }, { a: 5, b: -2, d: 10, h: -1, k: 3 }, { a: 1, b: 4, d: 8, h: 3, k: 0 },
    { a: 3, b: -5, d: 15, h: 2, k: 5 }, { a: 4, b: 1, d: -3, h: 0, k: -2 }, { a: 3, b: 3, d: 0, h: 2, k: -1 },
  ];
  for (const a of [1, 2, 4, 6]) for (const b of [-3, -1, 2, 5]) for (const [h, k] of [[-2, 1], [3, -1], [1, 2]]) AB_CASES.push({ a, b, d: a + 2 * b + 1, h, k });

  const envText = (env, keys) => keys.map((v) => v + ' = ' + n(env[v])).join(', ');

  /** Her rule (text) against the true one, case by case. The first case that breaks it is the counterexample. */
  function judgeExpr(src, truth, cases) {
    const e = parse(src), t = parse(truth);
    if (!e) return { ok: false, unread: true };
    const extra = [...lettersOf(e)].filter((v) => !(v in cases[0]));
    if (extra.length) return { ok: false, unread: true, letters: extra };
    for (const env of cases) {
      const want = exact(t, env), got = tryExact(e, env);
      if (!got || !L.eq(got, want)) return { ok: false, at: env, got, want };
    }
    return { ok: true, tried: cases.length };
  }
  function judgeLine(src, truth, cases) {
    const e = parseRule(src), t = parseRule(truth);
    if (!e) return { ok: false, unread: true };
    const extra = [...lettersOf(e.l), ...lettersOf(e.r)].filter((v) => v !== 'x' && v !== 'y' && !(v in cases[0]));
    if (extra.length) return { ok: false, unread: true, letters: extra };
    for (const env of cases) {
      const want = lineAt(t, env), got = lineAt(e, env);
      if (!got || !L.equivalent(got, want)) return { ok: false, at: env, got, want };
    }
    return { ok: true, tried: cases.length };
  }

  /* ---------- writing ---------- */

  /** "3h", "−h", "h", "−2k" — a whole coefficient in front of a letter. */
  const coef = (k, v) => (k === 1 ? v : k === -1 ? MINUS + v : n(k) + v);
  /** a sum of whole-number terms [[k, letter or '']], signs between them: "3h − 2k", "2x + 5y". */
  function sum(terms) {
    let out = '';
    for (const [k, v] of terms) {
      if (!k) continue;
      const t = v ? coef(Math.abs(k), v) : String(Math.abs(k));
      out += out ? (k < 0 ? ' ' + MINUS + ' ' : ' + ') + t : (k < 0 ? MINUS : '') + t;
    }
    return out || '0';
  }
  /** A line in general form: whole numbers, x positive (y positive when there is no x). */
  function lineText(e) {
    const s = L.normal(e);
    return sum([[s.co.x.n, 'x'], [s.co.y.n, 'y']]) + ' = ' + n(s.k.n);
  }
  const line = (a, b, k) => L.E({ x: a, y: b }, k);

  /* ================= investigation 1: triangles on the axes ================= */

  const tri = ({ p, q }) => ({
    M: { x: Q(p, 2), y: Q(q, 2) },
    AB2: p * p + q * q,
    OM2: Q(p * p + q * q, 4),
    mAB: Q(-q, p), mOM: Q(q, p), prod: Q(-q * q, p * p),
  });
  const surd = (N) => C.surdText(C.sqfree(N));
  /** A length whose square is the fraction S (whole for even p and q). */
  function lenText(S) {
    if (S.d === 1) return surd(S.n);
    const r = Math.round(Math.sqrt(S.d));
    return r * r === S.d ? surd(S.n) + '/' + r : surd(S.n * S.d) + '/' + S.d;     // √(1/2) = √2/2
  }

  /* ================= the explore rounds ================= */

  const EVEN = [2, 16, 2];
  const KINDS = {
    half: {
      inv: 1, vary: { p: EVEN, q: EVEN },
      cols: ['p', 'q', 'M', 'AB', 'OM'],
      cells: (c) => { const t = tri(c); return [n(c.p), n(c.q), pt(t.M), surd(t.AB2), lenText(t.OM2)]; },
      target: 'OM',
    },
    grad: {
      inv: 1, vary: { p: EVEN, q: EVEN },
      cols: ['p', 'q', 'M', 'm(AB)', 'm(OM)'],
      cells: (c) => { const t = tri(c); return [n(c.p), n(c.q), pt(t.M), L.qText(t.mAB), L.qText(t.mOM)]; },
    },
    product: {
      inv: 1, vary: { p: EVEN, q: EVEN },
      cols: ['p', 'q', 'm(AB)', 'm(OM)', 'm(AB) × m(OM)'],
      cells: (c) => { const t = tri(c); return [n(c.p), n(c.q), L.qText(t.mAB), L.qText(t.mOM), L.qText(t.prod)]; },
    },
    origin: {
      inv: 2, vary: { a: [1, 6, 1], b: [-6, 6, 1], d: [-12, 12, 1] },          // b and d skip 0
      cols: ['L', 'a', 'b', 'm(L)', 'm(P)', 'P through the origin'],
      cells: (c) => [lineText(line(c.a, c.b, c.d)), n(c.a), n(c.b), L.qText(Q(-c.a, c.b)), L.qText(Q(c.b, c.a)), lineText(line(c.b, -c.a, 0))],
    },
    point: {
      inv: 2, vary: { h: [-5, 5, 1], k: [-5, 5, 1] },
      cols: ['(h, k)', 'P through (h, k)', 'constant'],
      cells: (c) => { const P = L.normal(line(c.b, -c.a, c.b * c.h - c.a * c.k)); return ['(' + n(c.h) + ', ' + n(c.k) + ')', lineText(P), n(P.k.n)]; },
    },
  };

  const inRange = (c, kind) => Object.entries(KINDS[kind].vary).every(([v, [lo, hi]]) => c[v] >= lo && c[v] <= hi) && (kind !== 'origin' || (c.b !== 0 && c.d !== 0));
  const caseKey = (c) => JSON.stringify(c);

  /** L for the point round: small a, b > 0 with no common factor, d from a grid point on it. */
  function fixedL() {
    for (;;) {
      const a = rnd(1, 5), b = rnd(1, 5);
      if (gcd(a, b) !== 1 || a === b) continue;                // a = b would make two traps the same line
      const x0 = rnd(-2, 2), y0 = rnd(-2, 2);
      return { a, b, d: a * x0 + b * y0 };
    }
  }
  function startCase(kind, fixed) {
    if (KINDS[kind].inv === 1) { const [p, q] = pick([[6, 8], [8, 6], [4, 6], [6, 4], [2, 6], [8, 4]]); return { p, q }; }
    if (kind === 'origin') { const [a, b] = pick([[2, 3], [5, 2], [1, 4], [3, 1], [4, 3]]); return { a, b, d: a * b * pick([1, 2]) }; }
    return { ...fixed, h: rnd(-3, 3), k: rnd(-3, 3) };
  }
  /** Three cases for the table the test gives, p ≠ q at least once. */
  function givenRows(kind, fixed) {
    const rows = [];
    while (rows.length < 3) {
      let c;
      if (KINDS[kind].inv === 1) c = { p: 2 * rnd(1, 8), q: 2 * rnd(1, 8) };
      else if (kind === 'origin') { const a = rnd(1, 6), b = pick([-1, 1]) * rnd(1, 6); c = { a, b, d: pick([-1, 1]) * rnd(1, 12) }; }
      else c = { ...fixed, h: rnd(-5, 5), k: rnd(-5, 5) };
      if (!rows.some((r) => caseKey(r) === caseKey(c))) rows.push(c);
    }
    if (KINDS[kind].inv === 1 && rows.every((r) => r.p === r.q)) rows[0].p = rows[0].q === 16 ? 2 : rows[0].q + 2;
    return rows;
  }

  /* ---------- the prediction for one case (and the check on a new case at stage 3) ---------- */

  const sq = (S) => S;                                   // a length is compared by its square
  function predict(kind, c) {
    const t = tri(c.p !== undefined ? c : { p: 1, q: 1 });
    const say = KINDS[kind].inv === 1 ? 'A(' + n(c.p) + ', 0), B(0, ' + n(c.q) + ')' : '';
    if (kind === 'half') {
      const half = Q((c.p + c.q) * (c.p + c.q), 4);
      return {
        id: 'predict', kind: 'sq', title: say + '. Predict OM:', truth: t.OM2, opts: options([
          { text: lenText(t.OM2), val: sq(t.OM2), ok: true, why: 'OM = ½ AB = ½ × ' + surd(t.AB2) + ' = ' + lenText(t.OM2) + '.' },
          { text: surd(t.AB2), val: Q(t.AB2), trap: 'not-halved', why: 'That is AB itself. M is half-way along AB.' },
          { text: L.qText(Q(c.p + c.q, 2)), val: half, trap: 'add-not-pythagoras', why: 'Lengths do not add like that. OM = √((p/2)² + (q/2)²).' },
          { text: lenText(Q(t.AB2, 16)), val: Q(t.AB2, 16), trap: 'quartered', why: 'Halve AB once, not twice.' },
        ], L.eq),
      };
    }
    if (kind === 'grad') {
      const which = c.p % 4 === 0 ? 'mOM' : 'mAB';             // both columns get predicted, case by case
      const right = t[which];
      return {
        id: 'predict', kind: 'num', title: say + '. Predict ' + (which === 'mAB' ? 'm(AB)' : 'm(OM)') + ':', truth: right, opts: options([
          { text: L.qText(right), val: right, ok: true, why: which === 'mAB' ? 'From A to B: y-step ' + n(c.q) + ', x-step ' + n(-c.p) + '. m(AB) = −q/p.' : 'From O to M: y-step ' + n(c.q / 2) + ', x-step ' + n(c.p / 2) + '. m(OM) = q/p.' },
          { text: L.qText(L.neg(right)), val: L.neg(right), trap: which === 'mAB' ? 'lost-minus' : 'sign-of-AB', why: which === 'mAB' ? 'AB goes down from left to right. Its gradient is negative.' : 'OM goes up from left to right. Its gradient is positive.' },
          { text: L.qText(Q(right.n < 0 ? -c.p : c.p, c.q)), val: Q(right.n < 0 ? -c.p : c.p, c.q), trap: 'upside-down', why: 'Gradient = y-step ÷ x-step. q is the y-step.' },
          { text: L.qText(L.div(right, 2)), val: L.div(right, 2), trap: 'halved-gradient', why: 'Halving both steps does not change the gradient.' },
        ], L.eq),
      };
    }
    if (kind === 'product') {
      return {
        id: 'predict', kind: 'num', title: say + '. Predict m(AB) × m(OM):', truth: t.prod, opts: options([
          { text: L.qText(t.prod), val: t.prod, ok: true, why: L.qText(t.mAB) + ' × ' + L.qText(t.mOM) + ' = ' + L.qText(t.prod) + '.' },
          { text: MINUS + '1', val: Q(-1), trap: 'always-minus-one', why: 'Only perpendicular lines multiply to −1. Work it out: ' + L.qText(t.mAB) + ' × ' + L.qText(t.mOM) + '.' },
          { text: L.qText(L.neg(t.prod)), val: L.neg(t.prod), trap: 'lost-minus', why: 'A negative times a positive is negative.' },
          { text: L.qText(Q(-c.p * c.p, c.q * c.q)), val: Q(-c.p * c.p, c.q * c.q), trap: 'upside-down', why: 'm(AB) = −q/p. q goes on top.' },
          { text: '0', val: Q(0), trap: 'added', why: 'The rule multiplies the gradients. Adding them gives 0.' },
        ], L.eq),
      };
    }
    if (kind === 'origin') {
      const Lt = lineText(line(c.a, c.b, c.d));
      return {
        id: 'predict', kind: 'line', title: 'L: ' + Lt + '. Predict P through the origin:', truth: line(c.b, -c.a, 0), opts: options([
          { text: lineText(line(c.b, -c.a, 0)), val: line(c.b, -c.a, 0), ok: true, why: 'm(L) = ' + L.qText(Q(-c.a, c.b)) + ', so m(P) = ' + L.qText(Q(c.b, c.a)) + '.' },
          { text: lineText(line(c.b, c.a, 0)), val: line(c.b, c.a, 0), trap: 'swap-no-flip', why: 'Swapping a and b is not enough. Change one sign too.' },
          { text: lineText(line(c.a, c.b, 0)), val: line(c.a, c.b, 0), trap: 'parallel', why: 'Those are L\'s own numbers: that line is parallel to L.' },
          { text: lineText(line(c.a, -c.b, 0)), val: line(c.a, -c.b, 0), trap: 'flip-only', why: 'Changing a sign is not enough. Swap a and b too.' },
          { text: lineText(line(c.b, -c.a, c.d)), val: line(c.b, -c.a, c.d), trap: 'carry-d', why: 'Through the origin: x = 0, y = 0 gives 0, so the number is 0, not d.' },
        ], L.equivalent),
      };
    }
    // point
    const P = line(c.b, -c.a, c.b * c.h - c.a * c.k);
    return {
      id: 'predict', kind: 'line', title: 'P through (' + n(c.h) + ', ' + n(c.k) + '). Predict P:', truth: P, opts: options([
        { text: lineText(P), val: P, ok: true, why: 'Same left side as before. Put (' + n(c.h) + ', ' + n(c.k) + ') into it: ' + n(c.b * c.h - c.a * c.k) + '.' },
        { text: lineText(line(c.b, -c.a, c.d)), val: line(c.b, -c.a, c.d), trap: 'carry-d', why: 'd belongs to L. P\'s number comes from the point.' },
        { text: lineText(line(c.b, -c.a, c.b * c.k - c.a * c.h)), val: line(c.b, -c.a, c.b * c.k - c.a * c.h), trap: 'h-k-swapped', why: 'x = ' + n(c.h) + ' goes with the x-term, y = ' + n(c.k) + ' with the y-term.' },
        { text: lineText(line(c.a, c.b, c.a * c.h + c.b * c.k)), val: line(c.a, c.b, c.a * c.h + c.b * c.k), trap: 'parallel', why: 'That one has L\'s numbers: it is parallel to L, not perpendicular.' },
        { text: lineText(line(c.b, c.a, c.b * c.h + c.a * c.k)), val: line(c.b, c.a, c.b * c.h + c.a * c.k), trap: 'swap-no-flip', why: 'Swapping a and b is not enough. Change one sign too.' },
      ], L.equivalent),
    };
  }

  /* ---------- noticing (words) ---------- */

  const tag = (text, val, more) => ({ text, val, ...more });
  function notice(kind, fixed) {
    if (kind === 'half') {
      return { id: 'notice', kind: 'tag', title: 'What do you notice about OM and AB?', truth: 'half', opts: shuffle([
        tag('OM is half of AB', 'half', { ok: true, why: 'Yes. Every row: OM = ½ AB.' }),
        tag('OM is the same as AB', 'same', { trap: 'same-length', why: 'Look at the numbers again: OM is smaller.' }),
        tag('OM is AB − 2', 'minus-two', { trap: 'difference', why: 'Check a bigger triangle: the gap grows. It is half, not minus 2.' }),
        tag('OM is half of p + q', 'half-sum', { trap: 'add-not-pythagoras', why: 'Test it on one row: ½(p + q) is not OM.' }),
      ]) };
    }
    if (kind === 'grad') {
      return { id: 'notice', kind: 'tag', title: 'What do you notice about m(AB) and m(OM)?', truth: 'opposite', opts: shuffle([
        tag('Same size, opposite sign', 'opposite', { ok: true, why: 'Yes. m(AB) = −q/p and m(OM) = q/p.' }),
        tag('They are the same', 'same', { trap: 'same-gradient', why: 'Look at the signs: one is negative.' }),
        tag('One is the other flipped (upside down)', 'flipped', { trap: 'flipped', why: 'Both have q on top. Only the sign changes.' }),
        tag('They multiply to −1', 'minus-one', { trap: 'always-minus-one', why: 'Multiply one row: −q²/p², not −1 (unless p = q).' }),
      ]) };
    }
    if (kind === 'product') {
      return { id: 'notice', kind: 'tag', title: 'When is m(AB) × m(OM) = −1?', truth: 'p=q', opts: shuffle([
        tag('Only when p = q', 'p=q', { ok: true, why: 'Yes. −q²/p² = −1 only when q² = p².' }),
        tag('Always', 'always', { trap: 'always-minus-one', why: 'Look at your table: most rows are not −1.' }),
        tag('When p and q are even', 'even', { trap: 'when-even', why: 'Your table has even p and q that are not −1.' }),
        tag('Never', 'never', { trap: 'said-never', why: 'Try p = q, for example p = 4, q = 4: −16/16 = −1.' }),
      ]) };
    }
    if (kind === 'origin') {
      return { id: 'notice', kind: 'tag', title: 'How do you get P from L?', truth: 'swap-flip', opts: shuffle([
        tag('Swap a and b, then change one sign. d goes, P has 0.', 'swap-flip', { ok: true, why: 'Yes. ax + by = d gives bx − ay = 0.' }),
        tag('Swap a and b', 'swap', { trap: 'swap-no-flip', why: 'Swapped alone, the gradients multiply to +1, not −1.' }),
        tag('Keep a and b, put 0 for d', 'keep', { trap: 'parallel', why: 'Same a and b means the same gradient: parallel.' }),
        tag('Change both signs', 'both', { trap: 'both-flip', why: '−ax − by = 0 is the same line as ax + by = 0: parallel.' }),
      ]) };
    }
    return { id: 'notice', kind: 'tag', title: 'Where does the constant of P come from?', truth: 'left-side', opts: shuffle([
      tag('Put (h, k) into the left side of P: ' + sum([[fixed.b, 'h'], [-fixed.a, 'k']]), 'left-side', { ok: true, why: 'Yes. (h, k) is on P, so it fits P\'s left side.' }),
      tag('It is d, the number of L', 'd', { trap: 'carry-d', why: 'Change d in L: P stays the same. The point decides.' }),
      tag('Put (h, k) into the left side of L', 'L-side', { trap: 'L-side', why: 'P has its own left side: ' + sum([[fixed.b, 'x'], [-fixed.a, 'y']]) + '.' }),
      tag('It is h + k', 'h+k', { trap: 'add-hk', why: 'Test one row: h + k is not the constant.' }),
    ]) };
  }

  /* ---------- the rule with letters ---------- */

  const exprOpt = (text, more) => ({ text, val: text, ...more });
  /** Options with letters are told apart by value on the test cases, not by how they are written. */
  function sameExprOn(cases) {
    return (u, v) => {
      const a = parse(u), b = parse(v);
      return cases.slice(0, 12).every((env) => Math.abs(approx(a, env) - approx(b, env)) < 1e-9);
    };
  }
  function sameRuleOn(cases) {
    return (u, v) => cases.slice(0, 12).every((env) => {
      const a = lineAt(parseRule(u), env), b = lineAt(parseRule(v), env);
      return a && b && L.equivalent(a, b);
    });
  }

  /** The letters question. `typed` says what she types at stage 3 and how it is judged. */
  function letters(kind, fixed, which) {
    if (kind === 'half') {
      return { id: 'rule', kind: 'expr', title: 'Write rule 1 with p and q. OM = ?', truth: '½√(p² + q²)', opts: options([
        exprOpt('½√(p² + q²)', { ok: true, why: 'AB = √(p² + q²), and OM is half of it.' }),
        exprOpt('√(p² + q²)', { trap: 'not-halved', why: 'That is AB. OM is half of AB.' }),
        exprOpt('½(p + q)', { trap: 'add-not-pythagoras', why: 'Lengths need Pythagoras: squares, then the root.' }),
        exprOpt('½(p² + q²)', { trap: 'forgot-root', why: 'p² + q² is AB squared. Take the root.' }),
      ], sameExprOn(PQ_CASES)) };
    }
    if (kind === 'grad') {
      const ab = which === 'mAB';
      const truth = ab ? '−q/p' : 'q/p';
      return {
        id: 'rule', kind: 'expr', title: 'Write it with p and q. ' + (ab ? 'm(AB)' : 'm(OM)') + ' = ?', truth,
        typed: { label: ab ? 'm(AB) =' : 'm(OM) =', keys: ['p', 'q'], truth, judge: 'expr' },
        opts: options([
          exprOpt(truth, { ok: true, why: ab ? 'From A(p, 0) to B(0, q): y-step q, x-step −p.' : 'From O to M(p/2, q/2): y-step q/2 over x-step p/2 = q/p.' }),
          exprOpt(ab ? 'q/p' : '−q/p', { trap: ab ? 'lost-minus' : 'sign-of-AB', why: ab ? 'AB goes down: its gradient is negative.' : 'OM goes up: its gradient is positive.' }),
          exprOpt(ab ? '−p/q' : 'p/q', { trap: 'upside-down', why: 'y-step on top: q over p.' }),
          exprOpt(ab ? '−q/2p' : 'q/2p', { trap: 'halved-gradient', why: 'Halving both steps does not change the gradient.' }),
        ], sameExprOn(PQ_CASES)),
      };
    }
    if (kind === 'product') {
      const truth = '−q²/p²';
      return {
        id: 'rule', kind: 'expr', title: 'Rule 2 with p and q: m(AB) × m(OM) = ?', truth,
        typed: { label: 'm(AB) × m(OM) =', keys: ['p', 'q'], truth, judge: 'expr' },
        opts: options([
          exprOpt(truth, { ok: true, why: '(−q/p) × (q/p) = −q²/p².' }),
          exprOpt('−1', { trap: 'always-minus-one', why: 'Your table has rows that are not −1.' }),
          exprOpt('q²/p²', { trap: 'lost-minus', why: 'Negative times positive is negative.' }),
          exprOpt('−p²/q²', { trap: 'upside-down', why: 'q is on top in both gradients.' }),
          exprOpt('−q/p', { trap: 'forgot-square', why: 'q times q is q². p times p is p².' }),
        ], sameExprOn(PQ_CASES)),
      };
    }
    if (kind === 'origin') {
      const truth = 'bx − ay = 0';
      return {
        id: 'rule', kind: 'rule', title: 'Rule 1 with a and b. P through the origin:', truth,
        typed: { label: 'P:', keys: ['a', 'b', 'x', 'y'], truth, judge: 'line' },
        opts: options([
          exprOpt(truth, { ok: true, why: 'm(L) = −a/b, m(P) = b/a: y = (b/a)x, so ay = bx, bx − ay = 0.' }),
          exprOpt('bx + ay = 0', { trap: 'swap-no-flip', why: 'Its gradient is −b/a. Times −a/b that is +1, not −1.' }),
          exprOpt('ax + by = 0', { trap: 'parallel', why: 'Same a and b as L: parallel, not perpendicular.' }),
          exprOpt('bx − ay = d', { trap: 'carry-d', why: 'Through the origin: x = 0, y = 0 gives 0, not d.' }),
        ], sameRuleOn(AB_CASES)),
      };
    }
    // point: first this L's constant, then the rule for every L
    if (which === 'constant') {
      const { a, b, d } = fixed;
      return { id: 'constant', kind: 'expr', title: 'For this L, the constant with h and k = ?', truth: sum([[b, 'h'], [-a, 'k']]), opts: options([
        exprOpt(sum([[b, 'h'], [-a, 'k']]), { ok: true, why: 'P is ' + sum([[b, 'x'], [-a, 'y']]) + ' = …. Put x = h, y = k.' }),
        exprOpt(sum([[b, 'k'], [-a, 'h']]), { trap: 'h-k-swapped', why: 'h is the x of the point. It goes with the x-term.' }),
        exprOpt(sum([[a, 'h'], [b, 'k']]), { trap: 'L-side', why: 'That is L\'s left side. Use P\'s: ' + sum([[b, 'x'], [-a, 'y']]) + '.' }),
        exprOpt(sum([[d, '']]), { trap: 'carry-d', why: 'd belongs to L. The constant changes with the point.' }),
      ], sameExprOn(AB_CASES)) };
    }
    const truth = 'bx − ay = bh − ak';
    return {
      id: 'rule', kind: 'rule', title: 'Rule 2 with a, b, h and k. P through (h, k):', truth,
      typed: { label: 'P:', keys: ['a', 'b', 'h', 'k', 'x', 'y'], truth, judge: 'line' },
      opts: options([
        exprOpt(truth, { ok: true, why: 'Left side bx − ay as before. Put (h, k) in for the constant.' }),
        exprOpt('bx − ay = bk − ah', { trap: 'h-k-swapped', why: 'h goes with x, k goes with y.' }),
        exprOpt('bx − ay = d', { trap: 'carry-d', why: 'd belongs to L. The point decides P\'s constant.' }),
        exprOpt('ax + by = ah + bk', { trap: 'parallel', why: 'L\'s own a and b: parallel to L.' }),
      ], sameRuleOn(AB_CASES)),
    };
  }

  /** Test her typed rule. Returns { ok, say } in words for her. */
  function judge(round, text) {
    const ty = round.typed;
    const cases = KINDS[round.kind].inv === 1 ? PQ_CASES : AB_CASES;
    const res = ty.judge === 'line' ? judgeLine(text, ty.truth, cases) : judgeExpr(text, ty.truth, cases);
    if (res.ok) return { ok: true, res, say: 'Tested on ' + res.tried + ' cases: it held every time. (Cases are not proof. The why-level shows why it must hold.)' };
    if (res.unread) return { ok: false, res, unread: true, say: res.letters ? 'Use only the letters ' + ty.keys.join(', ') + '.' : 'Write it like ' + (ty.judge === 'line' ? 'bx + ay = 0' : '−p/q') + '.' };
    const keys = ty.judge === 'line' ? ty.keys.filter((v) => v !== 'x' && v !== 'y') : ty.keys;
    const at = 'Test it: ' + envText(res.at, keys) + '. ';
    if (ty.judge === 'line') {
      return { ok: false, res, say: at + (res.got ? 'Your rule gives ' + lineText(res.got) : 'Your rule gives no straight line') + ', but P is ' + lineText(res.want) + '.' };
    }
    return { ok: false, res, say: at + 'Your rule gives ' + (res.got ? L.qText(res.got) : 'nothing') + ', but it should be ' + L.qText(res.want) + '.' };
  }

  /** The case she checks her rule on at stage 3 (the test's "verify on triangle 10"). */
  function verifyCase(kind, rows, fixed) {
    for (;;) {
      let c;
      if (KINDS[kind].inv === 1) c = pick([{ p: 10, q: 24 }, { p: 24, q: 10 }, { p: 30, q: 40 }, { p: 16, q: 12 }, { p: 20, q: 48 }]);
      else if (kind === 'origin') c = pick([{ a: 4, b: -3, d: 12 }, { a: 3, b: -5, d: 15 }, { a: 7, b: 4, d: 28 }, { a: 5, b: -2, d: 10 }]);
      else c = { ...fixed, h: rnd(-5, 5), k: rnd(-5, 5) };
      if (!rows.some((r) => caseKey(r) === caseKey(c))) return c;
    }
  }

  function explore(kind, stage = 1) {
    const K = KINDS[kind];
    const fixed = kind === 'point' ? fixedL() : null;
    const which = kind === 'grad' ? pick(['mAB', 'mOM']) : kind === 'point' ? 'rule' : null;
    const r = { kind, stage, inv: K.inv, fixed, which, cols: K.cols, vary: K.vary };
    if (stage < 3) {
      r.start = startCase(kind, fixed);
      r.need = 3;                                          // rows in the table before the rule
    } else {
      r.rows = givenRows(kind, fixed);
      r.verify = verifyCase(kind, r.rows, fixed);
    }
    r.qs = [];
    if (stage < 3) r.qs.push(notice(kind, fixed));
    if (kind === 'point' && stage < 3) r.qs.push(letters(kind, fixed, 'constant'));
    const rule = letters(kind, fixed, which);
    r.qs.push(rule);
    if (rule.typed) r.typed = rule.typed;
    if (stage === 3) r.qs.push({ ...predict(kind, r.verify), id: 'verify', title: 'Use your rule. ' + predict(kind, r.verify).title.replace('Predict', 'Find') });
    // the setting in words, and its short form for the big line
    r.statement = K.inv === 1
      ? 'O is the origin, A(p, 0), B(0, q), M is the midpoint of AB.'
      : kind === 'origin' ? 'L: ax + by = d. P is perpendicular to L and goes through the origin.'
        : 'P is perpendicular to L and goes through (h, k).';
    r.short = K.inv === 1 ? 'A(p, 0), B(0, q)' : kind === 'origin' ? 'L: ax + by = d' : 'L: ' + lineText(line(fixed.a, fixed.b, fixed.d));
    return r;
  }

  /* ================= why: the faded worked proof ================= */

  function whyOAB(stage) {
    const [p, q] = pick([[6, 8], [8, 6], [12, 16], [16, 12], [10, 24]]);   // whole lengths for the number example
    const N = p * p + q * q;
    const lines = [
      { id: 'given', text: 'A = (p, 0), B = (0, q)', ex: 'A = (' + p + ', 0), B = (0, ' + q + ')', because: 'Any triangle on the axes: p and q stand for any numbers.' },
      { id: 'M', kind: 'pair', text: 'M = (p/2, q/2)', ex: 'M = (' + p / 2 + ', ' + q / 2 + ')', because: 'Midpoint: half-way across, half-way up.', opts: [
        exprOpt('(p/2, q/2)', { ok: true, why: 'Half of p across, half of q up.' }),
        exprOpt('(q/2, p/2)', { trap: 'midpoint-swapped', why: 'p is across (x), q is up (y). Keep the order.' }),
        exprOpt('(p, q)', { trap: 'not-halved', why: 'The midpoint is half-way: halve both.' }),
      ] },
      { id: 'OM2', kind: 'expr', text: 'OM² = (p/2)² + (q/2)²', ex: 'OM² = ' + p / 2 + '² + ' + q / 2 + '²', because: 'Pythagoras from O to M: x-step p/2, y-step q/2.', opts: [
        exprOpt('(p/2)² + (q/2)²', { ok: true, why: 'x-step squared plus y-step squared.' }),
        exprOpt('(p/2 + q/2)²', { trap: 'square-of-sum', why: 'Square each step on its own, then add.' }),
        exprOpt('p/2 + q/2', { trap: 'added-legs', why: 'Pythagoras needs the squares.' }),
      ] },
      { id: 'OM2b', kind: 'expr', text: 'OM² = (p² + q²)/4', ex: 'OM² = ' + N + '/4 = ' + N / 4, because: '(p/2)² = p²/4: square the top and the bottom.', opts: [
        exprOpt('(p² + q²)/4', { ok: true, why: '(p/2)² = p²/4 and (q/2)² = q²/4.' }),
        exprOpt('(p² + q²)/2', { trap: 'square-half', why: 'Square the 2 as well: 2² = 4.' }),
        exprOpt('p² + q²', { trap: 'lost-quarter', why: 'The /4 cannot vanish.' }),
      ] },
      { id: 'OM', kind: 'expr', text: 'OM = √(p² + q²)/2', ex: 'OM = √' + N + '/2 = ' + Math.sqrt(N) / 2, because: 'Root of the top, root of the bottom: √4 = 2.', opts: [
        exprOpt('√(p² + q²)/2', { ok: true, why: '√4 = 2.' }),
        exprOpt('√(p² + q²)/4', { trap: 'root-of-4', why: 'Take the root of the 4 too: √4 = 2.' }),
        exprOpt('(p + q)/2', { trap: 'root-of-sum', why: '√(p² + q²) is not p + q. Try p = 6, q = 8: √100 = 10, not 14.' }),
      ] },
      { id: 'AB', kind: 'expr', text: 'AB = √(p² + q²)', ex: 'AB = √' + N + ' = ' + Math.sqrt(N), because: 'Pythagoras on OAB: the legs are p and q.', opts: [
        exprOpt('√(p² + q²)', { ok: true, why: 'Legs p and q.' }),
        exprOpt('p + q', { trap: 'added-legs', why: 'Pythagoras: square, add, then the root.' }),
        exprOpt('p² + q²', { trap: 'forgot-root', why: 'That is AB². Take the root.' }),
      ] },
      { id: 'so', text: 'So OM = ½ AB', ex: Math.sqrt(N) / 2 + ' = ½ × ' + Math.sqrt(N) + ' ✓', because: 'OM is √(p² + q²)/2, which is half of √(p² + q²).' },
    ];
    return finishWhy('oab', stage, lines, 'every triangle');
  }

  function whyPerp(stage) {
    let a, b, h, k;
    do { a = rnd(1, 5); b = rnd(1, 5); h = rnd(-3, 3); k = rnd(-3, 3); } while (a === b || gcd(a, b) !== 1);
    const mP = Q(b, a), c = L.sub(Q(k), L.mul(mP, h));
    const lines = [
      { id: 'given', text: 'L: ax + by = d, P through (h, k)', ex: 'L: ' + sum([[a, 'x'], [b, 'y']]) + ' = d, P through (' + n(h) + ', ' + n(k) + ')', because: 'a, b, h and k stand for any numbers (a and b not 0).' },
      { id: 'mL', kind: 'expr', text: 'm(L) = −a/b', ex: 'm(L) = ' + L.qText(Q(-a, b)), because: 'by = −ax + d, so y = −(a/b)x + d/b.', opts: [
        exprOpt('−a/b', { ok: true, why: 'Get y on its own: y = −(a/b)x + d/b.' }),
        exprOpt('a/b', { trap: 'lost-minus', why: 'ax goes to the other side: it becomes −ax.' }),
        exprOpt('−b/a', { trap: 'upside-down', why: 'Divide by b, the number in front of y: −a/b.' }),
      ] },
      { id: 'mP', kind: 'expr', text: 'm(P) = b/a', ex: 'm(P) = ' + L.qText(mP), because: 'Perpendicular: flip it, change the sign.', opts: [
        exprOpt('b/a', { ok: true, why: 'Flip −a/b to −b/a, change the sign: b/a.' }),
        exprOpt('−b/a', { trap: 'no-sign-change', why: 'Flip AND change the sign.' }),
        exprOpt('a/b', { trap: 'not-flipped', why: 'Change the sign AND flip it.' }),
      ] },
      { id: 'c', kind: 'expr', text: 'c = k − (b/a)h', ex: 'c = ' + n(k) + ' − ' + L.qText(mP) + ' × ' + (h < 0 ? '(' + n(h) + ')' : n(h)) + ' = ' + L.qText(c), because: 'Put (h, k) into y = (b/a)x + c.', opts: [
        exprOpt('k − (b/a)h', { ok: true, why: 'k = (b/a)h + c, so c = k − (b/a)h.' }),
        exprOpt('k + (b/a)h', { trap: 'c-sign', why: 'Take (b/a)h away from both sides: minus.' }),
        exprOpt('h − (b/a)k', { trap: 'h-k-swapped', why: 'x = h and y = k: k is on the y side.' }),
      ] },
      { id: 'line', text: 'y = (b/a)x + k − (b/a)h', ex: 'y = ' + L.qText(mP) + 'x ' + (L.sign(c) < 0 ? MINUS + ' ' + L.qText(L.abs(c)) : '+ ' + L.qText(c)), because: 'm(P) and c into y = mx + c.' },
      { id: 'times', kind: 'rule', text: 'ay = bx + ak − bh', ex: sum([[a, 'y']]) + ' = ' + sum([[b, 'x'], [a * k - b * h, '']]), because: 'Multiply every term by a.', opts: [
        exprOpt('ay = bx + ak − bh', { ok: true, why: 'Every term times a.' }),
        exprOpt('ay = bx + k − bh', { trap: 'times-one-term', why: 'k gets multiplied by a too.' }),
        exprOpt('ay = bx − ak + bh', { trap: 'c-sign', why: 'The signs stay: + ak − bh.' }),
      ] },
      { id: 'gen', kind: 'rule', text: 'bx − ay = bh − ak', ex: lineText(line(b, -a, b * h - a * k)), because: 'bx to the left, ak to the right: each changes sign.', opts: [
        exprOpt('bx − ay = bh − ak', { ok: true, why: 'ay − bx = ak − bh, then × (−1).' }),
        exprOpt('bx − ay = ak − bh', { trap: 'rearrange-sign', why: 'Moving across changes the sign of BOTH terms.' }),
        exprOpt('bx + ay = bh + ak', { trap: 'swap-no-flip', why: 'Keep the minus: −ay.' }),
      ] },
    ];
    return finishWhy('perp', stage, lines, 'every line L and every point');
  }

  /** Stage s leaves s steps for her to fill (stage 1 also shows a number example next to the letters). */
  function finishWhy(topic, stage, lines, every) {
    const gaps = shuffle(lines.filter((l) => l.opts).map((l) => l.id)).slice(0, stage);
    for (const l of lines) {
      if (!l.opts) continue;
      if (gaps.includes(l.id)) {
        const right = l.opts.find((o) => o.ok);
        l.q = { id: l.id, kind: l.kind, title: 'Next line: ' + l.text.split('=')[0].trim() + ' = ?', truth: right.val, opts: shuffle(l.opts.slice()) };
        if (l.kind === 'rule') l.q.title = 'Next line?';
      }
      delete l.opts;
    }
    const reason = {
      id: 'proof', kind: 'tag', title: 'Why does this show it for ' + every + '?', truth: 'letters', opts: shuffle([
        tag('The letters stand for any numbers, so every step works for ' + every + '.', 'letters', { ok: true, why: 'Yes. One argument with letters covers every case at once.' }),
        tag('It worked for every case in my table.', 'examples', { trap: 'examples-not-proof', why: 'Cases can show a rule, but not prove it: the next case might break it. The letters cover all of them.' }),
        tag('It looks right in the picture.', 'picture', { trap: 'picture-not-proof', why: 'A picture shows one case. The letters cover all of them.' }),
      ]),
    };
    return { topic, stage, lines, example: stage === 1, reason, qs: [...lines.filter((l) => l.q).map((l) => l.q), reason] };
  }

  /* ================= always, sometimes, never ================= */

  const CARDS = [
    { id: 'om-half', inv: 1, text: 'OM = ½ AB', verdict: 'always', why: 'M = (p/2, q/2) for every triangle, so OM = ½√(p² + q²) = ½ AB.' },
    { id: 'product-minus-one', inv: 1, text: 'm(AB) × m(OM) = −1', verdict: 'sometimes', why: 'The product is −q²/p². It is −1 only when p = q.' },
    { id: 'om-perpendicular', inv: 1, text: 'OM is perpendicular to AB', verdict: 'sometimes', why: 'Perpendicular needs a product of −1. −q²/p² = −1 only when p = q.' },
    { id: 'gradients-opposite', inv: 1, text: 'm(OM) = −m(AB)', verdict: 'always', why: 'm(AB) = −q/p and m(OM) = q/p for every p and q.' },
    { id: 'om-equals-ab', inv: 1, text: 'OM = AB', verdict: 'never', why: 'OM is always half of AB, so it is never all of it.' },
    { id: 'oab-isosceles', inv: 1, text: 'Triangle OAB is isosceles (two sides equal)', verdict: 'sometimes', why: 'OA = p and OB = q. AB is longer than both. Two sides are equal only when p = q.' },
    { id: 'oma-isosceles', inv: 1, text: 'Triangle OMA is isosceles (two sides equal)', verdict: 'always', why: 'MO = ½ AB and MA = ½ AB, so MO = MA for every triangle.' },
    { id: 'oab-equilateral', inv: 1, text: 'Triangle OAB is equilateral (all sides equal)', verdict: 'never', why: 'AB² = p² + q² is more than p², so AB is always longer than OA.' },
    { id: 'product-negative', inv: 1, text: 'm(AB) × m(OM) is negative', verdict: 'always', why: '−q²/p²: q² and p² are positive, so with the minus it is negative for every p and q.' },
    { id: 'swap-perpendicular', inv: 2, text: 'bx + ay = d is perpendicular to ax + by = d', verdict: 'never', why: 'The gradients are −b/a and −a/b. They multiply to +1, not −1.' },
    { id: 'origin-rule', inv: 2, text: 'bx − ay = 0 is perpendicular to ax + by = d', verdict: 'always', why: 'm(L) = −a/b and m(P) = b/a. They multiply to −1 for every a and b.' },
    { id: 'd-changes-p', inv: 2, text: 'Changing d changes P, the perpendicular through (h, k)', verdict: 'never', why: 'P is bx − ay = bh − ak. There is no d in it.' },
    { id: 'both-signs', inv: 2, text: '−bx − ay = 0 is perpendicular to ax + by = d', verdict: 'never', why: '−bx − ay = 0 has gradient −b/a. Times −a/b that is +1. Change ONE sign, not both.' },
  ];
  const SETUP = { 1: 'O, A(p, 0), B(0, q) with p, q > 0. M is the midpoint of AB.', 2: 'L: ax + by = d with a and b not 0.' };
  const VERDICTS = ['always', 'sometimes', 'never'];
  const WORD = { always: 'Always true', sometimes: 'Sometimes true', never: 'Never true' };

  function card(stage = 1, id) {
    const cd = id ? CARDS.find((c) => c.id === id) : pick(CARDS);
    const qs = [{
      id: 'verdict', kind: 'tag', title: cd.text, truth: cd.verdict, opts: VERDICTS.map((v) => (v === cd.verdict
        ? tag(WORD[v], v, { ok: true, why: 'Yes. ' + cd.why })
        : tag(WORD[v], v, { trap: 'said-' + v, why: cd.why }))),
    }];
    if (cd.verdict === 'sometimes') {
      qs.push({ id: 'when', kind: 'tag', title: 'When is it true?', truth: 'p=q', opts: shuffle([
        tag('Only when p = q', 'p=q', { ok: true, why: 'Yes: the isosceles right triangle.' }),
        tag('When p = 2q', 'p=2q', { trap: 'when-double', why: 'Try p = 8, q = 4: it does not hold.' }),
        tag('When p and q are even', 'even', { trap: 'when-even', why: 'Try p = 6, q = 8: both even, and it does not hold.' }),
        tag('When p is bigger than q', 'p>q', { trap: 'when-bigger', why: 'Try p = 8, q = 6: it does not hold.' }),
      ]) });
    }
    if (cd.verdict === 'always' && stage < 3) {
      qs.push({ id: 'how', kind: 'tag', title: 'How do you know it is always true?', truth: 'letters', opts: shuffle([
        tag(cd.why, 'letters', { ok: true, why: 'Yes. With letters it covers every case at once.' }),
        tag(cd.inv === 1 ? 'It worked for all the triangles I tried.' : 'It worked for all the lines I tried.', 'examples', { trap: 'examples-not-proof', why: 'Cases are not proof: the next one might break it. ' + cd.why }),
        tag('It looks right in the picture.', 'picture', { trap: 'picture-not-proof', why: 'A picture is one case. ' + cd.why }),
      ]) });
    }
    return { card: cd, setup: SETUP[cd.inv], stage, qs };
  }

  /* ================= find the mistake ================= */

  const TRIPLES = [[6, 8], [8, 6], [12, 16], [16, 12], [10, 24], [24, 10], [18, 24], [24, 18], [16, 30], [30, 16]];
  const mk = (op, args, claim, text) => ({ op, args, claim, text });

  function mistakeRound() {
    const topic = pick(['om', 'grad', 'origin']);
    const lines = [];
    let err;
    if (topic === 'om') {
      const [p, q] = pick(TRIPLES);
      err = pick(['midpoint-swapped', 'not-halved', 'square-of-sum', 'half-not-root', 'added-legs']);
      lines.push(mk('given', [p, q], null, 'A = (' + p + ', 0), B = (0, ' + q + ')'));
      const M = err === 'midpoint-swapped' ? [q / 2, p / 2] : err === 'not-halved' ? [p, q] : [p / 2, q / 2];
      lines.push(mk('mid', [p, q], M, 'M = (' + M[0] + ', ' + M[1] + ')'));
      const S = err === 'square-of-sum' ? (M[0] + M[1]) ** 2 : M[0] ** 2 + M[1] ** 2;
      lines.push(mk('om2', M, S, 'OM² = ' + (err === 'square-of-sum' ? '(' + M[0] + ' + ' + M[1] + ')²' : M[0] + '² + ' + M[1] + '²') + ' = ' + S));
      const om = err === 'half-not-root' ? S / 2 : Math.sqrt(S);
      lines.push(mk('om', [S], om, 'OM = ' + (err === 'half-not-root' ? S + ' ÷ 2 = ' + om : '√' + S + ' = ' + (Number.isInteger(om) ? om : surd(S)))));
      const ab = err === 'added-legs' ? p + q : Math.sqrt(p * p + q * q);
      lines.push(mk('ab', [p, q], ab, 'AB = ' + (err === 'added-legs' ? p + ' + ' + q : '√(' + p + '² + ' + q + '²)') + ' = ' + ab));
      return { topic, err, title: 'Show that OM = ½ AB for A(' + p + ', 0) and B(0, ' + q + ').', lines };
    }
    if (topic === 'grad') {
      let p, q;
      do { p = 2 * rnd(1, 6); q = 2 * rnd(1, 6); } while (p === q);
      err = pick(['lost-minus', 'upside-down', 'product-sign', 'added']);
      lines.push(mk('given', [p, q], null, 'A = (' + p + ', 0), B = (0, ' + q + '), M = (' + p / 2 + ', ' + q / 2 + ')'));
      const mAB = err === 'lost-minus' ? Q(q, p) : Q(-q, p);
      lines.push(mk('mAB', [p, q], mAB, 'm(AB) = ' + q + '/' + MINUS + p + ' = ' + L.qText(mAB)));
      const mOM = err === 'upside-down' ? Q(p, q) : Q(q, p);
      lines.push(mk('mOM', [p, q], mOM, 'm(OM) = ' + (err === 'upside-down' ? (p / 2) + '/' + (q / 2) : (q / 2) + '/' + (p / 2)) + ' = ' + L.qText(mOM)));
      const prod = err === 'added' ? L.add(mAB, mOM) : err === 'product-sign' ? L.neg(L.mul(mAB, mOM)) : L.mul(mAB, mOM);
      lines.push(mk('prod', [mAB, mOM], prod, 'm(AB) × m(OM) = ' + L.qText(mAB) + ' × ' + L.qText(mOM) + ' = ' + L.qText(prod)));
      return { topic, err, title: 'Find m(AB) × m(OM) for A(' + p + ', 0) and B(0, ' + q + ').', lines };
    }
    let a, b, d;
    do { a = rnd(1, 6); b = rnd(2, 6); } while (a === b || gcd(a, b) !== 1);
    d = a * b * rnd(1, 2);
    err = pick(['lost-minus', 'no-sign-change', 'not-flipped', 'x-positive-parallel']);
    lines.push(mk('given', [a, b, d], null, 'L: ' + sum([[a, 'x'], [b, 'y']]) + ' = ' + d));
    const mL = err === 'lost-minus' ? Q(a, b) : Q(-a, b);
    lines.push(mk('mL', [a, b], mL, sum([[b, 'y']]) + ' = ' + sum([[-a, 'x'], [d, '']]) + ', so m(L) = ' + L.qText(mL)));
    const mP = err === 'no-sign-change' ? L.div(1, mL) : err === 'not-flipped' ? L.neg(mL) : L.neg(L.div(1, mL));
    lines.push(mk('mP', [mL], mP, 'm(P) = ' + L.qText(mP)));
    lines.push(mk('yP', [mP], mP, 'P through the origin: y = ' + L.qText(mP) + 'x'));
    // y = (n/m)x → n x − m y = 0, x made positive
    const G = err === 'x-positive-parallel' ? [a, b] : (mP.n < 0 ? [-mP.n, mP.d] : [mP.n, -mP.d]);
    lines.push(mk('gen', [mP], G, 'P: ' + sum([[G[0], 'x'], [G[1], 'y']]) + ' = 0'));
    return { topic, err, title: 'L: ' + sum([[a, 'x'], [b, 'y']]) + ' = ' + d + '. Find P, perpendicular to L, through the origin.', lines };
  }

  /** Is this line right, given the numbers it was worked out from? */
  function lineRight(l) {
    const [u, v] = l.args;
    switch (l.op) {
      case 'given': return true;
      case 'mid': return l.claim[0] === u / 2 && l.claim[1] === v / 2;
      case 'om2': return l.claim === u * u + v * v;
      case 'om': return Math.abs(l.claim * l.claim - u) < 1e-9;
      case 'ab': return Math.abs(l.claim * l.claim - (u * u + v * v)) < 1e-9;
      case 'mAB': return L.eq(l.claim, Q(-v, u));
      case 'mOM': return L.eq(l.claim, Q(v, u));
      case 'prod': return L.eq(l.claim, L.mul(u, v));
      case 'mL': return L.eq(l.claim, Q(-u, v));
      case 'mP': return L.eq(L.mul(l.claim, u), -1);
      case 'yP': return L.eq(l.claim, u);
      case 'gen': return l.claim[0] > 0 && L.equivalent(line(l.claim[0], l.claim[1], 0), line(u.n, -u.d, 0));
      default: return false;
    }
  }

  return {
    parse, parseRule, exact, approx, lineAt, judgeExpr, judgeLine, judge, PQ_CASES, AB_CASES,
    KINDS, tri, lineText, sum, inRange, caseKey, predict, explore,
    whyOAB, whyPerp, CARDS, card, mistakeRound, lineRight,
  };
})();
