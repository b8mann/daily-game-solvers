import * as alphabet from "./alphabet.js";
import * as clues from "./clues.js";
import { h, icon } from "./dom.js";
import * as five from "./fiveletter.js";
import * as seven from "./sevenletter.js";
import * as sudoku from "./sudoku.js";

const GAMES = [
  { id: "sudoku", name: "Sudoku", icon: "grid-nine", module: sudoku },
  { id: "clues", name: "Clues by Sam", short: "Clues", icon: "detective", module: clues },
  { id: "wordle", name: "Wordle", icon: "text-aa", module: five },
  { id: "pangram", name: "Pangram Hunt", short: "Pangram", icon: "circles-three-plus", module: seven },
  { id: "alphaguess", name: "Alphaguess", icon: "arrows-in-line-horizontal", module: alphabet },
];
const main = document.getElementById("game"), tabs = document.getElementById("tabs");
tabs.append(...GAMES.map((g) => h("a", { href: `#${g.id}`, "data-tab": g.id }, icon(g.icon), h("span", g.short ?? g.name, g.short && h("span.wide-name", g.name.slice(g.short.length))))));

let leave = null, shown = null;
async function route() {
  const id = location.hash.slice(1);
  if (location.hash === "#game") return main.focus();
  const game = GAMES.find((g) => g.id === id) ?? GAMES[1];
  if (shown === game) return;
  shown = game;
  leave?.();
  leave = null;
  document.body.dataset.game = game.id;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue("--head").trim();
  document.title = `${game.name} | Daily Game Solvers`;
  for (const a of tabs.children) {
    if (a.dataset.tab === game.id) {
      a.setAttribute("aria-current", "page");
      a.scrollIntoView({ block: "nearest", inline: "nearest" });
    } else a.removeAttribute("aria-current");
  }
  const root = h("div.game");
  main.replaceChildren(root);
  root.append(h("p.loading", "Setting up the puzzle…"));
  try {
    const done = await game.module.mount(root);
    if (shown === game) leave = done ?? null;
    else done?.();
  } catch (e) {
    console.error(e);
    root.replaceChildren(h("div.failed", h("h1", "This puzzle didn't load"),
      h("p", "Check your connection, then try again."),
      h("button", { type: "button", onclick: () => { shown = null; route(); } }, "Try again")));
  }
}
addEventListener("hashchange", route);
route();
