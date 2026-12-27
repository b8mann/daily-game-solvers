/** The rules and the technical details under each game. These describe the code in src/engines. */
import { count, h } from "./dom.js";
import { eq, formula, over, power } from "./math.js";

const p = (...text) => h("p", ...text);
const code = (files) => h("p.source", "Code: ", [files].flat().flatMap((f, i) => [i ? ", " : "", h("a", { href: `https://github.com/b8mann/daily-game-solvers/blob/main/src/engines/${f}` }, `src/engines/${f}`)]));
const steps = (...items) => h("ol", items.map((i) => h("li", ...[i].flat())));

function notes({ rules, formulation, equations, algorithm, file }) {
  const part = (title, body) => h("section", h("h3", title), ...body);
  return [
    h("section.rules", { id: "rules", tabindex: -1 }, h("h2", "How to play"), h("ul", rules.map((r) => h("li", r)))),
    h("section.maths", { id: "maths", tabindex: -1 }, h("h2", "The math behind it"),
      part("Formulation", formulation), part("Equations", equations), part("Algorithm", [...algorithm, code(file)])),
  ];
}

export const cluesNotes = () => notes({
  rules: [
    "There are 20 suspects in 5 rows and 4 columns. Each one is either innocent or a criminal.",
    "One card starts open. An open card shows its verdict and usually a clue. Every clue is true, even a criminal's.",
    "Use the clues to work out who else is certain. Name them, and their card opens too.",
    "Neighbors are the cards that touch, diagonals included, so there are up to 8.",
    "Above, below, left and right mean anywhere in that direction in the same column or row. \"Directly\" means the very next card.",
    "Connected means linked through cards that share a side. Diagonals don't count.",
    "You never need to guess. If a card isn't certain yet, the answer is about somebody else.",
  ],
  formulation: [
    p("This is propositional logic. Each suspect p gets one proposition, which is either true or false:"),
    formula(eq`x_p : p '~is~a~criminal`, eq`¬ x_p : p '~is~innocent`),
    p("Every clue becomes clauses. A clause is a list joined by \"or\", so at least one part of it has to be true. All the clauses are joined by \"and\". That is conjunctive normal form."),
    formula(eq`KB = K ∧ φ_1 ∧ … ∧ φ_n`, eq`φ_i = ⋀[j] ( ℓ_j1 ∨ ℓ_j2 ∨ … )`),
    p("K holds the verdicts on the open cards, and each φ is the clue on one of them. In the proofs above, a name alone means \"is a criminal\", and ¬ means \"is not\"."),
  ],
  equations: [
    p("Most clues count criminals in a set S, such as a row or a suspect's neighbors. In sums, a true proposition counts as 1 and a false one as 0:"),
    formula(eq`∑[p~∈~S] x_p = k`, eq`x̄_p = 1 − x_p`),
    p("Logic has no numbers, so counting is built up one suspect at a time. A helper symbol A says that at least j of the first i are criminals:"),
    formula(eq`A_i,j ⇔ A_i−1,j ∨ ( x_i ∧ A_i−1,j−1 )`),
    p("\"Exactly k out of n\" is then two short clauses:"),
    formula(eq`A_n,k ∧ ¬ A_n,k+1`),
    p("A verdict is proved when it follows from everything known. That holds exactly when the opposite leads to a contradiction:"),
    formula(eq`KB ⊨ x_p '~~~ ⇔ '~~~ KB ∧ ¬ x_p ⊢ ⊥`),
    p("The basic step is unit propagation. When every part of a clause but one is false, the last one has to be true:"),
    formula(eq`( a ∨ b ∨ c ) ∧ ¬ a ∧ ¬ b ⊢ c`),
  ],
  algorithm: [
    steps("Parse each open card's clue into sets, a count and a comparison, then into clauses.",
      "Pick a suspect, and assume the opposite of what needs proving. The assumption exists only inside the proof.",
      "Follow every forced step with unit propagation.",
      "If a clause has no option left, that is a contradiction. The assumption was false, so the verdict is proved.",
      "If nothing more is forced, split on one suspect: the proof has to reach a contradiction both ways. This search is called DPLL.",
      "If the clauses can all be true with the assumption, nothing is proved. The card is left alone.",
      "To explain a proof, drop clues one at a time and keep only those the contradiction needs.",
      "Mark the proved cards, read their clues and repeat."),
    p("So the solver never guesses on the board. Every mark has a proof behind it, as long as the clue was read correctly. The search can take exponential time in the worst case, because satisfiability is NP-complete. Here most proofs take only a few steps."),
    p("On a board you type in, a clue the sentence rules can't read can go to a language model. It translates the clue into the logic above and writes a rule for that wording. Code checks both, you confirm the reading, and the rule then reads the same wording without the model. The solver does all the proving."),
    p("The clues shown for a proof can't be cut further, though a different and shorter set may exist. The project's tests compare the verdicts with a separate check of all 2²⁰ possible boards. The site itself doesn't use that check."),
  ],
  file: ["clues/clauses.js", "clues/dpll.js", "clues/solver.js", "clues/logic.js"],
});

