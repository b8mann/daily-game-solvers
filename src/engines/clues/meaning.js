/**
 * Turns a clue's meaning into a yes/no test on whole boards.
 *
 * A board is a 20-bit number: bit p is 1 when person p is a criminal. Meanings are the plain
 * lists that parser.js produces, such as ["count", ["of", ["row", 0], "criminal"], ["=", 2]].
 */
import { ADJACENT, FULL, bits, peopleIn, step } from "./grid.js";

const side = (label) => {
  if (label === "criminal") return (b) => b;
  if (label === "innocent") return (b) => ~b & FULL;
  throw new Error(`Unknown label ${label}`);
};

function quantity([op, n]) {
  switch (op) {
    case "=": return (k) => k === n;
    case ">=": return (k) => k >= n;
    case "<=": return (k) => k <= n;
    case "odd": return (k) => k % 2 === 1;
    case "even": return (k) => k % 2 === 0;
    default: throw new Error(`Unknown quantity ${op}`);
  }
}

function tally(grid, [op, set, ...a]) {
  const mask = grid.members(set);
  if (op === "of") {
    const of = side(a[0]);
    return (b) => bits(of(b) & mask);
  }
  if (op !== "next_to") throw new Error(`Unknown group ${op}`);
  const [label, other, direction] = a;
  const mine = label === "any" ? () => FULL : side(label), theirs = side(other);
  const pairs = peopleIn(mask).map((p) => [p, step(p, direction)]).filter(([, q]) => q !== null);
  return (b) => {
    const m = mine(b), t = theirs(b);
    return pairs.reduce((n, [p, q]) => n + ((m >> p) & (t >> q) & 1), 0);
  };
}

export function compile(grid, [op, ...a]) {
  switch (op) {
    case "nothing": return () => true;
    case "is": {
      const of = side(a[1]);
      return (b) => ((of(b) >> a[0]) & 1) === 1;
    }
    case "size": {
      const right = bits(grid.members(a[0])) === a[1];   // a fact about the layout, whoever is guilty
      return () => right;
    }
    case "count": {
      const n = tally(grid, a[0]), ok = quantity(a[1]);
      return (b) => ok(n(b));
    }
    case "more": case "equal": {
      const x = tally(grid, a[0]), y = tally(grid, a[1]);
      return op === "more" ? (b) => x(b) > y(b) : (b) => x(b) === y(b);
    }
    case "and": {
      const all = a.map((c) => compile(grid, c));
      return (b) => all.every((f) => f(b));
    }
    case "if": {
      const when = compile(grid, a[0]), then = compile(grid, a[1]);
      return (b) => !when(b) || then(b);
    }
    case "connected": {
      const mask = grid.members(a[0]), of = side(a[1]);
      return (b) => {
        const group = of(b) & mask;
        let reached = group & -group, edge = reached;
        while (edge) {
          const p = 31 - Math.clz32(edge), fresh = ADJACENT[p] & group & ~reached;
          reached |= fresh;
          edge = (edge & ~(1 << p)) | fresh;
        }
        return group !== 0 && reached === group;
      };
    }
    case "units": {
      const [kind, label, q, how] = a, of = side(label), ok = quantity(q);
      const units = grid.units(kind), masks = [...units.values()];
      const passing = (b) => masks.reduce((n, m) => n + (ok(bits(of(b) & m)) ? 1 : 0), 0);
      if (how === "each") return (b) => passing(b) === masks.length;
      if (how[0] === "only") {
        const mine = units.get(how[1]);
        if (mine === undefined) throw new Error(`No unit ${how[1]}`);
        return (b) => ok(bits(of(b) & mine)) && passing(b) === 1;
      }
      const enough = quantity(how);
      return (b) => enough(passing(b));
    }
    case "most": {
      const [kind, which, label] = a, of = side(label), units = grid.units(kind);
      const mine = units.get(which), others = [...units].filter(([u]) => u !== which).map(([, m]) => m);
      if (mine === undefined) throw new Error(`No unit ${which}`);
      return (b) => {
        const w = of(b), n = bits(w & mine);
        return others.every((m) => bits(w & m) < n);
      };
    }
    default: throw new Error(`Unknown constraint ${op}`);
  }
}
