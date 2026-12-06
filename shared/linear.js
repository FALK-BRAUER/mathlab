/* mathlab linear — exact fractions, straight lines, pairs of equations, and the step
   scripts for solving a pair by substitution or elimination.

   Pure: nothing here touches the DOM, so tools/check-linear.mjs can play every generator
   in node. Depends on MathLab (engine.js) for the random helpers only.

   Every number is an exact fraction Q = { n, d }. Floats would make "is this point on the
   line" a tolerance question, and a tolerance is exactly where a wrong trap hides. */

const Linear = (() => {
  const { rnd, rndNonZero, pick, shuffle } = MathLab;

  /* ================= exact fractions ================= */

  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => Math.abs(a * b) / (gcd(a, b) || 1);

  function Q(n, d = 1) {
    if (n && typeof n === 'object') return n;
    if (!Number.isInteger(n) || !Number.isInteger(d)) throw new Error('Q needs integers, got ' + n + '/' + d);
    if (d === 0) throw new Error('Q: zero denominator');
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d) || 1;
    return { n: n / g || 0, d: d / g };
  }

  const R = (v) => (typeof v === 'number' ? Q(v) : v);
  const add = (a, b) => { a = R(a); b = R(b); return Q(a.n * b.d + b.n * a.d, a.d * b.d); };
  const neg = (a) => { a = R(a); return Q(-a.n, a.d); };
  const sub = (a, b) => add(a, neg(b));
  const mul = (a, b) => { a = R(a); b = R(b); return Q(a.n * b.n, a.d * b.d); };
  const div = (a, b) => { a = R(a); b = R(b); if (b.n === 0) throw new Error('divide by zero'); return Q(a.n * b.d, a.d * b.n); };
  const eq = (a, b) => { a = R(a); b = R(b); return a.n === b.n && a.d === b.d; };
  const isZero = (a) => R(a).n === 0;
  const isInt = (a) => R(a).d === 1;
  const num = (a) => { a = R(a); return a.n / a.d; };
  const abs = (a) => { a = R(a); return Q(Math.abs(a.n), a.d); };
  const sign = (a) => Math.sign(R(a).n);

  /**
   * Read what a kid typed as a number: 7, −7, 3.5, 7/2, $2.90, 238 cm, 94°.
   * Returns null for anything it can't read, so a typo is judged as unreadable, not as 0.
   */
  function parseNumber(raw) {
    let s = String(raw).trim().toLowerCase()
      .replace(/[−–—]/g, '-')
      .replace(/\s+/g, '')
      .replace(/,/g, '');
    s = s.replace(/^(s\$|\$|€|£)/, '').replace(/^(-)(s\$|\$|€|£)/, '$1');
    s = s.replace(/[a-z°²³%¢]+$/, '');
    let m;
    if ((m = /^([+-]?)(\d+)\/(\d+)$/.exec(s))) {
      if (Number(m[3]) === 0) return null;
      return Q((m[1] === '-' ? -1 : 1) * Number(m[2]), Number(m[3]));
    }
    if ((m = /^([+-]?)(\d*)\.(\d+)$/.exec(s))) {
      const whole = m[2] || '0';
      const scale = 10 ** m[3].length;
      return Q((m[1] === '-' ? -1 : 1) * (Number(whole) * scale + Number(m[3])), scale);
    }
    if ((m = /^([+-]?)(\d+)$/.exec(s))) return Q((m[1] === '-' ? -1 : 1) * Number(m[2]));
    return null;
  }

  const MINUS = '−';

  const fracHTML = (top, bottom) =>
    '<span class="frac"><span class="num">' + top + '</span><span class="den">' + bottom + '</span></span>';

  /** −3/2 as text. */
  function qText(q) {
    q = R(q);
    const s = q.n < 0 ? MINUS : '';
    const a = Math.abs(q.n);
    return s + (q.d === 1 ? a : a + '/' + q.d);
  }

  /** −3/2 as a stacked fraction. */
  function qHTML(q) {
    q = R(q);
    const s = q.n < 0 ? MINUS : '';
    const a = Math.abs(q.n);
    return s + (q.d === 1 ? String(a) : fracHTML(a, q.d));
  }

  /** Money: 290/100 -> "$2.90", whole dollars stay "$14". */
  function money(q, sym = '$') {
    const v = num(q);
    const s = v < 0 ? MINUS : '';
    const a = Math.abs(v);
    return s + sym + (Number.isInteger(a) ? String(a) : a.toFixed(2));
  }

  /** A short decimal when the fraction is one (0.25, 1.5), else the fraction. */
  function qNice(q) {
    q = R(q);
    if (q.d === 1) return qText(q);
    let d = q.d;
    while (d % 2 === 0) d /= 2;
    while (d % 5 === 0) d /= 5;
    if (d === 1) return (q.n < 0 ? MINUS : '') + String(Math.abs(num(q)));
    return qText(q);
  }

  /* ================= equations =================
     An equation is { co: { x: Q, y: Q }, k: Q } meaning  co.x·x + co.y·y = k.
     Letters are free: a story uses { a, c } for adults and children. */

  function E(co, k) {
    const out = {};
    for (const v of Object.keys(co)) out[v] = R(co[v]);
    return { co: out, k: R(k) };
  }

  /** a·x + b·y = c in the given letters. */
  const std = (a, b, c, vars = ['x', 'y']) => E({ [vars[0]]: a, [vars[1]]: b }, c);

  const varsOf = (...eqs) => [...new Set(eqs.flatMap((e) => Object.keys(e.co)))].sort();
  const coef = (e, v) => e.co[v] || Q(0);

  function scale(e, f) {
    const co = {};
    for (const v of Object.keys(e.co)) co[v] = mul(e.co[v], f);
    return { co, k: mul(e.k, f) };
  }

  function combine(e1, e2, f2) {
    const co = {};
    for (const v of varsOf(e1, e2)) co[v] = add(coef(e1, v), mul(coef(e2, v), f2));
    return { co, k: add(e1.k, mul(e2.k, f2)) };
  }

  const addEq = (e1, e2) => combine(e1, e2, 1);
  const subEq = (e1, e2) => combine(e1, e2, -1);

  /** Drop letters whose coefficient is 0. */
  function tidy(e) {
    const co = {};
    for (const v of Object.keys(e.co)) if (!isZero(e.co[v])) co[v] = e.co[v];
    return { co, k: e.k };
  }

  /** Does the assignment { x: Q, y: Q } make the equation true? */
  function satisfies(e, sol) {
    let lhs = Q(0);
    for (const v of Object.keys(e.co)) {
      if (isZero(e.co[v])) continue;
      if (!(v in sol)) return false;
      lhs = add(lhs, mul(e.co[v], sol[v]));
    }
    return eq(lhs, e.k);
  }

  const lhsAt = (e, sol) => Object.keys(e.co).reduce((acc, v) => add(acc, mul(e.co[v], sol[v] || 0)), Q(0));

  /** Same set of solutions: one is a non-zero multiple of the other. */
  function equivalent(e1, e2) {
    const vars = varsOf(e1, e2);
    const a = [...vars.map((v) => coef(e1, v)), e1.k];
    const b = [...vars.map((v) => coef(e2, v)), e2.k];
    const i = a.findIndex((q) => !isZero(q));
    if (i === -1) return b.every(isZero);
    if (isZero(b[i])) return false;
    const f = div(b[i], a[i]);
    return a.every((q, j) => eq(mul(q, f), b[j]));
  }

  /** Same equation including how it is scaled — up to moving everything to the other side. */
  function identical(e1, e2) {
    const vars = varsOf(e1, e2);
    const same = (f) => vars.every((v) => eq(mul(coef(e1, v), f), coef(e2, v))) && eq(mul(e1.k, f), e2.k);
    return same(1) || same(-1);
  }

  /** Cramer's rule. Returns { kind: 'one', sol } | { kind: 'none' } | { kind: 'infinite' }. */
  function solve2(e1, e2, vars = varsOf(e1, e2)) {
    const [u, v] = vars;
    const a1 = coef(e1, u), b1 = coef(e1, v), a2 = coef(e2, u), b2 = coef(e2, v);
    const det = sub(mul(a1, b2), mul(a2, b1));
    if (isZero(det)) return { kind: equivalent(e1, e2) ? 'infinite' : 'none' };
    return {
      kind: 'one',
      sol: {
        [u]: div(sub(mul(e1.k, b2), mul(e2.k, b1)), det),
        [v]: div(sub(mul(a1, e2.k), mul(a2, e1.k)), det),
      },
    };
  }

  /* ---------- drawing an equation as text ----------
     A display is a list of terms on each side: [{ c: Q, v: 'x' }, { c: Q }]. The same
     equation can be shown many ways (y = 3 − x, x + y = 3, x + y − 3 = 0) and reading a
     line in an unfamiliar arrangement is half of what the worksheets drill. */

  function termsOut(terms, fmtQ, joinFirst = false) {
    const parts = [];
    terms.forEach((t, i) => {
      const c = R(t.c);
      if (isZero(c) && terms.length > 1) return;
      const neg_ = c.n < 0;
      const mag = abs(c);
      let body;
      if (t.v) {
        if (t.raw) body = t.raw;
        else body = (eq(mag, 1) ? '' : fmtQ(mag)) + t.v;
      } else {
        body = t.raw || fmtQ(mag);
      }
      if (parts.length === 0 && !joinFirst) parts.push((neg_ ? MINUS : '') + body);
      else parts.push((neg_ ? ' ' + MINUS + ' ' : ' + ') + body);
    });
    if (!parts.length) return '0';
    return parts.join('');
  }

  const sideText = (terms) => termsOut(terms, qText);
  const sideHTML = (terms) => termsOut(terms, qHTML);
  /** Story numbers: 2.25 and 0.3 read better as decimals than as 9/4 and 3/10. */
  const sideNice = (terms) => termsOut(terms, qNice);

  /** Render a display { L: terms, R: terms } as HTML (letters italicised by mathHTML). */
  const dispHTML = (d) => MathLab.mathHTML(sideHTML(d.L) + ' = ' + sideHTML(d.R));
  const dispText = (d) => sideText(d.L) + ' = ' + sideText(d.R);
  const dispNice = (d) => MathLab.mathHTML(sideNice(d.L) + ' = ' + sideNice(d.R));
  /** Money: 37.1 reads as 37.10. Whole numbers stay whole. */
  const qMoney = (q) => (isInt(q) ? qText(q) : (num(q) < 0 ? MINUS : '') + Math.abs(num(q)).toFixed(2));
  const dispMoney = (d) => MathLab.mathHTML(termsOut(d.L, qMoney) + ' = ' + termsOut(d.R, qMoney));

  /** a·x + b·y = k in the given letter order. */
  function layoutStd(e, order = varsOf(e)) {
    const L = order.filter((v) => !isZero(coef(e, v))).map((v) => ({ c: coef(e, v), v }));
    return { L: L.length ? L : [{ c: Q(0) }], R: [{ c: e.k }] };
  }

  /** a·x + b·y − k = 0 */
  function layoutZero(e, order = varsOf(e)) {
    const L = order.filter((v) => !isZero(coef(e, v))).map((v) => ({ c: coef(e, v), v }));
    if (!isZero(e.k)) L.push({ c: neg(e.k) });
    return { L, R: [{ c: Q(0) }] };
  }

  /** Solve for `v` and show v = (the rest), slope term first: y = mx + c. */
  function layoutFor(e, v = 'y', constFirst = false) {
    const cv = coef(e, v);
    if (isZero(cv)) return null;
    const rest = Object.keys(e.co).filter((u) => u !== v && !isZero(e.co[u]))
      .map((u) => ({ c: neg(div(e.co[u], cv)), v: u }));
    const k = { c: div(e.k, cv) };
    let R_ = constFirst ? [k, ...rest] : [...rest, k];
    if (rest.length && isZero(k.c)) R_ = rest;
    return { L: [{ c: Q(1), v }], R: R_ };
  }

  /** A straight line shown the way a textbook would: y = mx + c, or x = k when vertical. */
  function layoutLine(e) {
    if (isZero(coef(e, 'y'))) return layoutFor(e, 'x');
    return layoutFor(e, 'y');
  }

  const show = (e, how = 'std') => {
    const d = how === 'mc' ? layoutLine(e)
      : how === 'cm' ? (layoutFor(e, 'y', true) || layoutLine(e))
      : how === 'zero' ? layoutZero(e, ['x', 'y'].filter((v) => v in e.co).concat(varsOf(e).filter((v) => v !== 'x' && v !== 'y')))
      : layoutStd(e, ['x', 'y'].filter((v) => v in e.co).concat(varsOf(e).filter((v) => v !== 'x' && v !== 'y')));
    return dispHTML(d);
  };

  /* ================= reading what the kid types =================
     A small recursive-descent parser for linear expressions: 5x − 2(3 + x), x/2 + 1,
     1/2x, 0.25m. Anything non-linear (x·y, x²) is refused, not guessed at. */

  function tokenize(src) {
    const s = String(src).toLowerCase().replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        const q = parseNumber(s.slice(i, j));
        if (!q) return null;
        out.push({ t: 'n', q });
        i = j;
        continue;
      }
      if (/[a-z]/.test(ch)) { out.push({ t: 'v', v: ch }); i++; continue; }
      if ('+-*/()='.includes(ch)) { out.push({ t: ch }); i++; continue; }
      return null;
    }
    return out;
  }

  const linConst = (q) => ({ co: {}, k: R(q) });
  const linVar = (v) => ({ co: { [v]: Q(1) }, k: Q(0) });
  const isConst = (L) => Object.values(L.co).every(isZero);
  function linAdd(A, B, f = 1) {
    const co = { ...A.co };
    for (const v of Object.keys(B.co)) co[v] = add(co[v] || Q(0), mul(B.co[v], f));
    return { co, k: add(A.k, mul(B.k, f)) };
  }
  function linScale(A, f) {
    const co = {};
    for (const v of Object.keys(A.co)) co[v] = mul(A.co[v], f);
    return { co, k: mul(A.k, f) };
  }

  function parseExpr(tokens) {
    let i = 0;
    const peek = () => tokens[i];
    const take = () => tokens[i++];

    function expr() {
      let sgn = 1;
      while (peek() && (peek().t === '+' || peek().t === '-')) { if (take().t === '-') sgn = -sgn; }
      let acc = term();
      if (!acc) return null;
      acc = linScale(acc, sgn);
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        let s = take().t === '-' ? -1 : 1;
        while (peek() && (peek().t === '+' || peek().t === '-')) { if (take().t === '-') s = -s; }
        const t = term();
        if (!t) return null;
        acc = linAdd(acc, t, s);
      }
      return acc;
    }

    function term() {
      let acc = factor();
      if (!acc) return null;
      for (;;) {
        const p = peek();
        if (!p) break;
        if (p.t === '*') { take(); const f = factor(); if (!f) return null; acc = times(acc, f); if (!acc) return null; continue; }
        if (p.t === '/') {
          take();
          const f = factor();
          if (!f || !isConst(f) || isZero(f.k)) return null;
          acc = linScale(acc, div(1, f.k));
          continue;
        }
        if (p.t === 'n' || p.t === 'v' || p.t === '(') {   // implicit multiplication: 2x, 2(x+1), x(3)
          const f = factor();
          if (!f) return null;
          acc = times(acc, f);
          if (!acc) return null;
          continue;
        }
        break;
      }
      return acc;
    }

    function times(A, B) {
      if (isConst(A)) return linScale(B, A.k);
      if (isConst(B)) return linScale(A, B.k);
      return null;                                         // x·y is not linear
    }

    function factor() {
      const p = take();
      if (!p) return null;
      if (p.t === 'n') return linConst(p.q);
      if (p.t === 'v') return linVar(p.v);
      if (p.t === '-') { const f = factor(); return f && linScale(f, -1); }
      if (p.t === '+') return factor();
      if (p.t === '(') {
        const inner = expr();
        if (!inner || !peek() || take().t !== ')') return null;
        return inner;
      }
      return null;
    }

    const out = expr();
    return out && i === tokens.length ? out : null;
  }

  /** "5x − 2(3 + x)" -> { co, k } as an expression (k is the constant part). */
  function parseLinear(src) {
    const toks = tokenize(src);
    if (!toks || !toks.length || toks.some((t) => t.t === '=')) return null;
    return parseExpr(toks);
  }

  /** "5x − 2(3 + x) = 0" -> equation { co, k } with everything collected. */
  function parseEquation(src) {
    const toks = tokenize(src);
    if (!toks) return null;
    const at = toks.findIndex((t) => t.t === '=');
    if (at <= 0 || at === toks.length - 1 || toks.slice(at + 1).some((t) => t.t === '=')) return null;
    const L = parseExpr(toks.slice(0, at));
    const Rr = parseExpr(toks.slice(at + 1));
    if (!L || !Rr) return null;
    const diff = linAdd(L, Rr, -1);
    return tidy({ co: diff.co, k: neg(diff.k) });
  }

  /* ================= lines =================
     A straight line is an equation in x and y. Gradient and intercepts are read off it. */

  const lineMC = (m, c) => {
    m = R(m); c = R(c);
    const L = lcm(m.d, c.d);
    return E({ x: Q(m.n * (L / m.d)), y: Q(-L) }, Q(-c.n * (L / c.d)));
  };
  const vertical = (k) => E({ x: 1, y: 0 }, k);
  const horizontal = (k) => E({ x: 0, y: 1 }, k);

  /** Integer, reduced, x-coefficient positive — one name per line, for comparing. */
  function normal(e) {
    const vs = ['x', 'y'];
    const all = [...vs.map((v) => coef(e, v)), e.k];
    const L = all.reduce((acc, q) => lcm(acc, q.d), 1);
    let ints = all.map((q) => q.n * (L / q.d));
    const g = ints.reduce((acc, n) => gcd(acc, n), 0) || 1;
    ints = ints.map((n) => n / g);
    const lead = ints.find((n) => n !== 0) || 1;
    if (lead < 0) ints = ints.map((n) => -n || 0);
    return std(ints[0], ints[1], ints[2]);
  }

  const gradient = (e) => (isZero(coef(e, 'y')) ? null : neg(div(coef(e, 'x'), coef(e, 'y'))));
  const yIntercept = (e) => (isZero(coef(e, 'y')) ? null : div(e.k, coef(e, 'y')));
  const xIntercept = (e) => (isZero(coef(e, 'x')) ? null : div(e.k, coef(e, 'x')));
  const sameLine = (a, b) => equivalent(a, b);

  /** Gradients a 13-year-old meets: whole, and the friendly fractions. */
  const SLOPES = {
    whole: [1, 2, 3, -1, -2, -3, 4, -4].map((n) => Q(n)),
    frac: [[1, 2], [-1, 2], [1, 3], [-1, 3], [2, 3], [-2, 3], [3, 2], [-3, 2], [1, 4], [-1, 4],
           [3, 4], [-3, 4], [5, 2], [-5, 2], [5, 3], [-5, 3], [1, 5], [2, 5]].map(([a, b]) => Q(a, b)),
  };

  /**
   * y = mx + c with a second whole-number point still on a ±R grid, so the kid can plot it.
   * The slope's denominator is the run, so the next grid point is (q, c + p).
   */
  function mcLine({ frac = false, R: Rg = 6, m: forceM, cRange = 4 } = {}) {
    const m = forceM !== undefined ? R(forceM) : pick(frac ? SLOPES.frac : SLOPES.whole);
    const room = Math.max(0, Math.min(cRange, Rg - Math.abs(m.n)));
    const c = rnd(-room, room);
    return { eq: lineMC(m, c), m, c: Q(c) };
  }

  /** Line through two whole-number intercepts: (p, 0) and (0, q). */
  function interceptLine({ R: Rg = 6 } = {}) {
    const p = rndNonZero(-Rg, Rg);
    const q = rndNonZero(-Rg, Rg);
    return { eq: normal(std(q, p, p * q)), xInt: Q(p), yInt: Q(q) };
  }

  /* ================= pairs of equations =================
     Every pair is built backwards: choose the crossing point, then lines through it. */

  /** Two lines through a whole-number point, both with a visible whole-number intercept. */
  function graphPair({ R: Rg = 6, frac = false, range = 4, offAxis = true } = {}) {
    const pool = frac ? [...SLOPES.whole, ...SLOPES.frac] : SLOPES.whole.concat([Q(1, 2), Q(-1, 2)]);
    const points = [];
    // a crossing ON an axis is also an intercept — it blurs exactly the distinction being taught
    for (let x = -range; x <= range; x++) for (let y = -range; y <= range; y++) {
      if (offAxis && (x === 0 || y === 0)) continue;
      points.push([x, y]);
    }
    for (const [x0, y0] of shuffle(points)) {
      const ok = pool.filter((m) => {
        const c = sub(y0, mul(m, x0));
        return isInt(c) && Math.abs(c.n) <= Rg - 1;
      });
      if (ok.length < 2) continue;
      const [m1, m2] = shuffle(ok.slice()).slice(0, 2);
      if (eq(m1, m2)) continue;
      return {
        e1: lineMC(m1, sub(y0, mul(m1, x0))),
        e2: lineMC(m2, sub(y0, mul(m2, x0))),
        sol: { x: Q(x0), y: Q(y0) },
      };
    }
    throw new Error('graphPair: no point fits');
  }

  /**
   * a1·x + b1·y = k1, a2·x + b2·y = k2 through (x0, y0), shaped for elimination.
   *   match  — one letter already has equal or opposite coefficients
   *   one    — one equation needs multiplying
   *   both   — both need multiplying (3 and 4, say)
   */
  function elimPair({ shape = pick(['match', 'one', 'both']), range = 6, maxCo = 6, maxW = 12, maxK = 60 } = {}) {
    for (let tries = 0; tries < 500; tries++) {
      // never 0: multiplying by 0 hides exactly the mistakes the traps are there to show
      const x0 = rndNonZero(-range, range);
      const y0 = rndNonZero(-range, range);
      const target = pick(['x', 'y']);
      const other = target === 'x' ? 'y' : 'x';
      const t0 = target === 'x' ? x0 : y0, w0 = target === 'x' ? y0 : x0;

      let s1, s2;
      if (shape === 'match') { s1 = rnd(1, 5); s2 = pick([s1, -s1]); }
      else if (shape === 'one') { s1 = rnd(1, 3); s2 = s1 * rnd(2, 3) * pick([1, -1]); }
      else {
        const pairs = [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [3, 2], [5, 3], [4, 3], [5, 2]];
        [s1, s2] = pick(pairs);
        s2 *= pick([1, -1]);
      }
      if (Math.random() < 0.5) [s1, s2] = [s2, s1];
      const plan = planFor(s1, s2);
      const same = Math.sign(s1) === Math.sign(s2);

      // the other coefficients: the numbers she meets on the way stay small enough to work
      // out in her head, the letter she is meant to remove is the quicker one, and the
      // final division is a real one (never ÷ 1)
      const options = [];
      for (let o1 = -maxCo; o1 <= maxCo; o1++) for (let o2 = -maxCo; o2 <= maxCo; o2++) {
        if (!o1 || !o2) continue;
        if (s1 * o2 - s2 * o1 === 0) continue;
        if (!easier(plan, planFor(o1, o2))) continue;
        const cw = same ? o1 * plan.f1 - o2 * plan.f2 : o1 * plan.f1 + o2 * plan.f2;
        if (Math.abs(cw) < 2 || Math.abs(cw) > maxW) continue;
        const k1 = s1 * t0 + o1 * w0, k2 = s2 * t0 + o2 * w0;
        if ([k1, k2, k1 * plan.f1, k2 * plan.f2, cw * w0].some((k) => Math.abs(k) > maxK)) continue;
        options.push([o1, o2]);
      }
      if (!options.length) continue;
      const [o1, o2] = pick(options);
      const mk = (s, o) => E({ [target]: s, [other]: o }, s * t0 + o * w0);
      return { e1: mk(s1, o1), e2: mk(s2, o2), sol: { x: Q(x0), y: Q(y0) }, target };
    }
    throw new Error('elimPair: nothing fits ' + shape);
  }

  /** What making a letter's terms the same size costs: ① × f1 and ② × f2 reach ±L. */
  function planFor(a1, a2) {
    a1 = Math.abs(a1); a2 = Math.abs(a2);
    const L = lcm(a1, a2);
    const f1 = L / a1, f2 = L / a2;
    return { f1, f2, L, mults: (f1 !== 1) + (f2 !== 1) };
  }
  /** Quicker = fewer equations to multiply; then the smaller matched number. */
  const easier = (p, q) => p.mults < q.mults || (p.mults === q.mults && p.L < q.L);

  /**
   * y = mx + c (or x = my + c) and a general line, through a whole-number point.
   * Head-sized, built backwards: pick x, the gradient m and the plain number c first, and y follows.
   * Every factor she meets is 12 or less, every total is 100 or less, every division is exact:
   * |x| <= 6, |m| <= 4, |c| <= 12, |y| <= 12, a and b up to 6, and the collected number a + b·m is 12 or less.
   */
  function subPair({ solved = pick(['y', 'y', 'x']) } = {}) {
    const free = solved === 'y' ? 'x' : 'y';
    for (let tries = 0; tries < 400; tries++) {
      const f0 = rndNonZero(-6, 6), m = rndNonZero(-4, 4), c = rndNonZero(-12, 12);
      const s0 = m * f0 + c;                                // the solved letter follows from the other three
      if (!s0 || Math.abs(s0) > 12 || s0 === f0) continue;  // x = y makes a wrong-letter swap look right
      const p0 = { [free]: f0, [solved]: s0 };
      const opts = [];
      for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
        if (!a || !b) continue;
        const aF = solved === 'y' ? a : b;                  // coefficient on the free letter
        const aS = solved === 'y' ? b : a;                  // coefficient on the solved letter
        const tot = aF + aS * m;
        if (!tot || Math.abs(tot) > 12) continue;           // not parallel, and the last division is a times-table one
        const k = aF * f0 + aS * s0;
        if (Math.abs(k) > 100 || Math.abs(k - aS * c) > 100) continue;
        opts.push([a, b]);
      }
      if (!opts.length) continue;
      const [a, b] = pick(opts);
      const eS = E({ [solved]: 1, [free]: -m }, c);         // solved = m·free + c
      const eO = E({ x: a, y: b }, a * p0.x + b * p0.y);
      return { eS, eO, solved, free, m: Q(m), c: Q(c), sol: { x: Q(p0.x), y: Q(p0.y) } };
    }
    throw new Error('subPair: nothing fits');
  }

  /** Two parallel lines (no solution) or one line written twice (infinitely many). */
  function specialPair(kind = pick(['none', 'infinite'])) {
    const m = pick([...SLOPES.whole, Q(1, 2), Q(-1, 2), Q(2, 3), Q(-3, 2)]);
    const c1 = rnd(-5, 5);
    const e1 = lineMC(m, c1);
    if (kind === 'none') {
      let c2 = rnd(-5, 5);
      if (c2 === c1) c2 = c1 + pick([-3, -2, 2, 3]);
      return { kind, e1, e2: scale(normal(lineMC(m, c2)), pick([1, 1, 2, -1])) };
    }
    return { kind, e1, e2: scale(normal(e1), pick([2, 3, -2, -1])) };
  }

  /* ================= step scripts =================
     Solving a pair, broken into the decisions a student makes. Each step offers the right
     line next to the lines the classic mistakes produce, so she has to look at the wrong
     one and turn it down. A trap that happens to equal the right answer is dropped — it
     would mark a correct line wrong. */

  /** Build the options for one step: one right answer plus distinct, genuinely wrong traps. */
  function choices(right, traps, same) {
    const out = [{ ...right, ok: true }];
    for (const t of traps) {
      if (out.length >= 4) break;                         // one right answer and three traps is plenty on a phone
      if (!t || !t.value) continue;
      if (same(t.value, right.value)) continue;
      if (out.some((o) => same(o.value, t.value))) continue;
      out.push({ ...t, ok: false });
    }
    return out;
  }

  const sameEq = (a, b) => identical(tidy(a), tidy(b));
  const sameQ = (a, b) => eq(a, b);

  /** Display terms for c1·u + c2·v = k with a substituted value shown in brackets. */
  const T = (c, v, raw) => ({ c: R(c), v, raw });

  /** Options for "solve a·v = k": the right value and the three classic slips. */
  function valueStep(a, v, k, extra = {}) {
    const right = div(k, a);
    const traps = [
      { value: neg(right), trap: 'value-sign', why: 'The sign is wrong. A minus divided by a plus gives a minus. A minus divided by a minus gives a plus.' },
      isZero(k) ? null : { value: div(a, k), trap: 'value-upside-down', why: 'That is upside down. To undo × ' + qText(a) + ', divide the other side by ' + qText(a) + '.' },
      { value: sub(k, a), trap: 'value-subtract', why: qText(a) + v + ' means ' + qText(a) + ' × ' + v + '. To undo a multiply, divide. Don\'t take away.' },
    ];
    return {
      kind: 'value',
      v,
      because: 'Divide both sides by ' + qText(a) + '. That undoes the × ' + qText(a) + '. ' + qText(k) + ' ÷ ' + qText(a) + ' = ' + qText(right) + '.',
      prompt: extra.prompt || 'So ' + v + ' = ?',
      context: extra.context || MathLab.mathHTML(sideHTML([T(a, v)]) + ' = ' + qHTML(k)),
      answer: right,
      options: choices({ value: right }, traps, sameQ),
    };
  }

  /**
   * Elimination script for a pair in a·x + b·y = k form.
   * Returns { method, sol, steps } — each step is shown, chosen (or typed), then written
   * into the working.
   */
  function eliminationScript(e1, e2, target, stage = 3, letters = ['x', 'y']) {
    const [LX, LY] = letters;
    const plans = { [LX]: planFor(num(coef(e1, LX)), num(coef(e2, LX))), [LY]: planFor(num(coef(e1, LY)), num(coef(e2, LY))) };
    const best = easier(plans[LX], plans[LY]) ? LX : easier(plans[LY], plans[LX]) ? LY : null;
    if (best) target = best;                                   // always teach the quicker way
    const [u, w] = target === LX ? [LX, LY] : [LY, LX];   // u disappears, w is solved first
    const s1 = coef(e1, u), s2 = coef(e2, u);
    const { L, f1: n1, f2: n2 } = plans[u];
    const f1 = Q(n1), f2 = Q(n2);
    const steps = [];
    const order = [LX, LY];
    const termsOf = (v) => MathLab.mathHTML(sideHTML([T(coef(e1, v), v)])) + ' and ' + MathLab.mathHTML(sideHTML([T(coef(e2, v), v)]));
    const mulLabel = (g1, g2) => [g1 !== 1 && '① × ' + g1, g2 !== 1 && '② × ' + g2].filter(Boolean).join(' and ');
    /** What a plan does, in words: "Multiply ① by 5 and ② by 3. Then both are 15y." */
    const planText = (v) => {
      const p = plans[v];
      if (!p.mults) return 'The ' + v + '-terms are already the same size. Nothing to multiply.';
      return 'Multiply ' + [p.f1 !== 1 && '① by ' + p.f1, p.f2 !== 1 && '② by ' + p.f2].filter(Boolean).join(' and ') +
        '. Then the ' + v + '-terms are ' + qText(sign(coef(e1, v)) * p.L) + v + ' and ' + qText(sign(coef(e2, v)) * p.L) + v + '.';
    };

    // 1. which letter to remove — the decision the worksheet never asks out loud
    const pairHTML = (v) => MathLab.mathHTML(sideHTML([T(coef(e1, v), v)])) + ' and ' + MathLab.mathHTML(sideHTML([T(coef(e2, v), v)]));
    if (stage < 3) {
      const o = u === LX ? LY : LX;
      const already = !plans[u].mults;
      const tie = !best;
      steps.push({
        kind: 'pick',
        name: 'which-letter',
        prompt: already ? 'Which letter has the same number in front, or the opposite number?' : 'Which letter is quicker to make match?',
        options: [
          { value: u, label: 'The ' + u + ' terms', ok: true,
            because: already ? 'The ' + u + ' terms are ' + pairHTML(u) + '. The same size, so they can cancel.' : 'The ' + u + ' terms are ' + pairHTML(u) + '. ' + planText(u) },
          { value: o, label: 'The ' + o + ' terms', ok: tie, trap: 'elim-letter',
            because: 'That works too. We will take ' + u + '.',
            why: already ? 'The ' + o + ' terms are ' + pairHTML(o) + '. They are not the same size. Look at the ' + u + ' terms.'
              : 'That works, but it is more work. ' + planText(o) + ' Look at the ' + u + ' terms: ' + pairHTML(u) + '.' },
        ],
        ladder: [
          'Look at the number in front of ' + LX + ' in each line. Then do the same for ' + LY + '.',
          already ? 'You need two numbers that are the same, or the same size with opposite signs.' : 'The easier letter needs fewer lines multiplied, and smaller numbers.',
          'Look at the ' + u + ' terms: ' + pairHTML(u) + '.',
        ],
      });
    } else if (best) {
      const o = u === LX ? LY : LX;
      steps.push({
        kind: 'pick',
        name: 'which-letter',
        prompt: 'Which letter is quicker to get rid of? The ' + u + '-terms are ' + termsOf(u) + '. The ' + o + '-terms are ' + termsOf(o) + '.',
        options: [
          { value: u, label: 'Get rid of ' + u, ok: true,
            because: 'Quicker. ' + planText(u) + ' For ' + o + ' you would ' +
              (plans[o].mults > plans[u].mults ? 'multiply ' + (plans[o].mults === 2 ? 'both equations' : 'an equation') : 'need bigger numbers (' + plans[o].L + o + ')') + '.' },
          { value: o, label: 'Get rid of ' + o, ok: false, trap: 'elim-letter',
            why: 'That works, but it is more work. ' + planText(o) + ' Quicker: get rid of ' + u + '. ' + planText(u) },
        ],
        ladder: [
          'Compare the numbers in front of ' + LX + ' in both lines. Then compare the numbers in front of ' + LY + '.',
          'The quicker letter needs fewer lines multiplied, and smaller numbers.',
          'Look at the ' + u + '-terms: ' + termsOf(u) + '.',
        ],
      });
    }

    // 2. how to make them the same size
    if (plans[u].mults) {
      const a1 = Math.abs(num(s1)), a2 = Math.abs(num(s2));
      const tryG = [[n2, n1], [L, L], [n1, 1], [1, n2], [a2, a1]];
      const traps = [];
      for (const [g1, g2] of tryG) {
        if (a1 * g1 === a2 * g2) continue;                    // that one works too, so it is no trap
        const label = mulLabel(g1, g2);
        if (!label || label === mulLabel(n1, n2) || traps.some((t) => t.label === label)) continue;
        traps.push({ value: label, label, ok: false, trap: 'elim-multiplier',
          why: 'Then the ' + u + '-terms are ' + (a1 * g1) + u + ' and ' + (a2 * g2) + u + '. Not the same size. ' + planText(u) });
      }
      steps.push({
        kind: 'pick',
        prompt: 'How do you make the ' + u + '-terms the same size? They are ' + termsOf(u) + '.',
        options: [{ value: mulLabel(n1, n2), label: mulLabel(n1, n2), ok: true,
          because: planText(u) + (n1 === Math.abs(num(s2)) && n2 === Math.abs(num(s1)) ? ' Each equation gets the other one\'s number.' : '') }, ...traps.slice(0, 3)],
        name: 'multipliers',
        ladder: [
          'You want both ' + u + '-terms to reach the same size. Find a number that both numbers go into.',
          'Use the smallest one. Then ask what each line must be multiplied by to get there.',
          planText(u),
        ],
      });
    }

    let A = e1, B = e2, nameA = '①', nameB = '②';
    let fresh = 3;
    const scaleTraps = (e, f) => [
      { value: E(scale(e, f).co, e.k), trap: 'scale-not-rhs', why: 'You missed the number on the right. Multiply every term, that one too.' },
      { value: E({ ...e.co, [order[0]]: mul(coef(e, order[0]), f) }, e.k), trap: 'scale-first-only', why: 'You only multiplied the first term. Multiply every term in the line.' },
      { value: E({ ...scale(e, f).co }, mul(e.k, add(f, 1))), trap: 'scale-arith', why: 'The number on the right is off. ' + qText(e.k) + ' × ' + qText(f) + ' = ' + qText(mul(e.k, f)) + '.' },
    ];
    for (const [idx, e, f] of [[1, e1, f1], [2, e2, f2]]) {
      if (eq(f, 1)) continue;
      const right = scale(e, f);
      const name = fresh === 3 ? '③' : '④';
      fresh++;
      steps.push({
        kind: 'eq',
        prompt: 'Multiply ' + (idx === 1 ? '①' : '②') + ' by ' + qText(f) + '. What do you get? Call it ' + name + '.',
        tag: name + ' = ' + (idx === 1 ? '①' : '②') + ' × ' + qText(f),
        because: 'Multiply every term by ' + qText(f) + '. The number on the right too. Now the ' + u + '-term is ' + qText(coef(right, u)) + u + '. That is the same size as in the other equation.',
        answer: right,
        mustMatch: { [u]: coef(right, u) },
        options: choices({ value: right }, scaleTraps(e, f), sameEq),
        layout: (x) => layoutStd(x, order),
        name: 'scale',
        ladder: [
          'Multiply every term in the line by ' + qText(f) + '. The number on the right too.',
          'Go one term at a time. Mind the signs.',
          qText(coef(e, u)) + u + ' × ' + qText(f) + ' = ' + qText(coef(right, u)) + u + '. Do the other two parts the same way.',
        ],
      });
      if (idx === 1) { A = right; nameA = name; } else { B = right; nameB = name; }
    }

    // add or subtract?
    const same = sign(coef(A, u)) === sign(coef(B, u));
    steps.push({
      kind: 'pick',
      name: 'add-or-take',
      prompt: stage < 3 ? 'Add or take away the lines?' : 'The ' + u + '-terms are ' + MathLab.mathHTML(sideHTML([T(coef(A, u), u)])) + ' and ' +
        MathLab.mathHTML(sideHTML([T(coef(B, u), u)])) + '. Do you add the equations or subtract them?',
      showContext: stage < 3,
      context: stage < 3 ? '<div>' + nameA + ' &nbsp;' + dispHTML(layoutStd(A, order)) + '</div><div>' + nameB + ' &nbsp;' + dispHTML(layoutStd(B, order)) + '</div>' : '',
      ladder: [
        'Look at the ' + u + ' terms in the two lines. Are the signs the same or opposite?',
        'You want the ' + u + ' terms to cancel to 0. Which does that?',
        same ? 'The signs are the same, so take the lines away.' : 'The signs are opposite, so add the lines.',
      ],
      options: [
        { value: 'add', label: 'Add them', ok: !same, trap: 'add-vs-subtract',
          because: 'Opposite signs: ' + qText(coef(A, u)) + u + ' + (' + qText(coef(B, u)) + u + ') = 0. Adding makes ' + u + ' disappear.',
          why: 'Adding ' + qText(coef(A, u)) + u + ' and ' + qText(coef(B, u)) + u + ' gives ' + qText(add(coef(A, u), coef(B, u))) + u + '. Nothing disappears. The signs are the same, so subtract.' },
        { value: 'sub', label: stage < 3 ? 'Take them away' : 'Subtract them', ok: same, trap: 'add-vs-subtract',
          because: 'Same signs: ' + qText(coef(A, u)) + u + ' − (' + qText(coef(B, u)) + u + ') = 0. Subtracting makes ' + u + ' disappear.',
          why: 'Subtracting gives ' + qText(sub(coef(A, u), coef(B, u))) + u + '. Nothing disappears. The signs are opposite, so add.' },
      ],
    });

    const C = same ? subEq(A, B) : addEq(A, B);
    const one = tidy(C);
    const traps = [];
    if (same) {
      traps.push({ value: tidy(E({ [w]: sub(coef(A, w), coef(B, w)) }, add(A.k, B.k))), trap: 'subtract-rhs',
        why: 'You forgot the right side. Subtract those numbers too: ' + qText(A.k) + ' − (' + qText(B.k) + ').' });
      traps.push({ value: tidy(E({ [w]: add(coef(A, w), coef(B, w)) }, C.k)), trap: 'subtract-negative',
        why: 'The sign did not flip. Taking away ' + qText(coef(B, w)) + w + ' flips its sign: ' + qText(coef(A, w)) + w + ' − (' + qText(coef(B, w)) + w + ').' });
    } else {
      traps.push({ value: tidy(E({ [w]: add(coef(A, w), coef(B, w)) }, sub(A.k, B.k))), trap: 'add-rhs',
        why: 'You forgot the right side. Add the numbers on the right too.' });
    }
    traps.push({ value: tidy(E({ [w]: neg(coef(C, w)) }, C.k)), trap: 'collect-flip',
      why: 'The sign of the ' + w + '-term is wrong. Do it slowly: ' + qText(coef(A, w)) + w + (same ? ' − (' : ' + (') + qText(coef(B, w)) + w + ').' });
    // the −4y + y = −5y slip: magnitudes added, sign of the first kept
    const aw = coef(A, w), bw = same ? neg(coef(B, w)) : coef(B, w);
    if (sign(aw) !== sign(bw) && !isZero(bw)) {
      const slip = Q(sign(aw) * (Math.abs(num(aw)) + Math.abs(num(bw))) * aw.d * bw.d, aw.d * bw.d);
      traps.push({ value: tidy(E({ [w]: slip }, C.k)), trap: 'collect-sign',
        why: 'That is not the sum. Use a number line. Start at ' + qText(aw) + ' and move ' + qText(bw) + '. Plus goes up, minus goes down.' });
    }
    steps.push({
      kind: 'eq',
      prompt: stage < 3 ? 'What line is left?' : (same ? 'Subtract ' + nameB + ' from ' + nameA : 'Add ' + nameA + ' and ' + nameB) + '. What is left?',
      name: 'combine',
      ladder: [
        'Work on each part: the ' + u + ' terms, the ' + w + ' terms, then the numbers on the right.',
        same ? 'Taking away flips the signs of the second line. Minus a minus is plus.' : 'Add the numbers in front of ' + w + '. Then add the numbers on the right.',
        'The ' + u + ' terms cancel. You get ' + dispHTML(layoutStd(one, order)) + '.',
      ],
      tag: nameA + (same ? ' − ' : ' + ') + nameB,
      because: 'The ' + u + '-terms cancel. Then ' + qText(coef(A, w)) + w + (same ? ' − (' : ' + (') + qText(coef(B, w)) + w + ') = ' + qText(coef(one, w)) + w +
        '. On the right, ' + qText(A.k) + (same ? ' − (' : ' + (') + qText(B.k) + ') = ' + qText(one.k) + '. Only one letter is left.',
      answer: one,
      mustMatch: { [u]: Q(0) },
      options: choices({ value: one }, traps, sameEq),
      layout: (x) => layoutStd(x, order),
    });

    const vStep = valueStep(coef(one, w), w, one.k, { prompt: stage < 3 ? w + ' = ?' : undefined });
    vStep.name = 'value-first';
    vStep.ladder = [
      qText(coef(one, w)) + w + ' means ' + qText(coef(one, w)) + ' × ' + w + '. Undo the multiply.',
      'Divide both sides by the number in front of ' + w + '.',
      qText(one.k) + ' ÷ ' + qText(coef(one, w)) + ' = ' + qText(div(one.k, coef(one, w))) + '.',
    ];
    steps.push(vStep);
    const wVal = div(one.k, coef(one, w));

    // back-substitute into whichever original equation is simpler
    const backEq = Math.abs(num(coef(e1, u))) <= Math.abs(num(coef(e2, u))) ? e1 : e2;
    const backTag = backEq === e1 ? '①' : '②';
    const back = backSteps(backEq, backTag, w, wVal, u, stage, letters);
    steps.push(...back);
    const sol = { [w]: wVal, [u]: div(sub(backEq.k, mul(coef(backEq, w), wVal)), coef(backEq, u)) };
    if (stage < 3) {
      const other = backEq === e1 ? e2 : e1;
      steps.push(checkStep(other, sol, backEq === e1 ? '②' : '①', letters));
    }

    return { method: 'elimination', target: u, steps, sol };
  }

  /** Put a known value back into an equation, then solve for the other letter. */
  function backSteps(e, tag, known, val, unknown, stage = 3, letters = ['x', 'y']) {
    const cK = coef(e, known), cU = coef(e, unknown);
    const prod = mul(cK, val);
    const shown = (p) => [T(p), T(cU, unknown)];
    const right = { value: prod };
    const traps = [
      { value: val, trap: 'sub-coefficient', why: qText(cK) + known + ' means ' + qText(cK) + ' × ' + known + '. Multiply: ' + qText(cK) + ' × ' + qText(val) + '.' },
      { value: neg(prod), trap: 'sub-sign', why: 'The sign is wrong. A plus times a minus gives a minus. Two minuses give a plus. Work out ' + qText(cK) + ' × ' + qText(val) + '.' },
    ];
    const s1 = {
      kind: 'line',
      name: 'back-line',
      prompt: stage < 3 ? 'Now ' + unknown + '. Put ' + known + ' = ' + qText(val) + ' into ' + tag + '. Which line?' : 'Put ' + known + ' = ' + qText(val) + ' into ' + tag + '. Which line do you get?',
      ladder: [
        'Write ' + qText(val) + ' where ' + known + ' is in ' + tag + '. Leave the rest of the line as it is.',
        'Multiply the number in front of ' + known + ' by ' + qText(val) + '. Mind the sign.',
        qText(cK) + ' × ' + qText(val) + ' = ' + qText(prod) + '. The line is ' + dispHTML({ L: shown(prod), R: [T(e.k)] }) + '.',
      ],
      tag: known + ' = ' + qText(val) + ' in ' + tag,
      because: 'Swap ' + known + ' for ' + qText(val) + '. Then ' + qText(cK) + ' × ' + qText(val) + ' = ' + qText(prod) + '. Everything else stays the same.',
      answer: E({ [unknown]: cU }, sub(e.k, prod)),
      mustMatch: { [unknown]: cU },
      options: choices(right, traps, sameQ).map((o) => ({ ...o, disp: { L: shown(o.value), R: [T(e.k)] } })),
      dispRight: { L: shown(prod), R: [T(e.k)] },
    };
    const rest = sub(e.k, prod);
    const s2 = valueStep(cU, unknown, rest, {
      context: MathLab.mathHTML(sideHTML(shown(prod)) + ' = ' + qHTML(e.k)),
    });
    s2.name = 'back-value';
    s2.ladder = [
      'Get ' + qText(cU) + unknown + ' on its own. The plain number must cross the = sign.',
      'A number that crosses the = sign changes its sign. Then divide by the number in front of ' + unknown + '.',
      qText(e.k) + ' − (' + qText(prod) + ') = ' + qText(rest) + '. Then ÷ ' + qText(cU) + ' gives ' + qText(div(rest, cU)) + '.',
    ];
    if (stage < 3) s2.prompt = unknown + ' = ?';
    s2.because = 'Move ' + qText(prod) + ' to the other side. Its sign flips. ' + qText(cU) + unknown + ' = ' + qText(e.k) + ' − (' + qText(prod) + ') = ' + qText(rest) +
      '. Then divide by ' + qText(cU) + ': ' + unknown + ' = ' + qText(div(rest, cU)) + '.';
    // the extra slip here: moving the number across without changing its sign
    s2.options = choices({ value: div(rest, cU) }, [
      { value: div(add(e.k, prod), cU), trap: 'move-sign', why: 'The sign did not flip. A number that crosses the = sign changes its sign. Moving ' + qText(prod) + ' makes it ' + qText(neg(prod)) + '.' },
      ...s2.options.filter((o) => !o.ok),
    ], sameQ);
    if (stage === 2) {
      // one step: she does "put it in, then solve" on paper and picks the value
      return [{
        kind: 'value', v: unknown, name: 'back-value',
        prompt: 'Now ' + unknown + '. Put ' + known + ' = ' + qText(val) + ' into ' + tag + '. What is ' + unknown + '?',
        showContext: true,
        context: dispHTML(layoutStd(e, letters)),
        because: s1.because + ' ' + s2.because,
        answer: div(rest, cU),
        options: s2.options,
        ladder: [
          'Write ' + qText(val) + ' where ' + known + ' is in ' + tag + '. Multiply first.',
          'Then get ' + qText(cU) + unknown + ' on its own. A number that crosses the = sign changes its sign.',
          qText(prod) + ' goes across: ' + qText(e.k) + ' − (' + qText(prod) + ') = ' + qText(rest) + '. ' + qText(rest) + ' ÷ ' + qText(cU) + ' = ' + qText(div(rest, cU)) + '.',
        ],
      }];
    }
    return [s1, s2];
  }

  /**
   * Substitution script: eS is "solved = m·free + c", eO is the other line.
   * The steps are exactly where the worksheet errors live: the bracket, the sign in front
   * of it, and collecting like terms with different signs.
   */
  function substitutionScript(eS, eO, solved, free, stage = 3, letters = ['x', 'y']) {
    const m = neg(coef(eS, free));                        // solved = m·free + c
    const c = eS.k;
    const a = coef(eO, free), b = coef(eO, solved);       // a·free + b·solved = k
    const k = eO.k;
    const steps = [];
    const bracket = sideText([T(m, free), T(c)]);
    const bracketHTML = MathLab.mathHTML(sideHTML([T(m, free), T(c)]));
    const order = letters;
    const freeFirst = order.indexOf(free) < order.indexOf(solved);

    // 1. substitute — keep the bracket
    const sub1 = (L) => ({ L, R: [T(k)] });
    const withBracket = freeFirst
      ? sub1([T(a, free), { c: b, v: '(' + bracket + ')', raw: (eq(abs(b), 1) ? '' : qText(abs(b))) + '(' + bracketHTML + ')' }])
      : sub1([{ c: b, v: '(' + bracket + ')', raw: (eq(abs(b), 1) ? '' : qText(abs(b))) + '(' + bracketHTML + ')' }, T(a, free)]);
    const noBracket = freeFirst
      ? sub1([T(a, free), T(mul(b, m), free), T(c)])
      : sub1([T(mul(b, m), free), T(c), T(a, free)]);
    const wrongLetter = { L: [{ c: a, v: '(' + bracket + ')', raw: (eq(abs(a), 1) ? '' : qText(abs(a))) + '(' + bracketHTML + ')' }, T(b, solved)], R: [T(k)] };
    // the numbers she works towards, known up front so every trap can be checked against them
    const solFree = div(sub(k, mul(b, c)), add(a, mul(b, m)));
    // forgot the bracket for real: b stands in front of the first term only, the plain number is left alone
    const dropped = freeFirst ? sub1([T(a, free), T(b, free), T(c)]) : sub1([T(b, free), T(c), T(a, free)]);
    const droppedHolds = eq(add(add(mul(a, solFree), mul(b, solFree)), c), k);
    const droppedSig = (d) => d.L.map((t) => qText(t.c) + (t.v || '')).join(',');
    const subOpts = [
      { disp: withBracket, ok: true },
      // with 1 in front, dropping the bracket changes nothing — so it is no mistake there
      eq(b, 1) ? null : { disp: noBracket, ok: false, trap: 'sub-no-bracket', why: 'Keep the bracket. ' + qText(b) + ' multiplies all of (' + bracket + '), not just the first part.' },
      eq(b, 1) || droppedHolds || droppedSig(dropped) === droppedSig(noBracket) ? null
        : { disp: dropped, ok: false, trap: 'sub-bracket-forgotten', why: 'You left the bracket out. Put all of ' + bracket + ' in a bracket, with ' + qText(b) + ' in front.' },
      { disp: wrongLetter, ok: false, trap: 'sub-wrong-letter', why: 'Wrong letter. Swap out ' + solved + ', the letter ① tells you about. Leave ' + free + ' alone.' },
    ].filter(Boolean);
    const exprHTML = (terms) => MathLab.mathHTML(solved + ' = ' + sideHTML(terms));
    const lineHTML = (e, how) => dispHTML(how === 'own' ? layoutFor(e, solved) : layoutStd(e, order));
    if (stage < 3) {
      // 1. which line already has a letter on its own
      steps.push({
        kind: 'pick',
        name: 'which-line',
        prompt: 'Which line already has a letter on its own?',
        options: [
          { value: 1, label: '① &nbsp;' + lineHTML(eS, 'own'), ok: true,
            because: 'Yes. In ① ' + solved + ' stands alone on the left of the = sign.' },
          { value: 2, label: '② &nbsp;' + lineHTML(eO, 'std'), ok: false, trap: 'which-line',
            why: 'In ② ' + letters[0] + ' and ' + letters[1] + ' sit together on the left. Look for the line where one letter stands alone.' },
        ],
        ladder: [
          'Look at both lines. In one of them, a letter stands alone on the left of the = sign.',
          'In the other line, ' + letters[0] + ' and ' + letters[1] + ' are added or taken away together on the left.',
          'Line ① has ' + solved + ' on its own.',
        ],
      });
      // 2. what is that letter
      const exprT = (terms) => ({ value: terms, label: exprHTML(terms) });
      const slips = [
        { terms: [T(neg(m), free), T(c)], trap: 'isolate-sign', why: 'The sign in front of ' + free + ' is wrong. Read ① again and copy the sign.' },
        { terms: [T(m, free), T(neg(c))], trap: 'isolate-sign', why: 'The sign of the plain number is wrong. Read ① again and copy the sign.' },
        { terms: [T(m, free)], trap: 'isolate-dropped', why: 'You left out the plain number. ' + solved + ' equals the whole right side of ①.' },
        { terms: [T(c)], trap: 'isolate-dropped', why: 'You left out the ' + free + '-term. ' + solved + ' equals the whole right side of ①.' },
      ];
      const seen2 = new Set([sideText([T(m, free), T(c)])]);
      const opts2 = [{ ...exprT([T(m, free), T(c)]), ok: true, because: 'Yes. ① says ' + solved + ' = ' + bracket + '.' }];
      for (const sl of slips) {
        const key = sideText(sl.terms);
        if (seen2.has(key) || opts2.length >= 4) continue;
        seen2.add(key);
        opts2.push({ ...exprT(sl.terms), ok: false, trap: sl.trap, why: sl.why });
      }
      steps.push({
        kind: 'pick',
        name: 'what-is-letter',
        prompt: 'In ①, what is ' + solved + '?',
        options: opts2,
        ladder: [
          'Read line ①. Everything on the right of the = sign is what ' + solved + ' equals.',
          'Copy it exactly. Each sign stays with its number.',
          solved + ' = ' + bracket + '.',
        ],
      });
    }
    steps.push({
      kind: 'show',
      name: 'put-in',
      prompt: stage < 3 ? 'Put it into ② in place of ' + solved + '. Which line?' : 'Which line is ② once ' + solved + ' is written the way ① says?',
      tag: 'put ① into ②',
      because: '① says ' + solved + ' is the same as ' + bracket + '. Put that whole bracket where ' + solved + ' was. Now only ' + free + ' is left.',
      options: subOpts,
      answer: tidy(E({ [free]: add(a, mul(b, m)) }, sub(k, mul(b, c)))),
      written: withBracket,
      ladder: [
        'Look at ②. Find the ' + solved + ' in it.',
        'Write what ' + solved + ' equals in its place. The whole thing goes in a bracket.',
        '② becomes ' + dispHTML(withBracket) + '.',
      ],
    });

    // 2. expand
    const bm = mul(b, m), bc = mul(b, c);
    const expRight = freeFirst ? [T(a, free), T(bm, free), T(bc)] : [T(bm, free), T(bc), T(a, free)];
    const expTraps = [
      { L: freeFirst ? [T(a, free), T(bm, free), T(neg(bc))] : [T(bm, free), T(neg(bc)), T(a, free)], trap: 'expand-sign',
        why: 'The sign is wrong. The number in front of the bracket multiplies every term: ' + qText(b) + ' × ' + qText(c) + ' = ' + qText(bc) + '.' },
      { L: freeFirst ? [T(a, free), T(bm, free), T(c)] : [T(bm, free), T(c), T(a, free)], trap: 'expand-first-only',
        why: 'You missed the second term. Multiply it too: ' + qText(b) + ' × ' + qText(c) + '.' },
      { L: freeFirst ? [T(a, free), T(m, free), T(bc)] : [T(m, free), T(bc), T(a, free)], trap: 'expand-skip-term',
        why: qText(b) + ' multiplies the ' + free + '-term too. ' + qText(b) + ' × ' + qText(m) + free + ' = ' + qText(bm) + free + '.' },
    ];
    // keep only traps that differ from the right line AND from each other
    const sig = (terms) => terms.map((t) => qText(t.c) + (t.v || '')).join(',');
    const seenExp = new Set([sig(expRight)]);
    const expKeep = expTraps.filter((t) => { const k = sig(t.L); if (seenExp.has(k)) return false; seenExp.add(k); return true; });
    steps.push({
      kind: 'show',
      name: 'open',
      prompt: stage < 3 ? 'Open the bracket.' : 'Multiply out the bracket. What do you get?',
      tag: 'open the bracket',
      ladder: [
        'Multiply the number outside the bracket by each term inside it.',
        'Do it twice: once for the ' + free + '-term, once for the plain number. Watch the signs.',
        qText(b) + ' × ' + qText(m) + free + ' = ' + qText(bm) + free + ' and ' + qText(b) + ' × ' + qText(c) + ' = ' + qText(bc) + '.',
      ],
      because: qText(b) + ' multiplies BOTH terms. ' + qText(b) + ' × ' + qText(m) + free + ' = ' + qText(bm) + free + ' and ' + qText(b) + ' × ' + qText(c) + ' = ' + qText(bc) + '.',
      options: [{ disp: { L: expRight, R: [T(k)] }, ok: true },
        ...expKeep.map((t) => ({ disp: { L: t.L, R: [T(k)] }, ok: false, trap: t.trap, why: t.why }))],
      answer: tidy(E({ [free]: add(a, bm) }, sub(k, bc))),
      written: { L: expRight, R: [T(k)] },
    });

    // 3. collect the like terms
    const tot = add(a, bm);
    const colTraps = [];
    if (sign(a) !== sign(bm)) {
      const first = freeFirst ? a : bm;
      const slip = Q(sign(first) * (Math.abs(num(a)) + Math.abs(num(bm))) * a.d * bm.d, a.d * bm.d);
      colTraps.push({ c: slip, trap: 'collect-sign', why: 'That is not the sum. Use a number line. Start at ' + qText(freeFirst ? a : bm) + ', then move ' + qText(freeFirst ? bm : a) + '.' });
    }
    colTraps.push({ c: neg(tot), trap: 'collect-flip', why: qText(freeFirst ? a : bm) + ' and ' + qText(freeFirst ? bm : a) + ' together make ' + qText(tot) + '. The sign of your answer is the other way round.' });
    colTraps.push({ c: mul(a, bm), trap: 'collect-multiply', why: 'Add like terms. Don\'t multiply them. Work out ' + qText(a) + ' + (' + qText(bm) + ').' });
    const colRight = [T(tot, free), T(bc)];
    const colOpts = [{ disp: { L: colRight, R: [T(k)] }, ok: true }];
    for (const t of colTraps) {
      if (eq(t.c, tot) || colOpts.some((o) => eq(o.disp.L[0].c, t.c))) continue;
      colOpts.push({ disp: { L: [T(t.c, free), T(bc)], R: [T(k)] }, ok: false, trap: t.trap, why: t.why });
    }
    steps.push({ kind: 'show', name: 'collect', prompt: stage < 3 ? 'Collect the ' + free + ' terms.' : 'Collect the ' + free + '-terms. Put them together.', tag: 'collect', options: colOpts,
      ladder: [
        'Find the terms with ' + free + ' in them. Put them together.',
        'Add the numbers in front of ' + free + '. Their signs count. The plain number stays as it is.',
        qText(a) + ' + (' + qText(bm) + ') = ' + qText(tot) + ', so ' + qText(tot) + free + '.',
      ],
      because: qText(a) + free + ' and ' + qText(bm) + free + ' are like terms (same letter). So ' + qText(a) + ' + (' + qText(bm) + ') = ' + qText(tot) + '.',
      answer: tidy(E({ [free]: tot }, sub(k, bc))), written: { L: colRight, R: [T(k)] } });

    // 4. move the number across
    const rhs = sub(k, bc);
    const moveOpts = [{ disp: { L: [T(tot, free)], R: [T(rhs)] }, ok: true }];
    if (!isZero(bc)) {
      moveOpts.push({ disp: { L: [T(tot, free)], R: [T(add(k, bc))] }, ok: false, trap: 'move-sign',
        why: 'The sign did not flip. Moving ' + qText(bc) + ' to the other side changes its sign. Work out ' + qText(k) + ' − (' + qText(bc) + ').' });
      steps.push({ kind: 'show', name: 'move', prompt: stage < 3 ? 'Get the ' + free + ' term on its own. Which line?' : 'Move the number to the other side.', tag: 'move the number', options: moveOpts,
        ladder: [
          'The ' + free + ' term must stand alone on the left. Which number is in the way?',
          'A number that crosses the = sign changes its sign.',
          qText(bc) + ' moves across. ' + qText(k) + ' − (' + qText(bc) + ') = ' + qText(rhs) + '.',
        ],
        because: qText(bc) + ' moves across, so its sign flips. ' + qText(k) + ' − (' + qText(bc) + ') = ' + qText(rhs) + '.',
        answer: E({ [free]: tot }, rhs), written: { L: [T(tot, free)], R: [T(rhs)] } });
    }

    const valStep = valueStep(tot, free, rhs, { prompt: stage < 3 ? free + ' = ?' : undefined });
    valStep.name = 'value-free';
    valStep.ladder = [
      qText(tot) + free + ' means ' + qText(tot) + ' × ' + free + '. Undo the multiply.',
      'Divide both sides by the number in front of ' + free + '.',
      qText(rhs) + ' ÷ ' + qText(tot) + ' = ' + qText(div(rhs, tot)) + '. So ' + free + ' = ' + qText(div(rhs, tot)) + '.',
    ];
    steps.push(valStep);
    const fVal = div(rhs, tot);

    if (stage === 2) {
      // steps 4 to 6 in one: open, collect, move, divide. She does them on paper and picks x.
      const iOpen = steps.findIndex((x) => x.name === 'open');
      steps.splice(iOpen, steps.length - iOpen);
      const slipsX = [
        { value: div(add(k, bc), tot), trap: 'move-sign', why: 'The sign did not flip. A number that crosses the = sign changes its sign.' },
        { value: neg(fVal), trap: 'value-sign', why: 'The sign at the end is wrong. A minus divided by a plus gives a minus. Work out the sign first, then divide.' },
        eq(b, 1) || eq(add(a, m), 0) ? null : { value: div(sub(k, c), add(a, m)), trap: 'sub-no-bracket', why: 'Keep the bracket when you open it. The number in front multiplies both terms.' },
        { value: div(sub(k, mul(b, c)), a), trap: 'collect-skip', why: 'You divided too early. First add up all the ' + free + '-terms. Then divide.' },
      ];
      steps.push({
        kind: 'value', v: free, name: 'solve-free',
        prompt: 'Solve for ' + free + '. What is ' + free + '?',
        showContext: true,
        context: dispHTML(withBracket),
        because: 'Open the bracket, collect the ' + free + '-terms, move the number across and divide: ' + qText(tot) + free + ' = ' + qText(rhs) + ', so ' + free + ' = ' + qText(fVal) + '.',
        answer: fVal,
        options: choices({ value: fVal }, slipsX, sameQ),
        ladder: [
          'Open the bracket first. Then collect the ' + free + '-terms.',
          'Move the plain number across the = sign. Its sign flips. Then divide.',
          'The line becomes ' + qText(tot) + free + ' = ' + qText(rhs) + '. ' + qText(rhs) + ' ÷ ' + qText(tot) + ' = ' + qText(fVal) + '.',
        ],
      });
    }

    // 5. back into ①
    const sVal = add(mul(m, fVal), c);
    const prod = mul(m, fVal);
    steps.push({
      kind: 'value',
      v: solved,
      name: 'value-solved',
      prompt: stage < 3 ? 'Now ' + solved + '. Put ' + free + ' = ' + qText(fVal) + ' into the line with ' + solved + ' on its own.'
        : 'Now put ' + free + ' = ' + qText(fVal) + ' back into ①. So ' + solved + ' = ?',
      ladder: [
        'Use line ①. Write ' + qText(fVal) + ' where ' + free + ' is.',
        'Multiply first. Then add the plain number. Mind the signs.',
        qText(m) + ' × ' + qText(fVal) + ' = ' + qText(prod) + '. Then add ' + qText(c) + '. ' + solved + ' = ' + qText(sVal) + '.',
      ],
      because: qText(m) + ' × ' + qText(fVal) + ' = ' + qText(prod) + '. Then add ' + qText(c) + '. That gives ' + qText(sVal) + '.',
      showContext: true,
      context: MathLab.mathHTML(solved + ' = ' + sideHTML([{ c: m, v: '(' + qText(fVal) + ')', raw: (eq(abs(m), 1) ? '' : qText(abs(m))) + '(' + qHTML(fVal) + ')' }, T(c)])),
      answer: sVal,
      options: choices({ value: sVal }, [
        { value: add(neg(prod), c), trap: 'sub-sign', why: 'The sign is wrong. ' + qText(m) + ' × ' + qText(fVal) + ' = ' + qText(prod) + '. Same signs give a plus, different signs give a minus.' },
        { value: add(fVal, c), trap: 'sub-coefficient', why: 'You did not multiply. ' + qText(m) + free + ' means ' + qText(m) + ' × ' + free + '. Multiply the ' + qText(m) + ' by what ' + free + ' is.' },
        { value: sub(prod, c), trap: 'value-sign', why: 'Then add ' + qText(c) + ': ' + qText(prod) + ' + (' + qText(c) + ').' },
      ], sameQ),
    });

    const sol = { [free]: fVal, [solved]: sVal };
    if (stage < 3) steps.push(checkStep(eO, sol, '②', letters));
    return { method: 'substitution', steps, sol };
  }

  /** "6(6) − 5(−1) = 36 + 5 = 41 ✓": each part worked out, then added up. Shown, then confirmed with one tap. */
  function checkWorked(e, sol, tag, letters = ['x', 'y']) {
    const vs = letters.filter((v) => !isZero(coef(e, v)));
    const body = vs.map((v, i) => {
      const c = coef(e, v);
      const val = qNice(sol[v]);
      // a 1 in front is not written: show the value alone, in brackets only when it is negative
      const body1 = eq(abs(c), 1) ? (sol[v].n < 0 ? '(' + val + ')' : val) : qNice(abs(c)) + '(' + val + ')';
      return (i ? (c.n < 0 ? ' ' + MINUS + ' ' : ' + ') : (c.n < 0 ? MINUS : '')) + body1;
    }).join('');
    const parts = vs.map((v) => mul(coef(e, v), sol[v]));
    const sums = parts.map((p, i) => (i ? (p.n < 0 ? ' ' + MINUS + ' ' + qNice(abs(p)) : ' + ' + qNice(p)) : qNice(p))).join('');
    const total = lhsAt(e, sol);
    const holds = eq(total, e.k);
    const mid = body === sums ? '' : ' = ' + sums;     // all ones: the sum is the line itself, do not say it twice
    return { html: '<div class="' + (holds ? 'ok' : 'no') + '">' + tag + ' &nbsp;' + body + mid + ' = ' + qNice(total) + (holds ? ' ✓' : ' ✗') + '</div>', total, parts };
  }

  /** The last micro step: look at the numbers in one original equation, confirm they come out right. */
  function checkStep(e, sol, tag, letters = ['x', 'y']) {
    const w = checkWorked(e, sol, tag, letters);
    return {
      kind: 'pick', confirm: true, name: 'check', eq: e, tag: tag,
      prompt: 'Check in ' + tag + '. Do the numbers work?',
      showContext: true,
      context: w.html,
      options: [{ value: 'yes', label: 'Yes, it works ✓', ok: true,
        because: 'Both sides are ' + qNice(e.k) + '. Your ' + letters[0] + ' and ' + letters[1] + ' work in ' + tag + '.' }],
      ladder: [
        'Put your ' + letters[0] + ' and ' + letters[1] + ' into ' + tag + ' in place of the letters.',
        'Multiply each number in front by its value. Then add the results.',
        'Both sides should come to ' + qNice(e.k) + '.',
      ],
    };
  }

  /**
   * Give every option and every step its HTML, whatever kind it is, so an app renders one
   * shape: step.options[i].html, step.writtenHTML (what goes into the working once done).
   */
  /** One plain sentence per step: why we do it, said before the question. A step can bring its own (the story's words). */
  const WHY = {
    'which-line': 'One line already tells you what one letter is. Start with that line.',
    'what-is-letter': 'Say what that letter equals. Then you can swap it into the other line.',
    'put-in': 'Now the other line gets only one letter. Swap in what you just found.',
    'open': 'The number outside a bracket multiplies everything inside it. Open the bracket.',
    'collect': 'Add the matching letters together, so only one is left.',
    'move': 'Letters go on one side. Plain numbers go on the other.',
    'value-free': 'One letter has a number in front of it. Divide to find the letter.',
    'solve-free': 'Open the bracket, add the matching letters, then find the letter.',
    'value-solved': 'You know one letter now. Use it to find the other one.',
    'check': 'Always check. Put both answers into the other line. It must come out right.',
    'which-letter': 'We make one letter vanish. Pick the letter that is quicker to get rid of.',
    'multipliers': 'A letter can only vanish if its numbers match in both lines. Find what to multiply by.',
    'scale': 'Multiply every part of the line. The number after the equals sign too.',
    'add-or-take': 'Same signs: take the lines away. Different signs: add them.',
    'combine': 'Now do it. One letter disappears.',
    'value-first': 'Only one letter is left. Divide to find it.',
    'back-line': 'Put that answer into one of the first lines. Then the other letter is easy to find.',
    'back-value': 'Now find the other letter.',
  };

  function present(step) {
    step = step.why ? step : { ...step, why: WHY[step.name] };
    const opts = step.options.map((o) => {
      let html;
      if (step.kind === 'pick') html = o.label;
      else if (step.kind === 'value') html = MathLab.mathHTML(step.v) + ' = ' + qHTML(o.value);
      else if (o.disp) html = dispHTML(o.disp);
      else html = dispHTML(step.layout(o.value));
      // the right option carries the reason it is right — shown when it is picked
      return { ...o, html, why: o.ok ? (o.because || step.because || o.why) : o.why };
    });
    let writtenHTML = '';
    if (step.kind === 'value') writtenHTML = MathLab.mathHTML(step.v) + ' = ' + qHTML(step.answer);
    else if (step.kind === 'eq') writtenHTML = dispHTML(step.layout(step.answer));
    else if (step.kind === 'line') writtenHTML = dispHTML(step.dispRight);
    else if (step.kind === 'show') writtenHTML = dispHTML(step.written);
    return { ...step, options: opts, writtenHTML };
  }

  /**
   * "① 2(3) + 4(−1) = 2 ✓" — the pair put into the equation, both sides worked out.
   * Seeing LHS and RHS as two numbers that match is what "=" means; a solution is the
   * pair that makes BOTH come out equal.
   */
  function checkHTML(e, sol, order = varsOf(e), tag = '', fmt = qNice) {
    const parts = [];
    order.forEach((v) => {
      const c = coef(e, v);
      if (isZero(c)) return;
      const val = sol[v];
      const mag = abs(c);
      const body = (eq(mag, 1) ? '' : fmt(mag)) + '(' + fmt(val) + ')';
      parts.push((parts.length ? (c.n < 0 ? ' ' + MINUS + ' ' : ' + ') : (c.n < 0 ? MINUS : '')) + body);
    });
    const lhs = lhsAt(e, sol);
    const ok = eq(lhs, e.k);
    return '<div class="' + (ok ? 'ok' : 'no') + '">' + (tag ? tag + ' &nbsp;' : '') + parts.join('') + ' = ' + fmt(lhs) +
      (ok ? ' ✓' : ' — but it should be ' + fmt(e.k) + ' ✗') + '</div>';
  }

  /** The same check, but in the arrangement the kid saw: "837.10 = 60 + 40.90(19) = 837.10 ✓". */
  function checkDispHTML(d, sol, tag = '', fmt = qNice) {
    const side = (terms) => {
      let val = Q(0);
      const parts = [];
      terms.forEach((t) => {
        const c = R(t.c);
        if (isZero(c) && terms.length > 1) return;
        const v = t.v && sol[t.v];
        const mag = abs(c);
        const body = v ? (eq(mag, 1) ? '' : fmt(mag)) + (eq(mag, 1) ? fmt(v) : '(' + fmt(v) + ')') : fmt(mag);
        parts.push((parts.length ? (c.n < 0 ? ' ' + MINUS + ' ' : ' + ') : (c.n < 0 ? MINUS : '')) + body);
        val = add(val, v ? mul(c, v) : c);
      });
      const lone = terms.length === 1 && eq(R(terms[0].c), 1) && terms[0].v;
      return { text: parts.join(''), val, lone, konst: terms.every((t) => !t.v) };
    };
    const l = side(d.L), r = side(d.R);
    const ok = eq(l.val, r.val);
    // c = 646 · 34(19) = 646 · 12 — each side read the way it is written
    const show = (sd, terms) => (sd.konst ? fmt(sd.val) : sd.lone ? terms[0].v + ' = ' + fmt(sd.val) : sd.text + ' = ' + fmt(sd.val));
    return '<div class="' + (ok ? 'ok' : 'no') + '">' + (tag ? tag + ' &nbsp;' : '') + show(l, d.L) + (ok ? ', and ' : ', but ') + show(r, d.R) + (ok ? ' ✓' : ' ✗') + '</div>';
  }

  const sumC = (terms) => terms.reduce((acc, t) => add(acc, t.c), Q(0));

  /* ================= pictures of an answer (Line Lab, Crossing) =================
     Every wrong option, and every typed or tapped answer, can be drawn: a spec Grid.mark draws (see shared/README.md).
     Built here from the answer's own numbers and words, so tools/check-linear.mjs can read them. Plain floats. */

  const fl = (v) => (v === undefined || v === null ? 0 : typeof v === 'number' ? v : num(v));
  const Pic = {
    point: (p) => ({ kind: 'point', at: { x: fl(p.x), y: fl(p.y) } }),
    tag: (at, text) => ({ kind: 'tag', at, text }),
    /** The whole line through P that goes dx across for dy up (dx 0: straight up). */
    through: (P, dx, dy) => ({ kind: 'line', through: { x: fl(P.x), y: fl(P.y) }, dx, dy }),
    /** a·x + b·y = k, or null when it has no x and no y */
    line(e) {
      const a = fl(coef(e, 'x')), b = fl(coef(e, 'y')), k = fl(e.k);
      if (a === 0 && b === 0) return null;
      return b === 0 ? Pic.through({ x: k / a, y: 0 }, 0, 1) : Pic.through({ x: 0, y: k / b }, b, -a);
    },
    /** y = mx + c */
    mc: (m, c) => (fl(m) === 0 ? Pic.through({ x: 0, y: fl(c) }, 1, 0) : Pic.through({ x: 0, y: fl(c) }, R(m).d, R(m).n)),
    /** the line she drew through two dots */
    twoDots: (p, q) => Pic.through(p, q.x - p.x, q.y - p.y),
  };

  /** Which of two lines is the point on? 'both' | 'A' | 'B' | 'none' (exact, so a fraction is no problem). */
  function onWhich(e1, e2, p) {
    const P = { x: R(p.x), y: R(p.y) };
    const a = satisfies(e1, P), b = satisfies(e2, P);
    return a && b ? 'both' : a ? 'A' : b ? 'B' : 'none';
  }
  /** "Your point is on line A, but not on line B." (the lines are named by `names`), '' when it is on both. */
  function missSentence(e1, e2, p, names = ['A', 'B']) {
    const w = onWhich(e1, e2, p);
    if (w === 'both') return '';
    if (w === 'none') return 'Your point is on neither line.';
    return 'Your point is on line ' + (w === 'A' ? names[0] + ', but not on line ' + names[1] : names[1] + ', but not on line ' + names[0]) + '.';
  }

  /** One short sentence on what her drawing does differently from the right one (WRITING.md). '' when it is the same, or words. */
  function see(yours, right) {
    if (!yours || !right || yours.kind !== right.kind) return '';
    const e = 1e-9;
    if (yours.kind === 'line') {
      const slope = (d) => (d.dx === 0 ? Infinity : d.dy / d.dx);
      const a = slope(yours), b = slope(right);
      const way = (v) => (v === Infinity ? 'goes straight up' : Math.abs(v) < e ? 'is flat' : v > 0 ? 'goes up' : 'goes down');
      if (a === b || Math.abs(a - b) < e) {
        const cut = (d, v) => (v === Infinity ? d.through.x : d.through.y - d.through.x * v);
        const ca = cut(yours, a), cb = cut(right, b);
        if (Math.abs(ca - cb) < e) return '';
        return 'Your line runs the same way, but it sits ' + (a === Infinity ? (ca > cb ? 'further right' : 'further left') : ca > cb ? 'higher up' : 'lower down') + '.';
      }
      if (way(a) !== way(b)) return 'Your line ' + way(a) + '. The right one ' + way(b) + '.';
      return 'Your line is ' + (Math.abs(a) > Math.abs(b) ? 'steeper' : 'flatter') + ' than the right one.';
    }
    if (yours.kind === 'point') {
      const dx = yours.at.x - right.at.x, dy = yours.at.y - right.at.y;
      const bits = [];
      if (Math.abs(dx) > e) bits.push(Math.abs(dx) + (dx > 0 ? ' right' : ' left'));
      if (Math.abs(dy) > e) bits.push(Math.abs(dy) + (dy > 0 ? ' up' : ' down'));
      return bits.length ? 'Your dot is ' + bits.join(' and ') + ' from the right one.' : '';
    }
    return '';
  }

  /** Typed gradient and y-intercept (Line Lab ① ②): her line y = gm·x + gc beside the right one y = m·x + c. */
  function readPicture(m, c, gm, gc) {
    const yours = Pic.mc(gm, gc), right = Pic.mc(m, c);
    return { yours, right, see: see(yours, right) };
  }

  /** The four kinds of line in Line Lab ⑤. Each kind carries its own line, built from its words. k ≠ 0. */
  const SPECIAL_LABELS = {
    v: 'Vertical (straight up and down)',
    h: 'Horizontal (flat)',
    o: 'Slanted, through the origin',
    s: 'Slanted, not through the origin',
  };
  function specialKinds(k) {
    const line = {
      v: vertical(k), h: horizontal(k),
      o: lineMC(pick(SLOPES.whole), 0), s: lineMC(pick(SLOPES.whole), k),
    };
    return Object.keys(SPECIAL_LABELS).map((key) => ({ key, label: SPECIAL_LABELS[key], e: line[key], draw: Pic.line(line[key]) }));
  }

  /** Crossing ③: the five things the orange point can be. */
  const CROSS_LABELS = ['where the two lines cross', 'where line A crosses the x-axis', 'where line A crosses the y-axis',
    'where line B crosses the x-axis', 'where line B crosses the y-axis'];
  /** Where that thing is, drawn: a dot. A line that never meets the axis says so in words. */
  function crossDraw(label, e1, e2, sol) {
    if (label === CROSS_LABELS[0]) return Pic.point(sol);
    const e = /line A/.test(label) ? e1 : e2;
    const v = /x-axis/.test(label) ? xIntercept(e) : yIntercept(e);
    if (!v) return Pic.tag({ x: 0, y: -5 }, 'never meets it');
    return /x-axis/.test(label) ? Pic.point({ x: v, y: 0 }) : Pic.point({ x: 0, y: v });
  }

  /** Crossing ④: how many solutions. A claim is a name, so it is drawn as the words she picked. */
  const COUNT_LABELS = { one: 'Exactly one', none: 'None', infinite: 'Infinitely many' };
  const COUNT_AT = { one: -3.6, none: -4.4, infinite: -5.2 };   // one row each, so a claim and the right answer never sit on top of each other
  const countDraw = (key) => Pic.tag({ x: 0, y: COUNT_AT[key] }, COUNT_LABELS[key]);

  /**
   * Crossing ⑤: is the point `cand` the solution of the pair? "Yes" draws the point she called the solution; "No" is a word.
   * `right` is what the picture should show: the point itself when it works, the true crossing when it does not.
   */
  function checkPicture(e1, e2, sol, cand) {
    const works = satisfies(e1, cand) && satisfies(e2, cand);
    return {
      works,
      yes: Pic.point(cand),
      no: Pic.tag({ x: 0, y: -5 }, 'No'),
      right: Pic.point(works ? cand : sol),
    };
  }

  return {
    Pic, onWhich, missSentence, see, readPicture, SPECIAL_LABELS, specialKinds, CROSS_LABELS, crossDraw, COUNT_LABELS, countDraw, checkPicture,
    gcd, lcm, Q, add, sub, mul, div, neg, eq, isZero, isInt, num, abs, sign,
    parseNumber, qText, qHTML, qNice, money, fracHTML, MINUS,
    E, std, coef, scale, addEq, subEq, tidy, satisfies, lhsAt, equivalent, identical, solve2, varsOf,
    layoutStd, layoutZero, layoutFor, layoutLine, dispHTML, dispText, dispNice, dispMoney, qMoney, sideHTML, sideText, sideNice, show, T,
    parseLinear, parseEquation,
    lineMC, vertical, horizontal, normal, gradient, yIntercept, xIntercept, sameLine, SLOPES,
    mcLine, interceptLine, graphPair, elimPair, subPair, specialPair,
    eliminationScript, substitutionScript, valueStep, choices, present, checkHTML, checkDispHTML,
  };
})();
