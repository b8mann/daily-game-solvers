import { Grid, SIZE } from "../engines/clues/grid.js";
import { Contradiction, readPeople, solveCards } from "../engines/clues/own.js";
import { button, h, plural } from "./dom.js";
import { clueMath, proofMath } from "./clue-math.js";
import { formula } from "./math.js";
import { playing, say } from "./page.js";
import { proofView } from "./proof.js";
import { suspects } from "./suspects.js";
import { describe, rulesUsed } from "../engines/clues/logic.js";
import { askClaude, ruleText } from "./clue-reader.js";

const BOARD = "clues-own", SAVED = "clues-saved-rules";
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, state) => { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* private browsing: nothing is kept */ } };

/** Type in the board you are playing. Names first, then each card as it opens. `leave` goes back. */
export function enterOwn(ui, rules, leave) {
  let { names = "", cards = [] } = load(BOARD) ?? {}, learned = load(SAVED);
  if (!Array.isArray(learned)) learned = [];
  const keep = () => save(BOARD, { names, cards });
  const learn = (list) => { learned = list; save(SAVED, learned); };
  const quit = () => button("Back to generated boards", "arrow-counter-clockwise", leave);

  function people() {
    ui.setup.replaceChildren(quit());
    const error = h("p.error", { role: "status" });
    const area = h("textarea", { id: "names", rows: 9, spellcheck: "false", placeholder: "Ada, baker\nBen, pilot\nCleo, nurse", value: names, oninput: draw });
    const next = button("Next: open cards", "play", () => { cards = []; keep(); solve(); }, "go");
    function draw() {
      if (area.value !== names) { names = area.value; keep(); }
      const read = readPeople(names);
      error.textContent = names.trim() ? read.error ?? "" : "";
      next.disabled = Boolean(read.error);
      const shown = [...read.people.slice(0, SIZE)];
      while (shown.length < SIZE) shown.push({ name: "\u2013", profession: "" });
      ui.stage.replaceChildren(suspects({ people: shown, known: new Map() }));
    }
    say(ui.words, { title: "Who is on the board?", body: [
      h("label", { for: "names" }, "Type all 20 people, one per line, left to right and top to bottom."), area, error,
      h("p.note", "What you type stays in this browser, unless you ask AI to read a clue. Then the board and that clue go to Anthropic."),
      learned.length > 0 && h("details", h("summary", `${plural(learned.length, "clue rule")} saved from AI readings`), h("ul.reading", learned.map((r) => h("li", h("code", ruleText(r)), " ", button("Forget", null, () => { learn(learned.filter((x) => x !== r)); people(); }))))) ] });
    playing(ui.controls, h("div.buttons", next));
    draw();
  }

  function solve() {
    const { people: all } = readPeople(names), name = (p) => all[p].name;
    const clueOf = (p) => cards.find((c) => c.person === p)?.clue;
    const quote = (p) => {
      const mine = cards.find((c) => c.person === p)?.reading, saved = result?.bySaved.includes(p), told = mine ?? (saved && result.meanings.get(p));
      return h("blockquote", h("b", name(p)), clueOf(p), told && told[0] !== "nothing" && h("p.read-as", h("b", saved ? "Read by a saved AI rule" : "Read by AI, confirmed by you"), `${describe(result?.solver.grid ?? new Grid(all), told).join(". ")}.`));
    };
    ui.setup.replaceChildren(button("Undo last card", "arrow-counter-clockwise", () => { cards.pop(); keep(); solve(); }),
      button("Change names", "pencil-simple", people), quit());
    ui.setup.firstChild.disabled = !cards.length;
    const said = all.map((_, p) => clueOf(p)), known = new Map(cards.map((c) => [c.person, c.label]));

    let result;
    try {
      result = solveCards(all, cards, rules, learned);
    } catch (e) {
      if (!(e instanceof Contradiction)) throw e;
      ui.stage.replaceChildren(suspects({ people: all, clues: said, known, evidence: [cards.at(-1).person] }));
      say(ui.words, { title: "Something doesn't add up", body: [h("p", `These cards can't all be true. ${name(cards.at(-1).person)}'s card was the last one added, so check its verdict and clue first.`),
        learned.length > 0 && h("p", "A rule saved from an AI reading may also have misread a clue. You can forget saved rules under Change names."),
        clueOf(cards.at(-1).person) && quote(cards.at(-1).person)] });
      return playing(ui.controls, h("div.buttons", button("Undo last card", "arrow-counter-clockwise", () => { cards.pop(); keep(); solve(); }, "go")));
    }
    const { solver, unread, skipped, bySaved, meanings } = result, moves = [...solver.deduce()], done = known.size === SIZE;

    function open(p, label) {
      ui.stage.replaceChildren(suspects({ people: all, clues: said, known, target: p }));
      const text = h("textarea", { id: "clue", rows: 3, spellcheck: "false", value: clueOf(p) });
      const add = (l) => { cards = [...cards.filter((c) => c.person !== p), { person: p, label: l, clue: text.value.trim() }]; keep(); solve(); };
      say(ui.words, { title: `${known.has(p) ? "Edit" : "Open"} ${name(p)}'s card`, body: [
        h("label", { for: "clue" }, "Type the clue on the card. Leave it empty if the card has no real clue."), text,
        label && h("p", `The solver proved ${name(p)} ${label === "criminal" ? "is a criminal" : "is innocent"}.`)] });
      const verdict = (l, title, i) => button(title, i, () => add(l), l);
      const both = [verdict("innocent", "Innocent", "check-circle"), verdict("criminal", "Criminal", "x-circle")];
      playing(ui.controls, h("div.verdicts", label ? both.filter((b) => b.classList.contains(label)) : both), h("div.buttons", button("Cancel", null, () => solve())));
      text.focus();
    }

    const next = moves[0], because = next ? solver.explain(...next) : [];
    ui.stage.replaceChildren(suspects({ people: all, clues: said, known, target: next?.[0], evidence: because, pickKnown: true,
      onpick: (p) => open(p, known.has(p) ? undefined : solver.deduce().get(p)) }));
    const byAi = (p) => button("Ask AI to read it", "lightbulb", () => askClaude(ui, { grid: solver.grid, rules, person: p, clue: clueOf(p), back: (missed) => { if (missed) { cards = cards.map((c) => (c.person === p ? { ...c, missed } : c)); keep(); } solve(); },
      use: (reading, fresh) => { cards = cards.map((c) => (c.person === p ? { ...c, reading, missed: undefined } : c)); keep(); if (fresh.length) learn([...learned, ...fresh]); solve(); } }));
    const forget = (p) => button("Wrong? Forget the rule", "x-circle", () => { const used = rulesUsed(learned, clueOf(p), p, solver.grid, rules); learn(learned.filter((r) => !used.includes(r))); solve(); });
    const missed = (p) => cards.find((c) => c.person === p)?.missed;
    const why = (p) => ({ declined: "The AI couldn't tell what it means.", refused: "The AI's reading didn't pass our checks." }[missed(p)] ?? "It doesn't fit the solver's rules.");
    const lost = (p) => [h("p.error", h("b", "Clue not read. "), `${why(p)} The solver goes without what ${name(p)} said, so it may get stuck. Select the card to reword it, or ask AI.`), quote(p), byAi(p)];
    const warn = [...unread.map(lost),
      ...skipped.map((p) => (missed(p) ? lost(p) : [h("p.note", h("b", "Taken as no clue. "), `The rules found nothing about criminals or innocents in some or all of what ${name(p)} said. If there is a clue in it, ask AI to read it.`), quote(p), byAi(p)])),
      ...bySaved.map((p) => [h("p.note", h("b", "Clue read by a saved rule. "), `The solver read ${name(p)}'s clue with a rule saved from an earlier AI reading. Check that it's right.`), quote(p), forget(p)])].flat();
    if (done) say(ui.words, { title: "Every suspect is settled", body: warn });
    else if (!cards.length) say(ui.words, { title: "Open the first card", body: [h("p", "Select the card that starts face up in your game, then give its verdict and clue.")] });
    else if (next) {
      const [p, label] = next;
      say(ui.words, { note: `${plural(moves.length, "card")} can be proved now`, title: [`${name(p)} must be `, h("mark", { class: label }, label)], body: [
        h("p", `With the cards already open, ${because.length === 1 ? "this clue proves it" : `these ${because.length} clues prove it together`}:`),
        ...because.map((q) => { const b = quote(q); b.append(formula(...clueMath(solver.grid, meanings.get(q)))); return b; }),
        proofView(solver.prove(p, label, because), name, p, label), formula(...proofMath(because.map(name), name(p), label)), ...warn] });
    } else say(ui.words, { title: "Nothing is proved yet", body: [h("p", "Everyone left could still be either, as far as the open clues say. Check that every open card's clue is in."), ...warn] });
    playing(ui.controls, h("div.buttons", next && button(`Open ${name(next[0])}'s card`, "play", () => open(...next), "go")));
  }

  if (cards.length && !readPeople(names).error) solve();
  else people();
}
