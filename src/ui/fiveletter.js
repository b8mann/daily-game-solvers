import { ELSEWHERE, RIGHT, walkthrough } from "../engines/fiveletter.js";
import { lookAhead } from "../engines/fiveletter-tree.js";
import { count, h, plural } from "./dom.js";
import { allWords, commonWords, wordleOpening } from "./data.js";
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

/** The average number of guesses a guess leads to, from the groups it splits the words into. */
const treeMath = ({ before, average }) => eq`${over(eq`cost ( W )`, eq`| W |`)} = ${over(eq`${Math.round(average * before)}`, eq`${before}`)} = ${average.toFixed(2)}`;

function greedyReason(t) {
  if (t.before === 1) return [h("p", "Only one word still fits every mark so far.")];
  return [h("p", `Best of ${plural(t.before, "word")} left. This is how many of them have the same letter in the same place:`),
    h("div.shares", [...t.guess].map((l, i) => h("div", h("span.bar", { style: `--share:${t.share[i]}` }), h("b", l), h("span", `${Math.round(t.share[i] * 100)}%`)))),
    formula(scoreMath(t))];
}
function treeReason(t, k) {
  if (t.before === 1) return greedyReason(t);
  const split = t.sizes.length === t.before ? `Its marks tell all ${count(t.before)} words apart.`
    : `Its marks split the ${plural(t.before, "word")} left into ${plural(t.sizes.length, "group")}. The largest has ${count(t.sizes[0])}.`;
  return [h("p", split, !t.inside && ` ${t.guess} can't be the answer. It is here for what its marks reveal.`),
    h("div.sizes", { "aria-hidden": "true" }, t.sizes.map((n) => h("i", { style: `--size:${n / t.sizes[0]}` }))),
    t.average && formula(treeMath(t)),
    t.average && h("p", k > 2 ? "That is the average number of guesses to finish, this one included. No other guess does better." : "That is the average number of guesses to finish, this one included. It is the best found, not proved best.")];
}

const METHODS = [
  { id: "greedy", name: "Greedy", intro: "Each guess is the word whose letters turn up most often in those places among the words left. Repeated letters count against it." },
  { id: "tree", name: "Near-optimal", intro: "Each guess is the one that leads to the shortest game on average, found by playing out what could happen next. It may guess a word that can't be the answer, just to learn more." },
];

export async function mount(root) {
  const common = (await commonWords()).filter((w) => w.length === 5);
  const ui = page(root, "Wordle solver", fiveNotes(common.length));
  let running, method = METHODS[0], word = "light", asked = 0;

  const tiles = (word, marks, cls = "") => h("div.guess", { class: cls }, [...word].map((l, i) =>
    h("span.tile", { class: marks ? CLASS[marks[i]] : "", role: "img", "aria-label": marks ? `${l}, ${NAMES[marks[i]]}` : l }, l)));

  async function solve(answer) {
    const mine = ++asked;
    word = answer;
    running?.stop();
    let turns, other;
    if (method.id === "greedy") turns = walkthrough(answer, common);
    else {
      const [all, opening] = await Promise.all([allWords(), wordleOpening()]);
      if (mine !== asked || !root.isConnected) return;
      turns = lookAhead(answer, common, all.filter((w) => w.length === 5), opening);
      other = walkthrough(answer, common).length;
    }
    running = player(ui.controls, { kinds: turns.map((t) => (t.guess === answer ? "found" : "guess")), titles: turns.map((t) => t.guess), reasons: turns.map((t) => (t.guess === answer ? "Found it" : `${plural(t.after, "word")} left`)), show: (k) => {
      const blanks = Math.max(0, TRIES - k);
      ui.stage.replaceChildren(h("div.guesses", { class: turns.length > TRIES ? "long" : "", style: `--rows:${turns.length}` },
        turns.slice(0, k).map((t, i) => tiles(t.guess, t.marks, i === k - 1 ? "now" : "")),
        Array.from({ length: blanks }, () => h("div.guess", { "aria-hidden": "true" }, Array.from({ length: 5 }, () => h("span.tile.blank"))))),
      h("ul.key", [RIGHT, ELSEWHERE, 0].map((m) => h("li", h("span.tile", { class: CLASS[m], "aria-hidden": "true" }), NAMES[m]))));
      if (!k) {
        say(ui.words, { title: ["Can it find ", h("mark", answer), "?"], body: [
          h("p", `The solver doesn't get to see your word, only the marks after each guess. It starts with ${count(turns[0].before)} everyday words.`),
          h("p", method.intro)] });
        return;
      }
      const t = turns[k - 1], found = t.guess === answer;
      say(ui.words, { note: `Guess ${k} of ${turns.length}`, title: found ? ["Found ", h("mark", answer)] : ["Try ", h("mark", t.guess)], body: [
        ...(method.id === "greedy" ? greedyReason(t) : treeReason(t, k)),
        !found && h("p.big", h("b", count(t.after)), t.after === 1 ? " word fits the marks." : " words fit the marks."),
        !found && h("p.chips", t.next.map((w) => h("span", w)), t.after > t.next.length && h("span.more", `and ${count(t.after - t.next.length)} more`)),
        found && h("p.done", k <= TRIES ? `Solved in ${k}.` : `Solved in ${k}, but Wordle only allows ${TRIES}. It would have lost this one.`),
        found && other && h("p", `The greedy method takes ${other}.`)] });
    } });
  }

  const failed = () => { root.querySelector(".ask .error").textContent = "The dictionary didn't load. Check your connection and try again."; };
  const choose = h("div.methods", { role: "group", "aria-label": "Method" }, METHODS.map((m) => h("button", { type: "button", "aria-pressed": String(m === method), onclick: (e) => {
    if (m === method) return;
    method = m;
    for (const b of choose.children) b.setAttribute("aria-pressed", String(b === e.currentTarget));
    solve(word).catch(failed);
  } }, m.name)));
  ui.setup.replaceChildren(choose, askFor({ label: "Give it a five-letter word", value: "light", maxlength: 5, action: "Solve", submit: (w) => {
    if (!/^[a-z]{5}$/.test(w)) return "Type five letters, A to Z.";
    if (common.includes(w)) return void solve(w).catch(failed);
    allWords().then((all) => {
      if (!root.isConnected) return;
      const known = all.includes(w);
      if (known) solve(w).catch(failed);
      else root.querySelector(".ask .error").textContent = `"${w}" isn't in the dictionary. Try another word.`;
    }, failed);
  } }));
  solve(word);
  return () => { asked++; running?.stop(); };
}
