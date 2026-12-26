/**
 * Builds data/words.txt (every accepted word) and data/common.txt (everyday words used for puzzles).
 * Usage: node tools/build-words.js <enable1.txt> <folder of wordlist-english>
 * ENABLE is in the public domain. wordlist-english packages SCOWL; see data/SOURCES.md.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const [enablePath, scowlPath] = process.argv.slice(2);
if (!scowlPath) throw new Error("Usage: node tools/build-words.js <enable1.txt> <wordlist-english folder>");
const words = [...new Set(readFileSync(enablePath, "utf8").split(/\s+/).filter((w) => /^[a-z]{3,}$/.test(w)))].sort();
const valid = new Set(words);
const lists = createRequire(import.meta.url)(join(scowlPath, "index.js"));
const common = [...new Set(["english/10", "english/20", "english/35", "english/american/10", "english/american/20", "english/american/35"]
  .flatMap((k) => lists[k] ?? []))].filter((w) => valid.has(w)).sort();
writeFileSync("data/words.txt", words.join("\n"));
writeFileSync("data/common.txt", common.join("\n"));
console.log(`${words.length} accepted, ${common.length} common`);
