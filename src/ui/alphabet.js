import { between, compare, middle, walkthrough } from "../engines/alphabet.js";
import { seeded } from "../engines/random.js";
import { button, count, h, plural, today } from "./dom.js";
import { allWords, commonWords } from "./data.js";
import { eq, formula } from "./math.js";
import { alphabetNotes } from "./notes.js";
import { askFor, page, player, playing, say } from "./page.js";

export async function mount(root) {
  const [all, common] = await Promise.all([allWords(), commonWords()]);
  const ui = page(root, "Alphaguess solver", alphabetNotes(all.length));
  const pick = (seed) => seeded(seed).choice(common.filter((w) => w.length >= 4 && w.length <= 9));
  let running;

  const bounds = (low, guess, high, cls = "") => h("div.bounds", h("p", h("span", "after"), h("b", low ?? "the start")),
    h("p.guessword", { class: cls, style: `--letters:${(guess ?? "?").length}` }, guess ?? "?"), h("p", h("span", "before"), h("b", high ?? "the end")));
  /** One bar per guess across A to Z: the part still possible, and where the guess landed. */
  const bars = (steps) => h("div.halving", { "aria-hidden": "true" }, h("div.scale", h("span", "A"), h("span", "Z")), steps.map((s, i) => {
    const wide = s.high - s.low;
    return h("div.span", { class: i === steps.length - 1 ? "now" : "", style: `--from:${s.low};--wide:${wide};--at:${s.at}` });
  }));

  function solve(answer) {
    running?.stop();
    const steps = walkthrough(answer, all);
    const lows = [null], highs = [null];
    for (const s of steps) {
      lows.push(s.result === "after" ? s.guess : lows.at(-1));
      highs.push(s.result === "before" ? s.guess : highs.at(-1));
    }
    running = player(ui.controls, { kinds: steps.map((s) => ({ after: "innocent", before: "criminal", found: "found" })[s.result]), titles: steps.map((s) => s.guess), reasons: steps.map((s, i) => (s.result === "found" ? "Found it" : `${s.result === "after" ? "After" : "Before"} it, ${plural(steps[i + 1].before, "word")} left`)), onTry: play, show: (k) => {
      const s = steps[k - 1];
      ui.stage.replaceChildren(bounds(lows[Math.max(0, k - 1)], s?.guess, highs[Math.max(0, k - 1)], s?.result === "found" ? "found" : ""), bars(steps.slice(0, k)));
      if (!k) {
        return say(ui.words, { title: ["Can it find ", h("mark", answer), "?"], body: [
          h("p", `After each guess the solver only hears whether your word comes before or after it in the alphabet. It has ${count(all.length)} words to search.`),
          h("p", "It always guesses the middle word, so each answer removes half of what's left. Eighteen guesses are enough for any word.")] });
      }
      const note = `Guess ${k} of ${steps.length}`;
      if (s.result === "found") return say(ui.words, { note, title: ["Found ", h("mark", answer)], body: [h("p.done", `${plural(k, "guess", "guesses")} to pick one word from ${count(all.length)}.`)] });
      const left = steps[k].before;
      return say(ui.words, { note, title: [h("mark", answer), ` comes ${s.result} ${s.guess}`], body: [
        h("p", `${s.guess} is the middle of the ${plural(s.before, "word")} left. That word and everything ${s.result === "after" ? "before" : "after"} it are out.`),
        formula(eq`m = ⌊ ( ${s.lo} + ${s.hi} ) ÷ 2 ⌋ = ${s.mid}`, s.result === "after" ? eq`a > w_m ⇒ lo = ${s.mid + 1}` : eq`a < w_m ⇒ hi = ${s.mid - 1}`),
        h("p.big", h("b", count(left)), left === 1 ? " word left." : " words left.")] });
    } });
  }

  const setup = (value) => ui.setup.replaceChildren(askFor({ label: "Give it a word", value, maxlength: 28, action: "Solve", submit: (w) => {
    if (!/^[a-z]{3,}$/.test(w)) return "Type one word of three or more letters.";
    if (!all.includes(w)) return `"${w}" isn't in the dictionary. Try another word.`;
    solve(w);
  } }));

  function play() {
    running?.stop();
    const secret = pick(played ? `alpha ${Math.random()}` : `alpha ${today()}`);
    played = true;
    let low = null, high = null, left = all, tries = 0, over = false;
    const show = (message) => {
      ui.stage.replaceChildren(bounds(low, over ? secret : null, high, over ? "found" : ""));
      say(ui.words, message);
    };
    const guess = (w) => {
      if (!/^[a-z]{3,}$/.test(w)) return "Type one word of three or more letters.";
      if (!all.includes(w)) return `"${w}" isn't in the dictionary.`;
      if ((low && w <= low) || (high && w >= high)) return `"${w}" is outside the range you have left.`;
      tries++;
      const r = compare(secret, w);
      if (r === "found") {
        over = true;
        ui.setup.replaceChildren(button("New word", "shuffle", play));
        hint.disabled = true;
        show({ title: ["It was ", h("mark", secret)], body: [h("p.done", `You found it in ${plural(tries, "guess", "guesses")}. The solver takes ${walkthrough(secret, all).length}.`)] });
        return;
      }
      if (r === "after") low = w; else high = w;
      left = between(left, low, high);
      show({ note: plural(tries, "guess", "guesses"), title: `It comes ${r} "${w}"`, body: [h("p.big", h("b", count(left.length)), left.length === 1 ? " word left." : " words left.")] });
      const input = root.querySelector("#ask");
      input.value = "";
      input.focus();
    };
    const hint = button("Hint", "lightbulb", () => show({ note: "Hint", title: ["Guess ", h("mark", middle(left))], body: [h("p", `It's the middle of the ${plural(left.length, "word")} left, so either answer removes half of them.`)] }), "go");
    ui.setup.replaceChildren(askFor({ label: "Your guess", action: "Guess", maxlength: 28, submit: guess }));
    playing(ui.controls, h("div.buttons", hint, button("Watch the solver", "play", () => { setup("puzzle"); solve("puzzle"); }, "try")));
    show({ title: "Find the secret word", body: [h("p", "Guess any word. You'll hear whether the secret one comes before or after it in the alphabet.")] });
  }
  let played = false;

  setup("puzzle");
  solve("puzzle");
  return () => running?.stop();
}
