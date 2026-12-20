// Size check: the whole site must stay small, because a visitor downloads it before the game starts.
// Run it after `npm run build`.
//
// Usage: bun checks/size.ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

/** Most bytes of all built files together, with compression. Make the site smaller before you raise it. */
const LIMIT = 375_000;

/** Folder with the built files. */
const dist = join(import.meta.dir, "..", "dist");
const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
if (files.length === 0) throw new Error("dist/ is empty");
const bytes = files.reduce((sum, { parentPath, name }) => sum + gzipSync(readFileSync(join(parentPath, name))).length, 0);
console.log(`size: ${bytes} of ${LIMIT} bytes`);
process.exit(bytes > LIMIT ? 1 : 0);
