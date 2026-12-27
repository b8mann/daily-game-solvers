/**
 * Scores readings as a yes/no test. Positive means a real clue. A misread clue counts twice: as a false positive,
 * because a wrong meaning got through, and as a false negative, because the right one didn't.
 */
export function confusion({ right, wrong, declined, missed, refused, noise, noiseRead }) {
  const tp = right, fn = wrong + declined + missed + refused, fp = wrong + noiseRead, tn = noise - noiseRead;
  return { tp, fp, fn, tn, precision: tp / (tp + fp), recall: tp / (tp + fn), f1: (2 * tp) / (2 * tp + fp + fn), specificity: tn / noise };
}
export const percent = (x) => `${(100 * x).toFixed(1)}%`;
