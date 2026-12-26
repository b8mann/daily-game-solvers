/**
 * Equations as MathML, which browsers draw without a library.
 *
 * eq`x_p = 1` splits on spaces. In a token, _ and ^ give a subscript and superscript, ∑[...] puts
 * its condition underneath, ~ is a space inside a token, and 'word is plain text. Anything
 * passed in with ${} is used as it is, so names never get read as symbols.
 */
const NS = "http://www.w3.org/1998/Math/MathML";
const el = (tag, ...kids) => {
  const e = document.createElementNS(NS, tag);
  e.append(...kids);
  return e;
};
const OPERATORS = new Set([..."=≠<>≤≥∈∉⊆∩∪∖∧∨¬⇒⇔∀∃∑+−·×÷(){}[]|:,;…⌊⌋⌈⌉→←↑↓⊢⊨⊥≡∅"].concat("mod", "argmax", "argmin", "min", "log"));

function token(t) {
  if (t.startsWith("'")) return el("mtext", t.slice(1).replaceAll("~", "\u00a0"));
  const under = t.match(/^(∑|argmax|argmin|min|⋀)\[(.+)\]$/);
  if (under) {
    const e = el("munder", el("mo", under[1]), row(under[2].split("~")));
    e.firstChild.setAttribute("movablelimits", "false");
    return e;
  }
  const script = t.match(/^(.+?)([_^])(.+)$/);
  if (script) return el(script[2] === "_" ? "msub" : "msup", token(script[1]), row(script[3].split("~")));
  if (/^[\d.,]*\d$/.test(t)) return el("mn", t);
  return el(OPERATORS.has(t) ? "mo" : "mi", t);
}
const row = (parts) => {
  const nodes = parts.flat(3).map((p) => (typeof p === "string" ? token(p) : p));
  return nodes.length === 1 ? nodes[0] : el("mrow", ...nodes);
};

/** Pieces of an equation, for building larger ones. */
export function eq(strings, ...values) {
  return row(strings.flatMap((s, i) => [...s.split(" ").filter(Boolean), ...(i < values.length ? [typeof values[i] === "number" ? el("mn", values[i].toLocaleString("en-US")) : values[i]] : [])]));
}
export const name = (text) => el("mi", text);
export const sub = (base, below) => el("msub", token(base), below);
export const power = (base, n) => el("msup", base, el("mn", String(n)));
export const sum = (set, body) => {
  const s = el("munder", el("mo", "∑"), eq`p ∈ ${set}`);
  s.firstChild.setAttribute("movablelimits", "false");
  return el("mrow", s, body);
};
export const over = (top, bottom) => el("mfrac", top, bottom);

/** One displayed line for each equation. */
export function formula(...lines) {
  const box = document.createElement("div");
  box.className = "formula";
  box.append(...lines.map((l) => {
    const m = el("math", l);
    m.setAttribute("display", "block");
    return m;
  }));
  return box;
}
