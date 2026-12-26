import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generate } from "../src/engines/clues/generate.js";
import { Grid, SIZE } from "../src/engines/clues/grid.js";
import { compile } from "../src/engines/clues/meaning.js";
import { readPeople, solveCards } from "../src/engines/clues/own.js";
import { Parser, UnknownClue } from "../src/engines/clues/parser.js";
import { Contradiction, Solver, walkthrough } from "../src/engines/clues/solver.js";
import { seeded } from "../src/engines/random.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const rules = json("../data/clue-rules.json"), fixture = json("./clues-fixture.json");
const grid = new Grid(fixture.people.map(([name, profession]) => ({ name, profession })));
const parser = new Parser(grid, rules), at = (n) => grid.index.get(n.toLowerCase());

test("clues read and mean the same as in the Python engine", () => {
  for (const [text, speaker, meaning, truth] of fixture.clues) {
    const got = parser.parse(text, speaker).meaning;
    assert.deepEqual(got, meaning, text);
    const holds = compile(grid, got);
    assert.equal(fixture.boards.map((b) => (holds(b) ? 1 : 0)).join(""), truth, text);
  }
});

test("unreadable clues are refused and jokes are skipped", () => {
  assert.throws(() => parser.parse("Every second criminal likes jazz"), UnknownClue);
  assert.deepEqual(parser.parse("Nice weather today! Ada is innocent."), { meaning: ["is", 0, "innocent"], skipped: ["Nice weather today!"] });
});

test("a proof names only the clues it needs", () => {
  const s = new Solver(grid);
  s.tellClue("noise", ["count", ["of", ["row", 4], "criminal"], ["=", 2]]);
  s.tellClue("a", ["count", ["of", ["neighbors", at("Hugo")], "innocent"], ["=", 3]]);
  s.tellClue("b", ["count", ["of", ["and", ["neighbors", at("Hugo")], ["above", at("Seth")]], "innocent"], ["=", 1]]);
  assert.deepEqual([...s.deduce()], [[at("Dev"), "innocent"], [at("Lena"), "innocent"]]);
  assert.deepEqual(s.explain(at("Dev"), "innocent"), ["a", "b"]);
});

test("impossible boards are reported", () => {
  const s = new Solver(grid);
  s.tellClue(1, ["count", ["of", ["row", 0], "criminal"], ["=", 3]]);
  s.tellClue(2, ["count", ["of", ["row", 0], "innocent"], ["=", 3]]);
  assert.throws(() => s.deduce(), Contradiction);
});

test("generated boards solve without guessing, and every proof is right", () => {
  for (let i = 0; i < 12; i++) {
    const g = generate(seeded(`c${i}`), rules), w = walkthrough(g, rules);
    assert.ok(w.solved);
    const proofs = w.steps.filter((s) => s.kind === "proof");
    assert.equal(proofs.length, SIZE - 1);
    for (const p of proofs) {
      assert.equal(p.label, g.labels[p.person]);
      assert.ok(p.because.length > 0);
    }
  }
});

test("showcase boards solve and are what they say they are", () => {
  const proofs = new Map();
  for (const b of json("../data/clue-boards.json")) {
    const w = walkthrough(b, rules);
    assert.ok(w.solved, b.id);
    w.steps.forEach((s, i) => assert.ok(s.ms >= (w.steps[i - 1]?.ms ?? 0) && s.ms <= w.ms));
    const runs = w.steps.map((s) => (s.kind === "clue" ? " " : "x")).join("").trim().split(/ +/).map((r) => r.length);
    proofs.set(b.id, { needs: w.steps.filter((s) => s.because).map((s) => s.because.length), runs, clues: b.clues.filter(Boolean) });
  }
  const { needs, clues, runs } = Object.fromEntries(["needs", "clues", "runs"].map((k) => [k, (id) => proofs.get(id)[k]]));
  assert.deepEqual(needs("single-clues"), Array(19).fill(1));
  assert.ok(runs("single-file").filter((n) => n === 1).length >= 17);
  assert.equal(clues("odds").filter((c) => c.includes("odd number")).length, 7);
  assert.equal(clues("comparisons").filter((c) => /\bmore\b/.test(c)).length, 6);
  assert.deepEqual(runs("landslide"), [2, 2, 2, 11, 2]);
  assert.equal(Math.max(...needs("eight-clues")), 8);
});

test("a typed-in board solves card by card", () => {
  const g = generate(seeded("own"), rules);
  const { people } = readPeople(g.people.map((p) => `${p.name}, ${p.profession}`).join("\n"));
  assert.deepEqual(people, g.people);
  const cards = [{ person: g.start, label: g.labels[g.start], clue: g.clues[g.start] }];
  while (cards.length < SIZE) {
    const [next] = solveCards(people, cards, rules).solver.deduce();
    assert.equal(next[1], g.labels[next[0]]);
    cards.push({ person: next[0], label: next[1], clue: g.clues[next[0]] });
  }
  assert.deepEqual(solveCards(people, [{ person: 0, label: "innocent", clue: "Every second criminal likes jazz" }], rules).unread, [0]);
  assert.match(readPeople("Ada, baker\nada, pilot").error, /twice/);
  assert.match(readPeople("Ada").error, /Line 1/);
});
