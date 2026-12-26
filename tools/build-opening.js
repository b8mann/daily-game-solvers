/**
 * Builds data/five-opening.json: the first guess for the look-ahead Wordle method, and a second guess for
 * each set of marks, plus a third where many words are left, since those are slow to work out. Usage: node tools/build-opening.js [openers] [width] [final width]
 *
 * It takes the openers that leave the fewest bits of doubt, tries `width` second guesses after each, and
 * tries `final width` after the best three. Later guesses are narrowed too while it compares, then the costs of
 * the chosen guesses are worked out exactly. So it can miss a better opener or second guess, but never
 * reports a cost that isn't real.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { bestGuess, code, groups } from "../src/engines/fiveletter-tree.js";

const read = (f) => readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8").split("\n").filter((w) => w.length === 5);
const guesses = read("words.txt"), words = read("common.txt");

if (!isMainThread) {
  parentPort.on("message", ({ opener, marks, width, exact }) => {
    const part = groups(words, opener).get(marks);
    let { guess, cost } = bestGuess(part, guesses, width, 6);
    const replies = {};
    if (exact) {
      cost = part.length;
      for (const [m, p] of groups(part, guess)) {
        if (m === code(guess, guess)) continue;
        const then = bestGuess(p, guesses);
        cost += then.cost;
        if (p.length >= 8) replies[m] = [then.guess, then.cost];
      }
    }
    parentPort.postMessage({ opener, marks, reply: Object.keys(replies).length ? [guess, cost, replies] : [guess, cost] });
  });
} else {
  const [openers = 60, width = 5, finalWidth = 250] = process.argv.slice(2).map(Number);
  const doubt = (g) => [...groups(words, g).values()].reduce((s, p) => s + p.length * Math.log2(p.length), 0);
  const first = guesses.map((g) => [g, doubt(g)]).sort((a, b) => a[1] - b[1]).slice(0, openers).map(([g]) => g);
  const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL(import.meta.url)));

  /** Works out every reply to these openers and returns { opener, cost, replies } for each, best first. */
  async function run(list, wide, exact = false) {
    const done = new Map(list.map((o) => [o, { opener: o, cost: words.length, replies: {} }]));
    const jobs = list.flatMap((opener) => [...groups(words, opener)].filter(([m]) => m !== code(opener, opener))
      .map(([marks, part]) => ({ opener, marks, width: wide, exact, size: part.length }))).sort((a, b) => b.size - a.size);
    await Promise.all(workers.map((w) => new Promise((finish) => {
      const next = () => (jobs.length ? w.postMessage(jobs.shift()) : finish());
      w.removeAllListeners("message");
      w.on("message", ({ opener, marks, reply }) => {
        const o = done.get(opener);
        o.cost += reply[1];
        o.replies[marks] = reply;
        next();
      });
      next();
    })));
    return [...done.values()].sort((a, b) => a.cost - b.cost);
  }

  const rough = await run(first, width);
  console.log(rough.slice(0, 10).map((o) => `${o.opener} ${(o.cost / words.length).toFixed(4)}`).join("\n"));
  const [best] = await run(rough.slice(0, 3).map((o) => o.opener), finalWidth, true);
  workers.forEach((w) => w.terminate());
  writeFileSync(new URL("../data/five-opening.json", import.meta.url), `${JSON.stringify({ guess: best.opener, cost: best.cost, replies: best.replies })}\n`);
  console.log(`${best.opener}: ${(best.cost / words.length).toFixed(4)} guesses on average`);
}
