#!/usr/bin/env bash
# Pre-push gate. A push to main deploys to GitHub Pages, so this is the last check before kids see it.
#
#   tools/gate.sh                                   run by hand
#   ln -s ../../tools/gate.sh .git/hooks/pre-push   install as the pre-push hook
#
# Refuses the push when:
#   - tracked files have uncommitted changes (the gate would test code that is not being pushed)
#   - check-engine, check-algebra, check-linear, check-coord or check-subject fails, hangs past 120s, or checks nothing
#   - the bundle is stale (bundle.mjs would change a tracked file: index.html, shared/all-apps.js,
#     the ?v= stamps in apps/*.html)
# check-ui is not in the gate: it needs Chrome and takes minutes. Run it by hand before a release.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

fail() { echo "gate: RED — $*" >&2; exit 1; }

git diff --quiet HEAD -- || fail "uncommitted changes in tracked files; commit or stash them first"

run() {   # run <name> <pattern that proves it checked something>
  local out
  out=$(timeout 120 node "tools/check-$1.mjs" 2>&1) || { echo "$out" | tail -20 >&2; fail "check-$1 failed"; }
  echo "$out" | grep -Eq "$2" || { echo "$out" | tail -5 >&2; fail "check-$1 exited 0 but did not report any checks"; }
  echo "gate: check-$1 ok — $(echo "$out" | grep -E "$2" | head -1)"
}
run engine  '^all checks passed'
run algebra '^[1-9][0-9]* generators × [1-9][0-9]* samples'
run linear  '^[1-9][0-9]* checks — all clear'
run coord   '^[1-9][0-9]* checks — all clear'
run subject '^[1-9][0-9]* checks — all clear'

timeout 120 node tools/bundle.mjs >/dev/null || fail "bundle.mjs failed"
git diff --quiet || { git diff --stat >&2; git checkout -q -- .;
  fail "bundle is stale: run node tools/bundle.mjs and commit what it changes"; }

echo "gate: green"
