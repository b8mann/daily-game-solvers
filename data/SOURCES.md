# Data sources

- `words.txt`: every accepted word. From ENABLE, a public domain word list, limited to words of 3 or more letters.
- `common.txt`: everyday words, used as answers. From SCOWL levels 10 to 35 through the `wordlist-english` package, limited to words also in ENABLE. See `SCOWL-COPYRIGHT.txt`.
- `clue-rules.json`: sentence rules written for this project's Clues solver. It holds no text from any published puzzle.
- `clue-boards.json`: showcase boards picked from about 3,300 made by this project's own generator.
- `five-opening.json`: opening guesses for the near-optimal Wordle method, worked out by `node tools/build-opening.js` in about two minutes. Rebuild it whenever the word lists change.

Rebuild the word lists with `node tools/build-words.js <enable1.txt> <wordlist-english folder>`.
