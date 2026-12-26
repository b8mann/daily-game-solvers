/** Sudoku. A board is 81 numbers, left to right then top to bottom, with 0 for empty. */
const ROWS = [], COLS = [], BOXES = [];
for (let i = 0; i < 9; i++) {
  ROWS.push([...Array(9).keys()].map((k) => i * 9 + k));
  COLS.push([...Array(9).keys()].map((k) => k * 9 + i));
  BOXES.push([...Array(9).keys()].map((k) => (Math.floor(i / 3) * 3 + Math.floor(k / 3)) * 9 + (i % 3) * 3 + (k % 3)));
}
export const UNITS = [...ROWS.map((cells, i) => ({ name: `row ${i + 1}`, cells })),
  ...COLS.map((cells, i) => ({ name: `column ${i + 1}`, cells })),
  ...BOXES.map((cells, i) => ({ name: `box ${i + 1}`, cells }))];
export const PEERS = [...Array(81).keys()].map((c) =>
  [...new Set(UNITS.filter((u) => u.cells.includes(c)).flatMap((u) => u.cells))].filter((x) => x !== c));

export function options(board, cell) {
  if (board[cell]) return [];
  const used = new Set(PEERS[cell].map((p) => board[p]));
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => !used.has(v));
}

/** Cells that break a rule. */
export function conflicts(board) {
  return [...board.keys()].filter((c) => board[c] && PEERS[c].some((p) => board[p] === board[c]));
}

/** Up to `limit` solutions. Tries the cell with the fewest options first. */
export function solutions(board, limit = 2, order = (v) => v) {
  if (conflicts(board).length) return [];
  const b = [...board], out = [];
  const search = () => {
    let cell = -1, best = null;
    for (let c = 0; c < 81; c++) {
      if (b[c]) continue;
      const o = options(b, c);
      if (!best || o.length < best.length) { cell = c; best = o; }
      if (o.length < 2) break;
    }
    if (cell < 0) { out.push([...b]); return; }
    for (const v of order(best)) {
      b[cell] = v;
      search();
      b[cell] = 0;
      if (out.length >= limit) return;
    }
  };
  search();
  return out;
}

/** One provable move and why, or null when only a deeper argument would do. */
export function hint(board) {
  for (let c = 0; c < 81; c++) {
    const o = board[c] ? [] : options(board, c);
    if (o.length === 1) return { cell: c, value: o[0], because: "only-option", cells: PEERS[c].filter((p) => board[p]) };
  }
  for (const { name, cells } of UNITS) {
    for (let v = 1; v <= 9; v++) {
      const at = cells.filter((c) => options(board, c).includes(v));
      if (at.length === 1) return { cell: at[0], value: v, because: "only-place", unit: name, cells };
    }
  }
  return null;
}

/** A puzzle with one solution, and that solution. Removes givens in opposite pairs. */
export function generate(random, givens = 32) {
  const [solution] = solutions(Array(81).fill(0), 1, (v) => random.shuffle(v));
  const puzzle = [...solution];
  let left = 81;
  for (const c of random.shuffle([...Array(41).keys()])) {
    if (left <= givens) break;
    const pair = [...new Set([c, 80 - c])], saved = pair.map((p) => puzzle[p]);
    pair.forEach((p) => { puzzle[p] = 0; });
    if (solutions(puzzle).length === 1) left -= pair.length;
    else pair.forEach((p, i) => { puzzle[p] = saved[i]; });
  }
  return { puzzle, solution };
}

/**
 * One certain move for any solvable board. When no single rule settles a cell, it takes the
 * tightest cell and shows that every other option leads to a dead end.
 */
export function nextStep(board, solution) {
  const easy = hint(board);
  if (easy) return easy;
  let cell = -1, best = null;
  for (let c = 0; c < 81; c++) {
    const o = options(board, c);
    if (!board[c] && (!best || o.length < best.length)) { cell = c; best = o; }
  }
  if (cell < 0) return null;
  return { cell, value: solution[cell], because: "others-fail", ruledOut: best.filter((v) => v !== solution[cell]), cells: PEERS[cell].filter((p) => board[p]) };
}

/** { steps, solution }, or { error } when there is no answer or more than one. */
export function walkthrough(puzzle) {
  if (conflicts(puzzle).length) return { error: "conflict" };
  const found = solutions(puzzle, 2);
  if (found.length !== 1) return { error: found.length ? "many" : "none" };
  const board = [...puzzle], steps = [];
  for (let s = nextStep(board, found[0]); s; s = nextStep(board, found[0])) {
    board[s.cell] = s.value;
    steps.push(s);
  }
  return { steps, solution: found[0] };
}
