// New duplicate block gate. The slop gate counts duplication as a share of all
// source lines, so one new copied block stays inside its per-change limit. This check fails a
// clone that the change itself wrote: jscpd runs on the head, and a clone side whose lines are
// mostly lines added since the base is new. Import lists do not count. It reuses the engine
// in scripts/slop/: the file globs of scripts/slop.config.json and the pinned jscpd.
// scripts/slop-gate.sh calls it with --base.
//
//   bun scripts/slop-new-clones.ts --base <ref>
import { readFileSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { WAIVER } from "./slop/src/config.ts";
import type { LanguageConfig } from "./slop/src/config.ts";
import { resolveBase } from "./slop/src/git.ts";
import { runTool, withTempDir } from "./slop/src/process.ts";
import { relativeTo, resolveFiles } from "./slop/src/sources.ts";
import { resolveTool } from "./slop/src/tools.ts";

/** The smallest clone, in lines, that counts as a block: shorter repeats are shared idioms. */
const MIN_LINES = 10;
/** The smallest clone, in tokens, so a block of very short lines does not count. */
const MIN_TOKENS = 100;
/** A clone side is new when this share of its lines was added by the change. */
const NEW_SHARE = 0.8;

/** One side of a clone: the file and its first and last line (1-based, inclusive). */
type Side = { name: string; start: number; end: number };
/** A block that occurs two times. */
type Clone = { firstFile: Side; secondFile: Side };

/** Returns the `file:line` keys (1-based) of the lines that a `git diff -U0` adds. */
export function addedLines(diff: string): Set<string> {
  const added = new Set<string>();
  let file = "";
  let header = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) header = true;
    if (header && line.startsWith("+++ ")) file = line.slice(4).replace(/^b\//, "");
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk) continue;
    header = false;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    for (let n = start; n < start + count; n++) added.add(`${file}:${n}`);
  }
  return added;
}

/** Tells if the change wrote most of the lines of one clone side. */
export function isNewSide(side: Side, added: Set<string>): boolean {
  let fresh = 0;
  for (let n = side.start; n <= side.end; n++) if (added.has(`${side.name}:${n}`)) fresh++;
  return fresh >= NEW_SHARE * (side.end - side.start + 1);
}

/** Single-line imports, re-exports and package lines. */
const IMPORT_LINE = /^\s*(import\b|export\s*[{*]|\}\s*from\s|package\s|@file:)/;
/** The line that opens a multi-line `import {` or `export {` list. An exported function or class also ends in `{`, but is no list. */
const LIST_OPEN = /^\s*(import|export)(\s+type)?(\s+\w+\s*,)?\s*\{\s*$/;
/** The line that closes a multi-line list and names its source. */
const LIST_CLOSE = /^\s*\}\s*from\s/;

/**
 * Tells if most non-blank lines of a clone side are import lines. A bare name counts only inside an
 * import list (before its closing `} from`), so a copied object of shorthand properties is not one.
 */
export function isImportBlock(lines: string[]): boolean {
  const code = lines.filter((line) => line.trim() !== "");
  let inList =
    code.some((line) => LIST_CLOSE.test(line)) && !code.some((line) => LIST_OPEN.test(line));
  let imports = 0;
  for (const line of code) {
    if (inList || IMPORT_LINE.test(line)) imports++;
    if (LIST_OPEN.test(line)) inList = true;
    else if (LIST_CLOSE.test(line)) inList = false;
  }
  return imports * 2 >= code.length;
}

/** Returns one message for each new clone that is not an import list and has no waiver above it. */
export function newCloneFindings(
  clones: Clone[],
  added: Set<string>,
  fileLines: (name: string) => string[],
): string[] {
  const out: string[] = [];
  for (const { firstFile, secondFile } of clones) {
    // A waiver or an import list exempts one side only: the other new side still counts.
    const fresh = [firstFile, secondFile].find((side) => {
      if (!isNewSide(side, added)) return false;
      const lines = fileLines(side.name);
      if (lines[side.start - 2]?.includes(`${WAIVER}:`)) return false;
      return !isImportBlock(lines.slice(side.start - 1, side.end));
    });
    if (!fresh) continue;
    const other = fresh === firstFile ? secondFile : firstFile;
    out.push(
      `::error file=${fresh.name},line=${fresh.start}::new duplicate block, lines ${fresh.start}-${fresh.end} ` +
        `repeat ${other.name}:${other.start}-${other.end}. Reuse or extract the shared code. ` +
        `If the copy is deliberate, put a \`${WAIVER}: <reason>\` comment on the line above it.`,
    );
  }
  return out;
}

/** Returns each clone that the pinned jscpd finds in `files`, with root-relative names. */
async function findClones(files: string[], root: string): Promise<Clone[]> {
  const report = await withTempDir("slop-new-clones-", async (reportDir) => {
    const limits = ["--min-lines", String(MIN_LINES), "--min-tokens", String(MIN_TOKENS)];
    const output = ["--reporters", "json", "--output", reportDir, "--absolute", "--silent"];
    await runTool({
      ...resolveTool("jscpd", root),
      args: [...files, ...output, ...limits],
      cwd: root,
    });
    return JSON.parse(await readFile(join(reportDir, "jscpd-report.json"), "utf8"));
  });
  // jscpd resolves symlinks in the paths that it reports, so compare them with the resolved root.
  const reportRoot = await realpath(root);
  const relative = (side: Side): Side => ({ ...side, name: relativeTo(reportRoot, side.name) });
  return ((report.duplicates ?? []) as Clone[]).map((clone) => ({
    firstFile: relative(clone.firstFile),
    secondFile: relative(clone.secondFile),
  }));
}

/** Runs the check on the repository at the working directory and returns the exit code. */
async function main(argv: string[]): Promise<number> {
  const base = argv[argv.indexOf("--base") + 1];
  if (!argv.includes("--base") || !base) {
    console.error("usage: bun scripts/slop-new-clones.ts --base <ref>");
    return 2;
  }
  const root = process.cwd();
  const config = JSON.parse(await readFile(join(root, "scripts/slop.config.json"), "utf8"));
  const languages = Object.values(config.languages) as LanguageConfig[];
  const matched = (await Promise.all(languages.map((cfg) => resolveFiles(cfg, root)))).flat();
  const fileLines = (name: string) => readFileSync(join(root, name), "utf8").split("\n");
  // jscpd writes no report when every file is shorter than the limit, so leave those files out.
  const files = matched.filter((name) => fileLines(name).length >= MIN_LINES);
  if (files.length === 0) return 0;
  const mergeBase = await resolveBase(base, root);
  const diffArgs = ["diff", "-U0", "--no-renames", mergeBase, "--", ...files];
  const diff = await runTool({ bin: "git", name: "git", args: diffArgs, cwd: root });
  const added = addedLines(diff.stdout);
  if (added.size === 0) return 0;
  const findings = newCloneFindings(await findClones(files, root), added, fileLines);
  for (const finding of findings) console.log(finding);
  console.log(`new duplicate blocks: ${findings.length}`);
  return findings.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
