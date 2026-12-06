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
  const SMALL = [2, 8, 2];
  const KINDS = {
    half: {
      inv: 1, vary: { p: SMALL, q: SMALL },              // she predicts OM for her own cases: no square above 64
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

  const inRange = (c, kind) => Object.entries(KINDS[kind].vary).every(([v, [lo, hi]]) => c[v] >= lo && c[v] <= hi) && (kind !== 'half' || c.p * c.p + c.q * c.q <= 100) && (kind !== 'origin' || (c.b !== 0 && c.d !== 0));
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
      if (KINDS[kind].inv === 1) c = { p: 2 * rnd(1, 4), q: 2 * rnd(1, 4) };
      else if (kind === 'origin') { const a = rnd(1, 6), b = pick([-1, 1]) * rnd(1, 6); c = { a, b, d: pick([-1, 1]) * rnd(1, 12) }; }
      else c = { ...fixed, h: rnd(-5, 5), k: rnd(-5, 5) };
      if (KINDS[kind].inv === 1 && c.p * c.p + c.q * c.q > 100) continue;         // every table the test gives stays head-sized
      if (!rows.some((r) => caseKey(r) === caseKey(c))) rows.push(c);
    }
    if (KINDS[kind].inv === 1 && rows.every((r) => r.p === r.q)) rows[0].p = rows[0].q === 8 ? 2 : rows[0].q + 2;
    return rows;
  }

  /** AB for the sides p and q: short when the numbers are small, every piece when a square or the root is above 100. */
  const abWork = (p, q) => {
    const N = p * p + q * q;
    return 'AB: ' + C.pieces(p, q);
  };
  /** Rung 2 when p and q are k × 3-4-5 (or 5-12-13): the shortcut, and the last multiplication left to her. */
  const shortcutRung = (p, q, T) => (T.k === 2
    // for k = 2 the long side of the small triangle IS OM, so do not name it
    ? p + ' and ' + q + ' are 2 × ' + T.x + ' and 2 × ' + T.y + '. AB is 2 times the long side of the ' + T.x + '-' + T.y + ' triangle. OM is half.'
    : C.tripleText(p, q, T) + ' What is AB, ' + T.k + ' × ' + T.long + '? OM is half of AB.');

  /* ---------- the prediction for one case (and the check on a new case at stage 3) ---------- */

  const sq = (S) => S;                                   // a length is compared by its square
  const gradWhich = (c) => (c.p % 4 === 0 ? 'mOM' : 'mAB');          // both columns get predicted, case by case
  function predictBase(kind, c) {
    const t = tri(c.p !== undefined ? c : { p: 1, q: 1 });
    const say = KINDS[kind].inv === 1 ? 'A(' + n(c.p) + ', 0), B(0, ' + n(c.q) + ')' : '';
    if (kind === 'half') {
      const half = Q((c.p + c.q) * (c.p + c.q), 4);
      return {
        id: 'predict', kind: 'sq', title: say + '. Predict OM:', truth: t.OM2, opts: options([
          { text: lenText(t.OM2), val: sq(t.OM2), ok: true, why: abWork(c.p, c.q) + ' OM = ½ AB = ½ × ' + surd(t.AB2) + ' = ' + lenText(t.OM2) + '.' },
          { text: surd(t.AB2), val: Q(t.AB2), trap: 'not-halved', why: 'That is AB itself. M is half-way along AB.' },
          { text: L.qText(Q(c.p + c.q, 2)), val: half, trap: 'add-not-pythagoras', why: 'Lengths do not add like that. OM = √((p/2)² + (q/2)²).' },
          { text: lenText(Q(t.AB2, 16)), val: Q(t.AB2, 16), trap: 'quartered', why: 'Halve AB once, not twice.' },
        ], L.eq),
      };
    }
    if (kind === 'grad') {
      const which = gradWhich(c);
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
      tag(noticePointText(fixed), 'left-side', { ok: true, why: 'Yes. (h, k) is on P, so it fits P\'s left side.' }),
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
          exprOpt(ab ? '−q/(2p)' : 'q/(2p)', { trap: 'halved-gradient', why: 'Halving both steps does not change the gradient.' }),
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
      if (KINDS[kind].inv === 1) c = pick([{ p: 6, q: 8 }, { p: 8, q: 6 }, { p: 4, q: 6 }, { p: 6, q: 4 }, { p: 8, q: 4 }, { p: 4, q: 8 }]);   // head-sized: squares up to 64, sums up to 100
      else if (kind === 'origin') c = pick([{ a: 4, b: -3, d: 12 }, { a: 3, b: -5, d: 15 }, { a: 7, b: 4, d: 28 }, { a: 5, b: -2, d: 10 }]);
      else c = { ...fixed, h: rnd(-5, 5), k: rnd(-5, 5) };
      if (!rows.some((r) => caseKey(r) === caseKey(c))) return c;
    }
  }

  /* ================= Stuck? ladders =================
     Three rungs per question, built from the numbers of the case she is on: look (where, no answer),
     think (a question or the helper drawn, no answer), do (names the step and why, may give the
     answer). `rungsFor(c, { pic })` makes them for any case; `rungs` is the same for the sample case,
     so tools/check-coord.mjs can read them. `pulse` is a selector the app lights on the card. */

  const par = (v) => (v < 0 ? '(' + n(v) + ')' : n(v));
  const rg = (...rungs) => rungs.map(([say, pulse]) => (pulse ? { say, pulse } : { say }));
  const PIC = '.grid-svg', STEPS = '.steppers', GAP = '.proof li:last-child', OPTS = '.predict .option', CARD = '.rule-card';
  /** the header and the newest cell of table columns i, j, … */
  const col = (...is) => is.map((k) => '.rule-table th:nth-child(' + k + '), .rule-table tbody tr:last-child td:nth-child(' + k + ')').join(', ');
  const noticePointText = (fixed) => 'Put (h, k) into the left side of P: ' + sum([[fixed.b, 'h'], [-fixed.a, 'k']]);

  /** Try: she has to make her own cases. */
  function tryRungs(kind, c) {
    const K = KINDS[kind];
    const first = Object.keys(K.vary)[0];
    const what = K.inv === 1 ? 'A is p across and B is q up.' : kind === 'origin' ? 'L is ax + by = d.' : 'P goes through the point (h, k).';
    const now = K.inv === 1 ? 'p = ' + n(c.p) + ' and q = ' + n(c.q)
      : kind === 'origin' ? 'a = ' + n(c.a) + ', b = ' + n(c.b) + ' and d = ' + n(c.d) : 'h = ' + n(c.h) + ' and k = ' + n(c.k);
    return rg(
      ['Look at the picture. ' + what + ' Press + or − under it and watch it change.', STEPS],
      ['Right now ' + now + '. Change only <b>' + first + '</b>, so you can see what ' + first + ' does.', STEPS],
      ['Press + next to ' + first + '. Then press <b>Add to table</b>. Do it until the table has 3 rows.', STEPS]);
  }

  /** Predict (and, at stage 3, "use your rule" on a new case). */
  function predictRungs(kind, c, which) {
    const t = tri(c.p !== undefined ? c : { p: 1, q: 1 });
    if (kind === 'half') {
      const T = C.triple(c.p, c.q);
      return rg(
        ['M is the middle of AB. OM is the dashed line from O to M. Look at how long AB is first.', PIC],
        [T ? shortcutRung(c.p, c.q, T) : 'First find AB: the long side of a right-angled triangle with sides ' + n(c.p) + ' and ' + n(c.q) + '. Then ask: where on AB is M?'],
        [abWork(c.p, c.q) + ' M is half-way, so OM = <b>' + lenText(t.OM2) + '</b>.']);
    }
    if (kind === 'grad') {
      const ab = which === 'mAB', right = t[which];
      const up = ab ? c.q : c.q / 2, across = ab ? -c.p : c.p / 2;
      return rg(
        ['Gradient is the y-step ÷ the x-step. On the picture, go from ' + (ab ? 'A to B' : 'O to M') + ': how far up, how far across?', PIC],
        ['From ' + (ab ? 'A to B' : 'O to M') + ' you go up ' + n(up) + ' and across ' + n(across) + '. Divide the up by the across.'],
        [n(up) + ' ÷ ' + par(across) + ' = ' + L.qText(right) + '. So ' + (ab ? 'm(AB)' : 'm(OM)') + ' = <b>' + L.qText(right) + '</b>.']);
    }
    if (kind === 'product') {
      return rg(
        ['Work out each gradient first: m(AB), then m(OM). Then multiply them.', PIC],
        ['m(AB) = ' + L.qText(t.mAB) + ' and m(OM) = ' + L.qText(t.mOM) + '. Multiply the tops, multiply the bottoms. Mind the sign.'],
        [L.qText(t.mAB) + ' × ' + L.qText(t.mOM) + ' = ' + L.qText(t.prod) + '. So the answer is <b>' + L.qText(t.prod) + '</b>.']);
    }
    if (kind === 'origin') {
      const P = lineText(line(c.b, -c.a, 0));
      return rg(
        ['Look at L in the question: ' + lineText(line(c.a, c.b, c.d)) + '. P is at a right angle to L and goes through O.', PIC],
        ['m(L) = ' + L.qText(Q(-c.a, c.b)) + '. Flip it upside down and change the sign: that is m(P). Then y = m(P) × x.'],
        ['m(P) = ' + L.qText(Q(c.b, c.a)) + ', so ' + sum([[c.a, 'y']]) + ' = ' + sum([[c.b, 'x']]) + '. That is <b>' + P + '</b>.']);
    }
    const K = c.b * c.h - c.a * c.k, P = lineText(line(c.b, -c.a, K));
    return rg(
      ['P has the same left side as before. It goes through the point (' + n(c.h) + ', ' + n(c.k) + ') on the picture.', PIC],
      ['The left side of P is ' + sum([[c.b, 'x'], [-c.a, 'y']]) + '. Put x = ' + n(c.h) + ' and y = ' + n(c.k) + ' into it. What number do you get?'],
      [n(c.b) + ' × ' + par(c.h) + ' − ' + n(c.a) + ' × ' + par(c.k) + ' = ' + n(K) + '. So P is <b>' + P + '</b>.']);
  }
  /** At stage 3 the question has no picture: the first rung points at the question. */
  function verifyRungs(kind, c, which) {
    const r = predictRungs(kind, c, which);
    r[0] = { say: KINDS[kind].inv === 1 ? 'Read p and q in the question. Put them into the rule you wrote.' : 'Read the numbers in the question. Put them into the rule you wrote.' };
    return r;
  }

  /** Notice: what do the columns have in common? `c` is the newest row in her table. */
  function noticeRungs(kind, c, fixed) {
    const cells = KINDS[kind].cells(c);
    if (kind === 'half') {
      return rg(
        ['Look at the AB column and the OM column in your newest row. Compare the two numbers.', col(4, 5)],
        ['Your row has AB = ' + cells[3] + ' and OM = ' + cells[4] + '. How many times does OM fit into AB?'],
        ['<b>OM is half of AB</b>: ' + cells[4] + ' is half of ' + cells[3] + '. Check another row: it is the same.']);
    }
    if (kind === 'grad') {
      return rg(
        ['Look at the two gradient columns in your newest row. Compare the numbers first, then the signs.', col(4, 5)],
        ['Your row has m(AB) = ' + cells[3] + ' and m(OM) = ' + cells[4] + '. Are the numbers the same? Are the signs?'],
        ['<b>Same size, opposite sign</b>: ' + cells[3] + ' and ' + cells[4] + '. AB goes down, OM goes up.']);
    }
    if (kind === 'product') {
      const t = tri(c);
      return rg(
        ['Look at the last column. It is m(AB) × m(OM) in each row. Is any row −1?', col(5)],
        ['Your row gives ' + L.qText(t.prod) + '. Each answer is minus a square: ' + MINUS + '(' + L.qText(t.mOM) + ')². When is that square 1?'],
        ['<b>Only when p = q</b>. Then q ÷ p = 1, so the product is −1. Try p = 4 and q = 4.']);
    }
    if (kind === 'origin') {
      return rg(
        ['Look at the L column and the P column in the same row. Which numbers moved?', col(1, 6)],
        ['L: ' + cells[0] + '. P: ' + cells[5] + '. The ' + n(c.a) + ' and ' + n(c.b) + ' swapped. What about the signs and the right side?'],
        ['<b>Swap a and b, then change one sign. d goes, P has 0.</b> Here ' + cells[0] + ' gives ' + cells[5] + '.']);
    }
    const f = fixed || c;
    return rg(
      ['Look at the (h, k) column and the constant column. Change h or k and watch the constant.', col(1, 3)],
      ['Row ' + cells[0] + ': P is ' + cells[1] + '. The point is on P. Which numbers go into ' + sum([[f.b, 'x'], [-f.a, 'y']]) + ' to make ' + cells[2] + '?'],
      ['<b>' + noticePointText(f) + '</b>. Here ' + n(f.b) + ' × ' + par(c.h) + ' − ' + n(f.a) + ' × ' + par(c.k) + ' = ' + cells[2] + '.']);
  }

  /** The rule with letters. */
  function ruleRungs(kind, c, which, fixed, pic) {
    const t = tri(c.p !== undefined ? c : { p: 1, q: 1 });
    if (kind === 'half') {
      return rg(
        ['OM is part of AB. AB is the long side of a right-angled triangle. Which two sides does Pythagoras use?', pic ? PIC : col(4, 5)],
        ['Row p = ' + n(c.p) + ', q = ' + n(c.q) + ': ' + n(c.p) + '² + ' + n(c.q) + '² = ' + t.AB2 + ', and √' + t.AB2 + ' is AB' + '. Do the same with the letters p and q.'],
        ['AB = √(p² + q²). OM is half of AB. So OM = <b>½√(p² + q²)</b>.']);
    }
    if (kind === 'grad') {
      const ab = which === 'mAB';
      return rg(
        ['Gradient = y-step ÷ x-step. ' + (ab ? 'A is (p, 0) and B is (0, q).' : 'O is (0, 0) and M is half-way along AB.') + ' How far up? How far across?', pic ? PIC : col(ab ? 4 : 5)],
        [ab ? 'Going from A to B you go up ' + n(c.q) + ' and across ' + n(-c.p) + ' in your row. Which letters stand for these steps?'
          : 'Going from O to M you go up ' + n(c.q / 2) + ' and across ' + n(c.p / 2) + ' in your row. Which letters are half of these?'],
        [ab ? 'y-step ÷ x-step = q ÷ (−p). So m(AB) = <b>−q/p</b>.' : 'y-step ÷ x-step = (q/2) ÷ (p/2). So m(OM) = <b>q/p</b>.']);
    }
    if (kind === 'product') {
      return rg(
        ['Look at the last column. Each answer is made from the two columns before it.', col(3, 4, 5)],
        ['Row p = ' + n(c.p) + ', q = ' + n(c.q) + ': m(AB) = ' + L.qText(t.mAB) + ' and m(OM) = ' + L.qText(t.mOM) + '. Multiply the tops, then the bottoms. Which letters are they?'],
        ['(−q/p) × (q/p): top −q × q = −q², bottom p × p = p². So <b>−q²/p²</b>.']);
    }
    if (kind === 'origin') {
      const cells = KINDS.origin.cells(c);
      return rg(
        ['Look at one row. L and P use the same two numbers, but in a different order.', col(1, 6)],
        ['L: ' + cells[0] + ', so a = ' + n(c.a) + ', b = ' + n(c.b) + '. P: ' + cells[5] + '. Where did b and a go?'],
        ['P has b in front of x, −a in front of y and 0 on the right. So <b>bx − ay = 0</b>.']);
    }
    const f = fixed || c, cells = KINDS.point.cells(c);
    return rg(
      ['P keeps the same left side. Only the number on the right depends on the point.', col(2, 3)],
      ['Row ' + cells[0] + ': ' + cells[2] + ' = ' + n(f.b) + ' × ' + par(c.h) + ' − ' + n(f.a) + ' × ' + par(c.k) + '. Here ' + n(f.b) + ' is b, ' + n(f.a) + ' is a. Write it with letters.'],
      ['Left side: bx − ay. Right side: put (h, k) in, so bh − ak. So <b>bx − ay = bh − ak</b>.']);
  }
  /** "For this L, the constant with h and k". */
  function constantRungs(c) {
    const left = sum([[c.b, 'x'], [-c.a, 'y']]);
    return rg(
      ['The left side of P is ' + left + '. The point (h, k) is on P, so its numbers fit P.', col(1, 3)],
      ['Try the point (' + n(c.h) + ', ' + n(c.k) + '): ' + n(c.b) + ' × ' + par(c.h) + ' − ' + n(c.a) + ' × ' + par(c.k) + '. Which number sat where x was?'],
      ['Put h where x was and k where y was. The constant is <b>' + sum([[c.b, 'h'], [-c.a, 'k']]) + '</b>.']);
  }

  /** Give a question its ladder: rungsFor(case, { pic }) for any case, rungs for the sample case. */
  function withRungs(q, make, sample) {
    q.rungsFor = make;
    q.rungs = make(sample, { pic: true });
    return q;
  }

  /* ================= her answer drawn on the picture =================
     Every option she can pick, and every rule she can type, has a drawing: plain data (see shared/README.md,
     "Showing her answer on the grid"), built here so tools/check-coord.mjs can read it. What is drawn is what the
     words on the button SAY, worked out for the case on the picture:
       a length (OM = ...)      a segment from O along OM, as long as her number
       a gradient               the line through A (for AB) or O (for OM) with her gradient
       a line (P: ...)          the whole line she wrote
       a number or a claim      a tag: her words next to the true ones
     `q.drawFor(option, case)` draws any option, or any text she types, for any case; `option.draw` is that for the
     sample case and `q.draw` is the right one. */

  const flo = (v) => (v && typeof v === 'object' ? L.num(v) : Number(v));
  const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const O0 = { x: 0, y: 0 };
  const plain = (v) => (v.d === 1 ? n(v.n) : n(v.n) + '/' + v.d);
  /** OM's direction from O, `len` long: where her OM reaches. */
  function reach(c, len) {
    len = finite(len);
    if (len === null || len < 0) return null;
    const om = Math.hypot(c.p, c.q) / 2, M = { x: c.p / 2, y: c.q / 2 };
    return { kind: 'segment', from: O0, to: { x: M.x * len / om, y: M.y * len / om } };
  }
  /** The line through P with gradient g. */
  const slopeLine = (P, g) => (finite(g) === null ? null : { kind: 'line', through: P, dx: 1, dy: g });
  /** The line ax + by = k. */
  function eqLine(a, b, k) {
    if ([a, b, k].some((v) => finite(v) === null) || (!a && !b)) return null;
    return { kind: 'line', through: b ? { x: 0, y: k / b } : { x: k / a, y: 0 }, dx: b, dy: -a };
  }
  const eqOfE = (E) => eqLine(flo(E.co.x), flo(E.co.y), flo(E.k));
  const numOf = (text, env) => { const e = parse(text); if (!e) return null; try { return finite(approx(e, env)); } catch { return null; } };
  function lineOfText(text, env) {
    const rule = parseRule(text);
    const E = rule && lineAt(rule, env);
    return E ? eqOfE(E) : null;
  }
  const tagAt = (c) => ({ x: c.p / 2, y: c.q / 2 });
  const asText = (o) => String(o.text === undefined ? o.val : o.text).replace(/<[^>]+>/g, '');

  /** What each "notice" option claims about this case, as a length, a gradient, a line or (for a "when") words. */
  function noticeDraw(kind, o, c) {
    const AB = Math.hypot(c.p || 0, c.q || 0), A = { x: c.p, y: 0 };
    switch (kind) {
      case 'half': return reach(c, { half: AB / 2, same: AB, 'minus-two': AB - 2, 'half-sum': (c.p + c.q) / 2 }[o.val]);
      case 'grad': return slopeLine(A, { opposite: -c.q / c.p, same: c.q / c.p, flipped: c.p / c.q, 'minus-one': -c.p / c.q }[o.val]);
      case 'product': return { kind: 'tag', at: tagAt(c), text: asText(o) };
      case 'origin': return { 'swap-flip': eqLine(c.b, -c.a, 0), swap: eqLine(c.b, c.a, 0), keep: eqLine(c.a, c.b, 0), both: eqLine(-c.a, -c.b, 0) }[o.val] || null;
      default: return eqLine(c.b, -c.a, { 'left-side': c.b * c.h - c.a * c.k, d: c.d, 'L-side': c.a * c.h + c.b * c.k, 'h+k': c.h + c.k }[o.val]);
    }
  }
  /** The drawing of option o of question q, for case c (null when it cannot be drawn). */
  function drawOpt(kind, q, o, c) {
    const A = { x: c.p, y: 0 }, ab = /m\(AB\)/.test(q.title);
    switch (q.id) {
      case 'predict': case 'verify':
        if (kind === 'half') return reach(c, Math.sqrt(flo(o.val)));
        if (kind === 'grad') return slopeLine(ab ? A : O0, flo(o.val));
        if (kind === 'product') return { kind: 'tag', at: tagAt(c), text: plain(o.val) };
        return eqOfE(o.val);
      case 'notice': return noticeDraw(kind, o, c);
      case 'constant': return eqLine(c.b, -c.a, numOf(o.val, { h: c.h, k: c.k }));
      case 'rule':
        if (kind === 'half') return reach(c, numOf(o.val, c));
        if (kind === 'grad') return slopeLine(ab ? A : O0, numOf(o.val, c));
        if (kind === 'product') { const v = tryExact(parse(o.val), c); return v ? { kind: 'tag', at: tagAt(c), text: plain(v) } : null; }
        return lineOfText(o.val, c);
      default: return null;
    }
  }
  /** Give every option of q its drawing for the sample case, and the question `draw` (the right one) and `drawFor`. */
  function withDraw(kind, q, sample) {
    q.drawFor = (o, c) => drawOpt(kind, q, o, c);
    for (const o of q.opts) o.draw = q.drawFor(o, sample);
    q.draw = q.opts.find((o) => o.ok).draw;
    return q;
  }

  /** A prediction for case c, with its ladder and its drawings. */
  function predict(kind, c) {
    const q = predictBase(kind, c);
    q.rungs = predictRungs(kind, c, gradWhich(c));
    return withDraw(kind, q, c);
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
    if (stage === 3) {
      const v = predict(kind, r.verify);
      r.qs.push({ ...v, id: 'verify', title: 'Use your rule. ' + v.title.replace('Predict', 'Find'), rungs: verifyRungs(kind, r.verify, gradWhich(r.verify)) });
    }
    // the ladder of every question she meets, for the case she is on (the newest row of her table)
    const sample = stage < 3 ? r.start : r.rows[r.rows.length - 1];
    for (const q of r.qs) {
      if (q.id === 'notice') withRungs(q, (c) => noticeRungs(kind, c, fixed), sample);
      else if (q.id === 'constant') withRungs(q, (c) => constantRungs(c), sample);
      else if (q.id === 'rule') withRungs(q, (c, o = {}) => ruleRungs(kind, c, which, fixed, o.pic !== false), sample);
    }
    // her answers drawn, for the case the picture shows (her newest row; at stage 3 the check case)
    const shown = stage < 3 ? r.start : r.verify;
    for (const q of r.qs) if (q.id !== 'verify') withDraw(kind, q, shown);
    r.tryRungs = (c) => tryRungs(kind, c);
    // "How it works" for the check case: the sum in pieces, so nothing has to be done in her head
    if (stage === 3 && kind === 'half') {
      const v = r.verify, t = tri(v);
      r.explain = abWork(v.p, v.q) + ' M is half-way along AB, so OM = ½ AB = ½ × ' + surd(t.AB2) + ' = ' + lenText(t.OM2) + '.';
    }
    // the setting in words, and its short form for the big line
    r.statement = K.inv === 1
      ? 'O is the origin, A(p, 0), B(0, q), M is the midpoint of AB.'
      : kind === 'origin' ? 'L: ax + by = d. P is perpendicular to L and goes through the origin.'
        : 'P is perpendicular to L and goes through (h, k).';
    r.short = K.inv === 1 ? 'A(p, 0), B(0, q)' : kind === 'origin' ? 'L: ax + by = d' : 'L: ' + lineText(line(fixed.a, fixed.b, fixed.d));
    return r;
  }

  /* ================= guided: the two line rules as pictured steps (stages 1 and 2) =================
     Falk, 2026-12-06: "can you draw that thing on x y coord. i do not understand" — "step by step + visual".
     P through (h, k) and P through the origin are taught as a chain of one-decision steps, each with its own picture:
       1 look at L: the walk along it           2 turn it a quarter: swap the numbers, change one sign
       3 the number for one point (typed)       4 another point (typed), the lines are parallel
       5 the same with letters (h, k), then the whole rule typed
     (P through the origin has steps 1, 2, 3 with the point (0, 0), then the rule with a and b.)
     Everything is built from small whole numbers and is plain data, so tools/check-coord.mjs can rebuild every drawing from
     the words of the option. A scene is { base, solved }: specs drawn when the step starts, and when she has the right answer.
       { kind: 'line', through, dx, dy, cls, text }   { kind: 'point', at, text, cls }
       { kind: 'walk', from, to, text, cls, aid }     { kind: 'angle', at, to: [Q, R] }
     `aid` specs are the arrows that help: stage 1 only. Each question has `draw` (the right answer) and `drawFor(option)`. */

  const lineSpec = (through, A, B, cls, text) => ({ kind: 'line', through, dx: B, dy: -A, cls, text });   // Ax + By = k through a point
  const dotSpec = (at, text, cls = 'hot') => ({ kind: 'point', at, text, cls });
  const walkSpec = (from, to, text, cls) => ({ kind: 'walk', from, to, text, cls, aid: true });
  const ptText = (p) => '(' + n(p.x) + ', ' + n(p.y) + ')';
  const orWord = (v) => (v < 0 ? 'down' : 'up');
  const readNum = (s) => { const t = String(s).replace(/[−–]/g, '-').trim(); return /^-?\d+$/.test(t) ? Number(t) : null; };
  /** "3 × (−5) − 2 × 3 = −15 − 6 = −21": b × h − a × k, in pieces. */
  const calcText = (b, a, h, k) => n(b) + ' × ' + par(h) + ' ' + MINUS + ' ' + n(a) + ' × ' + par(k) + ' = ' + n(b * h) + ' ' + MINUS + ' ' + par(a * k) + ' = ' + n(b * h - a * k);

  function guided(kind) {
    const point = kind === 'point';
    let a, b, d, X0;
    for (;;) {
      a = rnd(2, 5); b = rnd(2, 5);                                      // no 1: "swap the 1 and the 4" has no 1 to see in x + 4y
      if (gcd(a, b) !== 1 || a === b) continue;
      X0 = { x: rnd(-3, 2), y: rnd(-3, 2) };
      d = a * X0.x + b * X0.y;
      if (!point && d === 0) continue;                                   // L misses the origin, so the corner has somewhere to be
      if (X0.x + b > 6 || X0.x + a > 6 || X0.y - a < -6 || X0.y + b > 6) continue;   // every arrow stays on the picture
      break;
    }
    const O = { x: 0, y: 0 }, thr = point ? X0 : O;
    const total = point ? 5 : 3;
    const Lt = lineText(line(a, b, d)), left = sum([[b, 'x'], [-a, 'y']]);
    const off = (p) => Math.abs(a * p.x + b * p.y - d);                     // how far from L, in units of L's left side
    // the table points (head-sized: coordinates within 5, every product a times-table fact) and the one with letters
    const T = [];
    if (point) {
      while (T.length < 3) {
        const p = { x: rnd(-5, 5), y: rnd(-5, 5) };
        if (off(p) < 3 || (p.x === X0.x && p.y === X0.y)) continue;
        if (T.some((t) => t.x === p.x || b * t.x - a * t.y === b * p.x - a * p.y)) continue;   // different x, so the dots tell apart; different numbers
        T.push(p);
      }
    }
    let H = null;
    if (point) {
      for (;;) {
        const p = { x: rnd(-5, 5), y: rnd(-5, 5) };
        const vals = [b * p.x - a * p.y, b * p.y - a * p.x, a * p.x + b * p.y];
        if (off(p) < 3 || p.x === p.y || p.x === 0 || new Set(vals).size < 3 || vals[0] === d) continue;
        if (T.some((t) => t.x === p.x && t.y === p.y)) continue;
        H = p; break;
      }
    }
    const Lline = { kind: 'line', through: b ? { x: 0, y: d / b } : { x: d / a, y: 0 }, dx: b, dy: -a, cls: 'plain', text: 'L' };
    const cross = point ? X0 : { x: a * d / (a * a + b * b), y: b * d / (a * a + b * b) };   // where L and P meet
    const cornerAt = (p) => ({ kind: 'angle', at: p, to: [{ x: p.x + b, y: p.y - a }, { x: p.x + a, y: p.y + b }] });
    const rowCls = ['row1', 'row2', 'row3'];
    const K = T.map((p) => b * p.x - a * p.y);
    const rowLine = (i) => lineSpec(T[i], b, -a, rowCls[i], left + ' = ' + n(K[i]));
    const R0 = (say, pulse) => (pulse ? { say, pulse } : { say });
    const steps = [];

    /* ---- step 1: look at L ---- */
    {
      const mk = (k, dir, o) => ({ text: k + ' ' + orWord(dir), val: k + ' ' + orWord(dir), draw: { kind: 'line', through: X0, dx: b, dy: dir * k }, ...o });
      const list = [
        mk(a, -1, { ok: true, why: 'Yes. L goes ' + b + ' right and ' + a + ' down. The ' + a + ' and the ' + b + ' come from ' + Lt + '.' }),
        mk(a, 1, { trap: 'up-not-down', why: 'That line goes up. L goes down when you go right. Look at the dashed line and pick again.' }),
        mk(b, -1, { trap: 'steps-swapped', why: 'You walk ' + b + ' right already, so ' + b + ' is the across. The other number, ' + a + ', is the up or down.' }),
        mk(b, 1, { trap: 'both-wrong', why: 'L goes down, and the ' + b + ' is the across. The up or down is the ' + a + '. Pick again.' }),
      ];
      const q = {
        id: 'look', kind: 'choice', opts: options(list, (u, v) => u === v),
        title: 'Step 1 of ' + total + '. Which way does L go? L is ' + Lt + '. The dot is on L. Walk ' + b + ' right along L. Then how far do you go?',
        rungs: [
          R0('Look at the picture. L is the grey line. When you walk to the right, does L go up or down?', PIC),
          R0('In ' + Lt + ', one number is across. The other is up or down. Which is which?'),
          R0('You walk ' + b + ' right, so the ' + b + ' is the across. The other number, ' + a + ', is the up or down. L goes down: <b>' + a + ' down</b>.'),
        ],
      };
      q.drawFor = (o) => o.draw; q.draw = q.opts.find((o) => o.ok).draw;
      steps.push({
        id: 'look', q,
        scene: {
          base: [Lline, dotSpec(X0, ptText(X0)), walkSpec(X0, { x: X0.x + b, y: X0.y }, b + ' right', 'xstep')],
          solved: [walkSpec({ x: X0.x + b, y: X0.y }, { x: X0.x + b, y: X0.y - a }, a + ' down', 'ystep')],
        },
      });
    }

    /* ---- step 2: turn it a quarter ---- */
    {
      const at = (A, B) => lineSpec(thr, A, B, 'seg');
      const opt = (A, B, o) => ({ text: sum([[A, 'x'], [B, 'y']]), val: sum([[A, 'x'], [B, 'y']]), draw: at(A, B), ...o });
      const list = [
        opt(b, -a, { ok: true, why: 'Yes. ' + left + ' goes ' + a + ' right and ' + b + ' up. That makes a right angle with L' + (point ? ', and it goes through the dot.' : '.') }),
        opt(b, a, { trap: 'swap-no-flip', why: 'You swapped, but you did not change a sign. Look at the dashed line: it is not at a right angle with L. Change one sign too.' }),
        opt(a, -b, { trap: 'flip-no-swap', why: 'You changed a sign, but you did not swap. Swap the ' + a + ' and the ' + b + ' too.' }),
      ];
      const q = {
        id: 'turn', kind: 'choice', opts: options(list, (u, v) => u === v),
        title: 'Step 2 of ' + total + '. Turn it a quarter. A quarter turn makes a right angle. To turn the line, swap the ' + a + ' and the ' + b + ' and change one sign. '
          + (point ? 'The new line goes through the dot. ' : 'The new line goes through the origin, O. ') + 'Which line is that?',
        rungs: [
          R0('Look at L: ' + b + ' right, ' + a + ' down. The new line must make a corner like a square with L.', PIC),
          R0('Use the same two numbers, ' + a + ' and ' + b + ', but swap their places. Then change one sign. The x part comes first.'),
          R0('Swapped, the ' + b + ' goes with x and the ' + a + ' with y. Change one sign: <b>' + left + '</b>.'),
        ],
      };
      q.drawFor = (o) => o.draw; q.draw = q.opts.find((o) => o.ok).draw;
      steps.push({
        id: 'turn', q,
        scene: {
          base: [Lline, dotSpec(thr, point ? ptText(X0) : 'O')],
          solved: [
            ...(Math.abs(cross.x) < 5.5 && Math.abs(cross.y) < 5.5 ? [cornerAt(cross)] : []),
            walkSpec(thr, { x: thr.x + a, y: thr.y }, a + ' right', 'xstep'),
            walkSpec({ x: thr.x + a, y: thr.y }, { x: thr.x + a, y: thr.y + b }, b + ' up', 'ystep'),
          ],
        },
      });
    }

    /* ---- a typed number: put a point into the left side ---- */
    const numQ = (id, title, p, rungs, said) => {
      const want = b * p.x - a * p.y;
      const traps = [
        { val: b * p.y - a * p.x, trap: 'h-k-swapped', why: 'x = ' + n(p.x) + ' goes with the ' + b + 'x. y = ' + n(p.y) + ' goes with the ' + a + 'y. Try again.' },
        { val: b * p.x + a * p.y, trap: 'sign-slip', why: 'The sign in the middle is minus: ' + left + '. Take the ' + a + ' × ' + par(p.y) + ' away.' },
      ].filter((t, i, all) => t.val !== want && all.findIndex((u) => u.val === t.val) === i);
      return {
        id, kind: 'num', title, label: left + ' =', truth: want, traps, rungs,
        read: readNum,
        check(v) {
          if (v === want) return { ok: true, why: 'Yes. ' + calcText(b, a, p.x, p.y) + '. ' + said };
          const t = traps.find((x) => x.val === v);
          return { ok: false, trap: t && t.trap, why: t ? t.why : 'Not quite. Work out ' + b + ' × ' + par(p.x) + ' first, then ' + a + ' × ' + par(p.y) + '. Then take the second away from the first.' };
        },
        drawFor: (o) => eqLine(b, -a, Number(o.val)),
        draw: eqLine(b, -a, want),
      };
    };

    if (point) {
      /* ---- step 3: the first table point ---- */
      steps.push({
        id: 'num1',
        q: numQ('num1', 'Step 3 of 5. A point is on a line when its numbers fit the equation. Table point 1 is ' + ptText(T[0]) + '. Put x = ' + n(T[0].x) + ' and y = ' + n(T[0].y) + ' into ' + left + '. What number do you get?', T[0], [
          R0('The dot on the picture is ' + ptText(T[0]) + '. The new line goes through it. So its numbers must fit the equation.', PIC),
          R0('Put x = ' + n(T[0].x) + ' and y = ' + n(T[0].y) + ' into ' + left + '. Do ' + b + ' × ' + par(T[0].x) + ' first, then ' + a + ' × ' + par(T[0].y) + '.'),
          R0(b + ' × ' + par(T[0].x) + ' = ' + n(b * T[0].x) + ' and ' + a + ' × ' + par(T[0].y) + ' = ' + n(a * T[0].y) + '. Then ' + n(b * T[0].x) + ' ' + MINUS + ' ' + par(a * T[0].y) + ' = <b>' + n(K[0]) + '</b>.'),
        ], 'So the line for row 1 is ' + left + ' = ' + n(K[0]) + '. It goes through ' + ptText(T[0]) + '.'),
        scene: { base: [Lline, dotSpec(T[0], ptText(T[0]), 'row1')], solved: [rowLine(0)] },
      });
      /* ---- step 4: other points ---- */
      steps.push({
        id: 'num2',
        q: numQ('num2', 'Step 4 of 5. Other points. The left side stays ' + left + '. Only the number changes. Row 2, ' + ptText(T[1]) + ': ' + calcText(b, a, T[1].x, T[1].y) + '. Row 3 is ' + ptText(T[2]) + '. What number do you get?', T[2], [
          R0('Same left side, ' + left + '. Only the point changes. The new dot is ' + ptText(T[2]) + '.', PIC),
          R0('Put x = ' + n(T[2].x) + ' and y = ' + n(T[2].y) + ' in. Do ' + b + ' × ' + par(T[2].x) + ' first, then ' + a + ' × ' + par(T[2].y) + '.'),
          R0(b + ' × ' + par(T[2].x) + ' = ' + n(b * T[2].x) + ' and ' + a + ' × ' + par(T[2].y) + ' = ' + n(a * T[2].y) + '. Then ' + n(b * T[2].x) + ' ' + MINUS + ' ' + par(a * T[2].y) + ' = <b>' + n(K[2]) + '</b>.'),
        ], 'The three lines are parallel: they all go the same way. Only the number changes.'),
        scene: { base: [Lline, rowLine(0), rowLine(1), dotSpec(T[0], ptText(T[0]), 'row1'), dotSpec(T[1], ptText(T[1]), 'row2'), dotSpec(T[2], ptText(T[2]), 'row3')], solved: [rowLine(2)] },
      });
      /* ---- step 5: letters ---- */
      const num = (text) => numOf(text, { h: H.x, k: H.y });
      const lo = (text, o) => ({ text, val: text, draw: eqLine(b, -a, num(text)), ...o });
      const rt = sum([[b, 'h'], [-a, 'k']]);
      const list = [
        lo(rt, { ok: true, why: 'Yes. ' + left + ' with x = h and y = k gives ' + rt + '. The line through (h, k) is ' + left + ' = ' + rt + '.' }),
        lo(sum([[b, 'k'], [-a, 'h']]), { trap: 'h-k-swapped', why: 'That puts k where x goes. x is h, so h goes with the ' + b + 'x. Write ' + b + 'h.' }),
        lo(sum([[a, 'h'], [b, 'k']]), { trap: 'L-side', why: 'That is L\'s left side, ' + sum([[a, 'x'], [b, 'y']]) + '. Use the left side of the new line, ' + left + '.' }),
      ];
      const q5 = {
        id: 'letters', kind: 'choice', opts: options(list, (u, v) => u === v),
        title: 'Step 5 of 5. Now any point, called (h, k). Its x is h and its y is k. Put them into ' + left + '. What is the number?',
        rungs: [
          R0('The point on the picture is called (h, k). Its x is h and its y is k. It is not on L.', PIC),
          R0('In ' + left + ', put h where x is and k where y is. Which letter goes with the ' + b + '?'),
          R0('x becomes h and y becomes k. So ' + left + ' becomes <b>' + rt + '</b>.'),
        ],
      };
      q5.drawFor = (o) => o.draw; q5.draw = q5.opts.find((o) => o.ok).draw;
      const truth = left + ' = ' + rt;
      steps.push({
        id: 'letters', q: q5,
        scene: { base: [Lline, dotSpec(H, '(h, k)', 'row3')], solved: [lineSpec(H, b, -a, 'seg', left + ' = ' + rt)] },
      });
      const lt = (text, o) => ({ text, val: text, draw: lineOfText(text, { h: H.x, k: H.y }), ...o });
      const qr = {
        id: 'rule', kind: 'rule', truth,
        title: 'Put it together. Write the rule for P: the line through (h, k) at a right angle with L. Use ' + left + ' and your number from step 5.',
        opts: options([
          lt(truth, { ok: true, why: 'Left side ' + left + ', right side ' + rt + '.' }),
          lt(left + ' = ' + sum([[b, 'k'], [-a, 'h']]), { trap: 'h-k-swapped', why: 'h goes with x, k goes with y.' }),
          lt(left + ' = ' + n(d), { trap: 'carry-d', why: 'The ' + n(d) + ' belongs to L. The point (h, k) decides the number.' }),
          lt(sum([[a, 'x'], [b, 'y']]) + ' = ' + sum([[a, 'h'], [b, 'k']]), { trap: 'parallel', why: 'Those are L\'s own numbers: that line goes the same way as L.' }),
        ], sameRuleOn([{ h: H.x, k: H.y }, ...AB_CASES])),
        rungs: [
          R0('The left side of P is still ' + left + '. The right side is the number you found in step 5.', PIC),
          R0('Write P, then the left side, then =, then the number with h and k. Tap the letters on the keypad.'),
          R0('The left side is ' + left + '. The right side is ' + rt + '. So P is <b>' + truth + '</b>.'),
        ],
      };
      qr.drawFor = (o) => lineOfText(o.text === undefined ? o.val : o.text, { h: H.x, k: H.y });
      qr.draw = qr.opts.find((o) => o.ok).draw;
      steps.push({ id: 'rule', q: qr, typed: { label: 'P:', keys: ['x', 'y', 'h', 'k'], truth, judge: 'line' }, scene: { base: [Lline, dotSpec(H, '(h, k)', 'row3')], solved: [] } });
    } else {
      /* ---- origin: step 3, the number is 0 ---- */
      steps.push({
        id: 'num1',
        q: numQ('num1', 'Step 3 of 3. The new line goes through the origin, O. At O, x = 0 and y = 0. Put them into ' + left + '. What number do you get?', O, [
          R0('The dot on the picture is the origin, O. Its numbers are x = 0 and y = 0.', PIC),
          R0('Put x = 0 and y = 0 into ' + left + '. Do ' + b + ' × 0 first, then ' + a + ' × 0.'),
          R0(b + ' × 0 = 0 and ' + a + ' × 0 = 0. Then 0 ' + MINUS + ' 0 = <b>0</b>.'),
        ], 'So P is ' + left + ' = 0. It goes through O.'),
        scene: { base: [Lline, dotSpec(O, 'O', 'row1')], solved: [lineSpec(O, b, -a, 'row1', left + ' = 0')] },
      });
      /* ---- origin: the rule with a and b, the same L drawn ---- */
      const c = { a, b, d, h: 0, k: 0 };
      const q = letters('origin', null, null);
      q.id = 'rule';
      q.title = 'Now with letters. L is ax + by = d. Which rule gives P, through the origin? Your numbers: L was ' + Lt + ' and P was ' + left + ' = 0.';
      q.rungs = [
        R0('Compare your two lines, letter by letter. L was ' + Lt + '. P was ' + left + ' = 0.', PIC),
        R0('In L, a = ' + a + ' and b = ' + b + '. In P, the ' + b + ' and the ' + a + ' changed places, and one sign changed.'),
        R0('P has b in front of x and −a in front of y. The right side is 0. So <b>bx − ay = 0</b>.'),
      ];
      // the words for this round: in the numbers she just used (the same explanations, without the hard words)
      const WHY0 = {
        'swap-no-flip': 'You swapped, but you did not change a sign. That line is not at a right angle with L.',
        parallel: 'That is L\'s own a and b. That line goes the same way as L.',
        'carry-d': 'P goes through the origin. At the origin x and y are 0, so the number is 0, not d.',
      };
      for (const o of q.opts) o.why = o.ok ? 'Yes. b in front of x, −a in front of y, and 0 on the right. Your numbers gave ' + left + ' = 0.' : WHY0[o.trap] || o.why;
      q.drawFor = (o) => lineOfText(o.text === undefined ? o.val : o.text, c);
      for (const o of q.opts) o.draw = q.drawFor(o);
      q.draw = q.opts.find((o) => o.ok).draw;
      steps.push({ id: 'rule', q, scene: { base: [Lline, dotSpec(O, 'O', 'row1')], solved: [lineSpec(O, b, -a, 'seg', left + ' = 0')] } });
    }

    const explain = '<ol><li>L is ' + Lt + '. From a point on L, walk ' + b + ' right and ' + a + ' down. That is the way L goes.</li>'
      + '<li>Turn it a quarter: swap the ' + a + ' and the ' + b + ' and change one sign. The new line is ' + left + '. It goes ' + a + ' right and ' + b + ' up, at a right angle with L.</li>'
      + (point
        ? '<li>Through ' + ptText(T[0]) + ': ' + calcText(b, a, T[0].x, T[0].y) + '. So ' + left + ' = ' + n(K[0]) + '.</li>'
          + '<li>Other points: the left side stays ' + left + '. Only the number changes. ' + ptText(T[1]) + ' gives ' + n(K[1]) + ' and ' + ptText(T[2]) + ' gives ' + n(K[2]) + '. The lines are parallel.</li>'
          + '<li>Any point (h, k): the number is ' + sum([[b, 'h'], [-a, 'k']]) + '. So P: ' + left + ' = ' + sum([[b, 'h'], [-a, 'k']]) + '.</li></ol>'
        : '<li>Through the origin, x = 0 and y = 0. ' + b + ' × 0 ' + MINUS + ' ' + a + ' × 0 = 0. So P is ' + left + ' = 0.</li>'
          + '<li>With letters: L is ax + by = d. Swap a and b, change one sign, and the number is 0. P: bx − ay = 0.</li></ol>');

    return {
      kind, inv: 2, a, b, d, X0, T, H, K, steps, explain, left, Lt, thr, cross,
      solution: point ? left + ' = ' + sum([[b, 'h'], [-a, 'k']]) : 'bx − ay = 0',
      short: 'L: ' + Lt,
    };
  }

  /* ================= why: the faded worked proof ================= */

  function whyOAB(stage) {
    // whole lengths for the number example: legs of 10 or less before the test stage, test-sized after it
    const [p, q] = pick([[6, 8], [8, 6]]);
    const big = true;                                       // the pieces stay even when each one is small
    const N = p * p + q * q;
    const lines = [
      { id: 'given', text: 'A = (p, 0), B = (0, q)', ex: 'A = (' + p + ', 0), B = (0, ' + q + ')', because: 'Any triangle on the axes: p and q stand for any numbers.' },
      { id: 'M', kind: 'pair', text: 'M = (p/2, q/2)', ex: 'M = (' + p / 2 + ', ' + q / 2 + ')', because: 'Midpoint: half-way across, half-way up.', rungs: rg(
        ['M is the midpoint of AB. A is p across and B is q up. Where is half-way?', GAP],
        ['For p = ' + p + ' and q = ' + q + ': half of p is ' + p / 2 + ', half of q is ' + q / 2 + '. In a point, which comes first?'],
        ['Across first, then up. Halve both: <b>(p/2, q/2)</b>.']), opts: [
        exprOpt('(p/2, q/2)', { ok: true, why: 'Half of p across, half of q up.' }),
        exprOpt('(q/2, p/2)', { trap: 'midpoint-swapped', why: 'p is across (x), q is up (y). Keep the order.' }),
        exprOpt('(p, q)', { trap: 'not-halved', why: 'The midpoint is half-way: halve both.' }),
      ] },
      { id: 'OM2', kind: 'expr', text: 'OM² = (p/2)² + (q/2)²', ex: 'OM² = ' + p / 2 + '² + ' + q / 2 + '²', because: 'Pythagoras from O to M: x-step p/2, y-step q/2.', rungs: rg(
        ['OM is the long side of a right-angled triangle, from O to M. What are its two short sides?', GAP],
        ['With M = (' + p / 2 + ', ' + q / 2 + '): OM² = ' + p / 2 + '² + ' + q / 2 + '². What are the ' + p / 2 + ' and the ' + q / 2 + ' in letters?'],
        ['Pythagoras: x-step squared plus y-step squared. So OM² = <b>(p/2)² + (q/2)²</b>.']), opts: [
        exprOpt('(p/2)² + (q/2)²', { ok: true, why: 'x-step squared plus y-step squared.' }),
        exprOpt('(p/2 + q/2)²', { trap: 'square-of-sum', why: 'Square each step on its own, then add.' }),
        exprOpt('p/2 + q/2', { trap: 'added-legs', why: 'Pythagoras needs the squares.' }),
      ] },
      { id: 'OM2b', kind: 'expr', text: 'OM² = (p² + q²)/4', ex: 'OM² = ' + N + '/4 = ' + N / 4, because: '(p/2)² = p²/4: square the top and the bottom.', rungs: rg(
        ['Look at the line above. Each bracket holds a fraction that is squared.', GAP],
        ['With numbers: (' + p + '/2)² = ' + p * p + '/4. The ' + p + ' is squared, and so is the 2. Do the same with p/2 and q/2.'],
        ['(p/2)² = p²/4 and (q/2)² = q²/4. Add them: <b>(p² + q²)/4</b>.']), opts: [
        exprOpt('(p² + q²)/4', { ok: true, why: '(p/2)² = p²/4 and (q/2)² = q²/4.' }),
        exprOpt('(p² + q²)/2', { trap: 'square-half', why: 'Square the 2 as well: 2² = 4.' }),
        exprOpt('p² + q²', { trap: 'lost-quarter', why: 'The /4 cannot vanish.' }),
      ] },
      { id: 'OM', kind: 'expr', text: 'OM = √(p² + q²)/2', ex: 'OM = √' + N + '/2 = ' + Math.sqrt(N) / 2, because: 'Root of the top, root of the bottom: √4 = 2.', rungs: rg(
        ['You need OM, not OM². Which step undoes a square?', GAP],
        ['With numbers: √(' + N + '/4) = √' + N + ' ÷ √4 = ' + Math.sqrt(N) + ' ÷ 2. Do the same with the letters: root of the top, root of the bottom.'],
        ['√4 = 2, and the top stays under the root. So OM = <b>√(p² + q²)/2</b>.']), opts: [
        exprOpt('√(p² + q²)/2', { ok: true, why: '√4 = 2.' }),
        exprOpt('√(p² + q²)/4', { trap: 'root-of-4', why: 'Take the root of the 4 too: √4 = 2.' }),
        exprOpt('(p + q)/2', { trap: 'root-of-sum', why: '√(p² + q²) is not p + q. Try p = 6, q = 8: √100 = 10, not 14.' }),
      ] },
      { id: 'AB', kind: 'expr', text: 'AB = √(p² + q²)', ex: (big ? C.pieces(p, q).replace(/\.$/, '') + '. ' : '') + 'AB = √' + N + ' = ' + Math.sqrt(N), because: 'Pythagoras on OAB: the legs are p and q.', rungs: rg(
        ['AB is the long side of triangle OAB. Which sides are the two short ones?', GAP],
        ['The short sides are OA = p and OB = q, like ' + p + ' and ' + q + '. Square both, add them, then take the root.'],
        [big ? C.pieces(p, q) + ' In letters, AB = <b>√(p² + q²)</b>.' : 'AB² = p² + q². So AB = <b>√(p² + q²)</b>.']), opts: [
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
      { id: 'mL', kind: 'expr', text: 'm(L) = −a/b', ex: 'm(L) = ' + L.qText(Q(-a, b)), because: 'by = −ax + d, so y = −(a/b)x + d/b.', rungs: rg(
        ['The gradient is the number in front of x when y is on its own. Start with L in the line above.', GAP],
        ['For L: ' + sum([[a, 'x'], [b, 'y']]) + ' = d, take away ' + n(a) + 'x from both sides, then divide by ' + n(b) + '. What is in front of x?'],
        ['by = −ax + d, so y = −(a/b)x + d/b. The gradient is <b>−a/b</b>.']), opts: [
        exprOpt('−a/b', { ok: true, why: 'Get y on its own: y = −(a/b)x + d/b.' }),
        exprOpt('a/b', { trap: 'lost-minus', why: 'ax goes to the other side: it becomes −ax.' }),
        exprOpt('−b/a', { trap: 'upside-down', why: 'Divide by b, the number in front of y: −a/b.' }),
      ] },
      { id: 'mP', kind: 'expr', text: 'm(P) = b/a', ex: 'm(P) = ' + L.qText(mP), because: 'Perpendicular: flip it, change the sign.', rungs: rg(
        ['Perpendicular lines have linked gradients. Look at m(L) in the line above.', GAP],
        ['m(L) = ' + L.qText(Q(-a, b)) + '. Turn it upside down, then change the sign. What do you get?'],
        ['−a/b upside down is −b/a. Change the sign: <b>b/a</b>.']), opts: [
        exprOpt('b/a', { ok: true, why: 'Flip −a/b to −b/a, change the sign: b/a.' }),
        exprOpt('−b/a', { trap: 'no-sign-change', why: 'Flip AND change the sign.' }),
        exprOpt('a/b', { trap: 'not-flipped', why: 'Change the sign AND flip it.' }),
      ] },
      { id: 'c', kind: 'expr', text: 'c = k − (b/a)h', ex: 'c = ' + n(k) + ' − ' + L.qText(mP) + ' × ' + (h < 0 ? '(' + n(h) + ')' : n(h)) + ' = ' + L.qText(c), because: 'Put (h, k) into y = (b/a)x + c.', rungs: rg(
        ['P goes through (h, k), so x = h and y = k must fit y = (b/a)x + c.', GAP],
        ['With m = ' + L.qText(mP) + ' and the point (' + n(h) + ', ' + n(k) + '): ' + n(k) + ' = ' + L.qText(mP) + ' × ' + par(h) + ' + c. Solve for c, then use letters.'],
        ['k = (b/a)h + c. Take (b/a)h away from both sides: c = <b>k − (b/a)h</b>.']), opts: [
        exprOpt('k − (b/a)h', { ok: true, why: 'k = (b/a)h + c, so c = k − (b/a)h.' }),
        exprOpt('k + (b/a)h', { trap: 'c-sign', why: 'Take (b/a)h away from both sides: minus.' }),
        exprOpt('h − (b/a)k', { trap: 'h-k-swapped', why: 'x = h and y = k: k is on the y side.' }),
      ] },
      { id: 'line', text: 'y = (b/a)x + k − (b/a)h', ex: 'y = ' + L.qText(mP) + 'x ' + (L.sign(c) < 0 ? MINUS + ' ' + L.qText(L.abs(c)) : '+ ' + L.qText(c)), because: 'm(P) and c into y = mx + c.' },
      { id: 'times', kind: 'rule', text: 'ay = bx + ak − bh', ex: sum([[a, 'y']]) + ' = ' + sum([[b, 'x'], [a * k - b * h, '']]), because: 'Multiply every term by a.', rungs: rg(
        ['The line above has fractions with a at the bottom. Which number clears them?', GAP],
        ['Multiply every term by a, also the ones on the right. y × a is ay. What do the other three become?'],
        ['Every term times a gives ay, bx, ak and bh. So <b>ay = bx + ak − bh</b>.']), opts: [
        exprOpt('ay = bx + ak − bh', { ok: true, why: 'Every term times a.' }),
        exprOpt('ay = bx + k − bh', { trap: 'times-one-term', why: 'k gets multiplied by a too.' }),
        exprOpt('ay = bx − ak + bh', { trap: 'c-sign', why: 'The signs stay: + ak − bh.' }),
      ] },
      { id: 'gen', kind: 'rule', text: 'bx − ay = bh − ak', ex: lineText(line(b, -a, b * h - a * k)), because: 'bx to the left, ak to the right: each changes sign.', rungs: rg(
        ['Aim: x and y terms on the left, h and k terms on the right. Look at the line above.', GAP],
        ['With numbers the line above is ' + sum([[a, 'y']]) + ' = ' + sum([[b, 'x'], [a * k - b * h, '']]) + '. The ' + n(b) + 'x goes left and the number goes right. Each changes sign.'],
        ['Move bx to the left and ak to the right. Each changes sign: <b>bx − ay = bh − ak</b>.']), opts: [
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
        l.q.rungs = l.rungs;
        if (l.kind === 'rule') l.q.title = 'Next line?';
      }
      delete l.opts;
      delete l.rungs;
    }
    const reason = {
      id: 'proof', kind: 'tag', title: 'Why does this show it for ' + every + '?', truth: 'letters', opts: shuffle([
        tag('The letters stand for any numbers, so every step works for ' + every + '.', 'letters', { ok: true, why: 'Yes. One argument with letters covers every case at once.' }),
        tag('It worked for every case in my table.', 'examples', { trap: 'examples-not-proof', why: 'Cases can show a rule, but not prove it: the next case might break it. The letters cover all of them.' }),
        tag('It looks right in the picture.', 'picture', { trap: 'picture-not-proof', why: 'A picture shows one case. The letters cover all of them.' }),
      ]),
      rungs: rg(
        ['Look at the proof. Did it use p and q as letters, or the numbers of one ' + (topic === 'oab' ? 'triangle' : 'line') + '?', '.proof'],
        ['A table shows some cases. A picture shows one. What can stand for every number at once?'],
        ['Pick: <b>The letters stand for any numbers, so every step works for ' + every + '.</b>']),
    };
    return { topic, stage, lines, example: stage === 1, reason, qs: [...lines.filter((l) => l.q).map((l) => l.q), reason] };
  }

  /* ================= always, sometimes, never ================= */

  const CARDS = [
    { id: 'om-half', inv: 1, text: 'OM = ½ AB', verdict: 'always', why: 'M = (p/2, q/2) for every triangle, so OM = ½√(p² + q²) = ½ AB.', ladder: ["Try p = 6 and q = 8. Work out AB and OM.","AB = 10 and OM = 5. Now try p = 3 and q = 4. Does OM do the same thing?","M = (p/2, q/2) for every triangle, so OM is half of AB every time. <b>Always true</b>."] },
    { id: 'product-minus-one', inv: 1, text: 'm(AB) × m(OM) = −1', verdict: 'sometimes', why: 'The product is −q²/p². It is −1 only when p = q.', ladder: ["Try p = 8 and q = 6. Work out m(AB) and m(OM), then multiply them.","−6/8 × 6/8 = −36/64 = −9/16. That is not −1. Now try p = 5 and q = 5.","p = q = 5 gives −25/25 = −1. The product is −q²/p², so it is −1 only when p = q. <b>Sometimes true</b>."] },
    { id: 'om-perpendicular', inv: 1, text: 'OM is perpendicular to AB', verdict: 'sometimes', why: 'Perpendicular needs a product of −1. −q²/p² = −1 only when p = q.', ladder: ["Perpendicular lines have gradients that multiply to −1. Find m(AB) × m(OM) for p = 8 and q = 6.","It is −9/16, not −1. Now try p = 7 and q = 7. Is the product −1?","−q²/p² is −1 only when p = q. So OM is perpendicular to AB only then. <b>Sometimes true</b>."] },
    { id: 'gradients-opposite', inv: 1, text: 'm(OM) = −m(AB)', verdict: 'always', why: 'm(AB) = −q/p and m(OM) = q/p for every p and q.', ladder: ["Work out m(AB) and m(OM) for p = 8 and q = 6.","m(AB) = −3/4 and m(OM) = 3/4. Now try p = 10 and q = 4. Compare them again.","m(AB) = −q/p and m(OM) = q/p for every p and q, so they are opposites. <b>Always true</b>."] },
    { id: 'om-equals-ab', inv: 1, text: 'OM = AB', verdict: 'never', why: 'OM is always half of AB, so it is never all of it.', ladder: ["Try p = 6 and q = 8. Where is M on AB?","AB is 10. M is half-way along it. Could OM ever be as long as AB?","OM is always half of AB, so it is never all of it. <b>Never true</b>."] },
    { id: 'oab-isosceles', inv: 1, text: 'Triangle OAB is isosceles (two sides equal)', verdict: 'sometimes', why: 'OA = p and OB = q. AB is longer than both. Two sides are equal only when p = q.', ladder: ["Isosceles means two sides are the same. For p = 6 and q = 8, find OA, OB and AB.","OA = 6, OB = 8, AB = 10. No two match. Now try p = 5 and q = 5.","AB is always longer than OA and OB. So two sides match only when p = q. <b>Sometimes true</b>."] },
    { id: 'oma-isosceles', inv: 1, text: 'Triangle OMA is isosceles (two sides equal)', verdict: 'always', why: 'MO = ½ AB and MA = ½ AB, so MO = MA for every triangle.', ladder: ["For p = 6 and q = 8, find MO and MA. M is the midpoint of AB.","AB = 10, so MA = 5 and OM = 5. Try p = 3 and q = 4. Do MA and MO match?","M is half-way along AB, so MA = ½AB. Also MO = ½AB. They match for every triangle. <b>Always true</b>."] },
    { id: 'oab-equilateral', inv: 1, text: 'Triangle OAB is equilateral (all sides equal)', verdict: 'never', why: 'AB² = p² + q² is more than p², so AB is always longer than OA.', ladder: ["Equilateral means all three sides are the same. For p = 6 and q = 8, find OA, OB and AB.","OA = 6, OB = 8, AB = 10. Now try p = 5 and q = 5. Which side is different?","AB = √(p² + q²) is bigger than OA = p every time. All three never match. <b>Never true</b>."] },
    { id: 'product-negative', inv: 1, text: 'm(AB) × m(OM) is negative', verdict: 'always', why: '−q²/p²: q² and p² are positive, so with the minus it is negative for every p and q.', ladder: ["Work out m(AB) × m(OM) for p = 8 and q = 6. Then for p = 3 and q = 9.","You get −9/16 and −9. Both are negative. In −q²/p², can q² or p² ever be negative?","q² and p² are always positive. With the minus in front, −q²/p² is always negative. <b>Always true</b>."] },
    { id: 'swap-perpendicular', inv: 2, text: 'bx + ay = d is perpendicular to ax + by = d', verdict: 'never', why: 'The gradients are −b/a and −a/b. They multiply to +1, not −1.', ladder: ["Try a = 2 and b = 3. Write both lines, then find each gradient.","3x + 2y = d has gradient −3/2. 2x + 3y = d has gradient −2/3. Multiply them.","−3/2 × −2/3 = +1, not −1. With letters, (−b/a) × (−a/b) = +1 every time. <b>Never true</b>."] },
    { id: 'origin-rule', inv: 2, text: 'bx − ay = 0 is perpendicular to ax + by = d', verdict: 'always', why: 'm(L) = −a/b and m(P) = b/a. They multiply to −1 for every a and b.', ladder: ["Try a = 2 and b = 3. L: 2x + 3y = d. P: 3x − 2y = 0. Find both gradients.","m(L) = −2/3 and m(P) = 3/2. Multiply them. Then try a = 5 and b = 4.","(−a/b) × (b/a) = −1 for every a and b. So the lines are always at a right angle. <b>Always true</b>."] },
    { id: 'd-changes-p', inv: 2, text: 'Changing d changes P, the perpendicular through (h, k)', verdict: 'never', why: 'P is bx − ay = bh − ak. There is no d in it.', ladder: ["Take a = 2, b = 3 and (h, k) = (2, 1). Find P. Change d from 6 to 10 and find P again.","Both times P is 3x − 2y = 4. Where does the 4 come from? Is d in it?","P is bx − ay = bh − ak. There is no d in it, so changing d cannot change P. <b>Never true</b>."] },
    { id: 'both-signs', inv: 2, text: '−bx − ay = 0 is perpendicular to ax + by = d', verdict: 'never', why: '−bx − ay = 0 has gradient −b/a. Times −a/b that is +1. Change ONE sign, not both.', ladder: ["Try a = 2 and b = 3. Find the gradient of −3x − 2y = 0, and of L: 2x + 3y = d.","−3x − 2y = 0 has gradient −3/2. L has gradient −2/3. Multiply them.","The product is +1, not −1. Changing both signs never gives a line at a right angle. <b>Never true</b>."] },
  ];
  const SETUP = { 1: 'O, A(p, 0), B(0, q) with p, q > 0. M is the midpoint of AB.', 2: 'L: ax + by = d with a and b not 0.' };
  const VERDICTS = ['always', 'sometimes', 'never'];
  const WORD = { always: 'Always true', sometimes: 'Sometimes true', never: 'Never true' };

  const CARD_CHOICE_RUNGS = {
    when: [
      'Think of the one triangle where it worked. How do its two sides, p and q, compare?',
      'Test p = 8 and q = 4, then p = 6 and q = 6. Which one works? What is special about it?',
      '<b>Only when p = q</b>. That is the triangle with two equal short sides.',
    ],
    how: [
      'Look at the three reasons. Which one would still work for a triangle or line you have not tried?',
      'Some cases, or one picture, cannot cover every case. What can stand for any number?',
    ],
  };
  function card(stage = 1, id) {
    const cd = id ? CARDS.find((c) => c.id === id) : pick(CARDS);
    const qs = [{
      id: 'verdict', kind: 'tag', title: cd.text, truth: cd.verdict, opts: VERDICTS.map((v) => (v === cd.verdict
        ? tag(WORD[v], v, { ok: true, why: 'Yes. ' + cd.why })
        : tag(WORD[v], v, { trap: 'said-' + v, why: cd.why }))),
      rungs: rg([cd.ladder[0], CARD], [cd.ladder[1]], [cd.ladder[2]]),
    }];
    if (cd.verdict === 'sometimes') {
      qs.push({ id: 'when', kind: 'tag', title: 'When is it true?', truth: 'p=q', opts: shuffle([
        tag('Only when p = q', 'p=q', { ok: true, why: 'Yes: the isosceles right triangle.' }),
        tag('When p = 2q', 'p=2q', { trap: 'when-double', why: 'Try p = 8, q = 4: it does not hold.' }),
        tag('When p and q are even', 'even', { trap: 'when-even', why: 'Try p = 6, q = 8: both even, and it does not hold.' }),
        tag('When p is bigger than q', 'p>q', { trap: 'when-bigger', why: 'Try p = 8, q = 6: it does not hold.' }),
      ]), rungs: rg([CARD_CHOICE_RUNGS.when[0], CARD], [CARD_CHOICE_RUNGS.when[1]], [CARD_CHOICE_RUNGS.when[2]]) });
    }
    if (cd.verdict === 'always' && stage < 3) {
      qs.push({ id: 'how', kind: 'tag', title: 'How do you know it is always true?', truth: 'letters', opts: shuffle([
        tag(cd.why, 'letters', { ok: true, why: 'Yes. With letters it covers every case at once.' }),
        tag(cd.inv === 1 ? 'It worked for all the triangles I tried.' : 'It worked for all the lines I tried.', 'examples', { trap: 'examples-not-proof', why: 'Cases are not proof: the next one might break it. ' + cd.why }),
        tag('It looks right in the picture.', 'picture', { trap: 'picture-not-proof', why: 'A picture is one case. ' + cd.why }),
      ]), rungs: rg([CARD_CHOICE_RUNGS.how[0]], [CARD_CHOICE_RUNGS.how[1]], ['Letters stand for any number. Pick: <b>' + cd.why + '</b>']) });
    }
    return { card: cd, setup: SETUP[cd.inv], stage, qs };
  }

  /* ================= find the mistake ================= */

  const MISTAKE_WHY = {
    'midpoint-swapped': 'p is across (x), q is up (y): M = (p/2, q/2).',
    'not-halved': 'The midpoint is half-way: halve both.',
    'square-of-sum': 'Pythagoras: square each step, then add.',
    'half-not-root': 'OM is the ROOT of OM², not half of it.',
    'added-legs': 'Pythagoras: AB = √(p² + q²), not p + q.',
    'lost-minus': 'The line goes down, so the gradient is negative.',
    'upside-down': 'Gradient = y-step ÷ x-step.',
    'product-sign': 'Negative times positive is negative.',
    added: 'The rule multiplies the gradients. This line adds them.',
    'no-sign-change': 'Perpendicular: flip it AND change the sign.',
    'not-flipped': 'Perpendicular: change the sign AND flip it.',
    'x-positive-parallel': 'Those are L\'s own numbers: that line is parallel to L.',
  };
  const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  /** One ladder for the whole round: how to check, her numbers to redo it with, the wrong line named. */
  function mistakeRungs(r) {
    const j = r.lines.findIndex((l) => !lineRight(l));
    const g = r.lines[0].args;
    const redo = r.topic === 'om'
      ? 'Redo it from A = (' + g[0] + ', 0) and B = (0, ' + g[1] + '): find M, then OM², OM and AB. Match each with a line.'
      : r.topic === 'grad'
        ? 'Redo it yourself for A = (' + g[0] + ', 0) and B = (0, ' + g[1] + '): up ÷ across for AB, then for OM, then multiply them.'
        : 'Redo it yourself for L: ' + sum([[g[0], 'x'], [g[1], 'y']]) + ' = ' + g[2] + '. Find the gradient of L, then of P, then write P.';
    return rg(
      ['Check the lines one at a time. Does each line follow from the line above it?', OPTS],
      [redo],
      ['The ' + ORDINAL[j] + ' line down is wrong: <b>' + r.lines[j].text + '</b>. ' + MISTAKE_WHY[r.err]]);
  }

  const TRIPLES = [[6, 8], [8, 6]];                      // no square above 100 to check in her head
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
      return withMistakeRungs({ topic, err, title: 'Show that OM = ½ AB for A(' + p + ', 0) and B(0, ' + q + ').', lines });
    }
    if (topic === 'grad') {
      let p, q;
      do { p = 2 * rnd(1, 5); q = 2 * rnd(1, 5); } while (p === q);
      err = pick(['lost-minus', 'upside-down', 'product-sign', 'added']);
      lines.push(mk('given', [p, q], null, 'A = (' + p + ', 0), B = (0, ' + q + '), M = (' + p / 2 + ', ' + q / 2 + ')'));
      const mAB = err === 'lost-minus' ? Q(q, p) : Q(-q, p);
      lines.push(mk('mAB', [p, q], mAB, 'm(AB) = ' + q + '/' + MINUS + p + ' = ' + L.qText(mAB)));
      const mOM = err === 'upside-down' ? Q(p, q) : Q(q, p);
      lines.push(mk('mOM', [p, q], mOM, 'm(OM) = ' + (err === 'upside-down' ? (p / 2) + '/' + (q / 2) : (q / 2) + '/' + (p / 2)) + ' = ' + L.qText(mOM)));
      const prod = err === 'added' ? L.add(mAB, mOM) : err === 'product-sign' ? L.neg(L.mul(mAB, mOM)) : L.mul(mAB, mOM);
      lines.push(mk('prod', [mAB, mOM], prod, 'm(AB) × m(OM) = ' + L.qText(mAB) + ' × ' + L.qText(mOM) + ' = ' + L.qText(prod)));
      return withMistakeRungs({ topic, err, title: 'Find m(AB) × m(OM) for A(' + p + ', 0) and B(0, ' + q + ').', lines });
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
    return withMistakeRungs({ topic, err, title: 'L: ' + sum([[a, 'x'], [b, 'y']]) + ' = ' + d + '. Find P, perpendicular to L, through the origin.', lines });
  }

  function withMistakeRungs(r) { r.rungs = mistakeRungs(r); return r; }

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
    KINDS, tri, lineText, sum, inRange, caseKey, predict, explore, guided,
    whyOAB, whyPerp, CARDS, card, mistakeRound, lineRight, MISTAKE_WHY,
    rungsOf: (r, q, c) => (q.rungsFor ? q.rungsFor(c, { pic: r.stage < 3 }) : q.rungs),
  };
})();
