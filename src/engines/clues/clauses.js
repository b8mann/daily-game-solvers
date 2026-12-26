/**
 * Turns a clue's meaning into clauses of propositional logic.
 *
 * Symbols are numbers. 1 to 20 say that person 0 to 19 is a criminal, and -n means "not n". A clause is a
 * list of these literals, and at least one of them has to be true.
 *
 * Logic has no numbers, so counting uses helper symbols. "At least j of these i are true" is built up one
 * person at a time:   AtLeast(i, j) ⇔ AtLeast(i-1, j) ∨ (x_i ∧ AtLeast(i-1, j-1))
 * "Exactly 2" is then AtLeast(2) ∧ ¬AtLeast(3). Helpers only name things, so they never rule out a board.
 */
import { ADJACENT, SIZE, peopleIn, step } from "./grid.js";

export const literal = (p, label) => {
  if (label !== "criminal" && label !== "innocent") throw new Error(`Unknown label ${label}`);
  return label === "criminal" ? p + 1 : -(p + 1);
};
export const isPerson = (x) => Math.abs(x) <= SIZE;

// A part of a clause can also be plain true or false. These are simplified away before a clause is used.
const no = (x) => (typeof x === "boolean" ? !x : -x);
const tidy = (clauses) => clauses.filter((c) => !c.includes(true)).map((c) => [...new Set(c.filter((x) => x !== false))]).filter((c) => !c.some((x) => c.includes(-x)));
const range = ([op, k], n) => ({ "=": [k, k], ">=": [k, n], "<=": [0, k] })[op];

export class Encoder {
  constructor(grid) {
    this.grid = grid;
    this.names = new Map();     // what a helper means -> its symbol
    this.helpers = new Map();   // symbol -> { clauses, uses }
  }

  define(key, make) {
    if (!this.names.has(key)) {
      const y = SIZE + this.names.size + 1;
      this.names.set(key, y);
      const clauses = tidy(make(y));
      this.helpers.set(y, { clauses, uses: [...new Set(clauses.flat().map(Math.abs))].filter((v) => v > SIZE && v !== y) });
    }
    return this.names.get(key);
  }
  both(a, b) {
    if (a === false || b === false) return false;
    if (a === true) return b;
    return b === true ? a : this.define(`and ${a} ${b}`, (y) => [[-y, a], [-y, b], [-a, -b, y]]);
  }

  /** true, false, or a symbol meaning "at least j of xs hold". */
  atLeast(xs, j) {
    if (j <= 0) return true;
    if (j > xs.length) return false;
    const key = `atleast ${j} ${xs}`;
    if (this.names.has(key)) return this.names.get(key);
    const rest = xs.slice(0, -1), x = xs.at(-1), same = this.atLeast(rest, j), fewer = this.atLeast(rest, j - 1);
    return this.define(key, (y) => [[no(same), y], [-x, no(fewer), y], [-y, same, x], [-y, same, fewer]]);
  }

  /** One literal for each person a clue could count. */
  literals([op, set, ...a]) {
    const people = peopleIn(this.grid.members(set));
    if (op === "of") return people.map((p) => literal(p, a[0]));
    if (op !== "next_to") throw new Error(`Unknown group ${op}`);
    const [label, other, direction] = a;
    return people.map((p) => [p, step(p, direction)]).filter(([, q]) => q !== null)
      .map(([p, q]) => (label === "any" ? literal(q, other) : this.both(literal(p, label), literal(q, other))));
  }

  quantity(xs, q) {
    if (q[0] === "odd" || q[0] === "even") {
      return [...Array(xs.length + 1).keys()].filter((k) => (k % 2 === 1) !== (q[0] === "odd")).map((k) => [no(this.atLeast(xs, k)), this.atLeast(xs, k + 1)]);
    }
    const [low, high] = range(q, xs.length);
    return [[this.atLeast(xs, low)], [no(this.atLeast(xs, high + 1))]];
  }
  /** One symbol, or true or false, for "this quantity of xs holds". */
  holds(xs, q) {
    if (q[0] === "odd" || q[0] === "even") throw new Error("Odd and even can't be used here");
    const [[a], [b]] = this.quantity(xs, q);
    return this.both(a, b);
  }
  /** count(a) >= count(b) + margin */
  more(a, b, margin = 1) {
    return [...Array(b.length + 1).keys()].map((j) => [no(this.atLeast(b, j)), this.atLeast(a, j + margin)]);
  }

