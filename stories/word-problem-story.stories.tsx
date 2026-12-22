import type { Meta, StoryObj } from "@storybook/react-vite";
import { WordProblemStoryBoard, type WordProblemStoryStimulus } from "../src/components/word-problem-story";

const meta = {
  title: "Data/WordProblemStory",
  component: WordProblemStoryBoard,
  parameters: { layout: "padded" },
} satisfies Meta<typeof WordProblemStoryBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

const join = {
  kind: "word_problem_story",
  story: "join",
  text: ["There are four shells on the beach.", "No shells wash up.", "How many shells are there now?"],
  scene: [],
  unit: "shells",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  asked: [{ id: "s1", form: "answer" }],
} as unknown as WordProblemStoryStimulus;
const steps = {
  kind: "word_problem_story",
  story: "steps",
  text: [
    "There are four shells on the beach.",
    "One shell washes up.",
    "Four shells are washed away.",
    "How many shells are there now?",
  ],
  scene: [],
  unit: "shells",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  asked: [
    { id: "s1", form: "sentence", operands: 2 },
    { id: "s2", form: "sentence", operands: 2 },
  ],
} as unknown as WordProblemStoryStimulus;
const split = {
  kind: "word_problem_story",
  story: "split",
  text: ["Share six shells.", "Sam gets four shells more than Kim."],
  scene: [],
  unit: "shells",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  split: { total: 6, fields: ["sam", "kim"], columns: 1 },
} as unknown as WordProblemStoryStimulus;
const choice = {
  kind: "word_problem_story",
  story: "equation_choice",
  text: ["There are four shells on the beach.", "One shell washes up.", "Which sum matches the story?"],
  scene: [],
  unit: "shells",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  choices: ["4 + 1 = 5", "4 + 1 = 6", "4 − 1 = 5"],
} as unknown as WordProblemStoryStimulus;

/** One number to find. */
export const Join: Story = { tags: ["visual-phone"], args: { stimulus: join } };

/** A number sentence for each step. */
export const Steps: Story = { tags: ["visual-phone"], args: { stimulus: steps } };

/** Sharing columns. */
export const Share: Story = { args: { stimulus: split } };

/** A sum chosen. */
export const Choice: Story = { args: { stimulus: choice, value: { choice: 1 } } };

/** A picture of the start. */
export const WithPicture: Story = { args: { stimulus: { ...join, scene: [{ kind: "duck", count: 4 }] } } };

/** Right. */
export const Correct: Story = {
  args: {
    stimulus: join,
    value: { steps: { s1: { answer: 7 } } },
    verdict: { correct: true, score: 1, item_statuses: ["correct"] },
  },
};

/** Wrong, and locked. */
export const Wrong: Story = {
  args: {
    stimulus: join,
    value: { steps: { s1: { answer: 2 } } },
    verdict: { correct: false, score: 0, item_statuses: ["wrong"] },
  },
};
