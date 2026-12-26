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
// Slurs are left out altogether.
const slurs = /^(nigg(er|a)|kike|spi[ck]|wop|dago|gook|chink|coon|wetback|fag(got)?|dyke|darkey|dark(y|ie)|jigaboo|honk(y|ie|ey)|cunt|twat|squaw|yid|jap|polack|raghead|redskin)(e?s|ies|ry|y)?$/;
const words = [...new Set(readFileSync(enablePath, "utf8").split(/\s+/).filter((w) => /^[a-z]{3,}$/.test(w) && !slurs.test(w)))].sort();
const valid = new Set(words);
const lists = createRequire(import.meta.url)(join(scowlPath, "index.js"));
// Accepted if typed, but never chosen as an answer.
const unsuitable = /^(bastard|bitch|booby|chink|cock(s|ed|ing|y|ier|iest)?$|crap|erotic|faggot|molest|orgasm|penis|porn|pricks?$|prostitut|queer|rap(e|ed|es|ing|ists?)$|retard|semen|sex|slut|sodomy|tits?$|vagina|whore)/;
const common = [...new Set(["english/10", "english/20", "english/35", "english/american/10", "english/american/20", "english/american/35"]
  .flatMap((k) => lists[k] ?? []))].filter((w) => valid.has(w) && !unsuitable.test(w)).sort();
writeFileSync("data/words.txt", words.join("\n"));
writeFileSync("data/common.txt", common.join("\n"));
console.log(`${words.length} accepted, ${common.length} common`);
