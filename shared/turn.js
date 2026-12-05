/* mathlab turn — parallel and perpendicular gradients: the rounds of Turn It (textbook 16D).

   Pure: no DOM, so tools/check-coord.mjs plays every round in node. Depends on MathLab,
   Linear and Coord. Same contract as Coord's rounds: each question lists its options with a
   `val`, exactly one marked ok; every wrong option names the mistake (`trap`) and says why.

   The one idea: turn the step triangle a quarter. The two steps swap places and one of them
   changes sign, so the gradient y/x becomes −x/y: "flip it and change the sign". Parallel
   lines keep the triangle as it is, so they keep the gradient. */

const Turn = (() => {
  const { rnd, pick } = MathLab;
  const L = Linear, C = Coord;
  const { Q } = L;
  const { n, br, inside, UNDEF, isUndef, sameGradient, sameNum, sameTag, options, rndNZ } = C;
  const perp = C.perpendicular;
  const gText = (g) => (isUndef(g) ? 'undefined' : L.qText(g));
  const gHTML = C.gradientHTML;
  const neg = (g) => (isUndef(g) ? UNDEF : L.mul(g, -1));
  const flip = (g) => (isUndef(g) ? Q(0) : L.isZero(g) ? UNDEF : L.div(1, g));
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

  /** A gradient p/q in lowest terms, |p|, q ≤ r, not ±1 (so flipping and turning both show). */
  function niceG(r = 4) {
    for (;;) {
      const p = rndNZ(r), q = rnd(1, r);
      if (gcd(p, q) === 1 && Math.abs(p) !== q) return Q(p, q);
    }
  }

  /** Gradients 0, undefined and ±1 each collapse to two distinct answers, a coin toss. Two more wrong answers
      that mix up flat, straight up and 45° keep it a real question. */
  function steepExtras(g) {
    if (isUndef(g) || L.isZero(g)) {
      return [
        { text: '1', val: Q(1), trap: 'leans-one', why: 'A line with gradient 1 leans over at 45°. Here the line is flat or straight up.' },
        { text: '−1', val: Q(-1), trap: 'leans-minus-one', why: 'A line with gradient −1 leans over at 45°. Here the line is flat or straight up.' },
      ];
    }
    if (L.eq(g, Q(1)) || L.eq(g, Q(-1))) {
      const why = 'A flat line has gradient 0 and a straight-up line is undefined. A line at 45° is neither.';
      return [{ text: '0', val: Q(0), trap: 'flat-or-up', why }, { text: 'undefined', val: UNDEF, trap: 'flat-or-up', why }];
    }
    return [];
  }
  /** The options for "a line perpendicular to a line with gradient g". */
  function perpOptions(g, extra = []) {
    const right = perp(g);
    const why = isUndef(g) ? 'A straight-up line turned a quarter lies flat. Its gradient is 0.'
      : L.isZero(g) ? 'A flat line turned a quarter stands straight up. Its gradient is undefined.'
        : 'Flip ' + gText(g) + ' and change the sign: ' + gText(right) + '.';
    return options([
      { text: gHTML(right), val: right, ok: true, why },
      ...extra,                                       // her own mistakes first: they name a shared value
      ...steepExtras(g),
      { text: gHTML(g), val: g, trap: 'same-gradient', why: 'That is the same gradient. The same gradient means parallel, not perpendicular.' },
      !isUndef(g) && !L.isZero(g) && { text: gHTML(neg(g)), val: neg(g), trap: 'sign-only', why: 'You changed the sign but did not flip it. Do both: flip it and change the sign.' },
      !isUndef(g) && !L.isZero(g) && { text: gHTML(flip(g)), val: flip(g), trap: 'flip-only', why: 'You flipped it but kept the sign. Do both: flip it and change the sign.' },
    ], sameGradient);
  }

  /** The options for "a line parallel to a line with gradient g". */
  function parallelOptions(g, extra = []) {
    return options([
      { text: gHTML(g), val: g, ok: true, why: 'Parallel lines have the same gradient: ' + gText(g) + '.' },
      ...extra,
      ...steepExtras(g),
      !isUndef(g) && !L.isZero(g) && { text: gHTML(neg(g)), val: neg(g), trap: 'parallel-sign', why: 'Parallel lines slope the same way. Keep the sign.' },
      !isUndef(g) && !L.isZero(g) && { text: gHTML(flip(g)), val: flip(g), trap: 'parallel-flipped', why: 'Parallel lines have exactly the same gradient. Do not flip it.' },
      { text: gHTML(perp(g)), val: perp(g), trap: 'parallel-is-perpendicular', why: 'That is the perpendicular gradient. Parallel means the same gradient.' },
    ], sameGradient);
  }

  /** A gradient with the two lattice points it is drawn between: B − A = (dx, dy). */
  function drawn(kind, r = 4) {
    let dx, dy, g;
    if (kind === 'flat') { dx = rnd(2, 4); dy = 0; g = Q(0); }
    else if (kind === 'up') { dx = 0; dy = rnd(2, 4); g = UNDEF; }
    else { g = niceG(3); dx = g.d; dy = g.n; }
    const [A, B] = C.pair(dx, dy, r);
    return { A, B, dx, dy, g };
  }
  const gradientKind = () => pick(['slope', 'slope', 'slope', 'slope', 'slope', 'slope', 'slope', 'slope', 'flat', 'up']);

  /* ================= ① Parallel ================= */

  function parallelRound(stage = 1) {
    const { A, B, dx, dy, g } = drawn(gradientKind());
    // the start of the parallel line: a grid point off L, with room for the same step
    let P;
    do P = { x: rnd(-4, 4), y: rnd(-4, 4) };
    while (!inside({ x: P.x + dx, y: P.y + dy }, 4) || (P.x - A.x) * dy === (P.y - A.y) * dx);
    const qs = [];
    if (stage === 1) {
      qs.push({ id: 'gradL', kind: 'gradient', title: 'First: the gradient of L?', truth: g, opts: options([
        { text: gHTML(g), val: g, ok: true, why: isUndef(g) ? 'The x-step is 0. You cannot divide by 0: undefined.' : 'y-step ÷ x-step = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + gText(g) + '.' },
        !isUndef(g) && !L.isZero(g) && { text: gHTML(flip(g)), val: flip(g), trap: 'run-over-rise', why: 'Upside down. Gradient = y-step ÷ x-step.' },
        !isUndef(g) && !L.isZero(g) && { text: gHTML(neg(g)), val: neg(g), trap: 'gradient-sign', why: 'Check the sign. Up to the right is positive, down to the right is negative.' },
        isUndef(g) && { text: '0', val: Q(0), trap: 'vertical-zero', why: 'A straight-up line has no x-step. Dividing by 0 is undefined, not 0.' },
        !isUndef(g) && L.isZero(g) && { text: 'undefined', val: UNDEF, trap: 'flat-undefined', why: 'A flat line has y-step 0. 0 ÷ x-step = 0.' },
        ...steepExtras(g),
      ], sameGradient) });
    }
    qs.push({ id: 'parallel', kind: 'gradient', title: stage === 1 ? 'So a line parallel to L has gradient…' : 'Gradient of a line parallel to L?', truth: g, opts: parallelOptions(g) });
    return { level: 'parallel', stage, A, B, P, dx, dy, g, qs, answer: 'Gradient ' + gText(g),
      statement: 'Line L has gradient ' + gText(g) + '. Find the gradient of a line parallel to L.' };
  }

  /* ================= ② Turn it ================= */

  function turnRound(stage = 1) {
    let dx, dy, A;
    for (;;) {
      dx = rnd(1, 3); dy = rndNZ(3);
      if (dx === Math.abs(dy)) continue;
      A = { x: rnd(-4, 4), y: rnd(-4, 4) };
      // room for the triangle before the turn (A + (dx, dy)) and after it (A + (−dy, dx))
      if (inside({ x: A.x + dx, y: A.y + dy }, 5) && inside({ x: A.x - dy, y: A.y + dx }, 5)) break;
    }
    const g = Q(dy, dx);
    const nx = -dy, ny = dx;                         // a quarter turn anticlockwise: (x, y) → (−y, x)
    const way = (v) => (v > 0 ? 'up' : 'down');
    const qs = [];
    if (stage === 1) {
      qs.push({ id: 'newx', kind: 'num', title: 'Guess first: after the turn, what is the x-step?', truth: nx, opts: options([
        { text: n(nx), val: nx, ok: true, why: 'Yes. The old y-step (' + n(dy) + ') is now the x-step, with the sign changed: ' + n(nx) + '.' },
        { text: n(dy), val: dy, trap: 'swap-no-sign', why: 'Right size, wrong way. ' + Math.abs(dy) + ' ' + way(dy) + ', turned a quarter, points ' + (dy > 0 ? 'left' : 'right') + '. Change the sign.' },
        { text: n(dx), val: dx, trap: 'same-step', why: 'The triangle turned, so the steps swap places. The new x-step comes from the old y-step.' },
        { text: n(-dx), val: -dx, trap: 'sign-no-swap', why: 'Changing the sign is not enough. The steps swap places: the new x-step comes from the old y-step.' },
      ], sameNum) });
      qs.push({ id: 'newy', kind: 'num', title: 'And the y-step?', truth: ny, opts: options([
        { text: n(ny), val: ny, ok: true, why: 'Yes. ' + dx + ' to the right, turned a quarter, points up: +' + dx + '.' },
        { text: n(dy), val: dy, trap: 'same-step', why: 'The steps swap places. The new y-step comes from the old x-step.' },
        { text: n(-dx), val: -dx, trap: 'sign-on-both', why: 'Only one step changes sign. Right turns into up, so this one stays positive.' },
      ], sameNum) });
    }
    qs.push({ id: 'perp', kind: 'gradient', title: stage === 1 ? 'So the gradient of the turned line is…' : 'Gradient of a line perpendicular to L?', truth: perp(g), opts: perpOptions(g) });
    return { level: 'turn', stage, A, B: { x: A.x + dx, y: A.y + dy }, T: { x: A.x + nx, y: A.y + ny }, dx, dy, nx, ny, g, qs,
      answer: 'Gradient ' + gText(perp(g)),
      statement: 'Line L has gradient ' + gText(g) + '. Find the gradient of a line perpendicular to L.' };
  }

  /* ================= ③ Negative reciprocal ================= */

  const PARTS = [[1, 2, '½'], [1, 3, '⅓'], [2, 3, '⅔'], [1, 4, '¼'], [3, 4, '¾']];

  function reciprocalRound(stage = 1) {
    const kind = pick(['whole', 'whole', 'fraction', 'fraction', 'fraction', 'mixed', 'mixed', 'zero', 'undefined']);
    const sign = pick([1, -1]);
    let g, text, whole = 0, p = 0, q = 1, part;
    if (kind === 'whole') { whole = rnd(2, 6); g = Q(sign * whole); text = n(sign * whole); }
    else if (kind === 'fraction') { g = niceG(5); text = L.qText(g); p = g.n; q = g.d; }
    else if (kind === 'mixed') {
      whole = rnd(1, 2); [p, q, part] = pick(PARTS);
      g = Q(sign * (whole * q + p), q); text = (sign < 0 ? '−' : '') + whole + part;
    } else if (kind === 'zero') { g = Q(0); text = '0'; }
    else { g = UNDEF; text = 'undefined'; }
    const right = perp(g);
    const qs = [];
    if (stage === 1 && kind === 'mixed') {
      const improper = g, digits = Q(sign * (whole * 10 + p), q);
      qs.push({ id: 'tofrac', kind: 'num', title: 'First write ' + text + ' as a fraction.', truth: improper, opts: options([
        { text: L.qText(improper), val: improper, ok: true, why: whole + ' = ' + whole * q + '/' + q + '. Add ' + p + '/' + q + ': ' + (whole * q + p) + '/' + q + '.' },
        { text: L.qText(Q(sign * p, q)), val: Q(sign * p, q), trap: 'mixed-part-only', why: 'The ' + whole + ' cannot vanish. ' + whole + ' = ' + whole * q + '/' + q + '.' },
        { text: L.qText(digits), val: digits, trap: 'mixed-digits', why: 'You wrote the digits side by side. ' + whole + ' whole = ' + whole * q + '/' + q + ', then add ' + p + '/' + q + '.' },
      ], sameNum) });
    }
    if (stage === 1 && !isUndef(g) && !L.isZero(g)) {
      qs.push({ id: 'flip', kind: 'num', title: (kind === 'mixed' ? 'Now flip ' + L.qText(g) : 'First flip ' + text) + '. (Flip: swap top and bottom.)', truth: flip(g), opts: options([
        { text: L.qText(flip(g)), val: flip(g), ok: true, why: 'Top and bottom swap: ' + L.qText(flip(g)) + '. The sign stays for now.' },
        { text: L.qText(g), val: g, trap: 'not-flipped', why: 'That is the same number. Swap the top and the bottom.' + (g.d === 1 ? ' ' + text + ' is ' + text + '/1.' : '') },
        { text: L.qText(neg(flip(g))), val: neg(flip(g)), trap: 'flip-changed-sign', why: 'Flipping swaps top and bottom only. The sign changes in the next step.' },
      ], sameNum) });
    }
    const extra = kind === 'mixed' ? [{ text: gHTML(perp(Q(sign * p, q))), val: perp(Q(sign * p, q)), trap: 'mixed-part-only', why: 'Make ' + text + ' a fraction first: ' + L.qText(g) + '. Then flip it and change the sign.' }] : [];
    qs.push({ id: 'perp', kind: 'gradient', title: stage === 1 && qs.length ? 'Now change the sign. The perpendicular gradient is…' : 'Gradient of a line perpendicular to L?', truth: right, opts: perpOptions(g, extra) });
    return { level: 'reciprocal', stage, kind, sign, whole, p, q, g, text, qs, answer: 'Gradient ' + gText(right),
      statement: 'Line L has gradient ' + text + '. Find the gradient of a line perpendicular to L.' };
  }

  /* ================= ④ From the equation ================= */

  /** "3x − y = 7": coefficients written the way the textbook does (1 left out, signs merged). */
  function general(a, b, d) {
    const term = (c, v, first) => (first ? (c === 1 ? '' : c === -1 ? '−' : n(c)) : (c < 0 ? ' − ' : ' + ') + (Math.abs(c) === 1 ? '' : Math.abs(c))) + v;
    return term(a, 'x', true) + term(b, 'y', false) + ' = ' + n(d);
  }
  /** y = mx + c in one of the shuffled shapes of the textbook. */
  function slopeForm(m, c, shape) {
    const mx = (m === 1 ? '' : m === -1 ? '−' : n(m)) + 'x';
    if (shape === 'c-first' && c !== 0) return 'y = ' + n(c) + (m < 0 ? ' − ' : ' + ') + (Math.abs(m) === 1 ? '' : Math.abs(m)) + 'x';
    return 'y = ' + mx + (c === 0 ? '' : (c < 0 ? ' − ' : ' + ') + Math.abs(c));
  }

  function equationRound(stage = 1) {
    const form = pick(['general', 'general', 'general', 'slope', 'slope']);
    const want = pick(['perpendicular', 'perpendicular', 'perpendicular', 'parallel']);
    let a = 0, b = 0, d = 0, m = 0, c = 0, shape = '', text, g, work = [];
    const gradTraps = [];
    // Backwards: the line is chosen first, through two grid points on screen, then the equation is built from it.
    let A, B;
    if (form === 'general') {
      do { a = rnd(1, 5); b = rndNZ(5); } while (gcd(a, Math.abs(b)) !== 1 || a === Math.abs(b));
      do { A = { x: rnd(-3, 3), y: rnd(-3, 3) }; B = { x: A.x + b, y: A.y - a }; d = a * A.x + b * A.y; }
      while (!inside(B, 5) || d === 0);                   // the step (b, −a) runs along the line
      text = general(a, b, d);
      g = Q(-a, b);
      work = [
        text,
        (b === 1 ? '' : b === -1 ? '−' : n(b)) + 'y = ' + (a === 1 ? '−' : '−' + a) + 'x ' + (d < 0 ? '− ' + -d : '+ ' + d) + '   {−' + (a === 1 ? '' : a) + 'x both sides}',
        b === 1 ? null : 'y = ' + L.qText(g) + 'x + …   {÷ ' + br(b) + ' both sides}',
        'Gradient of L = ' + L.qText(g),
      ].filter(Boolean);
      gradTraps.push(
        { text: gHTML(Q(a, b)), val: Q(a, b), trap: 'rearrange-sign', why: 'When ' + (a === 1 ? '' : a) + 'x moves to the other side, it becomes −' + (a === 1 ? '' : a) + 'x. So the gradient is ' + L.qText(g) + '.' },
        { text: gHTML(Q(-b, a)), val: Q(-b, a), trap: 'b-over-a', why: 'Upside down. Get y alone: the number with x, divided by the number with y.' },
        { text: gHTML(Q(d, b)), val: Q(d, b), trap: 'intercept-not-gradient', why: 'That is where the line crosses the y-axis. The gradient is the number in front of x.' },
      );
    } else {
      m = rndNZ(5); shape = pick(['mx-first', 'c-first']);
      do { A = { x: rnd(-4, 4), y: rnd(-4, 4) }; B = { x: A.x + 1, y: A.y + m }; c = A.y - m * A.x; }
      while (!inside(B, 5) || c === 0 || Math.abs(c) > 9 || Math.abs(c) === Math.abs(m));   // c apart from ±m: its trap must be a third answer
      text = slopeForm(m, c, shape);
      g = Q(m);
      work = [text, 'The number in front of x is the gradient: ' + n(m)];
      gradTraps.push(
        { text: gHTML(Q(c)), val: Q(c), trap: 'first-number', why: 'The gradient is the number in front of x, wherever it stands. ' + n(c) + ' is where the line crosses the y-axis.' },
        { text: gHTML(Q(-m)), val: Q(-m), trap: 'gradient-sign', why: 'The sign belongs to the x-term. Read it with its sign: ' + n(m) + '.' },
      );
    }
    const qs = [];
    if (stage < 3) qs.push({ id: 'gradL', kind: 'gradient', title: 'First: the gradient of L?', truth: g, opts: options([
      { text: gHTML(g), val: g, ok: true, why: work[work.length - 1] + '.' }, ...gradTraps, ...steepExtras(g)], sameGradient) });
    const slip = form === 'general' ? Q(a, b) : null;               // her Q2c: the sign lost while rearranging
    const slipOpt = slip && { text: gHTML(want === 'perpendicular' ? perp(slip) : slip), val: want === 'perpendicular' ? perp(slip) : slip, trap: 'rearrange-sign',
      why: 'Check the gradient of L first. Moving ' + (a === 1 ? '' : a) + 'x across makes it −' + (a === 1 ? '' : a) + 'x: gradient ' + L.qText(g) + '.' };
    qs.push({ id: 'want', kind: 'gradient', title: stage < 3 ? 'So a line ' + want + ' to L has gradient…' : 'Gradient of a line ' + want + ' to L?',
      truth: want === 'perpendicular' ? perp(g) : g,
      opts: want === 'perpendicular' ? perpOptions(g, [slipOpt].filter(Boolean)) : parallelOptions(g, [slipOpt].filter(Boolean)) });
    const result = want === 'perpendicular' ? perp(g) : g;
    return { level: 'equation', stage, form, want, a, b, d, m, c, g, A, B, text, work, qs, answer: 'Gradient ' + gText(result),
      statement: 'Line L: ' + text + '. Find the gradient of a line ' + want + ' to L.' };
  }

  /* ================= ⑤ Find k ================= */

  function findkRound(stage = 1) {
    const want = pick(['perpendicular', 'perpendicular', 'perpendicular', 'parallel']);
    const g = niceG(3);
    const m = want === 'perpendicular' ? perp(g) : g;
    const r = C.ROUNDS.find(stage, m);
    const need = { id: 'need', kind: 'gradient', title: 'First: what must the gradient of AB be?', truth: m,
      opts: want === 'perpendicular' ? perpOptions(g) : parallelOptions(g) };
    const statement = r.statement.replace(/The gradient of AB is [^.]*\./, 'AB is ' + want + ' to a line with gradient ' + gText(g) + '.');
    return { ...r, level: 'findk', want, g, statement, qs: [need, ...r.qs],
      say: 'Gradient of AB = ' + gText(m) + '. ' + r.say };
  }

  /* ================= ⑥ Perpendicular? ================= */

  const VERDICTS = ['perpendicular', 'parallel', 'neither'];

  function checkRound(stage = 1) {
    let a1, b1;
    do { a1 = rnd(1, 5); b1 = rndNZ(5); } while (gcd(a1, Math.abs(b1)) !== 1 || a1 === Math.abs(b1));
    const truth = pick(['perpendicular', 'perpendicular', 'parallel', 'neither', 'neither']);
    const lookalike = pick(['sign-only', 'swapped', 'random']);
    let a2, b2, d2;
    const d1 = rndNZ(9);
    if (truth === 'perpendicular') { a2 = Math.abs(b1); b2 = b1 > 0 ? -a1 : a1; }            // (b, −a), x-number made positive
    else if (truth === 'parallel') { const k = rnd(1, 3); a2 = k * a1; b2 = k * b1; }
    else if (lookalike === 'sign-only') { a2 = a1; b2 = -b1; }                               // gradient −g: looks turned, is not
    else if (lookalike === 'swapped') { a2 = Math.abs(b1); b2 = b1 > 0 ? a1 : -a1; }       // gradient 1/g: flipped, sign kept
    else { do { a2 = rnd(1, 5); b2 = rndNZ(5); } while (a1 * a2 + b1 * b2 === 0 || a1 * b2 === a2 * b1); }
    do d2 = rndNZ(9); while (truth === 'parallel' && d2 * a1 === d1 * a2);                    // parallel, not the same line
    const g1 = Q(-a1, b1), g2 = Q(-a2, b2), prod = L.mul(g1, g2);
    const t1 = general(a1, b1, d1), t2 = general(a2, b2, d2);
    const qs = [];
    if (stage === 1) {
      qs.push({ id: 'g1', kind: 'gradient', title: 'Gradient of line 1?', truth: g1, opts: options([
        { text: gHTML(g1), val: g1, ok: true, why: 'Get y alone: gradient = ' + L.qText(g1) + '.' },
        { text: gHTML(neg(g1)), val: neg(g1), trap: 'rearrange-sign', why: 'Moving the x-term across changes its sign.' },
        { text: gHTML(flip(g1)), val: flip(g1), trap: 'b-over-a', why: 'Upside down: the number with x goes on top.' },
        ...steepExtras(g1),
      ], sameGradient) });
      qs.push({ id: 'g2', kind: 'gradient', title: 'Gradient of line 2?', truth: g2, opts: options([
        { text: gHTML(g2), val: g2, ok: true, why: 'Get y alone: gradient = ' + L.qText(g2) + '.' },
        { text: gHTML(neg(g2)), val: neg(g2), trap: 'rearrange-sign', why: 'Moving the x-term across changes its sign.' },
        { text: gHTML(flip(g2)), val: flip(g2), trap: 'b-over-a', why: 'Upside down: the number with x goes on top.' },
        ...steepExtras(g2),
      ], sameGradient) });
    }
    if (stage < 3) {
      qs.push({ id: 'product', kind: 'num', title: 'Multiply the two gradients. ' + L.qText(g1) + ' × ' + br(g2) + ' = ?', truth: prod, opts: options([
        { text: L.qText(prod), val: prod, ok: true, why: L.qText(g1) + ' × ' + br(g2) + ' = ' + L.qText(prod) + '.' },
        { text: L.qText(neg(prod)), val: neg(prod), trap: 'product-sign', why: 'Check the sign: a negative times a positive is negative, two negatives make a positive.' },
        { text: L.qText(L.add(g1, g2)), val: L.add(g1, g2), trap: 'added-gradients', why: 'Multiply the gradients, do not add them.' },
        { text: L.qText(L.div(g1, g2)), val: L.div(g1, g2), trap: 'divided-gradients', why: 'Multiply the gradients, do not divide them.' },
        !L.isZero(prod) && { text: L.qText(flip(prod)), val: flip(prod), trap: 'product-flipped', why: 'Upside down. Multiply top times top and bottom times bottom.' },
      ], sameNum) });
    }
    const reason = {
      perpendicular: 'The product of the gradients is ' + L.qText(prod) + '. Perpendicular needs exactly −1.',
      parallel: 'The gradients are ' + L.qText(g1) + ' and ' + L.qText(g2) + '. Parallel needs the same gradient.',
      neither: 'Product ' + L.qText(prod) + ' is not −1, and the gradients are not equal.',
    };
    const whyRight = truth === 'perpendicular' ? 'Yes. ' + L.qText(g1) + ' × ' + br(g2) + ' = −1: perpendicular.'
      : truth === 'parallel' ? 'Yes. Both gradients are ' + L.qText(g1) + ': parallel.' : 'Yes. ' + reason.neither;
    qs.push({ id: 'verdict', kind: 'tag', title: 'Line 1 and line 2 are…', truth, opts: VERDICTS.map((v) => (v === truth
      ? { text: v, val: v, ok: true, why: whyRight }
      : { text: v, val: v, trap: 'said-' + v, why: v === 'neither' ? (truth === 'perpendicular' ? 'Multiply the gradients: ' + L.qText(prod) + '. That means perpendicular.' : 'Both gradients are ' + L.qText(g1) + '. That means parallel.') : reason[v] })) });
    return { level: 'check', stage, truth, lookalike, a1, b1, d1, a2, b2, d2, g1, g2, t1, t2, qs, answer: 'They are ' + truth,
      statement: 'Line 1: ' + t1 + '. Line 2: ' + t2 + '. Are they perpendicular, parallel or neither?' };
  }

  /* ================= 🔍 Find the mistake ================= */

  /** One worked line: op says how `claim` follows from `args`, so the checker can recompute it. */
  const line = (op, args, claim, text) => ({ op, args, claim, text });

  function mistakeRound() {
    const topic = pick(['equation', 'equation', 'reciprocal']);
    let lines, title, err;
    if (topic === 'equation') {
      let a, b, d;
      do { a = rnd(1, 5); b = rnd(1, 3); } while (gcd(a, b) !== 1 || a === b);
      d = rndNZ(9);
      err = pick(['rearrange-sign', 'flip-only', 'sign-only', 'b-over-a']);
      title = 'Line L: ' + general(a, b, d) + '. Find the gradient of a line perpendicular to L.';
      const c1 = err === 'rearrange-sign' ? a : -a;                       // the x-number after moving across
      const g1 = err === 'b-over-a' ? Q(b, c1) : Q(c1, b);
      const p = err === 'flip-only' ? flip(g1) : err === 'sign-only' ? neg(g1) : perp(g1);
      lines = [
        line('neg', [a], c1, (b === 1 ? '' : b) + 'y = ' + n(c1) + 'x ' + (d < 0 ? '− ' + -d : '+ ' + d)),
        line('divq', [c1, b], g1, 'Gradient of L = ' + L.qText(g1)),
        line('perp', [g1], p, 'Gradient of the perpendicular = ' + L.qText(p)),
      ];
    } else {
      const g = niceG(5);
      err = pick(['not-flipped', 'sign-kept']);
      const f1 = err === 'not-flipped' ? g : flip(g);
      const f2 = err === 'sign-kept' ? f1 : neg(f1);
      title = 'Line L has gradient ' + L.qText(g) + '. Find the gradient of a line perpendicular to L.';
      lines = [
        line('recip', [g], f1, 'Flip it: ' + L.qText(f1)),
        line('neg', [f1], f2, 'Change the sign: ' + L.qText(f2)),
      ];
    }
    return { level: 'mistake', topic, err, title, lines };
  }

  /** Does this worked line follow from its own inputs? Exact. */
  function lineRight(l) {
    const [a, b] = l.args;
    switch (l.op) {
      case 'neg': return L.eq(l.claim, L.mul(typeof a === 'object' ? a : Q(a), -1));
      case 'divq': return L.eq(l.claim, Q(a, b));
      case 'recip': return L.eq(l.claim, L.div(1, a));
      case 'perp': return L.eq(l.claim, L.div(-1, a));
      default: throw new Error('unknown line op ' + l.op);
    }
  }

  const ROUNDS = { parallel: parallelRound, turn: turnRound, reciprocal: reciprocalRound, equation: equationRound, findk: findkRound, check: checkRound };

  return { ROUNDS, mistakeRound, lineRight, general, perpOptions, parallelOptions, gText, VERDICTS };
})();
