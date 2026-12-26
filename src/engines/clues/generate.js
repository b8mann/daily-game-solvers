/** Makes original deduction boards. Nothing here is copied from another game's puzzles. */
import { Grid, NEIGHBORS, SIZE, bits, peopleIn, step } from "./grid.js";
import { compile } from "./meaning.js";
import { Parser } from "./parser.js";
import { Solver } from "./solver.js";

const NAMES = ("Ada Ben Cleo Dev Elif Finn Gita Hugo Iris Juan Kofi Lena Milo Nora Omar Pia Quin Rosa Seth Tara Uma Vik Wren Xena "
  + "Yusuf Zoe Amir Bea Cai Dora Emil Fay Gus Hana Ivo Jade Kai Lola Mei Noah Otto Priya Rafa Suki Theo Vera Yara").split(" ");
const JOBS = "baker pilot nurse judge coder farmer painter guard singer clerk".split(" ");

/** 20 people in name order: 5 professions, 4 people each. */
export function people(random) {
  const names = random.shuffle(NAMES).slice(0, SIZE).sort();
  const jobs = random.shuffle(random.shuffle(JOBS).slice(0, 5).flatMap((j) => [j, j, j, j]));
  return names.map((name, i) => ({ name, profession: jobs[i] }));
}

function sentence(random, grid, speaker) {
  const { choice, below } = random;
  const t = choice(["criminal", "innocent"]);
  const [p, p2] = random.shuffle(grid.people.map((x) => x.name).filter((n) => n !== grid.people[speaker].name));
  // Someone who really is next to p2, and isn't the speaker.
  const near2 = grid.people[choice(peopleIn(NEIGHBORS[grid.index.get(p2.toLowerCase())] & ~(1 << speaker)))].name;
  const n = 1 + below(3), m = 1 + below(4);
  const [r, r2] = random.shuffle([1, 2, 3, 4, 5]), [c, c2] = random.shuffle(["A", "B", "C", "D"]);
  const job = choice(grid.professions), s = (k) => (k === 1 ? "" : "s"), is = (k) => (k === 1 ? "is" : "are");
  const at = grid.index.get(p.toLowerCase());
  const lines = [["above", `above ${p}`], ["below", `below ${p}`], ["left", `to the left of ${p}`], ["right", `to the right of ${p}`]]
    .filter(([d]) => step(at, d) !== null).map(([, text]) => text);
  const place = choice([`in row ${r}`, `in column ${c}`, "on the edges", "in the corners", `neighboring ${p}`, ...lines]);
  const beside = choice(["above", "below", "to the left of", "to the right of"]);
  return choice([
    () => `There ${is(n)} exactly ${n} ${t}${s(n)} ${place}`,
    () => `There ${is(n)} at least ${n} ${t}${s(n)} ${place}`,
    () => `There's an odd number of ${t}s ${place}`,
    () => `There are more ${t}s in row ${r} than row ${r2}`,
    () => `There are more ${t}s in column ${c} than column ${c2}`,
    () => `There's an equal number of ${t}s in rows ${r} and ${r2}`,
    () => `There is only one ${t} ${job}`,
    () => `I have exactly ${m} ${t} neighbor${s(m)}`,
    () => `${p} has exactly ${m} ${t} neighbor${s(m)}`,
    () => `${p} has more ${t} neighbors than ${p2}`,
    () => `${p} and ${p2} have ${n} ${t} neighbor${s(n)} in common`,
    () => `${p} and I have an equal number of ${t} neighbors`,
    () => `${near2} is one of ${p2}'s ${m + 1} ${t} neighbors`,
    () => `All ${t}s ${place} are connected`,
    () => `Both ${t}s in row ${r} are connected`,
    () => `Only 1 of the ${m + 1} ${t}s in row ${r} is on the edges`,
    () => `Each row has at least 1 ${t}`,
    () => `Only one row has exactly ${n} ${t}${s(n)}`,
    () => `Row ${r} is the only row with exactly ${n} ${t}${s(n)}`,
    () => `Column ${c} has more ${t}s than any other column`,
    () => `Only 1 ${job} has an innocent directly ${beside} them`,
  ])();
}

function attempt(random, rules) {
  const grid = new Grid(people(random)), parser = new Parser(grid, rules), solver = new Solver(grid);
  const world = random.below(1 << SIZE), start = random.below(SIZE);
  const label = (p) => ((world >> p) & 1 ? "criminal" : "innocent");
  const clues = Array(SIZE).fill(null), used = new Set(), queue = [start];
  solver.tellLabel(start, label(start));
  while (queue.length && solver.known.size < SIZE) {
    const p = queue.shift();
    let best = null;
    for (let tries = 0, tested = 0; tries < 400 && tested < 12; tries++) {
      const text = sentence(random, grid, p);
      if (used.has(text)) continue;
      const { meaning } = parser.parse(text, p);
      if (!compile(grid, meaning)(world)) continue;
      // "All criminals here are connected" is true of a single criminal, but nobody would say it.
      if (meaning[0] === "connected" && bits((meaning[2] === "criminal" ? world : ~world) & grid.members(meaning[1])) < 2) continue;
      tested++;
      solver.tellClue(p, meaning);
      const gain = solver.deduce();
      solver.dropClue(p);
      if (gain.size && (!best || gain.size < best.gain.size)) best = { text, meaning, gain };
    }
    if (!best) continue;
    clues[p] = best.text;
    used.add(best.text);
    solver.tellClue(p, best.meaning);
    for (const [q, l] of best.gain) {
      solver.tellLabel(q, l);
      queue.push(q);
    }
  }
  return solver.known.size === SIZE ? { people: grid.people, labels: grid.people.map((_, p) => label(p)), clues, start } : null;
}

/** { people, labels, clues, start }. Every card can be proved in some order; no guessing is needed. */
export function generate(random, rules) {
  for (;;) {
    const made = attempt(random, rules);
    if (made) return made;
  }
}
