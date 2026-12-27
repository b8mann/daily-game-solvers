const cache = new Map();
function load(file, read) {
  if (!cache.has(file)) {
    const got = fetch(new URL(`../../data/${file}`, import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return read(r);
    });
    got.catch(() => cache.delete(file));
    cache.set(file, got);
  }
  return cache.get(file);
}
const lines = async (r) => (await r.text()).split("\n");
export const allWords = () => load("words.txt", lines);
export const commonWords = () => load("common.txt", lines);
export const wordleOpening = () => load("five-opening.json", (r) => r.json());
export const clueBoards = () => load("clue-boards.json", (r) => r.json());
export const clueRules = () => load("clue-rules.json", (r) => r.json());
export const aiReadings = () => load("ai-readings.json", (r) => r.json());
export const aiResults = () => load("ai-results.json", (r) => r.json());
