/** Five-letter word game. Ported from originals/Wordle.py. */
export const ABSENT = 0, RIGHT = 1, ELSEWHERE = 2;

/** Marks for each letter of a guess. Repeated letters are only marked as often as they occur. */
export function mark(answer, guess) {
  const out = Array(5).fill(ABSENT), left = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) out[i] = RIGHT;
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (out[i] !== RIGHT && left[guess[i]]) {
      out[i] = ELSEWHERE;
      left[guess[i]]--;
    }
  }
  return out;
}

/** The words that would have given exactly these marks. `turns` is [{ guess, marks }]. */
export function candidates(words, turns) {
  return words.filter((w) => turns.every((t) => mark(w, t.guess).every((m, i) => m === t.marks[i])));
}

/** Candidates, best guess first: common letters in common places, with repeats marked down. */
export function rank(words) {
  const freq = Array.from({ length: 5 }, () => ({}));
  for (const w of words) for (let i = 0; i < 5; i++) freq[i][w[i]] = (freq[i][w[i]] ?? 0) + 1;
  const score = (w) => [...w].reduce((s, l, i) => s + freq[i][l] / words.length, 0) / (6 - new Set(w).size);
  return words.map((w) => [w, score(w)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w);
}

/**
 * Finds a known answer the way a player would, and records each turn:
 * { guess, marks, before, after, next }, where `next` is the best few words still possible.
 */
export function walkthrough(answer, words) {
  let left = words.includes(answer) ? words : [...words, answer];
  const turns = [];
  for (;;) {
    const guess = rank(left)[0], marks = mark(answer, guess), before = left.length;
    left = candidates(left, [{ guess, marks }]);
    turns.push({ guess, marks, before, after: left.length, next: rank(left).slice(0, 8) });
    if (guess === answer) return turns;
  }
}
