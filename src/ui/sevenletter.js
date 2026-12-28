import { seeded } from "../engines/random.js";
import { generate, isPangram, score, solve, walkthrough } from "../engines/sevenletter.js";
import { button, count, h, iconButton, plural, today } from "./dom.js";
import { allWords, commonWords } from "./data.js";
import { eq, formula } from "./math.js";
import { sevenNotes } from "./notes.js";
import { askFor, page, player, playing, say } from "./page.js";

export async function mount(root) {
  const [all, common] = await Promise.all([allWords(), commonWords()]);
  const ui = page(root, "Pangram Hunt solver", sevenNotes(all.length));
  let letters, running, keys = null;
  const listen = (fn) => {
    if (keys) removeEventListener("keydown", keys);
    keys = fn;
    if (fn) addEventListener("keydown", fn);
  };
  const wheel = (onpick) => h("div.wheel", { role: "group", "aria-label": `Letters: ${letters[0]} in the center, then ${[...letters.slice(1)].join(", ")}` },
    [...letters].map((l, i) => {
      const at = { class: i ? "" : "center", style: i ? `--turn:${(i - 1) * 60}deg` : "" };
      return onpick ? h("button.letter", { type: "button", ...at, onclick: () => onpick(l) }, l) : h("span.letter", at, l);
    }));
  const wordList = (words) => h("p.found", words.map((w) => h("span", { class: isPangram(w, letters) ? "pangram" : "" }, w)));

  function setup() {
    ui.setup.replaceChildren(askFor({ label: "Seven letters, center first", value: letters, maxlength: 7, action: "Solve", submit: (t) => {
      if (!/^[a-z]{7}$/.test(t)) return "Type seven letters, A to Z.";
      if (new Set(t).size < 7) return "Use seven different letters.";
      letters = t;
      watch();
    }, extra: iconButton("New letters", "shuffle", () => { letters = generate(seeded(`seven ${Math.random()}`), common); watch(); }) }));
  }

  function watch() {
    running?.stop();
    listen(null);
    setup();
    const w = walkthrough(letters, all), center = letters[0].toUpperCase();
    const rules = {
      length: ["Drop the short words", "Words need at least four letters.", eq`| w | ≥ 4`],
      center: [`Keep words with ${center}`, `The center letter, ${center}, has to appear.`, eq`${`'${center}`} ∈ σ ( w )`],
      letters: ["Use only these letters", "One letter from outside the wheel and the word is out. Repeats are fine.", eq`σ ( w ) ⊆ { ${[...letters.toUpperCase()].flatMap((l, i) => (i ? [",", `'${l}`] : [`'${l}`]))} }`],
    };
    const top = Math.log(w.start), rows = [["whole dictionary", w.start], ...w.steps.map((s) => [{ length: "long enough", center: `with ${center}`, letters: "only these letters" }[s.rule], s.count]), ["pangrams", w.pangrams.length]];
    running = player(ui.controls, { kinds: ["clue", "clue", "clue", "found"], titles: ["Four letters or more", `Must have ${center}`, "Only these letters", "Pangrams"], reasons: [...w.steps.map((s) => `${plural(s.count, "word")} left`), `${plural(w.pangrams.length, "pangram")} in ${plural(w.words.length, "word")}`], onTry: play, show: (k) => {
      ui.stage.replaceChildren(wheel(), h("ol.funnel", rows.slice(0, k + 1).map(([label, n], i) =>
        h("li", { class: i === k ? "now" : "", style: `--wide:${n ? Math.max(.04, Math.log(n + 1) / top) : 0}` }, h("b", count(n)), h("span", label)))));
      if (!k) {
        return say(ui.words, { title: "Find every word on the wheel", body: [h("p", `The solver starts with a dictionary of ${count(w.start)} words and applies one rule at a time. What survives all three is the answer.`),
          h("p", "A pangram uses all seven letters and scores seven extra points.")] });
      }
      if (k <= 3) {
        const s = w.steps[k - 1], [title, text, test] = rules[s.rule];
        return say(ui.words, { note: `Step ${k} of 4`, title, body: [h("p", text), formula(test), h("p.chips.struck", s.sample.map((x) => h("span", x))),
          h("p.big", h("b", count(s.removed)), " crossed out, ", h("b", count(s.count)), " left.")] });
      }
      const points = w.words.reduce((n, x) => n + score(x, letters), 0);
      return say(ui.words, { note: "Step 4 of 4", title: w.pangrams.length ? [h("mark", plural(w.pangrams.length, "pangram")), ` in ${plural(w.words.length, "word")}`] : `${plural(w.words.length, "word")}, no pangram`, body: [
        h("p", `Longest first, worth ${plural(points, "point")} in all. Pangrams are marked.`), h("div.scroll", { tabindex: 0, role: "group", "aria-label": "All words" }, wordList(w.words))] });
    } });
  }

  function play() {
    running?.stop();
    const targets = solve(letters, common), accepted = new Set(solve(letters, all)), found = [];
    const possible = targets.reduce((n, x) => n + score(x, letters), 0);
    let typed = "", message = `There are ${plural(targets.length, "everyday word")} to find. Rarer ones count too.`;
    const draw = () => {
      ui.stage.replaceChildren(h("p.typed", { "aria-live": "polite" }, typed ? [...typed].map((l) => h("span", { class: l === letters[0] ? "center" : letters.includes(l) ? "" : "bad" }, l)) : h("span.empty", "Type or tap letters")),
        wheel((l) => { typed += l; draw(); }), h("div.row.middle", iconButton("Delete last letter", "backspace", () => { typed = typed.slice(0, -1); draw(); }),
          button("Shuffle", "shuffle", () => { letters = letters[0] + seeded(`${Math.random()}`).shuffle([...letters.slice(1)]).join(""); draw(); }), button("Enter", null, submit, "go")));
      const points = found.reduce((n, x) => n + score(x, letters), 0);
      say(ui.words, { title: [h("mark", plural(points, "point"))], body: [h("p", { role: "status" }, message),
        found.length ? h("div.scroll", { tabindex: 0, role: "group", "aria-label": "Words found" }, wordList([...found].sort())) : null] });
    };
    function submit() {
      const w = typed;
      typed = "";
      if (!w) return;
      if (w.length < 4) message = "Too short. Words need four letters.";
      else if (!w.includes(letters[0])) message = `"${w}" is missing the center letter, ${letters[0].toUpperCase()}.`;
      else if ([...w].some((l) => !letters.includes(l))) message = `"${w}" uses a letter that isn't on the wheel.`;
      else if (found.includes(w)) message = `You already have "${w}".`;
      else if (!accepted.has(w)) message = `"${w}" isn't in the dictionary.`;
      else {
        found.push(w);
        const left = targets.filter((x) => !found.includes(x)).length;
        message = `${isPangram(w, letters) ? "Pangram! " : ""}"${w}" scores ${score(w, letters)}. ${left ? `${plural(left, "everyday word")} left.` : `That's all ${targets.length} everyday words, worth ${possible} points.`}`;
      }
      draw();
    }
    listen((e) => {
      if (e.target.closest?.("input, a") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) { typed += e.key.toLowerCase(); draw(); }
      else if (e.key === "Backspace") { typed = typed.slice(0, -1); draw(); e.preventDefault(); }
      else if (e.key === "Enter" && !e.target.closest?.("button")) submit();
    });
    ui.setup.replaceChildren();
    playing(ui.controls, h("div.buttons", button("Hint", "lightbulb", () => {
      const miss = targets.filter((x) => !found.includes(x));
      if (!miss.length) return;
      const x = miss.at(-1);
      message = `Look for a ${x.length}-letter word starting with ${x.slice(0, 2).toUpperCase()}.`;
      draw();
    }, "go"), button("Watch the solver", "play", watch, "try")));
    draw();
  }

  letters = generate(seeded(`seven ${today()}`), common);
  watch();
  return () => { running?.stop(); listen(null); };
}
