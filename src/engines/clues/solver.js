/**
 * Proof by contradiction. A suspect is marked only when assuming the opposite breaks the clues, so nothing
 * is ever guessed on the board: an assumption lives inside a proof and is dropped when the proof ends.
 */
import { Encoder, isPerson, literal } from "./clauses.js";
import { Dpll } from "./dpll.js";
import { Grid, SIZE } from "./grid.js";
import { Parser } from "./parser.js";

export class Contradiction extends Error {}
const LABEL = { 1: "criminal", "-1": "innocent" };

export class Solver {
  constructor(grid) {
    this.grid = grid;
    this.encoder = new Encoder(grid);
    this.known = new Map();      // person -> label
    this.clues = new Map();      // person who said it -> { clauses, helpers }
  }

  tellLabel(p, label) {
    literal(p, label);
    const had = this.known.get(p);
    if (had && had !== label) throw new Contradiction(`${this.grid.people[p].name} already has the other label`);
    this.known.set(p, label);
  }
  tellClue(id, meaning) {
    const { clauses, helpers } = this.encoder.encode(meaning);
    this.clues.set(id, { clauses: clauses.map((c) => Object.assign([...c], { clue: id })), helpers });
  }
  dropClue(id) { this.clues.delete(id); }

  /** The open cards and these clues, with an assumption if there is one, followed as far as they force anything. */
  load(ids = [...this.clues.keys()], assumed = null) {
    const clues = ids.map((i) => this.clues.get(i)), helpers = new Set(clues.flatMap((c) => [...c.helpers]));
    return new Dpll([...clues.flatMap((c) => c.clauses), ...[...helpers].flatMap((y) => this.encoder.helpers.get(y).clauses)], SIZE + this.encoder.helpers.size,
      [...[...this.known].map(([p, label]) => [literal(p, label), "card"]), ...(assumed ? [[assumed, "assumed"]] : [])]);
  }
  /** How many clauses and helper symbols the open clues take. */
  size(ids = [...this.clues.keys()]) {
    const helpers = new Set(ids.flatMap((i) => [...this.clues.get(i).helpers]));
    return { helpers: helpers.size, clauses: ids.reduce((n, i) => n + this.clues.get(i).clauses.length, 0) + [...helpers].reduce((n, y) => n + this.encoder.helpers.get(y).clauses.length, 0) };
  }

  /** Throws if the open cards and clues can't all be true. */
  check() {
    const d = this.load();
    if (d.conflict || !d.search()) throw new Contradiction("These clues can't all be true");
    return d;
  }

  /**
   * Map of person -> label for everyone whose label is proved. One way to fit the clues says what to try to
   * prove about each person. Every failed proof is another way to fit them, which rules out more attempts.
   */
  deduce() {
    const first = this.check(), maybe = new Map(), out = new Map();
    for (let p = 0; p < SIZE; p++) if (!this.known.has(p)) maybe.set(p, first.value[p + 1]);
    const d = this.load(), base = d.mark();
    for (const p of [...maybe.keys()]) {
      if (!maybe.has(p)) continue;
      const v = maybe.get(p);
      d.assume(-v * (p + 1));
      if (!d.conflict && d.search()) {
        for (const [q, w] of maybe) if (d.value[q + 1] !== w) maybe.delete(q);
      } else out.set(p, LABEL[v]);
      d.undo(base);
    }
    return out;
  }

  /** Whether these clues, with the open cards, prove a label. */
  proves(ids, p, label) {
    const d = this.load(ids, -literal(p, label));
    return Boolean(d.conflict) || !d.search();
  }
  /** Clues that together prove a label, with every unneeded one removed. */
  explain(p, label) {
    let needed = [...this.clues.keys()];
    if (!this.proves(needed, p, label)) return null;
    for (const id of [...needed]) {
      const fewer = needed.filter((i) => i !== id);
      if (this.proves(fewer, p, label)) needed = fewer;
    }
    return needed;
  }

  /**
   * The proof written out, from the clues explain() gave. A part of it is { steps, end } when it reaches a
   * contradiction, or { steps, split, cases } when it has to try person `split` both ways.
   * Each step is { person, label, clues, clause }: the clues say `clause`, a list of literals about people,
   * and all of it but this person is already false. `end` is { clues, clause } with every literal false.
   */
  prove(p, label, ids = this.explain(p, label)) {
    return refute(this.load(ids, -literal(p, label)), 0).proof;
  }
}

