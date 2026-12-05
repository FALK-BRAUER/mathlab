# tools/

Developer scripts. Run with plain `node`; no dependencies, nothing installed.

| Script | What it does |
|--------|--------------|
| `check-engine.mjs` | Asserts the algebra parser's behaviour — canonical form, rejection of unparseable input, display formatting. |
| `check-algebra.mjs` | Plays every question generator through the transformation engine thousands of times, asserting seven invariants. Takes an optional sample count. |
| `check-linear.mjs` | The equations chapter: every pair solved two independent ways, every step script replayed, every word-problem family generated, and every trap proven really wrong at the answer. |
| `check-coord.mjs` | Coordinate geometry: every `Coord` result checked against independent maths (brute-force surds, cross-multiplied gradients, dot products), every option and trap of every round at all three stages (Point Lab, Turn It, Line Writer, Rule Finder; quarter turns by the rotation matrix, equations read back from the text shown), every Find-the-mistake line recomputed. Rule Finder: option texts read back by a separate evaluator, typed traps refused with a real counterexample, card verdicts by brute force. |
| `check-subject.mjs` | Make it the subject: every line, option and answer judged by its roots in x (scan and halve, own text evaluator), build and undo chains replayed on numbers, restrictions make the bottom 0, typed answers and traps through the judge, every Find-the-mistake has exactly one line that loses the roots. |
| `check-ui.mjs` | Plays every app in headless Chrome at iPhone size (390×844, touch). Fails on exceptions, sideways scroll, taps under 44px, "Next" showing before an answer, or a round that cannot be finished, or a grid label within 12 px of a tick number, axis letter or dot (or on another label). `--repeats` also fails a sentence shown twice on the finished screen. `--shots DIR` saves screenshots. Seeded: prints `seed N` (and a `replay:` line when red); `--seed N` replays the same questions and taps. `--query '?stage=3'` adds a query to every page (Point Lab, Turn It, Line Writer, Rule Finder and Make it the subject pin a stage with it). |
| `gate.sh` | Pre-push gate (~1 min): refuses a dirty tree, a failing or empty engine/algebra/linear/coord/subject check, or a stale bundle. Install: `ln -s ../../tools/gate.sh .git/hooks/pre-push`. Leaves out `check-ui` (Chrome, ~3 min): run that by hand before a push that changes an app's screen. |
| `bundle.mjs` | Inlines theme, engine, every shared script and every app into `dist/mathlab.html`; regenerates `index.html` and `shared/all-apps.js`. |
| `serve.sh` | Serves the project on `127.0.0.1:8099` for the tailnet proxy. |

Break the code a check covers and watch it go red before trusting a new assertion in it.

Goes here: scripts for maintaining the project.
Does not go here: anything the games load at runtime — that is `shared/`.
