/**
 * Clue text to meaning, using the sentence rules in data/clue-rules.json. Ported from parser.py.
 * The first rule that fits a whole sentence wins. Text about criminals or innocents that fits no
 * rule throws UnknownClue. It never guesses.
 */
import { COLS, ROWS, bits } from "./grid.js";
import { compile } from "./meaning.js";

const NUMBERS = "zero one two three four five six seven eight nine ten".split(" ");
const NUM = `(?:\\d+|${NUMBERS.join("|")})`;
const QUANTITY = `(?:(?:at least|at most|up to|more than|fewer than|less than) ${NUM}|${NUM} or (?:more|fewer|less)`
  + `|an (?:odd|even) number of|${NUM}|no|none)`;
const KINDS = { row: "row", column: "col", profession: "prof" };
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const longest = (list) => [...list].sort((a, b) => b.length - a.length).map(escape).join("|");
const letter = (n) => String.fromCharCode(97 + n);
const number = (t) => (/^\d+$/.test(t) ? Number(t) : NUMBERS.indexOf(t));

export class UnknownClue extends Error {}

function quantity(t) {
  if (t.startsWith("an odd")) return ["odd"];
  if (t.startsWith("an even")) return ["even"];
  if (t === "no" || t === "none") return ["=", 0];
  const n = number(t.match(new RegExp(`\\b${NUM}\\b`))[0]);
  if (/^(at least|more than)/.test(t) || t.endsWith("or more")) return [">=", n + (t.startsWith("more than") ? 1 : 0)];
  if (/^(at most|up to|fewer|less)/.test(t) || /(fewer|less)$/.test(t)) return ["<=", n - (/^(fewer|less)/.test(t) ? 1 : 0)];
  return ["=", n];
}

export class Parser {
  constructor(grid, rules) {
    this.grid = grid;
    const prof = longest(grid.professions);
    this.slot = {
      person: longest(grid.index.keys()), label: "criminal|innocent", prof, q: QUANTITY, n: NUM,
      row: `[1-${ROWS}]`, col: `[a-${letter(COLS - 1)}]`, kind: "row|column|profession",
      unit: `row [1-${ROWS}]|column [a-${letter(COLS - 1)}]|${prof}`,
      dir: "above(?: (?:them|us))?|below(?: (?:them|us))?|to (?:the|their|our) (?:left|right)(?: of (?:them|us))?",
      place: ".+", group: ".+?", c: ".+?",
    };
    this.places = rules.places.map(([p, m]) => [this.pattern(p), m]);
    this.rules = rules.rules.map((r) => [this.pattern(r.pattern), r.means]);
    this.groupPattern = new RegExp(`^(?<label>criminal|innocent)s?(?: (?<prof>${prof})s?)?(?: (?<place>.+))?$`);
  }

  pattern(p) {
    const seen = new Set();   // a slot used twice has to match the same text both times
    return new RegExp(`^(?:${p.replace(/\{([a-z]+)(\d?)\}/g, (_, s, n) => (seen.has(s + n) ? `\\k<${s}${n}>` : (seen.add(s + n), `(?<${s}${n}>${this.slot[s]})`)))})$`);
  }

  place(text) {
    for (const [rx, means] of this.places) {
      const m = text.match(rx);
      if (m) {
        const v = this.values(m);
        return v && this.fill(means, v);
      }
    }
    for (let i = text.indexOf(" "); i >= 0; i = text.indexOf(" ", i + 1)) {   // "in row 2 neighboring Bob"
      const a = this.place(text.slice(0, i)), b = a && this.place(text.slice(i + 1));
      if (b) return ["and", a, b];
    }
    return null;
  }

  group(text) {
    const m = text.match(this.groupPattern);
    if (!m) return null;
    const { label, prof, place } = m.groups, parts = prof ? [["prof", prof]] : [];
    if (place) {
      const p = this.place(place);
      if (!p) return null;
      parts.push(p);
    }
    return ["of", parts.length === 0 ? ["all"] : parts.length === 1 ? parts[0] : ["and", ...parts], label];
  }

