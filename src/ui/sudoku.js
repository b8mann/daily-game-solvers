import { seeded } from "../engines/random.js";
import { PEERS, UNITS, conflicts, generate, nextStep, solutions, walkthrough } from "../engines/sudoku.js";
import { button, h, list, today } from "./dom.js";
import { eq, formula } from "./math.js";
import { sudokuNotes } from "./notes.js";
import { page, player, playing, say } from "./page.js";

const where = (c) => `row ${Math.floor(c / 9) + 1}, column ${(c % 9) + 1}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const commas = (list) => list.flatMap((v, i) => (i ? [",", String(v)] : [String(v)]));

/** The words and the cells to point at for one step. */
function reason(board, s) {
  if (s.because === "only-option") {
    const seen = [...new Set(s.cells.map((c) => board[c]))].sort();
    return { title: ["Only ", h("mark", String(s.value)), " fits here"], cells: s.cells,
      text: `${cap(where(s.cell))} already sees ${list(seen)} in its row, column and box. That leaves ${s.value}.`,
      math: [eq`D ( c ) = { 1 , … , 9 } ∖ { ${commas(seen)} } = { ${s.value} }`] };
  }
  if (s.because === "only-place") {
    const open = s.cells.filter((c) => !board[c] && c !== s.cell);
    const blockers = [...board.keys()].filter((c) => board[c] === s.value && open.some((o) => PEERS[o].includes(c)));
    return { title: ["The ", h("mark", String(s.value)), ` in ${s.unit} goes here`], cells: blockers, unit: s.cells,
      text: open.length ? `${cap(s.unit)} still needs a ${s.value}. Every other empty cell in it already shares a row, column or box with one of the marked ${s.value}s.`
        : `This is the last empty cell in ${s.unit}.`,
      math: [eq`| { c ∈ U : ${s.value} ∈ D ( c ) } | = 1 '~~~ U = ${`'${s.unit.replace(" ", "~")}`}`] };
  }
  return { title: ["It has to be ", h("mark", String(s.value))], cells: [],
    text: `No single rule settles ${where(s.cell)}, so this step uses the full search. It covered every branch and found no solution with ${list(s.ruledOut, "or")} here.`,
    math: [eq`D ( c ) = { ${commas([...s.ruledOut, s.value].sort())} }`, eq`f ( c ) ∉ { ${commas(s.ruledOut)} } ⇒ f ( c ) = ${s.value}`] };
}

function grid({ board, given, mark = {}, onpick }) {
  const bad = new Set(mark.bad ?? []);
  return h("div.sudoku", { role: "group", "aria-label": "Sudoku board" }, board.map((v, c) => {
    const cls = [given[c] ? "given" : "", c === mark.target ? "target" : "", mark.cells?.includes(c) ? "evidence" : "",
      mark.unit?.includes(c) ? "unit" : "", bad.has(c) ? "bad" : "", c % 9 === 2 || c % 9 === 5 ? "edge-r" : "", [2, 5].includes(Math.floor(c / 9)) ? "edge-b" : ""].join(" ");
    const name = `${cap(where(c))}, ${v || "empty"}${given[c] ? ", given" : ""}`;
    return onpick ? h("button.cell", { type: "button", class: cls, "aria-label": name, "data-cell": c, onclick: () => onpick(c) }, v ? String(v) : "")
      : h("div.cell", { class: cls, "aria-label": name, role: "img" }, v ? String(v) : "");
  }));
}