export const sudokuNotes = () => notes({
  rules: ["Fill the 9 by 9 grid with the numbers 1 to 9.", "Each row, each column and each 3 by 3 box holds every number exactly once.",
    "The printed numbers are fixed. A proper puzzle has exactly one solution."],
  formulation: [
    p("Sudoku is graph coloring. The 81 cells are vertices, and two cells are joined when they share a row, column or box. The numbers are nine colors, and joined cells must differ."),
    formula(eq`G = ( V , E ) '~~~ | V | = 81 '~~~ | E | = 810`, eq`f : V → { 1 , … , 9 }`, eq`∀ { a , b } ∈ E : f ( a ) ≠ f ( b )`),
    p("Each cell has 20 neighbors N(c), which gives 81 × 20 ÷ 2 = 810 edges."),
  ],
  equations: [
    p("A cell's options are the numbers that none of its filled neighbors use:"),
    formula(eq`D ( c ) = { 1 , … , 9 } ∖ { f ( n ) : n ∈ N ( c ) }`),
    p("Only one option left in a cell, known as a naked single:"),
    formula(eq`D ( c ) = { v } ⇒ f ( c ) = v`),
    p("Only one place left for a number in a row, column or box U, known as a hidden single:"),
    formula(eq`{ c ∈ U : v ∈ D ( c ) } = { c_0 } ⇒ f ( c_0 ) = v`),
  ],
  algorithm: [
    steps("Before any step, a backtracking search looks for two solutions. It stops with an error if there are none or more than one.",
      ["The search always branches on the empty cell with the fewest options, and undoes a choice when some cell has none: ", formula(eq`c = argmin[c~' empty] | D ( c ) |`)],
      "The walkthrough then applies the two rules above, one cell at a time, for as long as either works.",
      "If neither works, it takes the cell with the fewest options and uses the search result. The search covered every branch and found one solution, so every other option there is impossible."),
    p("Backtracking takes exponential time in the worst case. Generalized to n² by n² grids, sudoku is NP-complete. At 9 by 9, choosing the tightest cell first keeps the search small."),
  ],
  file: "sudoku.js",
});

export const fiveNotes = (n) => notes({
  rules: ["Wordle hides a five-letter word, and you get six guesses.", "After each guess, every letter is marked: right place, in the word but in the wrong place, or not in the word.",
    "A repeated letter is only marked as many times as it occurs in the answer.", "On this tab the solver plays. You choose the hidden word."],
  formulation: [
    p(`Let W be the words still possible, starting with ${count(n)} everyday words. Marking a guess g against an answer a is a function:`),
    formula(eq`μ ( a , g ) ∈ ${power(eq`{ 0 , 1 , 2 }`, 5)}`),
    p("Two words that would give a guess the same marks can't be told apart by it. That is an equivalence relation, so each guess splits W into at most 3⁵ = 243 classes. The real marks pick out one class."),
  ],
  equations: [
    p("After guess g gets marks m, only the matching class survives:"),
    formula(eq`W_t~+~1 = { w ∈ W_t : μ ( w , g_t ) = m_t }`),
    h("h4", "Greedy"),
    p("Measure how common each letter is in each place among the words left:"),
    formula(eq`F_i ( ℓ ) = ${over(eq`| { w ∈ W : w_i = ℓ } |`, eq`| W |`)}`),
    p("A word's score adds up its five letters and divides by a penalty for repeats, where d(w) is its number of different letters:"),
    formula(eq`s ( w ) = ${over(eq`∑[i~=~1..5] F_i ( w_i )`, eq`6 − d ( w )`)}`, eq`g = argmax[w~∈~W] s ( w )`),
    h("h4", "Near-optimal"),
    p("Let cost(W) be the fewest guesses that finish the game, added up over every word in W. Each word pays for this guess, then for the class it lands in, W with marks m:"),
    formula(eq`cost ( W ) = | W | + min[g~∈~G] ∑[m~≠~★] cost ( W_m )`, eq`cost ( ∅ ) = 0`),
    p("★ is all five letters right, which ends the game. G is all 8,618 five-letter words in the dictionary, not only the ones still possible. The average number of guesses is cost(W) ÷ |W|."),
  ],
  algorithm: [
    h("h4", "Greedy"),
    steps("Compute F from the words left.", "Guess the word with the highest score.", "Get the marks, and keep only the words that would have produced exactly those marks.", "Repeat until the guess is the answer."),
    h("h4", "Near-optimal"),
    steps("Sort the guesses by how evenly they split W.",
      ["Give each guess a lower bound. A class of n words needs at least 2n − 1 guesses: one word now, the rest next time. ", formula(eq`cost ( W ) ≥ 2 | W | − 1`)],
      "Work out the real cost of a guess by solving each class the same way. Skip any guess whose bound is no better than the best cost so far.",
      "Remember every set already solved, since many paths lead to the same one."),
    p("From the third guess on, this checks every guess, so no other choice has a lower average. The first two come from a narrower search done in advance: 60 openers, then up to 250 replies to each set of marks for the best three. A better pair could exist outside those limits, so the method is near-optimal, not proved optimal."),
    h("table", h("caption", "Both methods on all 3,433 everyday words"),
      h("thead", h("tr", h("th", { scope: "col" }, "Method"), h("th", { scope: "col" }, "Average"), h("th", { scope: "col" }, "Worst"), h("th", { scope: "col" }, "Over six"))),
      h("tbody", [["Greedy", "4.04", "13", "145"], ["Near-optimal", "3.59", "7", "1"]].map(([m, ...cells]) => h("tr", h("th", { scope: "row" }, m), cells.map((c) => h("td", c)))))),
  ],
  file: ["fiveletter.js", "fiveletter-tree.js"],
});

