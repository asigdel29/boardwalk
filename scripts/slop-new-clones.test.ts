// Tests for scripts/slop-new-clones.ts: the diff parser, the new-side rule and the waiver.
import { expect, test } from "bun:test";
import { addedLines, isImportBlock, isNewSide, newCloneFindings } from "./slop-new-clones.ts";

const diff = [
  "diff --git a/A.swift b/A.swift",
  "+++ b/A.swift",
  "@@ -0,0 +1,12 @@",
  "+++ an added line that looks like a header",
  "diff --git a/B.swift b/B.swift",
  "+++ b/B.swift",
  "@@ -4 +5 @@",
  "@@ -9,2 +10,0 @@",
].join("\n");

test("addedLines reads every hunk and skips pure deletions", () => {
  const added = addedLines(diff);
  expect(added.has("A.swift:1")).toBe(true);
  expect(added.has("A.swift:12")).toBe(true);
  expect(added.has("A.swift:13")).toBe(false);
  expect(added.has("B.swift:5")).toBe(true);
  expect(added.has("B.swift:10")).toBe(false);
});

test("a side is new only when most of its lines were added", () => {
  const added = addedLines(diff);
  expect(isNewSide({ name: "A.swift", start: 1, end: 10 }, added)).toBe(true);
  expect(isNewSide({ name: "B.swift", start: 1, end: 10 }, added)).toBe(false);
});

test("a new clone fails unless a waiver is on the line above it", () => {
  const added = addedLines(diff);
  const clone = {
    firstFile: { name: "Old.swift", start: 1, end: 10 },
    secondFile: { name: "A.swift", start: 2, end: 11 },
  };
  const old = {
    firstFile: { name: "Old.swift", start: 1, end: 10 },
    secondFile: { name: "B.swift", start: 1, end: 10 },
  };
  const code = Array.from({ length: 12 }, (_, n) => `out.append(x[${n}] * 3)`);
  expect(newCloneFindings([clone, old], added, () => code)).toHaveLength(1);
  expect(
    newCloneFindings([clone], added, () => ["// slopgate-allow: generated table", ...code]),
  ).toHaveLength(0);
});

test("an import list is not a duplicate block", () => {
  expect(
    isImportBlock([
      "import SwiftUI",
      "import androidx.compose.ui.Modifier",
      "",
      "  Label,",
      '} from "./ui";',
    ]),
  ).toBe(true);
  expect(isImportBlock(["import SwiftUI", "let a = 1", "let b = 2"])).toBe(false);
});

test("bare names count as imports only inside an import list", () => {
  expect(isImportBlock(["const o = {", "  value,", "  other,", "  third,", "};"])).toBe(false);
  expect(
    isImportBlock(["import Foo", "const o = {", "  value,", "  other,", "  third,", "};"]),
  ).toBe(false);
  expect(isImportBlock(["import {", "  value,", "  other,", '} from "./x";'])).toBe(true);
  expect(isImportBlock(["  value,", "  other,", "  third,", '} from "./x";'])).toBe(true);
});

test("a waiver on one new side leaves the other new side to fail", () => {
  const added = addedLines(diff);
  const clone = {
    firstFile: { name: "A.swift", start: 2, end: 11 },
    secondFile: { name: "A.swift", start: 3, end: 12 },
  };
  const code = Array.from({ length: 13 }, (_, n) => `out.append(x[${n}] * 3)`);
  code[0] = "// slopgate-allow: generated table";
  expect(newCloneFindings([clone], added, () => code)).toHaveLength(1);
});

test("a copied exported function is not an import list", () => {
  for (const open of ["export function area(w: number): number {", "export class Area {", "export const area = {"]) {
    expect(isImportBlock([open, "  const a = 1;", "  const b = 2;", "}"])).toBe(false);
  }
  for (const open of ["import {", "import type {", "import area, {", "export {", "export type {"]) {
    expect(isImportBlock([open, "  a,", "  b,", "} from './area';"])).toBe(true);
  }
});
