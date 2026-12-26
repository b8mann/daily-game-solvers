/**
 * Reads the generator's sentences straight off the board, as a person would. It shares nothing with the
 * solver, its rules file or its grid, so it can catch a rule that means the wrong thing.
 */
const LETTERS = "ABCD", BESIDE = { above: [-1, 0], below: [1, 0], "to the left of": [0, -1], "to the right of": [0, 1] };

/** Whether `speaker`'s sentence is true when person i has labels[i]. Throws if it doesn't know the sentence. */
export function isTrue(text, speaker, people, labels) {
  const cards = people.map((p, i) => ({ ...p, i, row: Math.floor(i / 4), col: i % 4, label: labels[i] }));
  const find = (name) => (name === "I" ? cards[speaker] : cards.find((c) => c.name === name));
  const near = (a) => cards.filter((b) => b !== a && Math.abs(a.row - b.row) < 2 && Math.abs(a.col - b.col) < 2);
  const are = (list, label) => list.filter((c) => c.label === label.replace(/s$/, ""));
  const row = (n) => cards.filter((c) => c.row === Number(n) - 1), col = (l) => cards.filter((c) => c.col === LETTERS.indexOf(l));
  const border = (c) => c.row === 0 || c.row === 4 || c.col === 0 || c.col === 3;
  const together = (list) => {
    const seen = new Set(list.slice(0, 1));
    for (const a of seen) for (const b of list) if (Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1) seen.add(b);
    return seen.size === list.length;
  };
  const place = (t) => {
    let m;
    if (t === "on the edges") return cards.filter(border);
    if (t === "in the corners") return cards.filter((c) => (c.row === 0 || c.row === 4) && (c.col === 0 || c.col === 3));
    if ((m = t.match(/^in row (\d)$/))) return row(m[1]);
    if ((m = t.match(/^in column (\w)$/))) return col(m[1]);
    if ((m = t.match(/^neighboring (\w+)$/))) return near(find(m[1]));
    if ((m = t.match(/^(above|below|to the left of|to the right of) (\w+)$/))) {
      const [dr, dc] = BESIDE[m[1]], a = find(m[2]);
      return cards.filter((c) => (dr ? c.col === a.col && (c.row - a.row) * dr > 0 : c.row === a.row && (c.col - a.col) * dc > 0));
    }
    throw new Error(`Unknown place: ${t}`);
  };
  const T = "(criminals?|innocents?)", tests = [
    [`There (?:is|are) exactly (\\d) ${T} (.+)`, (n, t, p) => are(place(p), t).length === Number(n)],
    [`There (?:is|are) at least (\\d) ${T} (.+)`, (n, t, p) => are(place(p), t).length >= Number(n)],
    [`There's an odd number of ${T} (.+)`, (t, p) => are(place(p), t).length % 2 === 1],
    [`There are more ${T} in row (\\d) than row (\\d)`, (t, a, b) => are(row(a), t).length > are(row(b), t).length],
    [`There are more ${T} in column (\\w) than column (\\w)`, (t, a, b) => are(col(a), t).length > are(col(b), t).length],
    [`There's an equal number of ${T} in rows (\\d) and (\\d)`, (t, a, b) => are(row(a), t).length === are(row(b), t).length],
    [`There is only one ${T} (\\w+)`, (t, job) => are(cards.filter((c) => c.profession === job), t).length === 1],
    [`(\\w+) (?:has|have) exactly (\\d) ${T} neighbors?`, (a, n, t) => are(near(find(a)), t).length === Number(n)],
    [`(\\w+) has more ${T} neighbors than (\\w+)`, (a, t, b) => are(near(find(a)), t).length > are(near(find(b)), t).length],
    [`(\\w+) and (\\w+) have (\\d) ${T} neighbors? in common`, (a, b, n, t) => are(near(find(a)).filter((c) => near(find(b)).includes(c)), t).length === Number(n)],
    [`(\\w+) and I have an equal number of ${T} neighbors`, (a, t) => are(near(find(a)), t).length === are(near(find("I")), t).length],
    [`(\\w+) is one of (\\w+)'s (\\d) ${T} neighbors`, (a, b, n, t) => are(near(find(b)), t).includes(find(a)) && are(near(find(b)), t).length === Number(n)],
    [`All ${T} (.+) are connected`, (t, p) => are(place(p), t).length > 0 && together(are(place(p), t))],
    [`Both ${T} in row (\\d) are connected`, (t, r) => are(row(r), t).length === 2 && together(are(row(r), t))],
    [`Only 1 of the (\\d) ${T} in row (\\d) is on the edges`, (n, t, r) => are(row(r), t).length === Number(n) && are(row(r), t).filter(border).length === 1],
    [`Each row has at least 1 ${T}`, (t) => [1, 2, 3, 4, 5].every((r) => are(row(r), t).length > 0)],
    [`Only one row has exactly (\\d) ${T}`, (n, t) => [1, 2, 3, 4, 5].filter((r) => are(row(r), t).length === Number(n)).length === 1],
    [`Row (\\d) is the only row with exactly (\\d) ${T}`, (r, n, t) => [1, 2, 3, 4, 5].filter((q) => are(row(q), t).length === Number(n)).join() === r],
    [`Column (\\w) has more ${T} than any other column`, (l, t) => [...LETTERS].every((k) => k === l || are(col(l), t).length > are(col(k), t).length)],
    [`Only 1 (\\w+) has an innocent directly (above|below|to the left of|to the right of) them`, (job, d) => cards.filter((c) => c.profession === job
      && cards.some((o) => o.row === c.row + BESIDE[d][0] && o.col === c.col + BESIDE[d][1] && o.label === "innocent")).length === 1],
  ];
  for (const [pattern, test] of tests) {
    const m = text.match(new RegExp(`^${pattern}$`));
    if (m) return test(...m.slice(1));
  }
  throw new Error(`Unknown sentence: ${text}`);
}
