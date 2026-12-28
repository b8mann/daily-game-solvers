/** The layout every game shares: the board on one side, the solver's reasoning and its controls on the other. */
import { button, h, icon, iconButton } from "./dom.js";

const PACE = 2200;
/** The layout in styles.css that shows one pane at a time, with the board pinned. */
const phone = matchMedia("(max-width: 860px)");
const PANES = [["why", "Why"], ["math", "Math"], ["steps", "Steps"], ["puzzle", "Puzzle"]];
/** True while the player draws a step, so `say` knows to use the fixed panels. */
let showing = false;

export function page(root, title, notes) {
  const jump = (label, id) => h("button.link", { type: "button", onclick: () => {
    const to = root.querySelector(`#${id}`);
    to.scrollIntoView();
    to.focus({ preventScroll: true });
  } }, label);
  const stage = h("div.stage"), setup = h("div.setup"), words = h("div.words"), controls = h("div.controls");
  const panes = h("div.panes", { role: "group", "aria-label": "Show" }, PANES.map(([id, label]) => h("button", { type: "button", "data-pane": id, onclick: () => openPane(root.querySelector(".layout"), id) }, label)));
  root.replaceChildren(h("h1.hidden", title), h("div.layout", h("div.left", stage, controls), h("nav.log", { "aria-label": "Steps so far" }), h("section.why", { "aria-label": "Explanation" }, panes, h("div.jumps", jump("How to play", "rules"), jump("The math", "maths")), setup, words)), h("div.notes", notes));
  return { stage, setup, words, controls };
}

/** On a phone, picks what shows under the board. A wide window shows everything at once. */
function openPane(layout, id) {
  layout.dataset.pane = id;
  for (const b of layout.querySelectorAll(".panes [data-pane]")) b.setAttribute("aria-pressed", String(b.dataset.pane === id));
  toTop(layout);
}

/** On a phone, brings the headline back under the pinned board, unless the visitor has scrolled on to the notes. */
function toTop(layout, always = false) {
  const { top, bottom } = layout.getBoundingClientRect();
  if (phone.matches && top < 0 && (always || bottom >= innerHeight)) scrollTo({ top: always ? 0 : layout.offsetTop, behavior: "instant" });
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
  if (showing && phone.matches) for (let wide = 100; wide >= 70 && heading.scrollWidth > heading.clientWidth + 1; wide -= 6) heading.style.fontStretch = `${wide}%`;
  // A long word shrinks the headline instead of adding a line.
  for (let size = parseFloat(getComputedStyle(heading).fontSize); size > (showing && phone.matches ? 15 : 18) && (heading.scrollHeight > heading.clientHeight + 1 || heading.scrollWidth > heading.clientWidth + 1); size -= 1) heading.style.fontSize = `${size - 1}px`;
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
  const layout = place.closest(".layout"), log = layout.querySelector(".log"), counter = h("span.count", { "aria-hidden": "true" });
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
    moves.forEach((m, i) => { m.classList.toggle("ahead", i >= reached); m.classList.toggle("to-come", i >= at); if (i === at - 1) m.setAttribute("aria-current", "step"); else m.removeAttribute("aria-current"); });
    const on = moves[at - 1];
    if (on) { log.scrollTop = on.offsetTop - log.clientHeight / 2; log.scrollLeft = on.offsetLeft - log.clientWidth / 2; } else { log.scrollTop = 0; log.scrollLeft = 0; }
    slider.value = at;
    counter.textContent = `${at} / ${last}`;
    slider.setAttribute("aria-valuetext", at ? `Step ${at} of ${last}` : "Start");
    blocks.forEach((b, i) => { b.classList.toggle("past", i < at); b.classList.toggle("now", i === at - 1); });
    showing = true;
    try { show(at); } finally { showing = false; }
    label();
    toTop(layout);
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
  // On a phone "Try it" sits with the tabs, which keeps the player to one row.
  layout.querySelector(".panes .try")?.remove();
  if (onTry) layout.querySelector(".panes").append(button("Try it", "hand-pointing", () => { stop(); onTry(); }, "try"));
  place.replaceChildren(h("div.timeline", { style: `max-width:${last * 64}px` }, h("div.blocks", { "aria-hidden": "true" }, blocks), slider, counter),
    h("div.buttons", back, main, next, onTry && button(h("span", "Try it", h("span.wide", " yourself")), "hand-pointing", () => { stop(); onTry(); }, "try")));
  // Reading on a phone means dragging the text, and the next step would replace it.
  layout.querySelector(".words").ontouchmove = () => { if (timer) stop(); };
  openPane(layout, "why");
  toTop(layout, true);
  go(0);
  return { go, stop, again: () => go(at), aside: (what) => { stop(); showing = true; try { say(layout.querySelector(".words"), what); } finally { showing = false; } openPane(layout, "why"); } };
}

/** Clears the solver's controls for a game the visitor plays. */
export function playing(place, ...children) {
  const layout = place.closest(".layout");
  if (layout.classList.contains("watching")) toTop(layout, true);
  layout.classList.remove("watching");
  layout.querySelector(".log").replaceChildren();
  place.replaceChildren(...children);
}

/** A one-line form for the visitor's own word or letters. `submit` returns an error message or nothing. */
export function askFor({ label, value = "", maxlength, action, submit, extra }) {
  const error = h("p.error", { role: "alert", id: "ask-error" });
  const input = h("input.text", { type: "text", id: "ask", value, maxlength, autocomplete: "off", autocapitalize: "none", spellcheck: "false", "aria-describedby": "ask-error" });
  return h("form.ask", { onsubmit: (e) => { e.preventDefault(); error.textContent = submit(input.value.trim().toLowerCase()) ?? ""; } },
    h("label", { for: "ask" }, label), h("div.row", input, h("button", { type: "submit" }, action), extra), error);
}
