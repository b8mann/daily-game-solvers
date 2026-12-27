/** Loads the labelled clues. All of them were written for this project; none come from the game. */
import { readFileSync } from "node:fs";
import { Grid } from "../../src/engines/clues/grid.js";
import { Parser } from "../../src/engines/clues/parser.js";
import { meaningOf } from "../../src/engines/clues/reader.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const board = (names, jobs) => new Grid(names.split(" ").map((name, i) => ({ name, profession: jobs.split(" ")[i] })));
export const rules = JSON.parse(read("../../data/clue-rules.json"));
export const BOARDS = {
  A: board("Ada Ben Cleo Dev Elif Finn Gita Hugo Iris Juan Kofi Lena Milo Nora Omar Pia Quin Rosa Seth Tara",
    "baker baker pilot nurse nurse pilot baker judge judge coder coder nurse pilot judge coder baker nurse pilot judge coder"),
  B: board("Amir Bea Cai Dora Emil Fay Gus Hana Ivo Jade Kai Lola Mei Noah Otto Priya Rafa Suki Theo Vera",
    "farmer singer guard farmer clerk guard painter singer painter clerk farmer guard singer painter clerk farmer guard singer painter clerk"),
};

/** Each case has `want`: a meaning, or "cant_tell", or "no_clue". */
export function cases(split) {
  let tag;
  return read(`./${split}.txt`).split("\n").filter(Boolean).flatMap((line, i) => {
    if (line.startsWith("#")) { tag = line.slice(2); return []; }
    const [who, text, gold] = line.split(" | "), [b, name] = who.split(" "), grid = BOARDS[b], speaker = grid.index.get(name.toLowerCase());
    const want = gold === "?" ? "cant_tell" : gold === "-" ? "no_clue" : meaningOf(gold.split(". "), new Parser(grid, rules));
    if (!want || speaker === undefined) throw new Error(`${split} line ${i + 1}: the rules can't read "${gold}"`);
    return [{ id: `${split}-${i + 1}`, tag, grid, speaker, text, gold, want }];
  });
}

/** The clues recorded for the site's examples. */
export const demos = () => JSON.parse(read("./demos.json")).map((d) => ({ ...d, text: d.clue, grid: BOARDS[d.board], speaker: BOARDS[d.board].index.get(d.person.toLowerCase()) }));
