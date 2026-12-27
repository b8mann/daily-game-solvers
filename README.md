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

Measured on 2026-12-27 with Claude Sonnet 5.6, one run each. A reading counts as right only if it allows exactly the same boards as the known meaning. A clue can be missed in three ways, all counted against the reader: Claude declines, Claude wrongly says there is no clue, or the checks refuse its answer. Saying "no clue" is correct only for a text that has none. For this test the solver started with a small rulebook (`data/clue-rulebook.json`) covering only what the game's tutorial and definitions support. The site itself starts with the full rules.

**As a yes/no test,** where positive means a real clue:

| | TP | FP | FN | TN | Precision | Recall | F1 | Specificity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Real clues, 26 archive puzzles | 308 | 2 | 0 | 210 | 99.4% | 100.0% | 99.7% | 99.1% |
| Oddly worded clues | 155 | 2 | 13 | 26 | 98.7% | 92.3% | 95.4% | 96.3% |

- TP: a real clue read correctly.
- FP: a wrong meaning that got through, from a misread clue or from a text that has no usable clue.
- FN: a real clue without a correct reading. The 13 are 4 declined, 8 refused by the checks and 1 misread.
- TN: a text with no usable clue that was given no meaning.

The misread clue counts as both FP and FN. These scores are for the rulebook and Claude together. The details and limits of each set follow.

**Real clues:** the 308 clues in the game's 26 free archive puzzles.

| Real clues | Read correctly | Read wrongly | Declined | Wrongly called "no clue" | Refused by the checks |
| --- | --- | --- | --- | --- | --- |
| Tutorial rulebook alone (201 left for Claude) | 107 (34.7%) | 0 | | | |
| Rulebook, then Claude | 308 (100%) | 0 | 0 | 0 | 0 |

| Texts with no clue | Correctly called "no clue" | Declined | Wrongly given a meaning |
| --- | --- | --- | --- |
| Claude, 212 texts | 206 | 4 | 2 |

Carrying saved rules from puzzle to puzzle, 64 of those 201 clues needed Claude and saved rules read the other 137, none wrongly. This isn't a clean test: the logic language, the full rules and the answer key were all built on these same puzzles, and an earlier version had already been scored on them. The puzzles' text isn't in this repository.

**Unusual wording:** 168 oddly worded clues that weren't used for tuning.

| Real clues | Read correctly | Read wrongly | Declined | Wrongly called "no clue" | Refused by the checks |
| --- | --- | --- | --- | --- | --- |
| Tutorial rulebook alone (157 left for Claude) | 11 (6.5%) | 0 | | | |
| Rulebook, then Claude | 155 (92.3%) | 1 | 4 | 0 | 8 |

Of the 8 answers the checks refused, 6 were right and 2 were wrong.

Another 27 texts were vague or only chatter: Claude declined 14, called 12 "no clue" and wrongly gave 1 a meaning. These clues and labels were written by Claude too, which may make them easier for it than clues from people. Nearly every wording is different, so saved rules read only 1 of them.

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
