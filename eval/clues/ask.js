/**
 * Asks Claude to read clues, through the Claude Code command line signed in on this computer. It uses that
 * account's plan and no API key. Answers are saved as they arrive, so a stopped run carries on where it was.
 *
 *   node eval/clues/ask.js dev claude-haiku-5-5
 *   node eval/clues/ask.js heldout claude-haiku-5-5
 *   node eval/clues/ask.js demos claude-haiku-5-5
 *
 * Each clue is its own request with no tools, as on the site. eval/clues/score.js scores the answers.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EFFORT } from "../../src/engines/clues/claude.js";
import { SCHEMA, SYSTEM, message } from "../../src/engines/clues/reader.js";
import { cases, demos } from "./cases.js";

const AT_ONCE = 4;
const [split, model] = process.argv.slice(2);
if (!["dev", "heldout", "demos"].includes(split) || !model) throw new Error("Usage: node eval/clues/ask.js dev|heldout|demos MODEL");

const folder = fileURLToPath(new URL("./answers/", import.meta.url)), file = join(folder, `${split}-${model}.json`);
mkdirSync(folder, { recursive: true });
const prompt = createHash("sha256").update(SYSTEM + JSON.stringify(SCHEMA)).digest("hex").slice(0, 12);
const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
// Answers to an older prompt can't be mixed with new ones.
const run = old?.prompt === prompt && old.effort === EFFORT ? old : { model, effort: EFFORT, prompt, through: "Claude Code command line", date: new Date().toISOString().slice(0, 10), answers: {} };
const empty = mkdtempSync(join(tmpdir(), "clues-")), system = join(empty, "system.txt");
writeFileSync(system, SYSTEM);

function ask(user) {
  return new Promise((resolve, reject) => {
    const child = spawn("claude", ["-p", "--model", model, "--effort", EFFORT, "--system-prompt-file", system, "--tools", "", "--strict-mcp-config",
      "--setting-sources", "", "--no-session-persistence", "--output-format", "json", "--json-schema", JSON.stringify(SCHEMA)], { cwd: empty });
    let out = "", err = "";
    const stop = setTimeout(() => child.kill(), 120000);
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(stop);
      let got;
      try { got = JSON.parse(out); } catch { return reject(new Error(err || out || "no answer")); }
      if (got.is_error || !got.structured_output) return reject(new Error(String(got.result ?? got.subtype)));
      resolve({ answer: got.structured_output, ms: got.duration_api_ms, usage: got.modelUsage });
    });
    child.stdin.end(user);
  });
}

const todo = (split === "demos" ? demos() : cases(split)).filter((c) => !run.answers[c.id]);
let failed = 0;
async function work() {
  for (let c; (c = todo.shift());) {
    try {
      run.answers[c.id] = await ask(message(c.grid, c.text, c.speaker));
      writeFileSync(file, `${JSON.stringify(run, null, 1)}\n`);
    } catch (e) {
      console.error(`${c.id}: ${e.message}`);
      // A signed-out account or a used-up limit won't fix itself.
      if (++failed >= 5) return;
    }
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, work));
console.log(`${Object.keys(run.answers).length} answers in ${file}${failed ? `, ${failed} failed. Run it again to retry them.` : ""}`);
