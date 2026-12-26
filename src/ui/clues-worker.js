import { generate } from "../engines/clues/generate.js";
import { walkthrough } from "../engines/clues/solver.js";
import { seeded } from "../engines/random.js";

/** Solves a ready-made puzzle, or makes one from a seed first. */
onmessage = ({ data: { seed, ready, rules } }) => {
  const puzzle = ready ?? generate(seeded(seed), rules);
  postMessage({ puzzle, walk: walkthrough(puzzle, rules) });
};
