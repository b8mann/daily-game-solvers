/** Writes a clue's meaning, the same list the solver runs, as equations. x_p is 1 for a criminal. */
import { eq, name, sub, sum } from "./math.js";

const ARROW = { above: "↑", below: "↓", left: "←", right: "→" };
const FAMILY = { row: "'rows", col: "'columns", prof: "'professions" };
const letter = (c) => String.fromCharCode(65 + c);

export function clueMath(grid, meaning) {
  const who = (p) => name(grid.people[p].name);
  const crim = (label, at = "p") => sub(label === "criminal" ? "x" : "x̄", typeof at === "string" ? name(at) : at);
  const unit = (kind, which) => (Array.isArray(kind) ? eq`N ( ${who(which)} )`
    : kind === "row" ? sub("R", name(String(which + 1))) : kind === "col" ? sub("C", name(letter(which))) : sub("J", name(grid.professions[which])));
  const family = (kind) => (Array.isArray(kind) ? eq`{ N ( q ) : q ∈ ${set(kind[1])} }` : eq`${FAMILY[kind]}`);

  function set([op, ...a]) {
    switch (op) {
      case "all": return eq`P`;
      case "one": return eq`{ ${who(a[0])} }`;
      case "row": return unit("row", a[0]);
      case "col": return unit("col", a[0]);
      case "prof": return sub("J", name(a[0]));
      case "edges": return eq`'edges`;
      case "corners": return eq`'corners`;
      case "neighbors": return eq`N ( ${who(a[0])} )`;
      case "between": return eq`'between~ ( ${who(a[0])} , ${who(a[1])} )`;
      case "and": return a.map(set).reduce((x, y) => eq`${x} ∩ ${y}`);
      case "minus": return eq`${set(a[0])} ∖ ${set(a[1])}`;
      default: return eq`${ARROW[op]} ( ${who(a[0])} )`;
    }
  }
  function tally([op, s, ...a]) {
    if (op === "of") return sum(set(s), crim(a[0]));
    const [label, other, direction] = a, beside = crim(other, eq`p ${ARROW[direction]}`);
    return sum(set(s), label === "any" ? beside : eq`${crim(label)} · ${beside}`);
  }
  const test = (left, [op, n]) => (op === "odd" ? eq`${left} ≡ 1 ( mod 2 )` : op === "even" ? eq`${left} ≡ 0 ( mod 2 )`
    : eq`${left} ${{ "=": "=", ">=": "≥", "<=": "≤" }[op]} ${n}`);

  function lines([op, ...a]) {
    switch (op) {
      case "nothing": return [];
      case "is": return [eq`${crim("criminal", who(a[0]))} = ${a[1] === "criminal" ? 1 : 0}`];
      case "size": return a[0][0] === "and" && a[0][1][0] === "one" ? [eq`${who(a[0][1][1])} ∈ ${set(a[0][2])}`] : [eq`| ${set(a[0])} | = ${a[1]}`];
      case "count": return [test(tally(a[0]), a[1])];
      case "more": return [eq`${tally(a[0])} > ${tally(a[1])}`];
      case "equal": return [eq`${tally(a[0])} = ${tally(a[1])}`];
      case "and": return a.flatMap(lines);
      case "if": return [eq`${lines(a[0])[0]} ⇒ ${lines(a[1])[0]}`];
      case "connected": return [eq`{ p ∈ ${set(a[0])} : ${crim(a[1])} = 1 } '~is~connected~and~not~empty`];
      case "units": {
        const [kind, label, q, how] = a, each = test(sum(eq`U`, crim(label)), q);
        if (how === "each") return [eq`∀ U ∈ ${family(kind)} : ${each}`];
        const number = eq`| { U ∈ ${family(kind)} : ${each} } |`;
        return how[0] === "only" ? [test(sum(unit(kind, how[1]), crim(label)), q), eq`${number} = 1`] : [test(number, how)];
      }
      case "most": {
        const [kind, which, label] = a, mine = unit(kind, which);
        return [eq`${sum(mine, crim(label))} > ${sum(eq`U`, crim(label))}`, eq`∀ U ∈ ${family(kind)} , U ≠ ${mine.cloneNode(true)}`];
      }
      default: return [];
    }
  }
  return lines(meaning);
}
/** The contradiction behind a proof: the cited clues cannot hold together with the opposite label. */
export function proofMath(names, person, label) {
  const clues = names.map((n) => sub("φ", name(n))).reduce((x, y) => eq`${x} ∧ ${y}`);
  const x = (is) => (is ? sub("x", name(person)) : eq`¬ ${sub("x", name(person))}`), criminal = label === "criminal";
  return [eq`K ∧ ${clues} ∧ ${x(!criminal)} ⊢ ⊥`, eq`∴ '~ ${x(criminal)}`];
}
