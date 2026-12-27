/**
 * Scores saved answers against the labels. A reading is right when it allows exactly the same boards as the
 * label, out of all 2^20. Different words are fine.
 *
 *   node eval/clues/score.js heldout                     the rules alone
 *   node eval/clues/score.js heldout claude-haiku-5-5    the rules, then the model
 *   add --list to see every miss
 */
import { readFileSync } from "node:fs";
import { Parser, UnknownClue } from "../../src/engines/clues/parser.js";
import { check, meaningOf, mismatch, sameBoards } from "../../src/engines/clues/reader.js";
import { cases, rules } from "./cases.js";

const args = process.argv.slice(2), show = args.includes("--list"), [split, model] = args.filter((a) => a !== "--list");
const all = cases(split), clues = all.filter((c) => Array.isArray(c.want)), others = all.filter((c) => !Array.isArray(c.want));
const run = model && JSON.parse(readFileSync(new URL(`./answers/${split}-${model}.json`, import.meta.url)));
const pct = (n, of) => `${n} of ${of} (${of ? ((100 * n) / of).toFixed(1) : 0}%)`;
const right = (c, kind, meaning) => (kind === "read" ? Array.isArray(c.want) && sameBoards(c.grid, meaning, c.want) : kind === c.want);
const report = (title, results) => {
  const of = (list, test) => results.filter((r) => list.includes(r.c) && test(r)).length;
  const read = (r) => r.kind === "read", wrong = (r) => read(r) && !r.right;
  console.log(`\n${title}`);
  console.log(`  clues read correctly        ${pct(of(clues, (r) => read(r) && r.right), clues.length)}`);
  console.log(`  clues read WRONGLY          ${pct(of(clues, wrong), clues.length)}`);
  console.log(`  clues not read              ${pct(of(clues, (r) => !read(r)), clues.length)}`);
  console.log(`  vague clues or chatter given a meaning   ${pct(of(others, read), others.length)}`);
  const given = of(all, read);
  console.log(`  of all readings given, right             ${pct(of(all, (r) => read(r) && r.right), given)}`);
};

const byRules = all.map((c) => {
  try {
    const { meaning, skipped } = new Parser(c.grid, rules).parse(c.text, c.speaker);
    const kind = meaning[0] === "nothing" ? "no_clue" : skipped.length ? "part" : "read";
    return { c, kind, meaning, right: right(c, kind, meaning) };
  } catch (e) {
    if (!(e instanceof UnknownClue)) throw e;
    return { c, kind: "unread" };
  }
});
console.log(`${split}: ${all.length} texts: ${clues.length} clues, ${others.filter((c) => c.want === "cant_tell").length} vague, ${others.filter((c) => c.want === "no_clue").length} chatter`);
report("Rules alone", byRules);
console.log(`  of the clues not read, dropped with no warning today   ${byRules.filter((r) => clues.includes(r.c) && r.kind === "no_clue").length}`);

if (run) {
  const missing = all.filter((c) => !run.answers[c.id]);
  if (missing.length) console.log(`\n${missing.length} texts have no answer yet and are left out below, so these figures are not final.`);
  const asked = all.filter((c) => run.answers[c.id]).map((c) => {
    const { answer } = run.answers[c.id], got = check(answer, c.text, c.speaker, c.grid, rules);
    const raw = answer.result === "read" ? { kind: "read", meaning: meaningOf(answer.sentences ?? [], new Parser(c.grid, rules)) } : { kind: answer.result };
    return { c, answer, why: got.why, kind: got.kind, right: right(c, got.kind, got.meaning),
      raw: { c, kind: raw.kind === "read" && !raw.meaning ? "rejected" : raw.kind, right: Boolean(raw.kind !== "read" || raw.meaning) && right(c, raw.kind, raw.meaning) } };
  });
  report(`${model} on every text, before the word checks`, asked.map((r) => r.raw));
  report(`${model} on every text, after the word checks`, asked);
  report("Together: the rules first, the model for whatever they leave", asked.map((r) => { const b = byRules.find((x) => x.c === r.c); return b.kind === "read" ? b : r; }));
  const times = asked.map((r) => run.answers[r.c.id].ms).sort((a, b) => a - b);
  console.log(`\n  time per clue: median ${(times[Math.floor(times.length / 2)] / 1000).toFixed(1)} s, slowest ${(times.at(-1) / 1000).toFixed(1)} s`);
  const tokens = { in: 0, cached: 0, out: 0 };
  for (const r of asked) for (const u of Object.values(run.answers[r.c.id].usage ?? {})) { tokens.in += u.inputTokens; tokens.cached += u.cacheReadInputTokens + u.cacheCreationInputTokens; tokens.out += u.outputTokens; }
  console.log(`  tokens per clue: ${Object.entries(tokens).map(([k, n]) => `${k} ${Math.round(n / asked.length)}`).join(", ")}`);
  if (show) for (const r of asked) if (!r.right) console.log(`\n  ${r.c.id} [${r.c.tag}] ${r.kind}${r.why ? `: ${r.why}` : ""}\n    clue   ${r.c.text}\n    want   ${r.c.gold}\n    answer ${r.answer.result} ${(r.answer.sentences ?? []).join(". ")}`);
} else if (show) for (const r of byRules) if (r.kind === "read" && !r.right) console.log(`\n  read wrongly: ${r.c.text}`);

/* How much the word checks catch by themselves: break each right reading in one small way and count the refusals. */
const swaps = {
  "verdict swapped": (s) => s.replace(/criminal|innocent/, (w) => (w === "criminal" ? "innocent" : "criminal")),
  "number off by one": (s) => s.replace(/(?<!row |rows |rows \d and )\b\d+\b/, (n) => Number(n) + 1),
  "another person": (s, g) => s.replace(new RegExp(`\\b(${g.people.map((p) => p.name).join("|")})\\b`), (n) => g.people[(g.index.get(n.toLowerCase()) + 7) % 20].name),
  "another row or column": (s) => s.replace(/\b(row |rows )(\d)/i, (_, a, n) => a + ((n % 5) + 1)).replace(/\b(column |columns )([A-D])\b/i, (_, a, c) => a + "ABCD"[("ABCD".indexOf(c) + 1) % 4]),
  "at least or at most dropped": (s) => s.replace(/at least |at most |more than (?=\d)|fewer than /, ""),
  "opposite direction": (s) => s.replace(/\babove|below|left|right/, (w) => ({ above: "below", below: "above", left: "right", right: "left" })[w]),
};
console.log("\nThe word checks alone, on right readings broken on purpose");
const refusedRight = clues.filter((c) => mismatch(c.text, c.gold.split(". "), c.grid, c.speaker));
console.log(`  right readings refused by mistake   ${pct(refusedRight.length, clues.length)}`);
for (const [name, swap] of Object.entries(swaps)) {
  const broken = clues.map((c) => [c, c.gold.split(". ").map((s, i) => (i ? s : swap(s, c.grid)))]).filter(([c, s]) => {
    if (s.join(". ") === c.gold) return false;
    const m = meaningOf(s, new Parser(c.grid, rules));
    return m && !sameBoards(c.grid, m, c.want);
  });
  console.log(`  ${name.padEnd(30)} caught ${pct(broken.filter(([c, s]) => check({ result: "read", sentences: s }, c.text, c.speaker, c.grid, rules).kind === "rejected").length, broken.length)}`);
}
