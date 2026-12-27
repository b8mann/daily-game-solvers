/** Clues read by a language model: recorded examples, and live ones with the visitor's own key. */
import { claude, MODEL, ReaderError } from "../engines/clues/claude.js";
import { Grid } from "../engines/clues/grid.js";
import { Parser, UnknownClue } from "../engines/clues/parser.js";
import { checkLogic, readLogic } from "../engines/clues/logic.js";
import { Solver } from "../engines/clues/solver.js";
import { clueMath, proofMath } from "./clue-math.js";
import { button, h } from "./dom.js";
import { formula } from "./math.js";
import { playing, say } from "./page.js";
import { proofView } from "./proof.js";
import { suspects } from "./suspects.js";

// The visitor's key. It lives in this variable only, so closing or reloading the tab forgets it.
let key = "";

const NO_CLUE = "The AI says this is only chatter, so there is nothing for the solver to use.";
const CANT_TELL = "The AI can't tell exactly what this clue means, so the solver ignores it. A guess could prove the wrong person guilty.";
const said = (name, clue) => h("blockquote", h("b", name), clue);
const reading = (sentences) => h("ul.reading", sentences.map((s) => h("li", `${s}.`)));

/** A saved rule as people would write it: "nobody around [person] broke the law". */
export const ruleText = ({ pattern }) => {
  const slots = { q: "how many", n: "number", prof: "profession", col: "column", dir: "direction", label: "criminal or innocent" };
  return pattern.replace(/\(\?:is\|are\)/g, "is").replace(/\(\?:has\|have\)/g, "has").replace(/\(\?:persons\?\|people\)/g, "people").replace(/neighbou\?rs\?/g, "neighbors")
    .replace(/(\{label\d?\})s\?/g, "$1").replace(/s\?/g, "s").replace(/an\?/g, "a").replace(/\\([()])/g, "$1").replace(/\{([a-z]+)\d?\}/g, (_, s) => `[${slots[s] ?? s}]`);
};
const ruleList = (rules) => h("ul.reading", rules.map((r) => h("li", h("code", ruleText(r)))));

/** Reads one typed-in clue. `use` gets the meaning the player confirmed (["nothing"] for chatter) and any rules to save. */
export function askClaude(ui, { grid, rules, person, clue, back, use }) {
  const name = grid.people[person].name, stop = new AbortController();
  const leave = () => { stop.abort(); back(); };
  const cancel = (text = "Cancel") => button(text, null, leave);
  const show = (title, body, ...buttons) => { say(ui.words, { title, body: [said(name, clue), ...body] }); playing(ui.controls, h("div.buttons", buttons)); };

  function enterKey(problem = "") {
    const input = h("input.text", { type: "password", id: "api-key", autocomplete: "off", spellcheck: "false", placeholder: "sk-ant-..." });
    const go = () => { key = input.value.trim(); if (key) ask(); };
    show("Ask AI to read this clue", [
      h("p", "The solver's sentence rules don't cover this clue. Claude can translate it into logic, and into a rule for reading the same wording next time. You check its reading before it counts."),
      h("form.ask", { onsubmit: (e) => { e.preventDefault(); go(); } }, h("label", { for: "api-key" }, "Your Claude API key"), h("div.row", input), h("p.error", { role: "alert" }, problem)),
      h("p.fine", "The key stays in this tab's memory and is sent only to Anthropic, along with the board and this clue. It's never saved, and closing or reloading the tab forgets it. Your Anthropic account pays for the request."),
    ], button("Read the clue", "play", go, "go"), cancel());
    input.focus();
  }

  async function ask() {
    show("Reading the clue...", [h("p", { role: "status" }, `Asking ${MODEL}.`)], cancel());
    let got;
    try {
      got = await readLogic(claude(key, stop.signal), clue, person, grid, rules);
    } catch (e) {
      if (stop.signal.aborted) return;
      if (!(e instanceof ReaderError)) throw e;
      return enterKey(e.message);
    }
    if (stop.signal.aborted) return;
    const again = button("Ask again", "arrow-counter-clockwise", ask);
    const other = button("Use another key", "pencil-simple", () => { key = ""; enterKey(); });
    if (got.kind === "no_clue") return show("Nothing to use here", [h("p", NO_CLUE)], button("Agree, it's chatter", "check-circle", () => use(["nothing"], []), "go"), again, cancel("Back"));
    if (got.kind === "cant_tell") return show("The AI can't tell", [h("p", CANT_TELL)], again, other, cancel("Back"));
    if (got.kind === "rejected") return show("That reading didn't pass the checks", [h("p", `The AI gave a reading, but ${got.why}. So it was thrown away.`)], again, other, cancel("Back"));
    const saves = got.learned.length > 0;
    show("Is this what the clue says?", [h("p", "The AI's logic says:"), reading(got.sentences), formula(...clueMath(grid, got.meaning)),
      saves && [h("p", `It also wrote ${got.learned.length === 1 ? "a rule" : "rules"} for this wording:`), ruleList(got.learned)],
      h("p", `Check every name, number and place. If the reading is wrong, the solver will prove wrong things from it.${saves ? " A saved rule stays in this browser and reads the same wording again without AI." : ""}`)].flat(),
    button(saves ? "Yes, and save the rule" : "Yes, use it", "check-circle", () => use(got.meaning, got.learned), "go"),
    saves && button("Yes, for this clue only", null, () => use(got.meaning, [])), again, cancel("No, ignore it"));
  }

  if (key) ask(); else enterKey();
}

