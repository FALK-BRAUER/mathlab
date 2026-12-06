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

  /* ---------- drawings of an answer ----------
     Every gradient option (and every step option of the turn) carries `draw`: what her answer looks like on the grid, as
     plain data (the specs Grid.mark draws, see shared/README.md). `drawQ(q, f)` gives each option f(its value), and the
     question f(the truth). Built here from the round's points so tools/check-coord.mjs can read them. */
  const g2 = (v) => (v && typeof v === 'object' && 'n' in v ? v.n / v.d : v);
  const Dr = {
    segment: (P, R) => ({ kind: 'segment', from: { x: g2(P.x), y: g2(P.y) }, to: { x: g2(R.x), y: g2(R.y) } }),
    /** the whole line through P with gradient g (a fraction, or UNDEF: straight up) */
    slope: (P, g) => ({ kind: 'line', through: { x: g2(P.x), y: g2(P.y) }, dx: isUndef(g) ? 0 : g.d, dy: isUndef(g) ? 1 : g.n }),
    tag: (at, text) => ({ kind: 'tag', at: { x: g2(at.x), y: g2(at.y) }, text }),
  };
  function drawQ(q, f) {
    for (const o of q.opts || []) o.draw = f(o.val);
    q.drawOf = f;
    q.draw = f(q.truth);
  }

  /* ---------- Stuck? ladders ----------
     Every question carries `rungs`: [look, think, do]. Look says where to look and lights a part of the card (`pulse`
     is a selector, or TITLE for the question she is on). Think asks a question with her numbers. Do names the step
     and may hold the answer of that step. Built from the round's own numbers, so the checker can read and test them.
     Stage 3 has no picture: the same rungs point at the words of the question instead. */
  const SEL = {
    question: '.question', steps: '.grid-wrap .g-xstep, .grid-wrap .g-ystep, .grid-wrap .g-plain',
    xstep: '.grid-wrap .g-xstep, .grid-wrap .g-plain', ystep: '.grid-wrap .g-ystep, .grid-wrap .g-plain',
    line: '.grid-wrap .g-seg', turned: '.grid-wrap .g-good', hot: '.grid-wrap .g-pt-hot', grid: '.grid-wrap', turnBtn: '.turn-btn',
  };
  const TITLE = '@title';                                  // the question she is answering now: the app finds it
  /** Why first, then the question (WRITING.md, Explain rule 1). */
  const lead = (why, ask) => '<span style="font-weight:400">' + why + '</span> ' + ask;
  const rung = (say, pulse) => (pulse ? { say, pulse } : { say });
  const pic = (stage, sel) => (stage < 3 ? sel : SEL.question);
  const upDown = (v) => (v > 0 ? 'up' : 'down');
  const sgn = (v) => (v > 0 ? 'positive' : 'negative');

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
        : 'Flip ' + gText(g) + ' to get ' + gText(flip(g)) + '. Change the sign: ' + gText(right) + '.';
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
    const flat = dy === 0, up = dx === 0;
    const rungs = {
      gradL: [
        rung('Look at the triangle on line L. It shows how far the line goes across and how far up or down.', SEL.steps),
        rung(flat ? 'The line goes across but does not go up or down at all. How much does it rise for each 1 across?'
          : up ? 'The line goes straight up and does not go across at all. What is the across step? Can you divide by it?'
            : 'The line goes ' + dx + ' across and ' + Math.abs(dy) + ' ' + upDown(dy) + '. Is the gradient positive or negative? Which step goes on top?'),
        rung(flat ? 'It rises by 0 for each ' + dx + ' across. 0 ÷ ' + dx + ' = 0. The gradient is 0.'
          : up ? 'The across step is 0. You cannot divide by 0, so the gradient is undefined.'
            : 'Gradient = y-step ÷ x-step = ' + n(dy) + ' ÷ ' + dx + ' = ' + gText(g) + '.'),
      ],
      parallel: [
        rung(stage < 3 ? 'Look at line L and the point P. The new line goes through P and runs the same way as L.' : 'Parallel lines run the same way and never meet. Look at the gradient of L in the question.', stage < 3 ? SEL.hot : SEL.question),
        rung(stage < 3 ? 'Slide the same triangle from L to P. Do its steps change?' : 'The new line runs the same way as L. Does its gradient change, or stay the same?', pic(stage, SEL.steps)),
        rung('Parallel lines have the same gradient as L: ' + gText(g) + '.'),
      ],
    };
    qs.forEach((q) => { q.rungs = rungs[q.id]; });
    for (const q of qs) drawQ(q, (v) => Dr.slope(q.id === 'gradL' ? A : P, v));       // her gradient: a line through L's point, or through P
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
    const p = perp(g), side = (v) => (v > 0 ? 'right' : 'left');
    const rungs = {
      newx: [
        rung('Look at the arrow that goes up or down. A quarter turn makes it go across.', SEL.ystep),
        rung('The y-step is ' + n(dy) + ': ' + Math.abs(dy) + ' ' + upDown(dy) + '. After a quarter turn, does it point left or right?'),
        rung(upDown(dy)[0].toUpperCase() + upDown(dy).slice(1) + ' turns into ' + side(nx) + '. The new x-step is ' + n(nx) + '.'),
      ],
      newy: [
        rung('Look at the arrow that goes across. A quarter turn makes it go up or down.', SEL.xstep),
        rung('The x-step is ' + n(dx) + ': ' + dx + ' to the right. After a quarter turn, does it point up or down?'),
        rung('Right turns into up. The new y-step is ' + n(ny) + '.'),
      ],
      perp: stage === 1 ? [
        rung('Look at the turned triangle. Its two arrows are the new x-step and the new y-step.', SEL.turned),
        rung('New x-step ' + n(nx) + ', new y-step ' + n(ny) + '. Gradient is y-step ÷ x-step. What is ' + n(ny) + ' ÷ ' + br(nx) + '?'),
        rung(n(ny) + ' ÷ ' + br(nx) + ' = ' + gText(p) + '. It is the same as flipping ' + gText(g) + ' and changing the sign.'),
      ] : stage === 2 ? [
        rung('Turn the triangle on L a quarter around A. Where do its arrows point after the turn?', SEL.steps),
        rung('L goes ' + dx + ' across and ' + Math.abs(dy) + ' ' + upDown(dy) + '. The steps swap places and one sign changes. What are the new steps?'),
        rung('The new steps are ' + n(nx) + ' across and ' + n(ny) + ' up. Gradient = ' + n(ny) + ' ÷ ' + br(nx) + ' = ' + gText(p) + '.'),
      ] : [
        rung('Perpendicular lines meet at a right angle. Think of turning the line a quarter. Look at the gradient of L.', SEL.question),
        rung('Flip ' + gText(g) + ': top and bottom swap places. Then change the sign.'),
        rung('Flip ' + gText(g) + ' to get ' + gText(flip(g)) + '. Change the sign: ' + gText(p) + '.'),
      ],
    };
    qs.forEach((q) => { q.rungs = rungs[q.id]; });
    for (const q of qs) {
      if (q.id === 'newx') drawQ(q, (v) => Dr.segment(A, { x: A.x + v, y: A.y }));                                  // the turned x-step, from A
      else if (q.id === 'newy') drawQ(q, (v) => Dr.segment({ x: A.x + nx, y: A.y }, { x: A.x + nx, y: A.y + v })); // the turned y-step, from its corner
      else drawQ(q, (v) => Dr.slope(A, v));
    }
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
    // the fraction she flips: the improper form for a mixed number
    const base = kind === 'mixed' ? L.qText(g) : text, top = Math.abs(g.n || 0), bottom = g.d;
    const abs = Math.abs(whole * q + p);
    const flipsFirst = stage === 1 && !isUndef(g) && !L.isZero(g);
    const rungs = {
      tofrac: [
        rung('Look at ' + text + '. It is a whole number and a fraction together. Write it as one fraction.', SEL.question),
        rung('How many ' + q + 'ths are in ' + whole + ' whole? Then add ' + p + ' more ' + q + 'ths.'),
        rung('Write ' + whole + ' as ' + q + 'ths: ' + whole + ' = ' + whole * q + '/' + q + '. Add ' + p + '/' + q + ': ' + abs + '/' + q + '.' + (sign < 0 ? ' It is negative: ' + L.qText(g) + '.' : '')),
      ],
      flip: [
        rung('Flip means the top and the bottom swap places. Look at ' + base + '. What is on top, and what is underneath?', SEL.question),
        rung(kind === 'whole' ? base + ' is ' + base + '/1: ' + n(g.n) + ' on top, 1 underneath. Swap them. What do you get?'
          : base + ' has a top number and a bottom number. Swap them. What do you get?'),
        rung('Swap top and bottom: ' + base + ' becomes ' + L.qText(flip(g)) + '. The sign stays for now.'),
      ],
      perp: isUndef(g) ? [
        rung('A straight-up line turned a quarter lies flat. Does a flat line go up or down at all?', SEL.question),
        rung('A flat line does not go up at all. How much does it go up for each 1 across?'),
        rung('A straight-up line turns flat. The gradient of a flat line is 0.'),
      ] : L.isZero(g) ? [
        rung('A flat line goes straight across. Turn it a quarter. Which way does it point now?', SEL.question),
        rung('A line pointing straight up has no across step. Can you divide by 0?'),
        rung('A flat line turns straight up, and a straight-up line has an undefined gradient.'),
      ] : [
        rung(flipsFirst ? 'You flipped it. Now look at the sign of the number. A quarter turn changes the sign.' : 'Perpendicular needs two moves: flip it, then change the sign. Look at ' + text + '.', SEL.question),
        rung(flipsFirst ? 'You have ' + L.qText(flip(g)) + '. Now change its sign. Is it positive or negative after that?' : (kind === 'whole' ? base + ' is ' + base + '/1. Flip it: top and bottom swap. Then change the sign. What number is that?' : 'Flip ' + base + ': top and bottom swap. Then change the sign. What number is that?')),
        rung('Flip ' + base + ' to get ' + L.qText(flip(g)) + '. Change the sign: ' + L.qText(right) + '.'),
      ],
    };
    qs.forEach((x) => { x.rungs = rungs[x.id]; });
    // the picture: L through the middle of the grid; her gradient is the line she would turn it into (the two steps before it are numbers, not lines)
    const O = { x: 0, y: 0 };
    // the two number steps (a mixed number as a fraction, the flipped fraction) are written on the picture as words: there is no line to draw yet
    const WORDS_AT = { x: 0, y: -3 };
    for (const x of qs) drawQ(x, x.id === 'perp' ? (v) => Dr.slope(O, v) : (v) => Dr.tag(WORDS_AT, L.qText(v)));
    return { level: 'reciprocal', O, stage, kind, sign, whole, p, q, g, text, qs, answer: 'Gradient ' + gText(right),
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
    if (stage < 3) qs.push({ id: 'gradL', kind: 'gradient', title: lead('We need the gradient of L first. It is the number in front of x, once y is on its own.', 'What is it?'), truth: g, opts: options([
      { text: gHTML(g), val: g, ok: true, why: form === 'general' ? 'Get y alone. ' + (a === 1 ? '' : a) + 'x moves across as −' + (a === 1 ? '' : a) + 'x. Divide by ' + br(b) + ': −' + a + ' ÷ ' + br(b) + ' = ' + L.qText(g) + '. That is the gradient.' : work[work.length - 1] + '.' }, ...gradTraps, ...steepExtras(g)], sameGradient) });
    const slip = form === 'general' ? Q(a, b) : null;               // her Q2c: the sign lost while rearranging
    const slipOpt = slip && { text: gHTML(want === 'perpendicular' ? perp(slip) : slip), val: want === 'perpendicular' ? perp(slip) : slip, trap: 'rearrange-sign',
      why: 'Check the gradient of L first. Moving ' + (a === 1 ? '' : a) + 'x across makes it −' + (a === 1 ? '' : a) + 'x: gradient ' + L.qText(g) + '.' };
    qs.push({ id: 'want', kind: 'gradient', title: stage < 3 ? 'So a line ' + want + ' to L has gradient…' : 'Gradient of a line ' + want + ' to L?',
      truth: want === 'perpendicular' ? perp(g) : g,
      opts: want === 'perpendicular' ? perpOptions(g, [slipOpt].filter(Boolean)) : parallelOptions(g, [slipOpt].filter(Boolean)) });
    const result = want === 'perpendicular' ? perp(g) : g;
    const xa = a === 1 ? '' : a, perpWant = want === 'perpendicular';
    const rungs = {
      gradL: form === 'general' ? [
        rung('Get y on its own. Look at the equation: which term is with y, and which term is with x?', SEL.question),
        rung('Move ' + xa + 'x to the other side of the equals sign. What sign does it get there?'),
        rung(xa + 'x moves across and becomes −' + xa + 'x.' + (b === 1 ? '' : ' Divide everything by ' + br(b) + '.') + ' The number in front of x is ' + gText(g) + '.'),
      ] : [
        rung('y is already on its own. Look at the number in front of x, and its sign.', SEL.question),
        rung('The gradient is the number in front of x. Which number is that? Not the number with no x.'),
        rung('The number in front of x is ' + n(m) + ', so the gradient is ' + n(m) + '.'),
      ],
      want: [
        rung(stage < 3 ? 'Look at the question: the new line is ' + want + ' to L. ' + (perpWant ? 'That means a quarter turn.' : 'That means it goes the same way.') : 'Get y on its own. The number in front of x is the gradient of L. Look at the equation.', stage < 3 ? TITLE : SEL.question),
        rung(stage < 3 ? (perpWant ? 'L has gradient ' + gText(g) + '. Flip it, then change the sign. What do you get?' : 'Do parallel lines have the same gradient, or a different one?')
          : 'Find the gradient of L first. Then ' + (perpWant ? 'flip it and change the sign.' : 'keep it the same.')),
        rung(perpWant ? 'L has gradient ' + gText(g) + '. Flip it: ' + gText(flip(g)) + '. Change the sign: ' + gText(result) + '.'
          : 'Parallel means the same gradient as L: ' + gText(g) + '.'),
      ],
    };
    qs.forEach((q) => { q.rungs = rungs[q.id]; });
    for (const q of qs) drawQ(q, (v) => Dr.slope(A, v));                   // her gradient through the point L was built on
    return { level: 'equation', stage, form, want, a, b, d, m, c, g, A, B, text, work, qs, answer: 'Gradient ' + gText(result),
      statement: 'Line L: ' + text + '. Find the gradient of a line ' + want + ' to L.' };
  }

  /* ================= ⑤ Find k ================= */

  function findkRound(stage = 1) {
    const want = pick(['perpendicular', 'perpendicular', 'perpendicular', 'parallel']);
    const g = niceG(3);
    const m = want === 'perpendicular' ? perp(g) : g;
    const r = C.ROUNDS.find(stage, m);
    const need = { id: 'need', kind: 'gradient', title: lead('The ' + gText(g) + ' is the other line, not AB. AB is ' + want + ' to it' + (want === 'perpendicular' ? ': flip it and change the sign.' : ', so it goes the same way.'), 'What must the gradient of AB be?'), truth: m,
      opts: want === 'perpendicular' ? perpOptions(g) : parallelOptions(g) };
    const statement = r.statement.replace(/The gradient of AB is [^.]*\./, 'AB is ' + want + ' to a line with gradient ' + gText(g) + '.');
    const { A, B, dx, dy, unknown } = r, mT = gText(m), pos = L.sign(m) > 0;
    const coord = unknown === 'x2' ? 'x' : 'y', known = unknown === 'x2' ? A.x : unknown === 'y2' ? A.y : B.y;
    const goesRight = dx > 0;                                         // from A to B
    need.rungs = [
      rung('Look at the question. How are AB and the other line related: parallel or perpendicular?', SEL.question),
      rung(want === 'perpendicular' ? 'Perpendicular is a quarter turn. The other line has gradient ' + gText(g) + '. Flip it and change the sign. What do you get?'
        : 'Parallel lines go the same way. Do they have the same gradient, or a different one?'),
      rung(want === 'perpendicular' ? 'Flip ' + gText(g) + ' to get ' + gText(flip(g)) + '. Change the sign: ' + mT + '.' : 'AB is parallel to the other line, so its gradient is the same: ' + mT + '.'),
    ];
    drawQ(need, (v) => Dr.slope(unknown === 'y1' ? B : A, v));        // the gradient AB needs, as a line through the point she knows
    const byId = Object.fromEntries(r.qs.map((x) => [x.id, x]));
    byId.letter.rungs = byId.letter.rungs.map((g) => rung(g.say, g.look === 'question' ? SEL.question : undefined));   // Point Lab's words, in Turn's shape
    if (byId.direction) {
      const lineWord = dy > 0 ? 'up' : 'down';
      byId.direction.rungs = [
        rung('Look at the gradient of AB: ' + mT + '. Is it positive or negative?', SEL.question),
        unknown === 'x2' ? rung('From A to B the line goes ' + lineWord + '. The gradient is ' + sgn(L.sign(m)) + '. Do you go right or left to do that?')
          : rung('From A to B you go ' + (goesRight ? 'right' : 'left') + '. The gradient is ' + sgn(L.sign(m)) + '. Does the line go up or down that way?'),
        unknown === 'x2' ? rung('The line goes ' + lineWord + ' from A to B and the gradient is ' + sgn(L.sign(m)) + ', so you go ' + (dx > 0 ? 'right' : 'left') + '. B is to the ' + (dx > 0 ? 'right' : 'left') + ' of A.')
          : rung('From A to B you go ' + (goesRight ? 'right' : 'left') + ' and the line goes ' + lineWord + '. So ' + (unknown === 'y2' ? 'B is ' + (dy > 0 ? 'higher' : 'lower') + ' than A.' : 'A is ' + (dy > 0 ? 'lower' : 'higher') + ' than B.')),
      ];
    }
    if (byId.step) {
      byId.step.rungs = [
        rung('Gradient = y-step ÷ x-step. Look at which step you know and which step you need.', SEL.question),
        unknown === 'x2' ? rung('You know the y-step, ' + n(dy) + ', and the gradient, ' + mT + '. Divide the y-step by the gradient to get the x-step.')
          : rung('You know the x-step, ' + n(dx) + ', and the gradient, ' + mT + '. Multiply them to get the y-step.'),
        rung('Work it out. ' + (unknown === 'x2' ? 'x-step = ' + n(dy) + ' ÷ ' + br(m) + ' = ' + n(dx) + '.' : 'y-step = ' + mT + ' × ' + br(dx) + ' = ' + n(dy) + '.')),
      ];
    }
    // where AB's gradient comes from: the number in the question belongs to the OTHER line
    const whyM = want === 'perpendicular'
      ? 'The ' + gText(g) + ' in the question is the other line. AB is perpendicular to it: flip and change the sign. AB has gradient ' + mT + '.'
      : 'The ' + gText(g) + ' in the question is the other line. AB is parallel to it, so AB has the same gradient: ' + mT + '.';
    const whyShort = 'AB is ' + want + ' to the ' + gText(g) + ' line, so its gradient is ' + mT + '.';
    const otherK = unknown === 'x2' ? L.add(A.x, L.div(Q(dy), g)) : unknown === 'y2' ? L.add(A.y, L.mul(g, Q(dx))) : L.sub(Q(B.y), L.mul(g, Q(dx)));
    if (want === 'perpendicular' && !L.eq(otherK, byId.a.truth) && !byId.a.typed.some((t) => L.eq(t.val, otherK)))
      byId.a.typed.push({ val: otherK, trap: 'used-other-gradient', why: 'You used ' + gText(g) + '. ' + whyM + ' Use ' + mT + ' to find the step.', draw: byId.a.drawOf ? byId.a.drawOf(otherK) : undefined });
    byId.a.rungs = [
      rung('First: AB is ' + want + ' to a line with gradient ' + gText(g) + '. What is the gradient of AB? ' + (want === 'perpendicular' ? 'Flip it and change the sign.' : 'Parallel lines have the same gradient.'), SEL.question),
      rung(stage === 1 ? 'The ' + (unknown === 'x2' ? 'x' : 'y') + '-step is ' + n(unknown === 'x2' ? dx : dy) + '. ' + (unknown === 'y1' ? 'Go from B back to A, so take the step away from ' : 'Add the step to ') + n(known) + '. What do you get?'
        : 'AB has gradient ' + mT + '. Find the step with it: gradient = y-step ÷ x-step. Then ' + (unknown === 'y1' ? 'take it away from' : 'add it to') + ' the ' + coord + ' you know, ' + n(known) + '.'),
      rung(want[0].toUpperCase() + want.slice(1) + ' to ' + gText(g) + ', so AB has gradient ' + mT + '. ' + r.say),
    ];
    return { ...r, level: 'findk', want, g, statement, qs: [need, ...r.qs],   // need first, then Point Lab's letter question: k is a number of the hidden point
      say: whyShort + ' ' + r.say,
      miss: 'Not quite. ' + whyM + ' Use ' + mT + ' to find the step.' };
  }

  /* ================= ⑥ Perpendicular? ================= */

  const VERDICTS = ['perpendicular', 'parallel', 'neither'];

  function checkRound(stage = 1) {
    let a1, b1;
    do { a1 = rnd(1, 5); b1 = rndNZ(5); } while (gcd(a1, Math.abs(b1)) !== 1 || a1 === Math.abs(b1));
    const truth = pick(['perpendicular', 'perpendicular', 'parallel', 'neither', 'neither']);
    const lookalike = pick(['sign-only', 'swapped', 'random']);
    let a2, b2;
    if (truth === 'perpendicular') { a2 = Math.abs(b1); b2 = b1 > 0 ? -a1 : a1; }            // (b, −a), x-number made positive
    else if (truth === 'parallel') { const k = rnd(1, 3); a2 = k * a1; b2 = k * b1; }
    else if (lookalike === 'sign-only') { a2 = a1; b2 = -b1; }                               // gradient −g: looks turned, is not
    else if (lookalike === 'swapped') { a2 = Math.abs(b1); b2 = b1 > 0 ? a1 : -a1; }       // gradient 1/g: flipped, sign kept
    else { do { a2 = rnd(1, 5); b2 = rndNZ(5); } while (a1 * a2 + b1 * b2 === 0 || a1 * b2 === a2 * b1); }
    // Backwards: the lines are chosen through grid points, then the equations are built from them. Two lines that
    // meet cross at P1, so the picture shows the right angle (or its lookalike); parallel lines each get their own point.
    let P1, P2, d1, d2;
    do {
      P1 = { x: rnd(-3, 3), y: rnd(-3, 3) };
      P2 = truth === 'parallel' ? { x: rnd(-3, 3), y: rnd(-3, 3) } : P1;
      d1 = a1 * P1.x + b1 * P1.y; d2 = a2 * P2.x + b2 * P2.y;
    } while (!d1 || !d2 || (truth === 'parallel' && d2 * a1 === d1 * a2));
    const g1 = Q(-a1, b1), g2 = Q(-a2, b2), prod = L.mul(g1, g2);
    const t1 = general(a1, b1, d1), t2 = general(a2, b2, d2);
    const gWhy = (a, b, g) => 'Get y alone. ' + (a === 1 ? '' : a) + 'x moves across as −' + (a === 1 ? '' : a) + 'x. Divide by ' + br(b) + '. The number in front of x is −' + a + ' ÷ ' + br(b) + ' = ' + L.qText(g) + '. That is the gradient.';
    const qs = [];
    if (stage === 1) {
      qs.push({ id: 'g1', kind: 'gradient', title: lead('The gradient is the number in front of x once y is alone. Do line 1 first.', 'Gradient of line 1?'), truth: g1, opts: options([
        { text: gHTML(g1), val: g1, ok: true, why: gWhy(a1, b1, g1) },
        { text: gHTML(neg(g1)), val: neg(g1), trap: 'rearrange-sign', why: 'The x-term changed sign when it moved across, and you kept it. Move it across, then divide by the number in front of y.' },
        { text: gHTML(flip(g1)), val: flip(g1), trap: 'b-over-a', why: 'That is upside down. Put the number with x on top and the number with y underneath.' },
        ...steepExtras(g1),
      ], sameGradient) });
      qs.push({ id: 'g2', kind: 'gradient', title: lead('Same again for line 2.', 'Gradient of line 2?'), truth: g2, opts: options([
        { text: gHTML(g2), val: g2, ok: true, why: gWhy(a2, b2, g2) },
        { text: gHTML(neg(g2)), val: neg(g2), trap: 'rearrange-sign', why: 'The x-term changed sign when it moved across, and you kept it. Move it across, then divide by the number in front of y.' },
        { text: gHTML(flip(g2)), val: flip(g2), trap: 'b-over-a', why: 'That is upside down. Put the number with x on top and the number with y underneath.' },
        ...steepExtras(g2),
      ], sameGradient) });
    }
    if (stage < 3) {
      qs.push({ id: 'product', kind: 'num', title: lead('Lines at right angles have gradients that multiply to −1.', 'Multiply the two gradients. ' + L.qText(g1) + ' × ' + br(g2) + ' = ?'), truth: prod, opts: options([
        { text: L.qText(prod), val: prod, ok: true, why: L.qText(g1) + ' × ' + br(g2) + ' = ' + L.qText(prod) + (L.eq(prod, Q(-1)) ? '. It is −1, so the lines are perpendicular.' : '. That is not −1, so the lines are not perpendicular.') },
        { text: L.qText(neg(prod)), val: neg(prod), trap: 'product-sign', why: 'The sign is wrong. A negative times a positive is negative. Two negatives make a positive.' },
        { text: L.qText(L.add(g1, g2)), val: L.add(g1, g2), trap: 'added-gradients', why: 'You added the gradients. Multiply them: top times top, bottom times bottom.' },
        { text: L.qText(L.div(g1, g2)), val: L.div(g1, g2), trap: 'divided-gradients', why: 'You divided the gradients. Multiply them: top times top, bottom times bottom.' },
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
    qs.push({ id: 'verdict', kind: 'tag', title: lead('Perpendicular: the gradients multiply to −1. Parallel: the gradients are equal.', 'Line 1 and line 2 are…'), truth, opts: VERDICTS.map((v) => (v === truth
      ? { text: v, val: v, ok: true, why: whyRight }
      : { text: v, val: v, trap: 'said-' + v, why: v === 'neither' ? (truth === 'perpendicular' ? 'Multiply the gradients: ' + L.qText(prod) + '. That means perpendicular.' : 'Both gradients are ' + L.qText(g1) + '. That means parallel.') : reason[v] })) });
    const gradRungs = (a, b, t, g, k) => [
      rung('Look at line ' + k + ': ' + t + '. You need y on its own on one side.', SEL.question),
      rung('Move ' + (a === 1 ? '' : a) + 'x to the other side. What sign does it get there?' + (b === 1 ? '' : ' Then divide by ' + br(b) + '.')),
      rung((a === 1 ? '' : a) + 'x moves across and becomes −' + (a === 1 ? '' : a) + 'x.' + (b === 1 ? '' : ' Divide by ' + br(b) + '.') + ' The gradient is ' + L.qText(g) + '.'),
    ];
    const rungs = {
      g1: gradRungs(a1, b1, t1, g1, 1),
      g2: gradRungs(a2, b2, t2, g2, 2),
      product: [
        rung('Look at the two gradients. You multiply them: top times top, and bottom times bottom.', SEL.question),
        rung('Are the signs the same or different? What does that make the sign of the answer?'),
        rung('Top times top, bottom times bottom: ' + L.qText(g1) + ' × ' + br(g2) + ' = ' + L.qText(prod) + '.'),
      ],
      verdict: [
        rung(stage < 3 ? 'Look at the product of the gradients. Perpendicular needs exactly −1. Parallel needs equal gradients.' : 'Get both gradients: y on its own, then the number in front of x. Then multiply them.', SEL.question),
        rung(stage < 3 ? 'Is the product exactly −1: perpendicular? Are the gradients equal: parallel? If neither is true, the answer is neither.'
          : 'Perpendicular: the gradients multiply to −1. Parallel: the gradients are equal. Anything else is neither.'),
        rung(truth === 'perpendicular' ? L.qText(g1) + ' × ' + br(g2) + ' = −1, so the lines are perpendicular.'
          : truth === 'parallel' ? 'Both gradients are ' + L.qText(g1) + ', so the lines are parallel.'
            : 'The product ' + L.qText(prod) + ' is not −1 and the gradients differ, so the answer is neither.'),
      ],
    };
    qs.forEach((q) => { q.rungs = rungs[q.id]; });
    const at = { x: (P1.x + P2.x) / 2, y: (P1.y + P2.y) / 2 };                // where the verdict is written: the crossing, or between the two lines
    for (const q of qs) {
      if (q.id === 'g1') drawQ(q, (v) => Dr.slope(P1, v));
      else if (q.id === 'g2') drawQ(q, (v) => Dr.slope(P2, v));
      else if (q.id === 'verdict') drawQ(q, (v) => Dr.tag(at, v));
      else if (q.id === 'product') drawQ(q, (v) => Dr.tag(at, L.qText(v)));          // a number, written on the picture beside the lines
    }
    return { level: 'check', stage, truth, lookalike, a1, b1, d1, a2, b2, d2, P1, P2, g1, g2, t1, t2, qs, answer: 'They are ' + truth,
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
    const bad = lines.find((l) => !lineRight(l));
    const FIND = {
      'rearrange-sign': 'Find the line where the x term moves to the other side. Did its sign change?',
      'b-over-a': 'Find the line where you divide to get the gradient. Which number goes on top?',
      'flip-only': 'Find the line that turns the gradient. A turn needs a flip and a sign change. Did it get both?',
      'sign-only': 'Find the line that turns the gradient. A turn needs a flip and a sign change. Did it get both?',
      'not-flipped': 'Find the line that flips the number. Did the top and the bottom swap?',
      'sign-kept': 'Find the line that changes the sign. Did the sign change?',
    };
    const FIX = {
      'rearrange-sign': 'Moving an x term across changes its sign.',
      'b-over-a': 'Divide by the number in front of y.',
      'flip-only': 'It needs the sign change too.',
      'sign-only': 'It needs the flip too.',
      'not-flipped': 'Swap the top and the bottom.',
      'sign-kept': 'The sign must change.',
    };
    const rungs = [
      rung('Read the lines one at a time. Does each line follow from the line before?'),
      rung(FIND[err]),
      rung('The wrong line is: ' + bad.text + '. ' + FIX[err]),
    ];
    return { level: 'mistake', topic, err, title, lines, rungs };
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

  return { ROUNDS, mistakeRound, lineRight, general, perpOptions, parallelOptions, gText, VERDICTS, TITLE, SEL };
})();
