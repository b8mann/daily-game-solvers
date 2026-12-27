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

The Clues solver reads clues with fixed sentence rules. When you enter your own board and a clue doesn't fit them, you can ask Claude to read it. Claude rewords the clue into sentences the rules do cover, simple word checks look for names, numbers and places that don't match, and you confirm the reading before it counts. The solver still does all the proving.

This needs your own Claude API key. The key stays in the tab's memory and is sent only to Anthropic. Without a key, the solver works as before.

`eval/clues/` has the labelled test clues, all written for this project, and the scripts that measure the readings. `node eval/clues/score.js heldout` scores the rules alone.

Measured on 2026-12-27 with Claude Sonnet 5.6, one run each. A reading counts as right only if it allows exactly the same boards as the known meaning.

**Real clues.** With the sentence rules switched off, Claude read 279 of the 308 clues in the game's 26 free archive puzzles correctly (90.6%), read 1 wrongly and left 28 unread. The rules' own readings are the answer key, since they read all 308. Of these clues, 87 are worded like a sentence in Claude's instructions. On the other 221 it got 196 right (88.7%). It also gave a meaning to 3 of 212 lines that carry no clue. The puzzles' text isn't in this repository.

**Unusual wording.** The rules fail on wording they haven't seen, which the archive can't show. So this test uses 168 oddly worded clues held back until the prompt and checks were final.

| | Read correctly | Read wrongly | Not read |
| --- | --- | --- | --- |
| Rules alone | 20 (11.9%) | 0 | 148 |
| Rules, then Claude Haiku 5.5 | 116 (69.0%) | 1 | 51 |
| Rules, then Claude Sonnet 5.6 (used on the site) | 152 (90.5%) | 1 | 15 |

Each model also gave a meaning to 1 of 27 texts that were vague or only chatter. The clues and labels were written by Claude too, which may make them easier for it than clues from people. They are odd on purpose, so this says nothing about how often the rules fail in the real game. The runs went through the Claude Code command line, not the direct API call the site makes. The word checks are weak on one thing: they caught 70 of 148 readings with criminal and innocent swapped on purpose, so the confirm step matters.

## Run it

There is nothing to install or build. Serve the folder and open it:

    python3 -m http.server

`npm test` runs the solver tests on Node 22 or later.

## Layout

- `src/engines/`: the solvers. They don't touch the page, so they run anywhere.
- `src/ui/`: one file per tab, with the shared step player in `page.js`. `notes.js` holds the rules and the math, and `math.js` draws the equations.
- `data/`: word lists, clue rules, showcase Clues boards and the Wordle opening guesses. See `data/SOURCES.md`.
- `eval/clues/`: test clues with known meanings, and scripts to ask a model and score it.
- `originals/`: the first Python versions of the word solvers.

Fonts and icons are open source. Their licenses are in `licenses/`.
