# Daily Game Solvers

Solvers for five daily puzzle games that explain every step they take. The site itself is still being built.

| Game | What the solver does | Engine |
| --- | --- | --- |
| Sudoku | Fills one cell at a time and names the rule that settles it | `src/engines/sudoku.js` |
| Clues by Sam | Checks all 1,048,576 boards and names the clues that prove each card | `src/engines/clues/` |
| Wordle | Finds a word you give it, showing its guesses and what each one ruled out | `src/engines/fiveletter.js` |
| Seven-letter word finder | Narrows a dictionary one rule at a time | `src/engines/sevenletter.js` |
| Alphaguess | Halves the dictionary until it lands on the word | `src/engines/alphabet.js` |

Every playable puzzle is generated here. This project isn't affiliated with the makers of those games.

`npm test` runs the tests. It needs Node 22 or later and has no dependencies.

`originals/` holds the first Python versions of the word solvers. `data/SOURCES.md` lists where the word lists come from.
