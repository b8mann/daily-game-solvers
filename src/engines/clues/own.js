/** A board someone types in while playing elsewhere: cards are added as they open. */
import { Grid, SIZE } from "./grid.js";
import { Parser, UnknownClue } from "./parser.js";
import { meaningOf } from "./reader.js";
import { Contradiction, Solver } from "./solver.js";

/** Reads "Name, profession" lines. Returns { people } or { error }. */
export function readPeople(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const people = [];
  for (const [i, line] of lines.entries()) {
    const m = line.match(/^([^,\t]+?)\s*[,\t]\s*([^,\t]+)$/) ?? line.match(/^(\S+)\s+(\S.*)$/);
    if (!m) return { people, error: `Line ${i + 1} needs a name and a profession, such as "Ada, baker".` };
    if (people.some((p) => p.name.toLowerCase() === m[1].toLowerCase())) return { people, error: `${m[1]} is there twice. Names have to be different.` };
    people.push({ name: m[1], profession: m[2].toLowerCase() });
  }
  if (people.length !== SIZE) return { people, error: `${people.length} of ${SIZE} people so far.` };
  return { people };
}

/**
 * cards: [{ person, label, clue, reading }]. `reading` is a list of plain sentences the player confirmed for a
 * clue the rules can't read. Returns { solver, unread, skipped, meanings } or throws Contradiction. `skipped`
 * has the people whose card says something the rules took for chatter.
 */
export function solveCards(people, cards, rules) {
  const grid = new Grid(people), parser = new Parser(grid, rules), solver = new Solver(grid), unread = [], skipped = [], meanings = new Map();
  for (const { person, label, clue, reading } of cards) {
    solver.tellLabel(person, label);
    if (!clue) continue;
    try {
      let meaning = reading?.length ? meaningOf(reading, parser) : null;
      if (!meaning) {
        const read = parser.parse(clue, person);
        meaning = read.meaning;
        if (read.skipped.length && !reading) skipped.push(person);
      }
      if (meaning[0] !== "nothing") {
        solver.tellClue(person, meaning);
        meanings.set(person, meaning);
      }
    } catch (e) {
      if (!(e instanceof UnknownClue)) throw e;
      unread.push(person);
    }
  }
  solver.check();
  return { solver, unread, skipped, meanings };
}
export { Contradiction };
