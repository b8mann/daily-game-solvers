/**
 * Five-letter word game, played by looking ahead. A guess is worth what it costs to finish the
 * game afterwards, summed over every word still possible:
 *
 *   cost(S) = |S| + min over guesses g of the sum of cost(S_m), for each set of marks m except "all right"
 *
 * where S_m is the part of S that would give g the marks m. cost(S) / |S| is the average number of guesses.
 */
const ALL_RIGHT = 121; // 1 + 3 + 9 + 27 + 81: five letters in the right place

/** The marks of a guess as one number from 0 to 242, a base-3 digit per letter. Same rules as mark(). */
export function code(answer, guess) {
  let out = 0, used = 0;
  for (let i = 0, d = 1; i < 5; i++, d *= 3) if (answer.charCodeAt(i) === guess.charCodeAt(i)) { out += d; used |= 1 << i; }
  const right = used;
  for (let i = 0, d = 1; i < 5; i++, d *= 3) {
    if (right & (1 << i)) continue;
    for (let j = 0; j < 5; j++) {
      if (!(used & (1 << j)) && answer.charCodeAt(j) === guess.charCodeAt(i)) { out += 2 * d; used |= 1 << j; break; }
    }
  }
  return out;
}

/** The fewest guesses that could finish n words: one of them now, all the rest on the next guess. */
const floor = (n) => 2 * n - 1;
const SPREAD = Float64Array.from({ length: 5000 }, (_, s) => (s ? s * Math.log2(s) : 0));

/**
 * Finds the best guess for a small set of words by checking every guess, so the answer is exact.
 * `width` tries only that many of the most promising guesses instead, and `inner` does the same for the
 * guesses after it. The cost is then the best found, which may be above the true one.
 * Returns { guess, cost }.
 */
export function bestGuess(words, guesses, width = Infinity, inner = Infinity) {
  const n = words.length;
  if (n <= 2) return { guess: words[0], cost: floor(n) };
  // A word that is still possible comes first, so it wins ties.
  const inside = new Set(words), all = [...words, ...guesses.filter((g) => !inside.has(g))];
  const table = new Uint8Array(all.length * n);
  for (let g = 0, k = 0; g < all.length; g++) for (let i = 0; i < n; i++) table[k++] = code(words[i], all[g]);
  const memo = new Map(), size = new Uint16Array(243);

  const keep = (key, best) => {
    memo.set(key, best);
    return best;
  };
  function split(g, set) {
    const parts = new Map();
    for (const i of set) {
      const m = table[g * n + i];
      if (m === ALL_RIGHT) continue;
      const part = parts.get(m);
      if (part) part.push(i);
      else parts.set(m, [i]);
    }
    return [...parts.values()].sort((a, b) => b.length - a.length);
  }

  function solve(set, limit) {
    const count = set.length;
    if (count <= 2) return { g: set[0], cost: floor(count) };
    const key = String.fromCharCode(...set), seen = memo.get(key);
    if (seen) return seen;
    // The least each guess could cost, from the sizes of the parts alone. It is exact when no part is over 2.
    const hopes = [];
    let pair;
    for (let g = 0; g < all.length; g++) {
      const from = g * n;
      let least = count, rough = 0, largest = 0;
      for (let k = 0; k < count; k++) {
        const m = table[from + set[k]];
        if (m === ALL_RIGHT) continue;
        const s = ++size[m];
        least += s === 1 ? 1 : 2;
        rough += SPREAD[s] - SPREAD[s - 1];
        if (s > largest) largest = s;
      }
      for (let k = 0; k < count; k++) size[table[from + set[k]]] = 0;
      if (largest === count) continue;
      // Nothing beats telling every word apart with a word that could be the answer. Next best is one guess
      // more: such a word that leaves a single pair, or else any other word that tells them all apart.
      if (largest <= 2 && least === floor(count)) return keep(key, { g, cost: least });
      if (largest <= 2 && least === floor(count) + 1) {
        if (g >= n) return keep(key, { g: pair ?? g, cost: least });
        pair ??= g;
      }
      hopes.push({ g, least, rough });
    }
    hopes.sort((a, b) => a.least + a.rough * 0.12 - b.least - b.rough * 0.12 || a.g - b.g);
    let best = { g: -1, cost: Infinity };
    for (const { g, least } of limit < Infinity ? hopes.slice(0, limit) : hopes) {
      if (least >= best.cost) continue;
      const parts = split(g, set);
      if (parts.length === 1 && parts[0].length === count) continue;
      let total = least;
      for (const part of parts) {
        if (part.length > 2) total += solve(part, inner).cost - floor(part.length);
        if (total >= best.cost) break;
      }
      if (total < best.cost) best = { g, cost: total };
    }
    return keep(key, best);
  }
  const { g, cost } = solve(words.map((_, i) => i), width);
  return { guess: all[g], cost };
}
/** The words split by the marks each would give the guess, as a map from code to words. */
export function groups(words, guess) {
  const parts = new Map();
  for (const w of words) {
    const m = code(w, guess);
    if (parts.has(m)) parts.get(m).push(w);
    else parts.set(m, [w]);
  }
  return parts;
}

/**
 * Finds a known answer, one record per turn: { guess, marks, before, after, next, sizes, average, inside }.
 * `sizes` are the sizes of the groups the guess splits the words into, largest first. `average` is how
 * many guesses it expects to need, this one included. `inside` says whether the guess could be the answer.
 *
 * `opening` holds the first guess and the replies to each set of marks, from tools/build-opening.js. Once it
 * runs out, every guess is checked here.
 */
export function lookAhead(answer, words, guesses, opening) {
  const listed = words.includes(answer);
  let left = listed ? words : [...words, answer], reply = [opening.guess, opening.cost, opening.replies];
  const turns = [];
  for (;;) {
    const stored = Boolean(reply);
    let guess, cost;
    if (reply) [guess, cost, reply] = reply;
    else ({ guess, cost } = bestGuess(left, guesses));
    const parts = groups(left, guess), m = code(answer, guess), before = left.length;
    const marks = Array.from({ length: 5 }, (_, i) => Math.floor(m / 3 ** i) % 3);
    // The stored costs leave out a word that isn't on the list.
    const average = stored && !listed ? null : cost / before;
    const inside = left.includes(guess), found = guess === answer;
    left = parts.get(m);
    turns.push({ guess, marks, before, after: left.length, next: left.slice(0, 12), sizes: [...parts.values()].map((p) => p.length).sort((a, b) => b - a), average, inside });
    if (found) return turns;
    reply = reply?.[m];
  }
}
