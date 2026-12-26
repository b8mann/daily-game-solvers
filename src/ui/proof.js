/** Writes out a proof by contradiction from solver.prove(). */
import { h, list } from "./dom.js";

const be = (label) => (label === "criminal" ? "a criminal" : "innocent");

/** A clause: at least one of these is true. A name means "is a criminal". Struck literals are already false. */
function clause(literals, name, left) {
  return h("p.clause", literals.flatMap((x, i) => {
    const not = x < 0 && "\u00ac", who = name(Math.abs(x) - 1);
    return [i > 0 && " \u2228 ", x === left ? h("mark", { class: x > 0 ? "criminal" : "innocent" }, not, who) : [not, h("s", who)]];
  }));
}

export function proofView(proof, name, person, label) {
  const says = (clues) => `${list(clues.map((c) => `${name(c)}'s`))} ${clues.length === 1 ? "clue" : "clues together"}`;
  const verb = (clues) => (clues.length === 1 ? "leaves" : "leave");
  const lines = ({ steps, end, split, cases }) => [
    ...steps.map((s) => h("li", `${says(s.clues)} ${verb(s.clues)} one option: ${name(s.person)} is ${be(s.label)}.`,
      clause(s.clause, name, (s.label === "criminal" ? 1 : -1) * (s.person + 1)))),
    end && h("li", `${says(end.clues)} ${verb(end.clues)} no option at all. Contradiction.`, clause(end.clause, name)),
    cases && h("li", `${name(split)} has to be one or the other, and both fail.`,
      cases.map((c, i) => [h("p.case", `If ${name(split)} is ${be(i ? "innocent" : "criminal")}:`), h("ol", lines(c))])),
  ];
  const opposite = label === "criminal" ? "innocent" : "criminal";
  return h("ol.proof", h("li", `Suppose ${name(person)} is ${be(opposite)}. This is only for the proof. Nothing is marked on the board.`), lines(proof),
    h("li", `So the assumption is false, and ${name(person)} is ${be(label)}.`));
}
