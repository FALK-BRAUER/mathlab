/**
 * Bundle every app into one self-contained page: dist/mathlab.html
 *
 *   node tools/bundle.mjs
 *
 * ARCHITECTURE.md keeps the theme and engine shared rather than copied into each app.
 * That costs the ability to hand someone a single file, which is exactly what publishing
 * as an Artifact needs — so this inlines them instead of forking them. The apps stay the
 * source of truth: each registers itself with MathLab.app(), and this script only lifts
 * that registration out of its standalone page and adds a router around the set.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');

const css = read('shared', 'theme.css');
const engine = read('shared', 'engine.js');
const algebra = read('shared', 'algebra.js');
const problems = read('shared', 'problems.js');
const linear = read('shared', 'linear.js');
const grid = read('shared', 'grid.js');
const stories = read('shared', 'stories.js');
const coord = read('shared', 'coord.js');
const turn = read('shared', 'turn.js');
const writer = read('shared', 'writer.js');
const rules = read('shared', 'rules.js');
const subject = read('shared', 'subject.js');
const chaptersSrc = read('shared', 'chapters.js');
// the same file the pages load: one list of chapters, read here to order and group the hub
const Chapters = new Function(chaptersSrc + '\nreturn Chapters;')();

/** Read an app's identity straight out of its registration, so nothing is typed twice. */
function identity(file) {
  const html = read('apps', file);
  const grab = (key) => {
    const m = new RegExp(key + ": '((?:[^'\\\\]|\\\\.)*)'").exec(html);
    return m ? m[1].replace(/\\'/g, "'") : '';
  };
  return { file, emoji: grab('emoji'), title: grab('title'), blurb: grab('blurb') };
}

/** Pull the `MathLab.app(...)` registration out of a standalone app page. */
function registration(file) {
  const html = read('apps', file);
  const block = html
    .split(/<script(?![^>]*\bsrc=)[^>]*>/)
    .find((chunk) => chunk.includes('MathLab.app('));
  if (!block) throw new Error(`no MathLab.app() registration found in apps/${file}`);
  return block.slice(0, block.indexOf('</script>')).trim();
}

// Teaching order, from shared/chapters.js: the daily mix first (the thing to open every day),
// then the current chapter, then the older ones. An app in no chapter is refused, so a new
// game cannot slip into the folder without reaching the hub and the Daily Mix.
const ORDER = [...new Set([...Chapters.top, ...Chapters.ordered().flatMap((c) => c.apps)])].map((k) => k + '.html');
const onDisk = readdirSync(join(root, 'apps')).filter((f) => f.endsWith('.html'));
for (const f of onDisk) if (!ORDER.includes(f)) throw new Error(`apps/${f} is in no chapter: add it to shared/chapters.js`);
for (const f of ORDER) if (!onDisk.includes(f)) throw new Error(`shared/chapters.js lists ${f}, but apps/${f} does not exist`);
const appFiles = ORDER;
const registrations = appFiles.map(registration).join('\n\n');

const page = `<title>mathlab</title>
<style>
${css}
/* ---------- bundle-only: hub tiles as buttons, and view switching ---------- */

.grid { list-style: none; padding: 0; margin: 0; }

button.tile {
  display: block;
  width: 100%;
  text-align: left;
  font: inherit;
  background: var(--card);
  color: var(--ink);
  border: none;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 20px;
  cursor: pointer;
}

button.tile:hover { filter: none; transform: translateY(-2px); }
button.tile .emoji { font-size: 2rem; display: block; }
button.tile h3 { font-size: 1.1rem; margin: 8px 0 4px; }
button.tile p { margin: 0; color: var(--muted); font-size: .9rem; }


:focus-visible { outline: 3px solid var(--brand); outline-offset: 2px; }

.hub-note {
  color: var(--muted);
  font-size: .9rem;
  margin: 22px 0 10px;
  font-weight: 700;
}
</style>

<main class="wrap">
  <section id="view-hub">
    <div class="topbar">
      <h1>🧪 mathlab</h1>
      <p class="tagline">Little games for the algebra chapter. Pick one and start.</p>
    </div>
    <ul class="grid" id="hub-grid"></ul>
  </section>

  <section id="view-app" hidden>
    <div class="topbar">
      <button class="back" type="button" id="back">← All apps</button>
      <h1 id="app-title"></h1>
      <p class="tagline" id="app-tagline"></p>
    </div>
    <div id="game"></div>
  </section>
</main>

<script>
${engine}
</script>

<script>
${chaptersSrc}
</script>

<script>
${algebra}
</script>

<script>
${problems}
</script>

<script>
${linear}
</script>

<script>
${grid}
</script>

<script>
${stories}
</script>

<script>
${coord}
</script>

<script>
${turn}
</script>

<script>
${writer}
</script>

<script>
${rules}
</script>

<script>
${subject}
</script>

<script>
${registrations}
</script>

<script>
(() => {
  const hub = document.getElementById('view-hub');
  const view = document.getElementById('view-app');
  const grid = document.getElementById('hub-grid');
  const started = new Set();

  const apps = MathLab.listApps();
  const byKey = new Map(apps.map((a) => [a.key, a]));

  // the apps for every chapter at once (Daily Mix) on top, then one heading per chapter
  const groups = [{ title: '', keys: Chapters.top }, ...Chapters.ordered().map((c) => ({ title: c.title, keys: c.apps }))];
  for (const g of groups) {
    if (g.title) {
      const h = document.createElement('li');
      h.className = 'hub-chapter';
      h.innerHTML = '<h2>' + g.title + '</h2>';
      grid.appendChild(h);
    }
    for (const key of g.keys) tile(byKey.get(key));
  }

  function tile(a) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.innerHTML =
      '<span class="emoji">' + a.emoji + '</span>' +
      '<h3>' + a.title + '</h3>' +
      '<p>' + a.blurb + '</p>';
    b.addEventListener('click', () => { location.hash = a.key; });
    li.appendChild(b);
    grid.appendChild(li);
  }

  function show() {
    const key = location.hash.replace(/^#/, '');
    const a = apps.find((x) => x.key === key);

    if (!a) {
      hub.hidden = false;
      view.hidden = true;
      document.title = 'mathlab';
      return;
    }

    hub.hidden = true;
    view.hidden = false;
    document.getElementById('app-title').textContent = a.emoji + ' ' + a.title;
    document.getElementById('app-tagline').textContent = a.tagline;
    document.title = a.title + ' · mathlab';

    // Restart on every visit so the kid gets a fresh question, but only build once.
    if (!started.has(a.key)) started.add(a.key);
    MathLab.run(a.key, '#game');
    window.scrollTo(0, 0);
  }

  document.getElementById('back').addEventListener('click', () => { location.hash = ''; });
  window.addEventListener('hashchange', show);
  show();
})();
</script>
`;

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'mathlab.html'), page);

