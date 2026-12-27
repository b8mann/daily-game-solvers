/**
 * Measures the logic reader: the starting rulebook first, then rules saved from earlier answers, then the model.
 * Uses the Claude Code command line signed in on this computer, so it needs no API key.
 *
 *   node eval/clues/logic.js dev                   the tuning clues, with every miss listed
 *   node eval/clues/logic.js heldout               the clues kept aside from tuning, with every miss listed
 *   node eval/clues/logic.js demos                 record the site's examples in data/ai-readings.json
 *   node eval/clues/logic.js path/to/texts.js      other clues, only counts and outcomes
 *
 * A texts file exports `items`: [{ id, puzzle, grid, p, text, want }], where p is the speaker and want is the
 * right meaning, or null when the text has no clue in it. Clue text and answers stay in memory. Set RULES_ONLY=1
 * to stop before the model, and OUT=file.json to save the outcomes.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve as path } from "node:path";
import { pathToFileURL } from "node:url";
import { EFFORT, MODEL } from "../../src/engines/clues/claude.js";
import * as L from "../../src/engines/clues/logic.js";
import { Parser } from "../../src/engines/clues/parser.js";
import { mismatch, sameBoards } from "../../src/engines/clues/checks.js";
import { confusion, percent } from "../../src/engines/clues/stats.js";
import { cases, demos } from "./cases.js";

const [mode, v1file] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!mode) throw new Error("Usage: node eval/clues/logic.js dev|heldout|demos|TEXTS.js");
const book = JSON.parse(readFileSync(new URL("../../data/clue-rulebook.json", import.meta.url)));
const own = ["dev", "heldout", "demos"].includes(mode);
const items = own ? (mode === "demos" ? demos() : cases(mode)).map((c) => ({ ...c, puzzle: mode, grid: c.grid, p: c.speaker, text: c.text, want: Array.isArray(c.want) ? c.want : null, vague: c.want === "cant_tell" }))
  : (await import(pathToFileURL(path(mode)))).items;
const same = (x, m) => Boolean(x.want && m && sameBoards(x.grid, m, x.want));
for (const x of items) { try { const r = new Parser(x.grid, book).parse(x.text, x.p); if (r.meaning[0] !== "nothing" && !r.skipped.length) x.book = same(x, r.meaning) ? "right" : "wrong"; } catch { /* unread */ } }
const clues = items.filter((x) => x.want), jokes = items.filter((x) => !x.want), left = items.filter((x) => !x.book);
console.log(`${items.length} texts: ${clues.length} clues, ${jokes.length} without one. Rulebook alone: ${clues.filter((x) => x.book === "right").length} right, ${clues.filter((x) => x.book === "wrong").length} wrong; ${jokes.filter((x) => x.book).length} no-clue texts read. ${left.length} texts go to the model.`);
if (process.env.RULES_ONLY) process.exit();
const empty = mkdtempSync(join(tmpdir(), "clues-")), system = join(empty, "system.txt");
writeFileSync(system, L.LOGIC_SYSTEM);
const ask = (user) => new Promise((resolve, reject) => {
  const child = spawn("claude", ["-p", "--model", MODEL, "--effort", EFFORT, "--system-prompt-file", system, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--output-format", "json", "--json-schema", JSON.stringify(L.LOGIC_SCHEMA)], { cwd: empty });
  let out = ""; const stop = setTimeout(() => child.kill(), 150000);
  child.stdout.on("data", (d) => { out += d; }); child.on("error", reject);
  child.on("close", () => { clearTimeout(stop); try { const g = JSON.parse(out); if (g.is_error || !g.structured_output) throw new Error(String(g.result ?? g.subtype)); resolve([g.structured_output, g.duration_api_ms]); } catch (e) { reject(e); } });
  child.stdin.end(user);
});
const queue = [...left], total = queue.length; let done = 0, lost = 0, streak = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let x; streak < 12 && (x = queue.shift());) for (let k = 0; k < 4; k++) {
    try { [x.answer, x.ms] = await ask(L.logicMessage(x.grid, x.text, x.p, new Parser(x.grid, book))); streak = 0; if (++done % 40 === 0) console.log(`${done} of ${total}`); break; }
    catch (e) { streak++; if (k === 3 || streak >= 12) { lost++; console.log(`${x.id} not answered: ${String(e.message).slice(0, 160)}`); break; } await wait(5000 * (k + 1)); }
  }
}));
if (mode === "demos") {
  const examples = items.map((x) => ({ id: x.id, people: x.grid.people, person: x.p, clue: x.text, answer: x.answer,
    cards: x.cards.map((c) => ({ person: x.grid.index.get(c.person.toLowerCase()), label: c.label })) }));
  writeFileSync(new URL("../../data/ai-readings.json", import.meta.url), `${JSON.stringify({ model: MODEL, date: new Date().toISOString().slice(0, 10), examples }, null, 1)}\n`);
  process.exit();
}
for (const x of left) if (x.answer) {
  x.got = L.checkLogic(x.answer, x.text, x.p, x.grid, book); x.right = same(x, x.got.meaning) && x.got.kind === "read";
  let raw = null; try { raw = L.toMeaning(x.grid, JSON.parse(x.answer.meaning)).meaning; } catch { /* not valid */ }
  x.raw = x.answer.result !== "read" ? x.answer.result : !raw ? "invalid" : same(x, raw) ? "right" : "wrong";
}
const n = (list, f) => list.filter(f).length, lc = left.filter((x) => x.want && x.answer), lj = left.filter((x) => !x.want && x.answer);
const read = (x) => x.got.kind === "read", tally = (list, f) => JSON.stringify(list.reduce((o, x) => { const k = f(x); o[k] = (o[k] ?? 0) + 1; return o; }, {}));
console.log(`\nMODEL on what the rulebook left (${lc.length} clues, ${lj.length} no-clue texts; ${lost} unanswered)`);
console.log(`before checks: ${tally(lc, (x) => x.raw)}; no-clue texts ${tally(lj, (x) => x.raw)}`);
// Four ways to miss a clue, kept apart from texts that really have none. Calling a real clue "no clue" is a miss.
const outcome = (x) => (read(x) ? (x.right ? "read right" : x.want ? "READ WRONG" : "WRONG: given a meaning") : { cant_tell: "declined", no_clue: x.want || x.vague ? "MISSED: called no clue" : "called no clue", rejected: "refused by the checks" }[x.got.kind]);
const table = (title, list, good) => { console.log(`\n${title}: ${list.length}`); for (const [k, v] of Object.entries(JSON.parse(tally(list, outcome)))) console.log(`  ${String(v).padStart(4)}  ${k}${good.includes(k) ? "  (correct)" : ""}`); };
table("Real clues", lc, ["read right"]);
if (own) table("Vague clues, where declining is correct", lj.filter((x) => x.vague), ["declined"]);
table("Texts with no clue, where \"no clue\" is correct", lj.filter((x) => !x.vague), ["called no clue"]);
const by = (kind) => n(lc, (x) => x.got.kind === kind);
const score = confusion({ right: n(lc, (x) => x.right) + n(clues, (x) => x.book === "right"), wrong: n(lc, (x) => read(x) && !x.right) + n(clues, (x) => x.book === "wrong"),
  declined: by("cant_tell"), missed: by("no_clue"), refused: by("rejected"), noise: lj.length + n(jokes, (x) => x.book), noiseRead: n(lj, read) + n(jokes, (x) => x.book) });