/** Recorded answers that anyone can click through without a key. */
export function aiExamples(ui, rules, { model, date, examples }, leave, own) {
  const show = (e) => {
    const grid = new Grid(e.people), parser = new Parser(grid, rules), solver = new Solver(grid), name = (p) => grid.people[p].name;
    const clues = grid.people.map((_, p) => (p === e.person ? e.clue : undefined)), known = new Map(e.cards.map((c) => [c.person, c.label]));
    let alone;
    try { alone = parser.parse(e.clue, e.person).skipped.length ? "take it for chatter and skip it" : null; } catch (x) { if (!(x instanceof UnknownClue)) throw x; alone = "can't read it"; }
    const got = checkLogic(e.answer, e.clue, e.person, grid, rules), body = [said(name(e.person), e.clue), alone && h("p", `The solver's own sentence rules ${alone}.`)];
    let next;
    if (got.kind === "read") {
      for (const c of e.cards) solver.tellLabel(c.person, c.label);
      solver.tellClue(e.person, got.meaning);
      const moves = [...solver.deduce()];
      next = moves[0];
      body.push(h("p", "The AI's logic says:"), reading(got.sentences), formula(...clueMath(grid, got.meaning)));
      if (got.learned.length) body.push(h("p", "And its rule for reading this wording again without AI:"), ruleList(got.learned));
      if (next) body.push(h("h3", `So ${name(next[0])} must be ${next[1] === "criminal" ? "a criminal" : "innocent"}`), proofView(solver.prove(...next, [e.person]), name, ...next), formula(...proofMath([name(e.person)], name(next[0]), next[1])),
        moves.length > 1 && h("p", `The same clue also settles ${moves.slice(1).map(([p]) => name(p)).join(", ")}.`));
    } else body.push(h("p", got.kind === "no_clue" ? NO_CLUE : got.kind === "cant_tell" ? CANT_TELL : `The AI gave a reading, but ${got.why}. So it was thrown away.`));
    ui.stage.replaceChildren(suspects({ people: grid.people, clues, known, target: next?.[0], evidence: [e.person] }));
    say(ui.words, { note: `Recorded example, ${model}, ${date}`, title: "A clue the rules can't read", body: [...body,
      h("p.fine", "The AI's answer was recorded and is replayed here. The proof is worked out now, in your browser. The AI only translates the clue. The solver does all the proving.")] });
  };
  ui.setup.replaceChildren(h("div.pick", h("label", { for: "example" }, "Clue"), h("select", { id: "example", onchange: (x) => show(examples[x.currentTarget.value]) },
    examples.map((e, i) => h("option", { value: i }, `${e.people[e.person].name}: "${e.clue}"`)))), button("Back to generated boards", "arrow-counter-clockwise", leave));
  playing(ui.controls, h("div.buttons", button("Try your own clue", "pencil-simple", own, "go")));
  show(examples[0]);
}
