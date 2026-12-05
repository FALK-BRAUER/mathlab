/* mathlab engine — shared quiz shell, algebra helpers, progress. Vanilla JS, no build. */

const MathLab = (() => {
  /* ---------------- random helpers ---------------- */

  const rnd = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  const rndNonZero = (min, max) => {
    let v;
    do { v = rnd(min, max); } while (v === 0);
    return v;
  };

  const pick = (arr) => arr[rnd(0, arr.length - 1)];

  const sample = (arr, n) => shuffle(arr.slice()).slice(0, n);

  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rnd(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  /* ---------------- algebra term model ----------------
     A term is { coeff: Number, vars: { x: 2, y: 1 } }.
     canonical(term) -> "6|p1q1" so 6pq and 6qp compare equal. */

  const TERM_RE = /^([+-]?\d*)((?:[a-z](?:\^-?\d+)?)*)$/;
  const VAR_RE = /([a-z])(?:\^(-?\d+))?/g;

  /** Parse one term string ("−2x^2y") into { coeff, vars }, or null if malformed. */
  function parseTerm(raw) {
    const s = String(raw)
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-')     // unicode minus variants
      .replace(/\*/g, '')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .toLowerCase();

    const m = TERM_RE.exec(s);
    if (!m) return null;

    const [, coeffRaw, varsRaw] = m;
    if (coeffRaw === '' && varsRaw === '') return null;

    let coeff;
    if (coeffRaw === '' || coeffRaw === '+') coeff = 1;
    else if (coeffRaw === '-') coeff = -1;
    else coeff = Number(coeffRaw);

    const vars = {};
    let v;
    VAR_RE.lastIndex = 0;
    while ((v = VAR_RE.exec(varsRaw)) !== null) {
      const power = v[2] === undefined ? 1 : Number(v[2]);
      vars[v[1]] = (vars[v[1]] || 0) + power;   // "xx" folds into x^2
    }
    for (const k of Object.keys(vars)) if (vars[k] === 0) delete vars[k];

    return { coeff, vars };
  }

  /** Variable signature only — 3pq and -7pq share one, which is what "like terms" means. */
  function signature(term) {
    return Object.keys(term.vars).sort().map((k) => k + term.vars[k]).join('');
  }

  function canonicalTerm(term) {
    if (term.coeff === 0) return null;
    return term.coeff + '|' + signature(term);
  }

  /** Split "2x^2-3x+1" into ["+2x^2", "-3x", "+1"] without breaking on "^-1". */
  function splitTerms(expr) {
    const s = String(expr).replace(/\s+/g, '').replace(/[−–—]/g, '-');
    const out = [];
    let buf = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const isSign = ch === '+' || ch === '-';
      const afterCaret = i > 0 && s[i - 1] === '^';
      if (isSign && buf !== '' && !afterCaret) {
        out.push(buf);
        buf = ch;
      } else {
        buf += ch;
      }
    }
    if (buf !== '') out.push(buf);
    return out;
  }

  /**
   * Canonical form of a whole expression: like terms collected, terms sorted.
   * Returns null when the input cannot be parsed (so callers can say "I can't read that").
   * "3pq+4pq-pq" and "6qp" both -> "6|p1q1".
   */
  function canon(expr) {
    const parts = splitTerms(expr);
    if (!parts.length) return null;

    const buckets = new Map();
    for (const part of parts) {
      const term = parseTerm(part);
      if (!term) return null;
      const sig = signature(term);
      buckets.set(sig, (buckets.get(sig) || 0) + term.coeff);
    }

    const terms = [...buckets.entries()]
      .filter(([, coeff]) => coeff !== 0)
      .map(([sig, coeff]) => coeff + '|' + sig)
      .sort();

    return terms.length ? terms.join('+') : '0';
  }

  /** True when both sides parse and mean the same thing. */
  function sameExpression(a, b) {
    const ca = canon(a);
    const cb = canon(b);
    return ca !== null && cb !== null && ca === cb;
  }

  /* ---------------- rendering ---------------- */

  /** { coeff, vars } -> "-2x²y" for display. */
  function formatTerm(term, { leadingPlus = false } = {}) {
    const sig = Object.keys(term.vars).sort();
    const body = sig
      .map((k) => k + (term.vars[k] === 1 ? '' : sup(term.vars[k])))
      .join('');

    let coeff = String(Math.abs(term.coeff));
    if (body && Math.abs(term.coeff) === 1) coeff = '';

    const sign = term.coeff < 0 ? '-' : leadingPlus ? '+' : '';
    return sign + coeff + body;
  }

  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const sup = (n) => String(n).split('').map((c) => SUP[c] || c).join('');

  /** Join terms into "2x² - 3x + 1" with spaced operators. */
  function formatSum(terms) {
    return terms
      .map((t, i) => formatTerm(t, { leadingPlus: i > 0 }))
      .join(' ')
      .replace(/ ([+-])/g, ' $1 ');
  }

  /**
   * Italicise single letters so 2xy reads like a textbook.
   * Skips anything inside a tag — fraction rendering hands us real markup, and
   * italicising the letters in `<span class="frac">` destroys it.
   */
  function mathHTML(text) {
    return String(text).replace(/<[^>]*>|[a-z]/g, (m) =>
      m.length > 1 ? m : '<i class="var">' + m + '</i>');
  }

  /* ---------------- progress ---------------- */

  const store = {
    read(key) {
      try { return JSON.parse(localStorage.getItem('mathlab:' + key) || '{}'); }
      catch { return {}; }
    },
    write(key, value) {
      try { localStorage.setItem('mathlab:' + key, JSON.stringify(value)); }
      catch { /* private browsing — scores just don't persist */ }
    },
  };

  /* ---------------- learning log ----------------
     What the parent report reads: every round (first try right or not), every trap she
     picked, every time she tried to stop before the question was answered. Kept on the
     device only, capped so it never grows without bound. */

  const LOG_MAX = 1500;
  let context = { app: '', level: '' };

  function note(kind, detail = {}) {
    const log = store.read('log');
    const list = Array.isArray(log.events) ? log.events : [];
    list.push({ t: Date.now(), app: context.app, level: context.level, kind, ...detail });
    store.write('log', { events: list.slice(-LOG_MAX) });
  }

  const readLog = () => {
    const log = store.read('log');
    return Array.isArray(log.events) ? log.events : [];
  };

  /* ---------------- quiz shell ----------------
     A game supplies levels; each level's make() returns a round:
       { question, given?, hint, solution, mount(stage, submit) }
     mount() renders the answer UI and calls submit(isCorrect) when the kid answers. */

  let goto = () => {};

  function createGame(config) {
    const root = document.querySelector(config.mount || '#game');
    const saved = store.read(config.key);

    // a game opens on its Mixed level when it has one (Falk 2026-12-05: "default should be mixed for all")
    let level = Math.max(0, config.levels.findIndex((lv) => lv.name === 'Mixed'));
    let score = 0;
    let streak = 0;
    let best = saved.best || 0;
    let round = null;
    let answered = false;

    root.innerHTML = `
      <div class="levels" role="group" aria-label="Difficulty"></div>
      <div class="scoreboard">
        <div class="stat"><b data-score>0</b><span>Score</span></div>
        <div class="stat"><b data-streak>0</b><span>In a row</span></div>
        <div class="stat"><b data-best>0</b><span>Best</span></div>
      </div>
      <div class="hint" data-hint hidden></div>
      <div class="card">
        <p class="progress" data-progress hidden></p>
        <p class="prompt" data-prompt></p>
        <p class="question" data-question></p>
        <ul class="given" data-given></ul>
        <div data-stage></div>
        <div class="ladder" data-ladder hidden>
          <div class="rungs" data-rungs aria-live="polite"></div>
          <button type="button" class="ghost stuck" data-stuck>Stuck?</button>
        </div>
      </div>
      <div class="feedback" data-feedback hidden></div>
      <div class="answer-row">
        <button data-next hidden>Next question →</button>
        <button class="ghost" data-hint-btn${config.ownHints ? ' hidden' : ''}>Need a hint?</button>
      </div>
    `;

    const el = {
      levels: root.querySelector('.levels'),
      score: root.querySelector('[data-score]'),
      streak: root.querySelector('[data-streak]'),
      best: root.querySelector('[data-best]'),
      feedback: root.querySelector('[data-feedback]'),
      hint: root.querySelector('[data-hint]'),
      prompt: root.querySelector('[data-prompt]'),
      question: root.querySelector('[data-question]'),
      given: root.querySelector('[data-given]'),
      stage: root.querySelector('[data-stage]'),
      next: root.querySelector('[data-next]'),
      hintBtn: root.querySelector('[data-hint-btn]'),
      progress: root.querySelector('[data-progress]'),
      ladder: root.querySelector('[data-ladder]'),
      rungs: root.querySelector('[data-rungs]'),
      stuck: root.querySelector('[data-stuck]'),
    };

    const buttons = []; // by level index; the bar's order differs (Mixed first)
    config.levels.forEach((lv, i) => {
      const btn = document.createElement('button');
      btn.textContent = lv.name;
      btn.setAttribute('aria-pressed', String(i === level));
      btn.addEventListener('click', () => {
        level = i;
        [...el.levels.children].forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        streak = 0;
        newRound();
      });
      // Mixed is the default, so it sits first in the bar, where a phone shows it without scrolling
      buttons[i] = btn;
      if (lv.name === 'Mixed') el.levels.prepend(btn); else el.levels.appendChild(btn);
    });

    function paintScores() {
      el.score.textContent = score;
      el.streak.textContent = streak;
      el.best.textContent = best;
    }

    /**
     * submit(correct) — or submit(correct, points) when the app scores its own process,
     * or submit(correct, points, why) to say WHAT went wrong, not just that it did.
     * Naming the error is worth more than showing the answer (Van der Kleij et al. 2015).
     */
    function submit(correct, points, why) {
      if (answered) return;
      answered = true;
      if (round.noScore) { el.next.hidden = false; return; }   // a summary screen, not a question
      note('round', { ok: !!correct, firstTry: round.firstTry !== false && !!correct });

      // The explanation of THIS question, worked through with its own numbers. Open after a
      // miss (that is when it is read); one tap away after a hit, so "why" is always there.
      const explain = typeof round.explain === 'function' ? round.explain(!!correct) : round.explain;
      const panel = explain
        ? '<details class="explain"' + (correct ? '' : ' open') + '><summary>How it works</summary><div class="explain-body">' + explain + '</div></details>'
        : '';
      why = why || (correct ? round.rightWhy : round.wrongWhy) || '';

      if (correct) {
        streak += 1;
        score += typeof points === 'number' ? points : 10 + Math.min(streak, 10) * 2;
        if (streak > best) {
          best = streak;
          store.write(config.key, { best });
        }
        el.feedback.className = 'feedback good';
        el.feedback.innerHTML = pick(['Nice one! 🎉', 'Correct! ⭐️', 'Got it! 🚀', 'Spot on! 💡']) +
          (why ? '<span class="why">' + why + '</span>' : '') + panel;
      } else {
        streak = 0;
        el.feedback.className = 'feedback bad';
        el.feedback.innerHTML = 'Not quite.' +
          (why ? '<span class="why">' + why + '</span>' : '') +
          (round.solution ? '<span class="why">The answer is <b>' + round.solution + '</b></span>' : '') + panel;
      }

      // mastery nudge: five in a row on a level means it is time for the next one
      const nextLv = config.levels[level + 1];
      if (correct && streak > 0 && streak % 5 === 0 && nextLv && !/Report/.test(nextLv.name)) {
        el.feedback.insertAdjacentHTML('beforeend', '<div class="answer-row"><button type="button" class="continue" data-levelup>' +
          streak + ' in a row! Try ' + nextLv.name + ' →</button></div>');
        el.feedback.querySelector('[data-levelup]').addEventListener('click', () => buttons[level + 1].click());
      }

      if (round.after) el.feedback.insertAdjacentHTML('beforeend', '<span class="why level-msg">' + round.after + '</span>');
      el.ladder.hidden = true;
      el.feedback.hidden = false;
      el.next.hidden = false;
      el.next.focus({ preventScroll: true });
      // on a phone the feedback is below the fold — bring it, not the button, into view
      try { el.feedback.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* old browsers */ }
      paintScores();
    }

    function newRound() {
      answered = false;
      context = { app: config.key, level: config.levels[level].name };
      round = config.levels[level].make();
      if (round.origin) context = { ...round.origin };
      ladder = { key: null, rung: 0 };
      el.rungs.innerHTML = '';
      el.stuck.disabled = false;
      el.stuck.textContent = 'Stuck?';
      // the in-round ladder: the round's own rungs, else the old one-line hint plus the answer
      el.ladder.hidden = !!config.ownHints || !!round.noHint || !(round.stuck || round.hint);
      el.hintBtn.hidden = true;
      const pr = round.progress;
      el.progress.hidden = !pr;
      if (pr) el.progress.innerHTML = progressHTML(pr);

      el.feedback.hidden = true;
      el.hint.hidden = true;
      el.next.hidden = true;
      el.prompt.innerHTML = round.prompt || config.prompt || '';
      el.question.innerHTML = round.question || '';
      el.stage.innerHTML = '';

      el.given.innerHTML = (round.given || [])
        .map((g) => '<li>' + mathHTML(g) + '</li>')
        .join('');

      round.mount(el.stage, submit);
    }

    el.next.addEventListener('click', newRound);

    /** Switch level from inside a round — a worked example's "Now you try" button. */
    goto = (nameOrIndex) => {
      const i = typeof nameOrIndex === 'number' ? nameOrIndex
        : config.levels.findIndex((lv) => lv.name.includes(nameOrIndex));
      if (i >= 0 && buttons[i]) buttons[i].click();
    };
    /*
     * Stuck? — help on demand, never pushed (Razzaq & Heffernan 2010). Rung 1 says where to
     * look, rung 2 asks a question with her numbers, rung 3 names the step. A rung may light a
     * part of the card (`pulse`: a selector inside the card, or a function given the card).
     * Rungs 1–2 are free; the last rung marks the round `helped`, so it does not count as a
     * clean right towards less help. round.stuck is an array of rungs, or a function returning
     * { key, rungs } for the step she is on — a new key starts the ladder again.
     */
    let ladder = { key: null, rung: 0 };
    const rungsNow = () => {
      if (typeof round.stuck === 'function') return round.stuck() || { key: null, rungs: [] };
      if (Array.isArray(round.stuck)) return { key: 'round', rungs: round.stuck };
      const rungs = [{ say: round.hint }];
      if (round.solution) rungs.push({ say: 'The answer is <b>' + round.solution + '</b>.' });
      return { key: 'round', rungs };
    };
    /* A multi-step round moves on without touching the button: when the step's key changes, the
       old rungs go and Stuck? is fresh again (the button may be disabled after the last rung). */
    const freshStep = () => {
      if (answered || ladder.key === null || typeof round.stuck !== 'function') return;
      const now = (round.stuck() || {}).key;
      if (now === ladder.key) return;
      ladder = { key: null, rung: 0 };
      el.rungs.innerHTML = '';
      el.stuck.disabled = false;
      el.stuck.textContent = 'Stuck?';
    };
    // for tools/check-ui.mjs: the step she is on now, to compare with the rungs on screen
    MathLab._stuckKey = () => String(rungsNow().key);
    new MutationObserver(freshStep).observe(el.stage, { childList: true, subtree: true, characterData: true });
    el.stuck.addEventListener('click', () => {
      if (answered) return;
      const { key, rungs } = rungsNow();
      if (!rungs.length) return;
      if (key !== ladder.key) { ladder = { key, rung: 0 }; el.rungs.innerHTML = ''; }
      if (ladder.rung >= rungs.length) return;
      const r = typeof rungs[ladder.rung] === 'string' ? { say: rungs[ladder.rung] } : rungs[ladder.rung];
      ladder.rung += 1;
      const last = ladder.rung >= rungs.length;
      el.ladder.dataset.of = rungs.length;   // for tools/check-ui.mjs: every rung is shown, none skipped
      el.ladder.dataset.key = String(key);   // for tools/check-ui.mjs: rungs on screen belong to this step
      if (last) round.helped = true;
      note('stuck', { rung: ladder.rung, of: rungs.length });
      const p = document.createElement('p');
      p.className = 'rung';
      // plain English: maths words in the question and the help are explained the first time
      round.glossed = round.glossed || new Set();
      const asked = el.rungs.children.length ? '' :
        plain(el.prompt.innerHTML + ' ' + el.question.innerHTML + ' ' + el.given.innerHTML);
      p.innerHTML = gloss(r.say, round.glossed, asked);
      el.rungs.appendChild(p);
      if (r.pulse) {
        const card = el.stage.closest('.card');   // the question, the given values and the stage
        // a pulse function may return one element, an array or a NodeList
        const got = typeof r.pulse === 'function' ? r.pulse(card) : card.querySelectorAll(r.pulse);
        const targets = !got ? [] : got instanceof Element ? [got] : [...got];
        targets.forEach((t) => { t.classList.remove('pulse'); void t.getBoundingClientRect(); t.classList.add('pulse'); });
      }
      el.stuck.textContent = last ? 'No more help' : 'More help';
      el.stuck.disabled = last;
      try { p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* old browsers */ }
    });

    // A new step (a new key) clears the old rungs and gives the button back at once. Without this a
    // ladder used up on step 1 leaves "No more help" greyed out over step 2.
    const syncLadder = () => {
      if (answered || ladder.key === null || typeof round.stuck !== 'function') return;
      if (rungsNow().key === ladder.key) return;
      ladder = { key: null, rung: 0 };
      el.rungs.innerHTML = '';
      el.stage.closest('.card').querySelectorAll('.pulse').forEach((t) => t.classList.remove('pulse'));
      el.stuck.disabled = false;
      el.stuck.textContent = 'Stuck?';
    };
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncLadder).observe(el.stage, { childList: true, subtree: true, characterData: true });
    }

    paintScores();
    newRound();
  }

  /* ---------------- reusable answer UIs ---------------- */

  /** Free-text answer judged by `check`. Enter submits. */
  function textAnswer(stage, submit, { check, placeholder = 'your answer' }) {
    const row = document.createElement('div');
    row.className = 'answer-row';
    row.innerHTML = `
      <input type="text" placeholder="${placeholder}" autocomplete="off"
             autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="button">Check</button>
    `;

    const input = row.querySelector('input');
    const btn = row.querySelector('button');

    const go = () => {
      const raw = input.value.trim();
      if (!raw) return;
      input.disabled = true;
      btn.disabled = true;
      submit(check(raw));
    };

    btn.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });

    stage.appendChild(row);
    input.focus();
  }

  /**
   * Multiple choice where a wrong pick is not the end of the round: that option turns red,
   * the reason it is wrong is named, the trap is logged, and she picks again.
   *   options: [{ html, ok, why, trap }]   (caller shuffles)
   *   onDone(misses, box) when the right one is picked
   */
  function choice(host, { title, options, onDone, onMiss, cont = true, contLabel = 'Continue →' }) {
    const box = document.createElement('div');
    box.className = 'predict';
    box.innerHTML = (title ? '<b>' + title + '</b>' : '') +
      '<div class="options"></div><p class="why-line" aria-live="polite"> </p>';
    const holder = box.querySelector('.options');
    const why = box.querySelector('.why-line');
    let misses = 0;
    let settled = false;

    const buttons = options.map((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'option';
      // one wrapper: whatever display the button gets, its contents flow as normal text
      b.innerHTML = '<span class="opt-body">' + opt.html + '</span>';
      b.addEventListener('click', () => {
        if (settled) return;
        if (opt.ok) {
          settled = true;
          b.classList.add('hit');
          buttons.forEach((x) => { x.disabled = true; });
          why.className = 'why-line good';
          why.innerHTML = opt.why || opt.because || 'Yes.';
          if (!cont) { setTimeout(() => onDone(misses, box), 380); return; }
          // never move on by itself: the reason it is right is the lesson, so it stays until read
          const row = document.createElement('div');
          row.className = 'answer-row';
          const go = document.createElement('button');
          go.type = 'button';
          go.className = 'continue';
          go.textContent = contLabel;
          go.addEventListener('click', () => { go.disabled = true; row.remove(); onDone(misses, box); });
          row.appendChild(go);
          box.appendChild(row);
          go.focus({ preventScroll: true });
        } else {
          misses += 1;
          b.classList.add('miss');
          b.disabled = true;
          why.className = 'why-line bad';
          why.innerHTML = opt.why || 'Not that one. Look again.';
          if (opt.trap) note('trap', { trap: opt.trap });
          if (onMiss) onMiss(opt, misses);
        }
      });
      holder.appendChild(b);
      return b;
    });

    host.appendChild(box);
    return {
      box,
      /** Reveal the right answer (the "stuck" button). */
      reveal() {
        const i = options.findIndex((o) => o.ok);
        if (i >= 0 && !settled) { misses += 1; buttons[i].click(); }
      },
    };
  }

  /**
   * Typed answers with an on-screen keypad. On a phone the system keyboard covers half the
   * screen and hides the minus sign behind a mode switch — a sign-error machine. The keypad
   * puts − and / one tap away and keeps the question visible. A real keyboard still works.
   *
   *   fields: [{ key, label, unit, long }]
   *   keys:   extra keys, e.g. ['x', 'y', '(', ')', '=', '+']
   *   onSubmit(values) -> { ok, why, wrong: [keys], right: [keys] } — return nothing to ignore
   */
  function fields(host, { fields: list, keys = [], submitLabel = 'Check', onSubmit }) {
    const box = document.createElement('div');
    box.className = 'answer-box';
    box.innerHTML = '<div class="fields"></div><div class="keypad"></div>' +
      '<div class="answer-row"><button type="button" data-go>' + submitLabel + '</button></div>' +
      '<p class="why-line" aria-live="polite"> </p>';
    const fieldsEl = box.querySelector('.fields');
    const pad = box.querySelector('.keypad');
    const go = box.querySelector('[data-go]');
    const why = box.querySelector('.why-line');
    const inputs = {};
    let target = null;

    const focus = (inp) => {
      target = inp;
      Object.values(inputs).forEach((i) => i.classList.toggle('on', i === inp));
    };

    for (const f of list) {
      const row = document.createElement('div');
      row.className = 'field';
      const id = 'f' + Math.random().toString(36).slice(2, 8);
      row.innerHTML = '<label for="' + id + '"' + (f.long ? ' class="long"' : '') + '>' + f.label + '</label>' +
        '<input type="text" id="' + id + '" inputmode="none" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' +
        (f.unit ? '<span class="unit">' + f.unit + '</span>' : '');
      const inp = row.querySelector('input');
      inp.addEventListener('focus', () => focus(inp));
      inp.addEventListener('pointerdown', () => focus(inp));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitNow(); } });
      inp.addEventListener('input', () => { inp.classList.remove('wrong'); why.innerHTML = ' '; });
      inputs[f.key] = inp;
      fieldsEl.appendChild(row);
    }

    // a number pad for numbers; letters and brackets only when an equation is being written
    const letters = keys.filter((k) => /^[a-z]$/.test(k));
    const BASE = ['7', '8', '9', '−', '+', '⌫', '4', '5', '6', '=', '(', ')', '1', '2', '3', '0', '.', '/'];
    // other extra keys (², ×) sit after the letters
    const more = keys.filter((k) => !/^[a-z]$/.test(k) && !BASE.includes(k));
    const KEYS = letters.length
      ? [...BASE, ...letters, ...more]
      : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '−', '/', '.', '⌫'];
    // numbers: two slim rows, so the question stays on screen above the keys
    pad.style.gridTemplateColumns = 'repeat(' + (letters.length ? 6 : 7) + ', 1fr)';
    for (const k of KEYS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = k;
      if (/^[a-z]$/.test(k)) b.className = 'k-var';
      if (k === '⌫') b.className = 'k-del';
      b.setAttribute('aria-label', k === '⌫' ? 'delete' : k === '−' ? 'minus' : k);
      b.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the input focused
      b.addEventListener('click', () => press(k));
      pad.appendChild(b);
    }

    function press(k) {
      const inp = target || Object.values(inputs)[0];
      if (!inp || inp.disabled) return;
      if (k === '⌫') inp.value = inp.value.slice(0, -1);
      else inp.value += k;
      inp.classList.remove('wrong');
      why.innerHTML = ' ';                                // an old complaint must not sit under a new answer
      focus(inp);
    }

    function submitNow() {
      const values = {};
      for (const [k, inp] of Object.entries(inputs)) values[k] = inp.value.trim();
      const res = onSubmit(values);
      if (!res) return;
      for (const [k, inp] of Object.entries(inputs)) {
        inp.classList.toggle('wrong', !!(res.wrong && res.wrong.includes(k)));
        inp.classList.toggle('right', !!(res.right && res.right.includes(k)));
      }
      why.className = 'why-line ' + (res.ok ? 'good' : 'bad');
      why.innerHTML = res.why || ' ';
      if (res.ok || res.lock) {
        Object.values(inputs).forEach((i) => { i.disabled = true; });
        go.disabled = true;
        pad.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        pad.hidden = true;
        if (typeof res.next === 'function') {
          const row = document.createElement('div');
          row.className = 'answer-row';
          const c = document.createElement('button');
          c.type = 'button';
          c.className = 'continue';
          c.textContent = 'Continue →';
          c.addEventListener('click', () => { c.disabled = true; row.remove(); res.next(); });
          row.appendChild(c);
          box.appendChild(row);
        }
      }
    }

    go.addEventListener('click', submitNow);
    host.appendChild(box);
    focus(Object.values(inputs)[0]);
    return { box, inputs, why };
  }

  /**
   * A worked example, one step at a time: each step shows the line and WHY it is allowed,
   * and the next appears only when she asks for it. Studying worked examples before
   * solving is one of the best-supported effects in maths learning (g ≈ 0.48); revealing
   * them a step at a time keeps it from being a wall of text.
   *   steps: [{ html, because }]
   */
  function worked(host, { title, steps, onDone, tryLabel = 'Now you try one →', tryLevel = 1 }) {
    const box = document.createElement('div');
    box.className = 'worked';
    box.innerHTML = (title ? '<b class="worked-title">' + title + '</b>' : '') + '<ol class="worked-steps"></ol>' +
      '<div class="answer-row"><button type="button" data-more>Show the next step</button></div>';
    const list = box.querySelector('ol');
    const more = box.querySelector('[data-more]');
    let at = 0;
    function show() {
      const st = steps[at++];
      const li = document.createElement('li');
      li.innerHTML = '<div class="w-line">' + st.html + '</div>' + (st.because ? '<div class="w-why">' + st.because + '</div>' : '');
      list.appendChild(li);
      if (at >= steps.length) {
        more.textContent = tryLabel;
        more.onclick = () => { if (onDone) onDone(); goto(tryLevel); };
      }
    }
    more.onclick = show;
    host.appendChild(box);
    show();
    return box;
  }

  /* ---------------- app registry ----------------
     Each app registers itself instead of starting on load, so the same source can run
     as a standalone page or as one view inside the bundled single-file build. */

  const apps = new Map();

  /* ---------------- maths words in plain English ----------------
     WRITING.md rule 3, and Falk 2026-12-05: hints are plain English and explain the maths
     words used in the question. The first time a word below shows up in a round's help, its
     meaning follows in brackets; a word from the question that the help does not use gets a
     line of its own under the first rung. Longer words first, so "like terms" beats "term". */
  const GLOSSARY = [
    ['highest common factor', 'the biggest thing that divides exactly into both'],
    ['like terms', 'terms with the same letters and the same powers'],
    ['y-intercept', 'where the line crosses the y-axis, the up-and-down line'],
    ['x-intercept', 'where the line crosses the x-axis, the left-to-right line'],
    ['intercept', 'where a line crosses an axis'],
    ['gradient', 'how steep a line is: how far it goes up for each 1 across'],
    ['perpendicular', 'meeting at a right angle, like the corner of a square'],
    ['parallel', 'going the same way, so they never meet'],
    ['midpoint', 'the point exactly halfway between two points'],
    ['collinear', 'all on one straight line'],
    ['origin', 'the point (0, 0), where the axes cross'],
    ['hypotenuse', 'the longest side, across from the right angle'],
    ['isosceles', 'with two sides the same length'],
    ['equilateral', 'with all three sides the same length'],
    ['Pythagoras', 'in a right-angled triangle, the two short sides squared and added make the long side squared'],
    ['surd', 'a square root left as √, like √5'],
    ['coefficient', 'the number in front of a letter'],
    ['constant', 'a number on its own, with no letter'],
    ['expression', 'letters and numbers with no = sign'],
    ['equation', 'two sides with = between them'],
    ['formula', 'a rule that links letters, like A = lw'],
    ['subject', 'the letter on its own on one side of the ='],
    ['substitute', 'swap a letter for its number'],
    ['substitution', 'swapping a letter for what it equals'],
    ['elimination', 'adding or taking away the equations so one letter disappears'],
    ['rearrange', 'move things around so a different letter is on its own'],
    ['simplify', 'write it in a shorter way'],
    ['factorise', 'take out what every term shares and put the rest in a bracket'],
    ['HCF', 'highest common factor: the biggest thing that divides exactly into both'],
    ['factor', 'something that divides in exactly'],
    ['term', 'one part of a sum, like 3x in 3x + 5'],
    ['power', 'the small raised number: x² means x × x'],
    ['reciprocal', 'the fraction turned upside down'],
    ['numerator', 'the top of a fraction'],
    ['denominator', 'the bottom of a fraction'],
    ['product', 'the answer to a multiply'],
    ['quotient', 'the answer to a divide'],
  ].map(([word, meaning]) => ({
    word, meaning,
    re: new RegExp('(^|[^A-Za-z-])(' + word.replace(/-/g, '\\-') + ')(s?)(?![A-Za-z-])', 'i'),
    // already explained where it stands: "gradient (how steep…" or "Gradient: how steep…"
    said: new RegExp(word.replace(/-/g, '\\-') + 's?\\s*[(:]', 'i'),
  }));
  const plain = (html) => String(html).replace(/<[^>]*>/g, ' ');

  /**
   * gloss(html, done, asked) → html with "(meaning)" after the first use of each glossary word
   * not yet in `done` (a Set it fills). Words found in `asked` (the question's text) that the
   * html does not use are explained on a line of their own. Never touches text inside tags.
   */
  function gloss(html, done = new Set(), asked = '') {
    const parts = String(html).split(/(<[^>]*>)/);
    const claimed = [];   // [start, end] ranges of text already matched by a longer word
    for (const g of GLOSSARY) {
      if (done.has(g.word)) continue;
      if (g.said.test(plain(html)) || g.said.test(asked)) { done.add(g.word); continue; }
      for (let i = 0; i < parts.length; i += 2) {
        const m = g.re.exec(parts[i]);
        if (!m) continue;
        const at = m.index + m[1].length, end = at + m[2].length + m[3].length;
        if (claimed.some(([pi, a, b]) => pi === i && at < b && end > a)) continue;
        parts[i] = parts[i].slice(0, end) + ' (' + g.meaning + ')' + parts[i].slice(end);
        claimed.push([i, at, end + g.meaning.length + 3]);
        done.add(g.word);
        break;
      }
    }
    let out = parts.join('');
    const extra = GLOSSARY.filter((g) => !done.has(g.word) && g.re.test(asked));
    for (const g of extra) {
      // a shorter word inside a longer one already explained ("term" in "like terms") is covered
      if (GLOSSARY.some((h) => h !== g && done.has(h.word) && h.word.includes(g.word))) { done.add(g.word); continue; }
      out += '<span class="gloss"><b>' + g.word + '</b> means ' + g.meaning + '.</span>';
      done.add(g.word);
    }
    return out;
  }

  /* ---------------- stages: how much help a level still gives ----------------
     Five clean rights move a level from 1 · Step by step to 2 · Less help, ten to 3 · Like
     the test. Clean = right first time without the last Stuck? rung. A miss takes one right
     back but never below the start of the stage she is in; three misses in a row on a level
     move it back one stage, so the pictures and steps return when she needs them. */
  const STAGE_AT = [0, 5, 10];
  const STAGE_NAMES = { 1: 'Step by step', 2: 'Less help', 3: 'Like the test' };
  const stageFor = (rights) => (rights < STAGE_AT[1] ? 1 : rights < STAGE_AT[2] ? 2 : 3);

  /** Pure step of the stage rule: { rights, missRun } after one round. Exported for the checker. */
  function stageStep(state, outcome) {
    let { rights = 0, missRun = 0 } = state;
    const floor = STAGE_AT[stageFor(rights) - 1];
    if (outcome === 'clean') { rights += 1; missRun = 0; }
    else if (outcome === 'helped') { missRun = 0; }
    else {
      missRun += 1;
      rights = Math.max(floor, rights - 1);
      if (missRun >= 3) { rights = STAGE_AT[Math.max(0, stageFor(rights) - 2)]; missRun = 0; }
    }
    return { rights, missRun };
  }

  /**
   * stages(appKey) → { of(level), level(name, fn, opts) } for an app with stage-faded levels.
   * level(name, fn) wraps fn(stage) into a level: round.progress feeds the pips on the card,
   * the outcome is recorded, and a stage change is said once, after the answer.
   * ?stage=N pins every level (phone tryouts, tools/check-ui.mjs); the Daily Mix asks plain.
   */
  function stages(appKey) {
    const KEY = appKey + '-stages';
    const pinned = Number(new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('stage')) || 0;
    const stateOf = (lv) => {
      const v = store.read(KEY)[lv];
      return typeof v === 'number' ? { rights: v, missRun: 0 } : v || { rights: 0, missRun: 0 };
    };
    const of = (lv) => pinned || stageFor(stateOf(lv).rights);
    function level(name, fn, { onSubmit } = {}) {
      return {
        name,
        make(opts = {}) {
          const stg = opts.plain ? 3 : of(name);
          const round = fn(stg, opts);
          if (!opts.plain) round.progress = { stage: stg, rights: stateOf(name).rights, pinned: !!pinned };
          const mount = round.mount;
          round.mount = (host, submit) => mount(host, (ok, pts, why) => {
            if (!opts.plain && !pinned) {
              const before = stateOf(name);
              const outcome = !ok ? 'miss' : round.helped || round.firstTry === false ? 'helped' : 'clean';
              const after = stageStep(before, outcome);
              const all = store.read(KEY);
              all[name] = after;
              store.write(KEY, all);
              const s0 = stageFor(before.rights), s1 = stageFor(after.rights);
              if (s1 > s0) round.after = '⬆️ Level up: <b>' + STAGE_NAMES[s1] + '</b>. ' + (s1 === 3 ? 'Now it looks like the test.' : 'Less help from now on.');
              else if (s1 < s0) round.after = 'More help for a while: <b>' + STAGE_NAMES[s1] + '</b>. The pictures and steps are back.';
            }
            submit(ok, pts, onSubmit ? onSubmit(ok, why) : why);
          });
          return round;
        },
      };
    }
    return { of, level, pinned, NAMES: STAGE_NAMES };
  }

  /** The line at the top of the card: stage name and pips to the next stage. */
  function progressHTML({ stage, rights, pinned }) {
    const name = '<b>' + stage + ' · ' + STAGE_NAMES[stage] + '</b>';
    if (pinned || stage === 3) return name;
    const from = STAGE_AT[stage - 1], to = STAGE_AT[stage];
    const done = Math.max(0, Math.min(to - from, rights - from));
    const pips = '<span class="pips" aria-hidden="true">' + '●'.repeat(done) + '○'.repeat(to - from - done) + '</span>';
    return name + ' ' + pips + ' <span class="pips-text">' + (to - from - done) + ' more right → ' + STAGE_NAMES[stage + 1] + '</span>';
  }

  /** def: { emoji, title, tagline, blurb, build() -> levels[] } */
  const app = (key, def) => { apps.set(key, def); };

  const listApps = () => [...apps.entries()].map(([key, def]) => ({ key, ...def }));

  // the levels that are practice: not Mixed (it already mixes), not the extras, and never a
  // worked example — it has nothing to answer, so a session would count it as right first time
  const NOT_PRACTICE = /^(Mixed|🌶|✍️|📖|📋|Which kind\?|Match the story)/;
  const practice = (levels) => levels.filter((lv) => !NOT_PRACTICE.test(lv.name));

  function run(key, mount) {
    const def = apps.get(key);
    if (!def) throw new Error('unknown app: ' + key);
    createGame({ key, mount: mount || '#game', levels: def.build(), ownHints: def.ownHints });
  }

  return {
    rnd, rndNonZero, pick, sample, shuffle,
    parseTerm, signature, canon, sameExpression, splitTerms,
    formatTerm, formatSum, mathHTML, sup,
    createGame, textAnswer, choice, fields, worked,
    goto: (x) => goto(x),
    app, run, listApps, practice, stages, stageStep, gloss,
    note, readLog, store,
  };
})();
