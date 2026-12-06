/**
 * Point Lab ⑤ Find k, stage 1, in a real headless Chrome: the hidden point must not be on the picture until k is answered.
 *
 *   node tools/check-findk-hidden.mjs [rounds]
 *
 * Plays the round up to the typed "k =" field (letter, direction and step answered right) and asserts:
 *   - exactly one dot on the grid (the point she knows): no dot and no name of the hidden point yet
 *   - when A is the unknown, the step arrows start at B and read "left/right" and "down/up"
 *   - after the right k, the hidden point's dot and its name are there
 * Needs Chrome (CHROME=… to override). Not in the gate, like check-ui.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rounds = Number(process.argv[2]) || 24;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'fk-'))}`,
  '--no-first-run', '--disable-gpu', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 80; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch { /* not up yet */ }
  await sleep(150);
}
if (!ws) { console.error('Chrome did not start'); process.exit(1); }
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 1; const pend = new Map(); const ls = [];
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } else if (d.method) ls.forEach((f) => f(d)); });
const send = (method, params = {}) => new Promise((r) => { const i = id++; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result.value;

let bad = 0, checks = 0;
const ok = (c, w, m) => { checks++; if (!c) { bad++; console.error('FAIL', w, m); } };
const seen = new Set();

for (let i = 0; i < rounds; i++) {
  const loaded = new Promise((r) => { const f = (m) => { if (m.method === 'Page.loadEventFired') r(); }; ls.push(f); });
  await send('Page.navigate', { url: 'file://' + root + '/apps/point-lab.html?stage=1' });
  await loaded; await sleep(250);
  await ev(`(() => { const R = Coord.ROUNDS, f = R.find; R.find = (...a) => (window.__rd = f(...a)); })()`);
  await ev(`[...document.querySelectorAll('button')].find((b) => /⑤/.test(b.textContent)).click()`); await sleep(300);
  const info = JSON.parse(await ev(`JSON.stringify({ u: __rd.unknown, ids: __rd.qs.map((q) => q.id), name: __rd.unknown === 'y1' ? 'A' : 'B', st: __rd.statement })`));
  const w = `round ${i} (${info.u}) ${info.st}`;
  seen.add(info.u);
  for (let k = 0; k < info.ids.length - 1; k++) {
    const r = await ev(`(() => { const q = __rd.qs[${k}]; const want = q.opts.find((o) => o.ok).text.replace(/<[^>]+>/g, '').trim();
      const b = [...document.querySelectorAll('.option')].reverse().find((x) => x.textContent.trim() === want && !x.classList.contains('hit'));
      if (!b) return 'none'; b.click(); setTimeout(() => { const c = [...document.querySelectorAll('button')].reverse().find((x) => /Continue/.test(x.textContent)); if (c) c.click(); }, 450); return 'ok'; })()`);
    ok(r === 'ok', w, 'could not answer ' + info.ids[k]);
    await sleep(1100);
  }
  const before = JSON.parse(await ev(`JSON.stringify({ dots: document.querySelectorAll('.grid-wrap .g-pt').length, hot: document.querySelectorAll('.g-pt-hot').length,
    labels: [...document.querySelectorAll('.grid-wrap text')].map((t) => t.textContent.trim()), field: !!document.querySelector('.answer-box input') })`));
  ok(before.field, w, 'the k field is not there');
  ok(before.dots === 1 && before.hot === 0, w, `before k is answered the grid holds ${before.dots} dots (${before.hot} hidden-point dots): the hidden point is drawn`);
  ok(before.labels.filter((t) => t === info.name).length === 0, w, `the name ${info.name} is on the grid before k is answered`);
  if (info.u === 'y1') ok(before.labels.some((t) => /left|right/.test(t)) && before.labels.some((t) => /down|up/.test(t)), w, 'A unknown: the steps from B should read left/right and down/up: ' + before.labels.join('|'));
  const ans = await ev(`String(__rd.qs[__rd.qs.length - 1].truth.n / __rd.qs[__rd.qs.length - 1].truth.d)`);
  await ev(`(() => { const i = document.querySelector('.answer-box input'); i.value = '${ans}'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-go]').click(); })()`);
  await sleep(700);
  const after = JSON.parse(await ev(`JSON.stringify({ hot: document.querySelectorAll('.g-pt-hot').length, labels: [...document.querySelectorAll('.grid-wrap text')].map((t) => t.textContent.trim()) })`));
  ok(after.hot === 1 && after.labels.includes(info.name), w, `after the right k the hidden point is not shown (${after.hot} dots, labels ${after.labels.join('|')})`);
}
for (const u of ['y1', 'y2', 'x2']) ok(seen.has(u), 'coverage', `no round with unknown ${u}; raise the number of rounds`);
chrome.kill();
console.log(bad ? `${bad} of ${checks} checks failed` : `${checks} checks - all clear`);
process.exit(bad ? 1 : 0);
