/** Guess a word from "before" and "after". Ported from originals/Alphaguesser.py. */

/** The part of a sorted list strictly between two words. Either bound may be missing. */
export function between(words, after, before) {
  return words.filter((w) => (!after || w > after) && (!before || w < before));
}

/** The middle word, which halves what is left. */
export const middle = (words) => words[(words.length - 1) >> 1];

/** Where the answer is compared with a guess. */
export const compare = (answer, guess) => (answer === guess ? "found" : answer > guess ? "after" : "before");

/** Halves the list until it lands on the answer: [{ guess, result, before, lo, hi, mid, ... }]. */
export function walkthrough(answer, words) {
  if (!words.includes(answer)) return null;
  const steps = [];
  let lo = 0, hi = words.length - 1;
  for (;;) {
    const mid = (lo + hi) >> 1, guess = words[mid], result = compare(answer, guess);
    steps.push({ guess, result, before: hi - lo + 1, lo, hi, mid, low: lo / words.length, high: (hi + 1) / words.length, at: mid / words.length });
    if (result === "found") return steps;
    if (result === "after") lo = mid + 1;
    else hi = mid - 1;
  }
}
