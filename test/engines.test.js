import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as alphabet from "../src/engines/alphabet.js";
import * as five from "../src/engines/fiveletter.js";
import * as tree from "../src/engines/fiveletter-tree.js";
import { seeded } from "../src/engines/random.js";
import * as seven from "../src/engines/sevenletter.js";
import * as sudoku from "../src/engines/sudoku.js";

const read = (f) => readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8").split("\n");
const words = read("words.txt"), common = read("common.txt"), fives = words.filter((w) => w.length === 5);

test("five letters: repeated letters are marked only as often as they occur", () => {
  assert.deepEqual(five.mark("abbey", "babes"), [2, 2, 1, 1, 0]);
  assert.deepEqual(five.mark("crane", "eerie"), [0, 0, 2, 0, 1]);
  assert.deepEqual(five.mark("teary", "teary"), [1, 1, 1, 1, 1]);
});

test("five letters: every walkthrough ends on the answer and each turn shrinks the list", () => {
  const list = common.filter((w) => w.length === 5);
  let total = 0, over = 0;
  for (const answer of list) {
    const turns = five.walkthrough(answer, list);
    assert.equal(turns.at(-1).guess, answer);
    for (const t of turns.slice(0, -1)) assert.ok(t.after < t.before && t.after > 0);
    total += turns.length;
    over += turns.length > 6;
  }
  console.log(`# ${list.length} words, ${(total / list.length).toFixed(2)} guesses on average, ${over} need more than six`);
});

test("five letters: an uncommon answer is still found", () => {
  assert.equal(five.walkthrough("xylyl", common.filter((w) => w.length === 5)).at(-1).guess, "xylyl");
});

test("five letters: the number for a set of marks matches the marks", () => {
  const random = seeded("marks"), pick = () => random.choice(fives);
  for (let k = 0; k < 20000; k++) {
    const answer = pick(), guess = pick();
    assert.equal(tree.code(answer, guess), five.mark(answer, guess).reduce((s, m, i) => s + m * 3 ** i, 0), `${answer} ${guess}`);
  }
});

test("five letters: looking ahead matches a plain search of every guess", () => {
  const pool = fives.filter((_, i) => i % 200 === 0), random = seeded("tree");
  const plain = (set) => set.length === 1 ? 1 : Math.min(...pool.map((g) => {
    const parts = [...tree.groups(set, g)];
    return parts.length === 1 && parts[0][1].length === set.length ? Infinity : set.length + parts.reduce((s, [m, p]) => s + (m === 121 ? 0 : plain(p)), 0);
  }));
  for (let k = 0; k < 12; k++) {
    const set = [...new Set(Array.from({ length: 6 }, () => random.choice(pool)))];
    assert.equal(tree.bestGuess(set, pool).cost, plain(set), set.join(" "));
  }
});

test("five letters: looking ahead finds everyday and uncommon answers", () => {
  const list = common.filter((w) => w.length === 5), opening = JSON.parse(readFileSync(new URL("../data/five-opening.json", import.meta.url), "utf8"));
  for (const answer of [...list.filter((_, i) => i % 10 === 0), "xylyl", "jazzy", "fazed", opening.guess]) {
    const turns = tree.lookAhead(answer, list, fives, opening);
    assert.equal(turns.at(-1).guess, answer);
    assert.ok(turns.length <= (answer === "fazed" ? 7 : 6), `${answer} took ${turns.length}`);
    for (const t of turns) assert.deepEqual(t.marks, five.mark(answer, t.guess));
  }
});

test("seven letters: the rule-by-rule search matches the direct one", () => {
  const letters = "tacniog", w = seven.walkthrough(letters, words);
  assert.deepEqual(w.words, seven.solve(letters, words));
  assert.equal(w.steps.at(-1).count, w.words.length);
  assert.ok(w.pangrams.includes("coacting"));
  assert.equal(seven.score("coat", letters), 1);
  assert.equal(seven.score("coacting", letters), 15);
});

test("seven letters: generated puzzles have a pangram and are repeatable", () => {
  for (let i = 0; i < 20; i++) {
    const letters = seven.generate(seeded(`s${i}`), common);
    assert.equal(letters, seven.generate(seeded(`s${i}`), common));
    assert.equal(new Set(letters).size, 7);
    assert.ok(seven.solve(letters, common).some((w) => seven.isPangram(w, letters)));
  }
});

test("alphabet: halving always lands on the word", () => {
  for (const answer of ["aardvark", words[0], words.at(-1), ...common.filter((_, i) => i % 997 === 0)]) {
    const steps = alphabet.walkthrough(answer, words);
    assert.equal(steps.at(-1).guess, answer);
    assert.ok(steps.length <= 18);
  }
  assert.equal(alphabet.walkthrough("notaword", words), null);
});

test("sudoku: generated puzzles have one answer and every step is right", () => {
  for (const givens of [40, 32, 26]) {
    const { puzzle, solution } = sudoku.generate(seeded(`g${givens}`), givens);
    assert.equal(sudoku.solutions(puzzle).length, 1);
    const w = sudoku.walkthrough(puzzle);
    assert.deepEqual(w.solution, solution);
    const board = [...puzzle];
    for (const s of w.steps) {
      assert.equal(s.value, solution[s.cell]);
      if (s.because === "others-fail") {
        for (const v of s.ruledOut) assert.equal(sudoku.solutions(board.with(s.cell, v), 1).length, 0);
      }
      board[s.cell] = s.value;
    }
    assert.deepEqual(board, solution);
  }
});

test("sudoku: a hard puzzle solves, and bad ones are refused", () => {
  const parse = (s) => [...s].map((c) => Number(c) || 0);
  const hard = parse("8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..");
  const w = sudoku.walkthrough(hard);
  assert.equal(w.steps.length, 60);
  assert.ok(w.steps.some((s) => s.because === "others-fail"));
  assert.equal(sudoku.walkthrough(Array(81).fill(0)).error, "many");
  assert.equal(sudoku.walkthrough([1, 1, ...Array(79).fill(0)]).error, "conflict");
});
