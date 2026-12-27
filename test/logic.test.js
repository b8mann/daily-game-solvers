import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOARDS, cases, rules } from "../eval/clues/cases.js";
import { LOGIC_SYSTEM, checkLogic, describe, readByRules, toMeaning, toRule } from "../src/engines/clues/logic.js";
import { Parser } from "../src/engines/clues/parser.js";
import { mismatch, sameBoards } from "../src/engines/clues/reader.js";

const rulebook = JSON.parse(readFileSync(new URL("../data/clue-rulebook.json", import.meta.url)));
const grid = BOARDS.A, other = BOARDS.B, at = (n, g = grid) => g.index.get(n.toLowerCase());
const rule = (pattern, means, g = grid) => toRule({ pattern, means: JSON.stringify(means) }, g, new Parser(g, rulebook));
const none = (who) => ["count", ["of", ["neighbors", who], "criminal"], ["=", 0]];
const quiet = { result: "read", meaning: JSON.stringify(none("Iris")), rules: [{ pattern: "nobody around {person} broke the law", means: JSON.stringify(none("$person")) }] };

test("every example in the prompt passes the checks it teaches", () => {
  const examples = [...LOGIC_SYSTEM.matchAll(/Clue: "(.*?)"(?:, said by (\w+).*?)?\. The program sees: "(.*)"\n(\{.*\})/g)];
  assert.ok(examples.length >= 6);
  for (const [, clue, who = "Hugo", seen, answer] of examples) {
    const wanted = JSON.parse(answer), got = checkLogic(wanted, clue, at(who), grid, rulebook);
    assert.equal(new Parser(grid, rulebook).normalize(clue, at(who)), seen);
    assert.equal(got.kind, wanted.result, clue);
    if (got.kind === "read") assert.equal(got.unlearned, undefined, clue);
  }
});

test("the starting rulebook never disagrees with the full rules", () => {
  const n = [...cases("dev"), ...cases("heldout")].filter((c) => {
    let got;
    try { got = new Parser(c.grid, rulebook).parse(c.text, c.speaker); } catch { return false; }
    if (got.skipped.length || got.meaning[0] === "nothing") return false;
    assert.ok(Array.isArray(c.want) && sameBoards(c.grid, got.meaning, c.want), c.text);
    return true;
  });
  assert.ok(n.length > 0);
});

test("a saved rule reads the same wording on another board, with no model", () => {
  const { kind, learned } = checkLogic(quiet, "Nobody around me broke the law", at("Iris"), grid, rulebook);
  assert.equal(kind, "read");
  const again = readByRules(learned, "Nobody around Suki broke the law", at("Amir", other), other, rulebook);
  assert.ok(sameBoards(other, again, ["count", ["of", ["neighbors", at("Suki", other)], "criminal"], ["=", 0]]));
  assert.equal(readByRules(learned, "Nobody around Suki liked the soup", at("Amir", other), other, rulebook), null);
});

test("rules that only fit one board are refused", () => {
  assert.match(rule("half of the {profession}s are crooks", ["count", ["of", ["profession", "$profession"], "criminal"], ["=", 2]]).why, /number 2/);
  assert.match(rule("nobody around iris broke the law", none("Iris")).why, /name/);
  assert.match(rule("nobody around them broke the law", none("Iris")).why, /person/);
  assert.match(rule("the quiet row has no {label}s", ["count", ["of", ["row", 2], "$label"], ["=", 0]]).why, /row/);
  assert.match(rule("{person} saw that {person2} is a {label}", ["is", "$person2", "$label"]).why, /slot/);
  assert.match(rule("{person} {label}", ["is", "$person", "$label"]).why, /few/);
});

test("a slot used twice has to be the same person", () => {
  const { rule: made } = rule("{person} thinks everyone near {person} is guilty", ["count", ["of", ["neighbors", "$person"], "innocent"], ["=", 0]]);
  const read = (clue) => readByRules([made], clue, at("Hugo"), grid, rulebook);
  assert.ok(read("Ada thinks everyone near Ada is guilty"));
  assert.equal(read("Ada thinks everyone near Ben is guilty"), null);
});

test("logic outside the language, or against the clue's words, is refused", () => {
  for (const m of [["count", none("Iris")[1], ["=", 21]], ["is", "Zed", "criminal"], ["is", "Ada", "guilty"], ["guess"], ["count", ["of", ["row", 6], "criminal"], ["=", 1]]]) assert.throws(() => toMeaning(grid, m), JSON.stringify(m));
  const read = (m) => checkLogic({ ...quiet, meaning: typeof m === "string" ? m : JSON.stringify(m) }, "Nobody around me broke the law", at("Iris"), grid, rulebook).kind;
  assert.equal(read(none("Iris")), "read");
  for (const m of ["{", none("Ada"), ["count", ["of", ["neighbors", "Iris"], "criminal"], ["=", 4]]]) assert.equal(read(m), "rejected", JSON.stringify(m));
});

test("a rule that disagrees with its own reading isn't kept", () => {
  const bad = { ...quiet, rules: [{ pattern: "nobody around {person} broke the law", means: JSON.stringify(["count", ["of", ["neighbors", "$person"], "innocent"], ["=", 0]]) }] };
  const got = checkLogic(bad, "Nobody around me broke the law", at("Iris"), grid, rulebook);
  assert.deepEqual([got.kind, got.learned], ["read", []]);
});

test("the plain English for every tuning clue's logic passes the word checks", () => {
  for (const c of cases("dev")) if (Array.isArray(c.want)) assert.equal(mismatch(c.text, describe(c.grid, c.want), c.grid, c.speaker), null, c.text);
});
