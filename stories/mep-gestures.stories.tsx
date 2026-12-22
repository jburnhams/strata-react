import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowDiagramBoard } from "../src/components/arrow-diagram";
import { GameBoard } from "../src/components/game-board";
import { OpenAnswerBoard } from "../src/components/open-answer";
import { RuleRewriteBoard } from "../src/components/rule-rewrite";
import { SequenceRuleBoard } from "../src/components/sequence-rule";
import { WordProblemStoryBoard } from "../src/components/word-problem-story";
import { recountView, rewrite, sequence, story } from "./fixtures/mep-gestures";

// The feedback and hand gestures of the number boards. Screenshots run with reduced motion, so each is shown at its end.

const meta = { title: "Data/MepGestures", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A refused move, counted out space by space. */
export const Recount: Story = { render: () => <GameBoard view={recountView} onAction={() => undefined} /> };

/** A story acted out after a wrong answer. */
export const ActedOut: Story = {
  render: () => (
    <WordProblemStoryBoard
      stimulus={story}
      value={{ steps: { s1: { answer: 11 } } }}
      verdict={{
        correct: false,
        score: 0,
        item_statuses: ["wrong"],
        act_out: { unit: "ducks", acts: [{ sentence: 1, start: 8, add: 0, take: 3, total: 5 }], replay: 1 },
      }}
    />
  ),
};

/** The difference between two terms, counted. */
export const SequenceHops: Story = {
  render: () => (
    <SequenceRuleBoard
      stimulus={sequence}
      value={{ terms: [10, 13] }}
      verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
    />
  ),
};

/** Number tiles under a sequence, on a phone. */
export const SequenceTiles: Story = { tags: ["visual-phone"], render: () => <SequenceRuleBoard stimulus={sequence} /> };

/** A table number tried in a wrong rule. */
export const TryTheRule: Story = {
  render: () => (
    <RuleRewriteBoard
      stimulus={rewrite}
      value={{ values: [7], forms: [["a", "=", "b", "−", "17"]] }}
      verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
    />
  ),
};

/** Function machines with sign and number tiles. */
export const Machines: Story = {
  render: () => (
    <ArrowDiagramBoard
      stimulus={{
        kind: "arrow_diagram",
        numbers: [3, null],
        arrows: [[0, 1, "+", 4]],
        ops: ["+", "−"],
        machine: true,
      }}
    />
  ),
};

/** Choices with pictures. */
export const PictureChoices: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{
        kind: "rubric",
        instruction: "Which one do you eat?",
        input: "choice",
        choices: ["apple", "ball"],
        choice_pictures: { apple: "apple", ball: "ball" },
      }}
    />
  ),
};

/** A drawing answer. */
export const Drawing: Story = {
  render: () => <OpenAnswerBoard stimulus={{ kind: "rubric", instruction: "Draw a square.", input: "drawing" }} />,
};
