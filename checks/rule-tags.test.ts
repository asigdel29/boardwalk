// Tests for checks/rule-tags.ts: the tag count, the check paths and the scope of the rules section.

import { expect, test } from "bun:test";
import { ruleTagFindings } from "./rule-tags.ts";

const yes = () => true;
const no = () => false;

test("a rule with one tag passes", () => {
  expect(ruleTagFindings("- Never push to main. [judgment]\n- Use it. [check: a/b.ts]\n", yes)).toEqual([]);
});

test("a rule with no tag or two tags is a finding", () => {
  expect(ruleTagFindings("- Never push to main.\n", yes)).toHaveLength(1);
  expect(ruleTagFindings("1. Use it. [judgment] [check: a]\n", yes)).toHaveLength(1);
});

test("a check path must exist, and a plain check name is not a path", () => {
  expect(ruleTagFindings("- Use it. [check: a/b.ts, lint]\n", no)).toEqual([
    "1: [check: a/b.ts] names a path that does not exist",
  ]);
});

test("a tag on a continuation line counts, and a fenced list does not", () => {
  const text = "- Never push\n  to main. [judgment]\n```\n- Not a rule\n```\n";
  expect(ruleTagFindings(text, yes)).toEqual([]);
});

test("only the rules section is in scope, and the line number is the line of the file", () => {
  const text = "- Outside.\n\n## Rules\n\n- Inside.\n\n## Guides\n\n- Outside.\n";
  expect(ruleTagFindings(text, yes)).toEqual([
    "5: a rule needs one [check: ...] tag or one [judgment] tag",
  ]);
});