/*
 * Two outputs, because they are consumed differently:
 *
 *  dist/mathlab.html   headless — the Artifact publisher wraps it in its own
 *                      <html><head> with charset and viewport.
 *  dist/index.html     a whole document, for serving over the LAN or Tailscale.
 *
 * Without the second one a phone loading the LAN URL gets no viewport meta, falls back
 * to a 980px layout viewport, and every mobile media query silently fails to fire — the
 * page renders as a shrunken desktop. Same bytes, different envelope.
 */
const standalone = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="apple-mobile-web-app-capable" content="yes">
</head>
<body>
${page}
</body>
</html>
`;

writeFileSync(join(root, 'dist', 'index.html'), standalone);

/*
 * The project-root hub, generated from the same registrations as the bundle. It used to
 * be hand-written, drifted three apps behind, and anyone opening the site root got a page
 * advertising games that had been built and tiles for games that never would be.
 */
const apps = appFiles.map(identity);
const byFile = new Map(apps.map((a) => [a.file, a]));
const tileHTML = (a) => `    <a class="tile" href="apps/${a.file}">
      <span class="emoji">${a.emoji}</span>
      <h2>${a.title}</h2>
      <p>${a.blurb}</p>
    </a>`;
const hubGroups = [
  Chapters.top.map((k) => tileHTML(byFile.get(k + '.html'))).join('\n'),
  ...Chapters.ordered().map((c) => `    <h2 class="hub-chapter">${c.title}</h2>\n` + c.apps.map((k) => tileHTML(byFile.get(k + '.html'))).join('\n')),
].join('\n');

const rootHub = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>mathlab — algebra, but fun</title>
<link rel="stylesheet" href="shared/theme.css">
</head>
<body>
<!-- GENERATED by tools/bundle.mjs from the apps' own registrations. Do not edit by hand. -->
<main class="wrap">
  <div class="topbar">
    <h1>🧪 mathlab</h1>
    <p class="tagline">Little games for the algebra chapter. Pick one and start.</p>
  </div>

  <div class="grid">
${hubGroups}
  </div>
</main>
</body>
</html>
`;

