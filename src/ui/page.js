/** The layout every game shares: the board on one side, the solver's reasoning and its controls on the other. */
import { button, h, icon, iconButton } from "./dom.js";

const PACE = 2200;
/** True while the player draws a step, so `say` knows to use the fixed panels. */
let showing = false;

export function page(root, title, notes) {
  const jump = (label, id) => h("button.link", { type: "button", onclick: () => {
    const to = root.querySelector(`#${id}`);
    to.scrollIntoView();
    to.focus({ preventScroll: true });
  } }, label);
  const stage = h("div.stage"), setup = h("div.setup"), words = h("div.words"), controls = h("div.controls");
  root.replaceChildren(h("h1.hidden", title), h("div.layout", h("div.left", stage, controls), h("nav.log", { "aria-label": "Steps so far" }), h("section.why", { "aria-label": "Explanation" }, h("div.jumps", jump("How to play", "rules"), jump("The math", "maths")), setup, words)), h("div.notes", notes));
  return { stage, setup, words, controls };
}

/** The reasoning for one step. */
export function say(place, { note, title, body = [] }) {
  const heading = h("h2", title), explain = h("div.explain", body.filter(Boolean));
  const parts = [h("p.note", note || "Start"), heading, explain];
  if (showing) {
    // While the solver plays, equations get a panel of their own, so their height never moves the text or the list.
    const rows = [...explain.querySelectorAll(".formula")].map((f) => {
      const from = f.closest("blockquote")?.querySelector("b")?.textContent;
      return h("div.eq", from && h("b", `${from}'s clue`), f);
    });
    explain.tabIndex = 0;
    parts.push(h("div.math", { tabindex: 0, role: "group", "aria-label": "The math for this step" }, rows.length ? rows : h("p", note ? "No math for this step." : "The math for each step shows here.")));
  } else if (!note) parts.shift();
  place.replaceChildren(...parts);
  // A long word shrinks the headline instead of adding a line.
  for (let size = parseFloat(getComputedStyle(heading).fontSize); size > 18 && (heading.scrollHeight > heading.clientHeight + 1 || heading.scrollWidth > heading.clientWidth + 1); size -= 1) heading.style.fontSize = `${size - 1}px`;
}

/**
 * Plays through a solution. `kinds` has one name per step, used to color the timeline.
 * `show(k)` draws the state after step k; k = 0 is the untouched puzzle.
 */
export function player(place, { kinds, titles = [], reasons = [], show, onTry }) {
  const last = kinds.length;
  let at = 0, timer = null;
  const blocks = kinds.map((k) => h("i", { class: k }));
  const slider = h("input", { type: "range", min: 0, max: last, step: 1, value: 0, "aria-label": "Solution step",
    oninput: () => { stop(); go(Number(slider.value)); } });
  const log = place.closest(".layout").querySelector(".log");
  const moves = kinds.map((k, i) => h("button", { type: "button", class: k, onclick: () => { stop(); go(i + 1); } }, h("span", String(i + 1)), h("b", titles[i] ?? `Step ${i + 1}`), reasons[i] && h("small", reasons[i])));
  let reached = 0;
  log.replaceChildren(h("p.empty-log", "Each step is listed here once the solver has played it."), ...moves);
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
    const jumped = k !== at + 1;
    at = Math.max(0, Math.min(last, k));
    place.closest(".layout").classList.toggle("jumped", jumped);
    reached = Math.max(reached, at);
    log.classList.toggle("none-yet", reached === 0);
    moves.forEach((m, i) => { m.classList.toggle("ahead", i >= reached); if (i === at - 1) m.setAttribute("aria-current", "step"); else m.removeAttribute("aria-current"); });
    const on = moves[at - 1];
    if (on) { log.scrollTop = on.offsetTop - log.clientHeight / 2; log.scrollLeft = on.offsetLeft - log.clientWidth / 2; } else { log.scrollTop = 0; log.scrollLeft = 0; }
    slider.value = at;
    slider.setAttribute("aria-valuetext", at ? `Step ${at} of ${last}` : "Start");
    blocks.forEach((b, i) => { b.classList.toggle("past", i < at); b.classList.toggle("now", i === at - 1); });
    showing = true;
    try { show(at); } finally { showing = false; }
    label();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    label();
  }
  function start() {
    if (at === last) { reached = 0; go(0); }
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
  place.closest(".layout").querySelector(".log").replaceChildren();
  place.replaceChildren(...children);
}

/** A one-line form for the visitor's own word or letters. `submit` returns an error message or nothing. */
export function askFor({ label, value = "", maxlength, action, submit, extra }) {
  const error = h("p.error", { role: "alert", id: "ask-error" });
  const input = h("input.text", { type: "text", id: "ask", value, maxlength, autocomplete: "off", autocapitalize: "none", spellcheck: "false", "aria-describedby": "ask-error" });
  return h("form.ask", { onsubmit: (e) => { e.preventDefault(); error.textContent = submit(input.value.trim().toLowerCase()) ?? ""; } },
    h("label", { for: "ask" }, label), h("div.row", input, h("button", { type: "submit" }, action), extra), error);
}