export const sevenNotes = (n) => notes({
  rules: ["Make words from the seven letters on the wheel.", "Every word needs at least four letters and must use the center letter.", "Letters can be used more than once.",
    "A four-letter word scores 1 point. Longer words score 1 point per letter.", "A pangram uses all seven letters and scores 7 extra."],
  formulation: [
    p("The order and number of letters don't matter, only which ones appear. So treat each word w as its set of letters σ(w), and the wheel as a set L with center c."),
    formula(eq`L = { ℓ_1 , … , ℓ_7 } '~~~ c ∈ L`, eq`σ ( 'cocoa ) = { 'a , 'c , 'o }`),
  ],
  equations: [
    p("The answers are the dictionary words D that pass three tests:"),
    formula(eq`A = { w ∈ D : φ_1 ∧ φ_2 ∧ φ_3 }`, eq`φ_1 : | w | ≥ 4`, eq`φ_2 : c ∈ σ ( w )`, eq`φ_3 : σ ( w ) ⊆ L`),
    p("A pangram is the case where the subset is the whole set:"),
    formula(eq`σ ( w ) = L`),
    p("Points for a word:"),
    formula(eq`s ( w ) = 1 '~if~ | w | = 4`, eq`s ( w ) = | w | + 7 · [ σ ( w ) = L ] '~otherwise`),
    p("The square brackets are 1 when the statement inside is true and 0 when it isn't."),
  ],
  algorithm: [
    steps("Filter the dictionary by length.", "Keep the words that contain the center letter.", "Keep the words whose every letter is on the wheel.", "Mark the pangrams and sort by length."),
    p(`It is one pass over ${count(n)} words, so the time grows in line with the total number of letters. The three tests are joined by "and", so their order changes the counts you see along the way but never the answer.`),
  ],
  file: "sevenletter.js",
});

export const alphabetNotes = (n) => notes({
  rules: ["Alphaguess hides a word.", "Guess any word, and you learn whether the hidden one comes before or after it in the alphabet.", "Close in until you land on it, in as few guesses as you can."],
  formulation: [
    p("Alphabetical order is a total order: for any two different words, one comes first. So the dictionary is a sorted list, and finding a word means finding its position."),
    formula(eq`w_0 < w_1 < … < w_n~−~1 '~~~ n = ${n}`),
  ],
  equations: [
    p("The answer always lies between two positions, lo and hi. Guess the word in the middle:"),
    formula(eq`m = ⌊ ${over(eq`lo + hi`, eq`2`)} ⌋`),
    formula(eq`a > w_m ⇒ lo = m + 1`, eq`a < w_m ⇒ hi = m − 1`),
    p("Each wrong guess leaves at most half of the words, which bounds the number of guesses:"),
    formula(eq`T ( n ) ≤ T ( ⌊ ${over(eq`n`, eq`2`)} ⌋ ) + 1`, eq`T ( n ) ≤ ⌊ log_2 n ⌋ + 1 = ${Math.floor(Math.log2(n)) + 1}`),
  ],
  algorithm: [
    steps("Start with lo at the first word and hi at the last.", "Guess the word in the middle.", "If the answer comes after it, move lo just past the guess. If it comes before, move hi just below.", "Repeat until the guess is the answer."),
    p("This is binary search. No method that learns only \"before\" or \"after\" can promise fewer guesses in the worst case. The real game picks everyday words, so a player who skips rare ones can often do better."),
  ],
  file: "alphabet.js",
});
