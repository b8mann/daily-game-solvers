import { Grid, SIZE } from "../engines/clues/grid.js";
import { Parser } from "../engines/clues/parser.js";
import { Solver } from "../engines/clues/solver.js";
import { enterOwn } from "./clues-own.js";
import { button, count, h, list, plural, today } from "./dom.js";
import { aiReadings, aiResults, clueBoards, clueRules } from "./data.js";
import { suspects } from "./suspects.js";
import { clueMath, proofMath } from "./clue-math.js";
import { formula } from "./math.js";
import { cluesNotes } from "./notes.js";
import { proofView } from "./proof.js";
import { aiExamples } from "./clue-reader.js";
import { page, player, playing, say } from "./page.js";

/** `from` is { seed } for a generated board or { ready } for a finished one. */
function make(from, rules) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./clues-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { resolve(e.data); worker.terminate(); };
    worker.onerror = (e) => { reject(new Error(e.message)); worker.terminate(); };
    worker.postMessage({ ...from, rules });
  });
}

const time = (ms) => (ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)} ms` : `${(ms / 1000).toFixed(2)} s`);

export async function mount(root) {
  const [rules, showcase] = await Promise.all([clueRules(), clueBoards()]);
  const DAILY = { id: "today", name: "Today's board", title: "Today's 20 suspects", from: { seed: `clues ${today()}` } };
  const RANDOM = { id: "random", name: "Random board", title: "20 new suspects" };
  const BOARDS = [DAILY, ...showcase.map(({ id, title, about, ...ready }) => ({ id, name: title, title, about, from: { ready } })), RANDOM];
  let running, puzzle, walk, chosen = DAILY, asked = 0;
  ({ puzzle, walk } = await make(DAILY.from, rules));
  const ui = page(root, "Clues by Sam solver", cluesNotes());
  const name = (p) => puzzle.people[p].name;
  const quote = (p) => {
    const grid = new Grid(puzzle.people);
    return h("blockquote", h("b", name(p)), puzzle.clues[p], formula(...clueMath(grid, new Parser(grid, rules).parse(puzzle.clues[p], p).meaning)));
  };

  // On a phone the cards are too small for their clues while the solver plays: tapping one shows its clue below the board.
  ui.stage.addEventListener("click", (e) => {
    const card = e.target.closest("div.card");
    if (!matchMedia("(max-width: 860px)").matches || !card?.querySelector("q:not(.later)") || !card.closest(".watching")) return;
    const p = [...card.parentElement.children].indexOf(card);
    running.aside({ note: "On the card", title: `${name(p)}'s clue`, body: [quote(p), button("Back to the step", "arrow-counter-clockwise", () => running.again())] });
  });

  const board = (view) => suspects({ people: puzzle.people, clues: puzzle.clues, ...view });

  async function pick(next) {
    const mine = ++asked;
    running?.stop();
    const made = await make(next.from ?? { seed: `clues ${Math.random()}` }, rules);
    if (mine !== asked || !root.isConnected) return;
    ({ puzzle, walk } = made);
    chosen = next;
    watch();
  }
  const setup = () => {
    const error = h("p.error", { role: "alert" });
    const fresh = button("New board", "shuffle", () => change("random"));
    const change = (id) => {
      fresh.disabled = true;
      pick(BOARDS.find((b) => b.id === id)).catch(() => { fresh.disabled = false; error.textContent = "That board didn't load. Try again."; });
    };
    ui.setup.replaceChildren(h("div.pick", h("label", { for: "board" }, "Board"), h("select", { id: "board", onchange: (e) => change(e.currentTarget.value) },
      BOARDS.map((b) => h("option", { value: b.id, selected: b === chosen }, b.name)))),
    fresh,
    button("Enter your own", "pencil-simple", () => { asked++; running?.stop(); enterOwn(ui, rules, () => watch()); }),
    button("Clues read by AI", "lightbulb", () => {
      const mine = ++asked;
      running?.stop();
      Promise.all([aiReadings(), aiResults()]).then(([all, results]) => { if (mine === asked && root.isConnected) aiExamples(ui, rules, all, results, () => watch(), () => enterOwn(ui, rules, () => watch())); },
        () => { error.textContent = "The examples didn't load. Try again."; });
    }), error);
  };

  function watch() {
    running?.stop();
    setup();
    const { steps } = walk;
    const clock = (ms) => h("p.clock", "Time to solve ", h("b", time(ms)), ms < walk.ms && ` of ${time(walk.ms)}`);
    running = player(ui.controls, { kinds: steps.map((s) => s.label ?? "clue"), titles: steps.map((s) => (s.kind === "clue" ? `${name(s.person)}'s clue` : `${name(s.person)} is ${s.label}`)),
      reasons: steps.map((s) => (s.kind === "clue" ? `Becomes ${plural(s.own.clauses, "clause")}` : `Proved by ${list(s.because.map((p) => `${name(p)}'s`))} ${s.because.length === 1 ? "clue" : "clues"}`)), onTry: play, show: (k) => {
      const known = new Map([[puzzle.start, puzzle.labels[puzzle.start]]]);
      for (const s of steps.slice(0, k)) if (s.kind === "proof") known.set(s.person, s.label);
      if (!k) {
        ui.stage.replaceChildren(board({ known, target: puzzle.start }));
        say(ui.words, { title: chosen.title, body: [
          chosen.about && h("p", chosen.about),
          h("p", "Each is innocent or a criminal, and every open card gives a true clue."),
          h("p", "The solver never guesses. It turns the clues into clauses of logic. To prove a verdict, it assumes the opposite and follows the clauses until they contradict each other. Only then is the card marked."),
          h("p.clock", "Time to solve ", h("b", time(walk.ms))),
          h("p.fine", "Measured just now on your device. It covers reading the clues, turning them into clauses and finding every proof.")] });
        return;
      }
      const s = steps[k - 1], note = `Step ${k} of ${steps.length}`;
      if (s.kind === "clue") {
        ui.stage.replaceChildren(board({ known, evidence: [s.person] }));
        say(ui.words, { note, title: `Read ${name(s.person)}'s clue`, body: [quote(s.person),
          h("p", `That becomes ${plural(s.own.clauses, "clause")}${s.own.helpers ? `, with ${plural(s.own.helpers, "helper symbol")} for counting` : ""}.`),
          h("p.big", h("b", count(s.total.clauses)), " clauses to reason with so far."), clock(s.ms)] });
        return;
      }
      ui.stage.replaceChildren(board({ known, target: s.person, evidence: s.because }));
      say(ui.words, { note, title: [`${name(s.person)} must be `, h("mark", { class: s.label }, s.label)], body: [
        h("p", `With the cards already open, ${s.because.length === 1 ? "this clue proves it" : `these ${s.because.length} clues prove it together`}:`),
        s.because.map(quote), proofView(s.proof, name, s.person, s.label), formula(...proofMath(s.because.map(name), name(s.person), s.label)),
        known.size === SIZE && h("p.done", "Every suspect is settled."),
        clock(known.size === SIZE ? walk.ms : s.ms)].flat() });
    } });
  }

  function play() {
    const grid = new Grid(puzzle.people), parser = new Parser(grid, rules), solver = new Solver(grid);
    let at = null, slips = 0;
    const open = (p) => {
      solver.tellLabel(p, puzzle.labels[p]);
      if (puzzle.clues[p]) solver.tellClue(p, parser.parse(puzzle.clues[p], p).meaning);
    };
    open(puzzle.start);
    const draw = (message, evidence = []) => {
      ui.stage.replaceChildren(board({ known: solver.known, target: at, evidence, onpick: (p) => { at = p; draw(); } }));
      const left = SIZE - solver.known.size;
      say(ui.words, message ?? (left === 0 ? { title: "Case closed", body: [h("p", slips ? `Solved with ${plural(slips, "guess", "guesses")} turned back.` : "Solved without a single guess.")] }
        : { title: at === null ? "Pick a suspect" : `What is ${name(at)}?`, body: [h("p", `${left} left. A verdict only counts if the clues on the open cards prove it.`)] }));
      const said = [...solver.known.keys()].filter((p) => puzzle.clues[p] && !evidence.includes(p));
      ui.words.querySelector(".explain").append(h("ul.open-clues", said.reverse().map((p) => h("li", h("b", name(p)), puzzle.clues[p]))));
      verdicts.forEach((b) => { b.disabled = at === null; });
    };
    const answer = (label) => {
      const proved = solver.deduce().get(at);
      if (proved === label) {
        open(at);
        const p = at;
        at = null;
        draw(solver.known.size < SIZE ? { title: [`${name(p)} is `, h("mark", { class: label }, label)], body: [h("p", puzzle.clues[p] ? "Their clue is now on their card." : "They have no clue to add.")] } : undefined);
      } else {
        slips++;
        draw({ title: proved ? "The clues say otherwise" : "Not proved yet", body: [h("p", proved ? `Check the clues about ${name(at)} again.` : `The open clues allow both answers for ${name(at)}. Look for someone else first.`)] });
      }
    };
    const verdicts = [button("Innocent", "check-circle", () => answer("innocent"), "innocent"), button("Criminal", "x-circle", () => answer("criminal"), "criminal")];
    playing(ui.controls, h("div.verdicts", verdicts), h("div.buttons", button("Hint", "lightbulb", () => {
      const next = [...solver.deduce()][0];
      if (!next) return;
      const because = solver.explain(...next);
      at = next[0];
      draw({ note: "Hint", title: `Look at ${name(at)}`, body: [h("p", because.length === 1 ? "This clue settles it:" : `These ${because.length} clues settle it together:`), ...because.map(quote)] }, because);
    }, "go"), button("Watch the solver", "play", () => watch(), "try")));
    draw();
  }

  watch();
  return () => { asked++; running?.stop(); };
}