writeFileSync(join(root, 'index.html'), rootHub);

/*
 * The daily mix draws rounds from every other app. As a standalone page it cannot load
 * their HTML files, so the same registrations the bundle inlines are written to one
 * script it can load. Generated, like the hub — never edit it by hand.
 */
const others = appFiles.filter((f) => f !== 'daily-mix.html');
writeFileSync(join(root, 'shared', 'all-apps.js'),
  '/* GENERATED by tools/bundle.mjs from apps/*.html — do not edit. Rebuild after changing any app.\n' +
  '   Every app\'s MathLab.app() registration, so the daily mix can draw rounds from all of them. */\n\n' +
  others.map(registration).join('\n\n') + '\n');

console.log(`index.html         ${apps.length} apps   (project-root hub, generated)`);
console.log(`dist/mathlab.html  ${(page.length / 1024).toFixed(1)} KB   (for publishing)`);
console.log(`dist/index.html    ${(standalone.length / 1024).toFixed(1)} KB   (for serving)`);
console.log(`shared/all-apps.js ${others.length} apps   (for the daily mix, generated)`);
console.log(`apps bundled: ${appFiles.join(', ')}`);

/*
 * Cache-busting. GitHub Pages serves shared/*.css|js with a 10-minute cache, and iPhone
 * Safari keeps them longer: after a deploy the phone ran new app code against the OLD
 * theme, and the keypad rendered as a heap of overlapping buttons. Every reference to a
 * shared file now carries ?v=<content hash>, so a changed file is a new URL.
 */
const hash = (f) => createHash('sha1').update(read('shared', f)).digest('hex').slice(0, 8);
const stamp = (html) => html.replace(/((?:\.\.\/)?shared\/([\w-]+\.(?:css|js)))(?:\?v=\w+)?/g,
  (m, ref, file) => ref + '?v=' + hash(file));
let restamped = false;
for (const f of [...appFiles.map((a) => join('apps', a)), 'index.html']) {
  const before = read(f);
  const after = stamp(before);
  if (after === before) continue;
  writeFileSync(join(root, f), after);
  if (f !== 'index.html') restamped = true;          // index.html is written unstamped above, every run
}
console.log('cache-busting stamps refreshed in apps/*.html and index.html');

// Stamping changed an app, but shared/all-apps.js and dist/ were built from it before the
// stamp (and all-apps.js's own hash is stamped into the Daily Mix). Run again until nothing
// moves, so one run always leaves a fresh bundle — the gate checks exactly that.
const pass = Number(process.env.BUNDLE_PASS || 1);
if (restamped) {
  if (pass >= 4) throw new Error('bundle: stamps still changing after 4 passes');
  execFileSync(process.execPath, [fileURLToPath(import.meta.url)],
    { env: { ...process.env, BUNDLE_PASS: String(pass + 1) }, stdio: ['ignore', 'ignore', 'inherit'] });
}
