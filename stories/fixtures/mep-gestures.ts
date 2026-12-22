import type { GameView } from "../../src/components/game-board";
import type { RuleRewriteStimulus } from "../../src/components/rule-rewrite";
import type { SequenceRuleStimulus } from "../../src/components/sequence-rule";
import type { WordProblemStoryStimulus } from "../../src/components/word-problem-story";
import { gameViews } from "./game-views";

// The spaces a 3 card counts over (two) from wherever the player's turtle stands.
const from = gameViews.turtles.pieces.find((p) => p.player === "p1")!.at;
const next = (id: string) => gameViews.turtles.spaces.find((s) => s.id === id)!.next![0]!;

/** A turtle board just after a refused move. */
export const recountView: GameView = {
  ...gameViews.turtles,
  over: false,
  phase: "move",
  drawn: [3],
  turn: "p1",
  recount: {
    turn: 1,
    tries: 1,
    drawn: [3],
    paths: [{ piece: "p1", from, spaces: [next(from), next(next(from))], short: false }],
  },
};

export const sequence: SequenceRuleStimulus = {
  kind: "sequence_rule",
  mode: "terms",
  display: "arrows",
  terms: [2, 4, 6, 8],
  ask: 2,
};

export const rewrite: RuleRewriteStimulus = {
  kind: "rule_rewrite",
  vars: ["a", "b"],
  table: [
    [4, 13],
    [null, 10],
  ],
  own_column: false,
  forms: 1,
  given: ["a", "+", "b", "=", "17"],
  tiles: { variables: ["a", "b"], numbers: ["17", "18"], operators: ["+", "−", "="] },
};

export const story: WordProblemStoryStimulus = {
  kind: "word_problem_story",
  story: "take",
  text: ["There are eight ducks.", "Three ducks fly away.", "How many are left?"],
  scene: [],
  unit: "ducks",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  asked: [{ id: "s1", form: "answer" }],
};