export function mount(root) {
  const ui = page(root, "Sudoku solver", sudokuNotes());
  let puzzle, solution, running, keys = null;
  const listen = (fn) => {
    if (keys) removeEventListener("keydown", keys);
    keys = fn;
    if (fn) addEventListener("keydown", fn);
  };
  const fresh = (seed) => { ({ puzzle, solution } = generate(seeded(seed), 30)); watch(seed === `sudoku ${today()}`); };
  const setup = () => ui.setup.replaceChildren(button("New puzzle", "shuffle", () => fresh(`sudoku ${Math.random()}`)),
    button("Enter your own", "pencil-simple", enter));

  function watch(daily = false) {
    running?.stop();
    listen(null);
    setup();
    const { steps } = walkthrough(puzzle);
    const boards = [puzzle];
    for (const s of steps) boards.push(boards.at(-1).with(s.cell, s.value));
    running = player(ui.controls, { kinds: steps.map((s) => s.because), titles: steps.map((s) => `${s.value} at row ${Math.floor(s.cell / 9) + 1}, col ${(s.cell % 9) + 1}`),
      reasons: steps.map((s) => (s.because === "only-option" ? "Only number that fits" : s.because === "only-place" ? `Only place in ${s.unit}` : "Settled by the full search")), onTry: () => play(puzzle), show: (k) => {
      if (!k) {
        ui.stage.replaceChildren(grid({ board: puzzle, given: puzzle }));
        say(ui.words, { title: daily ? "Today's sudoku" : "A sudoku to solve", body: [
          h("p", `${steps.length} empty cells. The solver looks for a cell with one possible number, then for a number with one possible place. When neither works, it uses the result of a full search.`)] });
        return;
      }
      const s = steps[k - 1], r = reason(boards[k - 1], s);
      ui.stage.replaceChildren(grid({ board: boards[k], given: puzzle, mark: { target: s.cell, cells: r.cells, unit: r.unit } }));
      say(ui.words, { note: `Step ${k} of ${steps.length}`, title: r.title, body: [h("p", r.text), formula(...r.math), k === steps.length && h("p.done", "Solved.")] });
    } });
  }

  /** Shared by playing and typing in a puzzle: a selected cell, number keys and arrow keys. */
  function editor({ board, given, status, buttons }) {
    let at = board.findIndex((v) => !v);
    const pad = h("div.pad", [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => h("button", { type: "button", onclick: () => put(v) }, String(v))),
      button("Clear", "eraser", () => put(0)));
    const draw = (mark = {}, message) => {
      const focus = ui.stage.contains(document.activeElement);
      ui.stage.replaceChildren(grid({ board, given, mark: { target: at, bad: conflicts(board), ...mark }, onpick: (c) => { at = c; draw(); } }));
      if (focus) ui.stage.querySelector(`[data-cell="${at}"]`)?.focus();
      say(ui.words, message ?? status(board));
    };
    function put(v) {
      if (at < 0 || given[at]) return;
      board[at] = v;
      draw();
    }
    listen((e) => {
      if (e.target.closest?.("input, a") || e.metaKey || e.ctrlKey || e.altKey) return;
      const move = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (move) { at = (at + move + 81) % 81; draw(); e.preventDefault(); }
      else if (/^[1-9]$/.test(e.key)) put(Number(e.key));
      else if (["Backspace", "Delete", "0"].includes(e.key)) { put(0); e.preventDefault(); }
    });
    playing(ui.controls, pad, h("div.buttons", buttons({ draw, pick: (c) => { at = c; } })));
    draw();
  }

  function play(start) {
    running?.stop();
    const board = [...start];
    editor({ board, given: puzzle, status: (b) => {
      const left = b.filter((v) => !v).length, wrong = conflicts(b).length;
      if (!left && !wrong) return { title: "Solved", body: [h("p", "Every row, column and box is complete.")] };
      return { title: "Your turn", body: [h("p", wrong ? "The marked numbers clash. Two of the same number share a row, column or box."
        : `${left} cells left. Pick a cell, then a number. Ask for a hint and the solver explains one move.`)] };
    }, buttons: ({ draw, pick }) => [
      button("Hint", "lightbulb", () => {
        const slip = board.findIndex((v, c) => v && v !== solution[c]);
        if (slip >= 0) {
          pick(slip);
          return draw({ bad: [slip] }, { title: "Fix this one first", body: [h("p", `The ${board[slip]} in ${where(slip)} is wrong, so nothing after it can be trusted.`)] });
        }
        const s = nextStep(board, solution);
        if (!s) return;
        const r = reason(board, s);
        pick(s.cell);
        draw({ cells: r.cells, unit: r.unit }, { note: "Hint", title: r.title, body: [h("p", r.text), formula(...r.math)] });
      }, "go"),
      button("Watch the solver", "play", () => watch(), "try")] });
  }

  function enter() {
    running?.stop();
    ui.setup.replaceChildren(button("Cancel", "arrow-counter-clockwise", () => watch()));
    const board = Array(81).fill(0);
    let error = null;
    editor({ board, given: Array(81).fill(0), status: () => {
      const e = error;
      error = null;
      return { title: "Enter your puzzle", body: [h("p", "Pick a cell and type its number. Leave the blanks empty."), e && h("p.error", { role: "alert" }, e)] };
    }, buttons: ({ draw }) => [button("Solve it", "play", () => {
      const w = board.filter(Boolean).length < 17 ? { error: "few" } : walkthrough(board);
      if (w.error) {
        error = { few: "That needs more numbers. No sudoku with fewer than 17 has a single answer.", conflict: "Two of the same number share a row, column or box. Fix the marked cells.",
          none: "This puzzle has no answer. Check for a mistyped number.", many: "This puzzle has more than one answer. Check for a missing number." }[w.error];
        return draw();
      }
      if (board.every(Boolean)) { error = "This one is already full."; return draw(); }
      puzzle = [...board];
      [solution] = solutions(puzzle, 1);
      watch();
    }, "go")] });
  }

  fresh(`sudoku ${today()}`);
  return () => { running?.stop(); listen(null); };
}
