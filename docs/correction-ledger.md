# Correction ledger

When the same correction is necessary two or more times, make a check, not one more line of prose. This page lists each correction and the check that stops it now.

## How to use it

1. Before you add a rule to a guide, find its row here.
2. If the row has a check, do not add the rule. The failure text of the check teaches it.
3. If the row has no check, make the check first. Use `judgment` only when no check can see the mistake.
4. When a mistake occurs again, add a row.

## Status words

- `enforced`: the check runs now in CI. A probe showed that it stops the mistake.
- `gap`: no check yet.
- `judgment`: no check can see it. A person decides.

## Rows

| # | Correction | Check | Status |
| --- | --- | --- | --- |
| 1 | The site must be lighter | `checks/size.ts` | enforced |
| 2 | A new function with more than 10 branches, or a complex function that got more branches | `scripts/slop-gate.sh` | enforced |
| 3 | A new copied block | `scripts/slop-new-clones.ts` | enforced |
| 4 | A visible change with no picture | `checks/pr-evidence.ts` | enforced |
| 5 | A prose rule where a check is possible | `checks/rule-tags.ts` | enforced |
| 6 | A merge, an approval or a force-push without the owner | `checks/command_guard.py` as a hook on each computer, and the rules of the branch `main` | gap |
| 7 | A test of two players where one page is hidden, so that it does not draw and does not send | None | gap |
| 8 | The look of the art | None. The owner decides. | judgment |
