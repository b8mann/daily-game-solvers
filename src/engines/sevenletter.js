/** Seven-letter word finder. Ported from originals/Spelling_Bee.py. */
export const isPangram = (word, letters) => [...letters].every((l) => word.includes(l));

export function score(word, letters) {
  if (word.length === 4) return 1;
  return word.length + (isPangram(word, letters) ? 7 : 0);
}

/** Every word made only of `letters` that uses the first one, the center. */
export function solve(letters, words) {
  const allowed = new Set(letters);
  return words
    .filter((w) => w.length >= 4 && w.includes(letters[0]) && [...w].every((l) => allowed.has(l)))
    .sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}

/** A puzzle with at least one pangram and a sensible number of common words. */
export function generate(random, common, { min = 20, max = 60 } = {}) {
  const sets = [...new Set(common.filter((w) => w.length >= 7 && !w.includes("s") && new Set(w).size === 7)
    .map((w) => [...new Set(w)].sort().join("")))];
  for (;;) {
    const set = [...random.choice(sets)];
    for (const center of random.shuffle(set)) {
      const letters = center + random.shuffle(set.filter((l) => l !== center)).join("");
      const found = solve(letters, common).length;
      if (found >= min && found <= max) return letters;
    }
  }
}

/** The same search one rule at a time: [{ rule, count, sample }], then the words themselves. */
export function walkthrough(letters, words) {
  const allowed = new Set(letters), steps = [];
  let left = words;
  const keep = (rule, test) => {
    const out = left.filter((w) => !test(w));
    left = left.filter(test);
    steps.push({ rule, count: left.length, removed: out.length, sample: out.filter((_, i) => i % Math.ceil(out.length / 6) === 0) });
  };
  keep("length", (w) => w.length >= 4);
  keep("center", (w) => w.includes(letters[0]));
  keep("letters", (w) => [...w].every((l) => allowed.has(l)));
  const found = solve(letters, left);
  return { start: words.length, steps, words: found, pangrams: found.filter((w) => isPangram(w, letters)) };
}
