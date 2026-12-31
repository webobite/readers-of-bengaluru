#!/usr/bin/env bash
# Every check for this repo. Exit 0 only when all of them pass.
# Used by you, by Claude's Stop hook and by CI, so keep them all here.
set -euo pipefail
cd "$(dirname "$0")"
step() { printf '\n==> %s\n' "$*"; }

# Same checks as .github/workflows/checks.yml.
[ -d node_modules ] || { step "Install"; npm ci --ignore-scripts; }
[ -d realtime/node_modules ] || { step "Install room server"; npm ci --prefix realtime; }
step "Tests";                       npm test
step "Type-check game and website"; npx tsc --noEmit -p .
step "Type-check room server";      npm --prefix realtime run typecheck

printf '\nAll checks passed.\n'