/** Follows helper symbols back to the people and clues behind a clause. */
function trace(d, clause, about = 0) {
  const people = new Set(), clues = new Set(), seen = new Set(), todo = [clause];
  while (todo.length) {
    const c = todo.pop();
    if (c.clue !== undefined) clues.add(c.clue);
    for (const x of c) {
      if (x === about || d.is(x) === 1) continue;
      if (isPerson(x)) people.add(x);
      else if (!seen.has(x)) { seen.add(x); todo.push(d.reason[Math.abs(x)]); }
    }
  }
  return { clues: [...clues].sort((a, b) => a - b), clause: [...people].sort((a, b) => Math.abs(a) - Math.abs(b)) };
}

/** The forced steps since `from` that the literals in `needs` rest on. Adds what those rest on to `needs`. */
function chain(d, from, needs) {
  const steps = [];
  for (let i = d.trail.length - 1; i >= from; i--) {
    const x = d.trail[i], why = d.reason[Math.abs(x)];
    if (!isPerson(x) || !needs.has(x) || typeof why === "string") continue;
    const { clues, clause } = trace(d, why, x);
    clause.forEach((y) => needs.add(-y));
    steps.unshift({ person: Math.abs(x) - 1, label: LABEL[Math.sign(x)], clues, clause: [...clause, x] });
  }
  return steps;
}
const length = ({ steps, cases }) => steps.length + 1 + (cases ? cases.reduce((n, c) => n + length(c), 0) : 0);

/** { proof, needs } for a state that can't be completed. Looks for the split that ends soonest. */
function refute(d, from) {
  if (d.conflict) {
    const end = trace(d, d.conflict), needs = new Set(end.clause.map((x) => -x));
    return { proof: { steps: chain(d, from, needs), end }, needs };
  }
  const here = d.mark(), open = [...Array(SIZE).keys()].map((p) => p + 1).filter((v) => !d.value[v]);
  // How far each choice gets by itself: a choice that breaks at once leaves only the other one to follow.
  const reach = (x) => {
    d.assume(x);
    const broke = Boolean(d.conflict), far = d.mark() - here;
    d.undo(here);
    return broke ? 1e6 : far;
  };
  const ranked = open.map((v) => { const a = reach(v), b = reach(-v); return { v, both: a + b, least: Math.min(a, b) }; })
    .sort((a, b) => b.both - a.both || b.least - a.least);
  const ends = ranked.filter((r) => r.both === 2e6);
  let best = null;
  for (const { v } of ends.length ? ends : ranked.slice(0, 1)) {
    const parts = [];
    let alone = null;
    for (const x of [v, -v]) {
      d.assume(x);
      const part = refute(d, here);
      d.undo(here);
      // The choice made no difference, so this half is the whole proof.
      if (!part.needs.has(x)) { alone = part; break; }
      part.needs.delete(x);
      parts.push(part);
    }
    const proof = alone ? alone.proof : { steps: [], split: v - 1, cases: parts.map((q) => q.proof) };
    const needs = alone ? alone.needs : new Set(parts.flatMap((q) => [...q.needs]));
    if (!best || length(proof) < length(best.proof)) best = { proof, needs };
  }
  const before = chain(d, from, best.needs);
  return { proof: { ...best.proof, steps: [...before, ...best.proof.steps] }, needs: best.needs };
}

/**
 * Solves a whole puzzle and records why. Each clue is read only once its card is proved.
 * Steps are { kind: "clue", person, own, total } or { kind: "proof", person, label, because, proof }.
 * `own` and `total` count clauses and helper symbols, for this clue and for all the open ones.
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
      solver.tellClue(p, parser.parse(clues[p], p).meaning);
      steps.push({ kind: "clue", person: p, own: solver.size([p]), total: solver.size(), ms: sofar() });
    }
    const found = [...solver.deduce()].map(([person, label]) => {
      const because = solver.explain(person, label), proof = solver.prove(person, label, because);
      solver.tellLabel(person, label);   // the next proof may use this card
      return { kind: "proof", person, label, because, proof, ms: sofar() };
    });
    steps.push(...found);
    open = found.map((s) => s.person);
  }
  return { steps, solved: solver.known.size === SIZE, ms: sofar() };
}
