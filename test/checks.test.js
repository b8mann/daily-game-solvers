import assert from "node:assert/strict";
import test from "node:test";
import { BOARDS, rules } from "../eval/clues/cases.js";
import { FORMS, informative, meaningOf, mismatch } from "../src/engines/clues/checks.js";
import { claude, ReaderError } from "../src/engines/clues/claude.js";
import { Parser } from "../src/engines/clues/parser.js";

const grid = BOARDS.A, at = (n) => grid.index.get(n.toLowerCase()), parser = new Parser(grid, rules);

test("the rules read every kind of sentence they are said to", () => {
  for (const s of Object.values(FORMS).flat()) assert.ok(meaningOf([s], parser), s);
});

test("readings that don't match the clue's own words are refused", () => {
  const ok = (clue, s) => mismatch(clue, [s], grid, at("Hugo")) === null;
  assert.ok(ok("Row 2 holds two crooks", "Row 2 has 2 criminals"));
  for (const s of ["Row 3 has 2 criminals", "Row 2 has 3 criminals", "Row 2 has 2 innocents", "Ada has 2 criminal neighbors"]) assert.ok(!ok("Row 2 holds two crooks", s), s);
  assert.ok(!ok("At least two crooks live above Quin", "There are 2 criminals above Quin"));
  assert.ok(!ok("At least two crooks live above Quin", "There are at least 2 criminals below Quin"));
});

test("readings that rule out nothing or everything are noticed", () => {
  const tells = (s) => informative(grid, meaningOf([s], parser));
  assert.deepEqual(["Row 2 has 2 criminals", "Row 2 has at least 0 criminals", "Row 2 has 5 criminals"].map(tells), [true, false, false]);
});

test("the request carries the key only in its header, and failures are explained", async () => {
  const real = globalThis.fetch, sent = [];
  const reply = (status, body) => { globalThis.fetch = async (url, options) => { sent.push([url, options]); return { ok: status === 200, status, json: async () => body }; }; };
  const ask = () => claude("sk-test")({ system: "s", user: "u", schema: {} });
  try {
    reply(200, { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"result":"no_clue","meaning":"","rules":[]}' }] });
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
