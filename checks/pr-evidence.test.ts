// Tests for checks/pr-evidence.ts: each rule on fixed text, then the script's exit code.

import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evidenceFindings, section } from "./pr-evidence.ts";

const CONFIG = {
  clientPaths: ["apps/web/**"],
  requiredSections: ["Why", "Test Evidence"],
  maxFiles: 2,
};
const body = (evidence: string) => `## Why\nA reason.\n\n## Test Evidence\n${evidence}\n\n## Notes\nx\n`;
const client = (text: string, labels: string[] = []) => ({
  body: text,
  labels,
  changedPaths: ["apps/web/page.tsx"],
});

describe("evidenceFindings", () => {
  test("a server change with each section passes", () => {
    const pr = { body: body("The tests pass."), labels: [], changedPaths: ["server/a.ts"] };
    expect(evidenceFindings(pr, CONFIG)).toEqual([]);
  });

  test("an absent section and an empty section are errors", () => {
    const pr = { body: "## Why\n\n## What\nx\n", labels: [], changedPaths: [] };
    expect(evidenceFindings(pr, CONFIG).map((finding) => finding.level)).toEqual(["error", "error"]);
  });

  test("a client change needs an image or a recording in the evidence section", () => {
    expect(evidenceFindings(client(body("It works.")), CONFIG)).toHaveLength(1);
    expect(evidenceFindings(client(body('<img src="">')), CONFIG)).toHaveLength(1);
    expect(evidenceFindings(client(body("![screen](https://x.test/a)")), CONFIG)).toEqual([]);
    expect(evidenceFindings(client(body("https://x.test/a.mp4?raw=1")), CONFIG)).toEqual([]);
  });

  test("an image in code, in a comment or in the badge of a bot does not count", () => {
    const image = "![screen](https://x.test/a.png)";
    const badge = `<!-- review-badge-begin -->\n<img src="https://x.test/b.svg">\n<!-- review-badge-end -->`;
    for (const hidden of [`\`${image}\``, `\`\`\`\n${image}\n\`\`\``, `<!-- ${image} -->`, badge, `Text.\n\n    ${image}`]) {
      expect(evidenceFindings(client(body(hidden)), CONFIG)).toHaveLength(1);
      expect(evidenceFindings(client(body(`${hidden}\n\n${image}`)), CONFIG)).toEqual([]);
    }
  });

  test("an image in an open fence or in a longer fence does not count", () => {
    const image = "![screen](https://x.test/a.png)";
    for (const hidden of [`\`\`\`\n${image}`, `\`\`\`\`\n\`\`\`\n\`\`\`\n${image}\n\`\`\`\``]) {
      expect(evidenceFindings(client(body(hidden)), CONFIG)).toHaveLength(1);
    }
  });

  test("a link that only has a media name as its text does not count", () => {
    const text = body("[a.png](https://x.test/run)");
    expect(evidenceFindings(client(text), CONFIG).map((finding) => finding.level)).toEqual(["error"]);
  });

  test("one backtick before an image does not hide it", () => {
    const image = "![screen](https://x.test/a.png)";
    for (const text of [`Press \` to open.\n\n${image}\n\nRun \`bun test\`.`, `Press \` ${image} then \`\`b\`\``]) {
      expect(evidenceFindings(client(body(text)), CONFIG)).toEqual([]);
    }
  });

  test("an image outside the evidence section does not count", () => {
    const text = `![a](https://x.test/a.png)\n${body("It works.")}![b](https://x.test/b.png)\n`;
    expect(evidenceFindings(client(text), CONFIG)).toHaveLength(1);
  });

  test("the label exempts a client change", () => {
    expect(evidenceFindings(client(body("No change."), ["no-visual-change"]), CONFIG)).toEqual([]);
  });

  test("size past the limit is a warning", () => {
    const pr = { body: body("ok"), labels: [], changedPaths: ["a", "b", "c"] };
    expect(evidenceFindings(pr, CONFIG).map((finding) => finding.level)).toEqual(["warning"]);
  });
});

test("a section stops at the next heading of the same level or higher", () => {
  expect(section("## A\none\n### B\ntwo\n# C\nthree", "A")).toBe("one\n### B\ntwo");
  expect(section("## A\none", "B")).toBeNull();
});

test("the script exits 1 on an error and 0 on a pass", () => {
  const paths = join(mkdtempSync(join(tmpdir(), "evidence-")), "paths.txt");
  writeFileSync(paths, "server/a.ts\n");
  const run = (text: string) =>
    Bun.spawnSync([process.execPath, join(import.meta.dir, "pr-evidence.ts")], {
      env: { ...process.env, BODY: text, LABELS: "", PATHS_FILE: paths },
    }).exitCode;
  expect(run("")).toBe(1);
  expect(run("## Why\na\n## What\nb\n## How to Review\nc\n## Test Evidence\nd\n")).toBe(0);
});
