/**
 * DPLL: decides whether clauses can all be true at once.
 *
 * Unit propagation does most of the work. When every literal of a clause but one is false, the last one
 * has to be true. When all are false, that is a contradiction. If propagation stalls, the search tries
 * one person both ways. Every helper symbol follows from the people, so only people need trying.
 */
import { SIZE } from "./grid.js";

export class Dpll {
  /**
   * clauses: arrays of literals. A clause may carry `clue`, the id of the clue it came from.
   * facts: [literal, reason] pairs that are true from the start.
   */
  constructor(clauses, symbols, facts = []) {
    this.clauses = clauses;
    this.value = new Int8Array(symbols + 1);     // 1 true, -1 false, 0 open
    this.reason = Array(symbols + 1).fill(null); // the clause that forced it, or a word
    this.trail = [];
    this.done = 0;                               // how much of the trail has been propagated
    this.where = Array.from({ length: 2 * symbols + 1 }, () => []);
    this.middle = symbols;
    this.conflict = null;
    for (const c of clauses) for (const x of c) this.where[x + symbols].push(c);
    for (const [x, why] of facts) this.set(x, why);
    for (const c of clauses) if (c.length < 2 && !this.conflict) this.set(c[0], c);
    this.propagate();
  }
  is(x) { return x > 0 ? this.value[x] : -this.value[-x]; }

  set(x, reason) {
    const now = x === undefined ? -1 : this.is(x);
    if (now === 1) return;
    if (now === -1) {
      this.conflict = Array.isArray(reason) ? reason : [-x, x];
      return;
    }
    this.value[Math.abs(x)] = Math.sign(x);
    this.reason[Math.abs(x)] = reason;
    this.trail.push(x);
  }

  /** Follows every forced step. Returns false on a contradiction, and leaves the broken clause in `conflict`. */
  propagate() {
    while (!this.conflict && this.done < this.trail.length) {
      for (const c of this.where[this.middle - this.trail[this.done++]]) {
        let free = 0, open = 0;
        for (const x of c) {
          const v = this.is(x);
          if (v === 1) { open = 2; break; }
          if (v === 0) { free = x; if (++open > 1) break; }
        }
        if (open === 0) { this.conflict = c; break; }
        if (open === 1) this.set(free, c);
      }
    }
    return !this.conflict;
  }
  assume(x, reason = "assumed") {
    this.set(x, reason);
    return this.propagate();
  }
  mark() { return this.trail.length; }
  undo(mark) {
    while (this.trail.length > mark) this.value[Math.abs(this.trail.pop())] = 0;
    this.done = mark;
    this.conflict = null;
  }
  person() {
    for (let v = 1; v <= SIZE; v++) if (!this.value[v]) return v;
    return 0;
  }

  /** True if some assignment fits, and leaves it in `value`. Otherwise everything is as it was. */
  search() {
    const from = this.mark();
    if (this.propagate()) {
      const v = this.person();
      if (!v) return true;
      for (const x of [v, -v]) {
        const here = this.mark();
        this.assume(x);
        if (!this.conflict && this.search()) return true;
        this.undo(here);
      }
    }
    this.undo(from);
    return false;
  }
}