console.log(`\nRulebook and model together: TP ${score.tp}, FP ${score.fp}, FN ${score.fn}, TN ${score.tn}; ${["precision", "recall", "f1", "specificity"].map((k) => `${k} ${percent(score[k])}`).join(", ")}`);
const clean = (w) => String(w ?? "").replace(/"[^"]*"|(mention|out|isn't valid) .*/g, "$1");
console.log(`why not read: ${tally(lc.filter((x) => !read(x)), (x) => `${x.got.kind} ${clean(x.got.why)}${x.raw === "right" ? " [was right]" : ""}`)}`);
console.log(`rules kept from ${n(lc, (x) => x.got.learned?.length)} of ${n(lc, read)} readings; refused: ${tally(lc.filter((x) => read(x) && !x.got.learned.length), (x) => x.got.unlearned.replace(/(meaning|slot|number).*/, "$1"))}`);
const ms = left.filter((x) => x.ms).map((x) => x.ms).sort((a, b) => a - b); console.log(`time: median ${ms[ms.length >> 1]} ms, slowest ${ms.at(-1)} ms`);

// Carry saved rules from puzzle to puzzle. The model's answers don't depend on the order, so any order can be replayed.
const memo = new Map(), puzzles = [...new Set(items.map((x) => x.puzzle))];
const byRule = (r, x) => { const k = `${r.pattern}|${JSON.stringify(r.means)}|${x.id}`; if (!memo.has(k)) memo.set(k, L.readByRules([r], x.text, x.p, x.grid, book)); return memo.get(k); };
function replay(order, texts) {
  const saved = [], out = { calls: 0, saved: 0, right: 0, wrong: 0, declined: 0, missed: 0, refused: 0, jokeRead: 0, ruleRight: 0, ruleWrong: 0, ruleJoke: 0, first: 0, second: 0, clues: 0 };
  order.forEach((p, i) => {
    for (const x of texts.filter((t) => t.puzzle === p)) {
      if (x.want) out.clues++;
      if (x.book) { if (x.want) out[x.book]++; continue; }
      let hit = null; for (const r of saved) if ((hit = byRule(r, x))) break;
      if (hit) { out.saved++; const ok = same(x, hit); if (!x.want) { out.ruleJoke++; out.jokeRead++; } else { out[ok ? "ruleRight" : "ruleWrong"]++; out[ok ? "right" : "wrong"]++; } continue; }
      if (!x.answer) continue;
      out.calls++; out[i < order.length / 2 ? "first" : "second"]++;
      if (!x.want) { if (read(x)) out.jokeRead++; } else out[!read(x) ? { cant_tell: "declined", no_clue: "missed", rejected: "refused" }[x.got.kind] : x.right ? "right" : "wrong"]++;
      if (read(x)) for (const r of x.got.learned) saved.push(r);
    }
  });
  return { ...out, rules: saved.length };
}
console.log("\nCARRYING SAVED RULES (clues only, as the page marks the others)\nsite order  ", JSON.stringify(replay(puzzles, clues)), "\nreverse     ", JSON.stringify(replay([...puzzles].reverse(), clues)));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, runs = [];
for (let i = 0; i < 20; i++) { const o = [...puzzles]; for (let j = o.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); [o[j], o[k]] = [o[k], o[j]]; } runs.push(replay(o, clues)); }
for (const k of ["right", "wrong", "declined", "missed", "refused", "calls", "saved", "ruleWrong"]) { const v = runs.map((r) => r[k]).sort((a, b) => a - b); console.log(`  20 random orders, ${k}: ${v[0]} to ${v.at(-1)}, median ${v[10]}`); }
console.log("no-clue texts included, site order", JSON.stringify(replay(puzzles, items)));
if (v1file && existsSync(v1file)) {
  const old = JSON.parse(readFileSync(v1file)), both = lc.filter((x) => old[x.id]);
  console.log(`\nSENTENCE VERSION on the same ${both.length} clues: right ${n(both, (x) => old[x.id][2])}, wrong ${n(both, (x) => old[x.id][1] === "read" && !old[x.id][2])}; logic version right ${n(both, (x) => x.right)}, wrong ${n(both, (x) => read(x) && !x.right)}; only sentence right ${n(both, (x) => old[x.id][2] && !x.right)}, only logic right ${n(both, (x) => !old[x.id][2] && x.right)}`);
}
if (own) {
  // How much the word checks catch by themselves: break right readings in one small way and count the refusals.
  const swaps = { "criminal and innocent swapped": (t) => t.replace(/criminal|innocent/, (w) => (w === "criminal" ? "innocent" : "criminal")), "number off by one": (t) => t.replace(/"=",(\d+)/, (_, k) => `"=",${Number(k) + 1}`) };
  for (const [name, swap] of Object.entries(swaps)) {
    const broken = clues.map((x) => [x, JSON.parse(swap(JSON.stringify(x.want)))]).filter(([x, m]) => !same(x, m));
    console.log(`word checks alone, ${name}: caught ${n(broken, ([x, m]) => mismatch(x.text, L.describe(x.grid, m), x.grid, x.p))} of ${broken.length}`);
  }
  for (const x of left) if (x.answer && (x.want ? !x.right || !x.got.learned.length : read(x))) console.log(`\n${x.text}\n  ${JSON.stringify(x.answer)}\n  ${x.got.kind} ${x.got.why ?? ""} ${x.got.unlearned ?? ""}`);
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(Object.fromEntries(items.map((x) => [x.id, [x.want ? "clue" : "no clue", x.book ?? "", x.raw ?? "", x.got?.kind ?? "", Boolean(x.right), x.got?.learned?.length ?? 0]]))));
