import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generate } from "../src/engines/clues/generate.js";
import { Grid, SIZE } from "../src/engines/clues/grid.js";
import { compile } from "../src/engines/clues/meaning.js";
import { Encoder, literal } from "../src/engines/clues/clauses.js";
import { Dpll } from "../src/engines/clues/dpll.js";
import { readPeople, solveCards } from "../src/engines/clues/own.js";
import { Parser, UnknownClue } from "../src/engines/clues/parser.js";
import { Contradiction, Solver, walkthrough } from "../src/engines/clues/solver.js";
import * as slow from "./boards.js";
import { isTrue } from "./plain.js";
import { seeded } from "../src/engines/random.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const rules = json("../data/clue-rules.json"), fixture = json("./clues-fixture.json");
const grid = new Grid(fixture.people.map(([name, profession]) => ({ name, profession })));
const parser = new Parser(grid, rules), at = (n) => grid.index.get(n.toLowerCase());

test("clues read and mean what they should", () => {
  for (const [text, speaker, meaning, truth] of fixture.clues) {
    const got = parser.parse(text, speaker).meaning;
    assert.deepEqual(got, meaning, text);
    const holds = compile(grid, got);
    assert.equal(fixture.boards.map((b) => (holds(b) ? 1 : 0)).join(""), truth, text);
  }
});

test("the clauses for a clue allow exactly the boards the clue allows", () => {
  for (const [text, , meaning, truth] of fixture.clues) {
    const encoder = new Encoder(grid), { clauses } = encoder.encode(meaning), all = [...clauses, ...[...encoder.helpers.values()].flatMap((h) => h.clauses)];
    fixture.boards.forEach((b, i) => {
      if (i % 5) return;
      const facts = [...Array(SIZE).keys()].map((p) => [literal(p, (b >> p) & 1 ? "criminal" : "innocent"), "card"]);
      assert.equal(new Dpll(all, SIZE + encoder.helpers.size, facts).conflict ? "0" : "1", truth[i], text);
    });
  }
});

test("every clue on our boards is true, read straight off the board, and means the same to the solver", () => {
  const random = seeded("plain"), forms = new Set();
  for (const g of [...json("../data/clue-boards.json"), ...Array.from({ length: 60 }, (_, i) => generate(seeded(`plain ${i}`), rules))]) {
    const own = new Grid(g.people), read = new Parser(own, rules);
    g.clues.forEach((text, p) => {
      if (!text) return;
      forms.add(text.replace(/\b[A-Z][a-z]+(?='s| is one| has| and)|\d/g, "_"));
      assert.ok(isTrue(text, p, g.people, g.labels), text);
      const all = text.match(/^All (criminal|innocent)s/);
      const { meaning } = read.parse(text, p), test = compile(own, meaning);
      if (all) assert.ok(g.labels.filter((l, i) => l === all[1] && (own.members(meaning[1]) >> i) & 1).length > 1, text);
      for (let k = 0; k < 60; k++) {
        const b = random.below(1 << SIZE), labels = g.people.map((_, i) => ((b >> i) & 1 ? "criminal" : "innocent"));
        assert.equal(test(b), isTrue(text, p, g.people, labels), text);
      }
    });
  }
  assert.ok(forms.size > 20);
});

test("a clue that is impossible on this layout is a contradiction", () => {
  // Ada is in A1. Gita is in C2, two columns away. There are 4 bakers.
  for (const text of ["Ada is one of Gita's 3 innocent neighbors", "Ada is one of 2 innocents in row 3", "Both persons in row 1 are criminals", "2 of the 3 bakers are innocent"]) {
    const names = fixture.people.map(([name, profession]) => ({ name, profession }));
    assert.throws(() => solveCards(names, [{ person: at("Hugo"), label: "innocent", clue: text }], rules), Contradiction, text);
  }
  assert.ok(solveCards(fixture.people.map(([name, profession]) => ({ name, profession })), [{ person: at("Hugo"), label: "innocent", clue: "Ada is one of Finn's 3 innocent neighbors" }], rules));
});

test("the logic gives the same verdicts and clues as checking every board", () => {
  const brief = (w) => w.steps.map((s) => [s.kind, s.person, s.label, s.because]);
  for (let i = 0; i < 6; i++) {
    const g = generate(seeded(`same ${i}`), rules);
    assert.deepEqual(brief(walkthrough(g, rules)), brief(slow.walkthrough(g, rules)));
  }
});

test("every line of a proof follows from the clues it names, and ends in a contradiction", () => {
  const holds = (b, x) => ((b >> (Math.abs(x) - 1)) & 1) === (x > 0 ? 1 : 0), random = seeded("proofs");
  for (const g of [...json("../data/clue-boards.json"), ...Array.from({ length: 6 }, (_, i) => generate(seeded(`proof ${i}`), rules))]) {
    const own = new Grid(g.people), read = new Parser(own, rules), says = g.clues.map((c, p) => c && compile(own, read.parse(c, p).meaning));
    const known = new Set(), sign = (label) => (label === "criminal" ? 1 : -1);
    known.add(sign(g.labels[g.start]) * (g.start + 1));
    const check = ({ steps, end, split, cases }, before, because) => {
      const now = new Set(before);
      for (const s of [...steps, ...(end ? [end] : [])]) {
        const me = s === end ? null : sign(s.label) * (s.person + 1);
        for (const x of s.clause) assert.ok(x === me || now.has(-x));
        assert.ok(s.clues.length && s.clues.every((c) => because.includes(c)));
        // No board that breaks this line may satisfy the clues behind it.
        for (let k = 0; k < 200; k++) {
          const b = s.clause.reduce((m, x) => (x > 0 ? m & ~(1 << (x - 1)) : m | (1 << (-x - 1))), random.below(1 << SIZE));
          assert.ok(s.clause.every((x) => !holds(b, x)) && !s.clues.every((c) => says[c](b)));
        }
        if (me) now.add(me);
      }
      assert.ok(Boolean(end) !== Boolean(cases));
      cases?.forEach((c, i) => check(c, new Set([...now, (i ? -1 : 1) * (split + 1)]), because));
    };
    for (const s of walkthrough(g, rules).steps) {
      if (s.kind === "clue") continue;
      const x = sign(s.label) * (s.person + 1);
      check(s.proof, new Set([...known, -x]), s.because);
      known.add(x);
    }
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
  assert.deepEqual(runs("single-file"), Array(19).fill(1));
  assert.equal(clues("odds").filter((c) => c.includes("odd number")).length, 7);
  assert.equal(clues("comparisons").filter((c) => /\b(more|equal)\b/.test(c)).length, 7);
  assert.deepEqual(runs("landslide"), [1, 2, 5, 11]);
  assert.equal(Math.max(...needs("seven-clues")), 7);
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
