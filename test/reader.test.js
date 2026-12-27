import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOARDS, cases, demos, rules } from "../eval/clues/cases.js";
import { claude, ReaderError } from "../src/engines/clues/claude.js";
import { Grid } from "../src/engines/clues/grid.js";
import { solveCards } from "../src/engines/clues/own.js";
import { Parser } from "../src/engines/clues/parser.js";
import { FORMS, check, meaningOf, readClue, sameBoards } from "../src/engines/clues/reader.js";

const grid = BOARDS.A, at = (n) => grid.index.get(n.toLowerCase());
const answer = (...sentences) => ({ result: "read", sentences });
const kind = (clue, speaker, ...sentences) => check(answer(...sentences), clue, at(speaker), grid, rules).kind;

test("the rules read every sentence offered to the model", () => {
  for (const s of Object.values(FORMS).flat()) assert.ok(meaningOf([s], new Parser(grid, rules)), s);
});

test("the tuning clues' own labels pass the checks", () => {
  for (const c of cases("dev")) if (Array.isArray(c.want)) assert.equal(check(answer(...c.gold.split(". ")), c.text, c.speaker, c.grid, rules).kind, "read", c.text);
});

test("a reading is used only when the rules read all of it", async () => {
  const clue = "Nobody around me broke the law", good = await readClue(async () => answer("Iris has 0 criminal neighbors."), clue, at("Iris"), grid, rules);
  assert.equal(good.kind, "read");
  assert.ok(sameBoards(grid, good.meaning, ["count", ["of", ["neighbors", at("Iris")], "innocent"], ["=", 5]]));
  assert.equal(kind(clue, "Iris", "Iris has 0 criminal neighbors", "Iris is lovely"), "rejected");
  assert.equal(kind(clue, "Iris", "Iris has no bad friends"), "rejected");
  for (const odd of [null, {}, { result: "read" }, { result: "read", sentences: [] }, { result: "read", sentences: [3] }, { result: "maybe", sentences: [] }]) assert.equal(check(odd, clue, at("Iris"), grid, rules).kind, "rejected");
  assert.equal(check({ result: "cant_tell", sentences: [] }, clue, 0, grid, rules).kind, "cant_tell");
});

test("readings that don't match the clue's own words are refused", () => {
  assert.equal(kind("Row 2 holds two crooks", "Hugo", "Row 2 has 2 criminals"), "read");
  for (const s of ["Row 3 has 2 criminals", "Row 2 has 3 criminals", "Row 2 has 2 innocents", "Ada has 2 criminal neighbors"]) assert.equal(kind("Row 2 holds two crooks", "Hugo", s), "rejected", s);
  assert.equal(kind("At least two crooks live above Quin", "Hugo", "There are 2 criminals above Quin"), "rejected");
  assert.equal(kind("At least two crooks live above Quin", "Hugo", "There are at least 2 criminals below Quin"), "rejected");
});

test("readings that rule out nothing or everything are refused", () => {
  assert.equal(kind("Row 2 has at least zero crooks", "Hugo", "Row 2 has at least 0 criminals"), "rejected");
  assert.equal(kind("Row 2 has five crooks", "Hugo", "Row 2 has 5 criminals"), "rejected");
});

test("confirmed readings reach the solver, and dropped text is reported", () => {
  const people = grid.people, card = { person: at("Iris"), label: "innocent", clue: "Nobody around me broke the law" };
  assert.deepEqual(solveCards(people, [card], rules).skipped, [at("Iris")]);
  const read = solveCards(people, [{ ...card, reading: ["Iris has 0 criminal neighbors"] }], rules);
  assert.deepEqual([read.skipped, read.unread, read.solver.deduce().size], [[], [], 5]);
  assert.deepEqual(solveCards(people, [{ ...card, reading: [] }], rules).skipped, []);
});

test("the request carries the key only in its header, and failures are explained", async () => {
  const real = globalThis.fetch, sent = [];
  const reply = (status, body) => { globalThis.fetch = async (url, options) => { sent.push([url, options]); return { ok: status === 200, status, json: async () => body }; }; };
  const ask = () => claude("sk-test")({ system: "s", user: "u", schema: {} });
  try {
    reply(200, { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"result":"no_clue","sentences":[]}' }] });
    assert.equal((await ask()).result, "no_clue");
    const [url, options] = sent[0];
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(options.headers["x-api-key"], "sk-test");
    assert.ok(!options.body.includes("sk-test"));
    for (const [status, body] of [[401, {}], [429, {}], [500, {}], [200, { stop_reason: "max_tokens", content: [] }], [200, { stop_reason: "refusal", content: [] }]]) {
      reply(status, body);
      await assert.rejects(ask, ReaderError);
    }
  } finally { globalThis.fetch = real; }
});

test("the test clues don't repeat, and none is also an example", () => {
  const all = [...cases("dev"), ...cases("heldout"), ...demos()].map((c) => c.text.toLowerCase());
  assert.equal(new Set(all).size, all.length);
});

test("the recorded examples pass the checks, and each reading proves someone", () => {
  const { examples } = JSON.parse(readFileSync(new URL("../data/ai-readings.json", import.meta.url)));
  const kinds = examples.map((e) => {
    const got = check(e.answer, e.clue, e.person, new Grid(e.people), rules);
    if (got.kind === "read") assert.ok(solveCards(e.people, e.cards.map((c) => (c.person === e.person ? { ...c, clue: e.clue, reading: got.sentences } : c)), rules).solver.deduce().size, e.id);
    return got.kind;
  });
  assert.deepEqual(kinds, ["read", "read", "read", "cant_tell"]);
});
