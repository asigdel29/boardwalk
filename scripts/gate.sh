#!/bin/sh
# The full gate of this repository. CI and a contributor run the same script.
# Usage: scripts/gate.sh [base]     With no base, the slop gate only prints its numbers.
set -eu
cd "$(dirname "$0")/.."

npm run build
npm test
bun checks/size.ts
bun test ./checks ./scripts/slop-new-clones.test.ts
python3 -m unittest discover -s checks
python3 checks/validate_factory.py
bun checks/rule-tags.ts AGENTS.md
bun checks/rule-tags.ts SDLC.md
if [ -n "${1:-}" ]; then
	sh scripts/slop-gate.sh --base "$1"
	bun scripts/slop-new-clones.ts --base "$1"
else
	sh scripts/slop-gate.sh --report
fi