  value(slot, t) {
    switch (slot) {
      case "person": return this.grid.index.get(t);
      case "q": return quantity(t);
      case "n": return number(t);
      case "row": return Number(t) - 1;
      case "col": return t.charCodeAt(0) - 97;
      case "kind": return KINDS[t];
      case "unit":
        if (t.startsWith("row ")) return ["row", Number(t.slice(4)) - 1];
        if (/^column [a-z]$/.test(t)) return ["col", t.charCodeAt(7) - 97];
        return ["prof", this.grid.professions.indexOf(t)];
      case "dir": return t.match(/above|below|left|right/)[0];
      case "c": return this.sentence(t);
      case "place": return this.place(t);
      case "group": return this.group(t);
      default: return t;
    }
  }

  values(match) {
    const out = {};
    for (const [key, text] of Object.entries(match.groups ?? {})) {
      if (text === undefined) continue;
      out[key] = this.value(key.replace(/\d$/, ""), text);
      if (out[key] === null || out[key] === undefined) return null;
    }
    return out;
  }

  fill(means, values) {
    if (Array.isArray(means)) return means.map((m) => this.fill(m, values));
    if (typeof means !== "string" || !means.startsWith("$")) return means;
    const [key, part] = means.slice(1).split("."), v = values[key];
    if (!part) return v;
    if (part === "row") return Math.floor(v / COLS);
    if (part === "col") return v % COLS;
    if (part === "index") return this.grid.professions.indexOf(v);
    if (part === "size") return bits(this.grid.members(v));
    if (key.startsWith("group")) return part === "set" ? v[1] : v[2];
    const [kind, which] = v;
    return { kind, which, set: [kind, kind === "prof" ? this.grid.professions[which] : which] }[part];
  }

  normalize(text, speaker) {
    let t = text.toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, " ").replace(/^[ .!?]+|[ .!?]+$/g, "");
    t = t.replace(/\bthere's\b/g, "there is");
    if (speaker !== null) {
      const me = this.grid.people[speaker].name.toLowerCase();
      for (const [a, b] of [["i'm|i am", `${me} is`], ["i have", `${me} has`], ["me and|i and", `${me} and`],
        ["and i", `and ${me}`], ["my|mine", `${me}'s`], ["me|i", me]]) t = t.replace(new RegExp(`\\b(?:${a})\\b`, "g"), b);
      t = t.replace(new RegExp(`^${escape(me)}'s row\\b`), `row ${Math.floor(speaker / COLS) + 1}`);
      t = t.replace(new RegExp(`^${escape(me)}'s column\\b`), `column ${letter(speaker % COLS)}`);
    }
    t = t.replace(/(\w+)s' (?=.*neighbou?r)/g, "$1s's ");
    t = t.replace(/\b(?:exactly|just) /g, "").replace(/(?<!the )\bonly /g, "");
    return t.replace(/\bis the only (?=(?:criminal|innocent))/g, "is one of the 1 ");
  }

  sentence(t) {
    for (const [rx, means] of this.rules) {
      const m = t.match(rx), v = m && this.values(m);
      if (v) return this.fill(means, v);
    }
    return null;
  }

  /** { meaning, skipped }. `speaker` is the number of the person saying it, for "I" and "my". */
  parse(text, speaker = null) {
    const found = [], skipped = [];
    for (const raw of text.replace(/\u00a0/g, " ").trim().split(/(?<=[.!?])\s+/)) {
      const t = this.normalize(raw, speaker);
      if (!t) continue;
      const c = this.sentence(t);
      if (c) {
        // "Between" two people who aren't in line, for example.
        try { compile(this.grid, c); } catch { throw new UnknownClue(raw); }
        found.push(c);
      } else if (/criminal|innocent|guilty/.test(t)) throw new UnknownClue(raw);
      else skipped.push(raw);
    }
    return { meaning: found.length === 0 ? ["nothing"] : found.length === 1 ? found[0] : ["and", ...found], skipped };
  }
}
