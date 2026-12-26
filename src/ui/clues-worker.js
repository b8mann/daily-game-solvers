import { generate } from "../engines/clues/generate.js";
import { walkthrough } from "../engines/clues/solver.js";
import { seeded } from "../engines/random.js";

onmessage = ({ data: { seed, rules } }) => {
  const puzzle = generate(seeded(seed), rules);
  postMessage({ puzzle, walk: walkthrough(puzzle, rules) });
};
