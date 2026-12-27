/** Turns recorded answers into the site's examples:  node eval/clues/record.js claude-haiku-5-5 */
import { readFileSync, writeFileSync } from "node:fs";
import { demos } from "./cases.js";

const model = process.argv[2], run = JSON.parse(readFileSync(new URL(`./answers/demos-${model}.json`, import.meta.url)));
const at = (grid, name) => grid.index.get(name.toLowerCase());
const examples = demos().map((d) => ({ id: d.id, people: d.grid.people, person: d.speaker, clue: d.clue,
  cards: d.cards.map((c) => ({ person: at(d.grid, c.person), label: c.label })), answer: run.answers[d.id].answer }));
writeFileSync(new URL("../../data/ai-readings.json", import.meta.url), `${JSON.stringify({ model, date: run.date, examples }, null, 1)}\n`);
