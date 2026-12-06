/**
 * Play every app in a real (headless) Chrome at iPhone size and look for breakage.
 *
 *   node tools/check-ui.mjs [rounds-per-level] [app ...] [--shots DIR] [--seed N] [--query '?stage=2'] [--repeats]
 *
 * The node checkers prove the maths. They cannot see a button that is off-screen, a page
 * that scrolls sideways on a phone, or a click handler that throws. This drives the pages
 * the way a restless kid would — tapping options, keys, grid squares, "Next" — at
 * 390×844 with touch and a mobile viewport, and fails on:
 *
 *   - any uncaught exception or console error
 *   - horizontal page scroll (the page wider than the phone)
 *   - a visible tap target under 44 px tall
 *   - a level that never reaches "Next question" (a round she cannot finish)
 *   - with --repeats only: the same sentence of 20+ characters shown twice on the finished screen (after a miss the
 *     field, "The answer is" and "How it works" must not all say it). Opt-in: Point Lab levels 1, 3 and 6 still repeat.
 *   - a grid label (point name, step label, line name) within 12 px of a tick number, an axis
 *     letter or another dot, or overlapping another label (box geometry, measured on screen)
 *   - her answer on the picture (Grid.mark): a wrong answer that leaves no "yours" mark on a visible grid;
 *     a stage-3 grid (hidden while she thinks) that is still hidden after the answer, or has no mark on it;
 *     a sticky picture (.pic-sticky) taller than 45% of the screen, or one that covers the option or field
 *     she scrolls to
 *
 * Every page gets a seeded Math.random, so the questions and the taps come from the seed.
 * The seed is printed; rerun with --seed N to replay a red run. Timer races can still differ.
 *
 * No dependencies: it speaks the Chrome DevTools Protocol over Node's built-in WebSocket.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null;
// --base https://…/mathlab/ tests the DEPLOYED site instead of the local files
const darkAt = args.indexOf('--dark');
const dark = darkAt >= 0 && args.splice(darkAt, 1);
const seedAt = args.indexOf('--seed');
const SEED = seedAt >= 0 ? Number(args.splice(seedAt, 2)[1]) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
// --query '?stage=3' is added to every page URL (Point Lab pins a stage with it)
const queryAt = args.indexOf('--query');
const query = queryAt >= 0 ? args.splice(queryAt, 2)[1] : '';
const repeatsAt = args.indexOf('--repeats');
const REPEATS = repeatsAt >= 0 && args.splice(repeatsAt, 1);
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args.splice(baseAt, 2)[1].replace(/\/?$/, '/') : null;
const ROUNDS = Number(args.find((a) => /^\d+$/.test(a)) || 6);
const only = args.filter((a) => !/^\d+$/.test(a));

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'mathlab-ui-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--allow-file-access-from-files', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(150);
  }
  throw new Error('Chrome did not start');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  } else if (msg.method) listeners.forEach((fn) => fn(msg));
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

const errors = [];
listeners.push((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    errors.push((d.exception && d.exception.description) || d.text);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description).join(' '));
  }
});

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
// mulberry32, mixed with the page path so each app draws its own stream from the one seed
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  let a = ${SEED};
  for (const ch of location.pathname) a = Math.imul(a ^ ch.charCodeAt(0), 2654435761) >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();` });
console.log(`seed ${SEED}`);
if (dark) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

async function load(url) {
  const done = new Promise((r) => {
    const fn = (msg) => { if (msg.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } };
    listeners.push(fn);
  });
  await send('Page.navigate', { url });
  await done;
  await sleep(120);
}

const evaluate = async (fn, ...a) => {
  const res = await send('Runtime.evaluate', {
    expression: `(${fn})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true,
  });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
};

/* ---- runs inside the page ---- */
function playLevel(levelIndex, rounds, keepLast, repeats) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]');
  };
  // Every label on every visible grid against the tick numbers, axis letters and dots. Boxes are read
  // from the page (getBoundingClientRect), the 12 px gap is in grid units, so it scales with the phone.
  const CLEAR = 12;
  const clashes = () => {
    const found = [];
    // a dot still popping in, or a label still fading, is not where it will rest: finish them first
    document.getAnimations().forEach((an) => { try { an.finish(); } catch { an.pause(); an.currentTime = 0; } });   // endless pulses rest at their first frame
    for (const svg of document.querySelectorAll('svg.grid-svg')) {
      const sr = svg.getBoundingClientRect();
      if (!sr.width || !visible(svg)) continue;
      const k = sr.width / svg.viewBox.baseVal.width;
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      const gap = (a, b) => Math.hypot(Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0), Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0)) / k;
      const fixed = [...svg.querySelectorAll('.g-tick, .g-name')].filter((e) => e.textContent.trim()).map((e) => ({ what: 'tick ' + e.textContent, b: box(e) }));
      const dots = [...svg.querySelectorAll('.g-pt circle')].map((c) => ({ c, what: 'dot', b: box(c) }));
      const labels = [...svg.querySelectorAll('text.g-label, text.g-text')].filter((t) => t.textContent.trim() && getComputedStyle(t).opacity !== '0');
      // the strokes of her answer and the right one, in screen pixels, sampled every few pixels
      const strokes = [];
      for (const l of svg.querySelectorAll('[data-mark] line')) {
        const m = l.getScreenCTM(), p = (x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
        const a = p(+l.getAttribute('x1'), +l.getAttribute('y1')), b = p(+l.getAttribute('x2'), +l.getAttribute('y2'));
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
        for (let i = 0; i <= n; i++) strokes.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, w: 0, h: 0, line: l });
      }
      labels.forEach((t, i) => {
        const b = box(t);
        if (!b.w) return;
        const own = t.parentNode.classList.contains('g-pt') ? t.parentNode.querySelector('circle') : null;
        for (const o of fixed.concat(dots.filter((d) => d.c !== own))) {
          const g = gap(b, o.b);
          if (g < CLEAR - 0.5) found.push('"' + t.textContent.slice(0, 18) + '" ' + Math.round(g) + 'px from ' + o.what);
        }
        const mine = t.closest('[data-mark]');
        for (const u of labels.slice(i + 1)) {
          if (!u.textContent.trim()) continue;
          const g = gap(b, box(u));
          // her answer and the right one are read side by side: their words keep 5 px apart, not just off each other
          if (g < ((mine || u.closest('[data-mark]')) ? 5 : 0.5)) found.push('"' + t.textContent.slice(0, 18) + '" ' + (g < 0.5 ? 'overlaps' : 'touches (' + Math.round(g) + 'px)') + ' "' + u.textContent.slice(0, 18) + '"');
        }
        // and a word of the pair sits beside a line, never on one (hers or the right one's)
        if (mine) {
          const onLine = strokes.find((s) => gap(b, s) < 3);
          if (onLine) found.push('"' + t.textContent.slice(0, 18) + '" sits on a ' + (onLine.line.closest('[data-mark]').dataset.mark) + ' line');
        }
      });
    }
    return found;
  };
  return (async () => {
    const levels = [...document.querySelectorAll('.levels button')];
    if (levels[levelIndex]) levels[levelIndex].click();
    await sleep(60);
    const out = { finished: 0, actions: 0, small: [], wide: [], stuck: 0, early: 0, short: 0, ladder: [], labels: [], repeats: [], later: 0, marks: [], sticky: [], noYours: 0, noPicture: 0 };
    // Her answer drawn on the picture. A miss is read from the page (a struck-out option, a red line under a tapped grid,
    // a typed field marked wrong), never from the marks, so a picture that forgets to draw her answer shows up here.
    const stageEl = () => document.querySelector('[data-stage]');
    // apps that draw her answer on the picture (Grid.mark). An app joins this list when it is wired; the others are not asked yet.
    const DRAWS = ['point-lab', 'turn-it', 'rule-finder', 'line-writer', 'line-lab', 'crossing'].some((a) => location.pathname.endsWith('/' + a + '.html'));
    // Line Lab and Crossing: every miss in a round must show as a "yours" mark at some point, even when the picture only comes after the answer
    const MINE = ['line-lab', 'crossing'].some((a) => location.pathname.endsWith('/' + a + '.html'));
    const typedDrawable = (v) => /^-?\d+(\/\d+)?$/.test(v) && Math.abs(eval(v)) <= 6;
    const missSig = () => {
      const st = stageEl();
      const typed = [...st.querySelectorAll('input.wrong')].filter((i) => !/^Type a number/.test((i.closest('.answer-box').querySelector('.why-line') || {}).textContent || ''));
      return { sig: st.querySelectorAll('.option.miss').length + '|' + [...st.querySelectorAll(':scope > .why-line.bad')].map((e) => e.textContent).join('~') + '|' + typed.map((i) => i.value).join(','),
        any: !!(st.querySelector('.option.miss') || st.querySelector(':scope > .why-line.bad') || typed.length), typed: typed.map((i) => i.value) };
    };
    let lastSig = '', sawCovered = false, undrawn = false, sawMiss = false, sawYours = false, lastBad = '';
    // Rules for a ladder that declares its answers (round.stuck → { ans }): a rung is at most 25 words,
    // and rungs 1 and 2 do not say the answer. Written apart from the apps' own `leaks` on purpose:
    // two derivations that disagree are the point.
    const flat = (t) => String(t).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[−–]/g, '-')
      .replace(/\s+/g, ' ').replace(/\s*([(,)])\s*/g, '$1').toLowerCase().trim();
    const checkRung = (k) => {
      const box = document.querySelector('[data-ladder]');
      const ans = box.dataset.ans ? JSON.parse(box.dataset.ans) : null;
      if (!ans) return;   // only ladders that declare their answers opt in
      const rung = document.querySelectorAll('[data-rungs] .rung')[k - 1];
      const raw = rung.dataset.say || '';
      const words = raw.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').split(/\s+/).filter(Boolean).length;
      if (words > 25) out.ladder.push('rung ' + k + ' has ' + words + ' words: ' + flat(raw).slice(0, 50));
      if (Number(box.dataset.of) !== 3) out.ladder.push('ladder has ' + box.dataset.of + ' rungs, not 3');
      if (k < Number(box.dataset.of)) {
        const text = flat(raw);
        for (const a of ans) {
          const t = flat(a);
          if (!t) continue;
          const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const pre = /^[a-z0-9]/.test(t) ? '(?<![a-z0-9./-])' : '', post = /[a-z0-9]$/.test(t) ? '(?![a-z0-9/]|\\.\\d)' : '';
          if (new RegExp(pre + esc + post).test(text)) out.ladder.push('rung ' + k + ' gives away "' + a + '": ' + text.slice(0, 50));
        }
      }
    };
    for (let r = 0; r < rounds; r++) {
      let finished = false;
      lastSig = ''; sawCovered = false; undrawn = false; sawMiss = false; sawYours = false; lastBad = '';
      // before any answer, "Next" must not be on screen — or she can skip the question
      const nx = document.querySelector('[data-next]');
      if (nx && nx.hidden && nx.getBoundingClientRect().height > 0) out.early++;
      // the in-card Stuck? ladder: every tap adds one rung with words in it, then it stops
      const stuckBtn = document.querySelector('[data-ladder]:not([hidden]) [data-stuck]');
      if (stuckBtn) {
        for (let k = 1; k <= 4 && !stuckBtn.disabled; k++) {
          stuckBtn.click();
          const rungs = [...document.querySelectorAll('[data-rungs] .rung')];
          if (rungs.length !== k) { out.ladder.push('tap ' + k + ' gave ' + rungs.length + ' rungs'); break; }
          if ((rungs[k - 1].textContent || '').trim().length < 4) { out.ladder.push('rung ' + k + ' empty'); break; }
          checkRung(k);
        }
        if (!stuckBtn.disabled) out.ladder.push('no last rung');
        const of = Number(document.querySelector('[data-ladder]').dataset.of);
        const shown = document.querySelectorAll('[data-rungs] .rung').length;
        if (of && shown !== of) out.ladder.push(shown + ' of ' + of + ' rungs shown');
      }
      for (let a = 0; a < 320 && !finished; a++) {
        const svgNow = stageEl().querySelector('svg.grid-svg, .story-pic');   // Line Writer's story levels draw bars, not a grid
        if (svgNow && svgNow.closest('.g-covered')) sawCovered = true;
        const ms = missSig();
        // Line Lab / Crossing: each new red line under a tapped answer comes with a "yours" mark on the picture at that moment
        if (MINE) {
          const bad = [...stageEl().querySelectorAll('.why-line.bad')].map((e) => e.textContent.trim()).join('~');
          if (bad && bad !== lastBad && svgNow && !svgNow.closest('.g-covered') && !svgNow.querySelector('[data-mark="yours"]')) out.marks.push('a wrong tap left no "yours" mark on the picture: ' + bad.slice(0, 60));
          lastBad = bad;
        }
        if (ms.any || (MINE && stageEl().querySelector('.why-line.bad, .option.miss'))) sawMiss = true;
        if (stageEl().querySelector('svg.grid-svg [data-mark="yours"]')) sawYours = true;
        if (ms.sig !== lastSig) {
          lastSig = ms.sig;
          // a new miss: her answer must be on the picture now (unless it is a typed number the grid cannot show)
          if (DRAWS && ms.any && svgNow && !svgNow.closest('.g-covered') && !ms.typed.some((v) => !typedDrawable(v)) && !svgNow.querySelector('[data-mark="yours"]'))
            out.marks.push('a wrong answer left no "yours" mark on the picture');
          if (ms.typed.some((v) => !typedDrawable(v))) undrawn = true;
        }
        const next = document.querySelector('[data-next]');
        if (next && !next.hidden) {
          finished = true;
          // Line Lab / Crossing: a round that ended wrong still shows her answer on the picture as it ends (not only an earlier step's)
          if (MINE && !undrawn && !stageEl().querySelector('.worked') && document.querySelector('[data-feedback].bad') && !stageEl().querySelector('svg.grid-svg [data-mark="yours"]') && !stageEl().querySelector('.story-pic'))
            out.marks.push('the round ended wrong with no "yours" mark on the picture');
          // every stage: a miss at any point in the round was drawn on the picture at some point (a picture that only comes
          // after the answer must show it now)
          if (MINE && !stageEl().querySelector('.worked') && (sawMiss || document.querySelector('[data-feedback].bad')) && !undrawn && !sawYours && !stageEl().querySelector('.story-pic') && !document.querySelector('.chain, .compare')) out.marks.push('a wrong answer in this round was never drawn on the picture');
          // stage 3: the picture was hidden while she thought; it must be there now, with the answer on it
          if (sawCovered && DRAWS) {
            const shown = stageEl().querySelector('svg.grid-svg, .story-pic');
            if (!shown || shown.closest('.g-covered') || !visible(shown)) out.marks.push('the stage-3 picture is still hidden after the answer');
            else {
              if (!shown.querySelector('[data-mark="right"]')) out.marks.push('the stage-3 picture shows no right answer after the answer');
              if (document.querySelector('[data-feedback].bad') && !undrawn && !shown.querySelector('[data-mark="yours"]')) out.marks.push('the stage-3 picture shows no "yours" after a wrong answer');
            }
          }
          // answered: if the picture still follows her down the page it must not sit over her answer, an option or the feedback
          // (read where the page rests now, no scrolling first: this is what she sees when the round ends)
          // every stage: a picture that is still pinned (computed position sticky) once the round is over counts
          const still = [...document.querySelectorAll('.pic-sticky:not(.g-covered)')].find((p) => getComputedStyle(p).position === 'sticky') || null;
          if (still) {
            const sr = still.getBoundingClientRect();
            for (const el of stageEl().querySelectorAll('input, .option, .why-line, [data-feedback]')) {
              if (!visible(el) || still.contains(el)) continue;
              const er = el.getBoundingClientRect();
              if (er.top >= 0 && er.top < sr.bottom - 1 && er.bottom > sr.top + 1) { out.sticky.push('after the answer the picture covers ' + ((el.value || el.textContent || el.tagName).trim().slice(0, 16)) + ' (' + Math.round(er.top) + '<' + Math.round(sr.bottom) + ')'); break; }
            }
          }
          // once answered, the ladder goes: help is for the question, not the feedback
          if (document.querySelector('[data-ladder]:not([hidden])')) out.ladder.push('ladder still shown after the answer');
          // layout checks on the finished state, where the most is on screen
          if (document.documentElement.scrollWidth > window.innerWidth + 1) out.wide.push(document.documentElement.scrollWidth);
          // a drawn undo chain ends complete: as many undo steps as build steps (Make it the subject)
          const fwd = document.querySelector('.chain .c-fwd'), back = document.querySelector('.chain .c-back');
          if (fwd && back && back.querySelectorAll('.c-op').length !== fwd.querySelectorAll('.c-op').length) out.short++;
          out.labels.push(...clashes());
          // Make it the subject: a wrong answer is drawn (her answer beside the right one), and a typed answer
          // leaves the chain or the working on screen, with hers in it
          if (typeof Subject !== 'undefined') {
            const g = document.querySelector('#game');
            const missed = [...g.querySelectorAll('.predict')].some((b) => b.querySelector('.option.miss') && !/never be/.test(b.textContent)) || [...g.querySelectorAll('.answer-box .why-line.bad')].some((p) => /Test it/.test(p.textContent));
            if (missed && !g.querySelector('.c-yours, li.yours, .compare')) out.noYours++;
            const typed = g.querySelector('.answer-box');
            if (typed && !g.querySelector('.chain, ol.working')) out.noPicture++;
          }
          // what she can read, sentence by sentence: none may appear twice
          const seen = new Map();
          const sentences = repeats ? document.querySelector('#game').innerText.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 20) : [];
          for (const sent of sentences) seen.set(sent, (seen.get(sent) || 0) + 1);
          for (const [sent, n] of seen) if (n > 1) out.repeats.push(n + '× "' + sent.slice(0, 40) + '"');
          for (const b of document.querySelectorAll('#game button, #game input')) {
            if (!visible(b)) continue;
            const h = b.getBoundingClientRect().height;
            if (h < 43.5) out.small.push((b.textContent || b.tagName).trim().slice(0, 24) + ' ' + Math.round(h) + 'px');
          }
          if (!(keepLast && r === rounds - 1)) next.click();   // leave the last finished round on screen for a screenshot
          await sleep(30);
          break;
        }
        // rungs on screen belong to the step she is on: a multi-step round that moves on clears them
        // (MutationObserver runs as a microtask, so a sleep(0) above has let it fire)
        const shownKey = document.querySelector('[data-ladder]').dataset.key;
        if (typeof MathLab !== "undefined" && MathLab._stuckKey && document.querySelector('[data-rungs] .rung') && shownKey !== MathLab._stuckKey())
          out.ladder.push('old step\'s rungs still shown on the next step');
        if (a % 6 === 0) out.labels.push(...clashes());   // pictures change after each answer in a chain
        // the sticky picture: at most 45% of the screen, and never over the field or option she moves to
        const stick = document.querySelector('.pic-sticky:not(.g-covered)');
        if (stick && a % 5 === 0) {
          const sh = stick.getBoundingClientRect().height;
          if (sh > window.innerHeight * 0.45 + 1) out.sticky.push('picture is ' + Math.round(sh) + 'px, more than 45% of ' + window.innerHeight);
          window.scrollTo(0, document.documentElement.scrollHeight);   // far down, so everything she goes to is scrolled in from above
          for (const el of stageEl().querySelectorAll('button:not([disabled]), input:not([disabled])')) {
            if (!visible(el) || stick.contains(el)) continue;
            el.scrollIntoView({ block: 'nearest' });
            const er = el.getBoundingClientRect(), sr = stick.getBoundingClientRect();
            if (er.top < sr.bottom - 1 && er.bottom > sr.top + 1) { out.sticky.push('picture covers ' + (el.textContent || el.tagName).trim().slice(0, 16) + ' (' + Math.round(er.top) + '<' + Math.round(sr.bottom) + ')'); break; }
          }
        }
        const stage = document.querySelector('[data-stage]');
        const buttons = [...stage.querySelectorAll('button')].filter((b) => !b.disabled && visible(b));
        const svg = stage.querySelector('svg.grid-svg.tappable');
        const inputs = [...stage.querySelectorAll('input')].filter((i) => !i.disabled && visible(i));
        const roll = Math.random();
        out.actions++;
        // a later step of a multi-step round has a ladder of its own: when the card shows no rungs
        // (a new step, or none asked yet), ask for all of them now and then and check each one
        const help = document.querySelector('[data-ladder]:not([hidden]) [data-stuck]');
        if (help && !help.disabled && !document.querySelector('[data-rungs] .rung') && Math.random() < 0.5) {
          for (let k = 1; k <= 4 && !help.disabled; k++) {
            help.click();
            const n = document.querySelectorAll('[data-rungs] .rung').length;
            if (n !== k) { out.ladder.push('later step: tap ' + k + ' gave ' + n + ' rungs'); break; }
            const last = document.querySelectorAll('[data-rungs] .rung')[n - 1];
            if ((last.textContent || '').trim().length < 8) { out.ladder.push('later step: rung ' + k + ' empty'); break; }
            checkRung(n);
          }
          if (!help.disabled) out.ladder.push('later step: no last rung');
          out.later++;
        }
        if (svg && roll < 0.45) {
          const rect = svg.getBoundingClientRect();
          const x = rect.left + Math.random() * rect.width, y = rect.top + Math.random() * rect.height;
          const opts = { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', isPrimary: true };
          svg.dispatchEvent(new PointerEvent('pointerdown', opts));
          svg.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: x + 3 }));
          svg.dispatchEvent(new PointerEvent('pointerup', opts));
        } else if (inputs.length && roll < 0.75) {
          // type a plausible answer straight into the field, then press its Check
          const inp = inputs[Math.floor(Math.random() * inputs.length)];
          const pool = ['3', '-2', '1/2', '0', '12', '-5', 'x+y=5', '2x-y=3', '7', '4', '1.5'];
          inp.value = pool[Math.floor(Math.random() * pool.length)];
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          const go = inp.closest('.answer-box')?.querySelector('[data-go]');
          if (go && !go.disabled && Math.random() < 0.6) go.click();
        } else if (buttons.length) {
          buttons[Math.floor(Math.random() * buttons.length)].click();
        }
        await sleep(Math.random() < 0.2 ? 420 : 15);   // let the 380ms option animations land sometimes
      }
      if (finished) out.finished++; else out.stuck++;
    }
    return out;
  })();
}

