import { h, icon } from "./dom.js";

export const OPPOSITE = { innocent: "a criminal", criminal: "innocent" };

/** The 5x4 board. `known` maps a person's number to a label; `onpick` makes cards clickable. */
export function suspects({ people, known, target, evidence = [], onpick, pickKnown = false }) {
  return h("div.suspects", h("div.letters", { "aria-hidden": "true" }, [..."ABCD"].map((l) => h("span", l))),
    h("div.numbers", { "aria-hidden": "true" }, [1, 2, 3, 4, 5].map((n) => h("span", String(n)))),
    h("div.cards", { role: "group", "aria-label": "Suspects" }, people.map((p, i) => {
      const l = known.get(i), cls = [l ?? "unknown", i === target ? "target" : "", evidence.includes(i) ? "evidence" : ""].join(" ");
      const inside = [l && icon(l === "innocent" ? "check-circle" : "x-circle"), h("b", p.name), h("span", p.profession), h("span.hidden", l ?? "not known yet")];
      return onpick && (!l || pickKnown) ? h("button.card", { type: "button", class: cls, onclick: () => onpick(i) }, inside) : h("div.card", { class: cls }, inside);
    })));
}
