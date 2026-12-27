# Daily Game Solvers

Watch five daily puzzle games being solved one step at a time, with the reason for every move. Then try them yourself. Under each game are its rules and the math behind its solver: the formulation, the equations and the algorithm.

| Tab | What the solver shows | Yours to enter | Playable |
| --- | --- | --- | --- |
| Sudoku | One cell at a time, and the rule that settles it | A puzzle | Yes |
| Clues by Sam | Each clue as clauses of logic, and a proof by contradiction for every card. It never guesses | Your own board, one card at a time | Yes |
| Wordle | Its guesses for your word, by a greedy method or a near-optimal one that looks ahead | A five-letter word | |
| Pangram Hunt | A dictionary cut down one rule at a time | Seven letters | Yes |
| Alphaguess | The dictionary halved until one word is left | A word | Yes |

The puzzles are generated in the browser. The Clues tab also has six showcase boards, each picked for a different kind of reasoning. Sudoku, Clues by Sam and Pangram Hunt start with the same puzzle for everyone each day. This project isn't affiliated with the makers of the games it solves.

## Clues the rules can't read

The Clues solver reads clues with fixed sentence rules. When you enter your own board and a clue doesn't fit them, you can ask Claude to read it. Claude translates the clue into the solver's formal logic and writes a reusable rule for that wording. Code checks that the logic is valid, that it matches the clue's words, and that the rule gives the same result as the reading. Then you confirm it. Rules you save stay in your browser and read the same wording again without AI. The solver still does all the proving.

This needs your own Claude API key. The key stays in the tab's memory and is sent only to Anthropic. Without a key, the solver works as before.

Measured on 2026-12-27 with Claude Sonnet 5.6, one run each. A reading counts as right only if it allows exactly the same boards as the known meaning. For this test the solver started with a small rulebook (`data/clue-rulebook.json`) covering only what the game's tutorial and definitions support. The site itself starts with the full rules.

**Real clues:** the 308 clues in the game's 26 free archive puzzles.

| | Read correctly | Read wrongly | Not read |
| --- | --- | --- | --- |
| Tutorial rulebook alone | 107 (34.7%) | 0 | 201 |
| Rulebook, then Claude | 308 (100%) | 0 | 0 |

Carrying saved rules from puzzle to puzzle, 64 of those 201 clues needed Claude and saved rules read the other 137, none wrongly. Claude also gave a meaning to 2 of 212 lines that carry no clue. This isn't a clean test: the logic language, the full rules and the answer key were all built on these same puzzles, and an earlier version had already been scored on them. The puzzles' text isn't in this repository.

**Unusual wording:** 168 oddly worded clues that weren't used for tuning.

| | Read correctly | Read wrongly | Not read |
| --- | --- | --- | --- |
| Tutorial rulebook alone | 11 (6.5%) | 0 | 157 |
| Rulebook, then Claude | 155 (92.3%) | 1 | 12 |

Claude also gave a meaning to 1 of 27 texts that were vague or only chatter. These clues and labels were written by Claude too, which may make them easier for it than clues from people. Nearly every wording is different, so saved rules read only 1 of them.

The runs went through the Claude Code command line, not the direct API call the site makes. The word checks are weak: they caught 53 of 150 readings with criminal and innocent swapped on purpose, so the confirm step matters. `eval/clues/logic.js` runs these measurements on the project's own clues.

## Run it

There is nothing to install or build. Serve the folder and open it:

    python3 -m http.server

`npm test` runs the solver tests on Node 22 or later.

## Layout

- `src/engines/`: the solvers. They don't touch the page, so they run anywhere.
- `src/ui/`: one file per tab, with the shared step player in `page.js`. `notes.js` holds the rules and the math, and `math.js` draws the equations.
- `data/`: word lists, clue rules, showcase Clues boards and the Wordle opening guesses. See `data/SOURCES.md`.
- `eval/clues/`: test clues with known meanings, and the script that asks the model and scores it.
- `originals/`: the first Python versions of the word solvers.

Fonts and icons are open source. Their licenses are in `licenses/`.
