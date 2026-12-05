/* mathlab coord — exact coordinate geometry, and the rounds of Point Lab.

   Pure: nothing here touches the DOM, so tools/check-coord.mjs plays every round in node.
   Depends on MathLab (random helpers) and Linear (exact fractions Q).

   Exact maths only. A length is a surd { k, r } meaning k√r with r square-free, so √68 and
   2√17 are the same object. A gradient is a fraction Q, or UNDEF for a straight-up line —
   never Infinity, because Infinity === Infinity would make two different mistakes look right.

   Every round is built backwards: pick the answer (the step, the middle, the type of
   triangle), then place the points that give it. Each question in a round lists its options
   with a `val`, so the checker can prove the one marked ok is the only one equal to the truth. */

const Coord = (() => {
  const { rnd, pick, shuffle } = MathLab;
  const L = Linear;
  const { Q } = L;
  const MINUS = '−';

  /* ================= exact maths ================= */

  /** N = k²·r with r square-free. The length √N as a surd. */
  function sqfree(N) {
    if (!Number.isInteger(N) || N < 0) throw new Error('sqfree needs a whole number ≥ 0, got ' + N);
    if (N === 0) return { k: 0, r: 1 };
    let k = 1, r = N;
    for (let f = 2; f * f <= r; f++) while (r % (f * f) === 0) { r /= f * f; k *= f; }
    return { k, r };
  }
  /** The square of a surd: back to the whole number under one root. */
  const square = (s) => s.k * s.k * s.r;
  /** 2√17, √5, 7. */
  const surdText = (s) => (s.r === 1 ? '' + s.k : (s.k === 1 ? '' : s.k) + '√' + s.r);
  /** √68 as written before simplifying (a whole number when N is a square). */
  const rootText = (N) => (sqfree(N).r === 1 ? '' + sqfree(N).k : '√' + N);

  const dist2 = (A, B) => (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
  const distance = (A, B) => sqfree(dist2(A, B));
  const midpoint = (A, B) => ({ x: Q(A.x + B.x, 2), y: Q(A.y + B.y, 2) });

  const UNDEF = Object.freeze({ undef: true });
  const isUndef = (g) => !!(g && g.undef);
  /** Gradient of AB: y-step over x-step, or UNDEF when the x-step is 0. */
  function gradient(A, B) {
    const dx = B.x - A.x, dy = B.y - A.y;
    if (dx === 0 && dy === 0) throw new Error('gradient of a single point');
    return dx === 0 ? UNDEF : Q(dy, dx);
  }
  const sameGradient = (g, h) => (isUndef(g) || isUndef(h) ? isUndef(g) && isUndef(h) : L.eq(g, h));
  /** The gradient of a line at right angles: flip and change the sign. 0 and undefined pair up. */
  function perpendicular(g) {
    if (isUndef(g)) return Q(0);
    if (L.isZero(g)) return UNDEF;
    return L.div(-1, g);
  }
  const gradientHTML = (g) => (isUndef(g) ? 'undefined' : L.qHTML(g));

  /**
   * What kind of triangle: equal sides from the squared lengths, a right angle by the
   * converse of Pythagoras (the biggest square equals the other two added), at the corner
   * opposite the longest side.
   */
  function triangle(A, B, C) {
    const s = { AB: dist2(A, B), BC: dist2(B, C), CA: dist2(C, A) };
    const isosceles = s.AB === s.BC || s.BC === s.CA || s.CA === s.AB;
    const equilateral = s.AB === s.BC && s.BC === s.CA;
    let rightAt = null;
    if (s.AB === s.BC + s.CA) rightAt = 'C';
    else if (s.BC === s.AB + s.CA) rightAt = 'A';
    else if (s.CA === s.AB + s.BC) rightAt = 'B';
    return { sides: s, isosceles, equilateral, right: rightAt !== null, rightAt };
  }

  /* ================= text ================= */

  const n = (v) => (typeof v === 'object' ? L.qText(v) : v < 0 ? MINUS + -v : '' + v);
  const pt = (p) => '(' + n(p.x) + ', ' + n(p.y) + ')';
  /** "5 − (−2)": a negative after an operator gets a bracket. */
  const br = (v) => ((typeof v === 'object' ? L.sign(v) < 0 : v < 0) ? '(' + n(v) + ')' : n(v));
  const QP = (p) => ({ x: Q(p.x), y: Q(p.y) });
  const inside = (p, r = 5) => Math.abs(p.x) <= r && Math.abs(p.y) <= r;

  /** Two points with B − A = (dx, dy), both inside the grid. */
  function pair(dx, dy, r = 5) {
    const xs = [], ys = [];
    for (let x = -r; x <= r; x++) if (Math.abs(x + dx) <= r) xs.push(x);
    for (let y = -r; y <= r; y++) if (Math.abs(y + dy) <= r) ys.push(y);
    if (!xs.length || !ys.length) throw new Error('step too big for the grid: ' + dx + ', ' + dy);
    const A = { x: pick(xs), y: pick(ys) };
    return [A, { x: A.x + dx, y: A.y + dy }];
  }

  /** Keep the first option for each value; drop traps equal to the truth. */
  function options(list, same) {
    const out = [];
    for (const o of list) {
      if (!o) continue;
      if (out.some((p) => same(p.val, o.val))) continue;
      out.push(o);
    }
    return shuffle(out);
  }
  const sameNum = (a, b) => L.eq(a, b);
  const samePoint = (a, b) => L.eq(a.x, b.x) && L.eq(a.y, b.y);
  const sameTag = (a, b) => a === b;

  /* ================= ① Length of AB ================= */

  const LEGS_WHOLE = [[3, 4], [4, 3], [6, 8], [8, 6], [0, 5], [4, 0]];
  const LEGS_SURD = [[1, 2], [2, 3], [1, 3], [3, 5], [2, 4], [4, 2], [2, 6], [3, 6], [6, 3], [4, 4], [3, 3],
    [2, 8], [8, 2], [4, 6], [6, 4], [1, 5], [5, 1]];

  function distanceRound(stage = 1) {
    const surd = Math.random() < 0.6;
    const [a, b] = pick(surd ? LEGS_SURD : LEGS_WHOLE);
    const dx = a * pick([1, -1]), dy = b * pick([1, -1]);
    const [A, B] = pair(dx, dy);
    const N = a * a + b * b;
    const len = sqfree(N);
    const twoSteps = len.k > 1 && len.r > 1;            // √68 → 2√17 needs its own step
    const shown = stage < 3 && twoSteps ? '√' + N : surdText(len);
    const qs = [];

    if (stage === 1) {
      qs.push({ id: 'xstep', kind: 'num', title: 'x-step: how far across?', truth: a, opts: options([
        { text: '' + a, val: a, ok: true, why: 'Yes. From x = ' + n(A.x) + ' to x = ' + n(B.x) + ' is ' + a + ' across.' },
        { text: '' + b, val: b, trap: 'across-up-swapped', why: 'That is how far up or down. Across goes along the x-axis.' },
        { text: '' + Math.abs(A.x + B.x), val: Math.abs(A.x + B.x), trap: 'added-coords', why: 'You added the x values. Take one away from the other.' },
        { text: '' + (a + 1), val: a + 1, trap: 'counted-dots', why: 'You counted the grid lines, not the gaps. Count the jumps.' },
      ], sameNum) });
      qs.push({ id: 'ystep', kind: 'num', title: 'y-step: how far up or down?', truth: b, opts: options([
        { text: '' + b, val: b, ok: true, why: 'Yes. ' + b + ' up or down. Now you have a right-angled triangle.' },
        { text: '' + a, val: a, trap: 'across-up-swapped', why: 'That is across. Up and down goes along the y-axis.' },
        { text: '' + Math.abs(A.y + B.y), val: Math.abs(A.y + B.y), trap: 'added-coords', why: 'You added the y values. Take one away from the other.' },
        { text: '' + (b + 1), val: b + 1, trap: 'counted-dots', why: 'You counted the grid lines, not the gaps. Count the jumps.' },
      ], sameNum) });
    }

    const lenOpts = [
      { text: shown, val: N, ok: true, why: a + '² + ' + b + '² = ' + (a * a) + ' + ' + (b * b) + ' = ' + N + '. So AB = ' + rootText(N) + '.' },
      { text: '' + (a + b), val: (a + b) ** 2, trap: 'added-legs', why: 'You added the two steps. Square them first, then add: ' + a + '² + ' + b + '².' },
      { text: '' + N, val: N * N, trap: 'forgot-root', why: N + ' is AB². Take the square root to get AB.' },
      a && b ? { text: '√' + (a + b), val: a + b, trap: 'root-of-legs', why: 'Square the steps before you add them: ' + a + '² + ' + b + '² = ' + N + '.' } : null,
    ];
    if (a !== b && a && b) lenOpts.push({ text: rootText(Math.abs(a * a - b * b)), val: Math.abs(a * a - b * b), trap: 'subtracted-squares', why: 'Add the squares, do not take them away: ' + a + '² + ' + b + '².' });
    if (stage === 3 && twoSteps) lenOpts.push({ text: len.k * len.k + '√' + len.r, val: len.k ** 4 * len.r, trap: 'surd-square-out', why: '√' + N + ' = √' + (len.k * len.k) + ' × √' + len.r + '. √' + (len.k * len.k) + ' is ' + len.k + ', not ' + (len.k * len.k) + '.' });
    qs.push({ id: 'length', kind: 'surd', title: stage === 1 ? 'So the length of AB is…' : 'Length of AB?', truth: N, opts: options(lenOpts, sameNum) });

    if (stage < 3 && twoSteps) {
      const k2 = len.k * len.k;
      qs.push({ id: 'simplify', kind: 'surd', title: 'Simplify √' + N + '. (Keep the √, take out the biggest square.)', truth: N, opts: options([
        { text: surdText(len), val: N, ok: true, why: N + ' = ' + k2 + ' × ' + len.r + '. √' + k2 + ' = ' + len.k + '. So √' + N + ' = ' + surdText(len) + '.' },
        { text: k2 + '√' + len.r, val: k2 * k2 * len.r, trap: 'surd-square-out', why: 'You took ' + k2 + ' out. Take out its root: √' + k2 + ' = ' + len.k + '.' },
        { text: '√' + len.r, val: len.r, trap: 'surd-dropped-k', why: 'The ' + k2 + ' cannot vanish. Its root, ' + len.k + ', goes in front.' },
        { text: len.r + '√' + k2, val: len.r * len.r * k2, trap: 'surd-swapped', why: 'The square number comes out. √' + k2 + ' = ' + len.k + ' goes in front, ' + len.r + ' stays under the root.' },
      ], sameNum) });
    }
    return { level: 'distance', stage, A, B, dx, dy, a, b, N, len, twoSteps, qs,
      answer: rootText(N) + (twoSteps ? ' = ' + surdText(len) : '') };
  }

  /* ================= ② Midpoint ================= */

  function middleRound(stage = 1) {
    let M, s, A, B;
    do {
      M = { x: rnd(-4, 4), y: rnd(-4, 4) };
      s = { x: rnd(1, 4) * pick([1, -1]), y: rnd(0, 4) * pick([1, -1]) };
      A = { x: M.x - s.x, y: M.y - s.y };
      B = { x: M.x + s.x, y: M.y + s.y };
    } while (!inside(A) || !inside(B) || M.x === 0 || M.y === 0 || M.x === M.y || s.x === M.x || s.y === M.y);
    const qs = [];
    const plus = (u, v) => n(u) + ' + ' + br(v);
    if (stage === 1) {
      qs.push({ id: 'midx', kind: 'num', title: 'Halfway between x = ' + n(A.x) + ' and x = ' + n(B.x) + '?', truth: M.x, opts: options([
        { text: n(M.x), val: M.x, ok: true, why: '(' + plus(A.x, B.x) + ') ÷ 2 = ' + n(M.x) + '.' },
        { text: n(s.x), val: s.x, trap: 'half-difference', why: 'That is half the gap. It says how far to go, not where you land. Add, then halve.' },
        { text: n(A.x + B.x), val: A.x + B.x, trap: 'no-halve', why: 'You added. Now halve it.' },
      ], sameNum) });
      qs.push({ id: 'midy', kind: 'num', title: 'Halfway between y = ' + n(A.y) + ' and y = ' + n(B.y) + '?', truth: M.y, opts: options([
        { text: n(M.y), val: M.y, ok: true, why: '(' + plus(A.y, B.y) + ') ÷ 2 = ' + n(M.y) + '.' },
        { text: n(s.y), val: s.y, trap: 'half-difference', why: 'That is half the gap. Add the two y values, then halve.' },
        { text: n(A.y + B.y), val: A.y + B.y, trap: 'no-halve', why: 'You added. Now halve it.' },
      ], sameNum) });
    }
    const traps = [
      { p: s, trap: 'half-difference', why: 'You halved the gap. That is how far to go from A, not where M is. Add the x values, then halve.' },
      { p: { x: M.y, y: M.x }, trap: 'coordinates-swapped', why: 'x and y are swapped. x comes first.' },
      { p: { x: A.x + B.x, y: A.y + B.y }, trap: 'no-halve', why: 'You added but did not halve.' },
    ];
    qs.push({ id: 'mid', kind: 'point', title: 'Where is the midpoint M?', truth: QP(M), tap: true, opts: options([
      { text: pt(M), val: QP(M), ok: true, why: 'x: (' + plus(A.x, B.x) + ') ÷ 2 = ' + n(M.x) + '. y: (' + plus(A.y, B.y) + ') ÷ 2 = ' + n(M.y) + '.' },
      ...traps.map((t) => ({ text: pt(t.p), val: QP(t.p), trap: t.trap, why: t.why })),
    ], samePoint) });
    return { level: 'middle', stage, A, B, M, s, qs, answer: 'M = ' + pt(M) };
  }

  /* ================= ③ Midpoint backwards ================= */

  function stepsRound(stage = 1) {
    const quarter = Math.random() < 0.3;
    // the step first, then a start that keeps every point on the grid
    const reach = quarter ? 4 : 2;
    const big = quarter ? 2 : 3;
    const s = { x: rndNZ(big), y: rndNZ(big) };
    const [P] = pair(reach * s.x, reach * s.y);
    const at = (i) => ({ x: P.x + i * s.x, y: P.y + i * s.y });
    const qs = [];
    let goal, given, why, traps;
    if (!quarter) {
      const M = at(1); goal = at(2); given = { P, M };
      why = 'P to M: x-step ' + n(s.x) + ', y-step ' + n(s.y) + '. The same steps again from M land on Q ' + pt(goal) + '.';
      traps = [
        { p: midpoint(P, M), trap: 'midpoint-of-given', why: 'That is halfway between P and M. But M is already the middle. Q is further on.' },
        { p: { x: 2 * P.x - M.x, y: 2 * P.y - M.y }, trap: 'wrong-side', why: 'Wrong side. Q is past M, not behind P.' },
        { p: s, trap: 'step-not-point', why: 'That is the step, not a point. Add the step to M.' },
        { p: { x: P.x + M.x, y: P.y + M.y }, trap: 'added-points', why: 'You added P and M. Go from M with the same steps as P to M.' },
      ];

    } else {
      const E = at(4); goal = at(1); given = { A: P, E };
      why = 'A to E: x-step ' + n(4 * s.x) + ', y-step ' + n(4 * s.y) + '. A quarter of that is ' + n(s.x) + ' and ' + n(s.y) + '. From A that lands on ' + pt(goal) + '.';
      traps = [
        { p: at(2), trap: 'midpoint-not-quarter', why: 'That is the middle: 2 parts out of 4. Go 1 part from A.' },
        { p: s, trap: 'step-not-point', why: 'That is the step, not a point. Add the step to A.' },
        { p: at(3), trap: 'wrong-end', why: 'That is 1 part from E. Start at A.' },
      ];

    }
    qs.push({ id: 'goal', kind: 'point', tap: true, truth: QP(goal),
      title: quarter ? 'AE is cut into 4 equal parts. Where is the first cut after A?' : 'M is the midpoint of PQ. Where is Q?',
      opts: options([
        { text: pt(goal), val: QP(goal), ok: true, why },
        ...traps.map((t) => ({ text: pt(t.p), val: QP(t.p), trap: t.trap, why: t.why })),
      ], samePoint) });
    return { level: 'steps', stage, quarter, P, s, given, goal, qs, A: P, B: quarter ? given.E : given.M, answer: (quarter ? '' : 'Q = ') + pt(goal) };
  }

  /* ================= ④ Gradient ================= */

  function steepRound(stage = 1) {
    const kind = pick(['slope', 'slope', 'slope', 'slope', 'vertical', 'flat']);
    let dx, dy;
    if (kind === 'vertical') { dx = 0; dy = rnd(2, 6) * pick([1, -1]); }
    else if (kind === 'flat') { dx = rnd(2, 6) * pick([1, -1]); dy = 0; }
    else { do { dx = rnd(1, 6) * pick([1, -1]); dy = rnd(1, 6) * pick([1, -1]); } while (Math.abs(dx) === Math.abs(dy)); }
    const [A, B] = pair(dx, dy);
    const g = gradient(A, B);
    const qs = [];
    if (stage === 1) {
      qs.push({ id: 'xstep', kind: 'num', title: 'x-step from A to B? (x of B − x of A)', truth: dx, opts: options([
        { text: n(dx), val: dx, ok: true, why: n(B.x) + ' − ' + br(A.x) + ' = ' + n(dx) + '.' + (dx < 0 ? ' Going left is negative.' : '') },
        { text: n(-dx), val: -dx, trap: 'step-sign', why: 'Check the sign. ' + (dx < 0 ? 'B is to the LEFT of A, so the x-step is negative.' : 'B is to the right of A, so the x-step is positive.') },
        { text: n(dy), val: dy, trap: 'across-up-swapped', why: 'That is the y-step. The x-step goes across.' },
      ], sameNum) });
      qs.push({ id: 'ystep', kind: 'num', title: 'y-step from A to B? (y of B − y of A)', truth: dy, opts: options([
        { text: n(dy), val: dy, ok: true, why: n(B.y) + ' − ' + br(A.y) + ' = ' + n(dy) + '.' + (dy < 0 ? ' Going down is negative.' : '') },
        { text: n(-dy), val: -dy, trap: 'step-sign', why: 'Check the sign. ' + (dy < 0 ? 'B is LOWER than A, so the y-step is negative.' : 'B is higher than A, so the y-step is positive.') },
        { text: n(dx), val: dx, trap: 'across-up-swapped', why: 'That is the x-step. The y-step goes up or down.' },
      ], sameNum) });
    }
    let opts;
    if (kind === 'vertical') {
      opts = [
        { text: 'undefined', val: UNDEF, ok: true, why: 'The x-step is 0. You cannot divide by 0. A straight-up line has no gradient: we say undefined.' },
        { text: '0', val: Q(0), trap: 'vertical-zero', why: '0 is for a FLAT line. This one goes straight up. The x-step is 0, and you cannot divide by 0.' },
        { text: n(dy), val: Q(dy), trap: 'vertical-rise', why: 'That is only the y-step. Gradient = y-step ÷ x-step, and the x-step is 0.' },
      ];
    } else if (kind === 'flat') {
      opts = [
        { text: '0', val: Q(0), ok: true, why: 'The y-step is 0. 0 ÷ ' + br(dx) + ' = 0. A flat line has gradient 0.' },
        { text: 'undefined', val: UNDEF, trap: 'flat-undefined', why: 'Undefined is for a straight-UP line. This one is flat: 0 ÷ x-step = 0.' },
        { text: n(dx), val: Q(dx), trap: 'flat-run', why: 'That is the x-step. Gradient = y-step ÷ x-step = 0 ÷ ' + br(dx) + '.' },
      ];
    } else {
      opts = [
        { text: L.qHTML(g), val: g, ok: true, why: 'y-step ÷ x-step = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + L.qText(g) + '.' + (L.sign(g) < 0 ? ' Down to the right, so negative.' : '') },
        { text: L.qHTML(Q(dx, dy)), val: Q(dx, dy), trap: 'run-over-rise', why: 'Upside down. Gradient = y-step on top, x-step below.' },
        { text: L.qHTML(L.neg(g)), val: L.neg(g), trap: 'gradient-sign', why: L.sign(g) < 0 ? 'The line goes DOWN as you go right. So the gradient is negative.' : 'The line goes UP as you go right. So the gradient is positive.' },
        { text: 'undefined', val: UNDEF, trap: 'undefined-guess', why: 'Undefined is only for a straight-up line. This one slopes.' },
      ];
    }
    qs.push({ id: 'gradient', kind: 'gradient', title: stage === 1 ? 'So the gradient is…' : 'Gradient of AB?', truth: g, opts: options(opts, sameGradient) });
    return { level: 'steep', stage, kind, A, B, dx, dy, g, qs, answer: 'gradient ' + (isUndef(g) ? 'undefined' : L.qText(g)) };
  }

  /* ================= ⑤ Find k ================= */

  /** fixed: a gradient to build around (Turn It: the perpendicular or parallel one), |n|, d ≤ 3. */
  function findRound(stage = 1, fixed) {
    let A, B, m, dx, dy;
    for (let tries = 0; ; tries++) {
      if (tries > 5000) throw new Error('find: no room on the grid for gradient ' + L.qText(fixed));
      const p = rndNZ(3), q = rnd(1, 3);
      m = fixed || Q(p, q);
      const t = m.d === 1 ? pick([2, 3]) : 1;                   // steps of at least 2: room for the labels
      dx = t * m.d * pick([1, -1]); dy = L.num(L.mul(m, dx));
      A = { x: rnd(-5, 5), y: rnd(-5, 5) };
      B = { x: A.x + dx, y: A.y + dy };
      if (inside(B) && Number.isInteger(dy)) break;
    }
    const unknown = pick(['y2', 'y2', 'x2', 'y1']);
    const truth = unknown === 'y2' ? B.y : unknown === 'x2' ? B.x : A.y;
    const showA = unknown === 'y1' ? { x: n(A.x), y: 'k' } : { x: n(A.x), y: n(A.y) };
    const showB = unknown === 'y2' ? { x: n(B.x), y: 'k' } : unknown === 'x2' ? { x: 'k', y: n(B.y) } : { x: n(B.x), y: n(B.y) };
    const mText = L.qText(m);
    const qs = [];
    const step = unknown === 'x2' ? dx : dy;           // the step she has to find
    const knownStep = unknown === 'x2' ? dy : dx;
    // the step with the gradient used upside down: x-step = y-step × m, or y-step = x-step ÷ m
    const flipped = unknown === 'x2' ? L.mul(dy, m) : L.div(dx, m);
    if (stage === 1) {
      const dirTruth = unknown === 'x2' ? (dx > 0 ? 'right' : 'left') : unknown === 'y2' ? (dy > 0 ? 'higher' : 'lower') : (dy > 0 ? 'lower' : 'higher');
      const dirOpts = unknown === 'x2' ? ['right', 'left'] : ['higher', 'lower'];
      const who = unknown === 'y1' ? 'A' : 'B';
      const other = unknown === 'y1' ? 'B' : 'A';
      qs.push({ id: 'direction', kind: 'tag', title: unknown === 'x2' ? 'Guess first: is ' + who + ' to the right or left of ' + other + '?' : 'Guess first: is ' + who + ' higher or lower than ' + other + '?', truth: dirTruth, opts: options(dirOpts.map((d) => (d === dirTruth
        ? { text: d, val: d, ok: true, why: 'Yes. The gradient is ' + (L.sign(m) > 0 ? 'positive: the line goes up to the right.' : 'negative: the line goes down to the right.') }
        : { text: d, val: d, trap: 'direction-guess', why: 'Look at the sign of the gradient. ' + (L.sign(m) > 0 ? 'Positive: up to the right.' : 'Negative: down to the right.') })), sameTag) });
      const stepTitle = unknown === 'x2' ? 'x-step = y-step ÷ gradient = ' + n(dy) + ' ÷ ' + br(m) + ' = ?' : 'y-step = gradient × x-step = ' + mText + ' × ' + br(dx) + ' = ?';
      qs.push({ id: 'step', kind: 'num', title: stepTitle, truth: step, opts: options([
        { text: n(step), val: step, ok: true, why: (unknown === 'x2' ? 'x-step = ' : 'y-step = ') + n(step) + '.' },
        { text: n(-step), val: -step, trap: 'step-sign', why: 'Check the sign. A negative times a positive is negative.' },
        { text: n(flipped), val: flipped, trap: 'gradient-flipped', why: unknown === 'x2' ? 'Gradient = y-step ÷ x-step. So x-step = y-step ÷ gradient.' : 'Gradient = y-step ÷ x-step. So y-step = gradient × x-step.' },
        { text: n(knownStep), val: knownStep, trap: 'forgot-gradient', why: 'Use the gradient. ' + (unknown === 'x2' ? 'Divide the y-step by it.' : 'Multiply the x-step by it.') },
      ], sameNum) });
    }
    // what she might type, and what each mistake means
    const base = unknown === 'y2' ? A.y : unknown === 'x2' ? A.x : B.y;
    const dir = unknown === 'y1' ? -1 : 1;
    const typed = [
      { val: Q(base - dir * step), trap: 'step-sign', why: 'Check the direction. ' + (unknown === 'y1' ? 'You go from B back to A, so take the step away.' : 'Add the step to ' + other(unknown) + '.') },
      { val: Q(step), trap: 'stopped-at-step', why: n(step) + ' is the step. Now add it to the coordinate you know.' },
      { val: L.add(base, L.mul(dir, flipped)), trap: 'gradient-flipped', why: 'Gradient = y-step ÷ x-step. Check which step goes on top.' },
    ].filter((t) => !L.eq(t.val, truth));
    const say = unknown === 'x2'
      ? 'x-step = ' + n(dy) + ' ÷ ' + br(m) + ' = ' + n(dx) + '. k = ' + n(A.x) + ' + ' + br(dx) + ' = ' + n(B.x) + '.'
      : unknown === 'y2'
        ? 'y-step = ' + mText + ' × ' + br(dx) + ' = ' + n(dy) + '. k = ' + n(A.y) + ' + ' + br(dy) + ' = ' + n(B.y) + '.'
        : 'y-step = ' + mText + ' × ' + br(dx) + ' = ' + n(dy) + '. k = ' + n(B.y) + ' − ' + br(dy) + ' = ' + n(A.y) + '.';
    qs.push({ id: 'a', kind: 'typed', title: 'So k = ?', truth: Q(truth), typed, why: say });
    return { level: 'find', stage, A, B, m, dx, dy, unknown, showA, showB, qs, say,
      statement: 'A(' + showA.x + ', ' + showA.y + ') and B(' + showB.x + ', ' + showB.y + '). The gradient of AB is ' + mText + '. Find k.',
      answer: 'k = ' + n(truth) };
  }
  const rndNZ = (r) => { let v; do v = rnd(-r, r); while (v === 0); return v; };
  const other = (u) => (u === 'y1' ? 'B' : 'A');

  /* ================= ⑥ Classify the triangle ================= */

  const KINDS = {
    'right-iso': 'Right-angled and isosceles',
    right: 'Right-angled (no equal sides)',
    iso: 'Isosceles (no right angle)',
    scalene: 'Scalene: no equal sides, no right angle',
  };
  const kindOf = (t) => (t.right ? (t.isosceles ? 'right-iso' : 'right') : t.isosceles ? 'iso' : 'scalene');

  function triangleRound(stage = 1) {
    const want = pick(['right-iso', 'right', 'iso', 'iso', 'scalene', 'right']);
    let V, t;
    for (;;) {
      const O = { x: rnd(-4, 4), y: rnd(-4, 4) };
      const p = rndNZ(4), q = rnd(0, 4);
      if (Math.abs(p) + q < 4) continue;                          // big enough to see and to label
      const u = { x: p, y: q };
      let P2, P3;
      if (want === 'right-iso') { P2 = add(O, u); P3 = add(O, { x: -q, y: p }); }
      else if (want === 'right') { P2 = add(O, u); P3 = add(O, { x: -2 * q, y: 2 * p }); }
      else if (want === 'iso') { P2 = add(O, u); P3 = add(O, pick([{ x: q, y: p }, { x: -p, y: q }, { x: p, y: -q }])); }
      else { P2 = add(O, u); P3 = add(O, { x: rnd(-4, 4), y: rnd(-4, 4) }); }
      V = shuffle([O, P2, P3]);
      if (!V.every((v) => inside(v))) continue;
      if ((V[1].x - V[0].x) * (V[2].y - V[0].y) === (V[2].x - V[0].x) * (V[1].y - V[0].y)) continue;   // a line, not a triangle
      t = triangle(V[0], V[1], V[2]);
      if (kindOf(t) === want) break;
    }
    const [A, B, C] = V;
    const s = t.sides;
    const truth = kindOf(t);
    const sq = 'AB² = ' + s.AB + ', BC² = ' + s.BC + ', CA² = ' + s.CA + '.';
    const big = Math.max(s.AB, s.BC, s.CA);
    const rest = [s.AB, s.BC, s.CA].sort((x, y) => y - x).slice(1);
    const pyth = big + (big === rest[0] + rest[1] ? ' = ' : ' ≠ ') + rest[0] + ' + ' + rest[1];
    const eqSides = s.AB === s.BC ? 'AB = BC' : s.BC === s.CA ? 'BC = CA' : s.CA === s.AB ? 'CA = AB' : '';
    const whyFor = (k) => {
      if (k === truth) return sq + (eqSides ? ' ' + eqSides + '.' : '') + ' Biggest square: ' + pyth + (t.right ? '. Right angle!' : '. No right angle.');
      if (truth === 'iso' && k === 'right-iso') return 'Two equal sides do not make a right angle. Check: ' + pyth + '.';
      if ((k === 'right' || k === 'right-iso') && !t.right) return 'Check the biggest square: ' + pyth + '. So no right angle.';
      if ((k === 'iso' || k === 'scalene') && t.right) return 'Look at the biggest square: ' + pyth + '. That is a right angle.';
      if ((k === 'iso' || k === 'right-iso') && !t.isosceles) return 'No two sides are equal: ' + sq;
      return 'Two sides are equal: ' + eqSides + '.';
    };
    const qs = [{ id: 'kind', kind: 'tag', title: 'Classify triangle ABC.', truth, opts: options(Object.keys(KINDS).map((k) => ({
      text: KINDS[k], val: k, ok: k === truth, trap: k === truth ? undefined : truth === 'iso' && k === 'right-iso' ? 'isosceles-means-right' : 'triangle-kind', why: whyFor(k),
    })), sameTag) }];
    // keep the order of the four kinds fixed: it reads like a table, not a lottery
    qs[0].opts.sort((x, y) => Object.keys(KINDS).indexOf(x.val) - Object.keys(KINDS).indexOf(y.val));
    if (t.right) {
      const longest = { C: 'AB', A: 'BC', B: 'CA' }[t.rightAt];
      qs.push({ id: 'corner', kind: 'tag', title: 'Where is the right angle?', truth: t.rightAt, opts: ['A', 'B', 'C'].map((c) => (c === t.rightAt
        ? { text: 'at ' + c, val: c, ok: true, why: 'The longest side is ' + longest + '. The right angle is opposite it, at ' + c + '.' }
        : { text: 'at ' + c, val: c, trap: 'right-angle-on-longest', why: c + ' is at one end of the longest side, ' + longest + '. The right angle is opposite the longest side.' })) });
    }
    return { level: 'triangle', stage, A, B, C, t, truth, qs, answer: KINDS[truth] + (t.right ? ', right angle at ' + t.rightAt : '') };
  }
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });

  /* ================= 🔍 Find the mistake ================= */
  /*
   * A worked solution where exactly one line is wrong. Each line is one small step with
   * its inputs and the value it claims, so the checker can recompute every line on its own:
   * all lines but one must follow from the line before, the wrong one must not. Lines after
   * the mistake carry on from the wrong value, the way a real worked answer would.
   */

  function mistakeRound() {
    const topic = pick(['distance', 'middle', 'gradient', 'find']);
    let lines, title, err;
    const line = (op, args, claim, text) => ({ op, args, claim, text });
    const sub = (a, b) => a - b;
    if (topic === 'distance') {
      const [a, b] = pick(LEGS_SURD.concat(LEGS_WHOLE).filter(([u, v]) => u && v));
      const [A, B] = pair(a * pick([1, -1]), b * pick([1, -1]));
      title = 'Find the distance from A' + pt(A) + ' to B' + pt(B) + '.';
      err = pick(A.x < 0 ? ['minus-negative', 'forgot-root', 'added-before-squaring'] : ['forgot-root', 'added-before-squaring']);
      let dx = sub(B.x, A.x);
      if (err === 'minus-negative' && A.x < 0) dx = B.x + A.x;
      const dy = sub(B.y, A.y);
      const xs = line('sub', [B.x, A.x], dx, 'x-step = ' + n(B.x) + ' − ' + br(A.x) + ' = ' + n(dx));
      const ys = line('sub', [B.y, A.y], dy, 'y-step = ' + n(B.y) + ' − ' + br(A.y) + ' = ' + n(dy));
      const N = err === 'added-before-squaring' ? (dx + dy) ** 2 : dx * dx + dy * dy;
      const sq = line('sqsum', [dx, dy], N, 'AB² = ' + br(dx) + '² + ' + br(dy) + '² = ' + N);
      const len = err === 'forgot-root' ? { k: N, r: 1 } : sqfree(N);
      const rt = line('root', [N], square(len), 'AB = ' + (err === 'forgot-root' ? N : rootText(N) + (len.k > 1 && len.r > 1 ? ' = ' + surdText(len) : '')));
      lines = [xs, ys, sq, rt];
    } else if (topic === 'middle') {
      let A, B;
      do { A = { x: rnd(-5, 5), y: rnd(-5, 5) }; B = { x: rnd(-5, 5), y: rnd(-5, 5) }; }
      // odd sums would give halves; a 0 would make the wrong line come out right by luck
      while ((A.x + B.x) % 2 || (A.y + B.y) % 2 || A.x === B.x || A.y === B.y || !A.x || !A.y || !(A.x + B.x) || !(A.y + B.y));
      title = 'Find the midpoint M of A' + pt(A) + ' and B' + pt(B) + '.';
      err = pick(['half-difference', 'no-halve']);
      const which = pick(['x', 'y']);
      const mk = (c) => {
        const u = A[c], v = B[c];
        const wrong = c === which;
        const claim = wrong ? (err === 'half-difference' ? (v - u) / 2 : u + v) : (u + v) / 2;
        const text = c + ' of M = ' + (wrong && err === 'half-difference' ? '(' + n(v) + ' − ' + br(u) + ')' : '(' + n(u) + ' + ' + br(v) + ')') + (wrong && err === 'no-halve' ? '' : ' ÷ 2') + ' = ' + n(claim);
        return line('half', [u, v], claim, text);
      };
      const mx = mk('x'), my = mk('y');
      lines = [mx, my, line('point', [mx.claim, my.claim], [mx.claim, my.claim], 'M = (' + n(mx.claim) + ', ' + n(my.claim) + ')')];
      lines[2].claim = lines[2].args;
    } else if (topic === 'gradient') {
      let dx, dy;
      do { dx = rndNZ(5); dy = rndNZ(5); } while (Math.abs(dx) === Math.abs(dy));
      const [A, B] = pair(dx, dy);
      title = 'Find the gradient of the line through A' + pt(A) + ' and B' + pt(B) + '.';
      err = pick(['flipped', 'step-sign']);
      const ysClaim = err === 'step-sign' ? -dy : dy;
      const ys = line('sub', [B.y, A.y], ysClaim, 'y-step = ' + n(B.y) + ' − ' + br(A.y) + ' = ' + n(ysClaim));
      const xs = line('sub', [B.x, A.x], dx, 'x-step = ' + n(B.x) + ' − ' + br(A.x) + ' = ' + n(dx));
      const g = err === 'flipped' ? Q(dx, ysClaim) : Q(ysClaim, dx);
      const gl = line('div', [ysClaim, dx], g, 'gradient = ' + (err === 'flipped' ? n(dx) + ' ÷ ' + br(ysClaim) : n(ysClaim) + ' ÷ ' + br(dx)) + ' = ' + L.qText(g));
      lines = [ys, xs, gl];
    } else {
      const r = findRound(2);
      const step = r.unknown === 'x2' ? r.dx : r.dy;
      const truthA = r.unknown === 'x2' ? r.B.x : r.unknown === 'y2' ? r.B.y : r.A.y;
      // stopping at the step is only a visible mistake when the step is not already the answer
      err = step !== truthA ? pick(['stopped-at-step', 'step-sign']) : 'step-sign';
      title = r.statement;
      if (r.unknown === 'x2') {
        const st = line('divq', [r.dy, r.m], Q(step), 'x-step = ' + n(r.dy) + ' ÷ ' + br(r.m) + ' = ' + n(step));
        const claim = err === 'stopped-at-step' ? step : r.A.x - step;
        lines = [st, line('add', [r.A.x, step], claim, err === 'stopped-at-step' ? 'k = ' + n(step) : 'k = ' + n(r.A.x) + ' − ' + br(step) + ' = ' + n(claim))];
      } else {
        const st = line('mulq', [r.m, r.dx], Q(step), 'y-step = ' + L.qText(r.m) + ' × ' + br(r.dx) + ' = ' + n(step));
        const base = r.unknown === 'y2' ? r.A.y : r.B.y;
        const sgn = r.unknown === 'y2' ? 1 : -1;
        const claim = err === 'stopped-at-step' ? step : base - sgn * step;
        const sym = sgn > 0 ? ' − ' : ' + ';
        lines = [st, line(sgn > 0 ? 'add' : 'subf', [base, step], claim, err === 'stopped-at-step' ? 'k = ' + n(step) : 'k = ' + n(base) + sym + br(step) + ' = ' + n(claim))];
      }
    }
    return { level: 'mistake', topic, err, title, lines };
  }

  /** Is this one worked line right, given what it starts from? Used by the app for the fix text. */
  function lineRight(l) {
    const [a, b] = l.args;
    switch (l.op) {
      case 'sub': return l.claim === a - b;
      case 'sqsum': return l.claim === a * a + b * b;
      case 'root': return l.claim === a;
      case 'half': return l.claim === (a + b) / 2;
      case 'point': return true;
      case 'div': return L.eq(l.claim, Q(a, b));
      case 'divq': return L.eq(l.claim, L.div(a, b));
      case 'mulq': return L.eq(l.claim, L.mul(a, b));
      case 'add': return l.claim === a + b;
      case 'subf': return l.claim === a - b;
      default: throw new Error('unknown line op ' + l.op);
    }
  }

  const ROUNDS = { distance: distanceRound, middle: middleRound, steps: stepsRound, steep: steepRound, find: findRound, triangle: triangleRound };

  return {
    sqfree, square, surdText, rootText, dist2, distance, midpoint, gradient, sameGradient, perpendicular,
    gradientHTML, triangle, UNDEF, isUndef, KINDS,
    n, pt, br, pair, inside,
    ROUNDS, mistakeRound, lineRight, sameNum, samePoint, sameTag, options, rndNZ,
  };
})();
