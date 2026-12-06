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

  /* ---------- Stuck? ladders ----------
     Every question carries `rungs`: three { look, say }. Rung 1 says where to look (`look` names the part of the
     card the app lights: question, options, grid, AB, tri, tracks, sq, guide, work), rung 2 asks a question with her
     numbers, rung 3 does the step and gives its answer in <b>. At most 25 words each, none of them the answer
     before rung 3. Stage 3 draws no picture, so its rung 1 points at the words of the question. Built from the
     round's own numbers, so tools/check-coord.mjs can read them and test them against its own maths. */
  const ladder = (a, b, c) => [a, b, c].map(([look, say]) => ({ look, say }));
  const upDown = (v) => (v > 0 ? 'up' : 'down');
  /** A step in words, never a negative with a direction: (1, -3) is "1 right and 3 down". */
  const go = (x, y) => [x && Math.abs(x) + (x > 0 ? ' right' : ' left'), y && Math.abs(y) + (y > 0 ? ' up' : ' down')].filter(Boolean).join(' and ') || 'nowhere';
  /** Why first, then the question (WRITING.md, Explain rule 1). The why is plain text; the question stays bold. */
  const lead = (why, ask) => '<span style="font-weight:400">' + why + '</span> ' + ask;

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

  /* ---------- mental load: the 3-4-5 shortcut and the pieces of a big Pythagoras sum ---------- */

  const gcd2 = (a, b) => (b ? gcd2(b, a % b) : Math.abs(a));
  const BASE_TRIPLES = [[3, 4, 5], [5, 12, 13]];
  /** Two sides that are k × a base triple (k at least 2): { k, x, y, base: [s, t, c] }, x and y in the order given. */
  function triple(a, b) {
    const k = gcd2(a, b);
    if (k < 2) return null;
    const x = a / k, y = b / k;
    const base = BASE_TRIPLES.find(([s, t]) => (x === s && y === t) || (x === t && y === s));
    return base ? { k, x, y, base, long: base[2] } : null;
  }
  /** "6 and 8 are 2 × 3 and 2 × 4, the 3-4-5 triangle." (the first half of the shortcut) */
  const tripleText = (a, b, T) => a + ' and ' + b + ' are ' + T.k + ' × ' + T.x + ' and ' + T.k + ' × ' + T.y + ', the ' + T.base.join('-') + ' triangle.';
  /** The pieces of a Pythagoras sum, each one a small step: "16² = 256, 12² = 144, 256 + 144 = 400, √400 = 20." */
  function pieces(a, b) {
    const N = a * a + b * b, len = sqfree(N);
    return a + '² = ' + a * a + ', ' + b + '² = ' + b * b + ', ' + a * a + ' + ' + b * b + ' = ' + N + ', √' + N + ' = ' + surdText(len) + '.';
  }
  /** Does this sum need a square or a root above 100 in her head? */
  const bigSum = (a, b) => a * a > 100 || b * b > 100 || a * a + b * b > 100;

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
      qs.push({ id: 'xstep', kind: 'num', title: lead('AB is the long side of a right-angled triangle. Find the two short sides first.', 'x-step: how far across from A to B?'), truth: a, opts: options([
        { text: '' + a, val: a, ok: true, why: 'Yes. From x = ' + n(A.x) + ' to x = ' + n(B.x) + ' is ' + a + ' across.' },
        { text: '' + b, val: b, trap: 'across-up-swapped', why: 'That is how far up or down. Across goes along the x-axis.' },
        { text: '' + Math.abs(A.x + B.x), val: Math.abs(A.x + B.x), trap: 'added-coords', why: 'You added the x values. Take one away from the other.' },
        { text: '' + (a + 1), val: a + 1, trap: 'counted-dots', why: 'You counted the grid lines, not the gaps. Count the jumps.' },
      ], sameNum) });
      qs.push({ id: 'ystep', kind: 'num', title: lead('Now the other short side.', 'y-step: how far up or down from A to B?'), truth: b, opts: options([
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
      a && b ? { text: '√' + (a + b), val: a + b, trap: 'root-of-legs', why: 'You added the steps first. Square each step, then add: ' + a + '² + ' + b + '² = ' + N + '.' } : null,
    ];
    if (a !== b && a && b) lenOpts.push({ text: rootText(Math.abs(a * a - b * b)), val: Math.abs(a * a - b * b), trap: 'subtracted-squares', why: 'You took the squares away from each other. Add them: ' + a + '² + ' + b + '².' });
    if (stage === 3 && twoSteps) lenOpts.push({ text: len.k * len.k + '√' + len.r, val: len.k ** 4 * len.r, trap: 'surd-square-out', why: '√' + N + ' = √' + (len.k * len.k) + ' × √' + len.r + '. √' + (len.k * len.k) + ' is ' + len.k + ', not ' + (len.k * len.k) + '.' });
    qs.push({ id: 'length', kind: 'surd', title: stage === 1 ? lead('Pythagoras: the long side squared is the two short sides squared, added.', 'So the length of AB is…') : 'Length of AB?', truth: N, opts: options(lenOpts, sameNum) });

    if (stage < 3 && twoSteps) {
      const k2 = len.k * len.k;
      qs.push({ id: 'simplify', kind: 'surd', title: 'Simplify √' + N + '. (Keep the √, take out the biggest square.)', truth: N, opts: options([
        { text: surdText(len), val: N, ok: true, why: N + ' = ' + k2 + ' × ' + len.r + '. √' + k2 + ' = ' + len.k + '. So √' + N + ' = ' + surdText(len) + '.' },
        { text: k2 + '√' + len.r, val: k2 * k2 * len.r, trap: 'surd-square-out', why: 'You took ' + k2 + ' out. Take out its root: √' + k2 + ' = ' + len.k + '.' },
        { text: '√' + len.r, val: len.r, trap: 'surd-dropped-k', why: 'The ' + k2 + ' cannot vanish. Its root, ' + len.k + ', goes in front.' },
        { text: len.r + '√' + k2, val: len.r * len.r * k2, trap: 'surd-swapped', why: 'The square number comes out. √' + k2 + ' = ' + len.k + ' goes in front, ' + len.r + ' stays under the root.' },
      ], sameNum) });
    }
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    const pic = stage < 3;
    if (byId.xstep) byId.xstep.rungs = ladder(
      ['AB', 'Look at A and B. Start at A and walk along the floor until you are straight below or above B.'],
      ['question', 'Count the jumps from x = ' + n(A.x) + ' to x = ' + n(B.x) + '. Count the gaps between the lines, not the dots.'],
      ['question', a ? 'From x = ' + n(A.x) + ' to x = ' + n(B.x) + ' is <b>' + a + '</b> jumps ' + (dx > 0 ? 'right' : 'left') + '. The x-step is ' + a + '.' : 'B is straight above or below A, so you go <b>0</b> across.']);
    if (byId.ystep) byId.ystep.rungs = ladder(
      ['AB', 'Now go from the end of that walk up or down to B. Look at the y-values of A and B.'],
      ['question', 'Count the jumps from y = ' + n(A.y) + ' to y = ' + n(B.y) + '. Count the gaps between the lines, not the dots.'],
      ['question', b ? 'From y = ' + n(A.y) + ' to y = ' + n(B.y) + ' is <b>' + b + '</b> jumps ' + upDown(dy) + '. The y-step is ' + b + '.' : 'B is level with A, so you go <b>0</b> up or down.']);
    const shownLen = twoSteps && stage === 3 ? surdText(len) : shown;
    const T = a && b ? triple(a, b) : null;
    byId.length.rungs = ladder(
      pic ? ['tri', 'Look at the triangle. AB is the long side. The x-step and the y-step are the two short sides.']
        : ['question', 'Look at A and B. The x-step and the y-step are the two short sides of a right-angled triangle. AB is the long side.'],
      T ? ['question', (stage === 1 ? tripleText(a, b, T) : 'x-step ' + a + ', y-step ' + b + '. They are ' + T.k + ' × ' + T.x + ' and ' + T.k + ' × ' + T.y + ', the ' + T.base.join('-') + ' triangle.') + ' What is ' + T.k + ' × ' + T.long + '?']
        : stage === 1 ? ['question', 'Use Pythagoras: AB² = x-step² + y-step². That is ' + a + '² + ' + b + '². Work out each square, then add.']
          : ['question', 'x-step: ' + n(B.x) + ' − ' + br(A.x) + '. y-step: ' + n(B.y) + ' − ' + br(A.y) + '. Square each step and add. That is AB².'],
      ['options', 'Add the squares: ' + a + '² = ' + a * a + ', ' + b + '² = ' + b * b + ', ' + a * a + ' + ' + b * b + ' = ' + N + '. ' + (twoSteps && stage === 3 ? '√' + N + ' = √' + (len.k * len.k) + ' × √' + len.r + ', so AB = <b>' + shownLen + '</b>.'
        : len.r === 1 ? '√' + N + ' = <b>' + shownLen + '</b>.' : 'So AB = <b>' + shownLen + '</b>.')]);
    if (byId.simplify) byId.simplify.rungs = ladder(
      ['sq', 'Look at the big square. Its area is ' + N + '. √' + N + ' is the length of its side.'],
      ['question', 'Find a square number (4, 9, 16, 25…) that goes into ' + N + ' exactly. Write ' + N + ' as that number × something.'],
      ['options', 'Take out the square number. ' + N + ' = ' + (len.k * len.k) + ' × ' + len.r + '. √' + (len.k * len.k) + ' = ' + len.k + ', so √' + N + ' = <b>' + surdText(len) + '</b>.']);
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
      qs.push({ id: 'midx', kind: 'num', title: lead('The midpoint M is halfway between A and B. Do x first, then y.', 'Halfway between x = ' + n(A.x) + ' and x = ' + n(B.x) + '?'), truth: M.x, opts: options([
        { text: n(M.x), val: M.x, ok: true, why: 'Add the two, then halve: (' + plus(A.x, B.x) + ') ÷ 2 = ' + n(M.x) + '. M is at x = ' + n(M.x) + '.' },
        { text: n(s.x), val: s.x, trap: 'half-difference', why: 'That is half the gap. It says how far to go, not where you land. Add, then halve.' },
        { text: n(A.x + B.x), val: A.x + B.x, trap: 'no-halve', why: 'You added. Now halve it.' },
      ], sameNum) });
      qs.push({ id: 'midy', kind: 'num', title: lead('Now the same for y.', 'Halfway between y = ' + n(A.y) + ' and y = ' + n(B.y) + '?'), truth: M.y, opts: options([
        { text: n(M.y), val: M.y, ok: true, why: 'Add the two, then halve: (' + plus(A.y, B.y) + ') ÷ 2 = ' + n(M.y) + '. M is at y = ' + n(M.y) + '.' },
        { text: n(s.y), val: s.y, trap: 'half-difference', why: 'That is half the gap. Add the two y values, then halve.' },
        { text: n(A.y + B.y), val: A.y + B.y, trap: 'no-halve', why: 'You added. Now halve it.' },
      ], sameNum) });
    }
    const traps = [
      { p: s, trap: 'half-difference', why: 'You halved the gap. That is how far to go from A, not where M is. Add the x values, then halve.' },
      { p: { x: M.y, y: M.x }, trap: 'coordinates-swapped', why: 'x and y are swapped. x comes first.' },
      { p: { x: A.x + B.x, y: A.y + B.y }, trap: 'no-halve', why: 'You added the values but did not halve. Halve each total.' },
    ];
    qs.push({ id: 'mid', kind: 'point', title: 'Where is the midpoint M?', truth: QP(M), tap: true, opts: options([
      { text: pt(M), val: QP(M), ok: true, why: 'x: (' + plus(A.x, B.x) + ') ÷ 2 = ' + n(M.x) + '. y: (' + plus(A.y, B.y) + ') ÷ 2 = ' + n(M.y) + '.' },
      ...traps.map((t) => ({ text: pt(t.p), val: QP(t.p), trap: t.trap, why: t.why })),
    ], samePoint) });
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    if (byId.midx) byId.midx.rungs = ladder(
      ['AB', 'Look at the x-values only: ' + n(A.x) + ' and ' + n(B.x) + '. Forget y for now. You want the number halfway between them.'],
      ['question', 'Add the two x-values: ' + plus(A.x, B.x) + '. Then halve the total. What number is that?'],
      ['question', '(' + plus(A.x, B.x) + ') ÷ 2 = <b>' + n(M.x) + '</b>. So M is at x = ' + n(M.x) + '.']);
    if (byId.midy) byId.midy.rungs = ladder(
      ['AB', 'Now the y-values only: ' + n(A.y) + ' and ' + n(B.y) + '. You want the number halfway between them.'],
      ['question', 'Add the two y-values: ' + plus(A.y, B.y) + '. Then halve the total. What number is that?'],
      ['question', '(' + plus(A.y, B.y) + ') ÷ 2 = <b>' + n(M.y) + '</b>. So M is at y = ' + n(M.y) + '.']);
    byId.mid.rungs = stage === 1 ? ladder(
      ['tracks', 'Look at the two dashed lines you drew. M is the spot where they cross.'],
      ['grid', 'One line says how far across. The other says how far up. Find the spot that is on both lines.'],
      ['grid', 'The lines cross at x = ' + n(M.x) + ' and y = ' + n(M.y) + '. M is <b>' + pt(M) + '</b>. Tap it.'])
      : ladder(
        stage === 2 ? ['AB', 'Look at the line from A to B. M is on it, exactly halfway between the two ends.']
          : ['question', 'Look at A and B in the question. M is exactly halfway between them, in x and in y.'],
        ['question', 'x: add ' + plus(A.x, B.x) + ' and halve. y: add ' + plus(A.y, B.y) + ' and halve. Then write the pair as (x, y).'],
        [stage === 2 ? 'grid' : 'options', 'x = ' + n(M.x) + ' and y = ' + n(M.y) + '. So M is <b>' + pt(M) + '</b>.' + (stage === 2 ? ' Tap it.' : '')]);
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
      why = 'P to M is ' + go(s.x, s.y) + '. Do the same trip again from M. You land on Q ' + pt(goal) + '.';
      traps = [
        { p: midpoint(P, M), trap: 'midpoint-of-given', why: 'That is halfway between P and M. But M is already the middle. Go further, to Q.' },
        { p: { x: 2 * P.x - M.x, y: 2 * P.y - M.y }, trap: 'wrong-side', why: 'Wrong side. Q is past M, not behind P.' },
        { p: s, trap: 'step-not-point', why: 'That is the step, not a point. Add the step to M.' },
        { p: { x: P.x + M.x, y: P.y + M.y }, trap: 'added-points', why: 'You added P and M. Go from M with the same steps as P to M.' },
      ];

    } else {
      const E = at(4); goal = at(1); given = { A: P, E };
      why = 'A to E is ' + go(4 * s.x, 4 * s.y) + '. A quarter of that is ' + go(s.x, s.y) + '. From A you land on ' + pt(goal) + '.';
      traps = [
        { p: at(2), trap: 'midpoint-not-quarter', why: 'That is the middle: 2 parts out of 4. Go 1 part from A.' },
        { p: s, trap: 'step-not-point', why: 'That is the step, not a point. Add the step to A.' },
        { p: at(3), trap: 'wrong-end', why: 'That is 1 part from E. Start at A.' },
      ];

    }
    qs.push({ id: 'goal', kind: 'point', tap: true, truth: QP(goal),
      title: quarter ? lead('Cutting a line into 4 equal parts makes 4 equal trips.', 'AE is cut into 4 equal parts. Where is the first cut after A?') : lead('M is halfway, so P to M is half the trip to Q.', 'M is the midpoint of PQ. Where is Q?'),
      opts: options([
        { text: pt(goal), val: QP(goal), ok: true, why },
        ...traps.map((t) => ({ text: pt(t.p), val: QP(t.p), trap: t.trap, why: t.why })),
      ], samePoint) });
    const [g1, g2] = quarter ? [given.A, given.E] : [given.P, given.M];
    qs[0].rungs = quarter ? ladder(
      stage < 3 ? ['AB', 'Look at the line from A to E. It is cut into 4 equal parts. You want the end of the first part.']
        : ['question', 'Look at A and E in the question. The trip from A to E is cut into 4 equal parts. You want the first cut.'],
      ['question', 'From A to E you go ' + go(4 * s.x, 4 * s.y) + '. Divide each by 4. What is one part?'],
      [stage < 3 ? 'grid' : 'options', 'One part is ' + go(s.x, s.y) + '. From A ' + pt(g1) + ' that lands on <b>' + pt(goal) + '</b>.' + (stage < 3 ? ' Tap it.' : '')])
      : ladder(
        stage < 3 ? ['AB', 'Look at the arrow from P to M. It is half of the trip from P to Q. Q is further on.']
          : ['question', 'Look at P and M in the question. M is halfway, so P to M is half of the trip to Q.'],
        ['question', 'P to M is ' + go(s.x, s.y) + '. Do the same trip again, starting from M. Where do you land?'],
        [stage < 3 ? 'grid' : 'options', 'From M ' + pt(g2) + ' go ' + go(s.x, s.y) + '. Q is <b>' + pt(goal) + '</b>.' + (stage < 3 ? ' Tap it.' : '')]);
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
      qs.push({ id: 'xstep', kind: 'num', title: lead('The gradient says how steep. For that you need two steps first.', 'x-step from A to B? (x of B − x of A)'), truth: dx, opts: options([
        { text: n(dx), val: dx, ok: true, why: n(B.x) + ' − ' + br(A.x) + ' = ' + n(dx) + '. ' + (dx < 0 ? 'B is ' + -dx + ' to the left of A. Going left is negative.' : dx > 0 ? 'B is ' + dx + ' to the right of A.' : 'B is straight above or below A.') },
        { text: n(-dx), val: -dx, trap: 'step-sign', why: 'Check the sign. ' + (dx < 0 ? 'B is to the LEFT of A, so the x-step is negative.' : 'B is to the right of A, so the x-step is positive.') },
        { text: n(dy), val: dy, trap: 'across-up-swapped', why: 'That is the y-step. The x-step goes across.' },
      ], sameNum) });
      qs.push({ id: 'ystep', kind: 'num', title: 'y-step from A to B? (y of B − y of A)', truth: dy, opts: options([
        { text: n(dy), val: dy, ok: true, why: n(B.y) + ' − ' + br(A.y) + ' = ' + n(dy) + '. ' + (dy < 0 ? 'B is ' + -dy + ' below A. Going down is negative.' : dy > 0 ? 'B is ' + dy + ' above A.' : 'B is level with A.') },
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
    qs.push({ id: 'gradient', kind: 'gradient', title: stage === 1 ? lead('The gradient is the y-step divided by the x-step.', 'So the gradient is…') : 'Gradient of AB?', truth: g, opts: options(opts, sameGradient) });
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    const pic = stage < 3;
    if (byId.xstep) byId.xstep.rungs = ladder(
      ['AB', 'Look at A and B. Start at A and walk along the floor until you are straight below or above B.'],
      ['question', 'Do you go right or left? Count the jumps from x = ' + n(A.x) + ' to x = ' + n(B.x) + '. Right is positive, left is negative.'],
      ['question', n(B.x) + ' − ' + br(A.x) + ' = <b>' + n(dx) + '</b>. ' + (dx < 0 ? 'You go left, so it is negative.' : dx > 0 ? 'You go right, so it is positive.' : 'You do not go across at all.')]);
    if (byId.ystep) byId.ystep.rungs = ladder(
      ['AB', 'Now go from the end of that walk up or down to B. Look at the y-values of A and B.'],
      ['question', 'Do you go up or down? Count the jumps from y = ' + n(A.y) + ' to y = ' + n(B.y) + '. Up is positive, down is negative.'],
      ['question', n(B.y) + ' − ' + br(A.y) + ' = <b>' + n(dy) + '</b>. ' + (dy < 0 ? 'You go down, so it is negative.' : dy > 0 ? 'You go up, so it is positive.' : 'You do not go up or down at all.')]);
    byId.gradient.rungs = kind === 'vertical' ? ladder(
      pic ? ['AB', 'Look at the line AB. Does it lean, or does it go straight up?'] : ['question', 'Look at A and B. Compare their x-values. Are they the same?'],
      ['question', 'Gradient = y-step ÷ x-step. What is the x-step here? Can you divide by it?'],
      ['options', 'The x-step is 0. You cannot divide by 0, so the gradient is <b>undefined</b>.'])
      : kind === 'flat' ? ladder(
        pic ? ['AB', 'Look at the line AB. Does it go up or down at all?'] : ['question', 'Look at A and B. Compare their y-values. Are they the same?'],
        ['question', 'Gradient = y-step ÷ x-step. How far up does the line go? What is nothing divided by the x-step, ' + n(dx) + '?'],
        ['options', 'The y-step is 0. 0 ÷ ' + br(dx) + ' = <b>0</b>. A flat line has gradient 0.'])
        : ladder(
          pic ? ['tri', 'Look at the triangle. The y-step is how far the line goes up or down. The x-step is how far across.']
            : ['question', 'Look at A and B. You need the y-step (up or down) and the x-step (across), going from A to B.'],
          stage === 1 ? ['question', 'Gradient = y-step ÷ x-step. The y-step goes on top: ' + n(dy) + ' ÷ ' + br(dx) + '. Going right, does the line go up or down?']
            : ['question', 'Gradient = y-step ÷ x-step. Top: ' + n(B.y) + ' − ' + br(A.y) + '. Bottom: ' + n(B.x) + ' − ' + br(A.x) + '. Work out both, then divide.'],
          ['options', n(dy) + ' ÷ ' + br(dx) + ' = <b>' + L.qText(g) + '</b>. ' + (L.sign(g) < 0 ? 'Down to the right, so it is negative.' : 'Up to the right, so it is positive.')]);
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
    // what k is, before any arithmetic: kids took k for the gradient m
    const N = unknown === 'y1' ? 'A' : 'B', shN = unknown === 'y1' ? showA : showB;
    const kIsY = unknown !== 'x2';
    const howK = kIsY ? 'how high ' + N + ' is' : 'how far across ' + N + ' is';
    const xyOf = (high) => (high ? 'y' : 'x');
    const optHigh = 'how high ' + N + ' is (the y of ' + N + ')', optAcross = 'how far across ' + N + ' is (the x of ' + N + ')';
    const wrongPlace = 'No. k is the ' + (kIsY ? 'second' : 'first') + ' number in ' + N + '(' + shN.x + ', ' + shN.y + '). That is the ' + xyOf(kIsY) + ' of ' + N + ': ' + howK + '.';
    const gradWhy = fixed ? 'No. The gradient is not k. k is one of ' + N + "'s numbers: " + howK + '.'
      : 'No. The gradient is given: ' + mText + '. k is one of ' + N + "'s numbers: " + howK + '.';
    const letterTruth = kIsY ? 'high' : 'across';
    qs.push({ id: 'letter', kind: 'tag', title: 'In ' + N + '(' + shN.x + ', ' + shN.y + '), what is k?', truth: letterTruth, opts: options([
      { text: optHigh, val: 'high', ...(kIsY ? { ok: true, why: 'Yes. k is the y of ' + N + ': ' + howK + '.' } : { trap: 'k-wrong-coordinate', why: wrongPlace }) },
      { text: optAcross, val: 'across', ...(kIsY ? { trap: 'k-wrong-coordinate', why: wrongPlace } : { ok: true, why: 'Yes. k is the x of ' + N + ': ' + howK + '.' }) },
      { text: 'the gradient', val: 'gradient', trap: 'k-is-gradient', why: gradWhy },
    ], sameTag) });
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
      const origin = unknown === 'x2' ? 'The y-step is ' + n(B.y) + ' − ' + br(A.y) + ' = ' + n(dy) + '.' : 'The x-step is ' + n(B.x) + ' − ' + br(A.x) + ' = ' + n(dx) + '.';
      const stepTitle = lead(origin + ' The gradient joins the two steps.', unknown === 'x2' ? 'x-step = y-step ÷ gradient = ' + n(dy) + ' ÷ ' + br(m) + ' = ?' : 'y-step = gradient × x-step = ' + mText + ' × ' + br(dx) + ' = ?');
      qs.push({ id: 'step', kind: 'num', title: stepTitle, truth: step, opts: options([
        { text: n(step), val: step, ok: true, why: (unknown === 'x2' ? 'x-step = ' : 'y-step = ') + n(step) + '. ' + (unknown === 'x2' ? (step > 0 ? 'B is ' + step + ' to the right of A.' : 'B is ' + -step + ' to the left of A.') : (step > 0 ? 'B is ' + step + ' above A.' : 'B is ' + -step + ' below A.')) },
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
    // k in words: the point she knows, and (stage 1, once the step is worked out) how far the other one is from it
    const knownN = unknown === 'y1' ? 'B' : 'A';
    const kAsk = unknown === 'x2'
      ? knownN + ' is ' + n(A.x) + ' across. ' + (stage === 1 ? N + ' is ' + Math.abs(dx) + ' to the ' + (dx > 0 ? 'right' : 'left') + '. ' : '') + 'How far across is ' + N + '? That is k.'
      : knownN + ' is at height ' + n(unknown === 'y2' ? A.y : B.y) + '. ' + (stage === 1 ? N + ' is ' + Math.abs(dy) + ' ' + (unknown === 'y2' ? (dy > 0 ? 'higher' : 'lower') : (dy > 0 ? 'lower' : 'higher')) + '. ' : '') + 'How high is ' + N + '? That is k.';
    qs.push({ id: 'a', kind: 'typed', title: 'So k = ?', ask: kAsk, truth: Q(truth), typed, why: say });
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    const posNeg = L.sign(m) > 0 ? 'positive' : 'negative';
    const coord = unknown === 'x2' ? 'x' : 'y', haveK = unknown === 'x2' ? A.x : unknown === 'y2' ? A.y : B.y;
    const hiddenName = unknown === 'y1' ? 'A' : 'B';
    byId.letter.rungs = ladder(
      ['question', 'Look at ' + N + '(' + shN.x + ', ' + shN.y + ') in the question. One number in the bracket is k. Is k the first number or the second?'],
      ['question', 'In a bracket the first number is x: how far along. The second is y: how far up. Where is k in ' + N + '(' + shN.x + ', ' + shN.y + ')?'],
      ['options', 'k is the ' + (kIsY ? 'second' : 'first') + ' number, so k is the ' + xyOf(kIsY) + ' of ' + N + ': <b>' + howK + '</b>.']);
    if (byId.direction) {
      const dirTrue = byId.direction.truth, ref = unknown === 'y1' ? 'B' : 'A';
      const goesUp = (L.sign(m) > 0) === (dx > 0);                   // the way the line goes when you move from A to B
      byId.direction.rungs = ladder(
        ['question', 'Look at the gradient in the question: ' + mText + '. Is it positive or negative?'],
        ['question', 'A positive gradient climbs like a hill. A negative gradient drops like a slide. Which kind is this?'],
        ['question', unknown === 'x2'
          ? 'B is ' + (dy > 0 ? 'higher' : 'lower') + ' than A. With a ' + posNeg + ' gradient, going ' + upDown(dy) + ' means going ' + ((L.sign(m) > 0) === (dy > 0) ? 'right' : 'left') + '. So B is to the <b>' + dirTrue + '</b> of A.'
          : 'Going ' + (dx > 0 ? 'right' : 'left') + ' from A to B with a ' + posNeg + ' gradient, the line goes ' + (goesUp ? 'up' : 'down') + '. So ' + hiddenName + ' is <b>' + dirTrue + '</b> than ' + ref + '.']);
    }
    if (byId.step) {
      byId.step.rungs = ladder(
        ['question', 'Look at the sum in the question. You know the gradient and one step. The other step is the question mark.'],
        unknown === 'x2' ? ['question', 'The gradient ' + mText + ' means ' + Math.abs(m.n) + ' ' + (m.n > 0 ? 'up' : 'down') + ' for every ' + m.d + ' across. How many lots of ' + Math.abs(m.n) + ' are in ' + Math.abs(dy) + '?']
          : ['question', 'The gradient ' + mText + ' means ' + Math.abs(m.n) + ' ' + (m.n > 0 ? 'up' : 'down') + ' for every ' + m.d + ' across. How many lots of ' + m.d + ' are in ' + Math.abs(dx) + '?'],
        ['question', 'Work it out. ' + (unknown === 'x2' ? 'x-step = ' + n(dy) + ' ÷ ' + br(m) + ' = <b>' + n(dx) + '</b>.' : 'y-step = ' + mText + ' × ' + br(dx) + ' = <b>' + n(dy) + '</b>.')]);
    }
    byId.a.rungs = ladder(
      stage < 3 ? ['guide', 'Look at the dashed line. ' + hiddenName + ' is somewhere on it. The dot is the point you know.']
        : ['question', 'Look at the question. Which point has k in it? Which coordinate of the other point do you know?'],
      stage === 1 ? ['question', 'The ' + coord + '-step is ' + n(step) + '. ' + (unknown === 'y1' ? 'Go from B back to A, so take the step away from ' : 'Add the step to ') + n(haveK) + '. What do you get?']
        : ['question', 'Find the step first: gradient = y-step ÷ x-step. Then ' + (unknown === 'y1' ? 'take it away from' : 'add it to') + ' the ' + coord + ' you know, ' + n(haveK) + '.'],
      ['question', 'k is ' + howK + '. ' + say.slice(0, say.lastIndexOf('= ') + 2) + '<b>' + n(truth) + '</b>.']);
    return { level: 'find', stage, A, B, m, dx, dy, unknown, showA, showB, qs, say,
      statement: 'A(' + showA.x + ', ' + showA.y + ') and B(' + showB.x + ', ' + showB.y + '). The gradient of AB is ' + mText + '. Find k.',
      answer: 'k = ' + n(truth) };
  }
  const rndNZ = (r) => { let v; do v = rnd(-r, r); while (v === 0); return v; };
  const other = (u) => (u === 'y1' ? 'B' : 'A');

  /* ================= ⑥ Classify the triangle ================= */

  const KINDS = {
    'right-iso': 'Right-angled and isosceles (two equal sides)',
    right: 'Right-angled (no equal sides)',
    iso: 'Isosceles: two equal sides, no right angle',
    scalene: 'Scalene: no equal sides, no right angle',
  };
  /** The kinds in a few words, for a tag on the picture. */
  const KIND_SHORT = { 'right-iso': 'right-angled isosceles', right: 'right-angled', iso: 'isosceles', scalene: 'scalene' };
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
      if (Math.max(t.sides.AB, t.sides.BC, t.sides.CA) > 100) continue;   // every side squared stays in her head
      if (kindOf(t) === want) break;
    }
    const [A, B, C] = V;
    const s = t.sides;
    const truth = kindOf(t);
    const sq = 'AB² = ' + s.AB + ', BC² = ' + s.BC + ', CA² = ' + s.CA + '.';
    const big = Math.max(s.AB, s.BC, s.CA);
    const rest = [s.AB, s.BC, s.CA].sort((x, y) => y - x).slice(1);
    const isR = big === rest[0] + rest[1];
    const pyth = 'The biggest square is ' + big + '. The other two add to ' + (rest[0] + rest[1]) + (isR ? '. The same, so it is a right angle.' : '. Not the same, so it is not a right angle.');
    const eqSides = s.AB === s.BC ? 'AB = BC' : s.BC === s.CA ? 'BC = CA' : s.CA === s.AB ? 'CA = AB' : '';
    const whyFor = (k) => {
      if (k === truth) return sq + (eqSides ? ' ' + eqSides + '.' : '') + ' ' + pyth;
      if (truth === 'iso' && k === 'right-iso') return 'Two equal sides do not make a right angle. ' + pyth;
      if ((k === 'right' || k === 'right-iso') && !t.right) return pyth;
      if ((k === 'iso' || k === 'scalene') && t.right) return pyth;
      if ((k === 'iso' || k === 'right-iso') && !t.isosceles) return 'No two sides are equal: ' + sq + ' Check them again.';
      return 'Two sides are equal: ' + eqSides + '. Look at the squares again.';
    };
    const qs = [{ id: 'kind', kind: 'tag', title: lead('Square each side: AB², BC², CA². Equal squares mean equal sides. If the two small squares add up to the biggest, there is a right angle.', 'What kind of triangle is ABC?'), truth, opts: options(Object.keys(KINDS).map((k) => ({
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
    const pic = stage < 3, labelled = stage === 1;
    const sorted = [s.AB, s.BC, s.CA].sort((x, y) => x - y);
    qs[0].rungs = ladder(
      labelled ? ['sq', 'Look at the three squares written on the sides: AB², BC² and CA². Are any two the same?']
        : pic ? ['grid', 'Look at the triangle. Work out AB², BC² and CA² from the steps. Are any two the same?']
          : ['question', 'Work out AB², BC² and CA² from the three points. Are any two the same?'],
      labelled ? ['sq', 'The biggest square is ' + big + '. Add the other two: ' + rest[1] + ' + ' + rest[0] + '. Is the total the same as ' + big + '?']
        : ['question', 'Now add the two smaller squares. Is the total the same as the biggest square? If yes, there is a right angle.'],
      ['options', 'Squares: ' + sorted.join(', ') + '. ' + (t.right ? big + ' = ' + rest[1] + ' + ' + rest[0] + '.' : (t.isosceles ? 'Two are equal' : 'No two are equal') + ' and ' + big + ' ≠ ' + rest[1] + ' + ' + rest[0] + '.') + ' Pick <b>' + KINDS[truth] + '</b>.']);
    if (qs[1]) {
      const longestName = { C: 'AB', A: 'BC', B: 'CA' }[t.rightAt];
      qs[1].rungs = ladder(
        pic ? [labelled ? 'sq' : 'grid', 'Look at the three sides. Which one is the longest?'] : ['question', 'Which of the three sides is the longest? Use the squares you worked out.'],
        ['question', 'The right angle is opposite the longest side. Which corner is not on that side?'],
        ['options', 'The longest side is ' + longestName + '. The right angle is opposite it, <b>at ' + t.rightAt + '</b>.']);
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
    // Stuck? for Find the mistake: read all the lines, then what kind of slip to look for, then the line itself
    const FIND = {
      'minus-negative': 'Find the line that works out a step. Look for a minus in front of a negative number. Was it turned into a plus?',
      'forgot-root': 'Find the line for AB. The line before gives AB², the square. Did this line take the square root?',
      'added-before-squaring': 'Find the line for AB². Square each step. Then add the squares. Did this line do that?',
      'half-difference': 'Find the line for the middle. You add the two values, then halve. Did a line take them away instead?',
      'no-halve': 'Find the line for the middle. You add the two values, then halve. Did every line halve?',
      flipped: 'Find the line for the gradient. The y-step goes on top. Which number did this line put on top?',
      'step-sign:gradient': 'Find the line for a step. A step is B minus A. Up and right are positive. Does the sign fit the picture?',
      'step-sign:find': 'Find the line that gives k. The step goes on to the number you know. Was it added the right way round?',
      'stopped-at-step': 'Find the line that gives k. The step is not k yet. Did that line add it to the number you know?',
    };
    const FIX = {
      'minus-negative': 'Taking away a negative adds.',
      'forgot-root': 'Take the square root.',
      'added-before-squaring': 'Square each step, then add.',
      'half-difference': 'Add the values, then halve.',
      'no-halve': 'Halve the total.',
      flipped: 'The y-step goes on top.',
      'step-sign:gradient': 'Do B minus A and mind the sign.',
      'step-sign:find': 'Add the step the other way round.',
      'stopped-at-step': 'Add the step to the number you know.',
    };
    const key = err === 'step-sign' ? 'step-sign:' + (topic === 'find' ? 'find' : 'gradient') : err;
    const wrong = lines.find((l) => !lineRight(l));
    const rungs = ladder(
      ['work', 'Read the lines one at a time. Does each line follow from the line before it?'],
      ['work', FIND[key]],
      ['work', 'The wrong line is: ' + wrong.text + '. ' + FIX[key]]);
    return { level: 'mistake', topic, err, title, lines, rungs };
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

  /* ================= drawings of an answer =================
     Every option, and every typed trap, carries `draw`: what that answer would look like on the grid, as plain data
     (the spec Grid.mark draws; see shared/README.md). The question carries `draw` too: the right answer's picture, and
     `drawOf(val)` builds the picture of any value she might type. They are built here, from the round's points, so
     tools/check-coord.mjs can compare them with its own maths. Numbers are plain floats on the grid, not fractions. */

  const g2 = (v) => (v && typeof v === 'object' && 'n' in v ? v.n / v.d : v);
  const gp = (p) => ({ x: g2(p.x), y: g2(p.y) });
  const sgn = (v) => (v < 0 ? -1 : 1);
  const Dr = {
    point: (p) => ({ kind: 'point', at: gp(p) }),
    segment: (P, Q2) => ({ kind: 'segment', from: gp(P), to: gp(Q2) }),
    /** the whole line through P that goes dx across for every dy up (dx 0: straight up) */
    line: (P, dx, dy) => ({ kind: 'line', through: gp(P), dx, dy }),
    /** the line through P with gradient g (a fraction, or UNDEF) */
    slope: (P, g) => (isUndef(g) ? Dr.line(P, 0, 1) : Dr.line(P, g.d, g.n)),
    angle: (at, a, b) => ({ kind: 'angle', at: gp(at), to: [gp(a), gp(b)] }),
    tag: (at, text) => ({ kind: 'tag', at: gp(at), text }),
  };

  /** Give every option (and typed trap) of the question `q` its picture: f(value) → spec. */
  function drawn(q, f) {
    for (const o of q.opts || []) o.draw = f(o.val);
    for (const t of q.typed || []) t.draw = f(t.val);
    q.drawOf = f;
    q.draw = f(q.truth);
  }

  function withDraws(r) {
    const q = Object.fromEntries(r.qs.map((x) => [x.id, x]));
    const corner = (A, B) => ({ x: B.x, y: A.y });
    if (r.level === 'distance') {
      const { A, B, dx, dy } = r, c = corner(A, B), u = Math.hypot(dx, dy);
      if (q.xstep) drawn(q.xstep, (v) => Dr.segment(A, { x: A.x + sgn(dx) * v, y: A.y }));
      if (q.ystep) drawn(q.ystep, (v) => Dr.segment(c, { x: c.x, y: c.y + sgn(dy) * v }));
      // a length is drawn from A along AB; its value is the length squared
      const along = (v) => Dr.segment(A, { x: A.x + dx / u * Math.sqrt(v), y: A.y + dy / u * Math.sqrt(v) });
      if (q.length) drawn(q.length, along);
      if (q.simplify) drawn(q.simplify, along);
    } else if (r.level === 'middle') {
      if (q.midx) drawn(q.midx, (v) => Dr.line({ x: v, y: 0 }, 0, 1));
      if (q.midy) drawn(q.midy, (v) => Dr.line({ x: 0, y: v }, 1, 0));
      drawn(q.mid, (p) => Dr.point(p));
    } else if (r.level === 'steps') {
      drawn(q.goal, (p) => Dr.point(p));
    } else if (r.level === 'steep') {
      const { A, B } = r, c = corner(A, B);
      if (q.xstep) drawn(q.xstep, (v) => Dr.segment(A, { x: A.x + g2(v), y: A.y }));
      if (q.ystep) drawn(q.ystep, (v) => Dr.segment(c, { x: c.x, y: c.y + g2(v) }));
      drawn(q.gradient, (g) => Dr.slope(A, g));
    } else if (r.level === 'find') {
      const { A, B, unknown } = r, known = unknown === 'y1' ? B : A, hidden = unknown === 'y1' ? A : B;
      const c = unknown === 'y2' ? corner(A, B) : { x: A.x, y: B.y };
      // the guess is drawn on the hidden point's own line: from the known point's level (or column) to the edge, the side she
      // picked. The right side holds the hidden point; the wrong side does not.
      if (q.direction) drawn(q.direction, (d) => unknown === 'x2'
        ? Dr.segment({ x: known.x, y: hidden.y }, { x: d === 'right' ? 5.8 : -5.8, y: hidden.y })
        : Dr.segment({ x: hidden.x, y: known.y }, { x: hidden.x, y: d === 'higher' ? 5.8 : -5.8 }));
      // what k is: the row (across) or the column (high) the hidden point sits on; "the gradient" is a word on the picture
      const colX = unknown === 'x2' ? known.x : hidden.x, rowY = unknown === 'x2' ? hidden.y : known.y;
      drawn(q.letter, (v) => (v === 'gradient' ? Dr.tag({ x: 0, y: -4.5 }, 'the gradient is ' + L.qText(r.m) + ', not k')
        : v === 'high' ? Dr.segment({ x: colX, y: -5.8 }, { x: colX, y: 5.8 }) : Dr.segment({ x: -5.8, y: rowY }, { x: 5.8, y: rowY })));
      if (q.step) drawn(q.step, (v) => {
        v = g2(v);
        if (unknown === 'x2') return Dr.segment(c, { x: c.x + v, y: c.y });
        if (unknown === 'y2') return Dr.segment(c, { x: c.x, y: c.y + v });
        return Dr.segment({ x: c.x, y: c.y - v }, c);
      });
      drawn(q.a, (k) => Dr.point(unknown === 'x2' ? { x: g2(k), y: hidden.y } : { x: hidden.x, y: g2(k) }));
    } else if (r.level === 'triangle') {
      const { A, B, C: Cc } = r, V = { A, B, C: Cc }, G = { x: (A.x + B.x + Cc.x) / 3, y: (A.y + B.y + Cc.y) / 3 };
      drawn(q.kind, (k) => Dr.tag(G, KIND_SHORT[k]));
      if (q.corner) drawn(q.corner, (k) => Dr.angle(V[k], ...['A', 'B', 'C'].filter((x) => x !== k).map((x) => V[x])));
    }
    return r;
  }

  const wrapRound = (fn) => (...a) => withDraws(fn(...a));
  const ROUNDS = {
    distance: wrapRound(distanceRound), middle: wrapRound(middleRound), steps: wrapRound(stepsRound),
    steep: wrapRound(steepRound), find: wrapRound(findRound), triangle: wrapRound(triangleRound),
  };

  return {
    sqfree, square, surdText, rootText, triple, tripleText, pieces, bigSum, dist2, distance, midpoint, gradient, sameGradient, perpendicular,
    gradientHTML, triangle, UNDEF, isUndef, KINDS,
    n, pt, br, pair, inside,
    ROUNDS, mistakeRound, lineRight, sameNum, samePoint, sameTag, options, rndNZ,
  };
})();
