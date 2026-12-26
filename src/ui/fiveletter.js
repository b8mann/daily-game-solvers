import { ELSEWHERE, RIGHT, walkthrough } from "../engines/fiveletter.js";
import { count, h, plural } from "./dom.js";
import { allWords, commonWords } from "./data.js";
import { eq, formula, over } from "./math.js";
import { fiveNotes } from "./notes.js";
import { askFor, page, player, say } from "./page.js";

const NAMES = { 0: "not in the word", [RIGHT]: "right place", [ELSEWHERE]: "in the word, wrong place" };
const CLASS = { 0: "absent", [RIGHT]: "right", [ELSEWHERE]: "elsewhere" };
const TRIES = 6;

/** The score of a guess, with its own numbers filled in. */
function scoreMath({ guess, share }) {
  const different = new Set(guess).size, total = share.reduce((a, b) => a + b, 0) / (6 - different);
  const terms = share.flatMap((v, i) => (i ? ["+", v.toFixed(2)] : [v.toFixed(2)]));
  return eq`s ( ${`'${guess}`} ) = ${over(eq`${terms}`, eq`6 − ${different}`)} = ${total.toFixed(2)}`;
}

export async function mount(root) {
  const common = (await commonWords()).filter((w) => w.length === 5);
  const ui = page(root, "Wordle solver", fiveNotes(common.length));
  let running;

  const tiles = (word, marks, cls = "") => h("div.guess", { class: cls }, [...word].map((l, i) =>
    h("span.tile", { class: marks ? CLASS[marks[i]] : "", role: "img", "aria-label": marks ? `${l}, ${NAMES[marks[i]]}` : l }, l)));

  function solve(answer) {
    running?.stop();
    const turns = walkthrough(answer, common);
    running = player(ui.controls, { kinds: turns.map((t) => (t.guess === answer ? "found" : "guess")), show: (k) => {
      const blanks = Math.max(0, TRIES - k);
      ui.stage.replaceChildren(h("div.guesses", { class: turns.length > TRIES ? "long" : "" },
        turns.slice(0, k).map((t, i) => tiles(t.guess, t.marks, i === k - 1 ? "now" : "")),
        Array.from({ length: blanks }, () => h("div.guess", { "aria-hidden": "true" }, Array.from({ length: 5 }, () => h("span.tile.blank"))))),
      h("ul.key", [RIGHT, ELSEWHERE, 0].map((m) => h("li", h("span.tile", { class: CLASS[m], "aria-hidden": "true" }), NAMES[m]))));
      if (!k) {
        say(ui.words, { title: ["Can it find ", h("mark", answer), "?"], body: [
          h("p", `The solver doesn't get to see your word, only the marks after each guess. It starts with ${count(turns[0].before)} everyday words.`),
          h("p", "Each guess is the word whose letters turn up most often in those places among the words left. Repeated letters count against it.")] });
        return;
      }
      const t = turns[k - 1], found = t.guess === answer;
      say(ui.words, { note: `Guess ${k} of ${turns.length}`, title: found ? ["Found ", h("mark", answer)] : ["Try ", h("mark", t.guess)], body: [
        h("p", t.before === 1 ? "Only one word still fits every mark so far." : `Best of ${plural(t.before, "word")} left. This is how many of them have the same letter in the same place:`),
        t.before > 1 && h("div.shares", [...t.guess].map((l, i) => h("div", h("span.bar", { style: `--share:${t.share[i]}` }), h("b", l), h("span", `${Math.round(t.share[i] * 100)}%`)))),
        t.before > 1 && formula(scoreMath(t)),
        !found && h("p.big", h("b", count(t.after)), t.after === 1 ? " word fits the marks." : " words fit the marks."),
        !found && h("p.chips", t.next.map((w) => h("span", w)), t.after > t.next.length && h("span.more", `and ${count(t.after - t.next.length)} more`)),
        found && h("p.done", k <= TRIES ? `Solved in ${k}.` : `Solved in ${k}, but Wordle only allows ${TRIES}. It would have lost this one.`)] });
    } });
  }

  ui.setup.replaceChildren(askFor({ label: "Give it a five-letter word", value: "light", maxlength: 5, action: "Solve", submit: (w) => {
    if (!/^[a-z]{5}$/.test(w)) return "Type five letters, A to Z.";
    if (common.includes(w)) return void solve(w);
    allWords().then((all) => {
      if (!root.isConnected) return;
      const known = all.includes(w);
      if (known) solve(w);
      else root.querySelector(".ask .error").textContent = `"${w}" isn't in the dictionary. Try another word.`;
    }, () => { root.querySelector(".ask .error").textContent = "The dictionary didn't load. Check your connection and try again."; });
  } }));
  solve("light");
  return () => running?.stop();
}
