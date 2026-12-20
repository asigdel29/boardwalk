// Checks of the source files themselves: rules of AGENTS.md that no compiler knows.
import { expect, test } from "bun:test";
import { $ } from "bun";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

/** Files of the repository in some folders. */
const files = async (...folders: string[]): Promise<string[]> =>
	(await $`git ls-files --cached --others --exclude-standard ${folders}`.cwd(ROOT).text()).trim().split("\n");

test("each source file starts with a comment that tells its purpose", async () => {
	const sources = (await files("src", "api", "checks", "scripts")).filter((file) => /\.(tsx?|css|py|sh)$/.test(file) && !file.startsWith("scripts/slop/"));
	expect(sources.length).toBeGreaterThan(50);
	for (const file of sources) {
		const text = (await Bun.file(join(ROOT, file)).text()).replace(/^#!.*\n/, "");
		expect(text, `${file} has no comment at its start`).toMatch(/^(\/\/|\/\*|#|""")/);
	}
});

test("code makes all shapes and sounds, so the game has no model, image or sound file", async () => {
	for (const file of await files("src", "public")) expect(file).toMatch(/\.(tsx?|css|svg|woff2|txt|xml)$/);
});
