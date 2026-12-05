/* mathlab grid — a coordinate plane you can tap on a phone.

   On an iPhone a ±6 grid is about 27px per square, well under the 44pt a finger needs.
   So a tap never has to land exactly: it snaps to the nearest grid point, a crosshair
   follows the finger while it is down, and the coordinates are shown big ABOVE the grid
   where the finger is not covering them. Lifting the finger commits the point.

   Drawing only — every judgement (is this point on the line?) is exact maths in Linear. */

const Grid = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const MINUS = '−';

  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };

  const fmtNum = (v) => {
    const r = Math.round(v * 1000) / 1000;
    return (r < 0 ? MINUS : '') + Math.abs(r);
  };

  /**
   * create(host, opts) -> grid
   *   opts.xMin..yMax  visible window (default ±6)
   *   opts.xStep/yStep grid spacing and snap spacing
   *   opts.xName/yName axis letters
   *   opts.firstQuadrant  axes on the left and bottom edges (cost graphs)
   */
  function create(host, opts = {}) {
    const o = {
      xMin: -6, xMax: 6, yMin: -6, yMax: 6, xStep: 1, yStep: 1,
      xName: 'x', yName: 'y', labelEvery: 1, firstQuadrant: false, ...opts,
    };
    const W = 520, H = 520;
    const pad = o.firstQuadrant ? { l: 58, r: 18, t: 18, b: 44 } : { l: 14, r: 14, t: 14, b: 14 };

    const wrap = document.createElement('div');
    wrap.className = 'grid-wrap';
    const readout = document.createElement('div');
    readout.className = 'grid-readout';
    readout.innerHTML = '&nbsp;';
    wrap.appendChild(readout);

    const svg = el('svg', {
      viewBox: `0 0 ${W + pad.l + pad.r} ${H + pad.t + pad.b}`,
      class: 'grid-svg', role: 'img', 'aria-label': 'coordinate grid',
    });
    wrap.appendChild(svg);
    host.appendChild(wrap);

    const sx = (x) => pad.l + ((x - o.xMin) / (o.xMax - o.xMin)) * W;
    const sy = (y) => pad.t + H - ((y - o.yMin) / (o.yMax - o.yMin)) * H;

    const base = el('g', {}, svg);
    el('rect', { x: pad.l, y: pad.t, width: W, height: H, class: 'g-bg' }, base);

    const nx = Math.round((o.xMax - o.xMin) / o.xStep);
    const ny = Math.round((o.yMax - o.yMin) / o.yStep);
    for (let i = 0; i <= nx; i++) {
      const x = o.xMin + i * o.xStep;
      el('line', { x1: sx(x), y1: pad.t, x2: sx(x), y2: pad.t + H, class: 'g-grid' }, base);
    }
    for (let j = 0; j <= ny; j++) {
      const y = o.yMin + j * o.yStep;
      el('line', { x1: pad.l, y1: sy(y), x2: pad.l + W, y2: sy(y), class: 'g-grid' }, base);
    }

    // axes
    const ax = o.firstQuadrant ? o.yMin : 0;   // y-value where the x-axis sits
    const ay = o.firstQuadrant ? o.xMin : 0;   // x-value where the y-axis sits
    el('line', { x1: pad.l, y1: sy(ax), x2: pad.l + W, y2: sy(ax), class: 'g-axis' }, base);
    el('line', { x1: sx(ay), y1: pad.t, x2: sx(ay), y2: pad.t + H, class: 'g-axis' }, base);

    const fs = o.firstQuadrant ? 15 : 13;
    const labX = (x) => {
      const t = el('text', { x: sx(x), y: o.firstQuadrant ? pad.t + H + 20 : sy(ax) + 16, class: 'g-tick', 'text-anchor': 'middle', 'font-size': fs }, base);
      t.textContent = fmtNum(x);
    };
    const labY = (y) => {
      const t = el('text', { x: o.firstQuadrant ? pad.l - 8 : sx(ay) - 6, y: sy(y) + 5, class: 'g-tick', 'text-anchor': 'end', 'font-size': fs }, base);
      t.textContent = fmtNum(y);
    };
    const every = o.labelEvery;
    for (let i = 0; i <= nx; i += every) {
      const x = o.xMin + i * o.xStep;
      if (!o.firstQuadrant && x === 0) continue;
      if (!o.firstQuadrant && (i === 0 || i === nx)) continue;
      labX(x);
    }
    for (let j = 0; j <= ny; j += every) {
      const y = o.yMin + j * o.yStep;
      if (!o.firstQuadrant && y === 0) continue;
      if (!o.firstQuadrant && (j === 0 || j === ny)) continue;
      labY(y);
    }
    const nameX = el('text', { x: pad.l + W - 4, y: sy(ax) - 8, class: 'g-name', 'text-anchor': 'end' }, base);
    nameX.textContent = o.xName;
    const nameY = el('text', { x: sx(ay) + 8, y: pad.t + 16, class: 'g-name' }, base);
    nameY.textContent = o.yName;

    const layers = {
      lines: el('g', {}, svg),
      points: el('g', {}, svg),
      overlay: el('g', { 'pointer-events': 'none' }, svg),
    };


    /* ---------- label placement ----------
       Labels are first put where the drawing code wants them, then settle() moves each one the
       shortest way that clears the tick numbers, the axes, the dots and the labels placed before it.
       It runs after every drawing call and always starts again from the wanted position, so the
       result does not depend on the order things were drawn in. Tick numbers that a dot sits on
       slide away from their axis instead. */
    const CLEAR = 14;   // check-ui insists on 12; the 2 px extra covers the text box changing size when the web font arrives
    const gapOf = (a, b) => Math.hypot(Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0), Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0));
    const boxOf = (t) => { try { const b = t.getBBox(); return b.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; } catch { return null; } };
    const shifted = (b, dx, dy) => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });
    const view = { x: 2, y: 2, w: W + pad.l + pad.r - 4, h: H + pad.t + pad.b - 4 };
    const inView = (b) => b.x >= view.x && b.y >= view.y && b.x + b.w <= view.x + view.w && b.y + b.h <= view.y + view.h;
    // every offset within 240 px across and 150 up or down, on a 6 px lattice, nearest first; the cheapest clean one wins.
    // The reach is wide because a long label ("yours: right-angled isosceles") must clear the whole y-axis to one side.
    const RING = [];
    for (let a = -240; a <= 240; a += 6) for (let b = -150; b <= 150; b += 6) RING.push([a, b]);
    RING.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));

    function settle() {
      const dots = [...svg.querySelectorAll('.g-pt circle')].map((c) => {
        const r = Number(c.getAttribute('r')) + 1.5, cx = Number(c.getAttribute('cx')), cy = Number(c.getAttribute('cy'));
        return { c, b: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } };
      });
      // tick numbers under a dot slide away from their axis
      const ticks = [];
      for (const t of base.querySelectorAll('.g-tick')) {
        if (!t.dataset.ox) { t.dataset.ox = t.getAttribute('x'); t.dataset.oy = t.getAttribute('y'); }
        t.setAttribute('x', t.dataset.ox); t.setAttribute('y', t.dataset.oy);
        const b = boxOf(t);
        if (!b) continue;
        const alongY = t.getAttribute('text-anchor') === 'end';
        let best = [0, 0], bestV = Infinity;
        for (let s = 0; s <= 36; s += 6) {
          const d = alongY ? [-s, 0] : [0, s];
          const v = dots.reduce((m, o) => Math.max(m, CLEAR - gapOf(shifted(b, d[0], d[1]), o.b)), 0);
          if (v < bestV) { bestV = v; best = d; }
          if (v === 0) break;
        }
        t.setAttribute('x', Number(t.dataset.ox) + best[0]); t.setAttribute('y', Number(t.dataset.oy) + best[1]);
        ticks.push(shifted(b, best[0], best[1]));
      }
      const fixed = ticks.concat(
        [...base.querySelectorAll('.g-name')].map(boxOf).filter(Boolean),
        [{ x: pad.l, y: sy(ax) - 1.5, w: W, h: 3 }, { x: sx(ay) - 1.5, y: pad.t, w: 3, h: H }],
      );
      const placed = [];
      // the dashed and solid marks are obstacles too: a label sits beside its line, not on it (6 px steps along each)
      const strokes = [];
      for (const l of svg.querySelectorAll('[data-mark] line')) {
        const x1 = Number(l.getAttribute('x1')), y1 = Number(l.getAttribute('y1')), x2 = Number(l.getAttribute('x2')), y2 = Number(l.getAttribute('y2'));
        const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
        for (let i = 0; i <= steps; i++) strokes.push({ x: x1 + (x2 - x1) * i / steps - 1, y: y1 + (y2 - y1) * i / steps - 1, w: 2, h: 2 });
      }
      for (const t of svg.querySelectorAll('text.g-label, text.g-text')) {
        if (!t.dataset.ox) { t.dataset.ox = t.getAttribute('x'); t.dataset.oy = t.getAttribute('y'); }
        t.setAttribute('x', t.dataset.ox); t.setAttribute('y', t.dataset.oy);
        const b = boxOf(t);
        if (!b) continue;
        const own = t.parentNode.classList && t.parentNode.classList.contains('g-pt') ? t.parentNode.querySelector('circle') : null;
        const others = dots.filter((o) => o.c !== own).map((o) => o.b);
        let best = [0, 0], bestCost = Infinity;
        for (const d of RING) {
          const nb = shifted(b, d[0], d[1]);
          let cost = Math.hypot(d[0], d[1]) + (inView(nb) ? 0 : 1000);
          for (const f of fixed) cost += Math.max(CLEAR - gapOf(nb, f), 0) * 400;
          for (const f of others) cost += Math.max(CLEAR - gapOf(nb, f), 0) * 400;
          for (const f of placed) cost += Math.max(8 - gapOf(nb, f), 0) * 4000;   // text on text is worse than a near miss
          for (const f of strokes) cost += Math.max(5 - gapOf(nb, f), 0) * 300;
          if (cost < bestCost) { bestCost = cost; best = d; }
          if (cost === Math.hypot(d[0], d[1])) break;   // clean, and every later offset is further away
        }
        t.setAttribute('x', Number(t.dataset.ox) + best[0]); t.setAttribute('y', Number(t.dataset.oy) + best[1]);
        placed.push(shifted(b, best[0], best[1]));
      }
    }

    /** Draw the equation a·X + b·Y = k (X, Y = the grid's two letters), clipped to the window. */
    function line(eqn, { cls = 'a', label, vars = [o.xName, o.yName], layer = 'lines', dashed = false } = {}) {
      const a = num(eqn.co[vars[0]]), b = num(eqn.co[vars[1]]), k = num(eqn.k);
      const pts = [];
      if (Math.abs(b) > 1e-12) {
        for (const x of [o.xMin, o.xMax]) pts.push([x, (k - a * x) / b]);
      }
      if (Math.abs(a) > 1e-12) {
        for (const y of [o.yMin, o.yMax]) pts.push([(k - b * y) / a, y]);
      }
      const inside = pts.filter(([x, y]) => x >= o.xMin - 1e-9 && x <= o.xMax + 1e-9 && y >= o.yMin - 1e-9 && y <= o.yMax + 1e-9);
      if (inside.length < 2) return null;
      inside.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const [p, q] = [inside[0], inside[inside.length - 1]];
      const g = el('g', { class: 'g-line g-line-' + cls + (dashed ? ' g-dashed' : '') }, layers[layer]);
      el('line', { x1: sx(p[0]), y1: sy(p[1]), x2: sx(q[0]), y2: sy(q[1]) }, g);
      if (label) {
        // label near the end that sits highest on screen, nudged inside the window
        const end = sy(p[1]) < sy(q[1]) ? p : q;
        const lx = Math.min(Math.max(sx(end[0]), pad.l + 30), pad.l + W - 30);
        const ly = Math.min(Math.max(sy(end[1]) + 22, pad.t + 22), pad.t + H - 10);
        const t = el('text', { x: lx, y: ly, class: 'g-label', 'text-anchor': 'middle' }, g);
        t.textContent = label;
      }
      settle();
      return g;
    }

    /** A dot at (x, y); cls = user | good | bad | given | ghost. */
    function point(x, y, { cls = 'user', label, layer = 'points', r = 9 } = {}) {
      const g = el('g', { class: 'g-pt g-pt-' + cls }, layers[layer]);
      el('circle', { cx: sx(x), cy: sy(y), r }, g);
      if (label) {
        const right = sx(x) < pad.l + W - 80;
        const t = el('text', { x: sx(x) + (right ? 13 : -13), y: sy(y) - 12, class: 'g-label', 'text-anchor': right ? 'start' : 'end' }, g);
        t.textContent = label;
      }
      settle();
      return g;
    }

    function clear(layer) {
      const names = layer ? [layer] : ['lines', 'points', 'overlay'];
      for (const n of names) layers[n].innerHTML = '';
      settle();
    }

    /* ---------- taps ---------- */

    let tapHandler = null;
    let active = false;
    const cross = el('g', { class: 'g-cross', visibility: 'hidden' }, layers.overlay);
    const cv = el('line', {}, cross), ch = el('line', {}, cross);
    const cc = el('circle', { r: 13 }, cross);

    function snap(ev) {
      const pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      const m = svg.getScreenCTM();
      if (!m) return null;
      const p = pt.matrixTransform(m.inverse());
      let x = o.xMin + ((p.x - pad.l) / W) * (o.xMax - o.xMin);
      let y = o.yMin + ((pad.t + H - p.y) / H) * (o.yMax - o.yMin);
      x = Math.round(x / o.xStep) * o.xStep;
      y = Math.round(y / o.yStep) * o.yStep;
      x = Math.min(Math.max(x, o.xMin), o.xMax);
      y = Math.min(Math.max(y, o.yMin), o.yMax);
      return { x: x || 0, y: y || 0 };
    }

    function showCross(p) {
      cross.setAttribute('visibility', 'visible');
      cv.setAttribute('x1', sx(p.x)); cv.setAttribute('x2', sx(p.x)); cv.setAttribute('y1', pad.t); cv.setAttribute('y2', pad.t + H);
      ch.setAttribute('y1', sy(p.y)); ch.setAttribute('y2', sy(p.y)); ch.setAttribute('x1', pad.l); ch.setAttribute('x2', pad.l + W);
      cc.setAttribute('cx', sx(p.x)); cc.setAttribute('cy', sy(p.y));
      readout.innerHTML = '(' + fmtNum(p.x) + ', ' + fmtNum(p.y) + ')';
      readout.classList.add('live');
    }

    function hideCross() {
      cross.setAttribute('visibility', 'hidden');
      readout.classList.remove('live');
    }

    let last = null;
    svg.addEventListener('pointerdown', (ev) => {
      if (!tapHandler) return;
      ev.preventDefault();
      active = true;
      try { svg.setPointerCapture(ev.pointerId); } catch { /* old Safari */ }
      last = snap(ev);
      if (last) showCross(last);
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!active) return;
      const p = snap(ev);
      if (p && (!last || p.x !== last.x || p.y !== last.y)) { last = p; showCross(p); }
    });
    const finish = (ev, commit) => {
      if (!active) return;
      active = false;
      hideCross();
      const p = commit ? snap(ev) || last : null;
      if (p && tapHandler) tapHandler(p);
    };
    svg.addEventListener('pointerup', (ev) => finish(ev, true));
    svg.addEventListener('pointercancel', (ev) => finish(ev, false));

    /** Start (handler) or stop (null) listening for taps. */
    function onTap(handler) {
      tapHandler = handler;
      svg.classList.toggle('tappable', !!handler);
      if (handler && !readout.classList.contains('live')) readout.textContent = 'tap the grid — drag to adjust';
      if (!handler) hideCross();
    }

    function say(html) {
      readout.innerHTML = html || '&nbsp;';
    }

    return { line, point, clear, onTap, say, settle, svg, wrap, opts: o, fmtNum, sx, sy, layers };
  }

  const num = (q) => (q && typeof q === 'object' ? q.n / q.d : Number(q || 0));

  /**
   * Let her place up to `max` points. Tapping a placed point takes it away again; a tap
   * past the limit moves the oldest one. With `line: true` two points draw the line
   * through them, so she sees her line, not just her dots.
   */
  function picker(grid, { max = 2, line = false, onChange } = {}) {
    let pts = [];
    const g = document.createElementNS(NS, 'g');
    grid.svg.appendChild(g);

    function paint() {
      g.innerHTML = '';
      const o = grid.opts;
      if (line && pts.length === 2 && !(pts[0].x === pts[1].x && pts[0].y === pts[1].y)) {
        const [p, q] = pts;
        // a·x + b·y = k through p and q
        const a = q.y - p.y, b = p.x - q.x, k = a * p.x + b * p.y;
        const tmp = grid.line({ co: { [o.xName]: a, [o.yName]: b }, k }, { cls: 'user', layer: 'lines' });
        if (tmp) g.appendChild(tmp);
      }
      for (const p of pts) {
        const dot = grid.point(p.x, p.y, { cls: 'user', layer: 'points', label: '(' + grid.fmtNum(p.x) + ', ' + grid.fmtNum(p.y) + ')' });
        g.appendChild(dot);
      }
      grid.settle();
      if (onChange) onChange(pts.slice());
    }

    grid.onTap((p) => {
      const i = pts.findIndex((q) => q.x === p.x && q.y === p.y);
      if (i >= 0) pts.splice(i, 1);
      else {
        pts.push(p);
        if (pts.length > max) pts.shift();
      }
      paint();
    });

    return {
      points: () => pts.slice(),
      clear() { pts = []; paint(); },
      stop() { grid.onTap(null); },
    };
  }

  /* ---------- drawing aids for coordinate geometry (Point Lab and later chapter-C games) ----------
     Pictures only. The step triangle is the one picture behind gradient, distance and
     perpendicular lines, so it looks the same everywhere: x-step blue, y-step orange, and the
     words always written on the arrows, so colour is never the only thing carrying the meaning.
     { colour: false } draws the same picture in plain ink, for the faded stage. */

  const draw = (grid, tag, attrs, parent) => el(tag, attrs, parent || grid.layers.lines);

  /** One arrowhead marker per grid and colour class, made on first use. */
  function head(grid, cls) {
    const id = 'ah-' + cls + '-' + (grid.svg.dataset.uid || (grid.svg.dataset.uid = Math.random().toString(36).slice(2, 8)));
    if (!grid.svg.querySelector('#' + id)) {
      let defs = grid.svg.querySelector('defs');
      if (!defs) defs = el('defs', {}, grid.svg);
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse', class: 'g-head g-' + cls }, defs);
      el('path', { d: 'M0,0 L10,5 L0,10 z' }, m);
    }
    return 'url(#' + id + ')';
  }

  /** A text label at grid point (x, y), nudged by (dx, dy) screen pixels. */
  function label(grid, x, y, text, { cls = '', dx = 0, dy = 0, anchor = 'middle', parent } = {}) {
    const t = draw(grid, 'text', { x: grid.sx(x) + dx, y: grid.sy(y) + dy, 'text-anchor': anchor, class: 'g-text ' + cls }, parent);
    t.textContent = text;
    grid.settle();
    return t;
  }

  /** An arrow (or a plain segment with { head: false }) from P to Q. cls: xstep | ystep | seg | plain | ghost.
      parent: an SVG group to draw into (Turn It turns a whole step triangle as one group). */
  function arrow(grid, P, Q, { cls = 'seg', head: withHead = true, dashed = false, text, side = 1, parent } = {}) {
    const g = draw(grid, 'g', { class: 'g-arrow g-' + cls + (dashed ? ' g-dashed' : '') }, parent);
    const ln = el('line', { x1: grid.sx(P.x), y1: grid.sy(P.y), x2: grid.sx(Q.x), y2: grid.sy(Q.y) }, g);
    if (withHead) ln.setAttribute('marker-end', head(grid, cls));
    if (text) {
      // the label sits beside the middle of the arrow, on the side given (+1 / −1)
      const len = Math.hypot(grid.sx(Q.x) - grid.sx(P.x), grid.sy(Q.y) - grid.sy(P.y)) || 1;
      const nx = -(grid.sy(Q.y) - grid.sy(P.y)) / len, ny = (grid.sx(Q.x) - grid.sx(P.x)) / len;
      // a mostly upright arrow gets its label starting beside it, not centred across it
      const upright = Math.abs(nx) > 0.7;
      const off = upright ? 8 : 22;
      let mx = (grid.sx(P.x) + grid.sx(Q.x)) / 2 + nx * off * side;
      const my = (grid.sy(P.y) + grid.sy(Q.y)) / 2 + ny * off * side + 7;
      const W = 520 + 28;
      let anchor = upright ? (nx * side > 0 ? 'start' : 'end') : 'middle';
      // an upright label that would run off the grid goes to the other side of its arrow
      if (anchor === 'start' && mx > W - 110) { anchor = 'end'; mx -= 2 * off; }
      else if (anchor === 'end' && mx < 110) { anchor = 'start'; mx += 2 * off; }
      const lo = anchor === 'middle' ? 60 : 4;
      const t = el('text', { x: Math.min(Math.max(mx, lo), W - lo), y: Math.min(Math.max(my, 24), W - 10), 'text-anchor': anchor, class: 'g-text' }, g);
      t.textContent = text;
      grid.settle();
    }
    return g;
  }

  /**
   * The step triangle from A to B: the x-step along the bottom, then the y-step up or down
   * to B. Labels default to "x-step 4" and "y-step −3"; pass xText / yText to change them
   * ("?" for an unknown step) or null to leave one out.
   */
  function stepTriangle(grid, A, B, { colour = true, xText, yText, only, parent } = {}) {
    const C = { x: B.x, y: A.y };
    const dx = B.x - A.x, dy = B.y - A.y;
    const f = grid.fmtNum;
    const xs = xText === undefined ? 'x-step ' + f(dx) : xText;
    const ys = yText === undefined ? 'y-step ' + f(dy) : yText;
    const out = {};
    // the x-step label goes on the side away from B, the y-step label on the side away from A
    const out_ = (dx > 0) === (dy > 0) ? 1 : -1;            // outside the triangle (screen y points down)
    if (dx && only !== 'y') out.x = arrow(grid, A, C, { cls: colour ? 'xstep' : 'plain', text: xs, side: dy ? out_ : 1, parent });
    if (dy && only !== 'x') out.y = arrow(grid, C, B, { cls: colour ? 'ystep' : 'plain', text: ys, side: dx ? out_ : 1, parent });
    return out;
  }

  /** The whole line through P in direction (dx, dy), cut off at the edge of the grid. */
  function line(grid, P, dx, dy, { cls = 'seg', dashed = false, parent } = {}) {
    const E = 5.8;
    let lo = -Infinity, hi = Infinity;
    for (const [p, d] of [[P.x, dx], [P.y, dy]]) {
      if (!d) continue;
      const a = (-E - p) / d, b = (E - p) / d;
      lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    }
    return arrow(grid, { x: P.x + lo * dx, y: P.y + lo * dy }, { x: P.x + hi * dx, y: P.y + hi * dy }, { cls, head: false, dashed, parent });
  }

  /** The small square that marks a right angle at P, between the sides to Q and to R. */
  function rightAngle(grid, P, Q, R, size = 16) {
    const u = (T) => {
      const vx = grid.sx(T.x) - grid.sx(P.x), vy = grid.sy(T.y) - grid.sy(P.y);
      const l = Math.hypot(vx, vy) || 1;
      return [vx / l * size, vy / l * size];
    };
    const [ax, ay] = u(Q), [bx, by] = u(R);
    const x = grid.sx(P.x), y = grid.sy(P.y);
    return draw(grid, 'polyline', { points: `${x + ax},${y + ay} ${x + ax + bx},${y + ay + by} ${x + bx},${y + by}`, class: 'g-right' });
  }

  /** Tick marks across the middle of PQ: equal sides get the same number of ticks. */
  function ticks(grid, P, Q, count = 1) {
    const g = draw(grid, 'g', { class: 'g-ticks' });
    const x1 = grid.sx(P.x), y1 = grid.sy(P.y), x2 = grid.sx(Q.x), y2 = grid.sy(Q.y);
    const l = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / l, uy = (y2 - y1) / l;
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * 8;
      const cx = (x1 + x2) / 2 + ux * off, cy = (y1 + y2) / 2 + uy * off;
      el('line', { x1: cx - uy * 10, y1: cy + ux * 10, x2: cx + uy * 10, y2: cy - ux * 10 }, g);
    }
    return g;
  }

  /* ---------- her answer on the picture: "yours" and "right" ----------
     A spec is plain data, so a generator can build it and a checker can read it:
       { kind: 'point',    at }                         a dot
       { kind: 'segment',  from, to }                   a piece of line (zero length: a dot)
       { kind: 'line',     through, dx, dy }            the whole line through a point, dx across for dy up (dx 0: straight up)
       { kind: 'triangle', pts: [P, Q, R] }
       { kind: 'angle',    at, to: [Q, R] }             the square that says "right angle here"
       { kind: 'tag',      at, text }                   words on the picture (for answers that are a name, not a shape)
     Points are { x, y }, in grid units. Hers is dashed in --yours, the right one is solid in --good; every mark is a group
     with data-mark="yours" | "right", and every label goes through settle(), so it keeps clear of ticks and dots. */

  const EDGE = 5.8;
  /** The part of the line through P (direction dx, dy) that lies inside the grid, as two points, or null. */
  function clipLine(P, dx, dy) {
    let lo = -Infinity, hi = Infinity;
    for (const [p, d] of [[P.x, dx], [P.y, dy]]) {
      if (!d) { if (Math.abs(p) > EDGE) return null; continue; }
      const a = (-EDGE - p) / d, b = (EDGE - p) / d;
      lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    }
    if (!(lo < hi)) return null;
    return [{ x: P.x + lo * dx, y: P.y + lo * dy }, { x: P.x + hi * dx, y: P.y + hi * dy }];
  }
  const inGrid = (p) => Math.abs(p.x) <= 6 + 1e-9 && Math.abs(p.y) <= 6 + 1e-9;
  /** Cut the segment PQ at the edge of the grid (a mark never leaves the picture). */
  function clipSegment(P, Q) {
    let t0 = 0, t1 = 1;
    for (const [p, d] of [[P.x, Q.x - P.x], [P.y, Q.y - P.y]]) {
      if (!d) { if (Math.abs(p) > EDGE + 0.2) return null; continue; }
      const a = (-EDGE - 0.2 - p) / d, b = (EDGE + 0.2 - p) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 > t1) return null;
    return [{ x: P.x + t0 * (Q.x - P.x), y: P.y + t0 * (Q.y - P.y) }, { x: P.x + t1 * (Q.x - P.x), y: P.y + t1 * (Q.y - P.y) }];
  }

  /** Do two specs draw the same thing? Lines are the same line however they are written. For checkers and apps. */
  function sameDraw(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    const e = (u, v) => Math.abs(u - v) < 1e-6, pe = (p, q) => e(p.x, q.x) && e(p.y, q.y);
    switch (a.kind) {
      case 'point': return pe(a.at, b.at);
      case 'segment': return pe(a.from, b.from) && pe(a.to, b.to);
      case 'line': return e(a.dx * b.dy, a.dy * b.dx) && e((b.through.x - a.through.x) * a.dy, (b.through.y - a.through.y) * a.dx);
      case 'triangle': return a.pts.length === b.pts.length && a.pts.every((p) => b.pts.some((q) => pe(p, q)));
      case 'angle': return pe(a.at, b.at) && a.to.every((p) => b.to.some((q) => pe(p, q)));
      case 'tag': return a.text === b.text;
      default: return false;
    }
  }

  /**
   * Draw one answer on the grid. as: 'yours' (dashed, her colour) or 'right' (solid, green).
   * label: the word on it ("yours" and "right" by default). An answer outside the grid gets the word "off the grid" at the nearest edge.
   */
  function mark(grid, spec, { as = 'yours', label: text } = {}) {
    if (!spec) return null;
    const word = text === undefined ? (as === 'yours' ? 'yours' : 'right') : text;
    const cls = as === 'yours' ? 'yours' : 'truth';
    const g = draw(grid, 'g', { class: 'g-mark g-mark-' + as, 'data-mark': as });
    const seg = (P, Q, t) => arrow(grid, P, Q, { cls, head: false, dashed: as === 'yours', text: t, parent: g });
    const dot = (p, t) => {
      g.remove();
      const d = grid.point(p.x, p.y, { cls: as === 'yours' ? 'yours' : 'good', label: t, layer: 'points' });
      d.dataset.mark = as;
      return d;
    };
    // an answer wholly outside the grid is still shown: a word at the nearest edge says so
    const off = (p) => {
      const x = Math.min(Math.max(p.x, -5), 5), y = Math.min(Math.max(p.y, -5), 5);
      label(grid, x, y, (word ? word + ': ' : '') + 'off the grid', { cls, parent: g, anchor: x > 0 ? 'end' : 'start' });
      grid.settle();
      return g;
    };
    switch (spec.kind) {
      case 'point':
        if (!inGrid(spec.at)) return off(spec.at);
        g.remove();
        return dot(spec.at, word);
      case 'segment': {
        const c = clipSegment(spec.from, spec.to);
        if (!c) return off(spec.to);
        if (Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y) < 1e-6) { g.remove(); return dot(c[0], word); }
        seg(c[0], c[1], word);
        break;
      }
      case 'line': {
        const c = clipLine(spec.through, spec.dx, spec.dy);
        if (!c) return off(spec.through);
        arrow(grid, c[0], c[1], { cls, head: false, dashed: as === 'yours', parent: g });
        if (word) {
          // the word sits near the higher end of the line, a little way in from the edge
          const [P, Q] = c[0].y > c[1].y || (c[0].y === c[1].y && c[0].x > c[1].x) ? [c[1], c[0]] : [c[0], c[1]];
          label(grid, P.x + (Q.x - P.x) * 0.84, P.y + (Q.y - P.y) * 0.84, word, { cls, dx: 10, dy: -8, anchor: 'start', parent: g });
        }
        break;
      }
      case 'triangle': {
        const [P, Q, R] = spec.pts;
        for (const [a, b] of [[P, Q], [Q, R], [R, P]]) seg(a, b);
        if (word) label(grid, (P.x + Q.x + R.x) / 3, (P.y + Q.y + R.y) / 3, word, { cls, dy: 6, parent: g });
        break;
      }
      case 'angle': {
        const sq = rightAngle(grid, spec.at, spec.to[0], spec.to[1], 20);
        sq.setAttribute('class', 'g-right g-right-' + as);
        g.appendChild(sq);
        if (word) label(grid, spec.at.x, spec.at.y, word, { cls, dy: -22, parent: g });
        break;
      }
      case 'tag':
        label(grid, spec.at.x, spec.at.y, (word ? word + ': ' : '') + spec.text, { cls, parent: g });
        break;
      default: throw new Error('Grid.mark: unknown kind ' + spec.kind);
    }
    grid.settle();
    return g;
  }

  /** Take her marks off the picture (which: 'yours' | 'right', or both when left out). */
  function clearMarks(grid, which) {
    grid.svg.querySelectorAll(which ? '[data-mark="' + which + '"]' : '[data-mark]').forEach((e) => e.remove());
    grid.settle();
  }

  /**
   * Her answer next to the right one. { yours, right, rightLabel }: no `yours` (she was right) draws the right one
   * labelled "yours: right"; with `yours` it draws hers dashed and the right one beside it. `yours` may be a list
   * (every wrong answer she gave to this question): they are labelled "yours 1", "yours 2" ...
   */
  function compare(grid, { yours, right, rightLabel } = {}) {
    clearMarks(grid);
    // several wrong answers to one question are all drawn, numbered so each can be told apart
    const tried = yours ? [].concat(yours) : [];
    tried.forEach((y, i) => mark(grid, y, { as: 'yours', label: tried.length > 1 && y.kind !== 'tag' ? 'yours ' + (i + 1) : 'yours' }));
    if (right) mark(grid, right, { as: 'right', label: rightLabel !== undefined ? rightLabel : yours ? 'right' : 'yours: right' });
  }

  /* ---------- the picture while she thinks, and after ---------- */

  /** Stage 3 "like the test": hide the grid while she thinks. A hidden grid cannot place labels, so draw nothing on it yet. */
  function cover(grid) { grid.wrap.classList.add('g-covered'); }
  /** Show a covered grid and draw on it: paint(grid) puts the given points, then her answer and the right one. */
  function reveal(grid, paint) {
    grid.wrap.classList.remove('g-covered');
    unstick(grid);   // the answer is in: the picture sits in the page above her answer and the feedback, it no longer follows her
    grid.settle();
    if (paint) paint(grid);
    grid.settle();
    try { grid.wrap.scrollIntoView({ block: 'start' }); } catch { /* old browsers */ }
  }
  /** Let the picture scroll away with the page again (the round is over). */
  function unstick(grid) { grid.wrap.classList.remove('pic-sticky'); }
  const isCovered = (grid) => grid.wrap.classList.contains('g-covered');

  /**
   * Keep the picture at the top of the card while she answers (at most 45% of the screen, see theme.css .pic-sticky).
   * scroll: bring it to the top now, so the picture and the first options are on screen together.
   */
  function sticky(grid, { scroll = false } = {}) {
    grid.wrap.classList.add('pic-sticky');
    const vb = grid.svg.viewBox.baseVal;
    grid.svg.style.aspectRatio = vb.width + ' / ' + vb.height;
    if (scroll) requestAnimationFrame(() => { if (!isCovered(grid)) window.scrollTo({ top: Math.max(0, grid.wrap.getBoundingClientRect().top + window.scrollY - 4) }); });
  }

  return { create, fmtNum, picker, arrow, label, line, stepTriangle, rightAngle, ticks, mark, clearMarks, compare, cover, reveal, isCovered, sticky, unstick, sameDraw };
})();