// Levels with several steps per round: each step has its own ladder, and Stuck? must work again on step 2.
// If no later step could be asked in these levels, the ladder is stuck on its first step.
const MULTI_STEP = { crossing: ['① Step by step'], 'two-equations': ['① Substitution', '② Elimination'], 'story-solver': ['Count & value', 'Ages & numbers'] };

const appsDir = join(root, 'apps');
const files = readdirSync(appsDir).filter((f) => f.endsWith('.html'))
  .filter((f) => !only.length || only.some((o) => f.startsWith(o)));
if (shots) mkdirSync(shots, { recursive: true });

let failed = false;
for (const f of files) {
  const beforeLoad = errors.length;
  await load(base ? base + 'apps/' + f + '?nocache=' + Date.now() + query.replace(/^\?/, '&') : pathToFileURL(join(appsDir, f)).href + query);
  // an error while the page loads belongs to no level, so it is reported on its own line
  if (errors.length > beforeLoad) {
    failed = true;
    console.log(`✗ ${f.padEnd(22)} page load`);
    for (const e of [...new Set(errors.slice(beforeLoad))].slice(0, 5)) console.log('     ' + String(e).split('\n').slice(0, 3).join(' / '));
  }
  const nLevels = await evaluate(() => document.querySelectorAll('.levels button').length);
  for (let i = 0; i < nLevels; i++) {
    const name = await evaluate((k) => document.querySelectorAll('.levels button')[k].textContent, i);
    if (shots) {
      await evaluate((k) => { document.querySelectorAll('.levels button')[k].click(); }, i);
      await sleep(80);
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(shots, f.replace('.html', '') + '-' + i + '.png'), Buffer.from(data, 'base64'));
    }
    const before = errors.length;
    const res = await evaluate(playLevel, i, ROUNDS, !!shots, !!REPEATS);
    if (shots) {
      await evaluate(() => { const b = document.querySelector('.bridge, .checks, .report, [data-feedback]'); if (b) b.scrollIntoView({ block: 'start' }); });
      await sleep(150);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(shots, f.replace('.html', '') + '-' + i + '-end.png'), Buffer.from(data, 'base64'));
    }
    const errs = errors.slice(before);
    const small = [...new Set(res.small)];
    const ladder = [...new Set(res.ladder)];
    const clash = [...new Set(res.labels)];
    const marks = [...new Set(res.marks)], sticky = [...new Set(res.sticky)];
    const repeated = [...new Set(res.repeats)];
    const noLater = ROUNDS >= 3 && (MULTI_STEP[f.replace('.html', '')] || []).includes(name) && !res.later;
    if (noLater) ladder.push('no later step could ask for help: Stuck? stays locked after step 1');
    const bad = errs.length || res.wide.length || small.length || res.stuck || res.early || res.short || res.noYours || res.noPicture || ladder.length || clash.length || repeated.length || marks.length || sticky.length;
    if (bad) failed = true;
    console.log(`${bad ? '✗' : '✓'} ${f.padEnd(22)} ${name.padEnd(20)} ${res.finished}/${ROUNDS} rounds, ${res.actions} taps` +
      (res.stuck ? `  STUCK ${res.stuck}` : '') +
      (res.early ? `  NEXT-BEFORE-ANSWER ${res.early}` : '') +
      (res.short ? `  UNDO-ROW-SHORT ${res.short}` : '') +
      (res.noYours ? `  WRONG-ANSWER-NOT-DRAWN ${res.noYours}` : '') +
      (res.noPicture ? `  NO-PICTURE-AFTER-TYPED-ANSWER ${res.noPicture}` : '') +
      (res.wide.length ? `  WIDE ${Math.max(...res.wide)}px` : '') +
      (small.length ? `  SMALL ${small.slice(0, 4).join(' | ')}` : '') +
      (res.later ? `  (${res.later} later-step ladders asked)` : '') +
      (ladder.length ? `  LADDER ${ladder.slice(0, 3).join(' | ')}` : '') +
      (repeated.length ? `  REPEATED ${repeated.slice(0, 2).join(' | ')}` : '') +
      (clash.length ? `  LABELS ${clash.length}: ${clash.slice(0, 3).join(' | ')}` : '') +
      (marks.length ? `  MARKS ${marks.slice(0, 2).join(' | ')}` : '') +
      (sticky.length ? `  STICKY ${sticky.slice(0, 2).join(' | ')}` : ''));
    for (const e of [...new Set(errs)].slice(0, 5)) console.log('     ' + String(e).split('\n').slice(0, 3).join(' / '));
  }
}

if (failed) console.log(`\nreplay: node tools/check-ui.mjs ${process.argv.slice(2).filter((a, i, all) => a !== '--seed' && all[i - 1] !== '--seed').join(' ')} --seed ${SEED}`.replace(/  +/g, ' '));
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
