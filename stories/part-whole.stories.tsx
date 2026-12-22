import type { Meta, StoryObj } from "@storybook/react-vite";
import { PartWholeBoard, type PartWholeStimulus } from "../src/components/part-whole";

const meta = { title: "Data/PartWhole", component: PartWholeBoard, parameters: { layout: "padded" } } satisfies Meta<
  typeof PartWholeBoard
>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = { kind: "part_whole", instruction: "Split the number.", allow_impossible: false } as const;
const facts: PartWholeStimulus = {
  ...base,
  mode: "facts",
  instruction: "Write the number facts for these three numbers.",
  whole: 9,
  parts: [4, 5],
  required_facts: 4,
};
const share: PartWholeStimulus = {
  ...base,
  mode: "share",
  allow_impossible: true,
  rows: [
    { whole: 14, parts: [null, null] },
    { whole: 14, parts: [8, null] },
  ],
};
const strips: PartWholeStimulus = {
  ...base,
  mode: "equal-strips",
  instruction: "Cut each strip into equal parts.",
  rows: [
    { whole: 10, parts: [null, null] },
    { whole: 20, parts: Array(20).fill(null) },
  ],
};
const bridge: PartWholeStimulus = {
  ...base,
  mode: "bridge",
  instruction: "Split the jump so that you land on a ten first.",
  start: 8,
  change: 5,
};

/** A fact family with a bond. */
export const Facts: Story = { args: { stimulus: facts, value: { facts: [["4", "+", "5", "=", "9"], [], [], []] } } };

/** Rows of boxes, with a way to say it cannot be done. */
export const Share: Story = { tags: ["visual-phone"], args: { stimulus: share } };

/** Chosen: it cannot be done. */
export const Impossible: Story = { args: { stimulus: share, value: { impossible: true } } };

/** Parts drawn as two colours, with what they make. */
export const Judged: Story = {
  args: {
    stimulus: share,
    value: {
      rows: [
        [8, 5],
        [8, 6],
      ],
    },
    verdict: {
      correct: false,
      score: 0.5,
      item_statuses: ["wrong", "correct"],
      item_messages: ["8 and 5 make 13, we need 14"],
    },
  },
};

/** Twenty ones wrap onto several lines. */
export const Strips: Story = { tags: ["visual-phone"], args: { stimulus: strips } };

/** Two jumps. */
export const Bridge: Story = { args: { stimulus: bridge } };

/** Locked, at the largest whole. */
export const TensAndUnits: Story = {
  args: { stimulus: { ...base, mode: "tens-units", rows: [{ whole: 100, parts: [null, null] }] }, disabled: true },
};
