// Rule tag check: each rule in the `## Rules` section of a guide names the check that enforces
// it, or says that a person must judge it. A rule with no tag is prose that nothing proves.
//
// Usage: bun checks/rule-tags.ts [guide]     (the default guide is AGENTS.md)

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** A tag at any place in a rule: `[check: name, name]` or `[judgment]`. */
const TAG = /\[(?:check: ([^\]]+)|judgment)\]/g;

/** One list item: the line where it starts and its text, with its continuation lines. */
type Item = { line: number; text: string };

/** Returns the lines with each fenced block made blank, so a list in an example is not a rule. */
function withoutFences(lines: string[]): string[] {
  let fenced = false;
  return lines.map((line) => {
    const fence = line.trimStart().startsWith("```");
    if (fence) fenced = !fenced;
    return fence || fenced ? "" : line;
  });
}

/** Returns the first and the last line index of the rules: the `## Rules` section, or the full text. */
function rulesRange(lines: string[]): [number, number] {
  const start = lines.findIndex((line) => /^## Rules\s*$/.test(line)) + 1;
  const next = lines.findIndex((line, index) => index >= start && /^## /.test(line));
  return [start, start === 0 || next < 0 ? lines.length : next];
}

/** Returns the list items below `## Rules`, or of the full text when it has no such heading. */
function ruleItems(text: string): Item[] {
  const lines = withoutFences(text.split("\n"));
  const [first, last] = rulesRange(lines);
  const items: Item[] = [];
  let open: Item | null = null;
  for (let index = first; index < last; index++) {
    const line = lines[index] ?? "";
    const start = /^\s*(?:[-*]|\d+\.)\s+(.*)/.exec(line);
    if (start) {
      open = { line: index + 1, text: start[1] ?? "" };
      items.push(open);
    } else if (open && /^[ \t]+\S/.test(line)) {
      open.text += ` ${line.trim()}`;
    } else {
      open = null;
    }
  }
  return items;
}

/** Tells if a check name is a path: it has a slash or a file extension, and no space. */
function isPath(name: string): boolean {
  return /\/|\.\w+$/.test(name) && !name.includes(" ");
}

/**
 * Returns one finding for each rule that does not have exactly one tag, and for each tag that
 * names a path that `exists` does not accept.
 */
export function ruleTagFindings(text: string, exists: (path: string) => boolean): string[] {
  return ruleItems(text).flatMap(({ line, text: item }) => {
    const tags = [...item.matchAll(TAG)];
    if (tags.length !== 1) return [`${line}: a rule needs one [check: ...] tag or one [judgment] tag`];
    return (tags[0]?.[1] ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => isPath(name) && !exists(name))
      .map((name) => `${line}: [check: ${name}] names a path that does not exist`);
  });
}

/** Checks one guide, prints each finding and returns the exit code. */
function main(guide: string): number {
  const root = dirname(guide);
  const text = readFileSync(guide, "utf8");
  const found = ruleTagFindings(text, (path) => existsSync(join(root, path)));
  for (const finding of found) console.error(`${guide}:${finding}`);
  console.log(`rule-tags: ${found.length} finding(s) in ${ruleItems(text).length} rule(s)`);
  return found.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv[2] ?? "AGENTS.md"));
