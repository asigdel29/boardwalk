# Guide for this repository

A 3D city on a chessboard for the browser, in black and white pixels. `README.md` tells how to run it, and the documents in `docs/` give the decisions behind it.

## Rules

- Run `sh scripts/gate.sh origin/main` before you push. [check: .github/workflows/check.yml]
- Keep the built site below its size limit. [check: checks/size.ts]
- Keep each function at 10 branches or fewer. [check: scripts/slop-gate.sh]
- Add no copied block of 10 or more lines. [check: scripts/slop-new-clones.ts]
- Keep `factory/` valid against the Open Factory Spec. [check: checks/validate_factory.py]
- Give each rule of this section one tag. [check: checks/rule-tags.ts]
- Fill each section of the pull request body. Show a picture of a change that a player can see. [check: checks/pr-evidence.ts]
- Commit no key and no token. [check: .github/workflows/check.yml]
- Trust no packet and no address that a player sends to the relay. [check: src/world.test.ts]
- Keep the look: only black and white pixels, dense detail, chess theme. [judgment]
- Make all shapes and sounds with code. Add no model, image or sound file to the game. [check: checks/source.test.ts]
- Keep the game able to run when the relay or PostHog does not answer. [judgment]
- Start each new file with a comment that tells its purpose. [check: checks/source.test.ts]
- Give each new type and member a doc comment. [judgment]
- The owner merges. Do not merge, approve or queue a pull request. [judgment]

## Guides

`SDLC.md` says what a repository must give to agents. `factory/factory.yaml` declares the stages of a change. `factory/skills/` has a guide only for work that this repository has.
