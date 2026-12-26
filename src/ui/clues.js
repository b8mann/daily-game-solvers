import { Grid, SIZE } from "../engines/clues/grid.js";
import { Parser } from "../engines/clues/parser.js";
import { Solver } from "../engines/clues/solver.js";
import { button, count, h, icon, plural, today } from "./dom.js";
import { clueRules } from "./data.js";
import { page, player, playing, say } from "./page.js";

function make(seed, rules) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./clues-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { resolve(e.data); worker.terminate(); };
    worker.onerror = (e) => { reject(new Error(e.message)); worker.terminate(); };
    worker.postMessage({ seed, rules });
  });
}

export async function mount(root) {
  const rules = await clueRules();
  let running, puzzle, walk;
  const daily = `clues ${today()}`;
  ({ puzzle, walk } = await make(daily, rules));
  const ui = page(root, "Clues by Sam solver");
  const name = (p) => puzzle.people[p].name;
  const quote = (p) => h("blockquote", h("b", name(p)), puzzle.clues[p]);
  const other = { innocent: "a criminal", criminal: "innocent" };

  function board({ known, target, evidence = [], onpick }) {
    return h("div.suspects", h("div.letters", { "aria-hidden": "true" }, [..."ABCD"].map((l) => h("span", l))),
      h("div.numbers", { "aria-hidden": "true" }, [1, 2, 3, 4, 5].map((n) => h("span", String(n)))),
      h("div.cards", { role: "group", "aria-label": "Suspects" }, puzzle.people.map((p, i) => {
        const l = known.get(i), cls = [l ?? "unknown", i === target ? "target" : "", evidence.includes(i) ? "evidence" : ""].join(" ");
        const inside = [l && icon(l === "innocent" ? "check-circle" : "x-circle"), h("b", p.name), h("span", p.profession), h("span.hidden", l ?? "not known yet")];
        return onpick && !l ? h("button.card", { type: "button", class: cls, onclick: () => onpick(i) }, inside) : h("div.card", { class: cls }, inside);
      })));
  }

  const setup = () => ui.setup.replaceChildren(button("New board", "shuffle", async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    running?.stop();
    try {
      ({ puzzle, walk } = await make(`clues ${Math.random()}`, rules));
      watch();
    } finally { b.disabled = false; }
  }));

  function watch(isDaily = false) {
    running?.stop();
    setup();
    const { steps } = walk;
    running = player(ui.controls, { kinds: steps.map((s) => s.label ?? "clue"), onTry: play, show: (k) => {
      const known = new Map([[puzzle.start, puzzle.labels[puzzle.start]]]);
      for (const s of steps.slice(0, k)) if (s.kind === "proof") known.set(s.person, s.label);
      if (!k) {
        ui.stage.replaceChildren(board({ known, target: puzzle.start }));
        say(ui.words, { title: isDaily ? "Today's 20 suspects" : "20 new suspects", body: [
          h("p", "Each is innocent or a criminal, and every open card gives a true clue."),
          h("p", "That makes 1,048,576 possible boards. The solver crosses out the ones each clue rules out. When everyone left agrees about a suspect, that card is proved.")] });
        return;
      }
      const s = steps[k - 1], note = `Step ${k} of ${steps.length}`;
      if (s.kind === "clue") {
        ui.stage.replaceChildren(board({ known, evidence: [s.person] }));
        say(ui.words, { note, title: `Read ${name(s.person)}'s clue`, body: [quote(s.person),
          h("p.big", h("b", count(s.after)), s.after === 1 ? " board still fits" : " boards still fit", s.before > s.after ? `, down from ${count(s.before)}.` : ".")] });
        return;
      }
      ui.stage.replaceChildren(board({ known, target: s.person, evidence: s.because }));
      say(ui.words, { note, title: [`${name(s.person)} must be `, h("mark", { class: s.label }, s.label)], body: [
        h("p", `Suppose ${name(s.person)} were ${other[s.label]}. With the cards already open, ${s.because.length === 1 ? "this clue could not be true" : `these ${s.because.length} clues could not all be true`}:`),
        s.because.map(quote),
        h("p.big", h("b", count(s.boards)), ` of 1,048,576 ${s.boards === 1 ? "boards still fits" : "boards still fit"}.`),
        known.size === SIZE && h("p.done", "Every suspect is settled.")].flat() });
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
    const clueList = () => h("div.cluelist", { tabindex: 0, role: "group", "aria-label": "Open clues" }, [...solver.clues.keys()].reverse().map(quote));
    const draw = (message, evidence = []) => {
      ui.stage.replaceChildren(board({ known: solver.known, target: at, evidence, onpick: (p) => { at = p; draw(); } }));
      const left = SIZE - solver.known.size;
      say(ui.words, message ?? (left === 0 ? { title: "Case closed", body: [h("p", slips ? `Solved with ${plural(slips, "guess", "guesses")} turned back.` : "Solved without a single guess.")] }
        : { title: at === null ? "Pick a suspect" : `What is ${name(at)}?`, body: [h("p", `${left} left. A verdict only counts if the open clues prove it.`), clueList()] }));
      verdicts.forEach((b) => { b.disabled = at === null; });
    };
    const answer = (label) => {
      const proved = solver.deduce().get(at);
      if (proved === label) {
        open(at);
        const p = at;
        at = null;
        draw(solver.known.size < SIZE ? { title: [`${name(p)} is `, h("mark", { class: label }, label)], body: [h("p", puzzle.clues[p] ? "Their clue is now open." : "They have no clue to add."), clueList()] } : undefined);
      } else {
        slips++;
        draw({ title: proved ? "The clues say otherwise" : "Not proved yet", body: [h("p", proved ? `Check the clues about ${name(at)} again.` : `The open clues allow both answers for ${name(at)}. Look for someone else first.`), clueList()] });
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

  watch(true);
  return () => running?.stop();
}
