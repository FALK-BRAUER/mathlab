/* mathlab writer — the equation of a straight line: the rounds of Line Writer (textbook 17E–G).

   Pure: no DOM, so tools/check-coord.mjs plays every round in node. Depends on MathLab, Linear,
   Coord and Turn. Same contract as Coord's and Turn's rounds: each question lists its options
   with a `val`, exactly one marked ok; every wrong option names the mistake (`trap`) and says why.

   Every round is built backwards: pick the line first (gradient m, crossing c), then the points,
   the equation text or the story that lead to it. A question of kind 'line' has an equation
   { co, k } as its value and is judged as a line (any equivalent equation counts); kind 'form'
   asks for one exact way of writing it (general form ax + by = d with a positive, or y = mx + c). */

const Writer = (() => {
  const { rnd, pick } = MathLab;
  const L = Linear, C = Coord, T = Turn;
  const { Q, MINUS } = L;
  const { n, pt, br, inside, options, rndNZ, sameNum, samePoint, sameTag, sameGradient } = C;
  const gHTML = C.gradientHTML;
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const qn = (q) => (typeof q === 'object' ? q : Q(q));

  /* ---------- Stuck? ladders ----------
     Every question carries `rungs`: three { look, say }. Rung 1 says where to look (`look` names the
     part of the card the app lights: question, options, grid, A, B, P, M, L, tri, bar, work), rung 2
     asks a question with her numbers, rung 3 does the step and gives its answer. At most 25 words
     each. A rung that gives an equation ends with "Write it as: y = …" so the checker can read it back. */
  const ladder = (a, b, c) => [a, b, c].map(([look, say]) => ({ look, say }));
  /** Both m and c are known: put them in y = mx + c. */
  const assemble = (m, c, answer) => ladder(
    ['question', 'You know m and c now. m goes in front of x. c stands on its own.'],
    ['options', 'm is ' + L.qText(qn(m)) + ' and c is ' + L.qText(qn(c)) + '. Put them in y = mx + c. Mind each sign.'],
    ['options', 'Put m and c in. Write it as: ' + (answer || mcText(m, c)) + '.']);
  /** m is known and c is not: the point makes the equation true, so it gives c. */
  const fromPoint = (m, P, c, who = { look: 'P', name: 'the point' }) => ladder(
    [who.look, 'The line goes through ' + who.name + '. Its x and y make the equation true.'],
    ['question', 'Start with y = ' + term(m, 'x') + ' + c. Put in x = ' + n(P.x) + ' and y = ' + n(P.y) + '. Solve for c.'],
    ['question', n(P.y) + ' = ' + L.qText(qn(m)) + ' × ' + br(P.x) + ' + c, so c = ' + L.qText(qn(c)) + '. Write it as: ' + mcText(m, c) + '.']);

  /* ---------- writing lines ---------- */

  /** "7x", "−x", "x", "5/2x" — a coefficient in front of a letter. */
  function term(k, v) {
    k = qn(k);
    if (L.eq(k, 1)) return v;
    if (L.eq(k, -1)) return MINUS + v;
    return L.qText(k) + v;
  }
  /** " + 3" / " − 3" for a term after the first. */
  const then = (k, v) => (L.sign(qn(k)) < 0 ? ' ' + MINUS + ' ' : ' + ') + term(L.abs(qn(k)), v);
  const thenNum = (k) => (L.sign(qn(k)) < 0 ? ' ' + MINUS + ' ' : ' + ') + L.qText(L.abs(qn(k)));

  /** y = mx + c as plain text (the checker parses it) and as HTML (the kid reads it). */
  const mcText = (m, c, y = 'y', x = 'x') => y + ' = ' + (L.isZero(qn(m)) ? L.qText(qn(c))
    : term(m, x) + (L.isZero(qn(c)) ? '' : thenNum(c)));
  const mcLine = (m, c) => L.lineMC(qn(m), qn(c));
  const mcHTML = (m, c) => L.show(mcLine(m, c), 'mc');
  /** ax + by = d as written, signs and all (the form trap needs −5x − 2y = −6 shown as it is). */
  const genText = (a, b, d) => term(a, 'x') + then(b, 'y') + ' = ' + L.qText(qn(d));
  const genHTML = (a, b, d) => genText(a, b, d);
  /** Integer, reduced, a positive: the general form of a line. */
  function general(e) {
    const s = L.normal(e);
    return { a: s.co.x.n, b: s.co.y.n, d: s.k.n };
  }

  const lineOpt = (e, more) => ({ text: L.show(e, 'mc'), val: e, ...more });
  const sameLine = (e, f) => L.equivalent(e, f);
  const sameForm = (u, v) => u.shape === v.shape && (u.shape === 'general'
    ? u.a === v.a && u.b === v.b && u.d === v.d
    : L.eq(u.m, v.m) && L.eq(u.c, v.c));
  const numOpt = (v, more) => ({ text: L.qHTML(qn(v)), val: qn(v), ...more });

  /** A gradient p/q (q ≤ 3 or whole) with room on the grid. */
  function slope(whole = 0.5) {
    if (Math.random() < whole) return Q(rndNZ(3));
    for (;;) {
      const p = rndNZ(3), q = rnd(2, 3);
      if (gcd(p, q) === 1) return Q(p, q);
    }
  }
  /** A grid point on y = mx + c with whole coordinates, or null. */
  function latticeOn(m, c, avoid = []) {
    const xs = [];
    for (let x = -5; x <= 5; x++) {
      const y = L.add(L.mul(m, x), c);
      if (L.isInt(y) && Math.abs(L.num(y)) <= 5 && !avoid.some((p) => p.x === x)) xs.push({ x, y: L.num(y) });
    }
    return xs.length ? pick(xs) : null;
  }

  /* ================= ① Read m and c ================= */

  /** y = mx + c in the shapes the test uses: c first, a bracket, no c, both sides scaled. */
  function readRound(stage = 1) {
    const shape = pick(['c-first', 'bracket', 'no-c', 'scaled', 'c-first', 'scaled']);
    let m, c, k = 1, h = 0, text;
    const mTraps = [], cTraps = [];
    if (shape === 'c-first') {
      m = rndNZ(5); c = rndNZ(5);
      text = 'y = ' + n(c) + then(m, 'x');
      mTraps.push(numOpt(c, { trap: 'first-number', why: 'The gradient is the number in front of x, wherever it stands. ' + n(c) + ' has no x.' }));
      cTraps.push(numOpt(m, { trap: 'c-is-m', why: n(m) + ' is in front of x: that is the gradient. c is the number on its own.' }));
    } else if (shape === 'bracket') {
      do { k = pick([2, -2, 3, -3]); h = rndNZ(2); } while (Math.abs(k * h) > 6);
      m = k; c = k * h;
      text = 'y = ' + n(k) + '(x' + thenNum(h) + ')';
      cTraps.push(numOpt(h, { trap: 'bracket-not-expanded', why: 'The bracket is not multiplied out yet. Multiply first: ' + n(k) + ' × ' + br(h) + ' = ' + n(c) + '. That is c.' }));
    } else if (shape === 'no-c') {
      m = rndNZ(5); c = 0;
      if (Math.abs(m) === 1) m *= rnd(2, 5);
      text = 'y = ' + term(m, 'x');
      cTraps.push(numOpt(m, { trap: 'c-is-m', why: 'There is no number on its own, so c = 0. The line goes through (0, 0).' }));
      cTraps.push(numOpt(1, { trap: 'zero-c-as-1', why: 'Nothing added means c = 0, not 1. The line goes through (0, 0).' }));
    } else {
      k = rnd(2, 4); m = rndNZ(3); c = rndNZ(3);
      text = k + 'y = ' + term(k * m, 'x') + thenNum(k * c);
      mTraps.push(numOpt(k * m, { trap: 'not-divided', why: 'Get y on its own first: divide every term by ' + k + '. ' + n(k * m) + ' ÷ ' + k + ' = ' + n(m) + '.' }));
      cTraps.push(numOpt(k * c, { trap: 'not-divided', why: 'You did not divide the number on its own. Divide every term by ' + k + ': ' + n(k * c) + ' ÷ ' + k + ' = ' + n(c) + '.' }));
    }
    mTraps.push(numOpt(-m, { trap: 'gradient-sign', why: 'The sign belongs to the x-term. Read it with its sign: ' + n(m) + '.' }));
    if (c !== 0) cTraps.push(numOpt(-c, { trap: 'c-sign', why: 'The sign belongs to the number. Read the minus or plus in front of it: c = ' + n(c) + '.' }));
    // Stuck? rungs: the shape of the equation decides what to look at
    const plainM = ladder(['question', 'Find the x. The gradient is the number stuck to it, with its sign.'],
      ['question', 'Which number sits right in front of the x? Is there a minus before it?'],
      ['question', 'The number in front of x is ' + n(m) + '. So m = ' + n(m) + '.']);
    const mRungs = shape === 'bracket' ? ladder(['question', 'There is a bracket. Multiply it out first, then look for the number in front of x.'],
      ['question', 'What is ' + n(k) + ' times x? Read its sign.'],
      ['question', 'Multiply out: ' + n(k) + ' × x = ' + term(k, 'x') + '. So m = ' + n(m) + '.'])
      : shape === 'scaled' ? ladder(['question', 'The y has a number in front. Make y plain first: divide every term by it.'],
        ['question', 'Divide the x-term by ' + k + '. What do you get? Keep its sign.'],
        ['question', n(k * m) + ' ÷ ' + k + ' = ' + n(m) + '. So m = ' + n(m) + '.']) : plainM;
    const cRungs = shape === 'bracket' ? ladder(['question', 'Multiply out the bracket first. c is the number left on its own.'],
      ['question', 'What is ' + n(k) + ' times the number inside the bracket? Mind its sign.'],
      ['question', n(k) + ' × ' + br(h) + ' = ' + n(c) + '. So c = ' + n(c) + '.'])
      : shape === 'scaled' ? ladder(['question', 'Make y plain first. The number on its own needs dividing too.'],
        ['question', 'What is ' + n(k * c) + ' ÷ ' + k + '? Mind the sign.'],
        ['question', n(k * c) + ' ÷ ' + k + ' = ' + n(c) + '. So c = ' + n(c) + '.'])
        : shape === 'no-c' ? ladder(['question', 'Look for a number on its own, with no x. Is there one?'],
          ['question', 'There is none. So how much is added to the x-term?'],
          ['question', 'Nothing is added, so c = 0. The line goes through (0, 0).'])
          : ladder(['question', 'Find the number with no x next to it. It stands on its own.'],
            ['question', 'Which number has no letter? Is there a minus before it?'],
            ['question', 'The number on its own is ' + n(c) + '. So c = ' + n(c) + '.']);
    const qs = [
      { id: 'm', kind: 'num', rungs: mRungs, title: lead('In y = mx + c, m is the gradient: how steep the line is.', 'What is m?'), truth: Q(m), opts: options([numOpt(m, { ok: true, why: 'm = ' + n(m) + ': the number in front of x.' }), ...mTraps], sameNum) },
      { id: 'c', kind: 'num', rungs: cRungs, title: 'y-intercept c? (Where the line crosses the y-axis.)', truth: Q(c), opts: options([numOpt(c, { ok: true, why: 'c = ' + n(c) + '. The line crosses the y-axis at (0, ' + n(c) + ').' }), ...cTraps], sameNum) },
    ];
    // predict, then see: c slides the line, m turns it
    const change = pick(['c', 'm']);
    if (stage === 1) qs.push({ id: 'change', kind: 'tag', rungs: ladder(
      ['grid', 'Look at the line. c is where it crosses the y-axis. m is how steep it is.'],
      ['question', change === 'c' ? 'If c gets bigger, what moves? Does the steepness change?' : 'If m changes, does the crossing point move? What changes instead?'],
      ['question', change === 'c' ? 'c moves the crossing point up. The steepness stays, so the line slides.' : 'm is the steepness. The crossing point stays, so the line turns.']), title: change === 'c' ? 'Guess: if c gets bigger, what does the line do?' : 'Guess: if m changes, what does the line do?',
      truth: change === 'c' ? 'slides' : 'turns', opts: options([
        { text: 'It slides up', val: 'slides', ok: change === 'c', trap: change === 'c' ? undefined : 'm-slides', why: change === 'c' ? 'Yes. c moves the crossing point up. The slope stays the same.' : 'm is the gradient: the line gets steeper or less steep. It turns around (0, ' + n(c) + ').' },
        { text: 'It turns', val: 'turns', ok: change === 'm', trap: change === 'm' ? undefined : 'c-turns', why: change === 'm' ? 'Yes. It turns around (0, ' + n(c) + '), where it crosses the y-axis.' : 'c only moves the crossing point. Same gradient, so the line slides.' },
      ], sameTag) });
    return { level: 'read', stage, shape, m, c, k, h, text, change, qs, answer: 'm = ' + n(m) + ', c = ' + n(c) };
  }

  /* ================= ② General form ↔ y = mx + c ================= */

  function formRound(stage = 1) {
    const dir = pick(['toGeneral', 'toMC']);
    let text, html, work, truth, opts, formA = 0, formB = 0, formD = 0, formQ = 0;
    if (dir === 'toGeneral') {
      let p, q;
      do { p = rndNZ(5); q = rnd(2, 4); } while (gcd(p, q) !== 1);
      const c = rndNZ(4), m = Q(p, q);
      text = mcText(m, c); html = mcHTML(m, c); formQ = q;
      const s = -p > 0 ? 1 : -1;                                     // make a positive
      const right = { shape: 'general', a: s * -p, b: s * q, d: s * q * c };
      truth = right;
      Object.defineProperty(truth, 'shown', { value: genText(right.a, right.b, right.d), enumerable: false });
      const F = (a, b, d) => ({ shape: 'general', a, b, d });
      const fopt = (f, more) => ({ text: genHTML(f.a, f.b, f.d), val: f, ...more });
      opts = options([
        fopt(right, { ok: true, why: '×' + q + ' every term, then move the x-term across: ' + genText(right.a, right.b, right.d) + '.' }),
        fopt(F(s * -p, s * q, s * c), { trap: 'fraction-one-term', why: 'The number on its own was not multiplied. Multiply every term by ' + q + ': ' + n(c) + ' × ' + q + ' = ' + n(q * c) + '.' }),
        fopt(F(-right.a, -right.b, -right.d), { trap: 'x-negative', why: 'Right line, wrong form. General form starts with a positive x-term: ×(−1) to get ' + genText(right.a, right.b, right.d) + '.' }),
        fopt(F(Math.abs(p), Math.abs(p) === p ? q : -q, Math.abs(p) === p ? q * c : -q * c), { trap: 'rearrange-sign', why: 'The sign must change when ' + term(p, 'x') + ' moves across. Change it, then check the other terms.' }),
      ], sameForm);
      work = [text, q + 'y = ' + term(p, 'x') + thenNum(q * c) + '   {×' + q + ' every term}',
        genText(-p, q, q * c) + '   {' + (p > 0 ? MINUS : '+') + term(Math.abs(p), 'x') + ' both sides}',
        s < 0 ? genText(right.a, right.b, right.d) + '   {×(−1): a positive}' : null].filter(Boolean);
    } else {
      let a, b;
      // b = −1 is left out: there −a/b = a, so the "gradient is a" trap of the gradient question would be right
      do { a = rnd(1, 5); b = rndNZ(5); } while (gcd(a, Math.abs(b)) !== 1 || Math.abs(b) === 1 && a === 1 || b === -1);
      const d = rndNZ(9);
      text = genText(a, b, d); html = text;
      const m = Q(-a, b), c = Q(d, b);
      truth = { shape: 'mc', m, c }; formA = a; formB = b; formD = d;
      Object.defineProperty(truth, 'shown', { value: mcText(m, c), enumerable: false });
      const fopt = (mm, cc, more) => ({ text: mcHTML(mm, cc), val: { shape: 'mc', m: mm, c: cc }, ...more });
      opts = options([
        fopt(m, c, { ok: true, why: 'Move ' + term(a, 'x') + ' across, then ÷ ' + br(b) + ' every term: ' + mcText(m, c) + '.' }),
        fopt(Q(a, b), c, { trap: 'rearrange-sign', why: 'The sign did not change when ' + term(a, 'x') + ' moved across. It becomes ' + MINUS + term(a, 'x') + '. Then divide.' }),
        Math.abs(b) !== 1 && fopt(Q(-a), Q(d), { trap: 'not-divided', why: 'y must be on its own. Divide every term by ' + br(b) + '.' }),
        fopt(Q(-b, a), c, { trap: 'b-over-a', why: 'Upside down. The gradient is the x-number divided by the y-number, with the sign changed.' }),
        fopt(m, Q(-d, b), { trap: 'c-sign', why: 'The number stays on its side: it keeps its sign. Then ÷ ' + br(b) + '.' }),
      ], sameForm);
      work = [text, term(b, 'y') + ' = ' + term(-a, 'x') + thenNum(d) + '   {' + MINUS + term(a, 'x') + ' both sides}',
        Math.abs(b) !== 1 || b === -1 ? mcText(m, c) + '   {÷ ' + br(b) + ' every term}' : null].filter(Boolean);
    }
    const mc = dir === 'toMC' ? { a: formA, b: formB, d: formD } : null;
    const rungs = dir === 'toGeneral'
      ? ladder(['question', 'There is a fraction. Look at the number on its bottom. Clear it first.'],
        ['question', 'Multiply every term by ' + formQ + ', the number on its own too. Then move the x-term across.'],
        ['question', 'Times ' + formQ + ', then move the x-term across. Write it as: ' + truth.shown + '.'])
      : ladder(['question', 'Get y on its own. Move the x-term to the other side first.'],
        ['question', 'A term that moves across changes its sign. Then what must you divide every term by?'],
        ['question', 'Move ' + term(mc.a, 'x') + ' across: it changes sign. Divide every term by ' + br(mc.b) + '. Write it as: ' + truth.shown + '.']);
    const qs = [];
    if (dir === 'toMC') {
      // the gradient of ax + by = d, asked first: she reads "the number in front of x" whatever the form, so a is offered
      const { a, b, d } = mc, m = truth.m, c = truth.c;
      const steps = (b === 1 ? '' : term(b, 'y') + ' = ' + term(-a, 'x') + thenNum(d) + ', so ') + mcText(m, c);
      const gopt = (v, more) => ({ text: L.qHTML(qn(v)), val: qn(v), ...more });
      if (stage === 1) {
        // one decision per screen: first move the x-term across, then divide
        const mv = (xs, ds) => term(b, 'y') + ' = ' + term(xs * -a, 'x') + thenNum(ds * d);
        const mopt = (xs, ds, more) => ({ text: mv(xs, ds), val: mv(xs, ds), ...more });
        qs.push({ id: 'move', kind: 'tag', title: lead('To read the gradient, y must be on its own. First move the ' + term(a, 'x') + ' to the other side.', 'What is left? ' + term(b, 'y') + ' = ?'), truth: mv(1, 1),
          rungs: ladder(['question', 'The ' + term(a, 'x') + ' has to leave the left side. It goes across the equals sign.'],
            ['question', 'A term that moves across changes its sign. What does ' + term(a, 'x') + ' become? Does the number stay as it is?'],
            ['question', term(a, 'x') + ' becomes ' + MINUS + term(a, 'x') + ' on the right. The number stays. So ' + mv(1, 1) + '.']),
          opts: options([
            mopt(1, 1, { ok: true, why: term(a, 'x') + ' moved across and changed sign. The number stays. Now ' + mv(1, 1) + '.' }),
            mopt(-1, 1, { trap: 'move-sign-x', why: 'The x-term kept its sign. It must change sign when it moves across. Try again.' }),
            mopt(1, -1, { trap: 'move-sign-number', why: 'The number on the right changed sign, but only the moved term should. Leave the number alone.' }),
            mopt(-1, -1, { trap: 'move-sign-both', why: 'Only the x-term moves across, so only it changes sign. Leave the number alone.' }),
          ], sameTag) });
      }
      qs.push({ id: 'grad', kind: 'num', title: lead(stage === 1 ? (b === 1 ? 'y is on its own now.' : 'Now divide every term by ' + br(b) + '. y is on its own.') : 'To read the gradient, get y on its own first.', 'What is the gradient? (How steep the line is.)'), truth: m,
        rungs: ladder(['question', 'Is y on its own yet? Find the gradient only when y is alone.'],
          ['question', 'Get y alone first. Then the number in front of x is the gradient.'],
          ['question', 'Move ' + term(a, 'x') + ' across: ' + (b === 1 ? '' : term(b, 'y') + ' = ' + term(-a, 'x') + thenNum(d) + '. Divide by ' + br(b) + ': ') + mcText(m, c) + '. The gradient is ' + L.qText(m) + '.']),
        opts: options([
          gopt(m, { ok: true, why: 'm = ' + L.qText(m) + '. Get y alone first: ' + steps + '.' }),
          gopt(a, { trap: 'gradient-is-a', why: 'That is the number in front of x, but y is not alone yet. Get y alone first: ' + steps + '. The gradient is ' + L.qText(m) + '.' }),
          gopt(Q(a, b), { trap: 'rearrange-sign', why: 'Moving ' + term(a, 'x') + ' to the other side makes it ' + MINUS + term(a, 'x') + '. The gradient is ' + L.qText(m) + '.' }),
          gopt(Q(-b, a), { trap: 'b-over-a', why: 'Upside down. Divide the x-number by the y-number, and change the sign: ' + L.qText(m) + '.' }),
        ], sameNum) });
    }
    qs.push({ id: dir, kind: 'form', rungs, title: dir === 'toGeneral' ? 'In general form? (ax + by = d, whole numbers, a positive)' : 'In gradient-intercept form? (y = mx + c)', truth, opts });
    return { level: 'form', stage, dir, text, html, work, gen: mc, qs, answer: work[work.length - 1].replace(/\s+\{.*\}$/, '') };
  }

  /* ================= ③ Intercepts ================= */

  function interceptRound(stage = 1) {
    let a, b, d;
    for (;;) {
      a = rnd(1, 5); b = rndNZ(5);
      const l = (a * Math.abs(b)) / gcd(a, Math.abs(b));
      d = l * rndNZ(3);
      if (gcd(gcd(a, Math.abs(b)), Math.abs(d)) === 1 && Math.abs(d / a) <= 5 && Math.abs(d / b) <= 5 && a !== Math.abs(b)) break;
    }
    const X = d / a, Y = d / b, text = genText(a, b, d);
    const popt = (p, more) => ({ text: pt(p), val: { x: Q(p.x), y: Q(p.y) }, ...more });
    const xq = { id: 'xint', kind: 'point', rungs: ladder(
      ['question', 'The x-axis is where y = 0. So cover the y-term: it counts as 0.'],
      ['question', 'What is left? ' + term(a, 'x') + ' = ' + n(d) + '. What must x be?'],
      ['question', (a === 1 ? '' : term(a, 'x') + ' = ' + n(d) + ', ') + 'so x = ' + n(X) + '. The point is (' + n(X) + ', 0).']), title: lead('Every point on the x-axis has y = 0. So cover the y-term: it counts as 0.', 'Where does the line cross the x-axis?'), truth: { x: Q(X), y: Q(0) }, opts: options([
      popt({ x: X, y: 0 }, { ok: true, why: (a === 1 ? 'With y = 0 you are left with x = ' + n(d) + '.' : 'With y = 0 you are left with ' + term(a, 'x') + ' = ' + n(d) + ', so x = ' + n(X) + '.') + ' The line crosses the x-axis at (' + n(X) + ', 0).' }),
      popt({ x: 0, y: X }, { trap: 'coords-swapped', why: 'You swapped the coordinates. On the x-axis y is 0, so the point is (' + n(X) + ', 0).' }),
      popt({ x: Y, y: 0 }, { trap: 'intercepts-swapped', why: 'You covered the wrong term. For the x-intercept, cover the y-term and solve for x.' }),
      popt({ x: -X, y: 0 }, { trap: 'intercept-sign', why: 'The sign is lost. Divide with the signs: ' + n(d) + ' ÷ ' + br(a) + ' = ' + n(X) + '.' }),
    ], (u, v) => samePoint(u, v)) };
    const yq = { id: 'yint', kind: 'point', rungs: ladder(
      ['question', 'The y-axis is where x = 0. So cover the x-term: it counts as 0.'],
      ['question', 'What is left? ' + term(b, 'y') + ' = ' + n(d) + '. What must y be?'],
      ['question', (b === 1 ? '' : term(b, 'y') + ' = ' + n(d) + ', ') + 'so y = ' + n(Y) + '. The point is (0, ' + n(Y) + ').']), title: lead('Every point on the y-axis has x = 0. So cover the x-term: it counts as 0.', 'Where does the line cross the y-axis?'), truth: { x: Q(0), y: Q(Y) }, opts: options([
      popt({ x: 0, y: Y }, { ok: true, why: (b === 1 ? 'With x = 0 you are left with y = ' + n(d) + '.' : 'With x = 0 you are left with ' + term(b, 'y') + ' = ' + n(d) + ', so y = ' + n(Y) + '.') + ' The line crosses the y-axis at (0, ' + n(Y) + ').' }),
      popt({ x: 0, y: d }, { trap: 'c-is-d', why: 'In ax + by = c, c is not where the line crosses. Put x = 0: ' + term(b, 'y') + ' = ' + n(d) + ', y = ' + n(Y) + '.' }),
      popt({ x: Y, y: 0 }, { trap: 'coords-swapped', why: 'You swapped the coordinates. On the y-axis x is 0, so the point is (0, ' + n(Y) + ').' }),
      popt({ x: 0, y: X }, { trap: 'intercepts-swapped', why: 'You covered the wrong term. For the y-intercept, cover the x-term and solve for y.' }),
      popt({ x: 0, y: -Y }, { trap: 'intercept-sign', why: 'The sign is lost. Divide with the signs: ' + n(d) + ' ÷ ' + br(b) + ' = ' + n(Y) + '.' }),
    ], (u, v) => samePoint(u, v)) };
    const qs = [xq, yq];
    return { level: 'intercepts', stage, a, b, d, X, Y, text, qs, answer: '(' + n(X) + ', 0) and (0, ' + n(Y) + ')' };
  }

  /** Why first, then the question (WRITING.md, Explain rule 1). */
  const lead = (why, ask) => '<span style="font-weight:400">' + why + '</span> ' + ask;

  /* ---------- the line question, shared by ④ to ⑦ ---------- */

  /** Find c from a point, and the line, with her substitution mistakes as traps. */
  function cQuestion(m, P, title, who = { look: 'P', name: 'the point' }) {
    const c = L.sub(Q(P.y), L.mul(m, P.x));
    return { id: 'c', kind: 'num', rungs: ladder(
      [who.look, 'The line goes through ' + who.name + '. Its x and y make the equation true.'],
      ['question', 'Start with y = ' + term(m, 'x') + ' + c. Put in x = ' + n(P.x) + ' and y = ' + n(P.y) + '. What is left to find?'],
      ['question', n(P.y) + ' = ' + L.qText(m) + ' × ' + br(P.x) + ' + c. So ' + n(P.y) + ' = ' + L.qText(L.mul(m, P.x)) + ' + c, and c = ' + L.qText(c) + '.']), title: title || lead('The point is on the line, so its x and y fit y = mx + c. Here y = ' + n(P.y) + ', m = ' + L.qText(m) + ' and x = ' + n(P.x) + '.', n(P.y) + ' = ' + L.qText(m) + ' × ' + br(P.x) + ' + c. So c ='),
      truth: c, opts: options([
        numOpt(c, { ok: true, why: 'c = ' + n(P.y) + ' ' + MINUS + ' ' + br(L.mul(m, P.x)) + ' = ' + L.qText(c) + '. The line crosses the y-axis at (0, ' + L.qText(c) + ').' }),
        numOpt(L.add(Q(P.y), L.mul(m, P.x)), { trap: 'c-sign', why: 'You added where you should take away. Take ' + L.qText(L.mul(m, P.x)) + ' from both sides: c = ' + n(P.y) + ' ' + MINUS + ' ' + br(L.mul(m, P.x)) + '.' }),
        numOpt(L.sub(Q(P.x), L.mul(m, P.y)), { trap: 'swapped-xy', why: 'The x and y are swapped. Put ' + n(P.x) + ' in for x and ' + n(P.y) + ' in for y.' }),
        numOpt(P.y, { trap: 'c-is-y', why: 'c is where the line meets the y-axis, at x = 0. The point has x = ' + n(P.x) + '.' }),
      ], sameNum) };
  }
  function lineQuestion(m, c, extra = [], title = 'The equation of the line?', rungs = assemble(m, c)) {
    const right = mcLine(m, c);
    return { id: 'line', kind: 'line', rungs, title, truth: right, opts: options([
      lineOpt(right, { ok: true, why: 'm = ' + L.qText(m) + ' and c = ' + L.qText(c) + '. Put them in y = mx + c: ' + mcText(m, c) + '.' }),
      ...extra,
      !L.isZero(c) && !L.eq(m, c) && lineOpt(mcLine(c, m), { trap: 'm-c-swapped', why: 'You swapped m and c. Put m in front of x and c on its own: ' + mcText(m, c) + '.' }),
      lineOpt(mcLine(L.mul(m, -1), c), { trap: 'gradient-sign', why: 'The sign of the gradient changed. Keep it: m = ' + L.qText(m) + '. Write it in front of x.' }),
    ], sameLine) };
  }

  /* ================= ④ Line from m and a point ================= */

  function pointRound(stage = 1) {
    let m, P, c;
    do {
      m = slope(0.6);
      P = { x: m.d * rndNZ(Math.floor(5 / m.d)), y: rnd(-5, 5) };
      c = L.sub(Q(P.y), L.mul(m, P.x));
    } while (!L.isInt(c) || Math.abs(L.num(c)) > 5 || L.isZero(c));
    const cq = cQuestion(m, P);
    const qs = [];
    if (stage < 3) qs.push(cq);
    qs.push(lineQuestion(m, c, cq.opts.filter((o) => !o.ok && o.trap !== 'c-is-y').map((o) => lineOpt(mcLine(m, o.val), { trap: o.trap, why: o.why })),
      undefined, stage < 3 ? assemble(m, c) : fromPoint(m, P, c)));
    return { level: 'point', stage, m, P, c, qs, answer: mcText(m, c),
      statement: 'Find the equation of the line with gradient ' + L.qText(m) + ' through (' + n(P.x) + ', ' + n(P.y) + ').' };
  }

  /* ================= ⑤ Line from two points ================= */

  function twoPoints(wholeShare = 0.5) {
    for (;;) {
      const m = slope(wholeShare), c = Q(rnd(-4, 4));
      const A = latticeOn(m, c);
      if (!A) continue;
      const B = latticeOn(m, c, [A]);
      if (!B || Math.abs(B.x - A.x) < 2 && L.isInt(m)) continue;
      return B.x < A.x ? { m, c, A: B, B: A } : { m, c, A, B };
    }
  }

  function gradientQuestion(A, B, m, look = 'tri', first = 'Walk from A to B. How far across? How far up, or down?') {
    const dx = B.x - A.x, dy = B.y - A.y;
    return { id: 'grad', kind: 'gradient', rungs: ladder(
      [look, first],
      ['question', 'x-step: ' + n(dx) + (dx > 0 ? ' (right)' : ' (left)') + '. y-step: ' + n(dy) + (dy > 0 ? ' (up)' : dy < 0 ? ' (down)' : '') + '. The gradient is y-step ÷ x-step.'],
      ['question', 'y-step ÷ x-step = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + L.qText(m) + '.']), title: lead('To write the line you need m and c. First m: the gradient from A to B.', 'Gradient? (y-step ÷ x-step)'), truth: m, opts: options([
      { text: gHTML(m), val: m, ok: true, why: 'x-step: ' + n(B.x) + ' ' + MINUS + ' ' + br(A.x) + ' = ' + n(dx) + '. y-step: ' + n(B.y) + ' ' + MINUS + ' ' + br(A.y) + ' = ' + n(dy) + '. So y-step ÷ x-step = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + L.qText(m) + '.' },
      { text: gHTML(L.div(Q(dx), Q(dy))), val: L.div(Q(dx), Q(dy)), trap: 'run-over-rise', why: 'Upside down. The y-step goes on top.' },
      { text: gHTML(L.mul(m, -1)), val: L.mul(m, -1), trap: 'subtraction-order', why: 'The order of taking away is mixed up. Use the same order on top and bottom: (' + n(B.y) + ' ' + MINUS + ' ' + br(A.y) + ') ÷ (' + n(B.x) + ' ' + MINUS + ' ' + br(A.x) + ').' },
    ], sameGradient) };
  }

  function twoRound(stage = 1) {
    const { m, c, A, B } = twoPoints();
    const qs = [];
    if (stage < 3) qs.push(gradientQuestion(A, B, m));
    const Pc = A.x === 0 ? B : A, who = { look: Pc === A ? 'A' : 'B', name: 'point ' + (Pc === A ? 'A' : 'B') };
    if (stage === 1) qs.push(cQuestion(m, Pc, undefined, who));            // at x = 0 there is nothing to work out
    const dx = B.x - A.x, dy = B.y - A.y;
    const lineRungs = stage === 1 ? assemble(m, c)
      : stage === 2 ? fromPoint(m, Pc, c, who)
        : ladder(['A', 'Walk from A to B. How far across? How far up, or down?'],
          ['question', 'Across: ' + n(dx) + '. Up: ' + n(dy) + '. Gradient = y-step ÷ x-step. Then put A in to find c.'],
          ['question', 'Gradient = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + L.qText(m) + '. Then c = ' + L.qText(c) + '. Write it as: ' + mcText(m, c) + '.']);
    const flipped = L.div(Q(B.x - A.x), Q(B.y - A.y));
    qs.push(lineQuestion(m, c, [
      lineOpt(mcLine(m, L.add(Q(A.y), L.mul(m, A.x))), { trap: 'c-sign', why: 'c is y take away mx. Work it out: ' + n(A.y) + ' ' + MINUS + ' ' + br(L.mul(m, A.x)) + ' = ' + L.qText(c) + '.' }),
      lineOpt(mcLine(flipped, L.sub(Q(A.y), L.mul(flipped, A.x))), { trap: 'run-over-rise', why: 'Gradient = y-step ÷ x-step = ' + L.qText(m) + '. Then put a point in to find c.' }),
    ], undefined, lineRungs));
    return { level: 'two', stage, m, c, A, B, qs, answer: mcText(m, c),
      statement: 'Find the equation of the line through A(' + n(A.x) + ', ' + n(A.y) + ') and B(' + n(B.x) + ', ' + n(B.y) + ').' };
  }

  /* ================= ⑥ Line from a graph ================= */

  function graphRound(stage = 1) {
    const { m, c, A, B } = twoPoints(0.6);
    const on = (p) => L.eq(L.add(L.mul(m, p.x), c), Q(p.y));
    const popt = (p, more) => ({ text: pt(p), val: { x: Q(p.x), y: Q(p.y) }, ...more });
    const near = [{ x: A.x + 1, y: A.y + Math.round(L.num(m)) }, { x: A.x, y: A.y + 1 }, { x: A.x + 1, y: A.y }, { x: B.x - 1, y: B.y }]
      .filter((p) => !on(p));
    const qs = [];
    if (stage === 1) qs.push({ id: 'on', kind: 'onpoint', rungs: ladder(
      ['grid', 'Look for a spot where the line goes exactly through a corner of the grid.'],
      ['options', 'Which point sits right on the line? A point next to the line does not count.'],
      ['options', 'The line goes exactly through ' + pt(A) + '. Pick that one.']), title: 'Read a point where the line goes exactly through a grid corner:', truth: { m, c }, opts: options([
      popt(A, { ok: true, why: 'The line passes exactly through (' + n(A.x) + ', ' + n(A.y) + ').' }),
      ...near.filter((p) => inside(p)).slice(0, 2).map((p) => popt(p, { trap: 'not-on-line', why: 'The line passes close to it, not through it. Pick points where the line crosses a grid corner exactly.' })),
    ], samePoint) });
    if (stage < 3) qs.push(gradientQuestion(A, B, m, 'grid', 'Pick two corners the line goes through. Count across, then up or down.'));
    if (stage < 3) qs.push({ id: 'c', kind: 'num', rungs: ladder(
      ['grid', 'Find where the line crosses the y-axis, the up-and-down line.'],
      ['grid', 'Which number on the y-axis is at that crossing? Above 0 is plus, below 0 is minus.'],
      ['grid', 'The line crosses the y-axis at (0, ' + L.qText(c) + '). So c = ' + L.qText(c) + '.']), title: 'y-intercept c? (Read where it crosses the y-axis.)', truth: c, opts: options([
      numOpt(c, { ok: true, why: 'It crosses the y-axis at (0, ' + L.qText(c) + ').' }),
      !L.isZero(m) && L.isInt(L.div(L.mul(c, -1), m)) && !L.isZero(c) && numOpt(L.div(L.mul(c, -1), m), { trap: 'x-intercept-read', why: 'That is where it crosses the x-axis. c is on the y-axis.' }),
      !L.isZero(c) && numOpt(L.mul(c, -1), { trap: 'c-sign', why: 'The sign is wrong. The line crosses ' + (L.sign(c) > 0 ? 'above' : 'below') + ' the x-axis, so c is ' + (L.sign(c) > 0 ? 'positive' : 'negative') + '.' }),
      numOpt(L.add(c, 1), { trap: 'misread', why: 'That is one square out. Count the squares up or down from 0 on the y-axis.' }),
    ], sameNum) });
    const dx = B.x - A.x, dy = B.y - A.y;
    qs.push(lineQuestion(m, c, [], undefined, stage < 3 ? assemble(m, c) : ladder(
      ['grid', 'Pick two corners the line goes through exactly. Count across, then up or down.'],
      ['grid', 'Gradient = y-step ÷ x-step. Then read c where the line crosses the y-axis.'],
      ['grid', 'Gradient = ' + n(dy) + ' ÷ ' + br(dx) + ' = ' + L.qText(m) + '. It crosses the y-axis at ' + L.qText(c) + '. Write it as: ' + mcText(m, c) + '.'])));
    return { level: 'graph', stage, m, c, A, B, qs, answer: mcText(m, c), statement: 'Find the equation of the line on the graph.' };
  }

  /* ================= ⑦ Parallel, perpendicular, bisector ================= */

  function throughRound(stage = 1) {
    const kind = pick(['perpendicular', 'perpendicular', 'parallel', 'bisector']);
    const qs = [];
    let w, P, c, text = '', A, B, M, g, a = 0, b = 0, d = 0;
    if (kind === 'bisector') {
      for (;;) {
        M = { x: rnd(-3, 3), y: rnd(-3, 3) };
        const dx = rndNZ(2), dy = rndNZ(2);
        A = { x: M.x - dx, y: M.y - dy }; B = { x: M.x + dx, y: M.y + dy };
        g = Q(dy, dx); w = C.perpendicular(g);
        c = L.sub(Q(M.y), L.mul(w, M.x));
        if (M.x !== 0 && L.isInt(c) && Math.abs(L.num(c)) <= 5 && inside(A) && inside(B)) break;
      }
      P = M;
      if (stage < 3) qs.push({ id: 'mid', kind: 'point', rungs: ladder(
        ['A', 'The midpoint is halfway between A and B. Halfway across, and halfway up.'],
        ['question', 'Add the two x-values, then halve. Do the same for the y-values.'],
        ['question', '((' + n(A.x) + ' + ' + br(B.x) + ') ÷ 2, (' + n(A.y) + ' + ' + br(B.y) + ') ÷ 2) = ' + pt(M) + '.']), title: 'First: the midpoint M of AB?', truth: { x: Q(M.x), y: Q(M.y) }, opts: options([
        { text: pt(M), val: { x: Q(M.x), y: Q(M.y) }, ok: true, why: 'Halfway: ((' + n(A.x) + ' + ' + br(B.x) + ') ÷ 2, (' + n(A.y) + ' + ' + br(B.y) + ') ÷ 2) = ' + pt(M) + '.' },
        { text: pt({ x: (B.x - A.x) / 2, y: (B.y - A.y) / 2 }), val: { x: Q(B.x - A.x, 2), y: Q(B.y - A.y, 2) }, trap: 'half-difference', why: 'Add the coordinates, then halve. Taking away gives half the step, not the middle.' },
        { text: pt({ x: M.y, y: M.x }), val: { x: Q(M.y), y: Q(M.x) }, trap: 'coords-swapped', why: 'You swapped x and y. x comes first, then y: ' + pt(M) + '.' },
        { text: pt({ x: A.x + B.x, y: A.y + B.y }), val: { x: Q(A.x + B.x), y: Q(A.y + B.y) }, trap: 'not-halved', why: 'You added but did not halve. Halve each sum to get the middle.' },
      ], samePoint) });
      if (stage < 3) qs.push({ ...gradientQuestion(A, B, g, 'A'), id: 'gradL', title: 'Next: the gradient of AB?' });
    } else {
      for (;;) {
        w = slope(0.5);
        g = kind === 'perpendicular' ? C.perpendicular(w) : w;
        if (C.isUndef(g) || L.isZero(g)) continue;
        P = { x: w.d * rndNZ(Math.floor(4 / w.d)), y: rnd(-4, 4) };
        c = L.sub(Q(P.y), L.mul(w, P.x));
        if (!L.isInt(c) || Math.abs(L.num(c)) > 5) continue;
        // L: ax + by = d with gradient g = −a/b, not through P
        a = Math.abs(g.n); b = g.n > 0 ? -g.d : g.d; d = rndNZ(9);
        if (a * P.x + b * P.y !== d) break;
      }
      text = genText(a, b, d);
      if (stage < 3) qs.push({ id: 'gradL', kind: 'gradient', rungs: ladder(
        ['L', 'Get y on its own in L. The gradient is the number in front of x.'],
        ['question', 'Move the x-term across. It changes sign.' + (b === 1 ? ' y is already on its own.' : ' Then divide every term by ' + br(b) + '.')],
        ['question', 'With y on its own, the gradient = ' + MINUS + a + ' ÷ ' + br(b) + ' = ' + L.qText(g) + '.']), title: lead('We need L’s gradient first. Get y on its own.', 'What is the gradient of L?'), truth: g, opts: options([
        { text: gHTML(g), val: g, ok: true, why: 'The x-term moves across: ' + MINUS + term(a, 'x') + '. Divide by ' + br(b) + '. The gradient is ' + MINUS + a + ' ÷ ' + br(b) + ' = ' + L.qText(g) + '.' },
        { text: gHTML(Q(a, b)), val: Q(a, b), trap: 'rearrange-sign', why: 'The x-term must change sign when it moves across. So the gradient is ' + L.qText(g) + '. Read it again.' },
        { text: gHTML(Q(-b, a)), val: Q(-b, a), trap: 'b-over-a', why: 'That is upside down. Put the x-number on top, the y-number underneath, and change the sign.' },
      ], sameGradient) });
    }
    const lookL = kind === 'bisector' ? 'A' : 'L';
    if (stage < 3) qs.push({ id: 'want', kind: 'gradient', rungs: kind === 'parallel'
      ? ladder([lookL, 'Parallel lines go the same way. What does that tell you about the gradient?'],
        ['question', 'Same direction means the same steepness. Does the new gradient change?'],
        ['question', 'The new gradient is the same as L: ' + L.qText(g) + '.'])
      : ladder([lookL, 'Perpendicular means a right angle. Think of turning the line a quarter turn.'],
        ['question', 'Flip the fraction upside down. Then change the sign. What do you get from ' + L.qText(g) + '?'],
        ['question', 'Flip ' + L.qText(g) + ' and change the sign. The new gradient is ' + L.qText(w) + '.']),
    title: lead(kind === 'parallel' ? 'Parallel lines go the same way.' : 'Perpendicular lines are at a right angle: flip the gradient and change its sign.', 'So the new line has gradient…'), truth: w,
      opts: kind === 'parallel' ? T.parallelOptions(g) : T.perpOptions(g) });
    const who = kind === 'bisector' ? { look: 'M', name: 'the midpoint M' } : { look: 'P', name: 'the point' };
    if (stage === 1) qs.push(cQuestion(w, P, undefined, who));
    const extra = [];
    if (kind !== 'parallel') extra.push(lineOpt(mcLine(g, L.sub(Q(P.y), L.mul(g, P.x))), { trap: 'kept-L-numbers', why: 'That line has the old gradient ' + L.qText(g) + '. Perpendicular: flip it and change the sign.' }));
    if (kind === 'bisector') extra.push(lineOpt(mcLine(w, L.sub(Q(A.y), L.mul(w, A.x))), { trap: 'not-through-midpoint', why: 'The bisector goes through the midpoint M ' + pt(M) + ', not through A. Use M to find c.' }));
    if (kind === 'parallel') extra.push(lineOpt(mcLine(w, L.div(Q(d), Q(b))), { trap: 'same-line', why: 'That is L itself. The new line goes through (' + n(P.x) + ', ' + n(P.y) + '): find its own c.' }));
    const lineRungs = stage === 1 ? assemble(w, c) : stage === 2 ? fromPoint(w, P, c, who)
      : kind === 'bisector' ? ladder(['A', 'Find the midpoint M of AB first. Then the gradient of AB. Then turn it a quarter.'],
        ['question', 'M is ' + pt(M) + '. AB has gradient ' + L.qText(g) + '. Flip it and change the sign.'],
        ['question', 'New gradient ' + L.qText(w) + '. Put in M: c = ' + L.qText(c) + '. Write it as: ' + mcText(w, c) + '.'])
        : ladder(['question', 'First the gradient of L: get y on its own. Then the new gradient. Then c from the point.'],
          ['question', 'L has gradient ' + L.qText(g) + '. ' + (kind === 'parallel' ? 'Parallel: the same gradient.' : 'Perpendicular: flip it and change the sign.')],
          ['question', 'New gradient ' + L.qText(w) + '. Put in (' + n(P.x) + ', ' + n(P.y) + '): c = ' + L.qText(c) + '. Write it as: ' + mcText(w, c) + '.']);
    qs.push(lineQuestion(w, c, extra, undefined, lineRungs));
    const statement = kind === 'bisector'
      ? 'A(' + n(A.x) + ', ' + n(A.y) + '), B(' + n(B.x) + ', ' + n(B.y) + '). Find the equation of the perpendicular bisector of AB.'
      : 'Line L: ' + text + '. Find the equation of the line ' + kind + ' to L through (' + n(P.x) + ', ' + n(P.y) + ').';
    return { level: 'through', stage, kind, w, g, P, c, A, B, M, a, b, d, text, qs, answer: mcText(w, c), statement };
  }

  /* ================= ⑧ Story lines ================= */

  const STORIES = [
    { id: 'tank', x: 't', y: 'V', sign: -1, start: () => 40 * rnd(5, 15), rate: () => rnd(4, 12),
      say: (S, R) => 'A tank holds ' + S + ' litres of water. It drains at ' + R + ' litres per minute. V litres are left after t minutes.',
      read: (t1, v1, t2, v2) => 'A tank is draining at a steady rate. After ' + t1 + ' minutes it holds ' + v1 + ' litres. After ' + t2 + ' minutes it holds ' + v2 + ' litres. V litres are left after t minutes.',
      startWord: 'litres at the start', rateWord: 'litres per minute' },
    { id: 'candle', x: 't', y: 'h', sign: -1, start: () => rnd(20, 30), rate: () => rnd(2, 3),
      say: (S, R) => 'A candle is ' + S + ' cm tall. It burns down ' + R + ' cm every hour. h cm is its height after t hours.',
      read: (t1, v1, t2, v2) => 'A candle burns down steadily. After ' + t1 + ' hours it is ' + v1 + ' cm tall. After ' + t2 + ' hours it is ' + v2 + ' cm tall. h cm is its height after t hours.',
      startWord: 'cm at the start', rateWord: 'cm per hour' },
    { id: 'taxi', x: 'd', y: 'C', sign: 1, start: () => rnd(3, 6), rate: () => rnd(2, 4),
      say: (S, R) => 'A taxi costs $' + S + ' to start, plus $' + R + ' for every km. C dollars is the cost for d km.',
      read: (t1, v1, t2, v2) => 'A taxi has a fixed start price and a price per km. ' + t1 + ' km costs $' + v1 + '. ' + t2 + ' km costs $' + v2 + '. C dollars is the cost for d km.',
      startWord: 'dollars to start', rateWord: 'dollars per km' },
    { id: 'plant', x: 'w', y: 'h', sign: 1, start: () => rnd(4, 12), rate: () => rnd(2, 5),
      say: (S, R) => 'A plant is ' + S + ' cm tall. It grows ' + R + ' cm every week. h cm is its height after w weeks.',
      read: (t1, v1, t2, v2) => 'A plant grows steadily. After ' + t1 + ' weeks it is ' + v1 + ' cm tall. After ' + t2 + ' weeks it is ' + v2 + ' cm tall. h cm is its height after w weeks.',
      startWord: 'cm at the start', rateWord: 'cm per week' },
  ];

  /** y-letter = rate·x-letter + start, as an equation in the story's letters. */
  const storyLine = (s, rate, start) => L.E({ [s.x]: rate, [s.y]: -1 }, -start);
  const storyHTML = (s, e) => L.dispHTML(L.layoutFor(e, s.y, true));

  function storyRound(stage = 1) {
    const s = pick(STORIES);
    const S = s.start(), rate = s.sign * s.rate();
    const readings = stage === 3 || (stage === 2 && Math.random() < 0.5);
    let t1 = 0, t2 = 0, v1 = 0, v2 = 0, text;
    if (readings) {
      t1 = rnd(1, 3); t2 = t1 + rnd(2, 4);
      v1 = S + rate * t1; v2 = S + rate * t2;
      text = s.read(t1, v1, t2, v2);
    } else text = s.say(S, Math.abs(rate));
    const startTraps = readings
      ? [numOpt(v1, { trap: 'start-is-first-reading', why: 'That is after ' + t1 + '. At the start ' + s.x + ' = 0: go back ' + t1 + ' steps of ' + n(rate) + '.' })]
      : [numOpt(S + rate, { trap: 'start-at-1', why: 'That is after 1. The start is at ' + s.x + ' = 0: ' + S + '.' })];
    const rateTraps = [numOpt(-rate, { trap: 'rate-sign', why: rate < 0 ? 'It goes DOWN, so the rate is negative: ' + n(rate) + '. Put the minus in.' : 'It goes UP, so the rate is positive: ' + n(rate) + '. No minus.' })];
    if (readings && t2 - t1 > 1) rateTraps.push(numOpt(v2 - v1, { trap: 'rate-not-divided', why: 'That change took ' + (t2 - t1) + ' steps. Divide: ' + n(v2 - v1) + ' ÷ ' + (t2 - t1) + ' = ' + n(rate) + ' each.' }));
    const qs = [
      { id: 'start', kind: 'num', rungs: readings
        ? ladder(['question', 'The start is the value at ' + s.x + ' = 0, before any time goes by.'],
          ['question', 'From ' + s.x + ' = ' + t1 + ' back to ' + s.x + ' = 0 is ' + t1 + ' steps. Each step changes it by the same amount.'],
          ['question', 'It changes ' + n(rate) + ' each step. Go back ' + t1 + ' steps from ' + v1 + ': ' + S + '. So c = ' + S + '.'])
        : ladder(['bar', 'The start is the value at ' + s.x + ' = 0, before any time goes by.'],
          ['question', 'Which number does the story begin with? It is there before anything changes.'],
          ['bar', 'At ' + s.x + ' = 0 it is ' + S + '. So c = ' + S + '.']), title: 'Start value? (' + s.startWord + ', when ' + s.x + ' = 0: this is c)', truth: Q(S), opts: options([numOpt(S, { ok: true, why: 'At ' + s.x + ' = 0 it is ' + S + '. That is c.' }), ...startTraps], sameNum) },
      { id: 'rate', kind: 'num', rungs: readings
        ? ladder(['question', 'The rate is the change in ' + s.y + ' for each 1 of ' + s.x + '. Use the two readings.'],
          ['question', 'Change in ' + s.y + ': ' + n(v2) + ' ' + MINUS + ' ' + br(v1) + '. Change in ' + s.x + ': ' + t2 + ' ' + MINUS + ' ' + t1 + '. Now divide.'],
          ['question', '(' + n(v2) + ' ' + MINUS + ' ' + br(v1) + ') ÷ ' + (t2 - t1) + ' = ' + n(rate) + '. So m = ' + n(rate) + '.'])
        : ladder(['question', 'The rate is how much it changes for every 1 of ' + s.x + '. Look for "every" or "per".'],
          ['bar', rate < 0 ? 'It goes down each time. Down means a minus sign.' : 'It goes up each time. Up means a plus sign.'],
          ['question', (rate < 0 ? 'Down ' : 'Up ') + Math.abs(rate) + ' each time, so m = ' + n(rate) + '.']), title: 'Rate? (' + s.rateWord + ', with its sign: this is m)', truth: Q(rate), opts: options([numOpt(rate, { ok: true, why: (rate < 0 ? 'Going down ' : 'Going up ') + Math.abs(rate) + ' each time: m = ' + n(rate) + '.' }), ...rateTraps], sameNum) },
    ];
    if (stage === 3) qs.length = 0;
    const right = storyLine(s, rate, S);
    const lopt = (e, more) => ({ text: storyHTML(s, e), val: e, ...more });
    const said = s.y + ' = ' + S + (rate < 0 ? ' ' + MINUS + ' ' : ' + ') + term(Math.abs(rate), s.x);
    qs.push({ id: 'line', kind: 'line', rungs: stage < 3
      ? ladder(['question', 'Now put start and rate together. The rate goes with ' + s.x + '. The start stands alone.'],
        ['question', 'The start is ' + S + ' and the rate is ' + n(rate) + '. Going down is minus. Going up is plus.'],
        ['question', 'Put them together. Write it as: ' + said + '.'])
      : ladder(['question', 'Find the start value: ' + s.y + ' when ' + s.x + ' = 0. Then the rate: the change each time.'],
        ['question', readings ? 'Rate = change in ' + s.y + ' ÷ change in ' + s.x + '. Then go back to ' + s.x + ' = 0 for the start.'
          : 'Going down is minus. Going up is plus. The start is the number with no letter.'],
        ['question', 'The start is ' + S + ' and the rate is ' + n(rate) + '. Write it as: ' + said + '.']),
    title: lead('The rate goes with ' + s.x + '. The start stands alone.', 'What is the equation?'), truth: right, opts: options([
      lopt(right, { ok: true, why: 'The start is ' + S + ' and the rate is ' + n(rate) + ' for each ' + s.x + '. So ' + said + '.' }),
      lopt(storyLine(s, -rate, S), { trap: 'rate-sign', why: rate < 0 ? 'It goes down, so the ' + s.x + '-term is negative. Use a minus.' : 'It goes up, so the ' + s.x + '-term is positive. Use a plus.' }),
      lopt(storyLine(s, S, rate), { trap: 'm-c-swapped', why: 'The rate goes with ' + s.x + '. The start value stands on its own.' }),
      lopt(storyLine(s, rate, readings ? v1 : S + rate), { trap: readings ? 'start-is-first-reading' : 'start-at-1', why: 'The number on its own is the start, the value at ' + s.x + ' = 0. That is ' + S + '.' }),
    ], sameLine) });
    return { level: 'story', stage, story: s.id, x: s.x, y: s.y, S, rate, readings, t1, t2, v1, v2, text, qs,
      answer: s.y + ' = ' + S + (rate < 0 ? ' ' + MINUS + ' ' : ' + ') + term(Math.abs(rate), s.x) };
  }

  /* ================= Find the mistake ================= */

  /** Each line: { text, op, args, claim }. Exactly one line does not follow; later lines build on it. */
  function mistakeRound() {
    const topic = pick(['point', 'general']);
    let lines, title, err;
    if (topic === 'point') {
      let m, P;
      do { m = rndNZ(4); P = { x: rndNZ(4), y: rnd(-5, 5) }; } while (P.y - m * P.x === P.y + m * P.x);
      err = pick(['times-sign', 'c-sign', 'final-swapped']);
      const p1 = err === 'times-sign' ? -m * P.x : m * P.x;
      const c1 = err === 'c-sign' ? P.y + p1 : P.y - p1;
      if (err === 'final-swapped' && (c1 === m || c1 === 0)) return mistakeRound();
      title = 'Find the equation of the line with gradient ' + n(m) + ' through (' + n(P.x) + ', ' + n(P.y) + ').';
      const fm = err === 'final-swapped' ? c1 : m, fc = err === 'final-swapped' ? m : c1;
      lines = [
        { text: n(m) + ' × ' + br(P.x) + ' = ' + n(p1), op: 'mul', args: [m, P.x], claim: p1 },
        { text: 'c = ' + n(P.y) + ' ' + MINUS + ' ' + br(p1) + ' = ' + n(c1), op: 'sub', args: [P.y, p1], claim: c1 },
        { text: mcText(fm, fc), op: 'final', args: [m, c1], claim: [fm, fc] },
      ];
    } else {
      let p, q, c;
      do { p = rndNZ(5); q = rnd(2, 4); c = rndNZ(4); } while (gcd(Math.abs(p), q) !== 1);
      err = pick(p < 0 ? ['fraction-one-term', 'rearrange-sign'] : ['fraction-one-term', 'rearrange-sign', 'sign-kept']);
      title = 'Write ' + mcText(Q(p, q), c) + ' in general form.';
      const k1 = err === 'fraction-one-term' ? c : q * c;
      const a2 = err === 'rearrange-sign' ? p : -p;
      lines = [
        { text: q + 'y = ' + term(p, 'x') + thenNum(k1) + '   {×' + q + '}', op: 'mul', args: [c, q], claim: k1 },
        { text: genText(a2, q, k1), op: 'neg', args: [p], claim: a2 },
      ];
      if (a2 < 0) {
        const k3 = err === 'sign-kept' ? k1 : -k1;
        lines.push({ text: genText(-a2, -q, k3) + '   {×(−1)}', op: 'neg', args: [k1], claim: k3 });
      } else if (err === 'sign-kept') return mistakeRound();
    }
    const bad = lines.find((l) => !lineRight(l));
    const nth = ['top', 'second', 'third'][lines.indexOf(bad)];
    const sum = (t) => t.replace(/\s*\{.*\}\s*$/, '');
    const rungs = ladder(
      ['options', 'Do the sum in the top line yourself. Does your answer match the line?'],
      ['options', 'Then check the next line, using the number from the line above it. Check each line in turn.'],
      ['options', 'The ' + nth + ' line is wrong: ' + sum(bad.text) + '. Do that step again.']);
    return { topic, err, title, lines, rungs };
  }

  /** Does this line follow from its own inputs? (The app needs it; the checker recomputes it.) */
  function lineRight(l) {
    const [a, b] = l.args;
    switch (l.op) {
      case 'mul': return l.claim === a * b;
      case 'sub': return l.claim === a - b;
      case 'neg': return l.claim === -a;
      case 'final': return l.claim[0] === a && l.claim[1] === b;
      default: return false;
    }
  }

  /**
   * Plain text to what the kid reads: every a/b becomes a stacked fraction. "−1/3x" reads as
   * −1/(3x); stacked, the x is plainly outside the fraction. Skips markup already in the text.
   */
  const disp = (s) => String(s).replace(/<[^>]*>|(\d+)\/(\d+)/g, (m, a, b) => (a === undefined ? m : L.fracHTML(a, b)));
  /** The keys a round shows as words. `text` stays plain: the checker reads equations back from it. */
  const SHOWN = new Set(['why', 'title', 'answer', 'statement', 'work', 'explain', 'say']);
  const dispDeep = (v, key) => (typeof v === 'string' ? (SHOWN.has(key) ? disp(v) : v)
    : Array.isArray(v) ? v.map((x) => dispDeep(x, key))
      : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dispDeep(x, k)])) : v);

  /* ================= drawings of an answer =================
     Every option, and every typed trap, carries `draw`: what that answer would look like (the spec Grid.mark draws, see
     shared/README.md; the story levels use `{ kind: 'bar', start, rate }`, a bar that Line Writer draws itself, because
     their numbers do not fit the ±6 grid). The question carries `draw` (the right answer) and `drawOf(value)`, which draws
     any equation she types. Built here, from the round's own numbers, so tools/check-coord.mjs can read them. Plain floats. */

  const fl = (v) => (v === undefined || v === null ? 0 : typeof v === 'number' ? v : L.num(qn(v)));
  const Dw = {
    point: (p) => ({ kind: 'point', at: { x: fl(p.x), y: fl(p.y) } }),
    line: (P, dx, dy) => ({ kind: 'line', through: { x: fl(P.x), y: fl(P.y) }, dx, dy }),
    /** y = mx + c */
    mc: (m, c) => Dw.line({ x: 0, y: c }, qn(m).d, qn(m).n),
    /** ax + by = d */
    gen: (a, b, d) => (fl(b) === 0 ? Dw.line({ x: fl(d) / fl(a), y: 0 }, 0, 1) : Dw.line({ x: 0, y: fl(d) / fl(b) }, fl(b), -fl(a))),
    /** the line through P with gradient g (a fraction, or Coord's "undefined") */
    slope: (P, g) => (C.isUndef(g) ? Dw.line(P, 0, 1) : Dw.line(P, qn(g).d, qn(g).n)),
    tag: (at, text) => ({ kind: 'tag', at, text }),
    bar: (start, rate) => ({ kind: 'bar', start: fl(start), rate: fl(rate) }),
  };
  const coefOf = (e, v) => { const k = e.co[v] !== undefined ? e.co[v] : e.co[v.toLowerCase()] !== undefined ? e.co[v.toLowerCase()] : e.co[v.toUpperCase()]; return fl(k); };
  /** An equation (as the parser returns it) as a line on the grid, or null when it has no x and no y. Any letters. */
  const eqLine = (e, xv = 'x', yv = 'y') => {
    if (!e || !e.co) return null;
    const a = coefOf(e, xv), b = coefOf(e, yv);
    return a === 0 && b === 0 ? null : Dw.gen(a, b, fl(e.k));
  };
  /** An equation y = start + rate·x as a bar (the story levels), or null when y is not on one side. */
  const eqBar = (e, xv, yv) => {
    if (!e || !e.co) return null;
    const a = coefOf(e, xv), b = coefOf(e, yv);
    return b === 0 ? null : Dw.bar(fl(e.k) / b, -a / b);
  };
  /** Do two line drawings lie on one line? (cross-multiplied, the way a line is the same line however it is written) */
  const sameLineDraw = (u, v) => u.kind === 'line' && v.kind === 'line'
    && Math.abs(u.dx * v.dy - u.dy * v.dx) < 1e-9 && Math.abs((v.through.x - u.through.x) * u.dy - (v.through.y - u.through.y) * u.dx) < 1e-9;

  /** Give every option of the question `q` its picture: f(value) → spec. */
  function drawn(q, f) {
    if (!q) return;
    for (const o of q.opts || []) o.draw = f(o.val);
    q.drawOf = f;
    q.draw = f(q.truth);
  }
  /** A drawing with its later form attached: what to show once the question after it has been answered. */
  const later = (spec, late) => ({ ...spec, late });
  /**
   * A dot to hang a gradient on while c is still unanswered. Off the y-axis, and chosen so that the line through it with ANY of
   * these gradients crosses the y-axis at least 1.5 away from c (a line through (0, c) would read c off the picture). On the x-axis
   * where it can be: a gradient reads best from a dot on an axis the kid already knows.
   */
  function neutralDot(m, c, vals) {
    const cn = L.num(c), ms = [L.num(m), ...vals.map((v) => L.num(qn(v)))];
    const spots = [[2, 0], [-2, 0], [3, 0], [-3, 0], [2, 1], [-2, -1], [3, -1], [-3, 1], [1, 2], [-1, -2]];
    const good = spots.find(([x, y]) => ms.every((g) => Math.abs(y - g * x - cn) >= 1.5));
    const [x, y] = good || spots[0];
    return { x, y };
  }
  /** A point on line ax + by = d that lies well inside the grid (so a gradient can be drawn through it). */
  function insidePoint(a, b, d, avoid) {
    let best = null;
    for (let x = -5; x <= 5; x += 0.5) {
      const y = b ? (d - a * x) / b : 0;
      // `avoid(P)`: false for a dot that would put a drawn gradient across the y-axis on c (see the 'through' case)
      if (Math.abs(y) <= 5 && (!avoid || avoid({ x, y })) && (!best || Math.abs(x) + Math.abs(y) < Math.abs(best.x) + Math.abs(best.y))) best = { x, y };
    }
    return best || { x: 0, y: b ? d / b : 0 };
  }

  function withDraws(r) {
    const q = Object.fromEntries(r.qs.map((x) => [x.id, x]));
    const eq = (e) => eqLine(e, 'x', 'y');
    switch (r.level) {
      case 'read': {
        const m = qn(r.m), c = qn(r.c);
        // the guess: what the line does when c grows by 2, or when m changes (the same two lines the picture shows)
        r.turned = Math.abs(L.num(m)) >= 3 ? L.div(m, 3) : L.mul(m, 2);
        // m is asked before c: her gradient is drawn through a dot off the y-axis, never through (0, c), so the picture cannot give c away.
        // `late` is the same answer through (0, c); the app swaps it in once c is answered (and at the stage-3 reveal).
        const N = neutralDot(m, c, q.m.opts.map((o) => o.val));
        drawn(q.m, (v) => later(Dw.slope(N, v), Dw.mc(v, c)));
        q.m.drawLate = Dw.mc(m, c);
        drawn(q.c, (v) => Dw.mc(m, v));
        drawn(q.change, (v) => (v === 'slides' ? Dw.mc(m, L.add(c, 2)) : Dw.mc(r.turned, c)));
        break;
      }
      case 'form': {
        const only = r.qs[r.qs.length - 1];
        if (q.grad) {
          // her gradient is hung on a dot of the given line; the right one is the given line itself
          const on = insidePoint(r.gen.a, r.gen.b, r.gen.d, (P) => P.x !== 0);
          drawn(q.grad, (v) => Dw.slope(on, v));
        }
        if (q.move) drawn(q.move, (v) => Dw.tag({ x: -3, y: -4.5 }, v));
        drawn(only, (v) => (v.shape === 'general' ? Dw.gen(v.a, v.b, v.d) : Dw.mc(v.m, v.c)));
        // the right line in the wrong form (x-term negative) is the same line: it is drawn as words, not as a second line
        for (const o of only.opts) if (!o.ok && sameLineDraw(o.draw, only.draw)) o.draw = Dw.tag({ x: -3, y: -4.5 }, 'same line, wrong form');
        r.given = only.draw;
        break;
      }
      case 'intercepts':
        drawn(q.xint, Dw.point); drawn(q.yint, Dw.point);
        break;
      case 'point':
        drawn(q.c, (v) => Dw.mc(r.m, v));
        drawn(q.line, eq);
        break;
      case 'two':
        drawn(q.grad, (g) => Dw.slope(r.A, g));
        drawn(q.c, (v) => Dw.mc(r.m, v));
        drawn(q.line, eq);
        break;
      case 'graph':
        drawn(q.on, Dw.point);
        if (q.on) q.on.draw = Dw.point(r.A);          // the question's truth is the line; the point she reads is A
        drawn(q.grad, (g) => Dw.slope(r.A, g));
        drawn(q.c, (v) => Dw.mc(r.m, v));
        drawn(q.line, eq);
        break;
      case 'through': {
        const bis = r.kind === 'bisector';
        // a point of AB, or of L, to hang the gradient on. The wrong gradients are drawn through it, and none may cross the y-axis on c
        // (c is asked after): the dot is chosen so that none does, by at least 1. The right one is L / AB itself, a given line.
        const wrongG = (q.gradL ? q.gradL.opts : []).filter((o) => !o.ok).map((o) => o.val);
        const clear = (P) => wrongG.every((g) => C.isUndef(g) || Math.abs(P.y - L.num(qn(g)) * P.x - fl(r.c)) >= 1);
        const on = bis ? (clear(r.A) ? r.A : r.B) : insidePoint(r.a, r.b, r.d, clear);
        drawn(q.mid, Dw.point);
        drawn(q.gradL, (g) => Dw.slope(on, g));
        drawn(q.want, (g) => Dw.slope(r.P, g));
        drawn(q.c, (v) => Dw.mc(r.w, v));
        drawn(q.line, eq);
        break;
      }
      case 'story': {
        // the start is asked before the rate: a wrong start is drawn as a flat bar (no rate), so it cannot give the rate away
        drawn(q.start, (v) => later(Dw.bar(v, 0), Dw.bar(v, r.rate)));
        if (q.start) q.start.drawLate = Dw.bar(r.S, r.rate);
        drawn(q.rate, (v) => Dw.bar(r.S, v));
        drawn(q.line, (e) => eqBar(e, r.x, r.y));
        break;
      }
    }
    if (q.line && r.level !== 'story') q.line.drawOf = eq;
    return r;
  }


  /**
   * One plain sentence on what the difference between her drawing and the right one means: "Your line goes down. The right
   * one goes up." Words follow WRITING.md (short, everyday). '' when there is nothing to say (a drawing of words).
   */
  function see(yours, right) {
    if (!yours || !right || yours.kind !== right.kind) return '';
    const e = 1e-9;
    if (yours.kind === 'line') {
      const slope = (d) => (d.dx === 0 ? Infinity : d.dy / d.dx);
      const a = slope(yours), b = slope(right);
      const way = (v) => (v === Infinity ? 'goes straight up' : Math.abs(v) < e ? 'is flat' : v > 0 ? 'goes up' : 'goes down');
      if (a === b || Math.abs(a - b) < e) {
        // the same direction: one sits to the side of the other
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
    if (yours.kind === 'bar') {
      if (Math.sign(yours.rate) !== Math.sign(right.rate)) return 'Your numbers make it ' + (yours.rate > 0 ? 'grow' : 'shrink') + '. The story ' + (right.rate > 0 ? 'grows' : 'shrinks') + '.';
      if (Math.abs(yours.rate - right.rate) > e) return 'Your numbers make it change ' + (Math.abs(yours.rate) > Math.abs(right.rate) ? 'faster' : 'slower') + ' than the story.';
      return Math.abs(yours.start - right.start) > e ? 'Your bar starts ' + (yours.start > right.start ? 'higher' : 'lower') + ' than the story.' : '';
    }
    return '';
  }

  const RAW = { read: readRound, form: formRound, intercepts: interceptRound, point: pointRound, two: twoRound, graph: graphRound, through: throughRound, story: storyRound };
  const ROUNDS = Object.fromEntries(Object.entries(RAW).map(([k, make]) => [k, (...a) => dispDeep(withDraws(make(...a)))]));

  return { ROUNDS, see, eqLine, eqBar, sameLineDraw, mistakeRound: () => dispDeep(mistakeRound()), lineRight, mcText, mcHTML, genText, general, term, disp, STORIES };
})();
