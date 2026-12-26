/**
 * The slow way, used only to check the real solver: try every board. There are only 2^20 of them, so a
 * label is forced exactly when it is the same in every board that fits the open cards and their clues.
 */
import { FULL, Grid, SIZE } from "../src/engines/clues/grid.js";
import { compile } from "../src/engines/clues/meaning.js";
import { Parser } from "../src/engines/clues/parser.js";

export class Contradiction extends Error {}
const LABEL = { 1: "criminal", 0: "innocent" };

/** All boards that agree with the known labels. */
function boards(known) {
  let fixed = 0, value = 0;
  for (const [p, label] of known) {
    fixed |= 1 << p;
    if (label === "criminal") value |= 1 << p;
  }
  const free = ~fixed & FULL, out = [];
  for (let s = free; ; s = (s - 1) & free) {
    out.push(s | value);
    if (!s) return out;
  }
}

export class Solver {
  constructor(grid) {
    this.grid = grid;
    this.known = new Map();      // person -> label
    this.clues = new Map();      // person who said it -> test
    this.left = null;            // boards still possible; rebuilt when null
  }

  tellLabel(p, label) {
    if (label !== "criminal" && label !== "innocent") throw new Error(`Unknown label ${label}`);
    const had = this.known.get(p);
    if (had && had !== label) throw new Contradiction(`${this.grid.people[p].name} already has the other label`);
    this.known.set(p, label);
    if (this.left) this.left = this.left.filter((b) => LABEL[(b >> p) & 1] === label);
  }

  tellClue(id, meaning) {
    const test = compile(this.grid, meaning);
    this.clues.set(id, test);
    if (this.left) this.left = this.left.filter(test);
  }

  /** Every board that still fits. */
  remaining() {
    this.left ??= [...this.clues.values()].reduce((w, test) => w.filter(test), boards(this.known));
    if (!this.left.length) throw new Contradiction("No board fits these clues");
    return this.left;
  }

  /** Map of person -> label for every unknown person whose label is now certain. */
  deduce(extra = null) {
    let always = FULL, ever = 0;
    for (const b of this.remaining()) {
      if (extra && !extra(b)) continue;
      always &= b;
      ever |= b;
    }
    const out = new Map();
    for (let p = 0; p < SIZE; p++) {
      if (this.known.has(p)) continue;
      if ((always >> p) & 1) out.set(p, "criminal");
      else if (!((ever >> p) & 1)) out.set(p, "innocent");
    }
    return out;
  }

  /** Clues that together prove a label, with every unneeded one removed. */
  explain(p, label) {
    const against = boards(this.known).filter((b) => LABEL[(b >> p) & 1] !== label);
    const proves = (ids) => {
      const tests = ids.map((i) => this.clues.get(i));
      return !against.some((b) => tests.every((t) => t(b)));
    };
    let needed = [...this.clues.keys()];
    if (!proves(needed)) return null;
    for (const id of [...needed]) {
      const fewer = needed.filter((i) => i !== id);
      if (proves(fewer)) needed = fewer;
    }
    return needed;
  }
}

/**
 * Solves a whole puzzle and records why. Each clue is read only once its card is proved.
 * Steps are { kind: "clue", person, before, after } or { kind: "proof", person, label, because, boards }.
 * Each also has `ms`, the time from the start until the solver had finished that step.
 */
export function walkthrough({ people, labels, clues, start }, rules) {
  const began = performance.now(), sofar = () => performance.now() - began;
  const grid = new Grid(people), parser = new Parser(grid, rules), solver = new Solver(grid), steps = [];
  let open = [start];
  solver.tellLabel(start, labels[start]);
  while (open.length) {
    for (const p of open) {
      if (!clues[p]) continue;
      const before = solver.remaining().length;
      solver.tellClue(p, parser.parse(clues[p], p).meaning);
      steps.push({ kind: "clue", person: p, before, after: solver.remaining().length, ms: sofar() });
    }
    const found = [...solver.deduce()].map(([person, label]) => {
      const because = solver.explain(person, label);
      solver.tellLabel(person, label);
      return { kind: "proof", person, label, because, boards: solver.remaining().length, ms: sofar() };
    });
    steps.push(...found);
    open = found.map((s) => s.person);
  }
  return { steps, solved: solver.known.size === SIZE, ms: sofar() };
}
