/** The layout every game shares: the board on one side, the solver's reasoning and its controls on the other. */
import { button, h, icon, iconButton } from "./dom.js";

const PACE = 2200;

export function page(root, title, notes) {
  const jump = (label, id) => h("button.link", { type: "button", onclick: () => {
    const to = root.querySelector(`#${id}`);
    to.scrollIntoView();
    to.focus({ preventScroll: true });
  } }, label);
  const stage = h("div.stage"), setup = h("div.setup"), words = h("div.words"), controls = h("div.controls");
  root.replaceChildren(h("h1.hidden", title), h("div.layout", stage, h("section.why", { "aria-label": "Explanation" }, h("div.jumps", jump("How to play", "rules"), jump("The math", "maths")), setup, words, controls)), h("div.notes", notes));
  return { stage, setup, words, controls };
}

/** The reasoning for one step. */
export function say(place, { note, title, body = [] }) {
  place.replaceChildren(...[note && h("p.note", note), h("h2", title), ...body].filter(Boolean));
}

/**
 * Plays through a solution. `kinds` has one name per step, used to color the timeline.
 * `show(k)` draws the state after step k; k = 0 is the untouched puzzle.
 */
export function player(place, { kinds, show, onTry }) {
  const last = kinds.length;
  let at = 0, timer = null;
  const blocks = kinds.map((k) => h("i", { class: k }));
  const slider = h("input", { type: "range", min: 0, max: last, step: 1, value: 0, "aria-label": "Solution step",
    oninput: () => { stop(); go(Number(slider.value)); } });
  const back = iconButton("Previous step", "skip-back", () => { stop(); go(at - 1); });
  const next = iconButton("Next step", "skip-forward", () => { stop(); go(at + 1); });
  const main = button("", null, () => (timer ? stop() : start()), "go");

  function label() {
    main.replaceChildren(...[icon(timer ? "pause" : at === last ? "arrow-counter-clockwise" : "play"),
      timer ? "Pause" : at === last ? "Watch again" : at ? "Continue" : h("span", "Play", h("span.wide", " the solution"))]);
    back.disabled = at === 0;
    next.disabled = at === last;
  }
  function go(k) {
    at = Math.max(0, Math.min(last, k));
    slider.value = at;
    slider.setAttribute("aria-valuetext", at ? `Step ${at} of ${last}` : "Start");
    blocks.forEach((b, i) => { b.classList.toggle("past", i < at); b.classList.toggle("now", i === at - 1); });
    show(at);
    label();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    label();
  }
  function start() {
    if (at === last) go(0);
    timer = setInterval(() => {
      if (!place.isConnected) { clearInterval(timer); return; }
      go(at + 1);
      if (at === last) stop();
    }, PACE);
    go(at + 1);
    if (at === last) stop();
  }
  place.closest(".layout").classList.add("watching");
  place.replaceChildren(h("div.timeline", { style: `max-width:${last * 64}px` }, h("div.blocks", { "aria-hidden": "true" }, blocks), slider),
    h("div.buttons", back, main, next, onTry && button(h("span", "Try it", h("span.wide", " yourself")), "hand-pointing", () => { stop(); onTry(); }, "try")));
  go(0);
  return { go, stop };
}

/** Clears the solver's controls for a game the visitor plays. */
export function playing(place, ...children) {
  place.closest(".layout").classList.remove("watching");
  place.replaceChildren(...children);
}

/** A one-line form for the visitor's own word or letters. `submit` returns an error message or nothing. */
export function askFor({ label, value = "", maxlength, action, submit, extra }) {
  const error = h("p.error", { role: "alert", id: "ask-error" });
  const input = h("input.text", { type: "text", id: "ask", value, maxlength, autocomplete: "off", autocapitalize: "none", spellcheck: "false", "aria-describedby": "ask-error" });
  return h("form.ask", { onsubmit: (e) => { e.preventDefault(); error.textContent = submit(input.value.trim().toLowerCase()) ?? ""; } },
    h("label", { for: "ask" }, label), h("div.row", input, h("button", { type: "submit" }, action), extra), error);
}