  /** At least one, and if two are in the group then every way to cut them apart has someone from it. */
  connected(set, label) {
    const border = (part) => peopleIn(part).reduce((m, p) => m | ADJACENT[p], 0) & set & ~part;
    const reach = (from, inside) => {
      let part = from, next;
      while ((next = border(part) & inside)) part |= next;
      return part;
    };
    const out = [peopleIn(set).map((p) => literal(p, label))], seen = new Set(), todo = peopleIn(set).map((p) => 1 << p);
    while (todo.length) {
      const part = todo.pop();
      if (seen.has(part)) continue;
      seen.add(part);
      const cut = border(part);
      for (let rest = set & ~part & ~cut; rest;) {
        const far = reach(rest & -rest, rest);
        rest &= ~far;
        // Only cuts with nothing to spare, and each pair once.
        if (border(far) !== cut) continue;
        for (const u of peopleIn(part)) for (const v of peopleIn(far)) if (u < v) out.push([-literal(u, label), -literal(v, label), ...peopleIn(cut).map((p) => literal(p, label))]);
      }
      for (const p of peopleIn(cut)) todo.push(part | (1 << p));
    }
    const once = new Map(out.map((c) => [String(c), c]));
    return [...once.values()];
  }

  negate([op, ...a]) {
    if (op === "is") return [[-literal(...a)]];
    if (op === "count" && a[1][0] === "odd") return this.clauses(["count", a[0], ["even"]]);
    if (op === "count" && a[1][0] === "even") return this.clauses(["count", a[0], ["odd"]]);
    if (op === "count") return [[no(this.holds(this.literals(a[0]), a[1]))]];
    throw new Error(`${op} can't be an "if" condition`);
  }

  clauses([op, ...a]) {
    switch (op) {
      case "nothing": return [];
      case "is": return [[literal(...a)]];
      case "size": return peopleIn(this.grid.members(a[0])).length === a[1] ? [] : [[false]];   // false: no board fits
      case "count": return this.quantity(this.literals(a[0]), a[1]);
      case "more": return this.more(this.literals(a[0]), this.literals(a[1]));
      case "equal": {
        const x = this.literals(a[0]), y = this.literals(a[1]);
        return [...this.more(x, y, 0), ...this.more(y, x, 0)];
      }
      case "connected": return this.connected(this.grid.members(a[0]), a[1]);
      case "and": return a.flatMap((c) => this.clauses(c));
      case "if": return this.negate(a[0]).flatMap((n) => this.clauses(a[1]).map((t) => [...n, ...t]));
      case "units": {
        const [kind, label, q, how] = a;
        const groups = [...this.grid.units(kind)].map(([u, m]) => [u, peopleIn(m).map((p) => literal(p, label))]);
        if (how === "each") return groups.flatMap(([, g]) => this.quantity(g, q));
        const tests = groups.map(([u, g]) => [u, this.holds(g, q)]);
        if (how[0] === "only") {
          if (!tests.some(([u]) => u === how[1])) throw new Error(`No unit ${how[1]}`);
          return tests.map(([u, t]) => [u === how[1] ? t : no(t)]);
        }
        const sure = tests.filter(([, t]) => t === true).length, maybe = tests.map(([, t]) => t).filter((t) => typeof t !== "boolean");
        if (how[0] === "odd" || how[0] === "even") return this.quantity(maybe, [(how[0] === "odd") === (sure % 2 === 0) ? "odd" : "even"]);
        const [low, high] = range(how, maybe.length + sure);
        return [[this.atLeast(maybe, low - sure)], [no(this.atLeast(maybe, high - sure + 1))]];
      }
      case "most": {
        const [kind, which, label] = a, units = this.grid.units(kind);
        if (!units.has(which)) throw new Error(`No unit ${which}`);
        const side = (m) => peopleIn(m).map((p) => literal(p, label));
        return [...units].filter(([u]) => u !== which).flatMap(([, m]) => this.more(side(units.get(which)), side(m)));
      }
      default: throw new Error(`Unknown constraint ${op}`);
    }
  }

  /** { clauses, helpers }: the clue's own clauses, and the symbols whose definitions they need. */
  encode(meaning) {
    const clauses = tidy(this.clauses(meaning)), helpers = new Set(), todo = clauses.flat().map(Math.abs).filter((v) => v > SIZE);
    while (todo.length) {
      const y = todo.pop();
      if (helpers.has(y)) continue;
      helpers.add(y);
      todo.push(...this.helpers.get(y).uses);
    }
    return { clauses, helpers };
  }
}
