/**
 * The 5x4 board. People are numbered 0-19, left to right, top to bottom, and a set of people
 * is a 20-bit mask: bit p is person p. Ported from the project's Python grid.py.
 */
export const ROWS = 5, COLS = 4, SIZE = ROWS * COLS, FULL = (1 << SIZE) - 1;
const DIRS = { above: [-1, 0], below: [1, 0], left: [0, -1], right: [0, 1] };
const EVERYONE = [...Array(SIZE).keys()];
const maskOf = (people) => people.reduce((m, p) => m | (1 << p), 0);
const row = (p) => Math.floor(p / COLS), col = (p) => p % COLS;

export const peopleIn = (mask) => EVERYONE.filter((p) => (mask >> p) & 1);
export function bits(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export function step(p, direction) {
  const r = row(p) + DIRS[direction][0], c = col(p) + DIRS[direction][1];
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? r * COLS + c : null;
}
function ray(p, direction) {
  const out = [];
  while ((p = step(p, direction)) !== null) out.push(p);
  return out;
}
const near = (p, q) => p !== q && Math.abs(row(p) - row(q)) <= 1 && Math.abs(col(p) - col(q)) <= 1;
export const NEIGHBORS = EVERYONE.map((p) => maskOf(EVERYONE.filter((q) => near(p, q))));
export const ADJACENT = EVERYONE.map((p) => maskOf(Object.keys(DIRS).map((d) => step(p, d)).filter((q) => q !== null)));

export class Grid {
  /** people: 20 of { name, profession } */
  constructor(people) {
    if (people.length !== SIZE) throw new Error(`Expected ${SIZE} people, got ${people.length}`);
    this.people = people;
    this.index = new Map(people.map((p, i) => [p.name.toLowerCase(), i]));
    if (this.index.size !== SIZE) throw new Error("Two people share a name");
    this.professions = [...new Set(people.map((p) => p.profession.toLowerCase()))].sort();
  }

  /** Every row, column or profession, or the neighbors of each person in a set. Map of id -> mask. */
  units(kind) {
    if (Array.isArray(kind)) return new Map(peopleIn(this.members(kind[1])).map((p) => [p, NEIGHBORS[p]]));
    if (kind === "row") return new Map([...Array(ROWS).keys()].map((r) => [r, this.members(["row", r])]));
    if (kind === "col") return new Map([...Array(COLS).keys()].map((c) => [c, this.members(["col", c])]));
    if (kind === "prof") return new Map(this.professions.map((p, i) => [i, this.members(["prof", p])]));
    throw new Error(`Unknown unit ${kind}`);
  }

  members([op, ...a]) {
    const where = (test) => maskOf(EVERYONE.filter(test));
    const endRow = (p) => row(p) === 0 || row(p) === ROWS - 1, endCol = (p) => col(p) === 0 || col(p) === COLS - 1;
    switch (op) {
      case "all": return FULL;
      case "one": return 1 << a[0];
      case "row": return where((p) => row(p) === a[0]);
      case "col": return where((p) => col(p) === a[0]);
      case "prof": return where((p) => this.people[p].profession.toLowerCase() === a[0]);
      case "edges": return where((p) => endRow(p) || endCol(p));
      case "corners": return where((p) => endRow(p) && endCol(p));
      case "neighbors": return NEIGHBORS[a[0]];
      case "above": case "below": case "left": case "right": return maskOf(ray(a[0], op));
      case "between":
        for (const d of Object.keys(DIRS)) {
          const line = ray(a[0], d), at = line.indexOf(a[1]);
          if (at >= 0) return maskOf(line.slice(0, at));
        }
        throw new Error("'between' needs two people in one row or column");
      case "and": return a.map((s) => this.members(s)).reduce((x, y) => x & y);
      case "minus": return this.members(a[0]) & ~this.members(a[1]);
      default: throw new Error(`Unknown set ${op}`);
    }
  }
}
