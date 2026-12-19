// Pull request check: the body has each required section, a client-visible change has a
// screenshot or a recording in `## Test Evidence`, and the size is near the soft limit.
// The paths of client files come from checks/pr-evidence.config.json.
//
// Usage: BODY=... PATHS_FILE=path [LABELS=a,b] bun checks/pr-evidence.ts
// PATHS_FILE holds the path of each changed file, one per line.

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The label that says a client change has no visible effect. */
const NO_VISUAL_CHANGE = "no-visual-change";

/** A screenshot or a recording in the HTML of the body: an img or video tag, or a media URL. */
const EVIDENCE_LINK =
  /<(img|video)\b[^>]*\bsrc=["']?[^"'\s>]|https:\/\/github\.com\/user-attachments\/(assets|files)\/\S+|https?:\/\/[^\s"<>]+\.(png|jpe?g|gif|webp|heic|mp4|mov|webm|m4v)(\?\S*)?/i;

/** The block that a bot adds between its `<!-- name-begin -->` and `<!-- name-end -->` marks. Its badge is an image. */
const BOT_BLOCK = /<!--\s*([\w-]+)-begin\s*-->[\s\S]*?<!--\s*\1-end\s*-->/g;

/** The parts of the HTML that show no image: code blocks, code spans and comments. */
const NOT_VISIBLE = /<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>|<!--[\s\S]*?-->/g;

/** The settings that differ between repositories. */
export interface EvidenceConfig {
  /** Globs of the files that a user sees. */
  clientPaths: readonly string[];
  /** The level-2 headings that each body must have. */
  requiredSections: readonly string[];
  /** The number of changed files that gives a warning. */
  maxFiles: number;
}

/** The parts of a pull request that the rules read. */
export interface PullRequest {
  /** The Markdown body. */
  body: string;
  /** The label names. */
  labels: readonly string[];
  /** The path of each changed file. */
  changedPaths: readonly string[];
}

/** One result of the check. Only an `error` fails the job. */
export interface Finding {
  /** How the job treats the finding. */
  level: "error" | "warning";
  /** The text that tells the author what to do. */
  message: string;
}

/** Returns the text below a level-2 heading, or null when the body does not have the heading. */
export function section(body: string, heading: string): string | null {
  const lines = body.split(/\r?\n/);
  const title = (line: string) => /^ {0,3}##[ \t]+(.*?)[ \t]*$/.exec(line)?.[1];
  const start = lines.findIndex((line) => title(line) === heading);
  if (start < 0) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^ {0,3}#{1,2}(?:[ \t]|$)/.test(line));
  return rest.slice(0, end < 0 ? undefined : end).join("\n");
}

/** Tells if the Markdown shows a screenshot or a recording to a person who opens the page. */
function showsEvidence(markdown: string): boolean {
  const html = Bun.markdown.html(markdown.replace(BOT_BLOCK, ""));
  return EVIDENCE_LINK.test(html.replace(NOT_VISIBLE, ""));
}

/** Returns each finding for one pull request. An empty list is a pass. */
export function evidenceFindings(pr: PullRequest, config: EvidenceConfig): Finding[] {
  const found: Finding[] = config.requiredSections
    .filter((heading) => !section(pr.body, heading)?.trim())
    .map((heading) => ({ level: "error", message: `the section "## ${heading}" is absent or empty` }));
  const globs = config.clientPaths.map((pattern) => new Bun.Glob(pattern));
  const clientVisible = pr.changedPaths.some((path) => globs.some((glob) => glob.match(path)));
  const evidence = section(pr.body, "Test Evidence") ?? "";
  if (clientVisible && !pr.labels.includes(NO_VISUAL_CHANGE) && !showsEvidence(evidence)) {
    found.push({
      level: "error",
      message:
        "client-visible change with no screenshot or recording in ## Test Evidence. " +
        `Add one, or set the ${NO_VISUAL_CHANGE} label.`,
    });
  }
  if (pr.changedPaths.length > config.maxFiles) {
    const message = `${pr.changedPaths.length} files changed, the soft limit is ${config.maxFiles}`;
    found.push({ level: "warning", message });
  }
  return found;
}

/** Reads the pull request from the environment, prints each finding and returns the exit code. */
function main(): number {
  const configPath = join(import.meta.dir, "pr-evidence.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8")) as EvidenceConfig;
  const pr = {
    body: process.env.BODY ?? "",
    labels: (process.env.LABELS ?? "").split(",").filter(Boolean),
    changedPaths: readFileSync(process.env.PATHS_FILE ?? "/dev/null", "utf8")
      .split("\n")
      .filter(Boolean),
  };
  const found = evidenceFindings(pr, config);
  for (const { level, message } of found) console.log(`::${level}::pr-evidence: ${message}`);
  if (found.length === 0) console.log("pr-evidence: ok");
  return found.some(({ level }) => level === "error") ? 1 : 0;
}

if (import.meta.main) process.exit(main());
